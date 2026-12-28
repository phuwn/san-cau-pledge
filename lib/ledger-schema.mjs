import { z } from "zod";

const money = z.number().int().min(0).max(2147483647);
const personName = z.string().trim().min(1).max(120);
const note = z.string().trim().min(1).max(1200);
const plan = z.enum(["full", "flex", "dropin"]);

export const paidAbsenceSchema = z.object({
  name: personName,
  plan: plan.optional(),
  note: note.optional(),
}).strict();

const sessionSchema = z.object({
  playedOn: z.string().date(),
  attendanceCount: z.number().int().min(0).max(2147483647),
  attendees: z.array(personName).default([]),
  attendeePlans: z.record(personName, plan).default({}),
  freeAttendeeCount: z.number().int().min(0).max(2147483647).nullable().default(null),
  freeAttendees: z.array(personName).default([]),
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
  (session) => session.attendees.length <= session.attendanceCount &&
    (session.paidAbsenceCount === null || session.paidAbsences.length <= session.paidAbsenceCount),
  { message: "Số tên vượt quá số người ghi nhận." },
).refine(
  (session) => Object.keys(session.attendeePlans).every((name) => session.attendees.includes(name)),
  { path: ["attendeePlans"], message: "Chỉ ghi hạng của người có tên trong danh sách lên sân." },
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
