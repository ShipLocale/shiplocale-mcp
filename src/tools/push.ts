import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ShipLocaleClient } from "../client.js";
import { json } from "./util.js";

/**
 * Store-push tools (scope:push). These write to the real App Store Connect /
 * Google Play listing and are only registered when SHIPLOCALE_SCOPES includes
 * "push". Reads that support the push workflow (store versions, IAP listings)
 * live here too since they're only useful alongside pushing.
 */
export function registerPushTools(server: McpServer, client: ShipLocaleClient): void {
  server.registerTool(
    "list_store_versions",
    {
      title: "List store app versions",
      description: "List an app's versions on the actual store, to find an editable one before pushing.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        credentialId: z.string().describe("Connected store credential ID (managed in the dashboard credential vault)"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ appId, credentialId }) =>
      json(await client.request("GET", `/api/apps/${appId}/versions`, { query: { credentialId } }))
  );

  server.registerTool(
    "get_store_version_localizations",
    {
      title: "Get live store copy for a version",
      description: "Read the current live/pending store localizations of a version from App Store Connect.",
      inputSchema: {
        versionId: z.string().describe("Store version ID from list_store_versions"),
        credentialId: z.string(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ versionId, credentialId }) =>
      json(await client.request("GET", `/api/versions/${versionId}/localizations`, { query: { credentialId } }))
  );

  server.registerTool(
    "push_version_localization",
    {
      title: "PUSH metadata to App Store Connect",
      description:
        "IRREVERSIBLE: writes metadata fields directly to the live App Store Connect version localization. Only pass the fields you intend to change. Confirm with the user before calling.",
      inputSchema: {
        localizationId: z.string().describe("Store version-localization ID from get_store_version_localizations"),
        credentialId: z.string(),
        title: z.string().optional(),
        subtitle: z.string().optional(),
        keywords: z.string().optional(),
        description: z.string().optional(),
        promotionalText: z.string().optional(),
        whatsNew: z.string().optional(),
      },
      annotations: { destructiveHint: true },
    },
    async ({ localizationId, ...body }) =>
      json(await client.request("PATCH", `/api/version-localizations/${localizationId}`, { body }))
  );

  server.registerTool(
    "list_store_iaps",
    {
      title: "List store IAP products",
      description: "List an app's in-app purchase / subscription products on the store.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        credentialId: z.string(),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ appId, credentialId }) => json(await client.request("GET", `/api/apps/${appId}/iaps`, { query: { credentialId } }))
  );

  server.registerTool(
    "get_store_iap_localizations",
    {
      title: "Get live store IAP localizations",
      description: "Read an IAP product's current store localizations.",
      inputSchema: {
        iapId: z.string().describe("Store IAP ID from list_store_iaps"),
        credentialId: z.string(),
        productType: z.string().optional().describe("Product type, e.g. subscription vs. consumable"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ iapId, credentialId, productType }) =>
      json(await client.request("GET", `/api/iaps/${iapId}/localizations`, { query: { credentialId, productType } }))
  );

  server.registerTool(
    "push_iap_localization",
    {
      title: "PUSH IAP name/description to the store",
      description:
        "IRREVERSIBLE: writes an IAP localization's name and description directly to the store. Confirm with the user before calling.",
      inputSchema: {
        localizationId: z.string().describe("Store IAP-localization ID from get_store_iap_localizations"),
        credentialId: z.string(),
        name: z.string(),
        description: z.string(),
        productType: z.string().optional(),
      },
      annotations: { destructiveHint: true },
    },
    async ({ localizationId, ...body }) =>
      json(await client.request("PATCH", `/api/iap-localizations/${localizationId}`, { body }))
  );

  server.registerTool(
    "push_play_listing",
    {
      title: "PUSH Google Play store listing",
      description:
        'IRREVERSIBLE: writes title / short description / description directly to a Google Play listing. localizationId format is "packageName|language". Confirm with the user before calling.',
      inputSchema: {
        localizationId: z.string().describe('Format: "packageName|language", e.g. "com.example.app|de-DE"'),
        credentialId: z.string(),
        title: z.string(),
        shortDescription: z.string(),
        description: z.string(),
      },
      annotations: { destructiveHint: true },
    },
    async ({ localizationId, ...body }) =>
      json(await client.request("PATCH", `/api/app-listings/${encodeURIComponent(localizationId)}`, { body }))
  );

  server.registerTool(
    "push_play_release_notes",
    {
      title: "PUSH What's New to a Google Play track",
      description:
        "IRREVERSIBLE: pushes What's New text for one locale to a Google Play release track. Confirm with the user before calling.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        packageName: z.string().describe('Android package name, e.g. "com.example.app"'),
        language: z.string().describe('Locale, e.g. "de-DE"'),
        text: z.string().describe("The What's New text for this locale"),
        track: z.string().optional().describe('Play track (default "production")'),
      },
      annotations: { destructiveHint: true },
    },
    async (body) => json(await client.request("POST", "/api/release-notes", { body }))
  );

  server.registerTool(
    "push_screenshots",
    {
      title: "PUSH approved screenshot renders",
      description:
        "IRREVERSIBLE: pushes all approved current screenshot renders for a variant to the store. Confirm with the user before calling.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        credentialId: z.string(),
        variantId: z.string().optional().describe("Listing variant ID; omit for the production variant"),
      },
      annotations: { destructiveHint: true },
    },
    async ({ appId, credentialId, variantId }) =>
      json(
        await client.request("POST", `/api/apps/${appId}/screenshots/renders/push`, {
          query: { credentialId, variantId },
        })
      )
  );
}
