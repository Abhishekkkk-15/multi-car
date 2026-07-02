import { useState, useCallback } from 'react';
import {
  loadControlBindings,
  saveControlBindings,
  resetControlBindings,
  formatKeyCode,
  CONTROL_LABELS,
  type ControlBindings,
} from './ControlsConfig';

interface ControlsSettingsPanelProps {
  onClose: () => void;
}

export function ControlsSettingsPanel({ onClose }: ControlsSettingsPanelProps) {
  const [bindings, setBindings] = useState<ControlBindings>(loadControlBindings);
  const [rebinding, setRebinding] = useState<keyof ControlBindings | null>(null);

  const startRebind = useCallback((action: keyof ControlBindings) => {
    setRebinding(action);

    const handler = (e: KeyboardEvent) => {
      e.preventDefault();
      if (e.code === 'Escape') {
        setRebinding(null);
        window.removeEventListener('keydown', handler, true);
        return;
      }
      const next = { ...bindings, [action]: e.code };
      setBindings(next);
      saveControlBindings(next);
      setRebinding(null);
      window.removeEventListener('keydown', handler, true);
    };

    window.addEventListener('keydown', handler, true);
  }, [bindings]);

  const handleReset = () => {
    const defaults = resetControlBindings();
    setBindings(defaults);
  };

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 120,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      background: 'rgba(0,0,0,0.85)',
    }}>
      <div style={{
        background: '#0a0a0f',
        border: '1px solid rgba(0,240,255,0.25)',
        padding: '32px 40px',
        minWidth: 380,
        maxHeight: '80vh',
        overflowY: 'auto',
      }}>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: 4, color: '#00f0ff', marginBottom: 24 }}>
          CONTROLS
        </div>

        {(Object.keys(CONTROL_LABELS) as (keyof ControlBindings)[]).map((action) => {
          const isRebinding = rebinding === action;
          const keyDisplay = isRebinding ? '[ PRESS KEY ]' : formatKeyCode(bindings[action]);

          return (
            <div key={action} style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              marginBottom: 12,
            }}>
              <span style={{ fontSize: 10, fontWeight: 700, letterSpacing: 2, color: 'rgba(255,255,255,0.6)' }}>
                {CONTROL_LABELS[action]}
              </span>
              <button
                onClick={() => startRebind(action)}
                style={{
                  minWidth: 110,
                  padding: '5px 12px',
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: 2,
                  color: isRebinding ? '#000' : '#fff',
                  background: isRebinding ? '#00f0ff' : 'rgba(255,255,255,0.08)',
                  border: `1px solid ${isRebinding ? '#00f0ff' : 'rgba(255,255,255,0.2)'}`,
                  cursor: 'pointer',
                  textTransform: 'uppercase',
                  fontFamily: 'monospace',
                  transition: 'background 0.15s',
                }}
              >
                {keyDisplay}
              </button>
            </div>
          );
        })}

        <div style={{ display: 'flex', gap: 10, marginTop: 20 }}>
          <button
            onClick={handleReset}
            style={{
              flex: 1, padding: '9px', fontSize: 10, fontWeight: 800, letterSpacing: 3,
              color: '#fff', background: 'rgba(255,255,255,0.08)',
              border: '1px solid rgba(255,255,255,0.2)', cursor: 'pointer', textTransform: 'uppercase',
            }}
          >
            RESET
          </button>
          <button
            onClick={onClose}
            style={{
              flex: 2, padding: '9px', fontSize: 11, fontWeight: 800, letterSpacing: 3,
              color: '#000', background: '#00f0ff', border: 'none', cursor: 'pointer',
              textTransform: 'uppercase',
            }}
          >
            DONE
          </button>
        </div>
      </div>
    </div>
  );
}
