import Script from "next/script";

/** Registers /sw.js, which only serves /offline when a page cannot load. */
export function ServiceWorker({ nonce }: { nonce?: string }) {
  return (
    <Script id="fp-sw" nonce={nonce} strategy="afterInteractive">
      {`if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("/sw.js");`}
    </Script>
  );
}
