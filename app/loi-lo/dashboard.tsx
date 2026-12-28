import Link from "next/link";
import { lockLedger } from "./actions";
import { sessionCosts, type Ledger, type LedgerMonth } from "./data";

const currency = new Intl.NumberFormat("vi-VN", { style: "currency", currency: "VND" });
const nameOrder = new Intl.Collator("vi");
const linkClass = "rounded-lg border border-[#cbd9ce] bg-white px-4 py-2 font-semibold hover:bg-[#edf3eb]";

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
  const attendees = Array.from(new Set(session.attendees)).sort(nameOrder.compare);
  const unnamedAttendees = session.attendanceCount - attendees.length;
  const unnamedAbsences = (session.paidAbsenceCount ?? 0) - session.paidAbsences.length;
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

        <div className="grid gap-4 md:grid-cols-2">
          <section>
            <h4 className="text-sm font-bold">Người lên sân</h4>
            {attendees.length > 0 && <ul className="mt-2 flex flex-wrap gap-1.5 text-sm">
              {attendees.map((name) => <li key={name} className="rounded-lg border border-[#dce5d8] px-2 py-1">{name}</li>)}
            </ul>}
            {unnamedAttendees > 0 && <p className="mt-2 text-sm text-[#496357]">{unnamedAttendees} người chưa ghi tên.</p>}
            {session.attendanceCount === 0 && <p className="mt-2 text-sm text-[#496357]">Buổi này không có người lên sân.</p>}
          </section>

          <section>
            <h4 className="text-sm font-bold">Đã đóng tiền nhưng vắng</h4>
            {session.paidAbsences.length > 0 && <ul className="mt-2 grid gap-y-1 text-sm">
              {session.paidAbsences.map(({ name, note }, index) =>
                <li key={`${name}-${index}`}>{name}{note && <span className="text-[#496357]"> · {note}</span>}</li>,
              )}
            </ul>}
            {unnamedAbsences > 0 && <p className="mt-2 text-sm text-[#496357]">{unnamedAbsences} người chưa ghi tên.</p>}
            {session.paidAbsences.length === 0 && unnamedAbsences === 0 &&
              <p className="mt-2 text-sm text-[#496357]">Sổ chưa ghi nhận trường hợp nào.</p>}
          </section>
        </div>

        {session.note && <p className="rounded-lg bg-[#f6f8f4] p-3 text-sm text-[#496357]">{session.note}</p>}
      </div>
    </details>
  );
}

function MonthlyRoster({ sessions }: { sessions: LedgerMonth["sessions"] }) {
  const attendance = new Map<string, string[]>();

  for (const session of sessions) {
    for (const name of new Set(session.attendees)) {
      const dates = attendance.get(name) ?? [];
      dates.push(dayLabel(session.playedOn));
      attendance.set(name, dates);
    }
  }

  return (
    <details className="group/roster rounded-xl border border-[#dce5d8] bg-white">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-sm font-semibold hover:bg-[#f3f7f1] [&::-webkit-details-marker]:hidden">
        Danh sách cả tháng
        <span aria-hidden="true" className="text-[#496357] group-open/roster:rotate-180">⌄</span>
      </summary>
      <div className="grid gap-5 border-t border-[#e4ebe1] p-4 md:grid-cols-2">
        <section>
          <h3 className="font-bold">Người lên sân</h3>
          {attendance.size ? <ul className="mt-2 grid gap-y-2 text-sm">
            {Array.from(attendance).sort(([a], [b]) => nameOrder.compare(a, b)).map(([name, dates]) =>
              <li key={name} className="flex flex-wrap justify-between gap-x-3 gap-y-1">
                <span>{name}</span>
                <span className="text-[#496357]">{dates.join(", ")}</span>
              </li>,
            )}
          </ul> : <p className="mt-2 text-sm text-[#496357]">Sổ chưa có danh sách tên cho tháng này.</p>}
          {sessions.some((session) => new Set(session.attendees).size < session.attendanceCount) &&
            <p className="mt-3 text-sm text-[#496357]">Một số buổi chỉ ghi số người hoặc thiếu tên.</p>}
        </section>

        <section>
          <h3 className="font-bold">Đã đóng tiền nhưng vắng</h3>
          {sessions.some((session) => session.paidAbsences.length || session.paidAbsenceCount)
            ? <ul className="mt-2 grid gap-y-2 text-sm">
              {sessions.map((session) => {
                const date = dayLabel(session.playedOn);
                const unnamed = (session.paidAbsenceCount ?? 0) - session.paidAbsences.length;
                return [
                  ...session.paidAbsences.map(({ name, note }, index) =>
                    <li key={`${session.playedOn}-${index}`}>
                      {name} <span className="text-[#496357]">· {date}{note && ` · ${note}`}</span>
                    </li>,
                  ),
                  unnamed > 0 && <li key={`${session.playedOn}-unnamed`}>{unnamed} người chưa ghi tên <span className="text-[#496357]">· {date}</span></li>,
                ];
              })}
            </ul>
            : <p className="mt-2 text-sm text-[#496357]">Sổ chưa ghi nhận trường hợp nào.</p>}
        </section>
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
          <h3 id={`sessions-${data.month}`} className="mb-3 font-bold">Từng buổi</h3>
          <div className="space-y-2">
            {data.sessions.map((session) => <SessionDetails key={session.playedOn} session={session} />)}
          </div>
        </section>

        <MonthlyRoster sessions={data.sessions} />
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
