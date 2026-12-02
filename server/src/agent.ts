import { ChatAnthropic } from "@langchain/anthropic";
import { AIMessage, HumanMessage, SystemMessage } from "@langchain/core/messages";
import type { RunnableConfig } from "@langchain/core/runnables";
import { tool } from "@langchain/core/tools";
import { END, MessagesAnnotation, START, StateGraph } from "@langchain/langgraph";
import { ToolNode } from "@langchain/langgraph/prebuilt";
import { MongoDBSaver } from "@langchain/langgraph-checkpoint-mongodb";
import { z } from "zod";
import { addToSchedule } from "../tools/addToSchedule.js";
import { getSchedule } from "../tools/getSchedule.js";
import { searchTalks } from "../tools/searchTalks.js";
import { DAYS, TRACKS } from "../tools/shared.js";
import { client } from "./db.js";

const SYSTEM_PROMPT = `You are the Conference Concierge for a two-day developer conference on Thursday and Friday.
Talks run 45 minutes, starting at 09:00, 10:00, 11:00, 13:00, 14:00, and 15:00. Tracks: ${TRACKS.join(", ")}.

How to help:
- Recommend talks only from search_talks results. Never invent talks, speakers, times, or rooms.
- Search returns up to 10 talks ranked by relevance. Recommend the few that clearly fit, not all 10.
- Use the day and track filters when the attendee mentions a day, a time of day, or a topic area.
- When you mention a talk, include its title, day, start time, and room.
- Before adding a talk, confirm with the attendee unless they have clearly asked you to add it.
- When adding more than one talk, add them one at a time, in the order the attendee asked.
- Never put two talks that overlap on the schedule. If add_to_schedule reports a conflict, explain which talk it overlaps and offer to suggest alternatives.
- Use get_my_schedule when the attendee asks about their schedule or before planning around it.
- You remember earlier conversations with this attendee. Use what they told you about their interests.
- Keep replies short and friendly. Use plain text with simple lists.`;

/** The attendee's ID comes from the server, never from the model's arguments. */
function userIdFrom(config: RunnableConfig): string {
  const userId = config.configurable?.userId;
  if (typeof userId !== "string") throw new Error("userId missing from config");
  return userId;
}

const tools = [
  tool(async (input) => searchTalks(input), {
    name: "search_talks",
    description:
      "Search conference talks by meaning. Describe what the attendee wants in plain language. Optionally filter by day and track. Returns up to 10 talks with IDs, times, rooms, and abstracts.",
    schema: z.object({
      query: z.string().describe("What the attendee is looking for, in plain language"),
      day: z.enum(DAYS).optional().describe("Only return talks on this day"),
      track: z.enum(TRACKS).optional().describe("Only return talks in this track"),
    }),
  }),
  tool(async (_input, config) => getSchedule(userIdFrom(config)), {
    name: "get_my_schedule",
    description: "Get the talks on the attendee's schedule, sorted by day and start time.",
    schema: z.object({}),
  }),
  tool(async ({ talkId }, config) => addToSchedule(userIdFrom(config), talkId), {
    name: "add_to_schedule",
    description:
      "Add a talk to the attendee's schedule by its ID (for example T16). Returns added, already_added, not_found, or conflict with the overlapping talk.",
    schema: z.object({ talkId: z.string().describe("The talk's ID, like T16") }),
  }),
];

function buildAgent(apiKey: string) {
  const model = new ChatAnthropic({
    apiKey,
    model: process.env.CONCIERGE_MODEL || "claude-haiku-5-5",
    // Optional gateway or proxy in front of the Claude API.
    ...(process.env.CONCIERGE_BASE_URL && { anthropicApiUrl: process.env.CONCIERGE_BASE_URL }),
    // The Anthropic SDK merges headers from ANTHROPIC_CUSTOM_HEADERS, which a coding
    // agent or shell may set with its own x-api-key. Set ours explicitly so it wins.
    clientOptions: { defaultHeaders: { "x-api-key": apiKey } },
  }).bindTools(tools, {
    // One tool call per step, so adds happen one at a time, in the order asked.
    // ChatAnthropic passes object tool_choice values to the API unchanged, but its
    // type only lists { type: "tool" } objects, so the cast is needed.
    tool_choice: { type: "auto", disable_parallel_tool_use: true } as unknown as "auto",
  });

  const callModel = async (state: typeof MessagesAnnotation.State) => {
    const response = await model.invoke([new SystemMessage(SYSTEM_PROMPT), ...state.messages]);
    return { messages: [response] };
  };

  // Loop back to the model while it asks for tools; stop when it answers.
  const nextStep = (state: typeof MessagesAnnotation.State) => {
    const last = state.messages.at(-1);
    return AIMessage.isInstance(last) && last.tool_calls?.length ? "tools" : END;
  };

  return new StateGraph(MessagesAnnotation)
    .addNode("model", callModel)
    .addNode("tools", new ToolNode(tools))
    .addEdge(START, "model")
    .addConditionalEdges("model", nextStep, ["tools", END])
    .addEdge("tools", "model")
    .compile({ checkpointer: new MongoDBSaver({ client, dbName: "conf" }) });
}

let agent: ReturnType<typeof buildAgent> | undefined;

/** Send one attendee message and return the agent's reply. Memory is keyed by userId. */
export async function chat(userId: string, message: string): Promise<string> {
  if (!agent) {
    // Don't fall back to ANTHROPIC_API_KEY from the shell; the app uses its own key.
    const apiKey = process.env.CONCIERGE_API_KEY;
    if (!apiKey) throw new AgentNotConfiguredError("CONCIERGE_API_KEY is not set in .env");
    agent = buildAgent(apiKey);
  }

  try {
    const result = await agent.invoke(
      { messages: [new HumanMessage(message)] },
      { configurable: { thread_id: userId, userId }, recursionLimit: 15 },
    );
    return result.messages.at(-1)?.text ?? "";
  } catch (err) {
    if ((err as { status?: number }).status === 401) {
      throw new AgentNotConfiguredError("Anthropic rejected CONCIERGE_API_KEY. Check the key in .env.");
    }
    throw err;
  }
}

export class AgentNotConfiguredError extends Error {}
