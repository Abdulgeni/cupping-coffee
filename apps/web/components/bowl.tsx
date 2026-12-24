'use client';

import { useEffect, useRef } from 'react';
import { drawBowl } from '@/lib/bowl';

type Props = { colors?: readonly string[]; seed: number; pixels: number; className?: string };

const NO_COLORS: readonly string[] = [];

export function Bowl({ colors = NO_COLORS, seed, pixels, className = '' }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (canvas.current) drawBowl(canvas.current, { colors, seed, pixels });
  }, [colors, seed, pixels]);
  return (
    <div aria-hidden="true" className={`bowl ${className}`}>
      <canvas ref={canvas} />
    </div>
  );
}
