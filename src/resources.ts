import {
  resourceReferenceLabel,
  type SessionResourceReference,
} from "../shared/resource-references";

export interface ResourceRow extends SessionResourceReference {
  /** Basename used for display. */
  name: string;
}

/** Find the nearest RichText-owned file control for delegated click handling.
 * Ignores pointer clicks that finish a non-collapsed text selection on it. */
export function resourceReferenceFromClick(event: {
  detail: number;
  target: EventTarget | null;
}): string | null {
  if (!(event.target instanceof Element)) return null;
  const control = event.target.closest<HTMLElement>("[data-file-path]");
  if (!control) return null;
  if (event.detail > 0) {
    const selection = window.getSelection();
    if (
      selection &&
      !selection.isCollapsed &&
      selection.toString() &&
      (control.contains(selection.anchorNode) ||
        control.contains(selection.focusNode))
    )
      return null;
  }
  return control.dataset.filePath ?? null;
}

export function resourceRows(
  references: readonly SessionResourceReference[],
): ResourceRow[] {
  return references.map((reference) => {
    const displayReference = reference.reference
      ? resourceReferenceLabel(reference.reference)
      : reference.label;
    const basename = displayReference.split(/[\\/]/).pop() || displayReference;
    return {
      ...reference,
      name: reference.source === "embedded" ? reference.label : basename,
    };
  });
}
