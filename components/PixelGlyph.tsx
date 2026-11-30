import { glyphs, type GlyphName } from "@/lib/glyphs";

export default function PixelGlyph({ name }: { name: GlyphName }) {
  const rows = glyphs[name];
  const size = rows[0].length;
  const cell = 8;
  const gap = 2;
  const span = size * cell;

  return (
    <svg className="glyph" viewBox={`0 0 ${span} ${span}`} aria-hidden="true">
      {rows.flatMap((row, y) =>
        [...row].map((ch, x) => (
          <rect
            key={`${x}-${y}`}
            className={ch === "#" ? "on" : "off"}
            x={x * cell}
            y={y * cell}
            width={cell - gap}
            height={cell - gap}
          />
        )),
      )}
    </svg>
  );
}
