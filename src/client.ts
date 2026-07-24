import type { Config } from "./config.js";

export interface RequestOptions {
  query?: Record<string, string | number | boolean | undefined>;
  body?: unknown;
}

export class ShipLocaleClient {
  private cached: { token: string; expiresAt: number } | null = null;

  constructor(private readonly config: Config) {}

  private async getAccessToken(force = false): Promise<string> {
    if (!force && this.cached && Date.now() < this.cached.expiresAt - 30_000) {
      return this.cached.token;
    }

    const res = await fetch(`${this.config.apiUrl}/connect/token`, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        client_id: this.config.clientId,
        client_secret: this.config.clientSecret,
        scope: this.config.scopes.join(" "),
      }),
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(
        `ShipLocale token request failed (${res.status}). ` +
          `Check SHIPLOCALE_CLIENT_ID/SECRET and that SHIPLOCALE_SCOPES only lists scopes the key was minted with. ${detail}`
      );
    }
    const body = (await res.json()) as { access_token: string; expires_in: number };
    this.cached = { token: body.access_token, expiresAt: Date.now() + body.expires_in * 1000 };
    return this.cached.token;
  }

  async request<T = unknown>(method: string, path: string, options: RequestOptions = {}): Promise<T> {
    const url = new URL(`${this.config.apiUrl}${path}`);
    for (const [key, value] of Object.entries(options.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }

    const send = async (token: string) =>
      fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          ...(options.body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      });

    let res = await send(await this.getAccessToken());
    if (res.status === 401) {
      // Token may have expired server-side; re-fetch once and retry.
      res = await send(await this.getAccessToken(true));
    }

    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      throw new Error(this.describeError(res.status, method, path, detail));
    }

    if (res.status === 204) return undefined as T;
    const text = await res.text();
    if (!text) return undefined as T;
    try {
      return JSON.parse(text) as T;
    } catch {
      return text as T;
    }
  }

  private describeError(status: number, method: string, path: string, detail: string): string {
    let hint = "";
    if (status === 403) {
      hint =
        " The API key is missing the scope this endpoint requires (read / translate / health / push). " +
        "Mint a key with the needed scope in the dashboard and update SHIPLOCALE_SCOPES.";
    } else if (status === 402) {
      hint = " This feature requires an Indie or Pro plan.";
    } else if (status === 429) {
      hint = " Rate or usage limit reached (daily translation / monthly generation caps).";
    }
    return `ShipLocale API ${method} ${path} failed (${status}).${hint} ${detail}`.trim();
  }
}
