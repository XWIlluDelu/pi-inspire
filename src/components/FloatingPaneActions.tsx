import { ChevronRight, MoreHorizontal } from "lucide-react";
import {
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { isComposingKeyboardEvent } from "../keyboard-input";

export function FloatingPaneActions({
  label,
  className,
  children,
  readingSurface,
  owner,
  onKeyDown,
}: {
  label: string;
  className: string;
  children: ReactNode;
  readingSurface?: React.RefObject<HTMLElement | null>;
  owner: unknown;
  onKeyDown?: React.KeyboardEventHandler<HTMLDivElement>;
}) {
  const [expanded, setExpanded] = useState(true);
  const root = useRef<HTMLDivElement>(null);
  const actions = useRef<HTMLDivElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const element = root.current;
    const parent = element?.parentElement;
    if (!element || !parent) return;
    const sync = () => {
      const width = Math.ceil(element.getBoundingClientRect().width);
      if (width > 0)
        parent.style.setProperty("--floating-pane-actions-width", `${width}px`);
    };
    sync();
    if (typeof ResizeObserver === "undefined") {
      return () => parent.style.removeProperty("--floating-pane-actions-width");
    }
    const observer = new ResizeObserver(sync);
    observer.observe(element);
    return () => {
      observer.disconnect();
      parent.style.removeProperty("--floating-pane-actions-width");
    };
  }, []);

  useEffect(() => {
    setExpanded(true);
    const surface = readingSurface?.current;
    if (!surface) return;
    const isSelf = (target: EventTarget | null) =>
      target instanceof Node &&
      Boolean(toggle.current?.parentElement?.contains(target));
    const isToolbar = (target: EventTarget | null) =>
      target instanceof Element && Boolean(target.closest(".pane-toolbar"));
    const collapseOnPointerDown = (event: Event) => {
      if (isSelf(event.target) || isToolbar(event.target)) return;
      setExpanded(false);
    };
    const collapseOnClick = (event: Event) => {
      if (isSelf(event.target) || !isToolbar(event.target)) return;
      setExpanded(false);
    };
    const collapseOnWheel = (event: Event) => {
      if (isSelf(event.target)) return;
      setExpanded(false);
    };
    surface.addEventListener("pointerdown", collapseOnPointerDown, true);
    surface.addEventListener("click", collapseOnClick);
    surface.addEventListener("wheel", collapseOnWheel, {
      passive: true,
      capture: true,
    });
    return () => {
      surface.removeEventListener("pointerdown", collapseOnPointerDown, true);
      surface.removeEventListener("click", collapseOnClick);
      surface.removeEventListener("wheel", collapseOnWheel, true);
    };
  }, [readingSurface, owner]);

  const toggleLabel = `${expanded ? "Hide" : "Show"} ${label}`;
  return (
    <div
      ref={root}
      className={`floating-pane-actions ${className}`}
      role="toolbar"
      aria-label={label.charAt(0).toUpperCase() + label.slice(1)}
      onKeyDown={(event) => {
        onKeyDown?.(event);
        if (
          event.defaultPrevented ||
          event.key !== "Escape" ||
          !expanded ||
          isComposingKeyboardEvent(event.nativeEvent)
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        setExpanded(false);
        toggle.current?.focus();
      }}
    >
      <div
        className="floating-pane-actions__buttons"
        ref={actions}
        hidden={!expanded}
      >
        {children}
      </div>
      <button
        type="button"
        className="icon-button floating-pane-actions__toggle"
        ref={toggle}
        aria-label={toggleLabel}
        title={toggleLabel}
        aria-expanded={expanded}
        onClick={() => {
          setExpanded(!expanded);
          if (!expanded)
            requestAnimationFrame(() => {
              actions.current
                ?.querySelector<HTMLElement>("button:enabled, summary")
                ?.focus();
            });
        }}
      >
        {expanded ? (
          <ChevronRight size={16} aria-hidden />
        ) : (
          <MoreHorizontal size={16} aria-hidden />
        )}
      </button>
    </div>
  );
}
