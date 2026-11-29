import { desc, eq, like, or, sql } from "drizzle-orm";
import { ensureDb, getDb } from "../../../db";
import { pledges } from "../../../db/schema";
import { getPledgeCalendar, getPledgeToday, getVoteUnavailableReason, quoteSelection } from "../../../lib/pledge-config";

function safeDates(value: string) {
  try { const dates = JSON.parse(value); return Array.isArray(dates) ? dates.filter((date): date is string => typeof date === "string") : []; }
  catch { return []; }
}
function publicName(name: string) {
  const parts = name.trim().split(/\s+/);
  return parts.length <= 1 ? (parts[0] ?? "Người chơi") : `${parts[0]} ${parts.at(-1)?.slice(0, 1)}.`;
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const pledgeId = params.get("id");
    if (pledgeId) {
      await ensureDb();
      const [pledge] = await getDb()
        .select({ id: pledges.id, reference: pledges.reference, plan: pledges.plan, selectedDates: pledges.selectedDates, amount: pledges.amount, status: pledges.status })
        .from(pledges)
        .where(eq(pledges.id, pledgeId))
        .limit(1);
      return pledge
        ? Response.json({ pledge: { ...pledge, selectedDates: safeDates(pledge.selectedDates) } })
        : Response.json({ error: "Không tìm thấy pledge." }, { status: 404 });
    }
    const { primary, previous } = getPledgeCalendar(getPledgeToday());
    const requestedMonth = params.get("month");
    const month = requestedMonth === null
      ? primary
      : [primary, previous].find(period => period?.key === requestedMonth);
    if (!month) return Response.json({ error: "Tháng này không có trong lịch đang hiển thị." }, { status: 404 });

    const allowedDates = new Set(month.dates.map(date => date.value));
    await ensureDb();
    const rows = await getDb()
      .select({ name: pledges.name, plan: pledges.plan, selectedDates: pledges.selectedDates, status: pledges.status })
      .from(pledges)
      // Dates are stored as quoted strings in a JSON array.
      .where(or(...month.dates.map(({ value }) => like(pledges.selectedDates, `%"${value}"%`))))
      .orderBy(desc(pledges.createdAt))
      .limit(100);
    const dates = Object.fromEntries([...allowedDates].map(date => [date, 0]));
    const participants = Object.fromEntries([...allowedDates].map(date => [date, [] as Array<{ name: string; plan: string }>]));
    const recent: Array<{ name: string; plan: string; seatCount: number }> = [];
    let totalPledges = 0;
    let totalCommitted = 0;
    let reportedPayments = 0;
    for (const row of rows) {
      const activeDates = new Set(safeDates(row.selectedDates).filter(date => allowedDates.has(date)));
      if (activeDates.size === 0) continue;
      totalPledges += 1;
      if (row.status !== "reported" && row.status !== "confirmed") continue;

      const name = publicName(row.name);
      for (const date of activeDates) {
        dates[date] += 1;
        participants[date].push({ name, plan: row.plan });
      }
      totalCommitted += activeDates.size;
      reportedPayments += 1;
      if (recent.length < 8) recent.push({ name, plan: row.plan, seatCount: activeDates.size });
    }
    return Response.json({ stats: { totalPledges, reportedPayments, totalCommitted, dates, participants, recent } });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Không thể tải dữ liệu pledge." }, { status: 500 }); }
}

export async function POST(request: Request) {
  try {
    const body = await request.json() as { name?: unknown; contact?: unknown; selectedDates?: unknown } | null;
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    const contact = typeof body?.contact === "string" ? body.contact.trim() : "";
    if (name.length < 2 || name.length > 60) return Response.json({ error: "Tên cần từ 2–60 ký tự." }, { status: 400 });
    if (contact.length > 100) return Response.json({ error: "Thông tin liên hệ quá dài." }, { status: 400 });

    const requestedDates: unknown[] = Array.isArray(body?.selectedDates) ? body.selectedDates : [];
    if (requestedDates.length === 0 || !requestedDates.every((date): date is string => typeof date === "string")) {
      return Response.json({ error: "Hãy chọn ít nhất một Chủ nhật hợp lệ." }, { status: 400 });
    }
    const selectedDates = [...new Set(requestedDates)];
    const today = getPledgeToday();
    const { primary, previous } = getPledgeCalendar(today);
    const month = [primary, previous].find(period => period?.key === selectedDates[0].slice(0, 7));
    if (!month || selectedDates.some(date => !month.dates.some(session => session.value === date))) {
      return Response.json({ error: "Hãy chọn các Chủ nhật trong cùng một tháng đang hiển thị." }, { status: 400 });
    }

    const unavailable = selectedDates.map(date => getVoteUnavailableReason(date, month, today));
    if (unavailable.includes("past")) {
      return Response.json({ error: "Chỉ có thể đăng ký các buổi sau hôm nay." }, { status: 400 });
    }
    if (unavailable.includes("walkin")) {
      return Response.json({ error: "Chủ nhật đầu tiên chỉ nhận vãng lai tại sân sau hạn chốt Trụ tháng." }, { status: 400 });
    }
    const quote = quoteSelection(selectedDates.length, month, today);
    if (!quote) return Response.json({ error: "Hãy chọn ít nhất một Chủ nhật hợp lệ." }, { status: 400 });

    await ensureDb();
    const id = crypto.randomUUID(), reference = `SC${id.replaceAll("-", "").slice(0, 8).toUpperCase()}`;
    const [created] = await getDb().insert(pledges).values({ id, reference, name, contact, plan: quote.plan, selectedDates: JSON.stringify(selectedDates), seatCount: selectedDates.length, amount: quote.amount }).returning();
    return Response.json({ pledge: { ...created, selectedDates } }, { status: 201 });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Không thể tạo pledge." }, { status: 500 }); }
}

export async function PATCH(request: Request) {
  try {
    await ensureDb();
    const body = await request.json() as { id?: string; action?: string };
    if (!body.id || body.action !== "report_payment") return Response.json({ error: "Yêu cầu không hợp lệ." }, { status: 400 });
    const [updated] = await getDb().update(pledges).set({ status: "reported", reportedAt: sql`CURRENT_TIMESTAMP` }).where(eq(pledges.id, body.id)).returning({ id: pledges.id, status: pledges.status });
    return updated ? Response.json({ pledge: updated }) : Response.json({ error: "Không tìm thấy pledge." }, { status: 404 });
  } catch (error) { return Response.json({ error: error instanceof Error ? error.message : "Không thể cập nhật pledge." }, { status: 500 }); }
}
