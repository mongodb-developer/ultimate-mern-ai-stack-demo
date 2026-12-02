# Prompts

These are the prompts from the video, in order. Paste each one into your coding agent to build the conference concierge from an empty folder.

Before you start, you need:

- Node.js
- A coding agent that supports MCP
- An Anthropic API key for the app's agent

You don't need an Atlas account until Step 4.

## Step 1: Set the rules and make a plan

Create an empty folder, run `git init`, and copy [AGENTS.md](AGENTS.md) into it. Start your coding agent and switch to plan mode. If your agent doesn't have a plan mode, ask for a plan and tell it not to change any files yet.

> Plan a conference concierge app for a two-day conference on Thursday and Friday. Attendees chat with an agent that recommends talks, adds them to their schedule, and remembers past conversations. The agent needs three tools: search talks by meaning, with optional day and track filters; get my schedule; and add a talk to my schedule, with a conflict check. We'll build it one step at a time, so just save the plan to PLAN.md for now.

Review the plan, push back on anything you don't like, and approve it.

## Step 2: Create a database

> Create an Atlas Ephemeral Cluster for this project and connect the MongoDB MCP server to it. Here are the docs: <https://www.mongodb.com/docs/atlas/tutorial/create-ephemeral-cluster/>

When the agent finishes, reload your agent's MCP servers and confirm the `mongodb` server is connected. In Claude Code, exit, restart with `claude --continue`, approve the project's `mongodb` server, and run `/mcp`.

## Step 3: Load the talks and search them by meaning

> Generate 60 realistic talks for our Thursday and Friday conference, and load them into the database. Include a talk about burnout and a few AI talks on Thursday afternoon, and two data talks that start at the same time on Friday morning.

> Create a vector search index on the talk abstracts, with day and track as filters. Let me know when it's ready, and I'll try the first search.

> Search the talks for "I'm exhausted and I've lost my love of coding."

## Step 4: Claim your cluster and lock it down

These steps happen in your browser, not in the coding agent:

1. Open the claim URL from `.env`, and sign in to Atlas or create an account.
2. Choose an organization. Under network access, remove `0.0.0.0/0` and allow only your IP address. Click **Claim Cluster**.
3. Go to the organization's billing page and add a payment method. This raises the automated embedding limit from 3 queries per minute to 2,000.
4. In `AGENTS.md`, replace the rate limit rule with: "Vector search is no longer limited to 3 queries per minute. Keep test searches small anyway."

Next, connect the Atlas MCP server:

1. In Atlas, go to **Organization Settings** > **App Connections**, and turn on **Allow users to connect AI clients**. Set **Access level for AI clients** to **Read and write access**, and click **Allow**. This setting applies to the whole organization, so use an organization made for this project.
2. Connect the Atlas MCP server to your coding agent and sign in with your Atlas account. In Claude Code, run `/plugin install mongodb-atlas@claude-plugins-official`, then `/reload-plugins`. Run `/mcp`, select **plugin:mongodb-atlas:mongodb-atlas**, select **Authenticate**, and click **Authorize** in the browser.

> Use the Atlas MCP server to create a database user for the app that can only access the conf database, and switch the app to it.

## Step 5: Build the Express API and the tools

> Build the API and the three tools from the plan, and test each one with curl. We'll add the agent next.

## Step 6: Give the agent a brain and a memory

Add your Anthropic API key to `.env` as `CONCIERGE_API_KEY`. Do this yourself, so the key never appears in the chat.

> Now build the agent and the chat route.

## Step 7: Build the React front end

Optional: add Anthropic's `frontend-design` skill. In Claude Code, run `/plugin` and install it.

> Build the front end. Make it look like a real conference app, not a template.

## Run it end to end

Start the app and try these in the browser chat:

1. "Which data talks should my team see Friday morning?"
2. "Add all of them."
3. Refresh the page, then ask: "Which talk couldn't you add, and why?"

Then ask your coding agent to show you where everything lives:

> Show me my schedule in the database, and how many checkpoints the agent has saved for me.
