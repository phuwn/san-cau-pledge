// Per-session VND. Grouped guests represent separate seats, including paid absences.
export const rates = { full: 65000, flex: 67500, dropin: 75000 };

export function sessionFees(session) {
  const counts = { full: 0, flex: 0, dropin: 0 };
  const free = new Set(session.freeAttendees);
  let unnamed = session.attendanceCount;
  let absent = 0;
  let depositCount = 0;
  let deposits = 0;
  for (const name of session.attendees) {
    const size = session.attendeeGroupSizes[name] ?? 1;
    unnamed -= size;
    counts[session.attendeePlans[name] ?? "dropin"] += size - Number(free.has(name));
  }
  for (const entry of session.paidAbsences) {
    const size = entry.count ?? 1;
    if (entry.depositPerPerson != null) {
      depositCount += size;
      deposits += size * entry.depositPerPerson;
    } else {
      counts[entry.plan ?? "dropin"] += size;
    }
    absent += size;
  }
  const unnamedAbsent = (session.paidAbsenceCount ?? absent) - absent;
  const unnamedFree = (session.freeAttendeeCount ?? free.size) - free.size;
  if (unnamedFree > unnamed || unnamedAbsent < 0 || unnamedFree < 0) {
    throw new Error("Số suất chưa ghi tên không khớp với danh sách.");
  }
  counts.dropin += unnamed - unnamedFree + unnamedAbsent;
  const payerCount = counts.full + counts.flex + counts.dropin + depositCount;
  const revenue = deposits + counts.full * rates.full + counts.flex * rates.flex + counts.dropin * rates.dropin;
  return { counts, payerCount, revenue, unnamed, unnamedAbsent, unnamedFree };
}
