import Link from "next/link";
import { planName, type Plan } from "@/lib/pledge-config";
import { lockLedger } from "./actions";
import { sessionCosts, type Ledger, type LedgerMonth } from "./data";

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const nameOrder = new Intl.Collator("vi");
const linkClass = "rounded-lg border border-[#cbd9ce] bg-white px-4 py-2 font-semibold hover:bg-[#edf3eb]";

const badgeColors = {
  full: "border-[#bce5d0] bg-[#e5f6ee] text-[#154f39]",
  dropin: "border-[#edc9e2] bg-[#faecf5] text-[#702650]",
  flex: "border-[#eedca2] bg-[#fff5d8] text-[#624b10]",
  unknown: "border-[#dce5d8] bg-white text-[#213c30]",
} as const;
const badgeOrder = ["full", "dropin", "flex", "unknown"] as const;
const badgeClass = "rounded-lg border px-2 py-1";

function NameBadge({ name, plan, count = 1, showPlan = false }: { name: string; plan?: Plan; count?: number; showPlan?: boolean }) {
  const label = plan ? planName(plan) : "Chưa rõ hạng";
  return (
    <li className="inline-flex items-center gap-1.5" title={showPlan ? label : undefined}>
      {count > 1 && <span className="whitespace-nowrap font-medium tabular-nums text-[#496357]">{count} x</span>}
      <span className={`${badgeClass} ${badgeColors[plan ?? "unknown"]}`}>
        {name}{(showPlan || plan) && <span className="sr-only">, {label}</span>}
      </span>
    </li>
  );
}

function NameBadges({ names, plans, groupSizes }: { names: string[]; plans?: Partial<Record<string, Plan>>; groupSizes?: Record<string, number> }) {
  return (
    <ul className="mt-2 flex flex-wrap gap-1.5 text-sm">
      {names.map((name) => (
        <NameBadge
          key={name}
          name={name}
          plan={plans && Object.hasOwn(plans, name) ? plans[name] : undefined}
          count={groupSizes && Object.hasOwn(groupSizes, name) ? groupSizes[name] : undefined}
          showPlan={Boolean(plans)}
        />
      ))}
    </ul>
  );
}

function dayLabel(date: string) {
  const [, month, day] = date.split("-");
  return `${Number(day)}/${Number(month)}`;
}

function resultColor(balance: number) {
  if (balance < 0) return "text-[#a12734]";
  if (balance > 0) return "text-[#176345]";
  return "";
}

function Amount({ value, signed = false }: { value: number; signed?: boolean }) {
  return <span className={`whitespace-nowrap tabular-nums ${signed ? resultColor(value) : ""}`}>
    {signed && value > 0 && "+"}{currency.format(value)}
  </span>;
}

function SessionDetails({ session }: { session: LedgerMonth["sessions"][number] }) {
  const costs = sessionCosts(session);
  const { pollVotes } = session;
  const pollAttendees = Array.from(new Set([
    ...(pollVotes?.going ?? []), ...(pollVotes?.bringing ?? []), ...(pollVotes?.guests ?? []),
  ])).filter((name) => !session.attendees.includes(name)).sort(nameOrder.compare);
  const pollAbsences = (pollVotes?.away ?? [])
    .filter((name) => !session.paidAbsences.some((entry) => entry.name === name));
  const attendees = Array.from(new Set(session.attendees)).sort(nameOrder.compare);
  const unnamedAttendees = session.attendanceCount - attendees.reduce(
    (count, name) => count + (Object.hasOwn(session.attendeeGroupSizes, name) ? session.attendeeGroupSizes[name] : 1), 0,
  );
  const freeAttendees = Array.from(new Set(session.freeAttendees)).sort(nameOrder.compare);
  const unnamedFreeAttendees = (session.freeAttendeeCount ?? freeAttendees.length) - freeAttendees.length;
  const absenceNotes = session.paidAbsences.filter(({ note }) => note);
  const unnamedAbsences = (session.paidAbsenceCount ?? 0) - session.paidAbsences.reduce((count, entry) => count + (entry.count ?? 1), 0);
  const amounts = [
    { label: "Thu", value: session.revenue },
    { label: "Tổng chi", value: costs },
    { label: "Sân", value: session.courtCost },
    { label: "Cầu", value: session.shuttleCost },
    { label: "Nước", value: session.waterCost },
    ...(session.otherCost > 0 ? [{ label: "Chi khác", value: session.otherCost }] : []),
  ];

  return (
    <details className="group/session rounded-xl border border-[#dce5d8] bg-white">
      <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-xl bg-[#f3f7f1] px-4 py-3 hover:bg-[#eaf2e8] group-open/session:rounded-b-none [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span className="font-bold">Buổi <time dateTime={session.playedOn}>{dayLabel(session.playedOn)}</time></span>
            {session.provisional && <span className="rounded-full bg-[#fff3d8] px-2 py-0.5 text-xs font-semibold text-[#785320]">Tạm tính</span>}
          </span>
          <span className="mt-1 block text-sm text-[#496357]">{session.attendanceCount} người lên sân</span>
        </span>
        <strong className="text-sm sm:text-base"><Amount value={session.revenue - costs} signed /></strong>
        <span aria-hidden="true" className="text-[#496357] group-open/session:rotate-180">⌄</span>
      </summary>

      <div className="space-y-4 border-t border-[#e4ebe1] p-4">
        <dl aria-label="Thu chi buổi" className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg bg-[#f6f8f4] p-3 sm:grid-cols-3 lg:grid-cols-6">
          {amounts.map(({ label, value }) => (
            <div key={label}>
              <dt className="text-xs font-medium text-[#496357]">{label}</dt>
              <dd className="mt-1 text-sm font-semibold">{value === null ? "Chưa rõ" : <Amount value={value} />}</dd>
            </div>
          ))}
        </dl>

        <div className="grid gap-4 md:grid-cols-3">
          <section>
            <h4 className="text-sm font-bold">Người lên sân</h4>
            {attendees.length > 0 && <NameBadges names={attendees} plans={session.attendeePlans} groupSizes={session.attendeeGroupSizes} />}
            {unnamedAttendees > 0 && <p className="mt-2 text-sm text-[#496357]">{unnamedAttendees} người chưa ghi tên.</p>}
            {pollAttendees.length > 0 && <div className="mt-3">
              <p className="text-xs font-semibold text-[#496357]">Đăng ký theo poll</p>
              <NameBadges names={pollAttendees} />
            </div>}
            {session.attendanceCount === 0 && <p className="mt-2 text-sm text-[#496357]">Buổi này không có người lên sân.</p>}
          </section>

          <section>
            <h4 className="text-sm font-bold">Được miễn phí</h4>
            {freeAttendees.length > 0 && <NameBadges names={freeAttendees} />}
            {unnamedFreeAttendees > 0 &&
              <p className="mt-2 text-sm text-[#496357]">{unnamedFreeAttendees} suất miễn phí chưa ghi tên.</p>}
            {session.freeAttendeeCount === 0 &&
              <p className="mt-2 text-sm text-[#496357]">Không có suất miễn phí.</p>}
            {session.freeAttendeeCount === null && freeAttendees.length === 0 &&
              <p className="mt-2 text-sm text-[#496357]">Sổ chưa ghi nhận suất miễn phí.</p>}
          </section>

          <section>
            <h4 className="text-sm font-bold">Đã đóng tiền nhưng vắng</h4>
            {session.paidAbsences.length > 0 && <ul className="mt-2 flex flex-wrap gap-1.5 text-sm">
              {session.paidAbsences.map(({ name, plan, count }, index) => (
                <NameBadge key={`${name}-${index}`} name={name} plan={plan} count={count} />
              ))}
            </ul>}
            {absenceNotes.length > 0 && <ul className="mt-2 grid gap-y-1 text-sm text-[#496357]">
              {absenceNotes.map(({ name, note }, index) => <li key={`${name}-${index}`}>{name} · {note}</li>)}
            </ul>}
            {unnamedAbsences > 0 && <p className="mt-2 text-sm text-[#496357]">{unnamedAbsences} người chưa ghi tên.</p>}
            {session.paidAbsences.length === 0 && unnamedAbsences === 0 &&
              <p className="mt-2 text-sm text-[#496357]">Sổ chưa ghi nhận trường hợp nào.</p>}
            {pollAbsences.length > 0 && <div className="mt-3">
              <p className="text-xs font-semibold text-[#496357]">Chọn nghỉ trên poll · Chưa đối chiếu tiền đóng</p>
              <NameBadges names={pollAbsences} />
            </div>}
          </section>
        </div>

        {session.note && <p className="rounded-lg bg-[#f6f8f4] p-3 text-sm text-[#496357]">{session.note}</p>}
      </div>
    </details>
  );
}

function MonthDetails({ data }: { data: LedgerMonth }) {
  const [year, month] = data.month.split("-");
  const balance = data.revenue - data.costs;

  return (
    <details className="group/month rounded-2xl border border-[#dce5d8] bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl px-5 py-5 hover:bg-[#f3f7f1] group-open/month:rounded-b-none [&::-webkit-details-marker]:hidden sm:px-7">
        <span className="flex-1 font-bold">Tháng {Number(month)}/{year}</span>
        {data.provisional && <span className="rounded-full bg-[#fff3d8] px-2.5 py-1 text-xs font-semibold text-[#785320]">Tạm tính</span>}
        <strong><Amount value={balance} signed /></strong>
        <span aria-hidden="true" className="text-[#496357] group-open/month:rotate-180">⌄</span>
      </summary>
      <div className="space-y-4 border-t border-[#e4ebe1] px-5 py-5 sm:px-7">
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#496357]">
          <span>{data.sessions.length} buổi</span>
          <span>Thu <Amount value={data.revenue} /></span>
          <span>Chi <Amount value={data.costs} /></span>
        </div>

        <section aria-labelledby={`sessions-${data.month}`}>
          <h3 id={`sessions-${data.month}`} className="font-bold">Từng buổi</h3>
          {data.sessions.some((session) => session.attendees.length > 0) &&
            <ul aria-label="Màu hạng người chơi" className="mt-2 flex flex-wrap gap-1.5 text-xs">
              {badgeOrder.map((plan) => (
                <li key={plan} className={`${badgeClass} ${badgeColors[plan]}`}>
                  {plan === "unknown" ? "Chưa rõ hạng" : planName(plan)}
                </li>
              ))}
            </ul>}
          <div className="mt-3 space-y-2">
            {data.sessions.map((session) => <SessionDetails key={session.playedOn} session={session} />)}
            {data.expense && <details className="group/expense rounded-xl border border-[#dce5d8] bg-white">
              <summary className="grid cursor-pointer list-none grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-3 rounded-xl bg-[#f3f7f1] px-4 py-3 hover:bg-[#eaf2e8] group-open/expense:rounded-b-none [&::-webkit-details-marker]:hidden">
                <span className="font-bold">Chi phí phát sinh</span>
                <strong className="text-sm sm:text-base"><Amount value={-data.expense.amount} signed /></strong>
                <span aria-hidden="true" className="text-[#496357] group-open/expense:rotate-180">⌄</span>
              </summary>
              <p className="whitespace-pre-line border-t border-[#e4ebe1] p-4 text-sm text-[#496357]">{data.expense.note}</p>
            </details>}
          </div>
        </section>
      </div>
    </details>
  );
}

export function LedgerDashboard({ ledger }: { ledger: Ledger }) {
  const cards = [
    { label: "Lời/lỗ lũy kế", value: ledger.revenue - ledger.costs, signed: true },
    { label: "Tổng thu", value: ledger.revenue },
    { label: "Tổng chi", value: ledger.costs },
  ];

  return (
    <main className="mx-auto max-w-5xl px-5 py-9 sm:px-8 sm:py-14">
      <header className="mb-7 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Lời/lỗ sân cầu</h1>
          <p className="mt-2 text-sm text-[#496357]">{ledger.sessionCount} buổi đã ghi nhận{ledger.provisional && " · Lũy kế tạm tính"}</p>
        </div>
        <form action={lockLedger}>
          <button type="submit" className={linkClass}>Khóa sổ</button>
        </form>
      </header>

      <dl className="grid gap-3 sm:grid-cols-3">
        {cards.map(({ label, value, signed }) => (
          <div key={label} className={`rounded-2xl border border-[#dce5d8] px-5 py-5 ${signed ? "bg-[#e7f1e6]" : "bg-white"}`}>
            <dt className="text-sm font-medium text-[#496357]">{label}</dt>
            <dd className="mt-2 text-2xl font-extrabold"><Amount value={value} signed={signed} /></dd>
          </div>
        ))}
      </dl>

      <section className="mt-9 space-y-3" aria-labelledby="ledger-months">
        <h2 id="ledger-months" className="mb-4 text-xl font-extrabold">Theo tháng</h2>
        {ledger.months.length
          ? ledger.months.map((month) => <MonthDetails key={month.month} data={month} />)
          : <p className="rounded-2xl border border-[#dce5d8] bg-white p-5 text-sm text-[#496357]">Sổ chưa có buổi nào.</p>}
      </section>

      {ledger.pageCount > 1 && <nav aria-label="Phân trang theo tháng" className="mt-6 grid grid-cols-3 items-center gap-2 text-sm">
        <div>{ledger.page > 1 &&
          <Link className={linkClass} href={ledger.page === 2 ? "/loi-lo" : `/loi-lo?page=${ledger.page - 1}`} prefetch={false}>Mới hơn</Link>}
        </div>
        <span className="text-center text-[#496357]">Trang {ledger.page}/{ledger.pageCount}</span>
        <div className="text-right">{ledger.page < ledger.pageCount &&
          <Link className={linkClass} href={`/loi-lo?page=${ledger.page + 1}`} prefetch={false}>Cũ hơn</Link>}
        </div>
      </nav>}
    </main>
  );
}
