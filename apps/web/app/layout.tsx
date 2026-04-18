import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Whispr",
  description: "Web client for the Whispr platform.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
