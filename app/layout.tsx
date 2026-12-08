import "./globals.css";
import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { getSession } from "@/lib/auth";
import { getConfig } from "@/lib/league";
import { members } from "@/lib/sleeper";
import NavLinks from "@/components/NavLinks";
import MePicker from "@/components/MePicker";

export const metadata: Metadata = {
  title: "Parlay Hub",
  description: "File your leg for this week's league parlay.",
};
export const viewport: Viewport = { themeColor: "#0e1a17", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [cfg, session] = await Promise.all([getConfig(), getSession()]);
  let teams: { userId: string; team: string }[] = [];
  try {
    teams = (await members(cfg.leagueId)).map((m) => ({ userId: m.userId, team: m.team })).sort((a, b) => a.team.localeCompare(b.team));
  } catch {}
  return (
    <html lang="en">
      <body>
        <div className="wrap">
          <header className="top">
            <Link href="/" className="brand">
              <span className="brand-tag">PARLAY HUB</span>
              <span className="brand-league">{cfg.leagueName}</span>
            </Link>
            {teams.length > 0 && <MePicker me={session.me} teams={teams} />}
          </header>
          <NavLinks />
          {children}
          <footer className="foot">ONE SLIP PER WEEK · TOP 8 FILE LEGS · LAST PLACE BOOKS IT</footer>
        </div>
      </body>
    </html>
  );
}
