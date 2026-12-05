// Seed akun demo fiktif "SSB Garuda Muda" (slug: demo) untuk rekaman konten.
// Pemakaian: ENV_FILE=.env.production DEMO_ACCESS_CODE=<kode> npx tsx scripts/seed-demo.ts [--reset]
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { config } from "dotenv";
import { and, eq, isNull, ne } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { ROSTER_DEMO } from "../src/db/roster.demo";
import {
  ageGroups,
  attendances,
  notifications,
  parentPermissions,
  players,
  reportPeriods,
  reportScores,
  reports,
  ssbProfiles,
  trainingPatterns,
  trainingSessions,
} from "../src/db/schema";
import { hashAccessCode, MIN_CODE } from "../src/lib/auth/session";
import { addDays, dateWib } from "../src/lib/format";
import { permissionNotice } from "../src/lib/notif-format";
import { NARRATIVE_FIELDS, RUBRIC, type NarrativeKey } from "../src/lib/rubric";

config({ path: process.env.ENV_FILE ?? ".env.local" });

const avatars: string[] = JSON.parse(
  readFileSync(new URL("./demo-avatars.json", import.meta.url), "utf8")
);
if (!Array.isArray(avatars) || avatars.length === 0) {
  throw new Error("demo-avatars.json kosong atau tidak valid");
}

const DEMO_SLUG = "demo";
const DEMO_NAME = "SSB Garuda Muda";
const HOME_GROUND = "Lapangan Merdeka";
const PRNG_SEED = 0x2026_de40;
const BATCH_SIZE = 500;

const TOPICS = [
  "Passing segitiga",
  "Dribbling 1v1",
  "Finishing",
  "Small-sided game",
  "Ball mastery",
  "Transisi bertahan",
] as const;

const IZIN_NOTES = [
  "Acara keluarga",
  "Kegiatan sekolah",
  "Pergi bersama keluarga",
  "Urusan keluarga",
] as const;

const SAKIT_NOTES = [
  "Demam",
  "Batuk pilek",
  "Kurang enak badan",
  "Sakit perut",
] as const;

const ALL_ASPECT_KEYS = RUBRIC.flatMap((g) => g.aspects.map((a) => a.key));

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const makeToken = () => randomBytes(24).toString("base64url");

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function buildPositions(count: number, rand: () => number): ("GK" | "DF" | "MF" | "FW")[] {
  const outfieldRoles = ["DF", "MF", "FW"] as const;
  const rest: ("GK" | "DF" | "MF" | "FW")[] = ["GK"];
  for (let i = 2; i < count; i++) {
    rest.push(outfieldRoles[(i - 2) % outfieldRoles.length]!);
  }
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    const tmp = rest[i]!;
    rest[i] = rest[j]!;
    rest[j] = tmp;
  }
  return ["GK", ...rest];
}

function pickNarratives(rand: () => number): Record<NarrativeKey, string> {
  const result = {} as Record<NarrativeKey, string>;
  for (const field of NARRATIVE_FIELDS) {
    result[field.key] = field.bank[Math.floor(rand() * field.bank.length)]!;
  }
  return result;
}

async function main() {
  const rawCode = process.env.DEMO_ACCESS_CODE ?? "";
  if (rawCode.trim().length < MIN_CODE) {
    throw new Error(`DEMO_ACCESS_CODE wajib diisi (minimal ${MIN_CODE} karakter)`);
  }
  const dbUrl = process.env.DATABASE_URL;
  if (!dbUrl) {
    throw new Error("DATABASE_URL belum diisi");
  }

  const reset = process.argv.slice(2).includes("--reset");
  const accessCodeHash = hashAccessCode(rawCode);
  const rand = mulberry32(PRNG_SEED);
  const randInt = (min: number, max: number) => Math.floor(rand() * (max - min + 1)) + min;
  const randOneDec = (min: number, max: number) => Math.round((min + rand() * (max - min)) * 10) / 10;
  const pick = <T>(items: readonly T[]): T => items[Math.floor(rand() * items.length)]!;

  const client = postgres(dbUrl, { prepare: false, max: 1 });
  const db = drizzle(client);

  try {
    await db.transaction(async (tx) => {
      const existingDemoRows = await tx
        .select({
          id: ssbProfiles.id,
          name: ssbProfiles.name,
          deletedAt: ssbProfiles.deletedAt,
        })
        .from(ssbProfiles)
        .where(eq(ssbProfiles.slug, DEMO_SLUG));

      const activeDemo = existingDemoRows.find((r) => r.deletedAt === null);

      if (!reset) {
        if (activeDemo) {
          console.log(`SSB slug "${DEMO_SLUG}" sudah ada, dilewati.`);
          return;
        }
      } else {
        const foreignDemo = existingDemoRows.find((r) => r.name !== DEMO_NAME);
        if (foreignDemo) {
          throw new Error(
            `Slug "${DEMO_SLUG}" dipakai oleh SSB "${foreignDemo.name}" (bukan "${DEMO_NAME}"); penghapusan dibatalkan`
          );
        }
        if (existingDemoRows.length > 0) {
          await tx
            .delete(ssbProfiles)
            .where(and(eq(ssbProfiles.slug, DEMO_SLUG), eq(ssbProfiles.name, DEMO_NAME)));
        }
      }

      const [codeConflict] = await tx
        .select({ slug: ssbProfiles.slug })
        .from(ssbProfiles)
        .where(
          and(
            eq(ssbProfiles.accessCodeHash, accessCodeHash),
            ne(ssbProfiles.slug, DEMO_SLUG),
            isNull(ssbProfiles.deletedAt)
          )
        )
        .limit(1);
      if (codeConflict) {
        throw new Error(`Kode akses sudah dipakai oleh SSB aktif lain (slug: ${codeConflict.slug})`);
      }

      // 1. ssb_profiles
      const [ssb] = await tx
        .insert(ssbProfiles)
        .values({
          name: DEMO_NAME,
          slug: DEMO_SLUG,
          homeGround: HOME_GROUND,
          headCoachName: "Coach Dimas",
          accessCodeHash,
        })
        .returning();
      if (!ssb) throw new Error("Gagal membuat profil SSB demo");

      // 2. age_groups
      const insertedGroups = await tx
        .insert(ageGroups)
        .values([
          {
            ssbId: ssb.id,
            code: "KU-10",
            name: "KU 2016",
            birthYear: 2016,
            sortOrder: 1,
            coachName: "Coach Dimas",
          },
          {
            ssbId: ssb.id,
            code: "KU-12",
            name: "KU 2014",
            birthYear: 2014,
            sortOrder: 2,
            coachName: "Coach Raka",
          },
        ])
        .returning();
      const ku2016 = insertedGroups.find((g) => g.code === "KU-10");
      const ku2014 = insertedGroups.find((g) => g.code === "KU-12");
      if (!ku2016 || !ku2014) throw new Error("Gagal membuat kelompok umur demo");

      // 3. players
      const groupRosters = [
        { group: ku2016, birthYear: 2016, names: ROSTER_DEMO.slice(0, 40), minH: 125, maxH: 145 },
        { group: ku2014, birthYear: 2014, names: ROSTER_DEMO.slice(40), minH: 135, maxH: 155 },
      ] as const;

      // Nomor WA fiktif hanya dipakai sebagai tautan wa.me manual (app tidak mengirim WA otomatis).
      const playerValues: (typeof players.$inferInsert)[] = [];
      let globalIndex = 0;
      for (const spec of groupRosters) {
        const positions = buildPositions(spec.names.length, rand);
        const daysInYear = spec.birthYear % 4 === 0 ? 366 : 365;
        spec.names.forEach((fullName, idx) => {
          const parts = fullName.trim().split(/\s+/);
          const firstName = parts[0]!;
          const lastName = parts[parts.length - 1]!;
          const footRoll = rand();
          const preferredFoot = footRoll < 0.7 ? "RIGHT" : footRoll < 0.9 ? "LEFT" : "BOTH";

          playerValues.push({
            ssbId: ssb.id,
            ageGroupId: spec.group.id,
            fullName,
            nickname: firstName,
            birthDate: addDays(`${spec.birthYear}-01-01`, randInt(0, daysInYear - 1)),
            jerseyNumber: idx + 1,
            position: positions[idx]!,
            preferredFoot,
            heightCm: randOneDec(spec.minH, spec.maxH),
            weightKg: randOneDec(24, 40),
            parentName: `Bapak/Ibu ${lastName}`,
            parentPhoneWa: "62811000" + String(globalIndex + 1).padStart(4, "0"),
            photoUrl: avatars[(globalIndex * 7) % avatars.length]!,
            sortOrder: idx + 1,
            parentToken: makeToken(),
          });
          globalIndex++;
        });
      }

      const insertedPlayers = await tx.insert(players).values(playerValues).returning();
      const playersByGroup = new Map<string, (typeof players.$inferSelect)[]>([
        [ku2016.id, insertedPlayers.filter((p) => p.ageGroupId === ku2016.id)],
        [ku2014.id, insertedPlayers.filter((p) => p.ageGroupId === ku2014.id)],
      ]);

      // 4. training_patterns
      const insertedPatterns = await tx
        .insert(trainingPatterns)
        .values([
          {
            ssbId: ssb.id,
            ageGroupId: ku2016.id,
            weekday: 6,
            startTime: "07:30",
            location: HOME_GROUND,
            topic: TOPICS[0],
          },
          {
            ssbId: ssb.id,
            ageGroupId: ku2016.id,
            weekday: 2,
            startTime: "15:30",
            location: HOME_GROUND,
            topic: TOPICS[1],
          },
          {
            ssbId: ssb.id,
            ageGroupId: ku2014.id,
            weekday: 0,
            startTime: "07:00",
            location: HOME_GROUND,
            topic: TOPICS[2],
          },
          {
            ssbId: ssb.id,
            ageGroupId: ku2014.id,
            weekday: 4,
            startTime: "15:30",
            location: HOME_GROUND,
            topic: TOPICS[3],
          },
        ])
        .returning();

      // 5. training_sessions (today-56 .. today+21)
      const today = dateWib();
      const sessionValues: (typeof trainingSessions.$inferInsert)[] = [];

      for (const group of [ku2016, ku2014]) {
        const groupPatterns = insertedPatterns.filter((p) => p.ageGroupId === group.id);
        const patternByWeekday = new Map(groupPatterns.map((p) => [p.weekday, p]));
        const groupDrafts: (typeof trainingSessions.$inferInsert)[] = [];
        let topicCounter = 0;

        for (let offset = -56; offset <= 21; offset++) {
          const isoDate = addDays(today, offset);
          const weekday = new Date(`${isoDate}T00:00:00Z`).getUTCDay();
          const pattern = patternByWeekday.get(weekday);
          if (!pattern) continue;

          groupDrafts.push({
            ssbId: ssb.id,
            ageGroupId: group.id,
            sessionDate: isoDate,
            startTime: pattern.startTime.slice(0, 5),
            location: pattern.location,
            topic: TOPICS[topicCounter % TOPICS.length]!,
            status: "SCHEDULED",
            cancelReason: null,
            patternId: pattern.id,
          });
          topicCounter++;
        }

        const pastIndices = groupDrafts
          .map((s, idx) => (s.sessionDate < today ? idx : -1))
          .filter((idx) => idx >= 0);
        if (pastIndices.length > 0) {
          const cancelIdx = pastIndices[randInt(0, pastIndices.length - 1)]!;
          const cancelled = groupDrafts[cancelIdx]!;
          cancelled.status = "CANCELLED";
          cancelled.cancelReason = "Hujan deras, lapangan tergenang";
        }

        sessionValues.push(...groupDrafts);
      }

      const insertedSessions = await tx.insert(trainingSessions).values(sessionValues).returning();

      // 6. attendances (sesi SCHEDULED dengan sessionDate < today)
      const attendanceRows: (typeof attendances.$inferInsert)[] = [];
      for (const session of insertedSessions) {
        if (session.status !== "SCHEDULED" || session.sessionDate >= today) continue;
        const groupPlayers = playersByGroup.get(session.ageGroupId) ?? [];
        const timeHhMm = session.startTime.slice(0, 5);
        const sessionTimestamp = new Date(`${session.sessionDate}T${timeHhMm}+07:00`);

        for (const player of groupPlayers) {
          const r = rand();
          let status: "HADIR" | "IZIN" | "SAKIT" | "ALPA";
          let note: string | null = null;
          if (r < 0.82) {
            status = "HADIR";
          } else if (r < 0.89) {
            status = "IZIN";
            note = pick(IZIN_NOTES);
          } else if (r < 0.94) {
            status = "SAKIT";
            note = pick(SAKIT_NOTES);
          } else {
            status = "ALPA";
          }

          attendanceRows.push({
            ssbId: ssb.id,
            sessionId: session.id,
            playerId: player.id,
            status,
            note,
            createdAt: sessionTimestamp,
            updatedAt: sessionTimestamp,
          });
        }
      }

      for (let i = 0; i < attendanceRows.length; i += BATCH_SIZE) {
        await tx.insert(attendances).values(attendanceRows.slice(i, i + BATCH_SIZE));
      }

      // 7. parent_permissions + notifications (3 pengajuan untuk sesi SCHEDULED terdekat >= today milik KU 2016)
      const nextKu2016Session = insertedSessions
        .filter((s) => s.ageGroupId === ku2016.id && s.status === "SCHEDULED" && s.sessionDate >= today)
        .sort((a, b) => a.sessionDate.localeCompare(b.sessionDate))[0];
      if (!nextKu2016Session) {
        throw new Error("Tidak ditemukan sesi SCHEDULED mendatang untuk KU 2016");
      }

      const ku2016Players = playersByGroup.get(ku2016.id) ?? [];
      const permSpecs: { player: typeof players.$inferSelect; type: "IZIN" | "SAKIT"; reason: string }[] = [
        { player: ku2016Players[0]!, type: "IZIN", reason: "Acara keluarga di luar kota" },
        { player: ku2016Players[1]!, type: "IZIN", reason: "Mengikuti kegiatan sekolah" },
        { player: ku2016Players[2]!, type: "SAKIT", reason: "Demam sejak semalam" },
      ];

      const insertedPerms = await tx
        .insert(parentPermissions)
        .values(
          permSpecs.map((item) => ({
            ssbId: ssb.id,
            playerId: item.player.id,
            sessionId: nextKu2016Session.id,
            type: item.type,
            reason: item.reason,
            resolvedAt: null,
          }))
        )
        .returning();

      await tx.insert(notifications).values(
        insertedPerms.map((perm, idx) => {
          const spec = permSpecs[idx]!;
          const notice = permissionNotice({
            nickname: spec.player.nickname,
            fullName: spec.player.fullName,
            type: spec.type,
            date: nextKu2016Session.sessionDate,
            reason: spec.reason,
          });
          return {
            ssbId: ssb.id,
            kind: "izin_ortu",
            title: notice.title,
            body: notice.body,
            url: `/presensi/${nextKu2016Session.id}`,
            dedupeKey: `izin:${perm.id}`,
            readAt: null,
          };
        })
      );

      // 8. report_periods per KU
      const insertedPeriods = await tx
        .insert(reportPeriods)
        .values([
          {
            ssbId: ssb.id,
            ageGroupId: ku2016.id,
            name: "Periode Jul–Sep 2026",
            startDate: "2026-07-01",
            endDate: "2026-09-30",
          },
          {
            ssbId: ssb.id,
            ageGroupId: ku2016.id,
            name: "Periode Okt–Des 2026",
            startDate: "2026-10-01",
            endDate: "2026-12-31",
          },
          {
            ssbId: ssb.id,
            ageGroupId: ku2014.id,
            name: "Periode Jul–Sep 2026",
            startDate: "2026-07-01",
            endDate: "2026-09-30",
          },
          {
            ssbId: ssb.id,
            ageGroupId: ku2014.id,
            name: "Periode Okt–Des 2026",
            startDate: "2026-10-01",
            endDate: "2026-12-31",
          },
        ])
        .returning();

      // 9. reports + report_scores
      const reportValues: (typeof reports.$inferInsert)[] = [];
      const plannedScoresByKey = new Map<string, { aspectKey: string; score: number }[]>();
      const julSepPublishedAt = new Date("2026-10-05T09:00:00+07:00");
      const oktDesPublishedAt = new Date("2026-12-03T09:00:00+07:00");

      for (const group of [ku2016, ku2014]) {
        const periodJulSep = insertedPeriods.find(
          (p) => p.ageGroupId === group.id && p.startDate === "2026-07-01"
        );
        const periodOktDes = insertedPeriods.find(
          (p) => p.ageGroupId === group.id && p.startDate === "2026-10-01"
        );
        if (!periodJulSep || !periodOktDes) throw new Error("Periode rapor tidak lengkap");

        const groupPlayers = playersByGroup.get(group.id) ?? [];
        for (const player of groupPlayers) {
          const baseLevel = 2.5 + rand() * 2.0; // 2.5..4.5
          const julSepScores: { aspectKey: string; score: number }[] = [];
          const oktDesScores: { aspectKey: string; score: number }[] = [];

          for (const aspectKey of ALL_ASPECT_KEYS) {
            const s1 = clamp(Math.round(baseLevel + (rand() - 0.55) * 1.4), 2, 5);
            const deltaRoll = rand();
            const delta = deltaRoll < 0.5 ? 1 : deltaRoll < 0.92 ? 0 : -1;
            const s2 = clamp(clamp(s1 + delta, 1, 5), 2, 5);
            julSepScores.push({ aspectKey, score: s1 });
            oktDesScores.push({ aspectKey, score: s2 });
          }

          const narr1 = pickNarratives(rand);
          reportValues.push({
            ssbId: ssb.id,
            periodId: periodJulSep.id,
            playerId: player.id,
            ...narr1,
            publishedAt: julSepPublishedAt,
            publicToken: makeToken(),
          });
          plannedScoresByKey.set(`${periodJulSep.id}:${player.id}`, julSepScores);

          const isOktDesPublished = rand() < 0.6;
          const narr2 = pickNarratives(rand);
          reportValues.push({
            ssbId: ssb.id,
            periodId: periodOktDes.id,
            playerId: player.id,
            ...narr2,
            publishedAt: isOktDesPublished ? oktDesPublishedAt : null,
            publicToken: isOktDesPublished ? makeToken() : null,
          });
          plannedScoresByKey.set(`${periodOktDes.id}:${player.id}`, oktDesScores);
        }
      }

      const insertedReports = await tx.insert(reports).values(reportValues).returning({
        id: reports.id,
        periodId: reports.periodId,
        playerId: reports.playerId,
      });

      const scoreRows: (typeof reportScores.$inferInsert)[] = [];
      for (const rep of insertedReports) {
        const aspectScores = plannedScoresByKey.get(`${rep.periodId}:${rep.playerId}`) ?? [];
        for (const item of aspectScores) {
          scoreRows.push({
            reportId: rep.id,
            aspectKey: item.aspectKey,
            score: item.score,
          });
        }
      }

      for (let i = 0; i < scoreRows.length; i += BATCH_SIZE) {
        await tx.insert(reportScores).values(scoreRows.slice(i, i + BATCH_SIZE));
      }

      // 10. Ringkasan tanpa kode akses
      console.log(
        `Seed demo "${DEMO_NAME}" (slug: ${DEMO_SLUG}) selesai: ` +
          `${insertedGroups.length} KU, ${insertedPlayers.length} pemain, ` +
          `${insertedSessions.length} sesi, ${attendanceRows.length} presensi, ` +
          `${insertedReports.length} rapor.`
      );
    });
  } finally {
    await client.end();
  }
}

main().catch((e: unknown) => {
  console.error(e instanceof Error ? e.message : String(e));
  process.exit(1);
});
