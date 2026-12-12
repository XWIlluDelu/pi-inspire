import type { SavedShellDetails } from "./contracts.js";

/** A direct Bash message may still be streaming or interrupted. */
export interface ShellRecord extends Partial<SavedShellDetails> {
  output?: string;
  __inspireBashRunning?: boolean;
  __inspireBashPreviewTruncated?: boolean;
  __inspireBashError?: string;
  __inspireBashInterrupted?: boolean;
}

export function shellCommand(shell: ShellRecord) {
  return `${shell.excludeFromContext ? "!!" : "!"}${shell.command ?? ""}`;
}

export function shellStatus(shell: ShellRecord) {
  if (shell.__inspireBashRunning === true) return "Running";
  if (shell.__inspireBashInterrupted === true) return "Interrupted";
  if (shell.__inspireBashError) return "Failed";
  if (shell.cancelled) return "Cancelled";
  return shell.exitCode !== undefined ? `Exit ${shell.exitCode}` : "Finished";
}

export function shellContext(shell: ShellRecord) {
  if (shell.excludeFromContext) return "Excluded from context";
  return shell.__inspireBashError
    ? "Not added to context"
    : "Included in context";
}

export function fullOutputWarning(error?: string | null) {
  return error ? `Could not save the full output: ${error}` : "";
}

export function shellRecordParts(shell: ShellRecord) {
  return [
    shellCommand(shell),
    shell.output ?? "",
    shellStatus(shell),
    shellContext(shell),
    shell.truncated ? "Output truncated" : "",
    shell.fullOutputPath ? `Full output: ${shell.fullOutputPath}` : "",
    fullOutputWarning(shell.fullOutputError),
    shell.__inspireBashError ?? "",
  ].filter(Boolean);
}
