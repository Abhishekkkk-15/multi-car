import { useEffect } from 'react';
import { AudioManager } from './AudioManager';

/** Singleton AudioManager — lives for the app lifetime. */
const _manager = new AudioManager();

export function useAudioManager(): AudioManager {
  return _manager;
}

/** Initializes AudioContext on first user gesture (click or keydown). */
export function useAudioInit(): void {
  useEffect(() => {
    const unlock = () => { _manager.init(); };
    window.addEventListener('keydown', unlock, { once: true });
    window.addEventListener('click', unlock, { once: true });
    return () => {
      window.removeEventListener('keydown', unlock);
      window.removeEventListener('click', unlock);
    };
  }, []);
}
