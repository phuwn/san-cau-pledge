import { rates } from "./ledger-fees.mjs";

export type Plan = "full" | "flex" | "dropin";

export type PledgeMonth = {
  key: string;
  label: string;
  dates: { value: string; day: string }[];
  opensOn: string;
  deadline: string;
  fullPlanClosesOn: string;
};

const PLEDGE_TIME_ZONE = "Asia/Ho_Chi_Minh";
const DEADLINE_DAY = 5;
const OPEN_DAYS_BEFORE_DEADLINE = 10;
const DROP_IN_PRICE = rates.dropin;
const FLEX_PRICE_PER_SESSION = rates.flex;
const FULL_PRICE_PER_SESSION = rates.full;

const dayFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: PLEDGE_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function getPledgeToday(now = new Date()) {
  const parts = dayFormatter.formatToParts(now);
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function utcDateKey(date: Date) {
  return date.toISOString().slice(0, 10);
}

function getPledgeMonth(year: number, monthIndex: number): PledgeMonth {
  const first = new Date(Date.UTC(year, monthIndex, 1));
  const firstSunday = 1 + (7 - first.getUTCDay()) % 7;
  const month = first.getUTCMonth();
  const dates: PledgeMonth["dates"] = [];

  for (let day = firstSunday; day <= 31; day += 7) {
    const date = new Date(Date.UTC(year, monthIndex, day));
    if (date.getUTCMonth() !== month) break;
    const value = utcDateKey(date);
    dates.push({ value, day: value.slice(8, 10) });
  }

  const deadline = utcDateKey(new Date(Date.UTC(year, monthIndex, DEADLINE_DAY)));
  return {
    key: utcDateKey(first).slice(0, 7),
    label: `tháng ${month + 1}/${first.getUTCFullYear()}`,
    dates,
    opensOn: utcDateKey(new Date(Date.UTC(year, monthIndex, DEADLINE_DAY - OPEN_DAYS_BEFORE_DEADLINE))),
    deadline,
    fullPlanClosesOn: dates[0].value < deadline ? dates[0].value : deadline,
  };
}

export function getPledgeCalendar(today: string) {
  // Use UTC for date-only arithmetic. "Today" is already a Vietnam calendar date.
  const current = new Date(`${today}T00:00:00Z`);
  const year = current.getUTCFullYear();
  const month = current.getUTCMonth();
  const upcoming = getPledgeMonth(year, month + 1);
  const activeMonth = today >= upcoming.opensOn ? month + 1 : month;
  const primary = activeMonth === month + 1 ? upcoming : getPledgeMonth(year, month);
  const previous = today < primary.dates[0].value ? getPledgeMonth(year, activeMonth - 1) : null;
  return { primary, previous };
}

export function formatPledgeDate(date: string) {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`;
}

export function getVoteUnavailableReason(date: string, month: PledgeMonth, today: string) {
  if (date <= today) return "past";
  if (date === month.dates[0].value && today >= month.deadline) return "walkin";
  return null;
}

export function quoteSelection(sessionCount: number, month: PledgeMonth, today: string) {
  if (sessionCount < 1 || sessionCount > month.dates.length) return null;
  if (sessionCount === month.dates.length && today < month.fullPlanClosesOn) {
    return {
      plan: "full" as const,
      name: "Trụ tháng",
      amount: sessionCount * FULL_PRICE_PER_SESSION,
      pricePerSession: FULL_PRICE_PER_SESSION,
      badge: "Tự động lên Trụ tháng",
    };
  }
  if (sessionCount === 1) {
    return {
      plan: "dropin" as const,
      name: "Vãng lai",
      amount: DROP_IN_PRICE,
      pricePerSession: DROP_IN_PRICE,
      badge: "1 buổi",
    };
  }
  return {
    plan: "flex" as const,
    name: "Lịch linh hoạt",
    amount: sessionCount * FLEX_PRICE_PER_SESSION,
    pricePerSession: FLEX_PRICE_PER_SESSION,
    badge: `${sessionCount} buổi`,
  };
}

export function planName(plan: Plan) {
  if (plan === "full") return "Trụ tháng";
  if (plan === "flex") return "Lịch linh hoạt";
  return "Vãng lai";
}
