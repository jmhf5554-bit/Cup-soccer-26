import {
  BALL_RADIUS,
  DRIBBLE_OFFSET,
  GOAL_BOTTOM,
  GOAL_CROSSBAR_HEIGHT,
  GOAL_DEPTH,
  GOAL_POST_RADIUS,
  GOAL_TOP,
  PITCH_BOTTOM,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
  PLAYER_RADIUS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../core/PitchConstants';
import { BallState, PlayerState, TeamSide } from '../types/game';

export interface BallStepResult {
  hitPost: boolean;
  hitPostX: number;
  hitPostY: number;
  goalScoredSide: TeamSide | null; // which team's goal was entered ('home' = left goal if home defends left, etc.)
  outSide: 'left' | 'right' | 'top' | 'bottom' | null;
}

export const GOAL_POSTS = [
  { x: PITCH_LEFT, y: GOAL_TOP },
  { x: PITCH_LEFT, y: GOAL_BOTTOM },
  { x: PITCH_RIGHT, y: GOAL_TOP },
  { x: PITCH_RIGHT, y: GOAL_BOTTOM },
];

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function normalizeAngle(a: number): number {
  let ang = a;
  while (ang > Math.PI) ang -= Math.PI * 2;
  while (ang < -Math.PI) ang += Math.PI * 2;
  return ang;
}

export function lerpAngle(current: number, target: number, t: number): number {
  const diff = normalizeAngle(target - current);
  return normalizeAngle(current + diff * clamp(t, 0, 1));
}

/**
 * Updates a single player's locomotion, stamina, slide tackle, and cooldowns.
 */
export function stepPlayerPhysics(player: PlayerState, moveX: number, moveY: number, wantSprint: boolean, dt: number): void {
  if (player.tackleCooldown > 0) player.tackleCooldown = Math.max(0, player.tackleCooldown - dt);
  if (player.actionLockTimer > 0) player.actionLockTimer = Math.max(0, player.actionLockTimer - dt);
  if (player.stunTimer > 0) player.stunTimer = Math.max(0, player.stunTimer - dt);
  player.animTimer += dt;

  // Goalkeeper dive locomotion
  if (player.diveTimer > 0) {
    player.diveTimer = Math.max(0, player.diveTimer - dt);
    const diveDecay = 0.92;
    player.x += player.diveDirX * dt;
    player.y += player.diveDirY * dt;
    player.diveDirX *= diveDecay;
    player.diveDirY *= diveDecay;
    player.animState = 'gk_dive';
    clampPlayerToWorld(player);
    return;
  }

  // Slide tackle locomotion
  if (player.slideTimer > 0) {
    player.slideTimer = Math.max(0, player.slideTimer - dt);
    player.x += player.slideDirX * dt;
    player.y += player.slideDirY * dt;
    player.slideDirX *= 0.94;
    player.slideDirY *= 0.94;
    player.animState = 'slide';
    clampPlayerToWorld(player);
    return;
  }

  if (player.stunTimer > 0) {
    player.vx *= 0.85;
    player.vy *= 0.85;
    player.x += player.vx * dt;
    player.y += player.vy * dt;
    player.animState = 'idle';
    clampPlayerToWorld(player);
    return;
  }

  const inputLen = Math.hypot(moveX, moveY);
  const dirX = inputLen > 0.01 ? moveX / inputLen : 0;
  const dirY = inputLen > 0.01 ? moveY / inputLen : 0;

  // Stamina handling
  const canSprint = wantSprint && inputLen > 0.1 && player.stamina > 6;
  player.isSprinting = canSprint;

  if (canSprint) {
    const drainRate = 25 - (player.profile.attributes.stamina - 65) * 0.18;
    player.stamina = Math.max(0, player.stamina - Math.max(12, drainRate) * dt);
  } else {
    const regenRate = inputLen < 0.1 ? 19 : 9.5;
    player.stamina = Math.min(100, player.stamina + regenRate * dt);
  }

  // Speed derived from player attributes (balanced 7v7 arcade scale)
  const attrSpeed = player.profile.attributes.speed;
  const attrAccel = player.profile.attributes.acceleration;
  const baseRunSpeed = 165 + (attrSpeed - 50) * 1.45; // ~165..238 px/s
  const fatigueMult = player.stamina < 18 ? 0.86 : 1.0;
  const dribbleMult = player.hasBall ? (canSprint ? 0.91 : 0.94) : 1.0;
  const sprintMult = canSprint ? 1.32 : 1.0;
  const targetSpeed = baseRunSpeed * sprintMult * fatigueMult * dribbleMult * Math.min(1, inputLen);

  const accelRate = 11.5 + (attrAccel - 60) * 0.12;
  const targetVx = dirX * targetSpeed;
  const targetVy = dirY * targetSpeed;

  const blend = 1 - Math.exp(-accelRate * dt);
  player.vx += (targetVx - player.vx) * blend;
  player.vy += (targetVy - player.vy) * blend;

  player.x += player.vx * dt;
  player.y += player.vy * dt;

  const speed = Math.hypot(player.vx, player.vy);
  if (inputLen > 0.12) {
    const targetFacing = Math.atan2(dirY, dirX);
    player.facing = lerpAngle(player.facing, targetFacing, 16 * dt);
  } else if (speed > 20) {
    player.facing = lerpAngle(player.facing, Math.atan2(player.vy, player.vx), 12 * dt);
  }

  // Determine animation state if not locked by kick/pass/tackle animation
  if (player.actionLockTimer <= 0) {
    if (player.profile.role === 'GOL' && speed < 35) {
      player.animState = 'gk_ready';
    } else if (speed < 18) {
      player.animState = 'idle';
    } else if (player.hasBall) {
      player.animState = canSprint ? 'sprint' : 'dribble';
    } else {
      player.animState = canSprint ? 'sprint' : 'run';
    }
  }

  clampPlayerToWorld(player);
}

/**
 * Keeps players inside stadium apron and prevents walking through goalposts/net exteriors.
 */
export function clampPlayerToWorld(player: PlayerState): void {
  const margin = 48;
  player.x = clamp(player.x, margin, WORLD_WIDTH - margin);
  player.y = clamp(player.y, margin - 12, WORLD_HEIGHT - margin + 12);

  // Goalpost collision for players
  for (const post of GOAL_POSTS) {
    const dx = player.x - post.x;
    const dy = player.y - post.y;
    const dist = Math.hypot(dx, dy);
    const minDist = PLAYER_RADIUS + GOAL_POST_RADIUS;
    if (dist < minDist && dist > 0.001) {
      const push = (minDist - dist) / dist;
      player.x += dx * push;
      player.y += dy * push;
    }
  }

  // Prevent players from walking through side/back nets from outside the pitch
  if (player.x < PITCH_LEFT && player.y > GOAL_TOP - PLAYER_RADIUS && player.y < GOAL_BOTTOM + PLAYER_RADIUS) {
    // Inside or right behind left goal net
    if (player.x > PITCH_LEFT - GOAL_DEPTH && (player.y < GOAL_TOP + 8 || player.y > GOAL_BOTTOM - 8)) {
      // Keep inside/outside cleanly
      if (player.y < GOAL_TOP + 4) player.y = GOAL_TOP - PLAYER_RADIUS;
      else if (player.y > GOAL_BOTTOM - 4) player.y = GOAL_BOTTOM + PLAYER_RADIUS;
    }
    if (player.x < PITCH_LEFT - GOAL_DEPTH + PLAYER_RADIUS) {
      player.x = PITCH_LEFT - GOAL_DEPTH + PLAYER_RADIUS;
    }
  }
  if (player.x > PITCH_RIGHT && player.y > GOAL_TOP - PLAYER_RADIUS && player.y < GOAL_BOTTOM + PLAYER_RADIUS) {
    if (player.x < PITCH_RIGHT + GOAL_DEPTH && (player.y < GOAL_TOP + 8 || player.y > GOAL_BOTTOM - 8)) {
      if (player.y < GOAL_TOP + 4) player.y = GOAL_TOP - PLAYER_RADIUS;
      else if (player.y > GOAL_BOTTOM - 4) player.y = GOAL_BOTTOM + PLAYER_RADIUS;
    }
    if (player.x > PITCH_RIGHT + GOAL_DEPTH - PLAYER_RADIUS) {
      player.x = PITCH_RIGHT + GOAL_DEPTH - PLAYER_RADIUS;
    }
  }
}

/**
 * Resolves soft separation and physical body-to-body contact between players.
 */
export function resolvePlayerCollisions(players: PlayerState[]): void {
  const minDist = PLAYER_RADIUS * 2;
  for (let i = 0; i < players.length; i++) {
    for (let j = i + 1; j < players.length; j++) {
      const a = players[i];
      const b = players[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const distSq = dx * dx + dy * dy;
      if (distSq < minDist * minDist && distSq > 0.0001) {
        const dist = Math.sqrt(distSq);
        const overlap = (minDist - dist) * 0.5;
        const nx = dx / dist;
        const ny = dy / dist;
        a.x -= nx * overlap;
        a.y -= ny * overlap;
        b.x += nx * overlap;
        b.y += ny * overlap;
      }
    }
  }
}

/**
 * Updates ball 2D position, virtual Z height, friction, gravity, bounce,
 * goalpost/crossbar collisions, and net boundaries.
 */
export function stepBallPhysics(
  ball: BallState,
  players: PlayerState[],
  dt: number,
  goalCelebrationActive: boolean,
): BallStepResult {
  const result: BallStepResult = {
    hitPost: false,
    hitPostX: 0,
    hitPostY: 0,
    goalScoredSide: null,
    outSide: null,
  };

  if (ball.pickupCooldown > 0) {
    ball.pickupCooldown = Math.max(0, ball.pickupCooldown - dt);
  }

  // If owned by a player, keep ball cleanly at player's feet (never head/center!)
  if (ball.ownerId && !goalCelebrationActive) {
    const owner = players.find((p) => p.id === ball.ownerId);
    if (owner) {
      const speed = Math.hypot(owner.vx, owner.vy);
      const dribbleBob = speed > 25 ? Math.sin(owner.animTimer * 16) * 2.5 : 0;
      const offset = DRIBBLE_OFFSET + dribbleBob;
      ball.x = owner.x + Math.cos(owner.facing) * offset;
      ball.y = owner.y + Math.sin(owner.facing) * offset;
      ball.z = 0;
      ball.vx = owner.vx;
      ball.vy = owner.vy;
      ball.vz = 0;
      ball.rotation += speed * dt * 0.08;
      ball.isShot = false;
      ball.shotPower = 0;
      return result;
    } else {
      ball.ownerId = null;
    }
  }

  // Free ball flight / rolling
  const prevX = ball.x;
  ball.x += ball.vx * dt;
  ball.y += ball.vy * dt;

  // Virtual Z height & gravity
  const GRAVITY = 880; // px/s^2
  if (ball.z > 0 || ball.vz !== 0) {
    ball.vz -= GRAVITY * dt;
    ball.z += ball.vz * dt;
    if (ball.z <= 0) {
      ball.z = 0;
      if (Math.abs(ball.vz) > 55) {
        ball.vz = -ball.vz * 0.56;
        ball.vx *= 0.90;
        ball.vy *= 0.90;
      } else {
        ball.vz = 0;
      }
    }
  }

  // Friction: air drag vs grass rolling friction
  const isAirborne = ball.z > 2;
  const dragPerSec = isAirborne ? 0.42 : 1.65;
  const damp = Math.exp(-dragPerSec * dt);
  ball.vx *= damp;
  ball.vy *= damp;

  const groundSpeed = Math.hypot(ball.vx, ball.vy);
  if (groundSpeed < 4 && ball.z <= 0.5) {
    ball.vx = 0;
    ball.vy = 0;
    ball.isShot = false;
    ball.shotPower = 0;
  }
  ball.rotation += groundSpeed * dt * 0.085;

  // Goalpost circular collisions (below crossbar height)
  if (ball.z < GOAL_CROSSBAR_HEIGHT + BALL_RADIUS) {
    for (const post of GOAL_POSTS) {
      const dx = ball.x - post.x;
      const dy = ball.y - post.y;
      const dist = Math.hypot(dx, dy);
      const minDist = BALL_RADIUS + GOAL_POST_RADIUS;
      if (dist < minDist && dist > 0.001) {
        const nx = dx / dist;
        const ny = dy / dist;
        ball.x = post.x + nx * minDist;
        ball.y = post.y + ny * minDist;
        const dot = ball.vx * nx + ball.vy * ny;
        if (dot < 0) {
          ball.vx = (ball.vx - 2 * dot * nx) * 0.78;
          ball.vy = (ball.vy - 2 * dot * ny) * 0.78;
          if (groundSpeed > 90) {
            result.hitPost = true;
            result.hitPostX = post.x;
            result.hitPostY = post.y;
          }
        }
      }
    }
  }

  // Crossbar bounce when crossing goal line near crossbar height
  const betweenPosts = ball.y > GOAL_TOP + GOAL_POST_RADIUS * 0.6 && ball.y < GOAL_BOTTOM - GOAL_POST_RADIUS * 0.6;
  if (betweenPosts && Math.abs(ball.z - GOAL_CROSSBAR_HEIGHT) < BALL_RADIUS) {
    if ((prevX >= PITCH_LEFT && ball.x < PITCH_LEFT) || (prevX <= PITCH_RIGHT && ball.x > PITCH_RIGHT)) {
      ball.vx = -ball.vx * 0.62;
      ball.vz = Math.abs(ball.vz) * 0.5 + 80;
      ball.x = prevX;
      result.hitPost = true;
      result.hitPostX = ball.x < PITCH_LEFT ? PITCH_LEFT : PITCH_RIGHT;
      result.hitPostY = ball.y;
      return result;
    }
  }

  // During goal celebration, keep ball inside goal net mesh cleanly
  if (goalCelebrationActive) {
    if (ball.x < PITCH_LEFT) {
      ball.x = clamp(ball.x, PITCH_LEFT - GOAL_DEPTH + BALL_RADIUS + 4, PITCH_LEFT - 4);
      ball.y = clamp(ball.y, GOAL_TOP + BALL_RADIUS + 4, GOAL_BOTTOM - BALL_RADIUS - 4);
      ball.vx *= 0.85;
      ball.vy *= 0.85;
    } else if (ball.x > PITCH_RIGHT) {
      ball.x = clamp(ball.x, PITCH_RIGHT + 4, PITCH_RIGHT + GOAL_DEPTH - BALL_RADIUS - 4);
      ball.y = clamp(ball.y, GOAL_TOP + BALL_RADIUS + 4, GOAL_BOTTOM - BALL_RADIUS - 4);
      ball.vx *= 0.85;
      ball.vy *= 0.85;
    }
    return result;
  }

  // Goal detection: ball must completely cross goal line strictly between posts and below crossbar
  const inGoalMouthY = ball.y > GOAL_TOP + GOAL_POST_RADIUS * 0.5 && ball.y < GOAL_BOTTOM - GOAL_POST_RADIUS * 0.5;
  const underBar = ball.z < GOAL_CROSSBAR_HEIGHT;

  if (ball.x < PITCH_LEFT - BALL_RADIUS * 0.85) {
    if (inGoalMouthY && underBar && prevX >= PITCH_LEFT - BALL_RADIUS * 0.9) {
      result.goalScoredSide = 'home'; // Left goal entered (defended by whoever is on left)
      return result;
    }
    // Otherwise it went out over left goal line (or above crossbar)
    result.outSide = 'left';
    return result;
  }

  if (ball.x > PITCH_RIGHT + BALL_RADIUS * 0.85) {
    if (inGoalMouthY && underBar && prevX <= PITCH_RIGHT + BALL_RADIUS * 0.9) {
      result.goalScoredSide = 'away'; // Right goal entered
      return result;
    }
    result.outSide = 'right';
    return result;
  }

  if (ball.y < PITCH_TOP - BALL_RADIUS * 0.85) {
    result.outSide = 'top';
    return result;
  }
  if (ball.y > PITCH_BOTTOM + BALL_RADIUS * 0.85) {
    result.outSide = 'bottom';
    return result;
  }

  return result;
}
