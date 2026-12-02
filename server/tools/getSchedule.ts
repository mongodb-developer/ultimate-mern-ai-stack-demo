import { schedules, sessions } from "../src/db.js";
import { byDayThenStart, requireString } from "./shared.js";

/** The attendee's talks, sorted by day and start time. Empty if they have none. */
export async function getSchedule(userId: string) {
  const id = requireString(userId, "userId");
  const schedule = await schedules.findOne({ _id: id });
  if (!schedule?.talkIds.length) return [];

  const talks = await sessions
    .find({ _id: { $in: schedule.talkIds } }, { projection: { abstract: 0 } })
    .toArray();
  return talks.sort(byDayThenStart);
}
