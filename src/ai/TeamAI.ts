import {
  GOAL_BOTTOM,
  GOAL_TOP,
  PENALTY_BOX_WIDTH,
  PITCH_CENTER_X,
  PITCH_CENTER_Y,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
  PITCH_BOTTOM,
} from '../core/PitchConstants';
import { FORMATIONS, slotToWorld } from '../data/formations';
import { clamp } from '../engine/Physics';
import {
  BallState,
  Club,
  Difficulty,
  FormationId,
  PlayerState,
  TeamSide,
} from '../types/game';

export interface AIControlOutput {
  moveX: number;
  moveY: number;
  sprint: boolean;
  action:
    | { type: 'none' }
    | { type: 'pass'; dirX: number; dirY: number; power: number }
    | { type: 'through'; dirX: number; dirY: number; power: number }
    | { type: 'loft'; dirX: number; dirY: number; power: number }
    | { type: 'shoot'; dirX: number; dirY: number; power: number; sweetSpot: boolean }
    | { type: 'tackle' }
    | { type: 'gk_dive'; dirX: number; dirY: number };
}

interface DifficultyProfile {
  decisionInterval: number;
  passErrorRad: number;
  shotErrorRad: number;
  reactionDelayMult: number;
  pressAggression: number;
  gkDiveSpeedMult: number;
}

const DIFFICULTY_PROFILES: Record<Difficulty, DifficultyProfile> = {
  easy: {
    decisionInterval: 0.34,
    passErrorRad: 0.14,
    shotErrorRad: 0.19,
    reactionDelayMult: 1.35,
    pressAggression: 0.65,
    gkDiveSpeedMult: 0.78,
  },
  normal: {
    decisionInterval: 0.18,
    passErrorRad: 0.06,
    shotErrorRad: 0.09,
    reactionDelayMult: 1.0,
    pressAggression: 0.9,
    gkDiveSpeedMult: 0.96,
  },
  hard: {
    decisionInterval: 0.09,
    passErrorRad: 0.025,
    shotErrorRad: 0.04,
    reactionDelayMult: 0.75,
    pressAggression: 1.08,
    gkDiveSpeedMult: 1.12,
  },
};

/**
 * Evaluates tactical assignments for an entire 7-player team (1 presser, 1 cover,
 * zone defenders, attacking runners, and GK) and computes movement/actions for AI players.
 */
export function computeTeamAI(
  teamPlayers: PlayerState[],
  allPlayers: PlayerState[],
  ball: BallState,
  club: Club,
  formationId: FormationId,
  attackDir: 1 | -1,
  difficulty: Difficulty,
  humanControlledId: string | null,
  dt: number,
): Map<string, AIControlOutput> {
  const outputs = new Map<string, AIControlOutput>();
  const prof = DIFFICULTY_PROFILES[difficulty];
  const formation = FORMATIONS[formationId];

  const teamSide: TeamSide = teamPlayers[0]?.side ?? 'away';
  const opponents = allPlayers.filter((p) => p.side !== teamSide);
  const ballOwner = ball.ownerId ? allPlayers.find((p) => p.id === ball.ownerId) ?? null : null;
  const teamHasBall = ballOwner?.side === teamSide || (ballOwner === null && ball.lastTouchSide === teamSide);

  // Pick ONE designated presser and ONE cover defender among outfielders
  const outfielders = teamPlayers.filter((p) => p.profile.role !== 'GOL');
  let presserId: string | null = null;
  let coverId: string | null = null;

  if (!teamHasBall || !ballOwner) {
    let bestPressDist = Infinity;
    for (const p of outfielders) {
      if (p.id === humanControlledId) continue;
      // Favor players between ball and own goal slightly
      const dist = Math.hypot(p.x - ball.x, p.y - ball.y);
      const goalSideBonus = (p.x - ball.x) * attackDir < 0 ? -35 : 0;
      const score = dist + goalSideBonus;
      if (score < bestPressDist) {
        bestPressDist = score;
        presserId = p.id;
      }
    }
    let bestCoverDist = Infinity;
    for (const p of outfielders) {
      if (p.id === presserId || p.id === humanControlledId) continue;
      const ownGoalX = attackDir === 1 ? PITCH_LEFT : PITCH_RIGHT;
      const coverSpotX = ball.x + (ownGoalX - ball.x) * 0.25;
      const coverSpotY = ball.y + (PITCH_CENTER_Y - ball.y) * 0.25;
      const d = Math.hypot(p.x - coverSpotX, p.y - coverSpotY);
      if (d < bestCoverDist) {
        bestCoverDist = d;
        coverId = p.id;
      }
    }
  }

  for (let i = 0; i < teamPlayers.length; i++) {
    const player = teamPlayers[i];
    const slot = formation.slots[i] ?? formation.slots[formation.slots.length - 1];

    // Update anchor
    const anchor = slotToWorld(slot, attackDir, ball.x, ball.y, teamHasBall);
    player.homeAnchorX = anchor.x;
    player.homeAnchorY = anchor.y;

    // Human controlled player is handled by InputManager
    if (player.id === humanControlledId) {
      continue;
    }

    // Goalkeeper AI
    if (player.profile.role === 'GOL') {
      outputs.set(
        player.id,
        computeGoalkeeperAI(player, opponents, ball, attackDir, prof, dt),
      );
      continue;
    }

    // Outfield AI
    outputs.set(
      player.id,
      computeOutfieldAI(
        player,
        teamPlayers,
        opponents,
        ball,
        ballOwner,
        club,
        attackDir,
        presserId,
        coverId,
        prof,
        dt,
      ),
    );
  }

  return outputs;
}

function computeGoalkeeperAI(
  gk: PlayerState,
  opponents: PlayerState[],
  ball: BallState,
  attackDir: 1 | -1,
  prof: DifficultyProfile,
  dt: number,
): AIControlOutput {
  const out: AIControlOutput = { moveX: 0, moveY: 0, sprint: false, action: { type: 'none' } };
  const ownGoalX = attackDir === 1 ? PITCH_LEFT : PITCH_RIGHT;
  const boxEdgeX = attackDir === 1 ? PITCH_LEFT + PENALTY_BOX_WIDTH : PITCH_RIGHT - PENALTY_BOX_WIDTH;

  // If GK has the ball -> distribute safely to an open teammate!
  if (gk.hasBall) {
    gk.aiState = 'goalkeeper_distribute';
    gk.aiDecisionTimer -= dt;
    if (gk.aiDecisionTimer <= 0) {
      gk.aiDecisionTimer = 0.35;
      // Find forward direction away from nearest opponent
      let bestAngle = attackDir === 1 ? 0 : Math.PI;
      let bestScore = -Infinity;
      for (const angDeg of [-40, -20, 0, 20, 40]) {
        const ang = (attackDir === 1 ? 0 : Math.PI) + (angDeg * Math.PI) / 180;
        const tx = gk.x + Math.cos(ang) * 280;
        const ty = gk.y + Math.sin(ang) * 280;
        if (ty < PITCH_TOP + 80 || ty > PITCH_BOTTOM - 80) continue;
        let minOpp = Infinity;
        for (const opp of opponents) {
          minOpp = Math.min(minOpp, Math.hypot(opp.x - tx, opp.y - ty));
        }
        if (minOpp > bestScore) {
          bestScore = minOpp;
          bestAngle = ang;
        }
      }
      out.action = {
        type: 'loft',
        dirX: Math.cos(bestAngle),
        dirY: Math.sin(bestAngle),
        power: 0.65,
      };
    }
    return out;
  }

  // Check if a fast shot is incoming toward own goal -> dive!
  const ballSpeed = Math.hypot(ball.vx, ball.vy);
  const movingTowardGoal = (ball.vx * -attackDir) > 190 && ball.ownerId === null;
  if (movingTowardGoal && Math.abs(ball.x - ownGoalX) < 320 && gk.diveTimer <= 0 && gk.tackleCooldown <= 0) {
    const timeToLine = Math.abs((ownGoalX + attackDir * 24 - ball.x) / (ball.vx || 1));
    if (timeToLine > 0.04 && timeToLine < 0.55) {
      const predictedY = clamp(ball.y + ball.vy * timeToLine, GOAL_TOP + 12, GOAL_BOTTOM - 12);
      const dy = predictedY - gk.y;
      if (Math.abs(dy) > 22 && Math.abs(dy) < 135) {
        const reflexFactor = (gk.profile.attributes.reflexes / 100) * prof.gkDiveSpeedMult;
        gk.aiState = 'goalkeeper_dive';
        const diveSpeed = (290 + reflexFactor * 95);
        out.action = {
          type: 'gk_dive',
          dirX: 0,
          dirY: Math.sign(dy) * diveSpeed,
        };
        return out;
      }
    }
  }

  // Track angle bisector between ball and goal center
  gk.aiState = 'goalkeeper_track';
  const distToOwnGoal = Math.abs(ball.x - ownGoalX);
  const posAttr = gk.profile.attributes.positioning / 100;

  // Should GK sweep out for a loose ball inside box?
  const looseInsideBox =
    ball.ownerId === null &&
    ((attackDir === 1 && ball.x < boxEdgeX - 25) || (attackDir === -1 && ball.x > boxEdgeX + 25)) &&
    ball.y > GOAL_TOP - 80 &&
    ball.y < GOAL_BOTTOM + 80 &&
    ballSpeed < 220;

  if (looseInsideBox) {
    const dx = ball.x - gk.x;
    const dy = ball.y - gk.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      out.moveX = dx / d;
      out.moveY = dy / d;
      out.sprint = true;
    }
    return out;
  }

  const targetX = ownGoalX + attackDir * clamp(32 + (1 - clamp(distToOwnGoal / 700, 0, 1)) * 42 * posAttr, 26, 78);
  const goalSpanRatio = clamp((ball.y - PITCH_CENTER_Y) / 360, -1, 1);
  const targetY = PITCH_CENTER_Y + goalSpanRatio * 74;

  const dx = targetX - gk.x;
  const dy = targetY - gk.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 6) {
    out.moveX = dx / dist;
    out.moveY = dy / dist;
    out.sprint = dist > 48;
  }
  return out;
}

function computeOutfieldAI(
  player: PlayerState,
  teammates: PlayerState[],
  opponents: PlayerState[],
  ball: BallState,
  ballOwner: PlayerState | null,
  club: Club,
  attackDir: 1 | -1,
  presserId: string | null,
  coverId: string | null,
  prof: DifficultyProfile,
  dt: number,
): AIControlOutput {
  const out: AIControlOutput = { moveX: 0, moveY: 0, sprint: false, action: { type: 'none' } };
  const oppGoalX = attackDir === 1 ? PITCH_RIGHT : PITCH_LEFT;
  const ownGoalX = attackDir === 1 ? PITCH_LEFT : PITCH_RIGHT;

  player.aiDecisionTimer -= dt;

  // ---------------- 1. WITH BALL (ATTACKING DECISION) ----------------
  if (player.hasBall) {
    player.aiState = 'dribble_attack';
    const distToGoal = Math.hypot(oppGoalX - player.x, PITCH_CENTER_Y - player.y);
    const forwardProgress = (player.x - ownGoalX) * attackDir; // 0..1600

    // Evaluate decision on cadence so movement isn't jittery
    if (player.aiDecisionTimer <= 0) {
      player.aiDecisionTimer = prof.decisionInterval;

      // Nearest opponent pressure
      let nearestOppDist = Infinity;
      let nearestOpp: PlayerState | null = null;
      for (const opp of opponents) {
        const d = Math.hypot(opp.x - player.x, opp.y - player.y);
        if (d < nearestOppDist) {
          nearestOppDist = d;
          nearestOpp = opp;
        }
      }

      // A) Shoot if in range and angle is viable!
      const shootRange = club.style === 'long_shots' ? 470 : 390;
      const angleToGoalCenter = Math.atan2(PITCH_CENTER_Y - player.y, oppGoalX - player.x);
      if (distToGoal < shootRange && Math.abs(player.y - PITCH_CENTER_Y) < 280) {
        const shotChance =
          distToGoal < 230
            ? 0.85
            : distToGoal < 320
              ? 0.55
              : club.style === 'long_shots'
                ? 0.42
                : 0.22;

        if (Math.random() < shotChance) {
          // Aim slightly toward top or bottom corner away from GK
          const oppGk = opponents.find((o) => o.profile.role === 'GOL');
          const aimCornerY = oppGk && oppGk.y > PITCH_CENTER_Y ? GOAL_TOP + 28 : GOAL_BOTTOM - 28;
          const aimY = aimCornerY + (Math.random() - 0.5) * 34;
          const baseAng = Math.atan2(aimY - player.y, oppGoalX - player.x);
          const err = (Math.random() - 0.5) * prof.shotErrorRad;
          const finalAng = baseAng + err;
          player.aiState = 'shoot';
          out.action = {
            type: 'shoot',
            dirX: Math.cos(finalAng),
            dirY: Math.sin(finalAng),
            power: clamp(0.62 + (distToGoal / 520) * 0.34, 0.58, 0.94),
            sweetSpot: prof.decisionInterval < 0.12 && Math.random() < 0.45,
          };
          return out;
        }
      }

      // B) Evaluate best teammate pass option
      const bestPass = findBestPassTarget(player, teammates, opponents, attackDir, club);
      const underPressure = nearestOppDist < 95 && nearestOpp && ((nearestOpp.x - player.x) * attackDir > -20);
      const passUrgency = underPressure ? 0.82 : club.style === 'possession' ? 0.56 : 0.36;

      if (bestPass && (Math.random() < passUrgency || (player.profile.role === 'ZAG' && forwardProgress < 650))) {
        const leadDist = bestPass.isThrough ? 72 : 24;
        const aimX = bestPass.target.x + attackDir * leadDist * 0.65 + bestPass.target.vx * 0.2;
        const aimY = bestPass.target.y + bestPass.target.vy * 0.2;
        const ang = Math.atan2(aimY - player.y, aimX - player.x) + (Math.random() - 0.5) * prof.passErrorRad;
        const dist = Math.hypot(aimX - player.x, aimY - player.y);

        if (bestPass.isLoft) {
          out.action = {
            type: 'loft',
            dirX: Math.cos(ang),
            dirY: Math.sin(ang),
            power: clamp(dist / 580, 0.42, 0.88),
          };
        } else if (bestPass.isThrough) {
          out.action = {
            type: 'through',
            dirX: Math.cos(ang),
            dirY: Math.sin(ang),
            power: clamp(dist / 480, 0.42, 0.85),
          };
        } else {
          out.action = {
            type: 'pass',
            dirX: Math.cos(ang),
            dirY: Math.sin(ang),
            power: clamp(dist / 420, 0.36, 0.82),
          };
        }
        return out;
      }

      // C) Dribble toward goal / open lane
      let targetX = player.x + attackDir * 160;
      let targetY = player.y;
      if (club.style === 'wing_play' && forwardProgress < 1150) {
        // Drift wide before cutting inside
        const wingY = player.y < PITCH_CENTER_Y ? PITCH_TOP + 150 : PITCH_BOTTOM - 150;
        targetY = player.y + (wingY - player.y) * 0.35;
      } else {
        targetY = player.y + (PITCH_CENTER_Y - player.y) * 0.38;
      }
      // Evade nearest defender slightly
      if (nearestOpp && nearestOppDist < 120) {
        targetY += Math.sign(player.y - nearestOpp.y || 1) * 75;
      }
      player.targetX = clamp(targetX, PITCH_LEFT + 80, PITCH_RIGHT - 80);
      player.targetY = clamp(targetY, PITCH_TOP + 70, PITCH_BOTTOM - 70);
    }

    const dx = player.targetX - player.x;
    const dy = player.targetY - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 8) {
      out.moveX = dx / d;
      out.moveY = dy / d;
      out.sprint = distToGoal > 300 && player.stamina > 35;
    }
    return out;
  }

  // ---------------- 2. TEAM IN POSSESSION (SUPPORT & RUNS) ----------------
  if (ballOwner && ballOwner.side === player.side) {
    if (player.aiDecisionTimer <= 0) {
      player.aiDecisionTimer = prof.decisionInterval * 1.1;

      if (player.profile.role === 'ATA' || (player.profile.role === 'MEI' && club.style !== 'possession')) {
        // Make an attacking run into open space ahead of the ball
        player.aiState = 'run_into_space';
        const runX = clamp(Math.max(player.homeAnchorX, ball.x + attackDir * 210), PITCH_LEFT + 120, PITCH_RIGHT - 130);
        const sideOffset = (player.homeAnchorY - PITCH_CENTER_Y) * 0.9;
        player.targetX = runX;
        player.targetY = clamp(PITCH_CENTER_Y + sideOffset, PITCH_TOP + 90, PITCH_BOTTOM - 90);
      } else {
        // Support passing lane
        player.aiState = 'support';
        player.targetX = player.homeAnchorX;
        player.targetY = player.homeAnchorY;
      }
    }

    const dx = player.targetX - player.x;
    const dy = player.targetY - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 14) {
      out.moveX = dx / d;
      out.moveY = dy / d;
      out.sprint = player.aiState === 'run_into_space' && d > 85 && player.stamina > 42;
    }
    return out;
  }

  // ---------------- 3. DEFENDING / LOOSE BALL ----------------
  if (player.id === presserId) {
    player.aiState = ballOwner ? 'press' : 'intercept';
    // Intercept loose ball or press ball carrier slightly goalside
    const leadX = ballOwner ? ballOwner.x - attackDir * 14 : ball.x + ball.vx * 0.16;
    const leadY = ballOwner ? ballOwner.y : ball.y + ball.vy * 0.16;
    const dx = leadX - player.x;
    const dy = leadY - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 4) {
      out.moveX = dx / d;
      out.moveY = dy / d;
      out.sprint = d > 45 && player.stamina > 24 * (1 / prof.pressAggression);
    }

    // Attempt tackle when in range of opponent ball carrier
    if (
      ballOwner &&
      ballOwner.side !== player.side &&
      d < 34 &&
      player.tackleCooldown <= 0 &&
      Math.random() < 0.35 * prof.pressAggression
    ) {
      out.action = { type: 'tackle' };
    }
    return out;
  }

  if (player.id === coverId) {
    player.aiState = 'cover';
    // Cover behind presser toward own goal / cut passing lane
    const coverX = ball.x + (ownGoalX - ball.x) * 0.28;
    const coverY = ball.y + (PITCH_CENTER_Y - ball.y) * 0.32;
    const dx = coverX - player.x;
    const dy = coverY - player.y;
    const d = Math.hypot(dx, dy);
    if (d > 16) {
      out.moveX = dx / d;
      out.moveY = dy / d;
      out.sprint = d > 110 && player.stamina > 35;
    }
    return out;
  }

  // Remaining players mark zones / recover to tactical anchors
  player.aiState = 'mark';
  let markX = player.homeAnchorX;
  let markY = player.homeAnchorY;

  // Check if an opponent attacker is threatening nearby zone
  let closestThreat: PlayerState | null = null;
  let closestDist = 210;
  for (const opp of opponents) {
    if (opp.profile.role === 'GOL') continue;
    const d = Math.hypot(opp.x - player.homeAnchorX, opp.y - player.homeAnchorY);
    if (d < closestDist) {
      closestDist = d;
      closestThreat = opp;
    }
  }
  if (closestThreat) {
    // Stay goalside of threat
    markX = (closestThreat.x + ownGoalX * 0.25 + player.homeAnchorX * 0.75) * 0.5;
    markY = (closestThreat.y + player.homeAnchorY) * 0.5;
  }

  const dx = markX - player.x;
  const dy = markY - player.y;
  const d = Math.hypot(dx, dy);
  if (d > 14) {
    out.moveX = dx / d;
    out.moveY = dy / d;
    out.sprint = d > 140 && player.stamina > 45;
  }
  return out;
}

function findBestPassTarget(
  passer: PlayerState,
  teammates: PlayerState[],
  opponents: PlayerState[],
  attackDir: 1 | -1,
  club: Club,
): { target: PlayerState; score: number; isThrough: boolean; isLoft: boolean } | null {
  let best: { target: PlayerState; score: number; isThrough: boolean; isLoft: boolean } | null = null;

  for (const mate of teammates) {
    if (mate.id === passer.id || mate.profile.role === 'GOL') continue;
    const dx = mate.x - passer.x;
    const dy = mate.y - passer.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 65 || dist > 680) continue;

    // Forward gain
    const forwardGain = dx * attackDir;
    if (forwardGain < -120 && passer.profile.role !== 'ZAG') continue;

    // Check interception risk along segment passer -> mate
    let blockedRisk = 0;
    for (const opp of opponents) {
      const t = clamp(((opp.x - passer.x) * dx + (opp.y - passer.y) * dy) / (dist * dist), 0, 1);
      const projX = passer.x + dx * t;
      const projY = passer.y + dy * t;
      const perp = Math.hypot(opp.x - projX, opp.y - projY);
      if (perp < 42) blockedRisk += (42 - perp) * 3.5;
    }

    // Space around receiver
    let minOppMate = Infinity;
    for (const opp of opponents) {
      minOppMate = Math.min(minOppMate, Math.hypot(opp.x - mate.x, opp.y - mate.y));
    }

    const styleForwardWeight = club.style === 'counter' ? 0.52 : 0.34;
    const score = forwardGain * styleForwardWeight + Math.min(140, minOppMate) * 1.1 - blockedRisk - dist * 0.08;

    if (score > 10 && (!best || score > best.score)) {
      const isLoft = dist > 360 || (blockedRisk > 45 && dist > 220);
      const isThrough = !isLoft && forwardGain > 140 && minOppMate > 70;
      best = { target: mate, score, isThrough, isLoft };
    }
  }

  return best;
}
