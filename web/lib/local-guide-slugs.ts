import { loadCatalog } from "./catalog";
import { loadHardwareAll } from "./hardware-all";
import { localRequestModels } from "./local-request-models";
import { selfRunModels } from "./self-run";

/** Every model with a local guide. The pages render per request: a generateStaticParams export would freeze their facts at build time. */
export function localGuideSlugs(): string[] {
  return [...new Set([...loadCatalog().map((model) => model.slug), ...loadHardwareAll().map((entry) => entry.slug), ...Object.keys(localRequestModels()), ...Object.keys(selfRunModels())])].sort();
}
