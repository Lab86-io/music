import { importPKCS8, SignJWT } from "jose";
import { fetchWithRetry } from "@/lib/http";
import { SITE_URL } from "@/lib/seo";

/** Reads Google Search Console. The key is a service account that can see the property. */

const PROPERTY = `${SITE_URL}/`;
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const ROW_LIMIT = 25_000;

export const hasSearchConsoleKey = () => Boolean(process.env.GSC_SERVICE_ACCOUNT_KEY);

async function getAccessToken(): Promise<string> {
  const key = JSON.parse(process.env.GSC_SERVICE_ACCOUNT_KEY!);
  const assertion = await new SignJWT({
    scope: "https://www.googleapis.com/auth/webmasters.readonly",
  })
    .setProtectedHeader({ alg: "RS256" })
    .setIssuer(key.client_email)
    .setAudience(TOKEN_URL)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(await importPKCS8(key.private_key, "RS256"));
  const response = await fetch(TOKEN_URL, {
    method: "POST",
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!response.ok) throw new Error(`Google sign-in failed: ${response.status}`);
  return (await response.json()).access_token;
}

export interface SearchRow {
  keys: string[];
  clicks: number;
  impressions: number;
  position: number;
}

export interface Inspection {
  isIndexed: boolean;
  /** Google's words, such as "Crawled - currently not indexed". */
  reason: string;
  crawledAt: Date | null;
}

export async function openSearchConsole() {
  const token = await getAccessToken();

  async function post(url: string, body: object) {
    const response = await fetchWithRetry(url, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (!response.ok) {
      throw new Error(`Search Console ${response.status}: ${(await response.text()).slice(0, 300)}`);
    }
    return response.json();
  }

  return {
    /** Both dates are included. Google leaves out days without data. */
    async query(startDate: string, endDate: string, dimensions: string[]): Promise<SearchRow[]> {
      const url = `https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(PROPERTY)}/searchAnalytics/query`;
      const rows: SearchRow[] = [];
      for (;;) {
        const page = await post(url, {
          startDate,
          endDate,
          dimensions,
          rowLimit: ROW_LIMIT,
          startRow: rows.length,
        });
        rows.push(...(page.rows ?? []));
        if ((page.rows?.length ?? 0) < ROW_LIMIT) return rows;
      }
    },

    async inspect(pageUrl: string): Promise<Inspection> {
      const { inspectionResult } = await post(
        "https://searchconsole.googleapis.com/v1/urlInspection/index:inspect",
        { inspectionUrl: pageUrl, siteUrl: PROPERTY }
      );
      const status = inspectionResult?.indexStatusResult;
      if (!status?.coverageState) throw new Error(`No index status for ${pageUrl}`);
      return {
        isIndexed: status.verdict === "PASS",
        reason: status.coverageState,
        crawledAt: status.lastCrawlTime ? new Date(status.lastCrawlTime) : null,
      };
    },
  };
}
