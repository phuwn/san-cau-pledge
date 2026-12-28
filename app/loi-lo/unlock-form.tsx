"use client";

import { useActionState } from "react";
import { unlockLedger } from "./actions";

export function UnlockForm() {
  const [error, action, pending] = useActionState(unlockLedger, "");

  return (
    <form action={action} className="mt-7 grid gap-3">
      <label htmlFor="ledger-password" className="text-sm font-semibold">Mật khẩu</label>
      <input
        id="ledger-password"
        name="password"
        type="password"
        autoComplete="current-password"
        maxLength={1024}
        required
        aria-describedby={error ? "ledger-error" : undefined}
        className="min-h-12 rounded-xl border border-[#bdcbbf] bg-white px-4 outline-offset-2"
      />
      <p id="ledger-error" className={error ? "text-sm text-red-800" : "sr-only"} role="status">{error}</p>
      <button
        type="submit"
        disabled={pending}
        className="min-h-12 rounded-xl bg-[#174d3b] px-4 font-semibold text-white hover:bg-[#113d2f] disabled:opacity-60"
      >
        {pending ? "Đang mở…" : "Mở sổ sân"}
      </button>
    </form>
  );
}
