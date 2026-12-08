import { InputState } from '../types/game';

/**
 * Handles keyboard (WASD + Shift + J/K/U/I/L/Q/Esc) and standard Gamepad input
 * with short action buffering and kick-charge precision sweet spot.
 */
export class InputManager {
  private keys = new Set<string>();
  private passBuffer = 0;
  private throughBuffer = 0;
  private loftBuffer = 0;
  private tackleBuffer = 0;
  private switchBuffer = 0;

  private shootHeld = false;
  private shootCharge = 0;
  private shootReleased = false;
  private onPauseCallback: (() => void) | null = null;

  private handleKeyDown = (e: KeyboardEvent) => {
    const code = e.code;
    if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) {
      e.preventDefault();
    }

    if (code === 'Escape' && !e.repeat) {
      this.onPauseCallback?.();
      return;
    }

    if (!e.repeat) {
      if (code === 'KeyJ') this.passBuffer = 0.14;
      if (code === 'KeyU') this.throughBuffer = 0.14;
      if (code === 'KeyI') this.loftBuffer = 0.14;
      if (code === 'KeyL') this.tackleBuffer = 0.14;
      if (code === 'KeyQ') this.switchBuffer = 0.14;
      if (code === 'KeyK') {
        this.shootHeld = true;
        this.shootCharge = 0.12;
      }
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    const code = e.code;
    this.keys.delete(code);
    if (code === 'KeyK' && this.shootHeld) {
      this.shootHeld = false;
      this.shootReleased = true;
    }
  };

  private handleBlur = () => {
    this.resetAll();
  };

  // Previous gamepad button states for edge triggers
  private prevGpButtons: boolean[] = [];

  public attach(onPause: () => void): void {
    this.onPauseCallback = onPause;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
  }

  public detach(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    this.onPauseCallback = null;
    this.resetAll();
  }

  public resetAll(): void {
    this.keys.clear();
    this.passBuffer = 0;
    this.throughBuffer = 0;
    this.loftBuffer = 0;
    this.tackleBuffer = 0;
    this.switchBuffer = 0;
    this.shootHeld = false;
    this.shootCharge = 0;
    this.shootReleased = false;
  }

  public step(dt: number): InputState {
    // Poll optional Gamepad (standard mapping)
    let gpMoveX = 0;
    let gpMoveY = 0;
    let gpSprint = false;
    const gamepads = navigator.getGamepads ? navigator.getGamepads() : [];
    const gp = gamepads[0];
    if (gp) {
      const ax0 = Math.abs(gp.axes[0] ?? 0) > 0.18 ? gp.axes[0] : 0;
      const ax1 = Math.abs(gp.axes[1] ?? 0) > 0.18 ? gp.axes[1] : 0;
      gpMoveX = ax0;
      gpMoveY = ax1;
      gpSprint = Boolean(gp.buttons[7]?.pressed || gp.buttons[5]?.pressed);

      const btn = (idx: number) => Boolean(gp.buttons[idx]?.pressed);
      const justPressed = (idx: number) => btn(idx) && !this.prevGpButtons[idx];
      const justReleased = (idx: number) => !btn(idx) && Boolean(this.prevGpButtons[idx]);

      if (justPressed(0)) this.passBuffer = 0.14;    // A / Cross -> Pass
      if (justPressed(3)) this.throughBuffer = 0.14; // Y / Triangle -> Through
      if (justPressed(1)) this.loftBuffer = 0.14;    // B / Circle -> Loft / Tackle
      if (justPressed(2)) {                          // X / Square -> Shoot
        this.shootHeld = true;
        this.shootCharge = 0.12;
      }
      if (justReleased(2) && this.shootHeld) {
        this.shootHeld = false;
        this.shootReleased = true;
      }
      if (justPressed(4)) this.switchBuffer = 0.14;  // LB -> Switch
      if (justPressed(6)) this.tackleBuffer = 0.14;  // LT -> Tackle
      if (justPressed(9)) this.onPauseCallback?.();  // Start -> Pause

      this.prevGpButtons = gp.buttons.map((b) => b.pressed);
    }

    let moveX = gpMoveX;
    let moveY = gpMoveY;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveY -= 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveY += 1;

    const len = Math.hypot(moveX, moveY);
    if (len > 1) {
      moveX /= len;
      moveY /= len;
    }

    if (this.shootHeld) {
      this.shootCharge = Math.min(1, this.shootCharge + dt * 1.35);
      // Auto-release after holding at max for smooth arcade feel
    }

    const sweetSpot = this.shootCharge >= 0.68 && this.shootCharge <= 0.87;

    const state: InputState = {
      moveX,
      moveY,
      sprint: gpSprint || this.keys.has('ShiftLeft') || this.keys.has('ShiftRight'),
      passPressed: this.passBuffer > 0,
      throughPressed: this.throughBuffer > 0,
      loftPressed: this.loftBuffer > 0,
      shootHeld: this.shootHeld,
      shootReleased: this.shootReleased,
      shootCharge: this.shootCharge,
      sweetSpot,
      tacklePressed: this.tackleBuffer > 0,
      switchPressed: this.switchBuffer > 0,
    };

    // Decay buffers
    this.passBuffer = Math.max(0, this.passBuffer - dt);
    this.throughBuffer = Math.max(0, this.throughBuffer - dt);
    this.loftBuffer = Math.max(0, this.loftBuffer - dt);
    this.tackleBuffer = Math.max(0, this.tackleBuffer - dt);
    this.switchBuffer = Math.max(0, this.switchBuffer - dt);
    if (this.shootReleased) {
      this.shootReleased = false;
      this.shootCharge = 0;
    }

    return state;
  }

  public consumePass(): void {
    this.passBuffer = 0;
  }
  public consumeThrough(): void {
    this.throughBuffer = 0;
  }
  public consumeLoft(): void {
    this.loftBuffer = 0;
  }
  public consumeTackle(): void {
    this.tackleBuffer = 0;
  }
  public consumeSwitch(): void {
    this.switchBuffer = 0;
  }
}
