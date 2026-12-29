import { readFile } from "node:fs/promises";
import { neon } from "@neondatabase/serverless";
import { ledgerImportSchema } from "../lib/ledger-schema.mjs";

const [file, option, ...extra] = process.argv.slice(2);
if (!file || (option !== undefined && option !== "--check") || extra.length) {
  throw new Error("Usage: node scripts/import-ledger.mjs <file.json> [--check]");
}

const sessions = ledgerImportSchema.parse(JSON.parse(await readFile(file, "utf8")));
if (option === "--check") {
  console.log(`Validated ${sessions.length} ledger sessions.`);
} else {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL chưa được cấu hình.");
  const sql = neon(process.env.DATABASE_URL);
  const schema = await readFile(new URL("../db/ledger.sql", import.meta.url), "utf8");
  const statements = schema.split(";").map((statement) => statement.trim()).filter(Boolean);

  await sql.transaction([
    ...statements.map((statement) => sql.query(statement)),
    sql`
      INSERT INTO ledger_sessions (
        played_on, attendance_count, attendees, attendee_group_sizes, attendee_plans, free_attendee_count, free_attendees,
        poll_votes, paid_absence_count, paid_absences,
        revenue, court_cost, shuttle_cost, water_cost, other_cost, provisional, note
      )
      SELECT "playedOn", "attendanceCount", attendees, "attendeeGroupSizes", "attendeePlans", "freeAttendeeCount", "freeAttendees",
             "pollVotes", "paidAbsenceCount", "paidAbsences",
             revenue, "courtCost", "shuttleCost", "waterCost", "otherCost", provisional, note
      FROM jsonb_to_recordset(${JSON.stringify(sessions)}::jsonb) AS data(
        "playedOn" date,
        "attendanceCount" integer,
        attendees jsonb,
        "attendeeGroupSizes" jsonb,
        "attendeePlans" jsonb,
        "freeAttendeeCount" integer,
        "freeAttendees" jsonb,
        "pollVotes" jsonb,
        "paidAbsenceCount" integer,
        "paidAbsences" jsonb,
        revenue integer,
        "courtCost" integer,
        "shuttleCost" integer,
        "waterCost" integer,
        "otherCost" integer,
        provisional boolean,
        note text
      )
      ON CONFLICT (played_on) DO UPDATE SET
        attendance_count = excluded.attendance_count,
        attendees = excluded.attendees,
        attendee_group_sizes = excluded.attendee_group_sizes,
        attendee_plans = excluded.attendee_plans,
        free_attendee_count = excluded.free_attendee_count,
        free_attendees = excluded.free_attendees,
        poll_votes = excluded.poll_votes,
        paid_absence_count = excluded.paid_absence_count,
        paid_absences = excluded.paid_absences,
        revenue = excluded.revenue,
        court_cost = excluded.court_cost,
        shuttle_cost = excluded.shuttle_cost,
        water_cost = excluded.water_cost,
        other_cost = excluded.other_cost,
        provisional = excluded.provisional,
        note = excluded.note
    `,
  ]);

  console.log(`Imported ${sessions.length} ledger sessions.`);
}
