import "@fontsource-variable/dm-sans";
import "@fontsource-variable/manrope";
import "./globals.css";
import type { Metadata } from "next";
export const metadata: Metadata = {
  title: "Heydraw · Free practice draws",
  description:
    "Choose a free practice draw, keep your receipt, and verify the result. No real prizes.",
  robots: { index: false, follow: false },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
