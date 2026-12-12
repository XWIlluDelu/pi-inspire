import {
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  Pin,
  PinOff,
  Trash2,
} from "lucide-react";
import { memo, useEffect, useId, useState, useSyncExternalStore } from "react";
import {
  parentSegment,
  projectNameFromCwd,
  type SessionSummary,
} from "../../shared/contracts";
import { compactAge, formatCount } from "../format";
import { presentSessionActivity } from "../session-activity-presentation";
import {
  sessionSearchMatchRanges,
  sessionSnippetMatchRanges,
} from "../session-search-presentation";
import { shallowEqual, store, useAppState } from "../store";
import type { SessionGroup } from "./nav-model";
import { PiLoader } from "./PiLoader";
import { PiStatus } from "./PiStatus";
import { SearchMatchText } from "./SearchMatchText";

const ageListeners = new Set<() => void>();
let ageTimer: ReturnType<typeof setInterval> | undefined;

function subscribeToAge(listener: () => void): () => void {
  ageListeners.add(listener);
  ageTimer ??= setInterval(() => {
    for (const refresh of ageListeners) refresh();
  }, 30_000);
  return () => {
    ageListeners.delete(listener);
    if (ageListeners.size) return;
    clearInterval(ageTimer);
    ageTimer = undefined;
  };
}

function SessionAge({
  modified,
  className,
}: {
  modified: string;
  className: string;
}) {
  const age = useSyncExternalStore(subscribeToAge, () => compactAge(modified));
  return (
    <span className={className} title={new Date(modified).toLocaleString()}>
      {age}
    </span>
  );
}

function searchParentContext(cwd: string, query: string, showContext = false) {
  const parent = parentSegment(cwd);
  if (!parent) return;
  const matches = sessionSearchMatchRanges(parent, query);
  if (
    showContext ||
    (matches.length &&
      !sessionSearchMatchRanges(projectNameFromCwd(cwd), query).length)
  )
    return { parent, matches, end: matches.at(-1)?.end ?? parent.length };
}

type Curation = {
  label: string;
  noun: string;
  pinned: boolean;
  disabled: boolean;
  togglePin(): void;
  toggleHidden(): void;
  remove?: {
    title: string;
    label: string;
    disabled: boolean;
    run?: () => void;
  };
};

function CurationActions({
  label,
  noun,
  pinned,
  disabled,
  togglePin,
  toggleHidden,
  remove,
}: Curation) {
  const pin = pinned ? "Unpin" : "Pin";
  return (
    <span className="nav__row-actions">
      <button
        type="button"
        className="icon-button nav__row-action"
        aria-pressed={remove ? undefined : pinned}
        aria-label={`${remove ? "Restore" : pin} ${label}`}
        title={remove ? `Move ${noun} back out of Hidden` : `${pin} ${noun}`}
        disabled={disabled}
        onClick={remove ? toggleHidden : togglePin}
      >
        {remove ? (
          <Eye size={12} aria-hidden />
        ) : pinned ? (
          <PinOff size={12} aria-hidden />
        ) : (
          <Pin size={12} aria-hidden />
        )}
      </button>
      <button
        type="button"
        className={`icon-button nav__row-action${remove ? " nav__row-action--danger" : ""}`}
        aria-label={remove?.label ?? `Hide ${label}`}
        title={remove?.title ?? `Hide ${noun}`}
        disabled={remove ? remove.disabled : disabled}
        onClick={remove ? remove.run : toggleHidden}
      >
        {remove ? (
          <Trash2 size={12} aria-hidden />
        ) : (
          <EyeOff size={12} aria-hidden />
        )}
      </button>
    </span>
  );
}

/** Cross-project path searches show directory context in place of the age. */
export const SessionRow = memo(function SessionRow({
  session,
  selectedSessionId,
  highlightedSessionId,
  showProject = false,
  searchQuery = "",
  onSelect,
  onDelete,
}: {
  session: SessionSummary;
  selectedSessionId: string | null;
  highlightedSessionId?: string | null;
  showProject?: boolean;
  searchQuery?: string;
  onSelect: (id: string) => void;
  onDelete?: (session: SessionSummary) => void;
}) {
  const {
    openingSessionId,
    pinned,
    individuallyHidden,
    projectHidden,
    runtimeStatus,
    externalActivity,
    deletingSessionId,
    clearingHidden,
    curationPending,
  } = useAppState(
    (state) => ({
      openingSessionId: state.openingSessionId,
      pinned: (
        state.desiredPreferences.pinnedSessionIds ??
        state.prefs.pinnedSessionIds
      ).includes(session.id),
      individuallyHidden: (
        state.desiredPreferences.hiddenSessionIds ??
        state.prefs.hiddenSessionIds
      ).includes(session.id),
      projectHidden: (
        state.desiredPreferences.hiddenProjectCwds ??
        state.prefs.hiddenProjectCwds
      ).includes(session.cwd),
      runtimeStatus: state.sessionStatuses[session.id],
      externalActivity: state.externalSessionActivities[session.id],
      deletingSessionId: state.deletingSessionId,
      clearingHidden: state.clearingHidden,
      curationPending: state.curationPending,
    }),
    shallowEqual,
  );
  const selected = session.id === selectedSessionId;
  const opening = openingSessionId === session.id;
  const [openingSlow, setOpeningSlow] = useState(false);
  useEffect(() => {
    setOpeningSlow(false);
    if (!opening) return;
    const timer = window.setTimeout(() => setOpeningSlow(true), 800);
    return () => window.clearTimeout(timer);
  }, [opening]);
  const hidden = individuallyHidden || projectHidden;
  const {
    indicator,
    externalLabel,
    label: indicatorLabel,
  } = presentSessionActivity(runtimeStatus, externalActivity);
  const curationDisabled =
    curationPending || deletingSessionId !== null || clearingHidden;
  const deleteDisabled = opening || curationDisabled;
  const deleteTitle = opening
    ? "Wait for this session to finish opening"
    : "Delete session";
  // Yellow stays on while a session works or needs external-change recovery,
  // including the visible one; green and red are unseen completion attention
  // and clear once the row is viewed.
  const attention =
    indicator === "completed" || indicator === "failed"
      ? selected
        ? null
        : indicator
      : (indicator ?? null);
  const attentionLabel = attention ? indicatorLabel : null;
  const title = session.title || "New session";
  const titleMatches = sessionSearchMatchRanges(title, searchQuery);
  const projectName = projectNameFromCwd(session.cwd);
  const parentContext =
    showProject && titleMatches.length === 0
      ? searchParentContext(session.cwd, searchQuery)?.parent
      : "";
  const projectLabel = parentContext
    ? `${parentContext}/${projectName}`
    : projectName;
  // During search only, and only when the title does not already explain the
  // hit: the matched excerpt temporarily takes the age line's place.
  const matchSnippet =
    searchQuery.trim() && titleMatches.length === 0 && !parentContext
      ? session.matchSnippet
      : undefined;
  return (
    <div
      data-session-id={session.id}
      className={`nav__row ${showProject ? "nav__row--cross-project" : ""} ${selected ? "nav__row--active" : ""} ${session.id === highlightedSessionId ? "nav__row--highlighted" : ""}`}
    >
      <button
        type="button"
        className="nav__row-main"
        onClick={() => onSelect(session.id)}
        disabled={opening}
        aria-busy={opening}
        aria-current={selected ? "page" : undefined}
        title={`${title} · ${formatCount(session.messageCount, "message")}${externalLabel ? ` · ${externalLabel}` : ""}`}
      >
        <span className="nav__row-title">
          {attention ? (
            <span
              className={
                attention === "attention"
                  ? "nav__row-dot nav__row-dot--attention"
                  : `nav__row-state nav__row-state--${attention}`
              }
              role="img"
              aria-label={attentionLabel!}
              title={attentionLabel!}
            >
              {attention === "running" ? (
                <PiLoader size={12} aria-hidden />
              ) : attention === "completed" || attention === "failed" ? (
                <PiStatus
                  status={attention === "completed" ? "success" : "error"}
                  size={12}
                  aria-hidden
                />
              ) : null}
            </span>
          ) : null}
          <span className="nav__row-name">
            <SearchMatchText text={title} ranges={titleMatches} />
          </span>
        </span>
        <span className="nav__row-meta">
          {showProject ? (
            <span className="nav__row-project">
              <SearchMatchText
                text={projectLabel}
                ranges={sessionSearchMatchRanges(projectLabel, searchQuery)}
              />
            </span>
          ) : null}
          {opening && openingSlow ? (
            <span className="nav__row-age" role="status">
              Opening…
            </span>
          ) : matchSnippet ? (
            <span className="nav__row-snippet" title={matchSnippet}>
              <SearchMatchText
                text={matchSnippet}
                ranges={sessionSnippetMatchRanges(matchSnippet, searchQuery)}
              />
            </span>
          ) : !parentContext ? (
            <SessionAge
              className={`nav__row-age${attention ? ` nav__row-age--${attention}` : ""}`}
              modified={session.modified}
            />
          ) : null}
        </span>
      </button>
      <CurationActions
        label={`"${title}"`}
        noun="session"
        pinned={pinned}
        disabled={curationDisabled}
        togglePin={() => store.preferences.toggleSessionPin(session.id)}
        toggleHidden={() => store.preferences.toggleSessionHidden(session.id)}
        remove={
          hidden
            ? {
                title: deleteTitle,
                label: `Delete "${title}"`,
                disabled: deleteDisabled || !onDelete,
                run: () => onDelete?.(session),
              }
            : undefined
        }
      />
    </div>
  );
});

/** One folder group. Its main row owns the whole collapse hit target while
 * the same fixed right column as a session row owns Pin/Hide or Restore/Trash. */
export function ProjectGroup({
  group,
  searching,
  searchQuery = "",
  showContext,
  selectedSessionId,
  highlightedSessionId,
  hidden = false,
  onSelectSession,
  onDeleteSession,
  onDeleteGroup,
  deleteGroupDisabledReason = null,
}: {
  group: SessionGroup;
  searching: boolean;
  searchQuery?: string;
  showContext: boolean;
  selectedSessionId: string | null;
  highlightedSessionId?: string | null;
  hidden?: boolean;
  onSelectSession: (id: string) => void;
  onDeleteSession?: (session: SessionSummary) => void;
  onDeleteGroup?: () => void;
  deleteGroupDisabledReason?: string | null;
}) {
  const headingId = useId();
  const {
    collapsed,
    pinned,
    clearingHidden,
    deletingSessionId,
    curationPending,
  } = useAppState(
    (state) => ({
      collapsed: (
        state.desiredPreferences.navCollapsedGroups ??
        state.prefs.navCollapsedGroups
      ).includes(group.cwd),
      deletingSessionId: state.deletingSessionId,
      pinned: (
        state.desiredPreferences.pinnedProjectCwds ??
        state.prefs.pinnedProjectCwds
      ).includes(group.cwd),
      clearingHidden: state.clearingHidden,
      curationPending: state.curationPending,
    }),
    shallowEqual,
  );
  const curationDisabled =
    curationPending || deletingSessionId !== null || clearingHidden;
  // Active search must never hide results inside a collapsed folder.
  const expanded = searching || !collapsed;
  // A collapsed folder that hides the active session carries the active
  // highlight itself.
  const activeInside = group.sessions.some(
    (session) => session.id === selectedSessionId,
  );
  const context = searchParentContext(group.cwd, searchQuery, showContext);
  return (
    <section className="nav__group" aria-labelledby={headingId}>
      <h2
        className={`nav__group-title nav__group-title--folder ${!expanded && activeInside ? "nav__group-title--active" : ""}`}
        title={group.cwd}
        id={headingId}
      >
        <button
          type="button"
          className="nav__group-toggle"
          aria-expanded={expanded}
          disabled={searching}
          onClick={() => store.preferences.toggleNavGroup(group.cwd)}
        >
          {expanded ? (
            <FolderOpen size={16} aria-hidden />
          ) : (
            <Folder size={16} aria-hidden />
          )}
          <span className="nav__group-name">
            <SearchMatchText
              text={group.name}
              ranges={sessionSearchMatchRanges(group.name, searchQuery)}
            />
          </span>
          {context ? (
            <span className="nav__group-context">
              @
              <span>
                <bdi>
                  <SearchMatchText
                    text={context.parent.slice(0, context.end)}
                    ranges={context.matches}
                  />
                </bdi>
              </span>
              <span>{context.parent.slice(context.end)}</span>
            </span>
          ) : null}
          <span className="nav__group-count" aria-hidden>
            {group.sessions.length}
          </span>
        </button>
        <CurationActions
          label={`folder ${group.name}`}
          noun="folder"
          pinned={pinned}
          disabled={curationDisabled}
          togglePin={() => store.preferences.toggleProjectPin(group.cwd)}
          toggleHidden={() => store.preferences.toggleProjectHidden(group.cwd)}
          remove={
            hidden
              ? {
                  title:
                    deleteGroupDisabledReason ??
                    "Delete this folder's hidden sessions",
                  label: `Delete all sessions in folder ${group.name}`,
                  disabled:
                    !onDeleteGroup || deleteGroupDisabledReason !== null,
                  run: onDeleteGroup,
                }
              : undefined
          }
        />
      </h2>
      {expanded
        ? group.sessions.map((session) => (
            <SessionRow
              key={session.id}
              session={session}
              searchQuery={searchQuery}
              selectedSessionId={selectedSessionId}
              highlightedSessionId={highlightedSessionId}
              onSelect={onSelectSession}
              onDelete={hidden ? onDeleteSession : undefined}
            />
          ))
        : null}
    </section>
  );
}
