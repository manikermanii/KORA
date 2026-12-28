import { useState, type ReactNode } from "react";
import { Check, Copy } from "lucide-react";

interface MessageContentProps {
  content: string;
}

function CodeFence({ language, code }: { language: string; code: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard unavailable in restricted context
    }
  }

  return (
    <div className="code-block">
      <div className="code-block-header">
        <span>{language || "code"}</span>
        <button
          type="button"
          className="msg-action-btn"
          onClick={handleCopy}
          aria-label="Copy code block"
        >
          {copied ? <Check size={12} /> : <Copy size={12} />}
          <span>{copied ? "Copied" : "Copy"}</span>
        </button>
      </div>
      <pre>
        <code>{code}</code>
      </pre>
    </div>
  );
}

function renderInline(text: string): ReactNode[] {
  const parts: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      parts.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      parts.push(
        <code key={match.index} className="inline-code">
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      parts.push(<strong key={match.index}>{token.slice(2, -2)}</strong>);
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex));
  }
  return parts;
}

function renderTextBlocks(text: string, keyPrefix: string): ReactNode[] {
  const lines = text.split("\n");
  const nodes: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }

    if (/^\s*[-*]\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(
          <li key={`${keyPrefix}-ul-${i}`}>
            {renderInline(lines[i].replace(/^\s*[-*]\s+/, ""))}
          </li>,
        );
        i += 1;
      }
      nodes.push(<ul key={`${keyPrefix}-ulgroup-${i}`}>{items}</ul>);
      continue;
    }

    if (/^\s*\d+\.\s+/.test(line)) {
      const items: ReactNode[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i])) {
        items.push(
          <li key={`${keyPrefix}-ol-${i}`}>
            {renderInline(lines[i].replace(/^\s*\d+\.\s+/, ""))}
          </li>,
        );
        i += 1;
      }
      nodes.push(<ol key={`${keyPrefix}-olgroup-${i}`}>{items}</ol>);
      continue;
    }

    const paragraphLines: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== "" &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      paragraphLines.push(lines[i]);
      i += 1;
    }
    nodes.push(
      <p key={`${keyPrefix}-p-${i}`}>
        {renderInline(paragraphLines.join(" "))}
      </p>,
    );
  }

  return nodes;
}

export function MessageContent({ content }: MessageContentProps) {
  const segments = content.split(/(```[\s\S]*?```)/g);

  return (
    <div className="message-prose">
      {segments.map((segment, index) => {
        if (segment.startsWith("```") && segment.endsWith("```")) {
          const inner = segment.slice(3, -3);
          const firstNewline = inner.indexOf("\n");
          const language =
            firstNewline === -1 ? "" : inner.slice(0, firstNewline).trim();
          const code =
            firstNewline === -1
              ? inner.trim()
              : inner.slice(firstNewline + 1).replace(/\n$/, "");
          return <CodeFence key={index} language={language} code={code} />;
        }
        return (
          <div key={index}>{renderTextBlocks(segment, `seg-${index}`)}</div>
        );
      })}
    </div>
  );
}
