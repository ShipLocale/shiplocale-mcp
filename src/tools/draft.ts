import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ShipLocaleClient } from "../client.js";
import { FIELD_TYPES } from "../limits.js";
import { json } from "./util.js";

const fieldType = z.enum(FIELD_TYPES);

/**
 * Tools that mutate only ShipLocale's local draft layer (scope:translate).
 * Nothing here writes to App Store Connect or Google Play.
 */
export function registerDraftTools(server: McpServer, client: ShipLocaleClient): void {
  server.registerTool(
    "update_app_copy",
    {
      title: "Update base-language copy (local draft)",
      description:
        "Upsert the base-language text of one metadata field in ShipLocale's local draft. Does NOT touch the live store listing. Respect get_character_limits. Pass iapProductId to set an IAP display name.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        fieldType,
        text: z.string(),
        variantId: z.string().optional().describe("Listing variant ID; omit for the production variant"),
        iapProductId: z.string().optional().describe("IAP product ID when editing IapDisplayName"),
      },
    },
    async ({ appId, fieldType, text, variantId, iapProductId }) =>
      json(
        await client.request("PUT", `/api/apps/${appId}/copy`, {
          query: { variantId },
          body: { fieldType, text, iapProductId },
        })
      )
  );

  server.registerTool(
    "update_localization",
    {
      title: "Edit one localization row (local draft)",
      description:
        "Edit a specific localization row (base or translated text) by its ID from get_app_metadata / get_release_notes. Set approve:true to mark it Approved — pushes only pick up Approved rows.",
      inputSchema: {
        localizationId: z.string().describe("Localization row ID (GUID)"),
        text: z.string(),
        approve: z.boolean().optional().describe("Mark the row Approved"),
      },
    },
    async ({ localizationId, text, approve }) =>
      json(await client.request("PUT", `/api/localizations/${localizationId}`, { body: { text, approve } }))
  );

  server.registerTool(
    "translate_field",
    {
      title: "AI-translate a field (async job)",
      description:
        "Start an async AI translation job for one metadata field into target locales. Results are cached; set force:true to re-translate unchanged copy. Counts against daily translation caps.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        fieldType,
        locales: z.array(z.string()).describe('Target locales, e.g. ["de-DE", "ja"]'),
        force: z.boolean().optional().describe("Re-translate even if cached"),
        variantId: z.string().optional(),
        iapProductId: z.string().optional(),
      },
    },
    async ({ appId, fieldType, locales, force, variantId, iapProductId }) =>
      json(
        await client.request("POST", `/api/apps/${appId}/translate`, {
          query: { variantId },
          body: { fieldType, locales, force, iapProductId },
        })
      )
  );

  server.registerTool(
    "improve_copy",
    {
      title: "AI-improve copy (returns text, saves nothing)",
      description:
        "Ask ShipLocale's AI to rewrite copy for a field (e.g. shorten, punch up). Returns the improved text for review — it does NOT save anything; follow up with update_app_copy to apply it.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        fieldType,
        action: z.string().describe('Rewrite action, e.g. "improve", "shorten"'),
        sourceText: z.string().describe("The current text to rewrite"),
      },
    },
    async ({ appId, fieldType, action, sourceText }) =>
      json(await client.request("POST", `/api/apps/${appId}/improve-copy`, { body: { fieldType, action, sourceText } }))
  );

  server.registerTool(
    "create_release",
    {
      title: "Create a release (local draft)",
      description:
        "Create a release for a version. Optionally include sourceNotes (commit log or bullet points) that generate_release_notes will turn into polished What's New copy.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        version: z.string().describe('Version string, e.g. "2.4.0"'),
        sourceNotes: z.string().optional().describe("Raw commit log / bullets to draft from"),
      },
    },
    async ({ appId, version, sourceNotes }) =>
      json(await client.request("POST", `/api/apps/${appId}/releases`, { body: { version, sourceNotes } }))
  );

  server.registerTool(
    "update_release_notes",
    {
      title: "Set base-language What's New (local draft)",
      description: "Upsert the base-language What's New text for a release directly.",
      inputSchema: {
        releaseId: z.string().describe("Release ID (GUID)"),
        text: z.string(),
      },
    },
    async ({ releaseId, text }) => json(await client.request("PUT", `/api/releases/${releaseId}/copy`, { body: { text } }))
  );

  server.registerTool(
    "generate_release_notes",
    {
      title: "AI-draft What's New from source notes",
      description:
        "Generate polished base-language What's New copy from the release's sourceNotes (commit log / bullets). Counts against monthly generation caps.",
      inputSchema: { releaseId: z.string().describe("Release ID (GUID)") },
    },
    async ({ releaseId }) => json(await client.request("POST", `/api/releases/${releaseId}/generate`))
  );

  server.registerTool(
    "translate_release_notes",
    {
      title: "AI-translate What's New (async job)",
      description: "Start an async job translating a release's What's New into the app's target locales.",
      inputSchema: { releaseId: z.string().describe("Release ID (GUID)") },
    },
    async ({ releaseId }) => json(await client.request("POST", `/api/releases/${releaseId}/translate`))
  );

  server.registerTool(
    "update_target_languages",
    {
      title: "Set target languages",
      description:
        "Set target translation locales at account level (no appId), app level (appId), or IAP level (appId + productId). App-level changes propagate to same-bundle-ID sibling store rows.",
      inputSchema: {
        targetLocales: z.array(z.string()).describe('Locales, e.g. ["de-DE", "fr-FR", "ja"]'),
        appId: z.string().optional(),
        productId: z.string().optional().describe("IAP product ID (requires appId)"),
      },
    },
    async ({ targetLocales, appId, productId }) => {
      const body = { body: { targetLocales } };
      if (appId && productId) return json(await client.request("PUT", `/api/apps/${appId}/iap-locales/${productId}`, body));
      if (appId) return json(await client.request("PUT", `/api/apps/${appId}/locales`, body));
      return json(await client.request("PUT", "/api/settings/locales", body));
    }
  );

  server.registerTool(
    "update_screenshot_text",
    {
      title: "Set screenshot headline/caption (local draft)",
      description:
        "Set the base-language headline or caption for a screenshot slot. Guidance: headline ≤ 30 chars, caption ≤ 60 (hard cap 200).",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        slotIndex: z.number().int().min(0).describe("Screenshot slot index"),
        textType: z.enum(["Headline", "Caption"]),
        text: z.string(),
        variantId: z.string().optional(),
      },
    },
    async ({ appId, slotIndex, textType, text, variantId }) =>
      json(
        await client.request("PUT", `/api/apps/${appId}/screenshots/texts/${slotIndex}`, {
          query: { variantId },
          body: { textType, text },
        })
      )
  );

  server.registerTool(
    "update_screenshot_translation",
    {
      title: "Override one screenshot text translation",
      description:
        "Manually set one locale's translation of a screenshot headline/caption. Pass an empty string to delete the override so AI can re-translate it.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        textId: z.string().describe("Screenshot text ID from get_screenshot_texts"),
        locale: z.string().describe('Locale, e.g. "de-DE"'),
        text: z.string().describe("Translated text; empty string deletes the override"),
      },
    },
    async ({ appId, textId, locale, text }) =>
      json(
        await client.request("PUT", `/api/apps/${appId}/screenshots/texts/${textId}/translations/${locale}`, {
          body: { text },
        })
      )
  );

  server.registerTool(
    "translate_screenshot_texts",
    {
      title: "AI-translate screenshot texts (async job)",
      description: "Start an async job translating all screenshot headlines/captions into the given locales.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        locales: z.array(z.string()),
        force: z.boolean().optional().describe("Re-translate even if cached"),
        variantId: z.string().optional(),
      },
    },
    async ({ appId, locales, force, variantId }) =>
      json(
        await client.request("POST", `/api/apps/${appId}/screenshots/texts/translate`, {
          query: { variantId },
          body: { locales, force },
        })
      )
  );
}
