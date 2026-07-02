import { ClientInputMessage } from '@multi-car/shared';

export class KeyboardControls {
  private keys: Record<string, boolean> = {};
  private sequence = 0;

  constructor() {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  destroy() {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys[e.key.toLowerCase()] = true;
    this.keys[e.code.toLowerCase()] = true;
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys[e.key.toLowerCase()] = false;
    this.keys[e.code.toLowerCase()] = false;
  };

  /** Returns the current inputs from keyboard or connected gamepad */
  getInput(): ClientInputMessage {
    let throttle = 0;
    let brake = 0;
    let steer = 0;
    let handbrake = false;
    let nitro = false;

    // 1. Read Keyboard Input
    if (this.keys['w'] || this.keys['arrowup']) {
      throttle = 1;
    }
    if (this.keys['s'] || this.keys['arrowdown']) {
      brake = 1;
    }
    if (this.keys['a'] || this.keys['arrowleft']) {
      steer = -1;
    }
    if (this.keys['d'] || this.keys['arrowright']) {
      steer = 1;
    }
    if (this.keys[' '] || this.keys['space']) {
      handbrake = true;
    }
    if (this.keys['shift'] || this.keys['shiftleft'] || this.keys['shiftright']) {
      nitro = true;
    }

    // 2. Read Gamepad Input (optional fallback override)
    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gamepad = gamepads.find((gp) => gp !== null);
    if (gamepad) {
      // Steering Axis (Left Stick X)
      if (Math.abs(gamepad.axes[0] ?? 0) > 0.08) {
        steer = gamepad.axes[0]!;
      }

      // Throttle (Right Trigger or Button 7)
      const triggerThrottle = gamepad.buttons[7];
      if (triggerThrottle && triggerThrottle.value > 0.05) {
        throttle = triggerThrottle.value;
      } else if (gamepad.buttons[0]?.pressed) {
        // Face button A
        throttle = 1;
      }

      // Brake (Left Trigger or Button 6)
      const triggerBrake = gamepad.buttons[6];
      if (triggerBrake && triggerBrake.value > 0.05) {
        brake = triggerBrake.value;
      } else if (gamepad.buttons[1]?.pressed) {
        // Face button B
        brake = 1;
      }

      // Handbrake (Button 2 - Face button X)
      if (gamepad.buttons[2]?.pressed) {
        handbrake = true;
      }

      // Nitro (Button 5 - Right bumper)
      if (gamepad.buttons[5]?.pressed) {
        nitro = true;
      }
    }

    this.sequence++;

    return {
      sequence: this.sequence,
      clientTimestampMs: Date.now(),
      throttle,
      brake,
      steer,
      handbrake,
      nitro,
    };
  }

  isResetRequested(): boolean {
    const requested = this.keys['r'];
    if (requested) {
      // Clear key immediately to prevent multi-reset triggers
      this.keys['r'] = false;
      return true;
    }
    return false;
  }
}
