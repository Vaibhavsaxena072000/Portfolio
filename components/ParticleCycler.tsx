"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Engine = typeof import("@/lib/particle-text");

/** One line that cycles through words: particles build a word, hold it, scatter, and build the next. */
export default function ParticleCycler({ words, holdMs = 3800 }: { words: string[]; holdMs?: number }) {
  const ref = useRef<HTMLParagraphElement>(null);
  const engine = useRef<Engine | null>(null);
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    void import("@/lib/particle-text").then((m) => {
      if (cancelled) return;
      engine.current = m;
      cleanup = m.registerParticleText(el);
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(() => setIndex((i) => (i + 1) % words.length), holdMs);
    return () => window.clearInterval(timer);
  }, [words.length, holdMs]);

  // Every word change (including wrapping back to the first) scatters the old word and builds the new one.
  // A layout effect, so the new word's text is hidden before it is ever painted.
  const mounted = useRef(false);
  useLayoutEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    if (ref.current) engine.current?.refreshParticleText(ref.current);
  }, [index]);

  return (
    <p ref={ref} className="cycler" data-emb="armed" aria-hidden="true">
      {words[index]}
    </p>
  );
}
