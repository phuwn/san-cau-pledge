import { rates } from "@/lib/ledger-fees.mjs";
import { sql } from "drizzle-orm";
import { getDb } from "@/db";
import { ledgerSessions } from "@/db/ledger-schema";
import type { Plan } from "@/lib/pledge-config";
import { hasLedgerAccess } from "./access";

const pageSize = 10;

type LedgerSession = {
  playedOn: string;
  attendanceCount: number;
  attendees: string[];
  attendeeGroupSizes: Record<string, number>;
  attendeePlans: Partial<Record<string, Plan>>;
  freeAttendeeCount: number | null;
  freeAttendees: string[];
  paidAbsenceCount: number | null;
  paidAbsences: (typeof ledgerSessions.$inferSelect)["paidAbsences"];
  revenue: number;
  courtCost: number;
  shuttleCost: number;
  waterCost: number | null;
  otherCost: number;
  provisional: boolean;
  note: string | null;
};

export function sessionCosts(session: LedgerSession) {
  return session.courtCost + session.shuttleCost + (session.waterCost ?? 0) + session.otherCost;
}

export async function loadLedger(pageValue?: string) {
  if (!await hasLedgerAccess()) return null;

  const parsedPage = Number(pageValue);
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const result = await getDb().execute<{
    page: number;
    month_count: number;
    session_count: number;
    revenue: string;
    costs: string;
    provisional: boolean;
    sessions: LedgerSession[];
    month_expenses: Record<string, { amount: number; note: string }>;
  }>(sql`
    -- Start every chargeable seat at the drop-in price, then apply plan discounts.
    -- Include every month in the total, but only send names for the requested page.
    WITH priced AS (
      SELECT s.*,
        (s.attendance_count - coalesce(s.free_attendee_count, jsonb_array_length(s.free_attendees))
          + coalesce(s.paid_absence_count, fees.absent)) * ${rates.dropin}::bigint
          + fees.adjustment AS calculated_revenue
      FROM ${ledgerSessions} s
      CROSS JOIN LATERAL (
        SELECT coalesce(sum(qty) FILTER (WHERE absent), 0)::bigint AS absent,
               coalesce(sum(qty * coalesce(deposit - ${rates.dropin}::bigint, CASE plan
                 WHEN 'full' THEN ${rates.full - rates.dropin}::bigint
                 WHEN 'flex' THEN ${rates.flex - rates.dropin}::bigint
                 ELSE 0 END)), 0)::bigint AS adjustment
        FROM (
          SELECT s.attendee_plans ->> person AS plan,
                 coalesce((s.attendee_group_sizes ->> person)::int, 1)
                   - (s.free_attendees ? person)::int AS qty, false AS absent, null::bigint AS deposit
          FROM jsonb_array_elements_text(s.attendees) AS people(person)
          UNION ALL
          SELECT entry ->> 'plan', coalesce((entry ->> 'count')::int, 1), true,
                 (entry ->> 'depositPerPerson')::bigint
          FROM jsonb_array_elements(s.paid_absences) AS missing(entry)
        ) seats
      ) fees
    ), totals AS (
      SELECT count(DISTINCT date_trunc('month', played_on))::int AS month_count,
             count(*)::int AS session_count,
             coalesce(sum(calculated_revenue), 0) AS revenue,
             coalesce(sum(court_cost::bigint + shuttle_cost + coalesce(water_cost, 0) + other_cost), 0) + coalesce((
               SELECT sum(n.expense_amount)
               FROM ledger_month_notes n
               WHERE EXISTS (
                 SELECT 1 FROM ${ledgerSessions} s
                 WHERE s.played_on >= n.month_start AND s.played_on < n.month_start + interval '1 month'
               )
             ), 0) AS costs,
             coalesce(bool_or(provisional), false) AS provisional
      FROM priced
    ), pagination AS (
      SELECT least(${page}::bigint, greatest(1, (month_count + ${pageSize} - 1) / ${pageSize}))::int AS page
      FROM totals
    ), months AS (
      SELECT date_trunc('month', played_on)::date AS first_day
      FROM ${ledgerSessions}
      GROUP BY first_day
      ORDER BY first_day DESC
      LIMIT ${pageSize}
      OFFSET (SELECT (page - 1) * ${pageSize} FROM pagination)
    )
    SELECT totals.*, pagination.page,
           coalesce((
             SELECT jsonb_agg(jsonb_build_object(
               'playedOn', s.played_on,
               'attendanceCount', s.attendance_count,
               'attendees', s.attendees,
               'attendeeGroupSizes', s.attendee_group_sizes,
               'attendeePlans', s.attendee_plans,
               'freeAttendeeCount', s.free_attendee_count,
               'freeAttendees', s.free_attendees,
               'paidAbsenceCount', s.paid_absence_count,
               'paidAbsences', s.paid_absences,
               'revenue', s.calculated_revenue,
               'courtCost', s.court_cost,
               'shuttleCost', s.shuttle_cost,
               'waterCost', s.water_cost,
               'otherCost', s.other_cost,
               'provisional', s.provisional,
               'note', s.note
             ) ORDER BY s.played_on DESC)
             FROM months
             JOIN priced s
               ON s.played_on >= months.first_day
              AND s.played_on < months.first_day + interval '1 month'
           ), '[]'::jsonb) AS sessions,
           coalesce((
             SELECT jsonb_object_agg(to_char(n.month_start, 'YYYY-MM'), jsonb_build_object('amount', n.expense_amount, 'note', n.note))
             FROM months JOIN ledger_month_notes n ON n.month_start = months.first_day
           ), '{}'::jsonb) AS month_expenses
    FROM totals CROSS JOIN pagination
  `);
  const [row] = result.rows;

  const months = new Map<string, LedgerSession[]>();
  for (const session of row.sessions) {
    const month = session.playedOn.slice(0, 7);
    const sessions = months.get(month) ?? [];
    sessions.push(session);
    months.set(month, sessions);
  }

  return {
    revenue: Number(row.revenue),
    costs: Number(row.costs),
    provisional: row.provisional,
    sessionCount: row.session_count,
    page: row.page,
    pageCount: Math.ceil(row.month_count / pageSize),
    months: Array.from(months, ([month, sessions]) => ({
      month,
      sessions,
      expense: row.month_expenses[month],
      revenue: sessions.reduce((sum, session) => sum + session.revenue, 0),
      costs: sessions.reduce((sum, session) => sum + sessionCosts(session), row.month_expenses[month]?.amount ?? 0),
      provisional: sessions.some((session) => session.provisional),
    })),
  };
}

export type Ledger = NonNullable<Awaited<ReturnType<typeof loadLedger>>>;
export type LedgerMonth = Ledger["months"][number];
