"use client";

import { createElement, useEffect, useRef, type ReactNode } from "react";

type Props = {
  as?: "h1" | "h2" | "h3" | "p" | "span";
  id?: string;
  className?: string;
  children: ReactNode;
};

/** Text that is built out of glowing particles whenever it is on screen. */
export default function ParticleText({ as = "span", children, ...rest }: Props) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let cancelled = false;
    let cleanup: (() => void) | undefined;
    // Three.js is loaded after the page is interactive, not before.
    void import("@/lib/particle-text").then((engine) => {
      if (!cancelled) cleanup = engine.registerParticleText(el);
    });
    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return createElement(as, { ...rest, ref, "data-emb": "armed" }, children);
}
