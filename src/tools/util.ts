import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

export function json(data: unknown): CallToolResult {
  return {
    content: [
      {
        type: "text",
        text: data === undefined ? "OK" : JSON.stringify(data, null, 2),
      },
    ],
  };
}
