import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ShipLocaleClient } from "../client.js";
import { FIELD_LIMITS, SCREENSHOT_TEXT_GUIDANCE } from "../limits.js";
import { json } from "./util.js";

export function registerReadTools(server: McpServer, client: ShipLocaleClient): void {
  server.registerTool(
    "list_apps",
    {
      title: "List apps",
      description: "List all apps in the ShipLocale portfolio, with their store (AppStore/GooglePlay), bundle ID, and base language.",
      annotations: { readOnlyHint: true },
    },
    async () => json(await client.request("GET", "/api/apps"))
  );

  server.registerTool(
    "list_variants",
    {
      title: "List listing variants",
      description:
        "List A/B listing variants for an app. Most metadata tools accept an optional variantId; omitting it targets the production variant.",
      inputSchema: { appId: z.string().describe("App ID (GUID) from list_apps") },
      annotations: { readOnlyHint: true },
    },
    async ({ appId }) => json(await client.request("GET", `/api/apps/${appId}/variants`))
  );

  server.registerTool(
    "get_app_metadata",
    {
      title: "Get app metadata (local draft)",
      description:
        "Get all local-draft metadata localizations for an app: every field (Title, Subtitle, Keywords, Description, PromotionalText, ...) in every locale, with status (Draft/Translated/Approved/Pushed/Failed). Pass iapProductId to read one IAP's display-name rows instead.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        variantId: z.string().optional().describe("Listing variant ID; omit for the production variant"),
        iapProductId: z.string().optional().describe("IAP product ID to read IAP display-name localizations"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ appId, variantId, iapProductId }) =>
      json(await client.request("GET", `/api/apps/${appId}/localizations`, { query: { variantId, iapProductId } }))
  );

  server.registerTool(
    "list_releases",
    {
      title: "List releases",
      description: "List an app's releases (versions) and their What's New drafting state.",
      inputSchema: { appId: z.string().describe("App ID (GUID)") },
      annotations: { readOnlyHint: true },
    },
    async ({ appId }) => json(await client.request("GET", `/api/apps/${appId}/releases`))
  );

  server.registerTool(
    "get_release_notes",
    {
      title: "Get release notes (all locales)",
      description: "Get the What's New text of a release in every locale, with per-locale status.",
      inputSchema: { releaseId: z.string().describe("Release ID (GUID) from list_releases") },
      annotations: { readOnlyHint: true },
    },
    async ({ releaseId }) => json(await client.request("GET", `/api/releases/${releaseId}/localizations`))
  );

  server.registerTool(
    "get_target_languages",
    {
      title: "Get target languages",
      description:
        "Get target translation locales. Three levels, each overridable: account default (no args), app level (appId), or IAP level (appId + productId).",
      inputSchema: {
        appId: z.string().optional().describe("App ID for app-level locales; omit for the account default"),
        productId: z.string().optional().describe("IAP product ID for the IAP-level override (requires appId)"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ appId, productId }) => {
      if (appId && productId) return json(await client.request("GET", `/api/apps/${appId}/iap-locales/${productId}`));
      if (appId) return json(await client.request("GET", `/api/apps/${appId}/locales`));
      return json(await client.request("GET", "/api/settings/locales"));
    }
  );

  server.registerTool(
    "get_screenshot_texts",
    {
      title: "Get screenshot texts",
      description: "Get all screenshot headline/caption base texts and their translations, per slot.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        variantId: z.string().optional().describe("Listing variant ID; omit for the production variant"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ appId, variantId }) =>
      json(await client.request("GET", `/api/apps/${appId}/screenshots/texts`, { query: { variantId } }))
  );

  server.registerTool(
    "get_character_limits",
    {
      title: "Get character limits",
      description:
        "Get ShipLocale's hard character limits per metadata field, plus soft guidance for screenshot headlines/captions. Check these before writing copy.",
      annotations: { readOnlyHint: true },
    },
    async () => json({ fieldLimits: FIELD_LIMITS, screenshotText: SCREENSHOT_TEXT_GUIDANCE })
  );
}
