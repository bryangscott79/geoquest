import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: { default: "Groundwork · GeoQuest", template: "%s · Groundwork" },
  description: "GeoQuest Geosynthetics — opportunity radar, lifecycle tracker and follow-up engine.",
  icons: { icon: "/brand/favicon.png" },
};

// Applies the saved theme before paint (no flash). Values: light | dark | system.
const themeScript = `try{var t=localStorage.getItem("gw.theme");if(t==="light"||t==="dark")document.documentElement.dataset.theme=t}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh bg-bg text-fg antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
