import type { Metadata } from "next";
import { Lato } from "next/font/google";
import "./globals.css";

const lato = Lato({
  variable: "--font-lato",
  subsets: ["latin"],
  weight: ["400", "700"],
});

export const metadata: Metadata = {
  title: "Mel Auto Care Workshop",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-AU" className={`${lato.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col text-[15px]">{children}</body>
    </html>
  );
}
