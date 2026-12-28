import { boolean, date, integer, jsonb, pgTable, text, timestamp } from "drizzle-orm/pg-core";
import type { z } from "zod";
import type { paidAbsenceSchema } from "../lib/ledger-schema.mjs";
import type { Plan } from "../lib/pledge-config";

type PaidAbsence = z.infer<typeof paidAbsenceSchema>;

export const ledgerSessions = pgTable("ledger_sessions", {
  playedOn: date("played_on").primaryKey(),
  attendanceCount: integer("attendance_count").notNull(),
  attendees: jsonb("attendees").$type<string[]>().notNull(),
  attendeePlans: jsonb("attendee_plans").$type<Partial<Record<string, Plan>>>().notNull().default({}),
  freeAttendeeCount: integer("free_attendee_count"),
  freeAttendees: jsonb("free_attendees").$type<string[]>().notNull().default([]),
  paidAbsenceCount: integer("paid_absence_count"),
  paidAbsences: jsonb("paid_absences").$type<PaidAbsence[]>().notNull(),
  revenue: integer("revenue").notNull(),
  courtCost: integer("court_cost").notNull(),
  shuttleCost: integer("shuttle_cost").notNull(),
  waterCost: integer("water_cost"),
  otherCost: integer("other_cost").notNull(),
  provisional: boolean("provisional").notNull(),
  note: text("note"),
});

export const ledgerAccessSessions = pgTable("ledger_access_sessions", {
  tokenHash: text("token_hash").primaryKey(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const ledgerLoginLimits = pgTable("ledger_login_limits", {
  clientKey: text("client_key").primaryKey(),
  attempts: integer("attempts").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
