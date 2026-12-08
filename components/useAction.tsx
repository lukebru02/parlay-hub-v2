"use client";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import type { ActionResult } from "@/app/actions";

/** Run a server action, show a toast with the result, refresh the page on success. */
export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [toast, setToast] = useState<{ text: string; bad: boolean } | null>(null);
  const run = (fn: () => Promise<ActionResult>, after?: () => void) =>
    start(async () => {
      const r = await fn();
      if (r.ok) {
        if (r.message) setToast({ text: r.message, bad: false });
        after?.();
        router.refresh();
      } else setToast({ text: r.error, bad: true });
      setTimeout(() => setToast(null), 3500);
    });
  const Toast = () => (toast ? <div role="status" className={`toast${toast.bad ? " bad" : ""}`}>{toast.text}</div> : null);
  return { run, pending, Toast };
}
