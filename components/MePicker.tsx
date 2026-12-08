"use client";
import { chooseMe } from "@/app/actions";
import { useAction } from "./useAction";

/** "Which team are you?" Just highlights your row; no login. */
export default function MePicker({ me, teams }: { me: string | null; teams: { userId: string; team: string }[] }) {
  const { run, Toast } = useAction();
  return (
    <label className="mepick">
      <span className="sr">Which team are you?</span>
      <select value={me ?? ""} onChange={(e) => run(() => chooseMe(e.target.value || null))} aria-label="Which team are you?">
        <option value="">Which team are you?</option>
        {teams.map((t) => (
          <option key={t.userId} value={t.userId}>
            {t.team}
          </option>
        ))}
      </select>
      <Toast />
    </label>
  );
}
