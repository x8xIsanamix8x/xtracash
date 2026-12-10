import type { Metadata, Viewport } from "next";
import {
  Cormorant_Garamond,
  Georama,
  Hanken_Grotesk,
  Poppins,
  Roboto,
} from "next/font/google";
import "./globals.css";

import { AppProviders } from "./providers";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-poppins",
  display: "swap",
});

const georama = Georama({
  subsets: ["latin"],
  variable: "--font-georama",
  display: "swap",
});

const roboto = Roboto({
  subsets: ["latin"],
  variable: "--font-roboto",
  display: "swap",
});

const cormorantGaramond = Cormorant_Garamond({
  subsets: ["latin"],
  variable: "--font-cormorant-garamond",
  display: "swap",
});

const hankenGrotesk = Hanken_Grotesk({
  subsets: ["latin"],
  variable: "--font-hanken-grotesk",
  display: "swap",
});

export const metadata: Metadata = {
  applicationName: "Impúlsate Móvil",
  title: "Impúlsate Móvil",
  description:
    "Consulta y utiliza tu línea de financiamiento desde un solo lugar.",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "32x32" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
  appleWebApp: {
    capable: true,
    title: "Impúlsate",
    statusBarStyle: "black-translucent",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#02004D",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      className={`${poppins.variable} ${georama.variable} ${roboto.variable} ${cormorantGaramond.variable} ${hankenGrotesk.variable}`}
      lang="es-VE"
    >
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
