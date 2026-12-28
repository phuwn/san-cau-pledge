import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";
import { and, eq, gt, lte, or, sql } from "drizzle-orm";
import { cookies, headers } from "next/headers";
import { getDb } from "@/db";
import { ledgerAccessSessions, ledgerLoginLimits } from "@/db/ledger-schema";

const cookieName = "san_cau_ledger";
const sessionLifetime = 12 * 60 * 60;
const maxAttempts = 8;

export function ledgerPasswordConfigured() {
  return Boolean(process.env.LEDGER_PASSWORD);
}

function passwordDigest(password: string) {
  return createHash("sha256").update(password).digest();
}

function sessionKey(token: string, password: string) {
  return createHmac("sha256", password).update("ledger-session:").update(token).digest("hex");
}

function cookieOptions() {
  return {
    path: "/loi-lo",
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
  };
}

export async function hasLedgerAccess() {
  const password = process.env.LEDGER_PASSWORD;
  const token = (await cookies()).get(cookieName)?.value;
  if (!password || !token || !/^[a-f0-9]{64}$/.test(token)) return false;

  const [session] = await getDb().select({ expiresAt: ledgerAccessSessions.expiresAt })
    .from(ledgerAccessSessions)
    .where(and(
      eq(ledgerAccessSessions.tokenHash, sessionKey(token, password)),
      gt(ledgerAccessSessions.expiresAt, sql`now()`),
    ))
    .limit(1);
  return Boolean(session);
}

export async function openLedgerSession(candidate: string) {
  const password = process.env.LEDGER_PASSWORD;
  if (!password) return "Sổ sân chưa được cấu hình mật khẩu.";

  const forwardedIp = process.env.VERCEL === "1"
    ? (await headers()).get("x-vercel-forwarded-for")?.trim()
    : undefined;
  const client = forwardedIp && isIP(forwardedIp) ? forwardedIp : "default";
  const clientKey = createHmac("sha256", password).update("ledger-client:").update(client).digest("hex");
  const windowEnd = sql<Date>`now() + interval '15 minutes'`;
  const db = getDb();
  const [attempt] = await db.insert(ledgerLoginLimits)
    .values({ clientKey, attempts: 1, expiresAt: windowEnd })
    .onConflictDoUpdate({
      target: ledgerLoginLimits.clientKey,
      set: {
        attempts: sql`case when ${ledgerLoginLimits.expiresAt} <= now() then 1 else ${ledgerLoginLimits.attempts} + 1 end`,
        expiresAt: sql`case when ${ledgerLoginLimits.expiresAt} <= now() then ${windowEnd} else ${ledgerLoginLimits.expiresAt} end`,
      },
      setWhere: or(lte(ledgerLoginLimits.expiresAt, sql`now()`), sql`${ledgerLoginLimits.attempts} < ${maxAttempts}`),
    })
    .returning({ clientKey: ledgerLoginLimits.clientKey });
  if (!attempt) return "Bạn đã thử quá nhiều lần. Vui lòng thử lại sau 15 phút.";
  if (!timingSafeEqual(passwordDigest(candidate), passwordDigest(password))) {
    return "Mật khẩu chưa đúng.";
  }

  const token = randomBytes(32).toString("hex");
  await db.batch([
    db.delete(ledgerAccessSessions).where(lte(ledgerAccessSessions.expiresAt, sql`now()`)),
    db.delete(ledgerLoginLimits).where(or(
      eq(ledgerLoginLimits.clientKey, clientKey),
      lte(ledgerLoginLimits.expiresAt, sql`now()`),
    )),
    db.insert(ledgerAccessSessions).values({
      tokenHash: sessionKey(token, password),
      expiresAt: sql`now() + ${sessionLifetime} * interval '1 second'`,
    }),
  ]);
  (await cookies()).set(cookieName, token, { ...cookieOptions(), maxAge: sessionLifetime });
  return null;
}

export async function closeLedgerSession() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  const password = process.env.LEDGER_PASSWORD;
  if (password && token && /^[a-f0-9]{64}$/.test(token)) {
    await getDb().delete(ledgerAccessSessions)
      .where(eq(ledgerAccessSessions.tokenHash, sessionKey(token, password)));
  }
  jar.set(cookieName, "", { ...cookieOptions(), maxAge: 0 });
}
