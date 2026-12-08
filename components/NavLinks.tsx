"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export default function NavLinks() {
  const path = usePathname();
  const links: [string, string, (p: string) => boolean][] = [
    ["/", "The slip", (p) => p === "/" || p.startsWith("/week")],
    ["/playoffs", "Playoff odds", (p) => p.startsWith("/playoffs")],
    ["/stats", "Stats", (p) => p.startsWith("/stats")],
    ["/history", "History", (p) => p.startsWith("/history")],
  ];
  links.push(["/admin", "Commish", (p) => p.startsWith("/admin")]);
  return (
    <nav className="nav" aria-label="Sections">
      {links.map(([href, label, active]) => (
        <Link key={href} href={href} aria-current={active(path) ? "page" : undefined}>
          {label}
        </Link>
      ))}
    </nav>
  );
}
