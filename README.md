# Conference Concierge

A MERN-stack app with an AI agent that helps attendees plan their days at a two-day developer conference. You chat with the concierge, it recommends talks, adds them to your schedule, and remembers what you told it last time.

This is the companion project to a video on building a MERN-stack + AI agent app. <!-- TODO: add the video link -->

## What it does

- **Finds talks by meaning, not keywords.** Ask for "something on keeping my team from burning out" and it finds the right talk even if those words aren't in the title.
- **Builds your schedule.** The agent adds talks to a My Schedule panel and refuses to double-book you. If two talks overlap, it tells you which one is in the way.
- **Remembers you.** Reload the page and the chat starts empty, but the agent still remembers your earlier conversations.

## Build it from scratch with the prompts

The video builds this whole app with a coding agent, one prompt at a time. [PROMPTS.md](PROMPTS.md) has every prompt from the video, in order, along with the steps you do yourself in between, such as claiming your Atlas cluster and adding your API key.

| Step | What you build |
| --- | --- |
| 1. Set the rules and make a plan | `AGENTS.md` sets the rules, and the agent writes `PLAN.md` |
| 2. Create a database | An Atlas ephemeral cluster, connected to the MongoDB MCP server |
| 3. Load the talks and search them by meaning | 60 talks and a vector search index on their abstracts |
| 4. Claim your cluster and lock it down | A claimed cluster and a database user that can only reach `conf` |
| 5. Build the Express API and the tools | The server and the three tools, each tested with curl |
| 6. Give the agent a brain and a memory | The LangGraph agent, the chat route, and the checkpointer |
| 7. Build the React front end | The chat panel and the My Schedule panel |

To build it yourself, start with an empty folder and follow [PROMPTS.md](PROMPTS.md). To run the finished code in this repo instead, skip to [Run it yourself](#run-it-yourself).

## The stack

| Layer | What it uses |
| --- | --- |
| Client | React and Vite, written in TypeScript |
| Server | Express on Node.js |
| Agent | LangGraph.js with Claude through `@langchain/anthropic` |
| Data | MongoDB Atlas, with Atlas Vector Search and automated embedding (voyage-4) |
| Chat memory | The LangGraph MongoDB checkpointer |

## How the agent works

The agent is a LangGraph `StateGraph` built by hand, not a prebuilt agent. It has two nodes:

1. **model** calls Claude with the conversation and the available tools.
2. **tools** runs whatever tool Claude asked for.

After the model node, the graph checks the last message. If Claude asked for a tool, it goes to the tools node and then loops back to the model. Otherwise, it ends and returns the reply.

The agent has three tools. Each one is a plain function in [`server/tools`](server/tools):

| Tool | What it does |
| --- | --- |
| `searchTalks` | Runs `$vectorSearch` on the talk abstracts, with optional day and track filters. Returns up to 10 talks. |
| `getSchedule` | Returns the attendee's talks, sorted by day and time. |
| `addToSchedule` | Adds a talk unless it's already there, doesn't exist, or overlaps a talk on the schedule. |

The app never computes an embedding. It sends plain query text to Atlas, and Atlas embeds it with voyage-4 using the same model that embedded the abstracts.

There's no login. The browser makes a random ID on first visit and keeps it in `localStorage`. The server uses that ID for the attendee's schedule and as the thread ID for chat memory.

## Project layout

```text
client/src/         React UI: chat panel and My Schedule panel
server/src/         Express server, MongoDB client, and the agent graph
server/tools/       The agent's tools, as plain functions
data/sessions.json  The 60 conference talks
PLAN.md             The build plan, step by step
PROMPTS.md          The prompts from the video, in order
AGENTS.md           Instructions for the coding agent that built this
```

## Run it yourself

### What you need

- Node.js 22 or later
- A Claude API key
- A coding agent that supports MCP, with the [MongoDB MCP server](https://github.com/mongodb-js/mongodb-mcp-server)

You start with an Atlas ephemeral cluster, so you don't need an Atlas account until you claim it in step 4.

### 1. Install packages

```sh
npm install
```

Then copy `.env.example` to `.env`. You'll fill it in as you go.

### 2. Create an Atlas ephemeral cluster

An ephemeral cluster is a free Atlas cluster you can create without an account. Ask your coding agent:

> Create an Atlas Ephemeral Cluster for this project and connect the MongoDB MCP server to it. Here are the docs: <https://www.mongodb.com/docs/atlas/tutorial/create-ephemeral-cluster/>

The agent should save the connection string and claim URL in `.env`, and save the MCP server's connection string in `mongodb-mcp.json`. Both files are in `.gitignore`. Then check that `MDB_MCP_CONFIG` in `.mcp.json` points to the full path of your `mongodb-mcp.json`.

Reload your agent's MCP servers and confirm the `mongodb` server is connected. In Claude Code, exit, restart with `claude --continue`, approve the project's `mongodb` server, and run `/mcp`.

An unclaimed ephemeral cluster is paused after 48 hours and deleted after 7 days, so claim it in step 4 if you want to keep it.

### 3. Load the talks and create the index

This project loads data and creates indexes through the MongoDB MCP server, not with seed scripts. Ask your coding agent to:

- Insert the talks in `data/sessions.json` into the `sessions` collection of the `conf` database.
- Create a vector search index named `talks_vector` on `sessions`, with automated embedding of `abstract` using `voyage-4`, and filter fields `day` and `track`.

Wait until the index is ready before you search. Until you claim the cluster and add a payment method, automated embedding allows only 3 queries per minute.

### 4. Claim your cluster and lock it down

Do these steps in your browser:

1. Open the claim URL from `.env`, and sign in to Atlas or create an account.
2. Choose an organization. Under network access, remove `0.0.0.0/0` and allow only your IP address. Click **Claim Cluster**.
3. Go to the organization's billing page and add a payment method. This raises the automated embedding limit from 3 queries per minute to 2,000.

Next, give the app its own database user. Connect the Atlas MCP server to your coding agent, following [Step 4 in PROMPTS.md](PROMPTS.md#step-4-claim-your-cluster-and-lock-it-down), and ask:

> Use the Atlas MCP server to create a database user for the app that can only access the conf database, and switch the app to it.

### 5. Add your settings

Check that `.env` has these values, and add your Claude API key yourself, so it never appears in the chat:

| Variable | What it's for |
| --- | --- |
| `MONGODB_URI` | Connection string for the app's database user, which has `readWrite` on the `conf` database only. |
| `CONCIERGE_API_KEY` | Your Claude API key. |
| `CONCIERGE_MODEL` | The Claude model. Defaults to `claude-haiku-5-5`. |
| `CONCIERGE_BASE_URL` | Optional. A gateway or proxy URL for the Claude API. |
| `PORT` | The server port. Defaults to `3001`. |

The settings use a `CONCIERGE_` prefix so they don't collide with variables your coding agent or shell already sets.

### 6. Start the app

```sh
npm run dev
```

This starts the server on <http://localhost:3001> and the client on <http://localhost:5173>. Open the client in your browser.

## Try it

Here are a few things to ask the concierge:

- "What AI talks are on Thursday afternoon?"
- "Add the burnout talk to my schedule." Then try to add the AI talk at Thursday 15:00, which overlaps it.
- "I'm into data engineering. What should I see on Friday?"
- Reload the page, then ask "What did I say I was interested in?"

## Test the tools with curl

While the server runs outside production, `POST /api/tools/:name` calls a tool directly. That makes it easy to check a tool before the agent uses it.

```sh
curl -s localhost:3001/api/tools/searchTalks \
  -H 'Content-Type: application/json' \
  -d '{"query": "testing AI features", "day": "Thursday"}'

curl -s localhost:3001/api/tools/addToSchedule \
  -H 'Content-Type: application/json' \
  -d '{"userId": "demo-user", "talkId": "T01"}'

curl -s localhost:3001/api/tools/getSchedule \
  -H 'Content-Type: application/json' \
  -d '{"userId": "demo-user"}'
```

## API

| Route | What it does |
| --- | --- |
| `POST /api/chat` | Sends `{ userId, message }` to the agent and returns `{ reply }`. |
| `GET /api/schedule/:userId` | Returns the attendee's scheduled talks. |
| `POST /api/tools/:name` | Calls a tool directly. Only available outside production. |
