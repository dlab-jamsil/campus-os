type TimeRange = { startsAt: string; endsAt: string };

export function exactTime({ startsAt, endsAt }: TimeRange) {
  return startsAt.slice(0, 5) + "–" + endsAt.slice(0, 5);
}
