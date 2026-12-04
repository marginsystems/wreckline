import type { CarInput } from '../sim/car.ts';

const DEADZONE = 0.12;

export interface Controls {
  read(): CarInput;
  consume(code: string): boolean;
  lookPixels(): number;
}

const axis = (value: number): number => (Math.abs(value) < DEADZONE ? 0 : (value - Math.sign(value) * DEADZONE) / (1 - DEADZONE));

const PAD_KEYS: readonly (readonly [number, string])[] = [[9, 'Enter'], [0, 'Enter'], [3, 'KeyR']];

export function createControls(target: Window): Controls {
  const held = new Set<string>();
  const pressed = new Set<string>();
  const padHeld = new Set<number>();
  let mouseX = 0;
  target.addEventListener('mousemove', (event) => {
    mouseX += event.movementX;
  });
  target.addEventListener('keydown', (event) => {
    if (event.code === 'Space' || event.code === 'Enter' || event.code.startsWith('Arrow')) event.preventDefault();
    if (!event.repeat) pressed.add(event.code);
    held.add(event.code);
  });
  target.addEventListener('keyup', (event) => held.delete(event.code));
  target.addEventListener('blur', () => held.clear());
  const down = (...codes: string[]): boolean => codes.some((code) => held.has(code));

  function pad(): Gamepad | null {
    for (const candidate of navigator.getGamepads()) if (candidate && candidate.connected) return candidate;
    return null;
  }

  return {
    read() {
      const gamepad = pad();
      const button = (index: number): number => gamepad?.buttons[index]?.value ?? 0;
      if (gamepad) {
        for (const [index, code] of PAD_KEYS) {
          const isDown = button(index) > 0.5;
          if (isDown && !padHeld.has(index)) pressed.add(code);
          if (isDown) padHeld.add(index);
          else padHeld.delete(index);
        }
      }
      const keySteer = (down('KeyA', 'ArrowLeft') ? 1 : 0) - (down('KeyD', 'ArrowRight') ? 1 : 0);
      const stick = gamepad ? -axis(gamepad.axes[0] ?? 0) : 0;
      return {
        throttle: Math.max(down('KeyW', 'ArrowUp') ? 1 : 0, button(7)),
        brake: Math.max(down('KeyS', 'ArrowDown') ? 1 : 0, button(6)),
        steer: Math.max(-1, Math.min(1, keySteer + stick)),
        handbrake: down('Space') || button(2) > 0.5,
        boost: down('ShiftLeft', 'ShiftRight') || button(1) > 0.5 || button(5) > 0.5,
      };
    },
    consume(code) {
      return pressed.delete(code);
    },
    lookPixels() {
      const pixels = mouseX;
      mouseX = 0;
      return pixels;
    },
  };
}
