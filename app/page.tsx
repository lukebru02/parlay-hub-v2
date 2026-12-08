import { redirect } from "next/navigation";
import { getLiveWeek } from "@/lib/league";

export const dynamic = "force-dynamic";

export default async function Home() {
  redirect(`/week/${await getLiveWeek()}`);
}
