/**
 * Remappable control bindings stored in localStorage.
 * Keys are stored as KeyboardEvent.code values (physical key identity, layout-independent).
 */

export interface ControlBindings {
  throttle:  string;
  brake:     string;
  steerLeft: string;
  steerRight: string;
  handbrake: string;
  nitro:     string;
  reset:     string;
  cameraNext: string;
}

export const DEFAULT_BINDINGS: Readonly<ControlBindings> = {
  throttle:   'ArrowUp',
  brake:      'ArrowDown',
  steerLeft:  'ArrowLeft',
  steerRight: 'ArrowRight',
  handbrake:  'Space',
  nitro:      'KeyN',
  reset:      'KeyR',
  cameraNext: 'KeyC',
};

const STORAGE_KEY = 'multi-car:controls-v1';

export function loadControlBindings(): ControlBindings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BINDINGS };
    const parsed = JSON.parse(raw) as Partial<ControlBindings>;
    return { ...DEFAULT_BINDINGS, ...parsed };
  } catch {
    return { ...DEFAULT_BINDINGS };
  }
}

export function saveControlBindings(bindings: ControlBindings): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(bindings));
  } catch { /* storage unavailable — ignore */ }
}

export function resetControlBindings(): ControlBindings {
  const defaults = { ...DEFAULT_BINDINGS };
  saveControlBindings(defaults);
  return defaults;
}

export const CONTROL_LABELS: Record<keyof ControlBindings, string> = {
  throttle:   'Throttle',
  brake:      'Brake',
  steerLeft:  'Steer Left',
  steerRight: 'Steer Right',
  handbrake:  'Handbrake',
  nitro:      'Nitro',
  reset:      'Reset',
  cameraNext: 'Next Camera',
};

/** Human-readable label for a KeyboardEvent.code value. */
export function formatKeyCode(code: string): string {
  const MAP: Record<string, string> = {
    ArrowUp:    '↑',
    ArrowDown:  '↓',
    ArrowLeft:  '←',
    ArrowRight: '→',
    Space:      'SPACE',
    ShiftLeft:  'L-SHIFT',
    ShiftRight: 'R-SHIFT',
    ControlLeft: 'L-CTRL',
  };
  if (MAP[code]) return MAP[code]!;
  const m = code.match(/^(Key|Digit|Numpad|F)(.+)$/);
  if (m) return m[2]!;
  return code;
}
