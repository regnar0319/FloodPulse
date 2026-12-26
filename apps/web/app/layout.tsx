import type { Metadata } from "next";
import type { ReactNode } from "react";
import { getShellTimestamp } from "@floodshield/db";
import { AppShell } from "@/components/app-shell";
import { isSimulationMode } from "@/lib/simulation";
import "./globals.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "FloodShield · Mumbai Operations",
  description: "Mumbai flood control room dashboard and citizen reporting",
};

export default async function RootLayout({ children }: { children: ReactNode }) {
  const simulated = isSimulationMode();
  let initialTimestampIso: string | null = null;

  try {
    initialTimestampIso = await getShellTimestamp();
  } catch {
    initialTimestampIso = null;
  }

  return (
    <html lang="en" className="dark">
      <body className="min-h-screen bg-[#0c1420] text-[#eaf1f8] antialiased">
        <AppShell simulated={simulated} initialTimestampIso={initialTimestampIso}>
          {children}
        </AppShell>
      </body>
    </html>
  );
}
