import type { Metadata } from "next";
import { Montserrat, Noto_Serif } from "next/font/google";
import { BASE_PATH, JOURNAL_META } from "@/lib/ojs-constants";
import "./globals.css";

const montserrat = Montserrat({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-montserrat",
  display: "swap",
});

const notoSerif = Noto_Serif({
  subsets: ["latin"],
  weight: ["400", "700"],
  style: ["normal", "italic"],
  variable: "--font-noto-serif",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: JOURNAL_META.title,
    template: `%s | ${JOURNAL_META.title}`,
  },
  description:
    "Jurnal Ilmiah Peuradeun (JIP), the Indonesian Journal of the Social Sciences — Peer-reviewed open access journal (Sinta 1, Scopus, Web of Science) published by SCAD Independent.",
  icons: {
    icon: "/uploads/synced/theme/favicon.webp",
  },
  other: {
    generator: "Open Journal Systems 3.4.0.9",
  },
  robots: {
    index: false,
    follow: false,
    noarchive: true,
    nosnippet: true,
    googleBot: {
      index: false,
      follow: false,
      noarchive: true,
      nosnippet: true,
    },
  },
};

function safeTrackingId(raw: string | undefined, pattern: RegExp): string | null {
  const val = (raw || "").trim();
  return pattern.test(val) ? val : null;
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const gtmId = safeTrackingId(process.env.NEXT_PUBLIC_GTM_ID, /^GTM-[A-Z0-9]{4,16}$/i);
  const gaId = safeTrackingId(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID, /^G-[A-Z0-9]{4,16}$/i);

  return (
    <html lang="en" className={`${montserrat.variable} ${notoSerif.variable}`}>
      <head>
        <meta name="robots" content="noindex, nofollow, noarchive" />
        <meta name="googlebot" content="noindex, nofollow, noarchive" />
        <meta name="generator" content="Open Journal Systems 3.4.0.9" />
        <link rel="stylesheet" href="/font-awesome/css/font-awesome.min.css" />
        <link
          rel="alternate"
          type="application/atom+xml"
          title="Jurnal Ilmiah Peuradeun - Atom"
          href={`${BASE_PATH}/gateway/plugin/WebFeedGatewayPlugin/atom`}
        />
        <link
          rel="alternate"
          type="application/rss+xml"
          title="Jurnal Ilmiah Peuradeun - RSS 2.0"
          href={`${BASE_PATH}/gateway/plugin/WebFeedGatewayPlugin/rss2`}
        />
        <link
          rel="alternate"
          type="application/rss+xml"
          title="Jurnal Ilmiah Peuradeun - RSS 1.0"
          href={`${BASE_PATH}/gateway/plugin/WebFeedGatewayPlugin/rss`}
        />

        {gtmId && (
          <script
            id="gtm-head-init"
            dangerouslySetInnerHTML={{
              __html: `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`,
            }}
          />
        )}

        {gaId && (
          <>
            <script async src={`https://www.googletagmanager.com/gtag/js?id=${gaId}`} />
            <script
              id="ga4-head-init"
              dangerouslySetInnerHTML={{
                __html: `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}gtag('js',new Date());gtag('config','${gaId}');`,
              }}
            />
          </>
        )}
      </head>
      <body className="antialiased">
        {gtmId && (
          <noscript>
            <iframe
              src={`https://www.googletagmanager.com/ns.html?id=${gtmId}`}
              height="0"
              width="0"
              style={{ display: "none", visibility: "hidden" }}
            />
          </noscript>
        )}
        {children}
      </body>
    </html>
  );
}
