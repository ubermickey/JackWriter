import { useMemo } from "react";
import { marked } from "marked";

interface MarkdownPreviewProps {
  content: string;
}

export function MarkdownPreview({ content }: MarkdownPreviewProps) {
  const html = useMemo(() => {
    return marked.parse(content, { async: false }) as string;
  }, [content]);

  // Content originates from local user documents only (local-first app).
  // No external/untrusted content reaches this component.
  return (
    <div
      style={{
        flex: 1,
        overflow: "auto",
        padding: "16px 24px",
        backgroundColor: "var(--jw-color-bg-primary, #1E1E1E)",
        color: "var(--jw-color-fg-primary, #D4D4D4)",
        fontFamily: "system-ui, -apple-system, sans-serif",
        fontSize: 14,
        lineHeight: 1.6,
        borderLeft: "1px solid var(--jw-color-border-default, #3E3E42)",
      }}
      className="markdown-preview"
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
