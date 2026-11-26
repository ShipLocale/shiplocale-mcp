#!/usr/bin/env node
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { loadConfig } from "./config.js";
import { ShipLocaleClient } from "./client.js";
import { registerReadTools } from "./tools/read.js";
import { registerDraftTools } from "./tools/draft.js";
import { registerMediaReadTools, registerMediaWriteTools } from "./tools/media.js";
import { registerHealthTools } from "./tools/health.js";
import { registerPushTools } from "./tools/push.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const client = new ShipLocaleClient(config);

  const server = new McpServer({
    name: "shiplocale",
    version: "0.2.1",
  });

  registerReadTools(server, client);
  registerMediaReadTools(server, client);
  if (config.scopes.includes("translate")) {
    registerDraftTools(server, client);
    registerMediaWriteTools(server, client);
  }
  if (config.scopes.includes("health")) registerHealthTools(server, client);
  if (config.scopes.includes("push")) registerPushTools(server, client);

  await server.connect(new StdioServerTransport());
  console.error(`shiplocale-mcp connected (${config.apiUrl}, scopes: ${config.scopes.join(" ")})`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
