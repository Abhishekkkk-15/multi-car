/**
 * Phase 14 performance budget monitor.
 * Measures real-time metrics against TDD §13 targets and surfaces violations.
 *
 * TDD §13 budget targets (mid-range GPU, 8 players worst-case):
 *   Draw calls  < 200 per frame
 *   Triangles   < 500 000 per frame
 *   Particles   < 2 000 active
 *   Textures    < 50 GPU resident
 *   JS heap     < 200 MB (estimated via performance.memory when available)
 */
import { useRef, useState } from 'react';
import { useFrame, useThree } from '@react-three/fiber';

interface BudgetSample {
  calls: number;
  tris: number;
  fps: number;
  textures: number;
  heap: number; // MB, 0 if unavailable
}

const BUDGET = {
  calls:    200,
  tris:     500_000,
  fps:      55,   // alert below 55 (5 FPS headroom before 60 hard floor)
  textures: 50,
  heap:     200,
};

function color(value: number, limit: number): string {
  const ratio = value / limit;
  if (ratio > 0.9) return '#ff4444';
  if (ratio > 0.7) return '#ffaa00';
  return '#57cc99';
}

function fmt(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`;
}

interface PerformanceBudgetProps {
  visible: boolean;
}

export function PerformanceBudget({ visible }: PerformanceBudgetProps) {
  const { gl } = useThree();
  const [sample, setSample] = useState<BudgetSample>({ calls: 0, tris: 0, fps: 60, textures: 0, heap: 0 });
  const fpsAccum = useRef({ frames: 0, elapsed: 0 });
  const updateInterval = useRef(0);

  useFrame((_state, dt) => {
    const acc = fpsAccum.current;
    acc.frames++;
    acc.elapsed += dt;

    updateInterval.current += dt;
    if (updateInterval.current < 0.5) return; // update 2x per second
    updateInterval.current = 0;

    const fps = acc.frames / acc.elapsed;
    acc.frames = 0;
    acc.elapsed = 0;

    const info = gl.info;
    const perfWithMemory = performance as unknown as { memory?: { usedJSHeapSize: number } };
    const heap = perfWithMemory.memory
      ? Math.round(perfWithMemory.memory.usedJSHeapSize / 1_048_576)
      : 0;

    setSample({
      calls: info.render.calls,
      tris: info.render.triangles,
      fps: Math.round(fps),
      textures: info.memory.textures,
      heap,
    });
  });

  if (!visible) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 48,
      left: 12,
      zIndex: 90,
      background: 'rgba(0,0,0,0.85)',
      border: '1px solid rgba(255,255,255,0.12)',
      padding: '10px 14px',
      fontFamily: 'monospace',
      fontSize: 11,
      lineHeight: 1.8,
      color: '#fff',
      userSelect: 'none',
      pointerEvents: 'none',
    }}>
      <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 3, color: '#00f0ff', marginBottom: 4 }}>
        PERF BUDGET (TDD §13)
      </div>
      <BudgetRow label="DRAW CALLS" value={sample.calls}  limit={BUDGET.calls}    unit="" />
      <BudgetRow label="TRIANGLES " value={sample.tris}   limit={BUDGET.tris}     unit="" format={fmt} />
      <BudgetRow label="FPS       " value={sample.fps}    limit={BUDGET.fps}      unit="" invert />
      <BudgetRow label="TEXTURES  " value={sample.textures} limit={BUDGET.textures} unit="" />
      {sample.heap > 0 && (
        <BudgetRow label="JS HEAP   " value={sample.heap}  limit={BUDGET.heap}     unit="MB" />
      )}
    </div>
  );
}

function BudgetRow({
  label, value, limit, unit, format = String, invert = false,
}: {
  label: string;
  value: number;
  limit: number;
  unit: string;
  format?: (n: number) => string;
  invert?: boolean;
}) {
  const col = invert ? color(limit, value) : color(value, limit);
  return (
    <div style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}>
      <span style={{ color: 'rgba(255,255,255,0.45)' }}>{label}</span>
      <span style={{ color: col, fontWeight: 700 }}>
        {format(value)}{unit} <span style={{ color: 'rgba(255,255,255,0.25)', fontWeight: 400 }}>/{format(limit)}{unit}</span>
      </span>
    </div>
  );
}

