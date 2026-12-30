import fs from "node:fs";
import path from "node:path";
import { catalogRoot } from "./catalog-root";

export type SelfRunModel = {
  name?: string; hf_repo?: string | null; revision?: string | null; params?: string | null; vram_gb?: number | null;
  precision?: string | null; licence?: string | null; gated?: boolean; adapter_base?: string | null;
  runtime?: string; command?: string | null; missing?: string | null;
  /** Tested command for a runtime other than stock vLLM, e.g. the author's own server. */
  author_command?: string | null; author_label?: string | null; author_note?: string | null;
};

/** Current facts from the model hub, which syncs with every JevBench release. The bundled file is only the fallback. */
const FEED_URL = process.env.SELF_RUN_FEED_URL ?? "https://decisionmodels.io/models/self-run.json";
const FRESH_MS = 30 * 60_000;
const RETRY_MS = 2 * 60_000;
let live: Record<string, SelfRunModel> | null = null;
let nextTry = 0;
let pending: Promise<void> | null = null;

export function parseSelfRunFeed(data: unknown): Record<string, SelfRunModel> {
  const feed = data as { schema?: string; models?: Record<string, SelfRunModel> } | null;
  if (feed?.schema !== "dmh-self-run/1" || !feed.models || typeof feed.models !== "object" || Object.keys(feed.models).length < 100) throw new Error("Unexpected self-run feed");
  return feed.models;
}

/** Call once per request before reading facts. A failed refresh keeps the last good data. */
export async function refreshSelfRunModels(fetcher: typeof fetch = fetch, now = Date.now()): Promise<void> {
  if (now < nextTry || (!FEED_URL && fetcher === fetch)) return;   // an empty URL turns the feed off (tests)
  pending ??= (async () => {
    try {
      const response = await fetcher(FEED_URL, { cache: "no-store", signal: AbortSignal.timeout(4000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      live = parseSelfRunFeed(await response.json());
      nextTry = now + FRESH_MS;
    } catch (error) {
      nextTry = now + RETRY_MS;
      console.warn("self-run feed refresh failed:", error instanceof Error ? error.message : error);
    } finally { pending = null; }
  })();
  await pending;
}
export function selfRunModels(): Record<string, SelfRunModel> {
  const data = JSON.parse(fs.readFileSync(path.join(catalogRoot(), "self-run-models.json"), "utf8"));
  return live ? { ...data.models, ...live } : data.models;
}
/** "Apache-2.0 at the evaluated revision 3127381c; the repository changed to ..." */
const EVALUATED_REVISION = /^([^;,(]+?) at the evaluated revision ([0-9a-f]{7,40})\b/i;
/** Repository link; the pinned revision when the licence holds for that revision only. */
export function weightsUrl(repo?: string | null, revision?: string | null, licence?: string | null): string | undefined {
  if (!repo) return undefined;
  const sha = EVALUATED_REVISION.exec((licence ?? "").trim())?.[2];
  return `https://huggingface.co/${repo}${sha && revision?.startsWith(sha) ? `/tree/${revision}` : ""}`;
}
export function licenceCopy(licence?: string | null) {
  if (/cc-by-nc|non[ -]?commercial|research (?:use )?only|exaone ai model license/i.test(licence ?? "")) return "Non-commercial: research and personal use only.";
  // Only whole permissive identifiers grant a clear label. Mixed code/weights terms need review.
  if (/^(?:apache[- ]?(?:license[- ]?)?2(?:\.0)?|mit(?: license)?|bsd[- ]?[23][- ]clause)$/i.test((licence ?? "").trim())) return "Commercial use OK under the listed model licence.";
  const bound = EVALUATED_REVISION.exec((licence ?? "").trim());
  if (bound && licenceCopy(bound[1]).startsWith("Commercial use OK")) return `Commercial use OK for revision ${bound[2].slice(0, 8)} only: later versions of this repository have another licence.`;
  return "Licence unclear: check the model card before commercial use.";
}

export function selfRunModel(slug: string): SelfRunModel | undefined {
  return selfRunModels()[slug];
}

/** Public Hugging Face repo id (`owner/name`) for display. Internal cache paths map to the repo they hold; anything else is hidden. */
export function publicRepoId(value?: string | null): string | undefined {
  const text = (value ?? "").trim();
  const cached = /^\/workspace\/hf\/hub\/models--([^/]+?)--([^/]+?)(?:\/snapshots\/[^/]+\/?)?$/.exec(text);
  const repo = cached ? `${cached[1]}/${cached[2]}` : text;
  return /^[A-Za-z0-9][A-Za-z0-9._-]*\/[A-Za-z0-9][A-Za-z0-9._-]*$/.test(repo) && !repo.includes("..") ? repo : undefined;
}

/** Copy-paste request for a locally served vLLM model (OpenAI-compatible chat completion). */
export function localRequestCurl(repo: string) {
  return `curl http://localhost:8000/v1/chat/completions \\\n  -H "Content-Type: application/json" \\\n  -d '${JSON.stringify({ model: repo, messages: [{ role: "user", content: "Say hello." }], max_tokens: 64 })}'`;
}
