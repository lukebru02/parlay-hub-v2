"use client";
import { useActionState } from "react";
import { adminImport, commishSignIn, commishSignOut } from "@/app/actions";
import { useAction } from "./useAction";

export function CommishSignIn() {
  const [state, action, pending] = useActionState(commishSignIn, null);
  return (
    <form action={action}>
      <label className="field">
        <span>Commish PIN</span>
        <input className="input" name="pin" type="password" inputMode="numeric" autoComplete="off" required />
      </label>
      {state && !state.ok && <p style={{ color: "var(--loss)", fontSize: 14 }}>{state.error}</p>}
      <button className="btn" disabled={pending}>
        Unlock
      </button>
    </form>
  );
}

export function ImportButtons({ hasLive }: { hasLive: boolean }) {
  const { run, pending, Toast } = useAction();
  return (
    <div className="btnrow">
      <button className="btn ghost" disabled={pending} onClick={() => run(() => adminImport("bundle"))}>
        Re-import saved backup
      </button>
      {hasLive && (
        <button className="btn" disabled={pending} onClick={() => run(() => adminImport("live"))}>
          Pull latest from V1 site
        </button>
      )}
      <Toast />
    </div>
  );
}

export function SignOut() {
  return (
    <form action={commishSignOut}>
      <button className="btn ghost small">Lock commish tools on this device</button>
    </form>
  );
}
