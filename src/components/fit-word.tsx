"use client";

import { useEffect, useRef, useState } from "react";
import { splitWord } from "@/lib/word-split";

/**
 * A Dutch word on one line: shrinks a little if needed, never cut off, never
 * broken at a random letter. Really long words are split in two at a natural
 * point ("veiligheids-" / "schoenen").
 */
export function FitWord({
  text,
  syllables,
  size = 18,
  minScale = 0.72,
  className,
}: {
  text: string;
  syllables?: string | null;
  /** Normal font size in px. */
  size?: number;
  minScale?: number;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Average bold glyph width ≈ 0.6 × font size.
  const fitFor = (chars: number) => Math.min(size, width / (chars * 0.6));
  let lines = [text];
  let fontSize = size;
  if (width) {
    fontSize = fitFor(text.length);
    if (fontSize < size * minScale) {
      const parts = splitWord(text, syllables);
      if (parts.length === 2) {
        lines = parts;
        fontSize = fitFor(Math.max(...parts.map((p) => p.length)));
      }
    }
  }

  return (
    <div ref={ref} lang="nl" className={className} aria-label={text} style={{ fontSize, lineHeight: 1.2 }}>
      {lines.map((line, i) => (
        <span key={i} aria-hidden className="block whitespace-nowrap">
          {line}
        </span>
      ))}
    </div>
  );
}
