import { useState } from 'react';
import { useAudioManager } from './useAudio';
import type { AudioManagerVolumes } from './AudioManager';

type BusName = keyof AudioManagerVolumes;

const BUS_LABELS: Record<BusName, string> = {
  master: 'MASTER',
  engine: 'ENGINE',
  sfx: 'SFX',
  ui: 'UI',
  music: 'MUSIC',
};

interface AudioSettingsPanelProps {
  onClose: () => void;
}

export function AudioSettingsPanel({ onClose }: AudioSettingsPanelProps) {
  const mgr = useAudioManager();
  const [volumes, setVolumes] = useState<AudioManagerVolumes>({ ...mgr.volumes });

  const handleChange = (bus: BusName, value: number) => {
    mgr.setVolume(bus, value);
    setVolumes((prev) => ({ ...prev, [bus]: value }));
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 120,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,0.8)',
    }}>
      <div style={{
        background: '#0a0a0f', border: '1px solid rgba(0,240,255,0.25)',
        padding: '32px 40px', minWidth: 340,
      }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 4, color: '#00f0ff', marginBottom: 24 }}>
          AUDIO SETTINGS
        </div>

        {(Object.keys(BUS_LABELS) as BusName[]).map((bus) => (
          <div key={bus} style={{ marginBottom: 18 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 2, color: 'rgba(255,255,255,0.6)' }}>
                {BUS_LABELS[bus]}
              </span>
              <span style={{ fontSize: 10, fontWeight: 700, color: '#fff', fontVariantNumeric: 'tabular-nums' }}>
                {Math.round(volumes[bus] * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={0} max={1} step={0.01}
              value={volumes[bus]}
              onChange={(e) => handleChange(bus, parseFloat(e.target.value))}
              style={{ width: '100%', accentColor: '#00f0ff', cursor: 'pointer' }}
            />
          </div>
        ))}

        <button
          onClick={onClose}
          style={{
            marginTop: 16, width: '100%', padding: '10px', fontSize: 11,
            fontWeight: 800, letterSpacing: 3, color: '#000',
            background: '#00f0ff', border: 'none', cursor: 'pointer',
            textTransform: 'uppercase',
          }}
        >
          CLOSE
        </button>
      </div>
    </div>
  );
}
