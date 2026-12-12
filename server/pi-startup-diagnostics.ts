import { stripVTControlCharacters } from "node:util";
import type { ModelsRefreshResult } from "@earendil-works/pi-ai";

const MAX_DIAGNOSTICS = 3;
const MAX_PATH_CHARS = 300;

// Pi's getError() combines file, provider and availability errors. Even a JSON
// parse error can quote an API key, so use only the category in browser text.
function modelLoadWarning(error: string) {
  if (error.startsWith("Availability refresh:"))
    return "Pi could not check model availability. Refresh models to try again.";
  if (error.startsWith('Provider "'))
    return "Pi could not load a model provider. Check models.json and provider extensions.";
  return "Pi could not load models.json. Check the file and refresh models.";
}

export function modelRefreshWarning(
  result: ModelsRefreshResult,
  error?: string,
) {
  const warnings = error ? [modelLoadWarning(error)] : [];
  if (result.aborted) warnings.push("Model refresh timed out.");
  else if (result.errors.size)
    warnings.push("Some model catalogs could not refresh.");
  return warnings.join(" ") || undefined;
}

/** Recognize Pi's CLI diagnostics, not arbitrary child logging. Only resource
 * identity and fixed guidance cross into browser errors; exception text may
 * contain credentials, source excerpts or other private process output. */
export function piStartupDiagnostics(stderr: string): {
  failures: string[];
  warnings: string[];
} {
  const failures = new Set<string>();
  const warnings = new Set<string>();
  for (const line of stripVTControlCharacters(stderr).split(/\r?\n/)) {
    const extension = /^Error: Failed to load extension "([^"\r\n]+)": /.exec(
      line,
    );
    if (extension && failures.size < MAX_DIAGNOSTICS) {
      failures.add(
        `Could not load Pi extension "${boundedPath(extension[1]!)}". Repair or disable it in Pi, then retry. Native error details are in the Host log.`,
      );
    }
    const settings =
      /^Warning: Invalid settings file (.+?settings\.json): /.exec(line);
    if (settings && warnings.size < MAX_DIAGNOSTICS) {
      warnings.add(
        `Pi could not read settings from "${boundedPath(settings[1]!)}". Repair this file and Reload the session; changes may apply only in memory until then.`,
      );
    }
    const models = /^Warning: models\.json error: (.+)/.exec(line);
    if (models && warnings.size < MAX_DIAGNOSTICS)
      warnings.add(modelLoadWarning(models[1]!));
  }
  return { failures: [...failures], warnings: [...warnings] };
}

function boundedPath(path: string): string {
  const clean = path.replace(/[\x00-\x1f\x7f]/g, "");
  return clean.length > MAX_PATH_CHARS
    ? `…${clean.slice(-MAX_PATH_CHARS)}`
    : clean;
}
