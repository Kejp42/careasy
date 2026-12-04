import type { Metadata } from "next";
import { DM_Sans } from "next/font/google";
import "./globals.css";

const body = DM_Sans({
  subsets: ["latin"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "Bahnhof Garage Mellingen",
  description: "Werkstattsteuerung für Bahnhof Garage Mellingen GmbH",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de-CH">
      <body className={`${body.variable} antialiased`}>{children}</body>
    </html>
  );
}
