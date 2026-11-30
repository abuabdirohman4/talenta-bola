import Script from "next/script";

// Umami self-host; id website bukan rahasia.
export function UmamiScript() {
  return (
    <Script
      src="https://umami.abuabdirohman.com/script.js"
      data-website-id="011b06cf-a38e-488e-aec5-1d48e12940c8"
      data-domains="talenta-bola.vercel.app"
      data-exclude-search="true"
      strategy="afterInteractive"
    />
  );
}

export default UmamiScript;
