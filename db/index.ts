import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";
import * as schema from "./schema";

let database: NeonHttpDatabase<typeof schema> | undefined;
let initialization: Promise<void> | undefined;

const DECEMBER_DATES = ["2026-12-06", "2026-12-13", "2026-12-20", "2026-12-27"];
const requestedPledge = {
  id: "seed-2026-12-nguyen",
  reference: "SC26NGU1",
  name: "Nguyên",
  plan: "full",
  dates: DECEMBER_DATES,
  amount: 260_000,
} as const;

function databaseUrl() {
  const value = process.env.DATABASE_URL;
  if (!value) {
    throw new Error("DATABASE_URL chưa được cấu hình. Hãy kết nối Neon với project Vercel.");
  }
  return value;
}

export function getDb() {
  database ??= drizzle(neon(databaseUrl()), { schema });
  return database;
}

async function seedRequestedPledge() {
  const sql = neon(databaseUrl());
  const selectedDates = JSON.stringify(requestedPledge.dates);
  const monthPattern = '%"2026-12-%';

  await sql`
    WITH canonical AS (
      SELECT id
      FROM pledges
      WHERE lower(btrim(name)) = lower(${requestedPledge.name})
        AND selected_dates LIKE ${monthPattern}
      ORDER BY created_at ASC, id ASC
      LIMIT 1
    )
    UPDATE pledges
    SET name = ${requestedPledge.name},
        plan = ${requestedPledge.plan},
        selected_dates = ${selectedDates},
        seat_count = ${requestedPledge.dates.length},
        amount = ${requestedPledge.amount},
        status = 'confirmed',
        reported_at = COALESCE(reported_at, CURRENT_TIMESTAMP)
    WHERE id IN (SELECT id FROM canonical)
  `;

  await sql`
    INSERT INTO pledges (id, reference, name, contact, plan, selected_dates, seat_count, amount, status, reported_at)
    SELECT ${requestedPledge.id}, ${requestedPledge.reference}, ${requestedPledge.name}, '', ${requestedPledge.plan},
      ${selectedDates}, ${requestedPledge.dates.length}, ${requestedPledge.amount}, 'confirmed', CURRENT_TIMESTAMP
    WHERE NOT EXISTS (
      SELECT 1
      FROM pledges
      WHERE lower(btrim(name)) = lower(${requestedPledge.name})
        AND selected_dates LIKE ${monthPattern}
    )
    ON CONFLICT (id) DO UPDATE SET
      name = EXCLUDED.name,
      plan = EXCLUDED.plan,
      selected_dates = EXCLUDED.selected_dates,
      seat_count = EXCLUDED.seat_count,
      amount = EXCLUDED.amount,
      status = EXCLUDED.status,
      reported_at = COALESCE(pledges.reported_at, CURRENT_TIMESTAMP)
  `;
}

export function ensureDb() {
  initialization ??= neon(databaseUrl())`
    CREATE TABLE IF NOT EXISTS pledges (
      id text PRIMARY KEY,
      reference text NOT NULL UNIQUE,
      name text NOT NULL,
      contact text NOT NULL DEFAULT '',
      plan text NOT NULL,
      selected_dates text NOT NULL,
      seat_count integer NOT NULL,
      amount integer NOT NULL,
      status text NOT NULL DEFAULT 'pending',
      created_at timestamptz NOT NULL DEFAULT now(),
      reported_at timestamptz
    )
  `.then(seedRequestedPledge);
  return initialization;
}
