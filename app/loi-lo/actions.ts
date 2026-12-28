"use server";

import { redirect } from "next/navigation";
import { closeLedgerSession, openLedgerSession } from "./access";

export async function unlockLedger(_previousError: string, formData: FormData) {
  const password = formData.get("password");
  if (typeof password !== "string" || !password || password.length > 1024) {
    return "Vui lòng nhập mật khẩu.";
  }

  try {
    const error = await openLedgerSession(password);
    if (error) return error;
  } catch (error) {
    console.error("Could not open ledger session", error instanceof Error ? error.name : undefined);
    return "Chưa mở được sổ sân. Vui lòng thử lại sau.";
  }

  redirect("/loi-lo");
}

export async function lockLedger() {
  await closeLedgerSession();
  redirect("/loi-lo");
}
