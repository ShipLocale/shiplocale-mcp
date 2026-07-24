import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ShipLocaleClient } from "../client.js";
import { json } from "./util.js";

/**
 * Store Health tools (scope:health). Diagnostics comparing the local draft /
 * store listing against ShipLocale's health rules (missing locales, stale
 * screenshots, character-limit overruns, ...), plus suppressing individual
 * findings. Nothing here writes to a real store listing.
 */
export function registerHealthTools(server: McpServer, client: ShipLocaleClient): void {
  server.registerTool(
    "get_health_report",
    {
      title: "Get Store Health report",
      description:
        "Get an app's Store Health findings (errors/warnings) with counts. Served from the last stored report; " +
        "if it's missing or stale a background refresh is enqueued and `refreshing: true` is returned — call again shortly.",
      inputSchema: { appId: z.string().describe("App ID (GUID)") },
      annotations: { readOnlyHint: true },
    },
    async ({ appId }) => json(await client.request("GET", `/api/apps/${appId}/health`))
  );

  server.registerTool(
    "refresh_health",
    {
      title: "Force a Store Health refresh",
      description:
        "Force an immediate Store Health re-check, bypassing the normal staleness TTL. Fails with 409 if no store credential is mapped to the app yet.",
      inputSchema: { appId: z.string().describe("App ID (GUID)") },
    },
    async ({ appId }) => json(await client.request("POST", `/api/apps/${appId}/health/refresh`))
  );

  server.registerTool(
    "get_health_overview",
    {
      title: "Get portfolio-wide Store Health overview",
      description:
        "Get every app's latest Store Health error/warning counts in one payload. Pro plan only — fails with 402 otherwise.",
      annotations: { readOnlyHint: true },
    },
    async () => json(await client.request("GET", "/api/health/overview"))
  );

  server.registerTool(
    "set_health_suppression",
    {
      title: "Ignore a Store Health finding",
      description:
        "Suppress a Store Health finding workspace-wide so it stops counting toward errors/warnings, inbox items, and pushes. " +
        "Re-calling with the same checkId refreshes the expiry/reason.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        checkId: z.string().describe("The finding's checkId, from get_health_report"),
        expiresAt: z.string().optional().describe("ISO 8601 timestamp the suppression lapses at; omit to ignore indefinitely"),
        reason: z.string().optional().describe("Why this finding is being ignored"),
      },
    },
    async ({ appId, checkId, expiresAt, reason }) =>
      json(await client.request("POST", `/api/apps/${appId}/health/suppressions`, { body: { checkId, expiresAt, reason } }))
  );

  server.registerTool(
    "clear_health_suppression",
    {
      title: "Un-ignore a Store Health finding",
      description: "Remove a previously set suppression so the finding counts again. Idempotent.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        checkId: z.string().describe("The finding's checkId"),
      },
    },
    async ({ appId, checkId }) =>
      json(await client.request("DELETE", `/api/apps/${appId}/health/suppressions/${encodeURIComponent(checkId)}`))
  );
}
