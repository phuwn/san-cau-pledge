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

function MonthDetails({ data }: { data: LedgerMonth }) {
  const [year, month] = data.month.split("-");
  const balance = data.revenue - data.costs;
  const hasOtherCosts = data.sessions.some((session) => session.otherCost > 0);
  const attendance = new Map<string, string[]>();

  for (const session of data.sessions) {
    for (const name of new Set(session.attendees)) {
      const dates = attendance.get(name) ?? [];
      dates.push(dayLabel(session.playedOn));
      attendance.set(name, dates);
    }
  }

  return (
    <details className="group rounded-2xl border border-[#dce5d8] bg-white">
      <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-4 gap-y-2 px-5 py-5 hover:bg-[#f3f7f1] group-open:rounded-t-2xl [&::-webkit-details-marker]:hidden sm:px-7">
        <span className="flex-1 font-bold">Tháng {Number(month)}/{year}</span>
        {data.provisional && <span className="rounded-full bg-[#fff3d8] px-2.5 py-1 text-xs font-semibold text-[#785320]">Tạm tính</span>}
        <strong><Amount value={balance} signed /></strong>
        <span aria-hidden="true" className="text-[#496357] group-open:rotate-180">⌄</span>
      </summary>
      <div className="space-y-6 border-t border-[#e4ebe1] px-5 py-5 sm:px-7">
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[#496357]">
          <span>{data.sessions.length} buổi</span>
          <span>Thu <Amount value={data.revenue} /></span>
          <span>Chi <Amount value={data.costs} /></span>
        </div>

        <div className="grid gap-5 md:grid-cols-2">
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
            {data.sessions.some((session) => new Set(session.attendees).size < session.attendanceCount) &&
              <p className="mt-3 text-sm text-[#496357]">Một số buổi chỉ ghi số người hoặc thiếu tên.</p>}
          </section>

          <section>
            <h3 className="font-bold">Đã đóng tiền nhưng vắng</h3>
            {data.sessions.some((session) => session.paidAbsences.length || session.paidAbsenceCount)
              ? <ul className="mt-2 grid gap-y-2 text-sm">
                {data.sessions.map((session) => {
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

        <div className="overflow-x-auto rounded-xl border border-[#e4ebe1]">
          <table className="w-full text-left text-sm">
            <caption className="bg-[#f3f7f1] px-3 py-2 text-left font-bold">Thu chi từng buổi</caption>
            <thead className="border-b border-[#e4ebe1] text-xs text-[#496357]">
              <tr>
                {["Ngày", "Lên sân", "Thu", "Sân", "Cầu", "Nước",
                  ...(hasOtherCosts ? ["Chi khác"] : []), "Lời/lỗ"].map((label) =>
                  <th key={label} scope="col" className="whitespace-nowrap px-3 py-2">{label}</th>,
                )}
              </tr>
            </thead>
            <tbody>
              {data.sessions.map((session) => <tr className="border-b border-[#e4ebe1] last:border-0" key={session.playedOn}>
                <th scope="row" className="whitespace-nowrap px-3 py-2.5">{dayLabel(session.playedOn)}</th>
                <td className="px-3 py-2.5">{session.attendanceCount}</td>
                <td className="px-3 py-2.5"><Amount value={session.revenue} /></td>
                <td className="px-3 py-2.5"><Amount value={session.courtCost} /></td>
                <td className="px-3 py-2.5"><Amount value={session.shuttleCost} /></td>
                <td className="whitespace-nowrap px-3 py-2.5">{session.waterCost === null ? "Chưa rõ" : <Amount value={session.waterCost} />}</td>
                {hasOtherCosts &&
                  <td className="px-3 py-2.5"><Amount value={session.otherCost} /></td>}
                <td className="px-3 py-2.5 font-semibold"><Amount value={session.revenue - sessionCosts(session)} signed /></td>
              </tr>)}
            </tbody>
          </table>
        </div>

        {data.sessions.some((session) => session.note) &&
          <ul className="grid gap-y-2 text-sm text-[#496357]">
            {data.sessions.map((session) => session.note &&
              <li key={session.playedOn}><strong>{dayLabel(session.playedOn)}</strong> · {session.note}</li>,
            )}
          </ul>}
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
