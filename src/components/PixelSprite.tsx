import React from 'react';

interface PixelSpriteProps {
  rows: string[];
  palette: Record<string, string>;
  className?: string;
  glowColor?: string;
  label?: string;
}

/** Renderiza uma matriz pixel art em SVG nítido (shape-rendering crispEdges). */
export const PixelSprite: React.FC<PixelSpriteProps> = ({
  rows,
  palette,
  className = 'w-12 h-12',
  glowColor,
  label,
}) => {
  const h = rows.length;
  const w = rows[0]?.length ?? 16;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      shapeRendering="crispEdges"
      className={`pixelated shrink-0 ${className}`}
      style={glowColor ? { filter: `drop-shadow(0 0 6px ${glowColor}55)` } : undefined}
      role={label ? 'img' : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      {rows.map((row, y) =>
        Array.from(row).map((ch, x) => {
          if (ch === '.' || ch === ' ') return null;
          const fill = palette[ch];
          if (!fill) return null;
          return <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={fill} />;
        }),
      )}
    </svg>
  );
};
