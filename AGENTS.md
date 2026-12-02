# Conference Concierge

- Stack: TypeScript, React (Vite), Express, Node.js, LangGraph.js, MongoDB Atlas.
- Install the latest stable version of every package, and check with npm outdated. Hold a package back only when another package requires it, and note why in PLAN.md.
- The app's agent uses Claude through @langchain/anthropic. Its settings in .env use a CONCIERGE_prefix, so they never collide with variables your coding agent or shell sets: CONCIERGE_API_KEY (passed to ChatAnthropic as the API key) and CONCIERGE_MODEL (default claude-haiku-5-5).
- Data lives in the MongoDB database conf: talks in sessions, one schedule per attendee in schedules, and chat memory in the LangGraph MongoDB checkpointer, with the user's ID as the thread ID.
- Search uses Atlas Vector Search with automated embedding (voyage-4) on the talk abstracts. The app sends plain text and has no embedding code. Search returns up to 10 talks, so a day and track filter can cover a whole day.
- Load data and create indexes with the MongoDB MCP server, not with seed or index scripts.
- Secrets live in .env, which stays out of git. Never print, echo, or log connection strings, claim URLs, or API keys.
- The MongoDB MCP server gets its connection string from mongodb-mcp.json through MDB_MCP_CONFIG, never from the chat. Keep that file out of git too.
- Vector search queries are no longer limited to 3 per minute, but still keep queries reasonable.
- Build the app's agent as a LangGraph StateGraph: a model node, a tools node, and an edge that loops back to the model while it asks for tools. Don't use a prebuilt agent like createAgent or createReactAgent.
- Agent tools are plain functions in server/tools. Test each one with curl before wiring it to the agent.
- Keep it a simple demo: no login and no test framework. The UI is a chat panel and a My Schedule panel, and the chat starts empty on each page load.
