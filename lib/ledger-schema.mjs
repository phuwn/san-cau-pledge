import { z } from "zod";

const money = z.number().int().min(0).max(2147483647);
const personName = z.string().trim().min(1).max(120);
const note = z.string().trim().min(1).max(1200);
const plan = z.enum(["full", "flex", "dropin"]);

export const paidAbsenceSchema = z.object({
  name: personName,
  plan: plan.optional(),
  count: z.number().int().min(1).max(2147483647).optional(),
  note: note.optional(),
}).strict();

const sessionSchema = z.object({
  playedOn: z.string().date(),
  attendanceCount: z.number().int().min(0).max(2147483647),
  attendees: z.array(personName).default([]),
  attendeeGroupSizes: z.record(personName, z.number().int().min(2).max(2147483647)).default({}),
  attendeePlans: z.record(personName, plan).default({}),
  freeAttendeeCount: z.number().int().min(0).max(2147483647).nullable().default(null),
  freeAttendees: z.array(personName).default([]),
  pollVotes: z.object({
    going: z.array(personName),
    bringing: z.array(personName),
    away: z.array(personName),
    guests: z.array(personName).optional(),
  }).strict().nullable().default(null),
  paidAbsenceCount: z.number().int().min(0).max(2147483647).nullable().default(null),
  paidAbsences: z.array(paidAbsenceSchema).default([]),
  revenue: money,
  courtCost: money,
  shuttleCost: money,
  waterCost: money.nullable(),
  otherCost: money.default(0),
  provisional: z.boolean().default(false),
  note: note.nullable().default(null),
}).strict().refine(
  (session) => session.attendees.reduce((count, name) => count + (Object.hasOwn(session.attendeeGroupSizes, name) ? session.attendeeGroupSizes[name] : 1), 0) <= session.attendanceCount &&
    (session.paidAbsenceCount === null || session.paidAbsences.reduce((count, entry) => count + (entry.count ?? 1), 0) <= session.paidAbsenceCount),
  { message: "Số tên vượt quá số người ghi nhận." },
).refine(
  (session) => Object.keys(session.attendeeGroupSizes).every((name) => session.attendees.includes(name)) &&
    Object.keys(session.attendeePlans).every((name) => session.attendees.includes(name)),
  { path: ["attendeePlans"], message: "Hạng và số người trong nhóm phải khớp với danh sách lên sân." },
).refine(
  (session) => session.freeAttendees.every((name) => session.attendees.includes(name)) &&
    (session.freeAttendeeCount === null ||
      (session.freeAttendees.length <= session.freeAttendeeCount && session.freeAttendeeCount <= session.attendanceCount)),
  { path: ["freeAttendees"], message: "Suất miễn phí phải khớp với danh sách và số người lên sân." },
).refine(
  (session) => session.waterCost !== null || session.provisional,
  { path: ["provisional"], message: "Buổi chưa rõ tiền nước phải được đánh dấu tạm tính." },
);

export const ledgerImportSchema = z.array(sessionSchema).nonempty().refine(
  (sessions) => new Set(sessions.map(({ playedOn }) => playedOn)).size === sessions.length,
  { message: "Mỗi ngày chỉ được có một bản ghi." },
);
