import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Fit Dashboard",
  description: "Your private training and recovery dashboard.",
  manifest: "/fit.webmanifest",
  icons: { apple: "/fit-180.png" },
  appleWebApp: { capable: true, title: "Fit Dashboard", statusBarStyle: "black" },
};

export const viewport: Viewport = { themeColor: "#101214" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased">{children}</body>
    </html>
  );
}
