import "katex/dist/katex.min.css";
import { toJsxRuntime } from "hast-util-to-jsx-runtime";
import { SquareTerminal } from "lucide-react";
import {
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  type KeyboardEvent,
  memo,
  type ReactNode,
  startTransition,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { jsx, jsxs } from "react/jsx-runtime";
import type { Components } from "react-markdown";
import {
  diagnosticResourceReference,
  isLocalResourceReference,
} from "../../shared/resource-references";
import { isDocumentFileReference } from "../document-resources";
import { isComposingKeyboardEvent } from "../keyboard-input";
import { parseRichText } from "../rich-text-parser";
import {
  type RichTextSnapshot,
  richTextParser,
} from "../rich-text-parser-client";
import { store } from "../store";
import { queueTerminalInsertion } from "../terminal-actions";
import { CodeView } from "./CodeView";
import { DocumentImage, DocumentResourceContext } from "./DocumentPreview";
import {
  ImageLinkContext,
  TranscriptImage,
  TranscriptImageOwnerContext,
} from "./ImagePreview";
import { RichTextMath } from "./RichTextMath";
import { RichTextMermaid } from "./RichTextMermaid";
import { ActivityHeader } from "./transcript-activity-visibility";

export type RichTextVariant = "assistant" | "user" | "thinking" | "extension";
const ASYNC_MARKDOWN_MIN_CHARS = 8_000;

const CodeBlock = memo(function CodeBlock({
  language,
  code,
}: {
  language: string;
  code: string;
}) {
  return (
    <div className="code-block">
      <ActivityHeader
        className="code-block__bar"
        copy={{ text: code, label: "Code", copiedLabel: "Copied" }}
      >
        <span className="code-block__lang">{language}</span>
        <button
          type="button"
          className="icon-button activity-copy"
          onClick={() => {
            queueTerminalInsertion(code, store.getState().cwd);
            store.openContextMode("terminal");
          }}
          aria-label="Insert code in terminal"
          title="Insert in terminal for review"
        >
          <SquareTerminal size={13} aria-hidden />
        </button>
      </ActivityHeader>
      <CodeView
        className="code-block__pre"
        tabIndex={0}
        text={code}
        language={language}
      />
    </div>
  );
});

function TaskCheckbox({ checked }: { checked?: boolean }) {
  return (
    <input
      type="checkbox"
      className="choice-input"
      checked={checked}
      aria-label="Task completion"
      disabled
    />
  );
}

/** Match keyboard activation on inline file-reference spans without attaching
 * per-reference listeners or refs inside rendered Markdown trees. */
function inlineFileReferenceTarget(
  event: KeyboardEvent<HTMLDivElement>,
): HTMLElement | null {
  if (
    event.defaultPrevented ||
    isComposingKeyboardEvent(event.nativeEvent) ||
    event.altKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.shiftKey ||
    !(event.target instanceof HTMLElement)
  )
    return null;
  return event.target.closest<HTMLElement>('.file-ref--code[role="button"]');
}

// These renderers consume only sanitized HAST. Local references stay delegated
// to the owning session/document; external images never load automatically.
const components: Components = {
  input: TaskCheckbox,
  li: ({ node, children, ...props }) => {
    if (!node || !props.className?.split(/\s+/).includes("task-list-item"))
      return <li {...props}>{children}</li>;
    const content = Children.toArray(children);
    const firstIndex = content.findIndex(isValidElement);
    const first = content[firstIndex];
    const firstNode = node.children.find((child) => child.type === "element");
    // Loose tasks keep their paragraph; inline readers may render it as a fragment.
    const paragraph =
      firstNode?.type === "element" &&
      firstNode.tagName === "p" &&
      isValidElement<{ children?: ReactNode }>(first)
        ? first
        : null;
    const line = paragraph
      ? Children.toArray(paragraph.props.children)
      : content;
    const markerIndex = line.findIndex(
      (child) => isValidElement(child) && child.type === TaskCheckbox,
    );
    if (markerIndex < 0) return <li {...props}>{children}</li>;
    const marker = line[markerIndex];
    line[markerIndex] = (
      <span className="rich-text__task-marker" key="task-marker">
        {marker}
      </span>
    );
    // GFM inserts one separator after the checkbox. The column gap replaces it;
    // preserve all other text whitespace and the existing child elements.
    const separator = line[markerIndex + 1];
    if (typeof separator === "string")
      line[markerIndex + 1] = separator.replace(/^ /, "");
    if (paragraph) content[firstIndex] = cloneElement(paragraph, {}, line);
    return (
      <li {...props}>
        <div className="rich-text__task-content">{content}</div>
      </li>
    );
  },
  pre: ({ node, children }) => {
    const code = node?.children[0];
    if (code?.type !== "element" || code.tagName !== "code")
      return <pre>{children}</pre>;
    const classes = code.properties.className;
    const classNames = Array.isArray(classes) ? classes.map(String) : [];
    const value = code.children
      .map((child) => (child.type === "text" ? child.value : ""))
      .join("");
    if (
      classNames.includes("language-math") ||
      classNames.includes("math-display")
    )
      return <RichTextMath value={value} display />;
    const language =
      classNames.find((name) => name.startsWith("language-"))?.slice(9) ?? "";
    // mdast-to-hast adds one terminator; source blank lines before it remain.
    const trimmed = value.replace(/\n$/, "");
    if (language.toLowerCase() === "mermaid")
      return <RichTextMermaid code={trimmed} />;
    return <CodeBlock language={language} code={trimmed} />;
  },
  code: function ResourceCode({ className, children }) {
    const linked = useContext(ImageLinkContext);
    const text = String(children ?? "");
    const classes = className?.split(/\s+/) ?? [];
    if (
      classes.some((name) =>
        ["language-math", "math-inline", "math-display"].includes(name),
      )
    )
      return (
        <RichTextMath value={text} display={classes.includes("math-display")} />
      );
    // Native <button> is an atomic inline-block box and pushes trailing
    // punctuation onto a new line when a path wraps; an inline role="button"
    // stays in one text flow with delegated keyboard handling on .rich-text.
    if (!linked && isLocalResourceReference(text))
      return (
        <span
          role="button"
          tabIndex={0}
          className="file-ref file-ref--code"
          data-file-path={diagnosticResourceReference(text)}
        >
          <code className="inline-code">{text}</code>
        </span>
      );
    return <code className="inline-code">{text}</code>;
  },
  a: function ResourceLink({
    href,
    children,
  }: {
    href?: string;
    children?: ReactNode;
  }) {
    const document = useContext(DocumentResourceContext);
    const content = (
      <ImageLinkContext.Provider value={true}>
        {children}
      </ImageLinkContext.Provider>
    );
    if (document && href?.startsWith("#")) return <a href={href}>{content}</a>;
    if (
      href &&
      !/^[\\/]{2}/.test(href) &&
      (document
        ? isDocumentFileReference(href)
        : isLocalResourceReference(href))
    )
      return (
        <a href={href} className="file-ref" data-file-path={href}>
          {content}
        </a>
      );
    return (
      <a href={href} target="_blank" rel="noreferrer noopener">
        {content}
      </a>
    );
  },
  img: function ResourceImage({
    src,
    alt,
    title,
  }: {
    src?: string;
    alt?: string;
    title?: string;
  }) {
    const document = useContext(DocumentResourceContext);
    const linked = useContext(ImageLinkContext);
    const owner = useContext(TranscriptImageOwnerContext);
    if (
      src &&
      ((document && isDocumentFileReference(src)) ||
        src.startsWith("attachment:"))
    )
      return (
        <DocumentImage
          key={`${document?.descriptor.id ?? ""}:${src}`}
          src={src}
          alt={alt ?? ""}
          title={title}
        />
      );
    // An authored link owns navigation; its image label is only content.
    if (
      linked &&
      src &&
      (isLocalResourceReference(src) || /^(?:https?:|\/\/)/i.test(src))
    )
      return (
        <span title={title}>
          <span aria-hidden>▧ </span>
          {alt || src}
        </span>
      );
    if (src && !/^[\\/]{2}/.test(src) && isLocalResourceReference(src)) {
      const referenceButton = (
        <button
          type="button"
          className="file-ref file-ref--image"
          data-file-path={src}
          aria-label={`Preview ${alt || src}`}
        >
          <span aria-hidden>▧</span>
          <span>{alt || src}</span>
        </button>
      );
      return owner?.sessionId && owner.viewId ? (
        <TranscriptImage
          {...owner}
          reference={src}
          alt={alt || src}
          title={title}
          unavailable={referenceButton}
        />
      ) : (
        referenceButton
      );
    }
    if (src && /^(?:https?:|\/\/)/i.test(src))
      return (
        <a href={src} target="_blank" rel="noreferrer noopener" title={src}>
          <span aria-hidden>▧ </span>
          {alt || src}
        </a>
      );
    return <span title="Image unavailable">{alt || "Image unavailable"}</span>;
  },
};
const inlineComponents: Components = {
  ...components,
  p: ({ children }: { children?: ReactNode }) => <>{children}</>,
};

/** Keep whole-document semantics without running large parses on the input
 * thread. While parsing, retain a compatible rich prefix and show the exact
 * new tail as safe text. Only the latest source remains queued per reader. */
export const RichText = memo(function RichText({
  text,
  variant = "assistant",
  inline = false,
}: {
  text: string;
  variant?: RichTextVariant;
  inline?: boolean;
}) {
  const document = useContext(DocumentResourceContext);
  const headings = Boolean(document);
  const asynchronous =
    text.length >= ASYNC_MARKDOWN_MIN_CHARS && typeof Worker !== "undefined";
  const owner = useRef({}).current;
  const spaceTarget = useRef<HTMLElement | null>(null);
  const [parsed, setParsed] = useState<RichTextSnapshot | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const synchronous = useMemo(
    () =>
      asynchronous
        ? null
        : {
            text,
            headings,
            tree: parseRichText(text, headings),
          },
    [asynchronous, text, headings],
  );
  const lastSynchronous = useRef<RichTextSnapshot | null>(null);
  if (synchronous) lastSynchronous.current = synchronous;

  useEffect(() => {
    if (!asynchronous) return;
    return () => richTextParser.release(owner);
  }, [asynchronous, owner]);
  useEffect(() => {
    if (!asynchronous) return;
    richTextParser.parse(
      owner,
      text,
      headings,
      (snapshot) => startTransition(() => setParsed(snapshot)),
      setError,
    );
  }, [asynchronous, owner, text, headings]);

  const compatible = (snapshot: RichTextSnapshot | null) =>
    snapshot?.headings === headings && text.startsWith(snapshot.text)
      ? snapshot
      : null;
  const workerPreview = compatible(parsed);
  const syncPreview = compatible(lastSynchronous.current);
  const preview =
    synchronous ??
    (workerPreview &&
    (!syncPreview || workerPreview.text.length >= syncPreview.text.length)
      ? workerPreview
      : syncPreview);
  if (asynchronous && workerPreview) lastSynchronous.current = null;
  const content = useMemo(
    () =>
      preview
        ? toJsxRuntime(preview.tree, {
            Fragment,
            jsx,
            jsxs,
            components: inline ? inlineComponents : components,
            ignoreInvalidStyle: true,
            passKeys: true,
            passNode: true,
          })
        : null,
    [preview, inline],
  );
  if (error) throw error;
  const pending = asynchronous && preview?.text !== text;
  const tail = pending ? text.slice(preview?.text.length ?? 0) : "";
  return (
    <div
      className={`rich-text rich-text--${variant} ${inline ? "rich-text--inline" : ""}`}
      aria-busy={pending || undefined}
      onKeyDown={(event) => {
        const target = inlineFileReferenceTarget(event);
        if (!target) return;
        if (event.key === "Enter") {
          if (event.repeat) return;
          event.preventDefault();
          target.click();
        } else if (event.key === " ") {
          event.preventDefault();
          spaceTarget.current = target;
        }
      }}
      onKeyUp={(event) => {
        if (event.key !== " ") return;
        const pressed = spaceTarget.current;
        spaceTarget.current = null;
        const target = inlineFileReferenceTarget(event);
        if (!target || target !== pressed) return;
        event.preventDefault();
        target.click();
      }}
      onBlur={() => {
        spaceTarget.current = null;
      }}
    >
      {content}
      {tail && <span style={{ whiteSpace: "pre-wrap" }}>{tail}</span>}
    </div>
  );
});
