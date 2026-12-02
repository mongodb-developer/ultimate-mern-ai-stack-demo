# Conference Concierge — Plan

## Context
We're building a demo app for a two-day conference (Thursday and Friday). Attendees chat with an agent that recommends talks, adds them to their schedule, and remembers past conversations. We'll build it one step at a time, and each step under **Build steps** gets its own approval.

## Stack and layout
- TypeScript everywhere. npm workspaces: `client/` (React + Vite) and `server/` (Express + LangGraph.js). A root `package.json` runs both with `concurrently`.
- Latest stable packages. Run `npm outdated` after each install. If a package must be held back, note it and the reason under **Held-back packages** at the end of this file.
- Main server packages: `express`, `cors`, `dotenv`, `mongodb`, `@langchain/langgraph`, `@langchain/langgraph-checkpoint-mongodb`, `@langchain/anthropic`, `@langchain/core`, `zod`, `tsx`.

```
client/src/        App.tsx, ChatPanel.tsx, SchedulePanel.tsx, api.ts
server/src/        index.ts (Express), db.ts (one shared MongoClient), agent.ts (StateGraph)
server/tools/      searchTalks.ts, getSchedule.ts, addToSchedule.ts
data/sessions.json talk data that the MongoDB MCP server loads
.env               CONCIERGE_API_KEY, CONCIERGE_MODEL, MONGODB_URI (in .gitignore)
mongodb-mcp.json   MCP connection config, read through MDB_MCP_CONFIG (in .gitignore)
```

## Data model (database `conf`)
**sessions**: one document per talk.
```json
{ "_id": "T01", "title": "...", "speaker": "...", "abstract": "...",
  "day": "Thursday", "track": "AI", "room": "Hall A",
  "start": "09:00", "end": "09:45" }
```
- Times are zero-padded 24-hour `HH:MM` strings, so plain string comparison orders them correctly.
- 60 talks: 2 days × 6 slots (09:00, 10:00, 11:00, 13:00, 14:00, 15:00, each 45 minutes) × 5 rooms. Tracks: AI, Web, Data, DevOps, Career. Talks in the same slot overlap, which gives the conflict check something to catch.
- Demo cases: four AI talks on Thursday afternoon (T16, T21, T22, T26). A burnout talk (T30) at Thursday 15:00, the same time as an AI talk (T26). Two Data talks at Friday 10:00 (T36, T37).

**schedules**: one document per attendee.
```json
{ "_id": "<userId>", "talkIds": ["T01", "T07"], "updatedAt": "..." }
```

**Chat memory**: `MongoDBSaver` from `@langchain/langgraph-checkpoint-mongodb`, `dbName: "conf"`, with `thread_id = userId`.

**Vector index** on `sessions`, named `talks_vector`: automated embedding of `abstract` with `voyage-4`, plus filter fields `day` and `track`. The app sends query text, not vectors, and has no embedding code.

## User identity (no login)
The browser creates a UUID on first visit and stores it in `localStorage`. Every API call sends it. The server uses it as the schedule `_id` and the checkpointer `thread_id`. The chat panel starts empty on each page load. The agent still remembers earlier conversations through the checkpointer.

## Agent tools (plain functions in `server/tools`)
1. **`searchTalks({ query, day?, track? })`** runs `$vectorSearch` on `talks_vector` with the query text, a `limit` of 10, and an optional `filter` on `day`/`track`. Returns title, speaker, day, time, track, room, the full abstract, and the search score.
2. **`getSchedule(userId)`** reads `schedules`, looks up the talks, and returns them sorted by day, then start time. Returns an empty list if the attendee has no schedule yet.
3. **`addToSchedule(userId, talkId)`**:
   - Returns `not_found` if the talk doesn't exist and `already_added` if it's already on the schedule.
   - **Conflict check:** two talks conflict if they're on the same `day` and `existing.start < new.end && new.start < existing.end`. On a conflict it returns `conflict` with the conflicting talk and doesn't add anything.
   - Otherwise it adds the talk and returns `added`. The write only succeeds if the schedule is unchanged since the check (`updateOne({_id, talkIds: <list it checked>}, {$push: ...})`); if another add got there first, it re-reads and checks again. This matters because the model can ask for several adds in one turn, and `ToolNode` runs them in parallel.

During development, `POST /api/tools/:name` calls each function directly so it can be tested with curl before the agent uses it.

## Agent graph (`server/src/agent.ts`)
- `StateGraph(MessagesAnnotation)` with a `model` node and a `tools` node. No prebuilt agent: no `createAgent` or `createReactAgent`.
- `model` node: `ChatAnthropic({ apiKey: CONCIERGE_API_KEY, model: CONCIERGE_MODEL ?? "claude-haiku-5-5" }).bindTools(tools)`. A system prompt gives the conference dates (Thursday and Friday) and tells the agent to:
  - use search results instead of making up talks
  - confirm before adding a talk
  - add talks one at a time, in the order the attendee asked, and never put two overlapping talks on the schedule
  - explain any conflict
- The model is bound with `tool_choice: { type: "auto", disable_parallel_tool_use: true }`, so it makes at most one tool call per step. Two adds in one message happen one after the other, and the first one asked for wins a conflict.
- `tools` node: `ToolNode` runs the tool calls. It's only a node, not a prebuilt agent. Each tool is a thin `tool()` wrapper around the plain function with a zod schema. The tools read `userId` from `config.configurable`, not from the model's arguments, so the model can't act on another attendee's schedule.
- Edges: `START → model`. Then a conditional edge: if the last message has tool calls, go to `tools`; otherwise go to `END`. Finally, `tools → model`.
- Claude settings: `CONCIERGE_API_KEY`, `CONCIERGE_MODEL`, and an optional `CONCIERGE_BASE_URL` for a gateway. The Anthropic SDK also merges headers from `ANTHROPIC_CUSTOM_HEADERS`, which a coding agent's shell may set with its own `x-api-key`, so the agent sets `x-api-key` explicitly in `clientOptions.defaultHeaders`.
- Compile with the MongoDB checkpointer. Invoke with `{ configurable: { thread_id: userId, userId } }`.

## API (`server/src/index.ts`)
- `POST /api/chat` `{ userId, message }` → `{ reply }`
- `GET /api/schedule/:userId` → the attendee's talks, for the My Schedule panel
- `POST /api/tools/:name` → dev-only route for curl testing

## UI
Two panels side by side:
- **Chat:** message list and input. Starts empty on each page load.
- **My Schedule:** grouped into Thursday and Friday, sorted by time. It reloads after every chat reply, so talks the agent adds show up right away.

## Database
The database is an Atlas ephemeral M0 cluster, created through the unauthenticated `ephemeralClusters:create` API. Its connection string, cluster ID, and claim URL are in `.env`. The MCP server reads its connection string from `mongodb-mcp.json`, and `.mcp.json` points `MDB_MCP_CONFIG` at that file. An unclaimed cluster is paused 48 hours after it's created and deleted after 7 days. To keep it, open the claim URL in a browser; only a person can claim it.

The cluster has been claimed. The app connects as `concierge-app`, a database user with `readWrite` on `conf` only, scoped to this cluster. Its connection string is `MONGODB_URI` in `.env`. The MCP server still uses the original admin user from `mongodb-mcp.json`, because it needs to create indexes.

## Visual design
Venue wayfinding signage. Overpass (a typeface based on US highway signs) for everything. The page is a cool grey with ink text; signal yellow marks the main action and keyboard focus. My Schedule is a navy sign board where each day is a line and each time slot is a stop: booked stops take their track's color (AI violet, Web blue, Data green, DevOps orange, Career pink), open slots are hollow, and lunch is a dash. A stop the concierge just added draws a ring once. On narrow screens, Chat and My schedule become two views with a switcher. Run both apps with `npm run dev` (client on http://localhost:5173, which proxies `/api` to the server on 3001).

## Build steps (one at a time)
1. ✅ **Scaffold:** set up the workspaces, the latest packages, `npm outdated`, `.gitignore` (`.env`, `mongodb-mcp.json`, `node_modules`, `dist`), and `.env.example` with placeholder values only.
2. **MongoDB MCP:** create `mongodb-mcp.json` with the user's help (they paste the connection string into the file, not into the chat). Point `MDB_MCP_CONFIG` at it and check that the MCP server connects to `conf`.
3. ✅ **Data:** write `data/sessions.json` and load it into `conf.sessions` with the MCP insert tool. Verify the count and spot-check a few documents.
4. ✅ **Vector index:** use MCP to create `talks_vector` (automated embedding with voyage-4 on `abstract`, filters on `day` and `track`). Wait until it's ready.
5. ✅ **Server + `searchTalks`:** set up Express, the shared Mongo client, and the tool route. Test with curl, **one search at a time, at most 3 per minute**. Test a plain query, then one with a day + track filter.
6. ✅ **`getSchedule` + `addToSchedule`:** test with curl. Cover an empty schedule, an add, a duplicate, a conflict, and a talk that doesn't exist.
7. ✅ **Agent graph + `/api/chat`:** build the StateGraph and checkpointer. Test with curl: ask for a recommendation, add a talk, then send a follow-up that relies on memory.
8. ✅ **UI:** build the chat panel and My Schedule panel and wire them to the API.
9. **End-to-end check:** run the app, have a conversation, add talks, trigger a conflict, reload the page, and confirm two things: the chat is empty, and the agent still remembers the earlier conversation.

## Verification
- Test each tool with curl before it's wired to the agent (steps 5–6).
- Agent: a multi-turn curl session with the same `userId` shows memory across requests, and the schedule in MongoDB matches what the agent says.
- UI: manual pass as described in step 9.
- Never print, echo, or log connection strings, claim URLs, or API keys.

## Held-back packages
- **mongodb 6.x** (latest is 7.x): `@langchain/langgraph-checkpoint-mongodb` 1.5.2, the latest version, depends on `mongodb@^6.21`. The app and the checkpointer share one `MongoClient`, so they must use the same driver. Move to 7.x when the checkpointer supports it.
