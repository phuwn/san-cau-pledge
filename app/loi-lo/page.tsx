import type { Metadata } from "next";
import { ledgerPasswordConfigured } from "./access";
import { loadLedger } from "./data";
import { LedgerDashboard } from "./dashboard";
import { UnlockForm } from "./unlock-form";

export const metadata: Metadata = {
  title: "Lời/lỗ sân cầu · Sân Cầu Pledge",
  robots: { index: false, follow: false },
};

export default async function LedgerPage({ searchParams }: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const { page } = await searchParams;
  const ledger = await loadLedger(typeof page === "string" ? page : undefined);
  if (ledger) return <LedgerDashboard ledger={ledger} />;

  return (
    <main className="grid min-h-dvh place-items-center px-5 py-10">
      <section className="w-full max-w-md rounded-3xl border border-[#dce5d8] bg-white p-7 shadow-sm sm:p-10">
        <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">Lời/lỗ sân cầu</h1>
        {ledgerPasswordConfigured()
          ? <UnlockForm />
          : <p className="mt-4 text-sm text-[#496357]">Sổ sân chưa được cấu hình mật khẩu.</p>}
      </section>
    </main>
  );
}
