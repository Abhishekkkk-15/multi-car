import { useState, useEffect, useCallback, useRef } from 'react';
import type { VehicleDefinition } from '@multi-car/shared';
import { PlayerProfileStore } from './PlayerProfileStore';

// ── Stat radar chart (SVG, pure CSS, no deps) ────────────────────────────────

interface StatBar {
  label: string;
  value: number; // 0–100
}

function deriveStats(def: VehicleDefinition): StatBar[] {
  const topSpeed = Math.min(100, (def.topSpeedKph / 350) * 100);
  const enginePeak = def.enginePowerCurveRpm.reduce((max, p) => Math.max(max, p.torqueNm), 0);
  const acceleration = Math.min(100, (enginePeak / 800) * 100);
  const handling = Math.min(100, 100 - (def.driftThreshold.entrySlipAngleDeg / 40) * 100 + 20);
  const braking = Math.min(100, (def.braking.maxForceN / 25000) * 100);
  const nitro = Math.min(100, (def.nitro.boostForceN / 6000) * 100);
  return [
    { label: 'TOP SPEED',     value: Math.round(topSpeed) },
    { label: 'ACCELERATION',  value: Math.round(acceleration) },
    { label: 'HANDLING',      value: Math.round(handling) },
    { label: 'BRAKING',       value: Math.round(braking) },
    { label: 'NITRO',         value: Math.round(nitro) },
  ];
}

function RadarChart({ stats, color }: { stats: StatBar[]; color: string }) {
  const N = stats.length;
  const R = 80;
  const cx = 110;
  const cy = 110;

  function point(i: number, pct: number): [number, number] {
    const angle = (Math.PI * 2 * i) / N - Math.PI / 2;
    return [
      cx + Math.cos(angle) * R * pct,
      cy + Math.sin(angle) * R * pct,
    ];
  }

  const gridLevels = [0.25, 0.5, 0.75, 1.0];

  return (
    <svg width={220} height={220} style={{ overflow: 'visible' }}>
      {/* Grid rings */}
      {gridLevels.map((lvl) => {
        const pts = stats.map((_, i) => point(i, lvl));
        const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + 'Z';
        return <path key={lvl} d={d} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={1} />;
      })}
      {/* Axis spokes */}
      {stats.map((_, i) => {
        const [x, y] = point(i, 1.0);
        return <line key={i} x1={cx} y1={cy} x2={x} y2={y} stroke="rgba(255,255,255,0.1)" strokeWidth={1} />;
      })}
      {/* Data polygon */}
      {(() => {
        const pts = stats.map((s, i) => point(i, s.value / 100));
        const d = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') + 'Z';
        return (
          <>
            <path d={d} fill={color} fillOpacity={0.2} stroke={color} strokeWidth={2} />
            {pts.map(([x, y], i) => (
              <circle key={i} cx={x} cy={y} r={4} fill={color} />
            ))}
          </>
        );
      })()}
      {/* Labels */}
      {stats.map((s, i) => {
        const angle = (Math.PI * 2 * i) / N - Math.PI / 2;
        const lx = cx + Math.cos(angle) * (R + 22);
        const ly = cy + Math.sin(angle) * (R + 22);
        const anchor = Math.abs(Math.cos(angle)) < 0.1 ? 'middle' : Math.cos(angle) > 0 ? 'start' : 'end';
        return (
          <text key={i} x={lx} y={ly + 4} textAnchor={anchor} fontSize={9} fontWeight={700} letterSpacing={1} fill="rgba(255,255,255,0.55)">
            {s.label}
          </text>
        );
      })}
      {/* Stat values */}
      {stats.map((s, i) => {
        const angle = (Math.PI * 2 * i) / N - Math.PI / 2;
        const lx = cx + Math.cos(angle) * (R + 22);
        const ly = cy + Math.sin(angle) * (R + 22);
        const anchor = Math.abs(Math.cos(angle)) < 0.1 ? 'middle' : Math.cos(angle) > 0 ? 'start' : 'end';
        return (
          <text key={i} x={lx} y={ly + 14} textAnchor={anchor} fontSize={11} fontWeight={900} fill={color}>
            {s.value}
          </text>
        );
      })}
    </svg>
  );
}

// ── Paint picker ──────────────────────────────────────────────────────────────

const PAINT_SWATCHES = [
  '#ff0044', '#ff6600', '#ffcc00', '#00ff88', '#00d4ff',
  '#0066ff', '#aa00ff', '#ff00aa', '#ffffff', '#111111',
  '#c0c0c0', '#8b4513', '#2e8b57', '#4169e1', '#dc143c',
  '#ff69b4', '#ffd700', '#00ced1', '#ff4500', '#9400d3',
];

interface PaintPickerProps {
  vehicleId: string;
  currentPaint?: string;
  defaultPaint: string;
  onChange: (hex: string) => void;
}

function PaintPicker({ vehicleId: _vehicleId, currentPaint, defaultPaint, onChange }: PaintPickerProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const active = currentPaint ?? defaultPaint;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 3, color: 'rgba(255,255,255,0.4)' }}>PAINT COLOR</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
        {PAINT_SWATCHES.map((hex) => (
          <button
            key={hex}
            onClick={() => onChange(hex)}
            title={hex}
            style={{
              width: 22,
              height: 22,
              background: hex,
              border: active === hex ? '2px solid white' : '1px solid rgba(255,255,255,0.15)',
              borderRadius: 3,
              cursor: 'pointer',
              padding: 0,
              outline: 'none',
              boxShadow: active === hex ? '0 0 6px white' : 'none',
              transform: active === hex ? 'scale(1.15)' : 'scale(1)',
              transition: 'transform 0.1s',
            }}
          />
        ))}
        {/* Custom color input */}
        <div
          onClick={() => inputRef.current?.click()}
          title="Custom color"
          style={{
            width: 22,
            height: 22,
            background: 'conic-gradient(red, yellow, lime, cyan, blue, magenta, red)',
            border: '1px solid rgba(255,255,255,0.3)',
            borderRadius: 3,
            cursor: 'pointer',
            position: 'relative',
            overflow: 'hidden',
          }}
        >
          <input
            ref={inputRef}
            type="color"
            defaultValue={active}
            onChange={(e) => onChange(e.target.value)}
            style={{ position: 'absolute', opacity: 0, width: '100%', height: '100%', cursor: 'pointer' }}
          />
        </div>
      </div>
      <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', fontVariantNumeric: 'tabular-nums' }}>
        SELECTED: <span style={{ color: active, fontWeight: 800 }}>{active.toUpperCase()}</span>
      </div>
      <button
        onClick={() => onChange(defaultPaint)}
        style={{ alignSelf: 'flex-start', background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', color: 'rgba(255,255,255,0.4)', fontSize: 9, fontWeight: 700, letterSpacing: 2, padding: '3px 8px', cursor: 'pointer' }}
      >
        RESET TO DEFAULT
      </button>
    </div>
  );
}

// ── Plate editor ──────────────────────────────────────────────────────────────

function PlateEditor({ vehicleId, currentText, onChange }: { vehicleId: string; currentText?: string; onChange: (text: string) => void }) {
  const [input, setInput] = useState(currentText ?? '');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 3, color: 'rgba(255,255,255,0.4)' }}>LICENSE PLATE</div>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
        <input
          value={input}
          maxLength={8}
          onChange={(e) => setInput(e.target.value.toUpperCase())}
          placeholder="MULTI-1"
          style={{
            width: 110,
            background: '#f8f4e8',
            border: '3px solid #888',
            borderRadius: 4,
            color: '#222',
            fontWeight: 900,
            fontSize: 16,
            letterSpacing: 3,
            padding: '4px 8px',
            textAlign: 'center',
            textTransform: 'uppercase',
            fontFamily: 'monospace',
          }}
        />
        <button
          onClick={() => onChange(input)}
          style={{ background: 'rgba(0,240,255,0.15)', border: '1px solid rgba(0,240,255,0.4)', color: '#00f0ff', fontSize: 10, fontWeight: 800, letterSpacing: 2, padding: '5px 10px', cursor: 'pointer' }}
        >
          APPLY
        </button>
      </div>
      <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.25)' }}>MAX 8 CHARS · AUTO UPPERCASE · {vehicleId}</div>
    </div>
  );
}

// ── Neon toggle ───────────────────────────────────────────────────────────────

const NEON_COLORS = ['#00f0ff', '#ff00aa', '#00ff88', '#ff6600', '#aa00ff', '#ffcc00'];

function NeonPicker({ current, onChange }: { current?: string; onChange: (color: string | undefined) => void }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 3, color: 'rgba(255,255,255,0.4)' }}>NEON UNDERGLOW</div>
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        <button
          onClick={() => onChange(undefined)}
          style={{ padding: '4px 10px', fontSize: 9, fontWeight: 800, letterSpacing: 2, background: !current ? 'rgba(255,255,255,0.2)' : 'transparent', border: '1px solid rgba(255,255,255,0.3)', color: 'rgba(255,255,255,0.6)', cursor: 'pointer' }}
        >
          OFF
        </button>
        {NEON_COLORS.map((hex) => (
          <button
            key={hex}
            onClick={() => onChange(hex)}
            style={{
              width: 26,
              height: 26,
              background: hex,
              border: current === hex ? '2px solid white' : '1px solid rgba(255,255,255,0.15)',
              borderRadius: 4,
              cursor: 'pointer',
              boxShadow: current === hex ? `0 0 10px ${hex}` : 'none',
              padding: 0,
            }}
          />
        ))}
      </div>
    </div>
  );
}

// ── Vehicle selector card ─────────────────────────────────────────────────────

interface VehicleCardProps {
  def: VehicleDefinition;
  owned: boolean;
  selected: boolean;
  onSelect: () => void;
}

const CLASS_COLOR: Record<string, string> = {
  sports: '#00f0ff',
  muscle: '#ff6600',
  super:  '#aa00ff',
  hyper:  '#ff00aa',
};

function VehicleCard({ def, owned, selected, onSelect }: VehicleCardProps) {
  const color = CLASS_COLOR[def.class] ?? '#ffffff';
  return (
    <button
      onClick={owned ? onSelect : undefined}
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 4,
        padding: '10px 14px',
        background: selected ? `rgba(${hexToRgb(color)}, 0.18)` : 'rgba(255,255,255,0.04)',
        border: selected ? `1px solid ${color}` : '1px solid rgba(255,255,255,0.1)',
        cursor: owned ? 'pointer' : 'not-allowed',
        textAlign: 'left',
        opacity: owned ? 1 : 0.45,
        transition: 'background 0.15s, border-color 0.15s',
        outline: 'none',
        width: '100%',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span style={{ fontSize: 12, fontWeight: 900, color: selected ? color : '#fff', letterSpacing: 1 }}>
          {def.displayName}
        </span>
        <span style={{ fontSize: 9, fontWeight: 800, letterSpacing: 2, color, border: `1px solid ${color}`, padding: '1px 5px', borderRadius: 2 }}>
          {def.class.toUpperCase()}
        </span>
      </div>
      <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.35)', letterSpacing: 1 }}>
        {def.topSpeedKph} KPH MAX
        {!owned && <span style={{ marginLeft: 8, color: '#ff9900' }}>🔒 LOCKED</span>}
      </div>
    </button>
  );
}

function hexToRgb(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `${r}, ${g}, ${b}`;
}

// ── Profile header ─────────────────────────────────────────────────────────────

function ProfileBar() {
  const [profile, setProfile] = useState(() => PlayerProfileStore.get());
  useEffect(() => PlayerProfileStore.subscribe(() => setProfile(PlayerProfileStore.get())), []);

  const xpForNextLevel = profile.level * 1000;
  const xpProgress = (profile.xp % 1000) / 10;

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      gap: 20,
      padding: '10px 20px',
      background: 'rgba(0,0,0,0.6)',
      borderBottom: '1px solid rgba(255,255,255,0.08)',
      fontSize: 11,
      fontWeight: 700,
    }}>
      <div style={{ color: '#00f0ff', fontSize: 16, fontWeight: 900, letterSpacing: 2 }}>
        LVL {profile.level}
      </div>
      <div style={{ flex: 1, maxWidth: 180 }}>
        <div style={{ height: 4, background: 'rgba(255,255,255,0.1)', borderRadius: 2, overflow: 'hidden' }}>
          <div style={{ height: '100%', width: `${xpProgress}%`, background: '#00f0ff', borderRadius: 2, transition: 'width 0.4s' }} />
        </div>
        <div style={{ fontSize: 9, color: 'rgba(255,255,255,0.3)', marginTop: 3 }}>
          {profile.xp % 1000} / {xpForNextLevel % 1000 === 0 ? 1000 : xpForNextLevel % 1000} XP
        </div>
      </div>
      <div style={{ color: '#ffcc00' }}>💰 {profile.coins}</div>
      <div style={{ color: 'rgba(255,255,255,0.4)' }}>
        {profile.stats.wins}W / {profile.stats.losses}L · {profile.stats.totalRaces} RACES
      </div>
      <div style={{
        fontSize: 10,
        fontWeight: 900,
        letterSpacing: 2,
        color: '#ff9900',
        border: '1px solid #ff9900',
        padding: '2px 7px',
        borderRadius: 2,
      }}>
        {profile.rank.tier.toUpperCase()} · {profile.rank.mmr} MMR
      </div>
    </div>
  );
}

// ── Main GarageScreen ─────────────────────────────────────────────────────────

export interface GarageScreenProps {
  vehicles: VehicleDefinition[];
  selectedVehicleId: string;
  onSelectVehicle: (id: string) => void;
  onClose: () => void;
}

export function GarageScreen({ vehicles, selectedVehicleId, onSelectVehicle, onClose }: GarageScreenProps) {
  const [, forceUpdate] = useState(0);
  useEffect(() => PlayerProfileStore.subscribe(() => forceUpdate((n) => n + 1)), []);

  const profile = PlayerProfileStore.get();
  const selectedDef = vehicles.find((v) => v.id === selectedVehicleId) ?? vehicles[0]!;
  const stats = deriveStats(selectedDef);
  const customization = PlayerProfileStore.getCustomization(selectedVehicleId);
  const classColor = CLASS_COLOR[selectedDef.class] ?? '#00f0ff';

  const handlePaintChange = useCallback((hex: string) => {
    PlayerProfileStore.setCustomization(selectedVehicleId, { paint: hex });
  }, [selectedVehicleId]);

  const handlePlateChange = useCallback((text: string) => {
    PlayerProfileStore.setCustomization(selectedVehicleId, { plateText: text });
  }, [selectedVehicleId]);

  const handleNeonChange = useCallback((color: string | undefined) => {
    PlayerProfileStore.setCustomization(selectedVehicleId, { neonColor: color });
  }, [selectedVehicleId]);

  return (
    <div style={{
      position: 'absolute',
      inset: 0,
      display: 'flex',
      flexDirection: 'column',
      background: 'rgba(0,0,0,0.88)',
      backdropFilter: 'blur(4px)',
      fontFamily: 'inherit',
      color: '#fff',
      zIndex: 10,
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', padding: '12px 20px', borderBottom: '1px solid rgba(255,255,255,0.1)', gap: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: 5, color: '#00f0ff' }}>GARAGE</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', letterSpacing: 2 }}>
          {selectedDef.displayName.toUpperCase()} · {selectedDef.class.toUpperCase()} CLASS
        </div>
        <div style={{ flex: 1 }} />
        <button
          onClick={onClose}
          style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: 800, letterSpacing: 3, padding: '6px 14px', cursor: 'pointer' }}
        >
          ↩ TO TRACK
        </button>
      </div>

      <ProfileBar />

      {/* Body */}
      <div style={{ flex: 1, display: 'flex', overflow: 'hidden' }}>
        {/* Left: vehicle selector */}
        <div style={{ width: 220, display: 'flex', flexDirection: 'column', borderRight: '1px solid rgba(255,255,255,0.08)', overflow: 'auto' }}>
          <div style={{ padding: '10px 14px 6px', fontSize: 9, fontWeight: 800, letterSpacing: 3, color: 'rgba(255,255,255,0.3)' }}>
            MY VEHICLES ({profile.garage.ownedVehicleIds.length})
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, padding: '0 8px 8px' }}>
            {vehicles.map((def) => (
              <VehicleCard
                key={def.id}
                def={def}
                owned={PlayerProfileStore.isOwned(def.id)}
                selected={def.id === selectedVehicleId}
                onSelect={() => onSelectVehicle(def.id)}
              />
            ))}
          </div>
        </div>

        {/* Center: showroom canvas (pass-through — Canvas renders behind this overlay) */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', padding: 24, gap: 16 }}>
          {/* Vehicle info overlay on the canvas area */}
          <div style={{ background: 'rgba(0,0,0,0.45)', border: `1px solid rgba(${hexToRgb(classColor)},0.3)`, padding: '14px 24px', textAlign: 'center', backdropFilter: 'blur(2px)' }}>
            <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 4, color: classColor }}>
              {selectedDef.class.toUpperCase()} CLASS
            </div>
            <div style={{ fontSize: 28, fontWeight: 900, letterSpacing: 3, color: '#fff', marginTop: 4 }}>
              {selectedDef.displayName}
            </div>
            <div style={{ display: 'flex', gap: 24, justifyContent: 'center', marginTop: 8, fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>
              <span>TOP SPEED <strong style={{ color: classColor }}>{selectedDef.topSpeedKph} KPH</strong></span>
              <span>MASS <strong style={{ color: classColor }}>{selectedDef.mass} KG</strong></span>
              <span>GEARS <strong style={{ color: classColor }}>{selectedDef.gearRatios.length}</strong></span>
            </div>
          </div>
          <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.2)', letterSpacing: 2 }}>
            PRESS <kbd style={{ border: '1px solid rgba(255,255,255,0.3)', padding: '0 4px', fontSize: 10 }}>V</kbd> TO CYCLE VEHICLES
          </div>
        </div>

        {/* Right: stats + customization */}
        <div style={{ width: 280, display: 'flex', flexDirection: 'column', borderLeft: '1px solid rgba(255,255,255,0.08)', overflow: 'auto', padding: '16px 20px', gap: 20 }}>
          {/* Radar chart */}
          <div>
            <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 3, color: 'rgba(255,255,255,0.3)', marginBottom: 8 }}>PERFORMANCE</div>
            <div style={{ display: 'flex', justifyContent: 'center' }}>
              <RadarChart stats={stats} color={classColor} />
            </div>
          </div>

          {/* Stats table */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            {stats.map((s) => (
              <div key={s.label} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{ width: 88, fontSize: 9, fontWeight: 700, letterSpacing: 1, color: 'rgba(255,255,255,0.35)' }}>{s.label}</div>
                <div style={{ flex: 1, height: 4, background: 'rgba(255,255,255,0.08)', borderRadius: 2, overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: `${s.value}%`, background: classColor, borderRadius: 2, transition: 'width 0.4s' }} />
                </div>
                <div style={{ width: 28, textAlign: 'right', fontSize: 10, fontWeight: 900, color: classColor }}>{s.value}</div>
              </div>
            ))}
          </div>

          <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', paddingTop: 16 }} />

          {/* Customization */}
          {selectedDef.customizationSlots.paint && (
            <PaintPicker
              vehicleId={selectedVehicleId}
              currentPaint={customization.paint}
              defaultPaint={selectedDef.assets.defaultPaintHex}
              onChange={handlePaintChange}
            />
          )}

          {selectedDef.customizationSlots.neon && (
            <NeonPicker current={customization.neonColor} onChange={handleNeonChange} />
          )}

          {selectedDef.customizationSlots.plate && (
            <PlateEditor
              vehicleId={selectedVehicleId}
              currentText={customization.plateText}
              onChange={handlePlateChange}
            />
          )}
        </div>
      </div>
    </div>
  );
}
