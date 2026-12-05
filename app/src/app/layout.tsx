import type { Metadata, Viewport } from "next";
import { Archivo, Martian_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

// latin-ext carries the Turkish letters (İ ı ş ğ). Both families ship a width
// axis: the board lettering is Archivo at its narrowest, the numbers are
// Martian Mono slightly condensed.
const archivo = Archivo({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-archivo",
  display: "swap",
});

const martianMono = Martian_Mono({
  subsets: ["latin", "latin-ext"],
  axes: ["wdth"],
  variable: "--font-martian",
  display: "swap",
});

const TITLE = "Seans · EURC/USDC seans tahtası";
const DESCRIPTION =
  "FX piyasası kapalıyken EURC/USDC havuzunu son Chainlink EUR/USD turunun 75 tick çevresinde tutan Uniswap v4 kancası. Avalanche Fuji test ağında.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  // What a shared link shows in a chat or a submission form.
  openGraph: { title: TITLE, description: DESCRIPTION, type: "website", locale: "tr_TR" },
  twitter: { card: "summary", title: TITLE, description: DESCRIPTION },
};

export const viewport: Viewport = {
  themeColor: "#090c0b",
  colorScheme: "dark",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="tr" className={`${archivo.variable} ${martianMono.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        <a href="#icerik" className="btn skip-link">
          İçeriğe geç
        </a>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
