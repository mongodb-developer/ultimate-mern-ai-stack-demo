import { MongoServerError } from "mongodb";
import { schedules, sessions } from "../src/db.js";
import { requireString } from "./shared.js";

/**
 * Add a talk to the attendee's schedule unless it overlaps a talk already
 * on it. Returns a status the agent can explain to the attendee.
 *
 * The agent can ask for several adds at once, and they run in parallel. To keep
 * two adds from both passing the conflict check, the write only succeeds if the
 * schedule is unchanged since we read it. If it changed, we read and check again.
 */
export async function addToSchedule(userId: string, talkId: string) {
  const id = requireString(userId, "userId");
  const tid = requireString(talkId, "talkId").toUpperCase();

  const talk = await sessions.findOne({ _id: tid }, { projection: { abstract: 0 } });
  if (!talk) return { status: "not_found" as const, talkId: tid };

  for (let attempt = 0; attempt < 5; attempt++) {
    const schedule = await schedules.findOne({ _id: id });
    const talkIds = schedule?.talkIds ?? [];
    if (talkIds.includes(tid)) return { status: "already_added" as const, talk };

    // Two talks conflict when they're on the same day and their times overlap.
    const conflict = await sessions.findOne(
      { _id: { $in: talkIds }, day: talk.day, start: { $lt: talk.end }, end: { $gt: talk.start } },
      { projection: { abstract: 0 } },
    );
    if (conflict) return { status: "conflict" as const, talk, conflictsWith: conflict };

    try {
      const result = await schedules.updateOne(
        { _id: id, talkIds }, // matches only if the list is exactly what we checked
        { $push: { talkIds: tid }, $set: { updatedAt: new Date() } },
        { upsert: !schedule },
      );
      if (result.matchedCount > 0 || result.upsertedCount > 0) return { status: "added" as const, talk };
    } catch (err) {
      // Another add created this attendee's schedule first; read it and try again.
      if (!(err instanceof MongoServerError && err.code === 11000)) throw err;
    }
  }
  throw new Error("The schedule kept changing. Please try again.");
}
