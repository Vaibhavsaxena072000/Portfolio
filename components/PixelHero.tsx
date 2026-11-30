"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPixelPortrait } from "@/lib/pixel-portrait";

type Props = {
  photo: string;
  focus?: { x: number; y: number };
  zoom?: number;
  label: string;
  children: ReactNode;
};

export default function PixelHero({ photo, focus, zoom, label, children }: Props) {
  const fx = focus?.x;
  const fy = focus?.y;
  const heroRef = useRef<HTMLElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [missingPhoto, setMissingPhoto] = useState(false);

  useEffect(() => {
    const hero = heroRef.current;
    const canvas = canvasRef.current;
    if (!hero || !canvas) return;
    setMissingPhoto(false);
    return createPixelPortrait(hero, canvas, {
      photo,
      focus: fx !== undefined && fy !== undefined ? { x: fx, y: fy } : undefined,
      zoom,
      onPlaceholder: () => setMissingPhoto(true),
    });
  }, [photo, fx, fy, zoom]);

  return (
    <section ref={heroRef} className="hero" id="top" aria-label="Introduction">
      <canvas ref={canvasRef} className="hero-canvas" role="img" aria-label={label} />
      <div className="hero-copy">
        {children}
        <p className="hint">
          {missingPhoto ? (
            <span className="hint-note">Showing a stand-in portrait. Add your photo at public/me.jpg.</span>
          ) : (
            <>
              <span className="hint-hover">Move your cursor over the portrait.</span>
              <span className="hint-touch">Drag across the portrait.</span>
            </>
          )}
        </p>
      </div>
    </section>
  );
}
