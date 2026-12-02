export const DAYS = ["Thursday", "Friday"] as const;
export const TRACKS = ["AI", "Web", "Data", "DevOps", "Career"] as const;

export type Day = (typeof DAYS)[number];
export type Track = (typeof TRACKS)[number];

export interface Talk {
  _id: string;
  title: string;
  speaker: string;
  abstract: string;
  day: Day;
  track: Track;
  room: string;
  start: string; // "HH:MM", 24-hour, zero-padded
  end: string;
}

export interface Schedule {
  _id: string; // the attendee's userId
  talkIds: string[];
  updatedAt: Date;
}

/** Bad input from a caller. The API turns it into a 400. */
export class InputError extends Error {}

export function requireString(value: unknown, name: string): string {
  if (typeof value !== "string" || !value.trim()) throw new InputError(`${name} is required`);
  if (value.length > 200) throw new InputError(`${name} is too long`);
  return value.trim();
}

/** Sort talks by day (Thursday first), then start time. */
export function byDayThenStart(a: Talk, b: Talk): number {
  return DAYS.indexOf(a.day) - DAYS.indexOf(b.day) || a.start.localeCompare(b.start);
}
