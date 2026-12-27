import React, { useMemo } from 'react';
import katex from 'katex';

interface MathTextProps {
  text: string;
  className?: string;
}

/**
 * Renders plain text mixed with inline ($...$) and display ($$...$$) LaTeX formulas via KaTeX.
 * Safe against HTML injection because plain text segments are rendered by React and KaTeX runs with trust: false.
 */
export function MathText({ text, className = '' }: MathTextProps) {
  const parts = useMemo(() => {
    if (!text || typeof text !== 'string') return [];
    const regex = /(\$\$[\s\S]+?\$\$|\$[^$\n]+?\$)/g;
    const segments: Array<{ kind: 'text' | 'math'; content: string; display?: boolean }> = [];
    let lastIndex = 0;
    let match: RegExpExecArray | null = null;

    while ((match = regex.exec(text)) !== null) {
      if (match.index > lastIndex) {
        segments.push({ kind: 'text', content: text.slice(lastIndex, match.index) });
      }
      const token = match[0];
      if (token.startsWith('$$') && token.endsWith('$$')) {
        segments.push({ kind: 'math', content: token.slice(2, -2).trim(), display: true });
      } else {
        segments.push({ kind: 'math', content: token.slice(1, -1).trim(), display: false });
      }
      lastIndex = match.index + token.length;
    }

    if (lastIndex < text.length) {
      segments.push({ kind: 'text', content: text.slice(lastIndex) });
    }
    return segments;
  }, [text]);

  if (!text) return null;

  return (
    <span className={className}>
      {parts.map((seg, i) => {
        if (seg.kind === 'text') {
          return <React.Fragment key={i}>{seg.content}</React.Fragment>;
        }
        try {
          const html = katex.renderToString(seg.content, {
            displayMode: Boolean(seg.display),
            throwOnError: false,
            strict: false,
            trust: false,
          });
          return (
            <span
              key={i}
              className={seg.display ? 'block my-2 overflow-x-auto' : 'inline-block align-middle mx-0.5'}
              dangerouslySetInnerHTML={{ __html: html }}
            />
          );
        } catch {
          return <React.Fragment key={i}>{seg.content}</React.Fragment>;
        }
      })}
    </span>
  );
}
