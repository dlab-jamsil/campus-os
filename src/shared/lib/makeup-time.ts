type TimeRange = { startsAt: string; endsAt: string; slotKey?: string };

export function exactTime({ startsAt, endsAt }: TimeRange) {
  return startsAt.slice(0, 5) + "–" + endsAt.slice(0, 5);
}

// Only the staff hourly picker uses the next hour for :50 slots. Keep bookings and full sessions exact.
export function makeupTime(slot: TimeRange) {
  const start = Number(slot.startsAt.slice(0, 2));
  const end = Number(slot.endsAt.slice(0, 2));
  if (!slot.slotKey || end !== start + 1 || slot.startsAt.slice(3, 5) !== "50" || slot.endsAt.slice(3, 5) !== "50") {
    return exactTime(slot);
  }
  const hour = (value: number) => String(value).padStart(2, "0") + ":00";
  return hour(start + 1) + "–" + hour(end + 1);
}
