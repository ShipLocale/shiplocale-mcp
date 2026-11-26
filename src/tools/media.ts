import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ShipLocaleClient } from "../client.js";
import { json } from "./util.js";

/** The six device types ScreenshotDeviceType defines; slots are keyed by one of these. */
const DEVICE_TYPES = ["IPhone69", "IPhoneDuo", "IPad13", "AndroidPhone", "Android7In", "Android10In"] as const;

const deviceType = z.enum(DEVICE_TYPES);

/** Google Play tops out at 8 slots, App Store at 10; the API rejects the rest per device. */
const slotIndex = z.number().int().min(1).max(10).describe("Slot index, 1-based (max 10 App Store, 8 Google Play)");

interface AssetPage {
  total?: number;
  page?: number;
  pageSize?: number;
  items?: Record<string, unknown>[];
}

/**
 * The signed preview/thumbnail URLs are ~200 chars each and expire in an hour, so a full page
 * of them is mostly noise for an agent that only needs ids and dimensions to pick an image.
 */
function stripUrls<T extends Record<string, unknown>>(row: T, keys: string[]): Record<string, unknown> {
  const out: Record<string, unknown> = { ...row };
  for (const key of keys) delete out[key];
  return out;
}

/**
 * The workspace media library (read) and screenshot slot assignment (scope:translate).
 *
 * Assets are workspace-owned — one upload is reusable across every app, variant, locale and
 * slot — so listing them takes no appId. Slots are app-scoped and genuinely need one.
 */
export function registerMediaReadTools(server: McpServer, client: ShipLocaleClient): void {
  server.registerTool(
    "list_media_folders",
    {
      title: "List media folders",
      description:
        "List the whole media-library folder tree for the workspace, with per-folder asset counts. Folders are workspace-wide, shared across every app. Use the returned folder IDs to filter list_media.",
      annotations: { readOnlyHint: true },
    },
    async () => json(await client.request("GET", "/api/workspace/asset-folders"))
  );

  server.registerTool(
    "list_media",
    {
      title: "List media assets",
      description:
        "List uploaded images in the workspace media library. Returns each asset's ID (needed by assign_screenshot_slot), name, dimensions, size, and how many slots already use it. Omit folderId to search the whole library.",
      inputSchema: {
        folderId: z.string().optional().describe('Folder ID (GUID), or "root" for unfiled assets; omit for all folders'),
        search: z.string().optional().describe("Filter by asset name (case-insensitive substring)"),
        sort: z
          .enum(["name", "-name", "size", "-size", "uploaded", "-uploaded"])
          .optional()
          .describe("Sort order; defaults to newest uploaded first"),
        page: z.number().int().min(0).optional().describe("Zero-based page number"),
        pageSize: z.number().int().min(1).max(200).optional().describe("Items per page (default 25, max 200)"),
        includeUrls: z
          .boolean()
          .optional()
          .describe("Include signed preview/thumbnail URLs (1-hour expiry). Off by default — only ask for them to actually look at the images."),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ folderId, search, sort, page, pageSize, includeUrls }) => {
      const result = await client.request<AssetPage>("GET", "/api/workspace/assets", {
        query: { folderId, search, sort, page, pageSize: pageSize ?? 25 },
      });
      if (includeUrls || !result?.items) return json(result);
      return json({
        ...result,
        items: result.items.map((item) => stripUrls(item, ["previewUrl", "thumbnailUrl"])),
      });
    }
  );

  server.registerTool(
    "get_screenshot_slots",
    {
      title: "Get screenshot slots",
      description:
        "List an app's screenshot slots and which media asset each one holds. A slot with locale null is the base slot shared by every locale; a slot with a locale overrides it for that locale only. Read this before assigning, to see what is already in place.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID) from list_apps"),
        variantId: z.string().optional().describe("Listing variant ID; omit for the production variant"),
        deviceType: deviceType.optional().describe("Return only this device's slots"),
        includeUrls: z
          .boolean()
          .optional()
          .describe("Include signed preview/thumbnail URLs (1-hour expiry). Off by default."),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ appId, variantId, deviceType: device, includeUrls }) => {
      const slots = await client.request<Record<string, unknown>[]>(
        "GET",
        `/api/apps/${appId}/screenshots/slots`,
        { query: { variantId } }
      );
      if (!Array.isArray(slots)) return json(slots);
      const filtered = device ? slots.filter((s) => s.deviceType === device) : slots;
      if (includeUrls) return json(filtered);
      return json(filtered.map((s) => stripUrls(s, ["assetPreviewUrl", "assetThumbnailUrl"])));
    }
  );
}

export function registerMediaWriteTools(server: McpServer, client: ShipLocaleClient): void {
  server.registerTool(
    "assign_screenshot_slot",
    {
      title: "Assign a media asset to a screenshot slot",
      description:
        "Put a media-library image into one screenshot slot, creating the slot if it does not exist yet. Get blobAssetId from list_media. Omit locale to set the base slot used by every locale; pass one to override a single locale. This only assigns the source image — the screenshot itself is not rendered until a render is enqueued in the ShipLocale dashboard.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        deviceType,
        slotIndex,
        blobAssetId: z.string().describe("Media asset ID (GUID) from list_media"),
        variantId: z.string().optional().describe("Listing variant ID; omit for the production variant"),
        locale: z.string().optional().describe('Locale to override, e.g. "de-DE"; omit for the base slot'),
      },
    },
    async ({ appId, deviceType: device, slotIndex: index, blobAssetId, variantId, locale }) =>
      json(
        await client.request("PUT", `/api/apps/${appId}/screenshots/slots/${device}/${index}`, {
          query: { variantId },
          body: { blobAssetId, locale },
        })
      )
  );

  server.registerTool(
    "clear_screenshot_slot",
    {
      title: "Clear a screenshot slot",
      description:
        "Remove the image assigned to one screenshot slot. The asset itself stays in the media library. Omit locale to clear the base slot; pass one to clear that locale's override.",
      inputSchema: {
        appId: z.string().describe("App ID (GUID)"),
        deviceType,
        slotIndex,
        variantId: z.string().optional().describe("Listing variant ID; omit for the production variant"),
        locale: z.string().optional().describe('Locale override to clear, e.g. "de-DE"; omit for the base slot'),
      },
    },
    async ({ appId, deviceType: device, slotIndex: index, variantId, locale }) =>
      json(
        await client.request("PUT", `/api/apps/${appId}/screenshots/slots/${device}/${index}`, {
          query: { variantId },
          body: { blobAssetId: null, locale },
        })
      )
  );
}
