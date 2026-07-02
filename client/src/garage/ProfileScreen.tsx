import { useState, useEffect } from 'react';
import { formatRaceTime } from '../race/RaceManager';
import { PlayerProfileStore } from './PlayerProfileStore';
import type { RaceResultDelta } from '@multi-car/shared';

const RANK_COLORS: Record<string, string> = {
  bronze: '#cd7f32',
  silver: '#c0c0c0',
  gold: '#ffd700',
  platinum: '#00f0ff',
  diamond: '#b9f2ff',
  master: '#ff00aa',
};

// ── XP Award Toast ────────────────────────────────────────────────────────────

export function XpToast({ delta, onDone }: { delta: RaceResultDelta; onDone: () => void }) {
  const [visible, setVisible] = useState(true);

  useEffect(() => {
    const id = setTimeout(() => {
      setVisible(false);
      setTimeout(onDone, 500);
    }, 3500);
    return () => clearTimeout(id);
  }, [onDone]);

  return (
    <div style={{
      position: 'absolute',
      top: '50%',
      left: '50%',
      transform: `translate(-50%, -50%) scale(${visible ? 1 : 0.8})`,
      opacity: visible ? 1 : 0,
      transition: 'opacity 0.5s, transform 0.5s',
      background: 'rgba(0,0,0,0.88)',
      border: '1px solid rgba(0,240,255,0.3)',
      padding: '24px 36px',
      textAlign: 'center',
      pointerEvents: 'none',
      zIndex: 20,
      minWidth: 280,
    }}>
      <div style={{ fontSize: 10, fontWeight: 800, letterSpacing: 4, color: '#00f0ff', marginBottom: 8 }}>RACE COMPLETE</div>

      {delta.leveledUp && (
        <div style={{ fontSize: 22, fontWeight: 900, color: '#ffd700', letterSpacing: 2, marginBottom: 8, textShadow: '0 0 20px #ffd700' }}>
          LEVEL UP! → {delta.newLevel}
        </div>
      )}

      <div style={{ display: 'flex', gap: 24, justifyContent: 'center', margin: '12px 0' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 2, color: 'rgba(255,255,255,0.4)' }}>XP</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#00f0ff' }}>+{delta.xpGained}</div>
        </div>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 2, color: 'rgba(255,255,255,0.4)' }}>COINS</div>
          <div style={{ fontSize: 28, fontWeight: 900, color: '#ffcc00' }}>+{delta.coinsGained}</div>
        </div>
      </div>

      {delta.newFastestLap && (
        <div style={{ fontSize: 11, fontWeight: 800, color: '#00ff88', letterSpacing: 2 }}>
          ★ NEW FASTEST LAP
        </div>
      )}

      {delta.mmrDelta !== 0 && (
        <div style={{ marginTop: 8, fontSize: 11, fontWeight: 700, color: delta.mmrDelta > 0 ? '#00f0ff' : '#ff4444', letterSpacing: 1 }}>
          MMR {delta.mmrDelta > 0 ? '+' : ''}{delta.mmrDelta}
          {delta.rankChanged && <span style={{ marginLeft: 8, color: '#ffd700' }}>RANK UP: {delta.newRankTier.toUpperCase()}</span>}
        </div>
      )}
    </div>
  );
}

// ── Profile Screen ─────────────────────────────────────────────────────────────

export function ProfileScreen({ onClose }: { onClose: () => void }) {
  const [profile, setProfile] = useState(() => PlayerProfileStore.get());
  useEffect(() => PlayerProfileStore.subscribe(() => setProfile(PlayerProfileStore.get())), []);

  const xpForNextLevel = profile.level * 1000;
  const xpInCurrentLevel = profile.xp % 1000;
  const xpProgress = (xpInCurrentLevel / 1000) * 100;
  const rankColor = RANK_COLORS[profile.rank.tier] ?? '#ffffff';

  const wins = profile.stats.wins;
  const losses = profile.stats.losses;
  const total = profile.stats.totalRaces;
  const winRate = total > 0 ? Math.round((wins / total) * 100) : 0;
  const playHours = (profile.stats.totalPlayTimeSec / 3600).toFixed(1);

  return (
    <div style={{
      position: 'absolute',
      inset: 0,
      display: 'flex',
      flexDirection: 'column',
      background: 'rgba(0,0,0,0.90)',
      backdropFilter: 'blur(4px)',
      color: '#fff',
      zIndex: 10,
      fontFamily: 'inherit',
    }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'center', padding: '14px 24px', borderBottom: '1px solid rgba(255,255,255,0.08)', gap: 16 }}>
        <div style={{ fontSize: 11, fontWeight: 900, letterSpacing: 5, color: '#00f0ff' }}>PROFILE</div>
        <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)', letterSpacing: 2 }}>{profile.username}</div>
        <div style={{ flex: 1 }} />
        <button
          onClick={onClose}
          style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.2)', color: 'rgba(255,255,255,0.5)', fontSize: 10, fontWeight: 800, letterSpacing: 3, padding: '6px 14px', cursor: 'pointer' }}
        >
          ↩ CLOSE
        </button>
      </div>

      <div style={{ flex: 1, overflow: 'auto', padding: '24px', display: 'flex', gap: 24, flexWrap: 'wrap', alignContent: 'flex-start' }}>

        {/* Identity card */}
        <div style={{ width: '100%', display: 'flex', gap: 24, alignItems: 'flex-start', flexWrap: 'wrap' }}>

          {/* Level + XP */}
          <div style={{ padding: '20px 28px', background: 'rgba(0,240,255,0.06)', border: '1px solid rgba(0,240,255,0.15)', minWidth: 220 }}>
            <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 3, color: 'rgba(255,255,255,0.4)', marginBottom: 4 }}>LEVEL</div>
            <div style={{ fontSize: 56, fontWeight: 900, color: '#00f0ff', lineHeight: 1 }}>{profile.level}</div>
            <div style={{ marginTop: 12 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 9, color: 'rgba(255,255,255,0.35)', marginBottom: 4 }}>
                <span>{xpInCurrentLevel} XP</span>
                <span>{xpForNextLevel % 1000 === 0 ? 1000 : xpForNextLevel % 1000} XP to next</span>
              </div>
              <div style={{ height: 6, background: 'rgba(255,255,255,0.08)', borderRadius: 3, overflow: 'hidden' }}>
                <div style={{ height: '100%', width: `${xpProgress}%`, background: '#00f0ff', borderRadius: 3, transition: 'width 0.4s' }} />
              </div>
            </div>
            <div style={{ marginTop: 12, fontSize: 12, color: '#ffcc00', fontWeight: 800 }}>
              💰 {profile.coins} COINS
            </div>
          </div>

          {/* Rank */}
          <div style={{ padding: '20px 28px', background: `rgba(${hexToRgb(rankColor)},0.06)`, border: `1px solid rgba(${hexToRgb(rankColor)},0.2)`, minWidth: 180 }}>
            <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 3, color: 'rgba(255,255,255,0.4)', marginBottom: 4 }}>RANK</div>
            <div style={{ fontSize: 32, fontWeight: 900, color: rankColor, letterSpacing: 3 }}>{profile.rank.tier.toUpperCase()}</div>
            <div style={{ fontSize: 20, fontWeight: 700, color: 'rgba(255,255,255,0.5)', marginTop: 4 }}>{profile.rank.mmr} MMR</div>
          </div>

          {/* Total XP */}
          <div style={{ padding: '20px 28px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', minWidth: 160 }}>
            <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 3, color: 'rgba(255,255,255,0.4)', marginBottom: 4 }}>TOTAL XP</div>
            <div style={{ fontSize: 32, fontWeight: 900, color: '#fff' }}>{profile.xp.toLocaleString()}</div>
            <div style={{ fontSize: 10, color: 'rgba(255,255,255,0.3)', marginTop: 4 }}>{playHours} hrs played</div>
          </div>
        </div>

        {/* Race stats */}
        <div style={{ padding: '20px 24px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', minWidth: 260 }}>
          <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 3, color: 'rgba(255,255,255,0.4)', marginBottom: 16 }}>RACE STATS</div>
          {[
            { label: 'Total Races', value: `${total}` },
            { label: 'Wins', value: `${wins}`, color: '#00ff88' },
            { label: 'Losses', value: `${losses}`, color: '#ff4444' },
            { label: 'Win Rate', value: `${winRate}%`, color: winRate >= 50 ? '#00ff88' : '#ff9900' },
            { label: 'Play Time', value: `${playHours}h` },
          ].map(({ label, value, color }) => (
            <div key={label} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
              <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>{label}</span>
              <span style={{ fontSize: 11, fontWeight: 800, color: color ?? '#fff' }}>{value}</span>
            </div>
          ))}
        </div>

        {/* Fastest laps */}
        <div style={{ padding: '20px 24px', background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', minWidth: 260 }}>
          <div style={{ fontSize: 9, fontWeight: 800, letterSpacing: 3, color: 'rgba(255,255,255,0.4)', marginBottom: 16 }}>FASTEST LAPS</div>
          {Object.entries(profile.stats.fastestLaps).length === 0 ? (
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.3)' }}>No lap records yet — complete a race to set one!</div>
          ) : (
            Object.entries(profile.stats.fastestLaps).map(([trackId, ms]) => (
              <div key={trackId} style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0', borderBottom: '1px solid rgba(255,255,255,0.05)' }}>
                <span style={{ fontSize: 11, color: 'rgba(255,255,255,0.5)' }}>{trackId.replace('_', ' ').toUpperCase()}</span>
                <span style={{ fontSize: 12, fontWeight: 900, color: '#00f0ff', fontVariantNumeric: 'tabular-nums' }}>
                  ★ {formatRaceTime(ms)}
                </span>
              </div>
            ))
          )}
        </div>

      </div>
    </div>
  );
}

function hexToRgb(hex: string): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  if (isNaN(r) || isNaN(g) || isNaN(b)) return '255, 255, 255';
  return `${r}, ${g}, ${b}`;
}
