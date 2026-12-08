import { FormationId, PlayerRole } from '../types/game';
import {
  PITCH_CENTER_X,
  PITCH_CENTER_Y,
  PITCH_HEIGHT,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
  PITCH_WIDTH,
} from '../core/PitchConstants';

export interface FormationSlot {
  role: PlayerRole;
  // Normalized coordinates assuming team attacks RIGHT (+X):
  // xNorm: 0 = own goal line, 0.5 = halfway line, 1 = opponent goal line
  // yNorm: 0 = top touchline, 0.5 = center, 1 = bottom touchline
  xNorm: number;
  yNorm: number;
}

export const FORMATIONS: Record<FormationId, { label: string; description: string; slots: FormationSlot[] }> = {
  '2-3-1': {
    label: '2-3-1 (Ofensiva)',
    description: 'Dois zagueiros firmes, três meio-campistas criando linhas de passe e um centroavante de referência.',
    slots: [
      { role: 'GOL', xNorm: 0.045, yNorm: 0.5 },
      { role: 'ZAG', xNorm: 0.22, yNorm: 0.30 },
      { role: 'ZAG', xNorm: 0.22, yNorm: 0.70 },
      { role: 'MEI', xNorm: 0.44, yNorm: 0.18 },
      { role: 'MEI', xNorm: 0.41, yNorm: 0.50 },
      { role: 'MEI', xNorm: 0.44, yNorm: 0.82 },
      { role: 'ATA', xNorm: 0.68, yNorm: 0.50 },
    ],
  },
  '3-2-1': {
    label: '3-2-1 (Equilibrada)',
    description: 'Linha defensiva de três atletas protegendo a área, dupla de armação central e atacante móvel.',
    slots: [
      { role: 'GOL', xNorm: 0.045, yNorm: 0.5 },
      { role: 'ZAG', xNorm: 0.20, yNorm: 0.20 },
      { role: 'ZAG', xNorm: 0.18, yNorm: 0.50 },
      { role: 'ZAG', xNorm: 0.20, yNorm: 0.80 },
      { role: 'MEI', xNorm: 0.43, yNorm: 0.33 },
      { role: 'MEI', xNorm: 0.43, yNorm: 0.67 },
      { role: 'ATA', xNorm: 0.66, yNorm: 0.50 },
    ],
  },
};

/**
 * Converts normalized formation coordinates into world (x, y) for a team
 * depending on which goal it currently attacks (+1 = attacking right, -1 = attacking left).
 */
export function slotToWorld(
  slot: FormationSlot,
  attackDir: 1 | -1,
  ballX: number,
  ballY: number,
  teamHasBall: boolean,
): { x: number; y: number } {
  // Base position
  const baseXNorm = attackDir === 1 ? slot.xNorm : 1 - slot.xNorm;
  const baseYNorm = attackDir === 1 ? slot.yNorm : 1 - slot.yNorm;

  let wx = PITCH_LEFT + baseXNorm * PITCH_WIDTH;
  let wy = PITCH_TOP + baseYNorm * PITCH_HEIGHT;

  if (slot.role === 'GOL') {
    return { x: wx, y: wy };
  }

  // Dynamic tactical shift with ball position
  const ballShiftX = (ballX - PITCH_CENTER_X) * (slot.role === 'ZAG' ? 0.32 : slot.role === 'MEI' ? 0.46 : 0.42);
  const ballShiftY = (ballY - PITCH_CENTER_Y) * 0.22;

  // Push slightly higher when in possession, tuck slightly deeper when defending
  const phasePush = (teamHasBall ? 75 : -65) * attackDir;

  wx = Math.max(PITCH_LEFT + 70, Math.min(PITCH_RIGHT - 70, wx + ballShiftX + phasePush));
  wy = Math.max(PITCH_CENTER_Y - 410, Math.min(PITCH_CENTER_Y + 410, wy + ballShiftY));

  return { x: wx, y: wy };
}

/**
 * Safe kickoff positions strictly inside own half.
 */
export function getKickoffPosition(
  slot: FormationSlot,
  slotIndex: number,
  attackDir: 1 | -1,
  isKickingTeam: boolean,
): { x: number; y: number } {
  if (slot.role === 'GOL') {
    return {
      x: attackDir === 1 ? PITCH_LEFT + 56 : PITCH_RIGHT - 56,
      y: PITCH_CENTER_Y,
    };
  }

  // Striker on kicking team starts near center spot
  if (isKickingTeam && slotIndex === 6) {
    return {
      x: PITCH_CENTER_X - attackDir * 24,
      y: PITCH_CENTER_Y,
    };
  }
  if (isKickingTeam && slotIndex === 4) {
    return {
      x: PITCH_CENTER_X - attackDir * 68,
      y: PITCH_CENTER_Y + 55,
    };
  }

  const clampedXNorm = Math.min(0.45, slot.xNorm * 0.72);
  const wx = attackDir === 1
    ? PITCH_LEFT + clampedXNorm * PITCH_WIDTH
    : PITCH_RIGHT - clampedXNorm * PITCH_WIDTH;
  const yNorm = attackDir === 1 ? slot.yNorm : 1 - slot.yNorm;
  const wy = PITCH_TOP + yNorm * PITCH_HEIGHT;
  return { x: wx, y: wy };
}
