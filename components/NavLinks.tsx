"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { IconChart, IconClock, IconGear, IconSlip, IconTrophy } from "./Icons";

const LINKS = [
  { href: "/", label: "Slip", Icon: IconSlip, active: (p: string) => p === "/" || p.startsWith("/week") },
  { href: "/playoffs", label: "Playoffs", Icon: IconTrophy, active: (p: string) => p.startsWith("/playoffs") },
  { href: "/stats", label: "Stats", Icon: IconChart, active: (p: string) => p.startsWith("/stats") },
  { href: "/history", label: "History", Icon: IconClock, active: (p: string) => p.startsWith("/history") },
  { href: "/admin", label: "Commish", Icon: IconGear, active: (p: string) => p.startsWith("/admin") },
];

export default function NavLinks() {
  const path = usePathname();
  return (
    <nav className="tabs" aria-label="Sections">
      {LINKS.map(({ href, label, Icon, active }) => (
        <Link key={href} href={href} aria-current={active(path) ? "page" : undefined}>
          <Icon />
          {label}
        </Link>
      ))}
    </nav>
  );
}
