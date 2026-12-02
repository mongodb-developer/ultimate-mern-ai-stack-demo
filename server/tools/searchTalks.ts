import { sessions } from "../src/db.js";
import { DAYS, InputError, TRACKS, requireString, type Day, type Track } from "./shared.js";

export interface SearchTalksInput {
  query: string;
  day?: Day;
  track?: Track;
}

/**
 * Semantic search over talk abstracts. Atlas embeds the query text with
 * voyage-4, so there is no embedding code here. Returns up to 10 talks.
 */
export async function searchTalks(input: SearchTalksInput) {
  const query = requireString(input.query, "query");
  const filter: Record<string, string> = {};
  if (input.day !== undefined) {
    if (!DAYS.includes(input.day)) throw new InputError(`day must be one of ${DAYS.join(", ")}`);
    filter.day = input.day;
  }
  if (input.track !== undefined) {
    if (!TRACKS.includes(input.track)) throw new InputError(`track must be one of ${TRACKS.join(", ")}`);
    filter.track = input.track;
  }

  return sessions
    .aggregate([
      {
        $vectorSearch: {
          index: "talks_vector",
          path: "abstract",
          query: { text: query },
          numCandidates: 100,
          limit: 10,
          ...(Object.keys(filter).length > 0 && { filter }),
        },
      },
      {
        $project: {
          title: 1, speaker: 1, day: 1, start: 1, end: 1, track: 1, room: 1, abstract: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ])
    .toArray();
}
