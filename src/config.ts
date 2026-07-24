export interface Config {
  apiUrl: string;
  clientId: string;
  clientSecret: string;
  scopes: string[];
}

const VALID_SCOPES = ["read", "translate", "push", "health"] as const;

export function loadConfig(): Config {
  const apiUrl = (process.env.SHIPLOCALE_API_URL ?? "https://api.shiplocale.com").replace(/\/+$/, "");
  const clientId = process.env.SHIPLOCALE_CLIENT_ID;
  const clientSecret = process.env.SHIPLOCALE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error(
      "SHIPLOCALE_CLIENT_ID and SHIPLOCALE_CLIENT_SECRET are required. " +
        "Mint an API key in the ShipLocale dashboard: Settings → API Keys → Create."
    );
  }

  const scopes = (process.env.SHIPLOCALE_SCOPES ?? "read translate health")
    .split(/[\s,]+/)
    .filter(Boolean);

  for (const scope of scopes) {
    if (!VALID_SCOPES.includes(scope as (typeof VALID_SCOPES)[number])) {
      throw new Error(`Unknown scope "${scope}" in SHIPLOCALE_SCOPES. Valid scopes: ${VALID_SCOPES.join(", ")}`);
    }
  }
  if (scopes.length === 0) {
    throw new Error("SHIPLOCALE_SCOPES resolved to no scopes.");
  }

  return { apiUrl, clientId, clientSecret, scopes };
}
