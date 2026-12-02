import "./env.js"; // must be first
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { AgentNotConfiguredError, chat } from "./agent.js";
import { client } from "./db.js";
import { addToSchedule } from "../tools/addToSchedule.js";
import { getSchedule } from "../tools/getSchedule.js";
import { searchTalks } from "../tools/searchTalks.js";
import { InputError, requireString } from "../tools/shared.js";

const app = express();
app.use(cors());
app.use(express.json());

app.post("/api/chat", async (req, res) => {
  const userId = requireString(req.body?.userId, "userId");
  const message = requireString(req.body?.message, "message");
  if (message.length > 2000) throw new InputError("message is too long");
  res.json({ reply: await chat(userId, message) });
});

app.get("/api/schedule/:userId", async (req, res) => {
  res.json(await getSchedule(req.params.userId));
});

// Dev-only: call each tool directly so it can be tested with curl.
if (process.env.NODE_ENV !== "production") {
  const tools: Record<string, (body: any) => Promise<unknown>> = {
    searchTalks: (b) => searchTalks({ query: b.query, day: b.day, track: b.track }),
    getSchedule: (b) => getSchedule(b.userId),
    addToSchedule: (b) => addToSchedule(b.userId, b.talkId),
  };

  app.post("/api/tools/:name", async (req, res) => {
    const tool = tools[req.params.name];
    if (!tool) {
      res.status(404).json({ error: `Unknown tool. Try: ${Object.keys(tools).join(", ")}` });
      return;
    }
    res.json(await tool(req.body ?? {}));
  });
}

const onError: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AgentNotConfiguredError) {
    res.status(503).json({ error: err.message });
    return;
  }
  if (err instanceof InputError) {
    res.status(400).json({ error: err.message });
    return;
  }
  console.error(err instanceof Error ? err.message : err);
  res.status(500).json({ error: "Something went wrong" });
};
app.use(onError);

const port = Number(process.env.PORT ?? 3001);
await client.connect();
const server = app.listen(port, () => console.log(`API listening on http://localhost:${port}`));

process.on("SIGINT", async () => {
  server.close();
  await client.close();
  process.exit(0);
});
