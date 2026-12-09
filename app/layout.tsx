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
  description: "The weekly league parlay: top 8 file legs, last place books it.",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f4f5f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0d12" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [cfg, session] = await Promise.all([getConfig(), getSession()]);
  let teams: { userId: string; team: string }[] = [];
  try {
    teams = (await members(cfg.leagueId)).map((m) => ({ userId: m.userId, team: m.name })).sort((a, b) => a.team.localeCompare(b.team, undefined, { sensitivity: "base" }));
  } catch {}
  return (
    <html lang="en">
      <body>
        <header className="topbar">
          <div className="topbar-in">
            <Link href="/" className="brand">
              <b>Parlay Hub</b>
              <span>{cfg.leagueName}</span>
            </Link>
            {teams.length > 0 && <MePicker me={session.me} teams={teams} />}
          </div>
        </header>
        <div className="shell">
          <NavLinks />
          <main>{children}</main>
          <footer className="foot">Top 8 file legs · last place books it</footer>
        </div>
      </body>
    </html>
  );
}
