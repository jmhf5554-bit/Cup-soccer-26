import {
  BALL_RADIUS,
  GOAL_AREA_WIDTH,
  GOAL_BOTTOM,
  GOAL_TOP,
  PENALTY_BOX_BOTTOM,
  PENALTY_BOX_TOP,
  PENALTY_BOX_WIDTH,
  PENALTY_SPOT_OFFSET,
  PITCH_BOTTOM,
  PITCH_CENTER_X,
  PITCH_CENTER_Y,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
  PLAYER_RADIUS,
} from '../core/PitchConstants';
import { AIControlOutput, computeTeamAI } from '../ai/TeamAI';
import { FORMATIONS, getKickoffPosition } from '../data/formations';
import {
  clamp,
  resolvePlayerCollisions,
  stepBallPhysics,
  stepPlayerPhysics,
} from './Physics';
import {
  BallState,
  GoalLogEntry,
  InputState,
  MatchConfig,
  MatchEvent,
  MatchEventType,
  MatchHUDState,
  MatchPhase,
  PenaltyShootoutState,
  PlayerState,
  SetPieceState,
  TeamMatchStats,
  TeamSide,
  TrainingObjective,
} from '../types/game';

function emptyStats(): TeamMatchStats {
  return {
    possessionTime: 0,
    shots: 0,
    shotsOnTarget: 0,
    goals: 0,
    fouls: 0,
    saves: 0,
    passes: 0,
    tackles: 0,
  };
}

export class MatchEngine {
  public readonly config: MatchConfig;
  public players: PlayerState[] = [];
  public ball: BallState;
  public phase: MatchPhase = 'INTRO';
  public half: 1 | 2 = 1;
  public halfElapsedSeconds = 0;
  public homeScore = 0;
  public awayScore = 0;
  public homeAttackDir: 1 | -1 = 1; // Half 1: home attacks RIGHT (+1), Half 2: LEFT (-1)

  public selectedPlayerId: string | null = null;
  public passTargetPreviewId: string | null = null;
  public setPiece: SetPieceState | null = null;
  public shootout: PenaltyShootoutState | null = null;
  public goalLog: GoalLogEntry[] = [];

  public stats: { home: TeamMatchStats; away: TeamMatchStats } = {
    home: emptyStats(),
    away: emptyStats(),
  };

  public trainingObjectives: TrainingObjective[] = [];
  private trainingSprintTicks = 0;

  private phaseTimer = 1.2;
  private bannerText: string | null = null;
  private bannerSubtext: string | null = null;
  private bannerTimer = 0;
  private eventSeq = 1;
  private pendingEvents: MatchEvent[] = [];
  private lastShootCharge = 0;
  private lastSweetSpot = false;

  constructor(config: MatchConfig) {
    this.config = config;
    this.ball = this.createInitialBall();
    this.initPlayers();
    if (config.mode === 'training') {
      this.initTrainingObjectives();
      this.phase = 'PLAYING';
      this.setupKickoff('home', true);
      this.phase = 'PLAYING';
      this.setBanner('Modo Treino', 'Pratique condução, passes (J/U/I), desarmes (L) e finalizações (K)', 4.5);
    } else {
      this.setupKickoff('home', true);
      this.phase = 'INTRO';
      this.phaseTimer = 1.1;
      this.setBanner(`${config.homeClub.shortName} × ${config.awayClub.shortName}`, '1º Tempo — Saída de Bola', 2.2);
    }
  }

  private createInitialBall(): BallState {
    return {
      x: PITCH_CENTER_X,
      y: PITCH_CENTER_Y,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      spin: 0,
      rotation: 0,
      ownerId: null,
      lastTouchSide: null,
      lastTouchPlayerId: null,
      lastTouchName: null,
      pickupCooldown: 0,
      isShot: false,
      shotPower: 0,
    };
  }

  private initPlayers(): void {
    this.players = [];
    const homeForm = FORMATIONS[this.config.homeFormation];
    const awayForm = FORMATIONS[this.config.awayFormation];

    this.config.homeClub.squad.forEach((profile, idx) => {
      const slot = homeForm.slots[idx];
      const pos = getKickoffPosition(slot, idx, 1, true);
      this.players.push({
        id: `home-${profile.id}`,
        clubId: this.config.homeClub.id,
        side: 'home',
        profile,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        facing: 0,
        stamina: 100,
        isSprinting: false,
        animState: profile.role === 'GOL' ? 'gk_ready' : 'idle',
        animTimer: idx * 0.2,
        actionLockTimer: 0,
        tackleCooldown: 0,
        slideTimer: 0,
        slideDirX: 0,
        slideDirY: 0,
        diveTimer: 0,
        diveDirX: 0,
        diveDirY: 0,
        stunTimer: 0,
        hasBall: false,
        aiState: 'idle',
        aiDecisionTimer: 0.05 * idx,
        homeAnchorX: pos.x,
        homeAnchorY: pos.y,
        targetX: pos.x,
        targetY: pos.y,
      });
    });

    // In Training mode, spawn GK + 2 defenders + 1 midfielder for relaxed drills
    const awaySquad =
      this.config.mode === 'training'
        ? this.config.awayClub.squad.slice(0, 4)
        : this.config.awayClub.squad;

    awaySquad.forEach((profile, idx) => {
      const slot = awayForm.slots[idx];
      const pos = getKickoffPosition(slot, idx, -1, false);
      this.players.push({
        id: `away-${profile.id}`,
        clubId: this.config.awayClub.id,
        side: 'away',
        profile,
        x: pos.x,
        y: pos.y,
        vx: 0,
        vy: 0,
        facing: Math.PI,
        stamina: 100,
        isSprinting: false,
        animState: profile.role === 'GOL' ? 'gk_ready' : 'idle',
        animTimer: idx * 0.25,
        actionLockTimer: 0,
        tackleCooldown: 0,
        slideTimer: 0,
        slideDirX: 0,
        slideDirY: 0,
        diveTimer: 0,
        diveDirX: 0,
        diveDirY: 0,
        stunTimer: 0,
        hasBall: false,
        aiState: 'idle',
        aiDecisionTimer: 0.05 * idx,
        homeAnchorX: pos.x,
        homeAnchorY: pos.y,
        targetX: pos.x,
        targetY: pos.y,
      });
    });

    // Select striker initially
    const homeOutfield = this.players.filter((p) => p.side === 'home' && p.profile.role !== 'GOL');
    this.selectedPlayerId = homeOutfield[homeOutfield.length - 1]?.id ?? null;
  }

  private initTrainingObjectives(): void {
    this.trainingObjectives = [
      { id: 'sprint', title: 'Arrancada com Posse', description: 'Corra segurando Shift com a bola', target: 3, progress: 0, completed: false },
      { id: 'pass', title: 'Passes Precisos', description: 'Execute 5 passes (J, U ou I)', target: 5, progress: 0, completed: false },
      { id: 'tackle', title: 'Desarmes Limpos', description: 'Recupere a bola 2 vezes com L', target: 2, progress: 0, completed: false },
      { id: 'goal', title: 'Finalização ao Gol', description: 'Marque 2 gols carregando K', target: 2, progress: 0, completed: false },
    ];
  }

  private bumpTrainingObjective(id: string, amount = 1): void {
    if (this.config.mode !== 'training') return;
    const obj = this.trainingObjectives.find((o) => o.id === id);
    if (!obj || obj.completed) return;
    obj.progress = Math.min(obj.target, obj.progress + amount);
    if (obj.progress >= obj.target) {
      obj.completed = true;
      this.setBanner('Objetivo Concluído!', obj.title, 2.2);
    }
  }

  private emit(type: MatchEventType, extra: Omit<MatchEvent, 'id' | 'type'> = {}): void {
    this.pendingEvents.push({ id: this.eventSeq++, type, ...extra });
  }

  public drainEvents(): MatchEvent[] {
    if (this.pendingEvents.length === 0) return [];
    const copy = this.pendingEvents;
    this.pendingEvents = [];
    return copy;
  }

  private setBanner(text: string, subtext: string | null, duration: number): void {
    this.bannerText = text;
    this.bannerSubtext = subtext;
    this.bannerTimer = duration;
  }

  public getAttackDir(side: TeamSide): 1 | -1 {
    return side === 'home' ? this.homeAttackDir : (this.homeAttackDir === 1 ? -1 : 1);
  }

  /**
   * Which team is currently defending the LEFT goal (x = PITCH_LEFT).
   */
  public getGoalDefendingTeam(goalSide: 'left' | 'right'): TeamSide {
    if (goalSide === 'left') {
      return this.homeAttackDir === 1 ? 'home' : 'away';
    }
    return this.homeAttackDir === 1 ? 'away' : 'home';
  }

  public setupKickoff(kickingSide: TeamSide, resetStamina = false): void {
    this.ball = this.createInitialBall();
    const homeForm = FORMATIONS[this.config.homeFormation];
    const awayForm = FORMATIONS[this.config.awayFormation];

    const homePlayers = this.players.filter((p) => p.side === 'home');
    const awayPlayers = this.players.filter((p) => p.side === 'away');

    homePlayers.forEach((p, idx) => {
      const pos = getKickoffPosition(homeForm.slots[idx], idx, this.getAttackDir('home'), kickingSide === 'home');
      this.resetPlayerToPos(p, pos.x, pos.y, this.getAttackDir('home') === 1 ? 0 : Math.PI, resetStamina);
    });

    awayPlayers.forEach((p, idx) => {
      const pos = getKickoffPosition(awayForm.slots[idx], idx, this.getAttackDir('away'), kickingSide === 'away');
      this.resetPlayerToPos(p, pos.x, pos.y, this.getAttackDir('away') === 1 ? 0 : Math.PI, resetStamina);
    });

    const kickingTeam = kickingSide === 'home' ? homePlayers : awayPlayers;
    const taker = kickingTeam[kickingTeam.length - 1] ?? kickingTeam[0];
    if (kickingSide === 'home' && taker) {
      this.selectedPlayerId = taker.id;
    }

    this.setPiece = {
      type: 'kickoff',
      side: kickingSide,
      spotX: PITCH_CENTER_X,
      spotY: PITCH_CENTER_Y,
      takerId: taker?.id ?? null,
      timer: kickingSide === 'home' ? 0.5 : 0.75,
      executed: false,
    };
    this.phase = 'KICKOFF';
  }

  private resetPlayerToPos(p: PlayerState, x: number, y: number, facing: number, resetStamina: boolean): void {
    p.x = x;
    p.y = y;
    p.vx = 0;
    p.vy = 0;
    p.facing = facing;
    p.hasBall = false;
    p.slideTimer = 0;
    p.diveTimer = 0;
    p.stunTimer = 0;
    p.actionLockTimer = 0;
    p.animState = p.profile.role === 'GOL' ? 'gk_ready' : 'idle';
    if (resetStamina) p.stamina = 100;
  }

  public startSecondHalf(): void {
    if (this.phase !== 'HALFTIME') return;
    this.half = 2;
    this.halfElapsedSeconds = 0;
    this.homeAttackDir = -1; // Swap sides!
    this.setupKickoff('away', false);
    // Recover partial stamina at halftime
    for (const p of this.players) {
      p.stamina = Math.min(100, p.stamina + 35);
    }
    this.emit('KICKOFF');
    this.setBanner('2º Tempo', 'Lados invertidos — Bola rolando!', 2.0);
  }

  /**
   * Main fixed-timestep simulation tick (dt = 1/60s).
   */
  public step(input: InputState, dt: number): void {
    if (this.bannerTimer > 0) {
      this.bannerTimer = Math.max(0, this.bannerTimer - dt);
      if (this.bannerTimer === 0) {
        this.bannerText = null;
        this.bannerSubtext = null;
      }
    }

    this.lastShootCharge = input.shootHeld ? input.shootCharge : 0;
    this.lastSweetSpot = input.shootHeld && input.sweetSpot;

    if (this.phase === 'HALFTIME' || this.phase === 'FULLTIME') {
      return;
    }

    if (this.phase === 'PENALTY_SHOOTOUT') {
      this.stepPenaltyShootout(input, dt);
      return;
    }

    if (this.phase === 'INTRO') {
      this.phaseTimer -= dt;
      if (this.phaseTimer <= 0) {
        this.emit('KICKOFF');
        this.phase = 'KICKOFF';
      }
      return;
    }

    if (this.phase === 'GOAL_CELEBRATION') {
      this.phaseTimer -= dt;
      // Animate celebrating players and ball settling into net
      for (const p of this.players) {
        p.animTimer += dt;
        if (p.side === this.ball.lastTouchSide) {
          p.animState = 'celebrate';
          p.vx *= 0.92;
          p.vy *= 0.92;
          p.x += p.vx * dt;
          p.y += p.vy * dt;
        } else {
          p.animState = 'idle';
        }
      }
      stepBallPhysics(this.ball, this.players, dt, true);
      if (this.phaseTimer <= 0) {
        const concededSide: TeamSide = this.ball.lastTouchSide === 'home' ? 'away' : 'home';
        this.setupKickoff(concededSide, false);
        if (this.config.mode === 'training') {
          this.phase = 'PLAYING';
        }
      }
      return;
    }

    if (
      this.phase === 'KICKOFF' ||
      this.phase === 'SET_PIECE_PREP' ||
      this.phase === 'FOUL_FREEKICK' ||
      this.phase === 'PENALTY_KICK'
    ) {
      this.stepSetPiecePhase(input, dt);
      return;
    }

    // ================= ACTIVE GAMEPLAY =================
    this.stepActivePlay(input, dt);
  }

  private stepSetPiecePhase(input: InputState, dt: number): void {
    const sp = this.setPiece;
    if (!sp) {
      this.phase = 'PLAYING';
      return;
    }

    const taker = this.players.find((p) => p.id === sp.takerId);
    if (taker) {
      // Position taker cleanly behind ball facing target
      const atkDir = this.getAttackDir(sp.side);
      const targetAngle =
        sp.type === 'throw_in'
          ? Math.atan2(PITCH_CENTER_Y - sp.spotY, PITCH_CENTER_X - sp.spotX)
          : atkDir === 1
            ? 0
            : Math.PI;

      if (input.moveX !== 0 || input.moveY !== 0) {
        if (sp.side === 'home') {
          taker.facing = Math.atan2(input.moveY, input.moveX);
        }
      } else {
        taker.facing = targetAngle;
      }

      taker.x = sp.spotX - Math.cos(taker.facing) * 20;
      taker.y = sp.spotY - Math.sin(taker.facing) * 20;
      taker.vx = 0;
      taker.vy = 0;
      taker.hasBall = false;
      taker.animState = 'idle';
    }

    this.ball.x = sp.spotX;
    this.ball.y = sp.spotY;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;
    this.ball.ownerId = null;

    // Gentle idle animation for others
    for (const p of this.players) {
      p.animTimer += dt;
      if (p.id !== sp.takerId) {
        p.animState = p.profile.role === 'GOL' ? 'gk_ready' : 'idle';
      }
    }

    sp.timer -= dt;
    if (sp.side === 'home' && taker) {
      this.selectedPlayerId = taker.id;
      const wantsKick =
        input.passPressed ||
        input.throughPressed ||
        input.loftPressed ||
        input.shootReleased ||
        (sp.type === 'kickoff' && sp.timer <= -1.2 && (Math.abs(input.moveX) > 0.2 || Math.abs(input.moveY) > 0.2));

      if (wantsKick) {
        this.executeSetPiece(taker, sp, input);
      }
    } else if (sp.timer <= 0 && taker) {
      this.executeSetPiece(taker, sp, null);
    }
  }

  private executeSetPiece(taker: PlayerState, sp: SetPieceState, humanInput: InputState | null): void {
    const atkDir = this.getAttackDir(sp.side);
    const teammates = this.players.filter((p) => p.side === sp.side && p.id !== taker.id);

    if (sp.type === 'penalty') {
      const oppGoalX = atkDir === 1 ? PITCH_RIGHT : PITCH_LEFT;
      let aimY = PITCH_CENTER_Y + (Math.random() > 0.5 ? -62 : 62);
      if (humanInput && (humanInput.moveY !== 0 || humanInput.moveX !== 0)) {
        aimY = PITCH_CENTER_Y + humanInput.moveY * 82;
      }
      const ang = Math.atan2(aimY - sp.spotY, oppGoalX - sp.spotX);
      const power = humanInput?.shootReleased ? clamp(humanInput.shootCharge, 0.45, 1) : 0.82;
      this.launchShot(taker, Math.cos(ang), Math.sin(ang), power, Boolean(humanInput?.sweetSpot));
    } else {
      // Find best teammate in direction or center
      let dirX = Math.cos(taker.facing);
      let dirY = Math.sin(taker.facing);
      if (humanInput && (Math.abs(humanInput.moveX) > 0.1 || Math.abs(humanInput.moveY) > 0.1)) {
        const len = Math.hypot(humanInput.moveX, humanInput.moveY);
        dirX = humanInput.moveX / len;
        dirY = humanInput.moveY / len;
      } else {
        // Aim toward open teammate
        const mate =
          teammates.find((m) => m.profile.role === 'MEI') ??
          teammates.find((m) => m.profile.role === 'ZAG') ??
          teammates[0];
        if (mate) {
          const d = Math.hypot(mate.x - taker.x, mate.y - taker.y) || 1;
          dirX = (mate.x - taker.x) / d;
          dirY = (mate.y - taker.y) / d;
        }
      }

      if (humanInput?.shootReleased) {
        this.launchShot(taker, dirX, dirY, clamp(humanInput.shootCharge, 0.35, 1), humanInput.sweetSpot);
      } else if (humanInput?.loftPressed || sp.type === 'corner' || sp.type === 'goal_kick') {
        this.launchPass(taker, dirX, dirY, sp.type === 'corner' ? 0.72 : 0.65, 'loft');
      } else if (humanInput?.throughPressed) {
        this.launchPass(taker, dirX, dirY, 0.68, 'through');
      } else {
        this.launchPass(taker, dirX, dirY, 0.56, 'ground');
      }
    }

    this.setPiece = null;
    this.phase = 'PLAYING';
  }

  private stepActivePlay(input: InputState, dt: number): void {
    // Match clock (Training doesn't expire)
    if (this.config.mode !== 'training') {
      const halfLimitSec = this.config.halfDurationMinutes * 60;
      this.halfElapsedSeconds += dt;
      if (this.halfElapsedSeconds >= halfLimitSec) {
        this.halfElapsedSeconds = halfLimitSec;
        if (this.half === 1) {
          this.phase = 'HALFTIME';
          this.emit('HALF_TIME');
          this.setBanner('Intervalo', 'Fim do 1º Tempo', 3.0);
          return;
        } else {
          // End of 2nd half
          if (!this.config.allowDraw && this.homeScore === this.awayScore) {
            this.startPenaltyShootout();
            return;
          }
          this.phase = 'FULLTIME';
          this.emit('FULL_TIME');
          this.setBanner('Fim de Jogo', `${this.config.homeClub.shortName} ${this.homeScore} × ${this.awayScore} ${this.config.awayClub.shortName}`, 4.0);
          return;
        }
      }
    }

    // Track real possession time
    if (this.ball.ownerId) {
      const owner = this.players.find((p) => p.id === this.ball.ownerId);
      if (owner) {
        this.stats[owner.side].possessionTime += dt;
      }
    } else if (this.ball.lastTouchSide) {
      this.stats[this.ball.lastTouchSide].possessionTime += dt * 0.5;
    }

    // Update human selected player logic
    const ballOwner = this.ball.ownerId ? this.players.find((p) => p.id === this.ball.ownerId) ?? null : null;
    if (ballOwner && ballOwner.side === 'home') {
      this.selectedPlayerId = ballOwner.id;
    } else if (input.switchPressed) {
      this.switchHumanPlayer();
    } else if (!this.selectedPlayerId) {
      this.switchHumanPlayer();
    }

    // Compute AI outputs
    const homePlayers = this.players.filter((p) => p.side === 'home');
    const awayPlayers = this.players.filter((p) => p.side === 'away');

    const homeAI = computeTeamAI(
      homePlayers,
      this.players,
      this.ball,
      this.config.homeClub,
      this.config.homeFormation,
      this.getAttackDir('home'),
      this.config.difficulty,
      this.selectedPlayerId,
      dt,
    );

    const awayDifficulty = this.config.mode === 'training' ? 'easy' : this.config.difficulty;
    const awayAI = computeTeamAI(
      awayPlayers,
      this.players,
      this.ball,
      this.config.awayClub,
      this.config.awayFormation,
      this.getAttackDir('away'),
      awayDifficulty,
      null,
      dt,
    );

    // Apply movement & actions for every player
    for (const player of this.players) {
      if (player.id === this.selectedPlayerId) {
        this.applyHumanControl(player, input, dt);
      } else {
        const aiOut = (player.side === 'home' ? homeAI : awayAI).get(player.id);
        if (aiOut) {
          stepPlayerPhysics(player, aiOut.moveX, aiOut.moveY, aiOut.sprint, dt);
          this.applyAIAction(player, aiOut.action);
        } else {
          stepPlayerPhysics(player, 0, 0, false, dt);
        }
      }
    }

    // Resolve soft body collisions & tackle checks
    resolvePlayerCollisions(this.players);
    this.resolveTacklesAndFouls();

    // Update pass target preview indicator for human
    this.updatePassTargetPreview(input);

    // Step ball physics
    const ballRes = stepBallPhysics(this.ball, this.players, dt, false);

    if (ballRes.hitPost) {
      this.emit('POST_HIT', { x: ballRes.hitPostX, y: ballRes.hitPostY });
      this.setBanner('Na Trave!', null, 1.4);
    }

    if (ballRes.goalScoredSide) {
      this.handleGoal(ballRes.goalScoredSide);
      return;
    }

    if (ballRes.outSide) {
      this.handleOutOfBounds(ballRes.outSide);
      return;
    }

    // Check loose ball pickup / GK save / interception
    this.resolveBallOwnership();
  }

  private applyHumanControl(player: PlayerState, input: InputState, dt: number): void {
    stepPlayerPhysics(player, input.moveX, input.moveY, input.sprint, dt);

    if (player.hasBall && player.isSprinting && this.config.mode === 'training') {
      this.trainingSprintTicks += 1;
      if (this.trainingSprintTicks >= 35) {
        this.trainingSprintTicks = 0;
        this.bumpTrainingObjective('sprint', 1);
      }
    }

    if (player.actionLockTimer > 0 || player.slideTimer > 0 || player.stunTimer > 0) return;

    const dirX =
      Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1
        ? input.moveX / Math.hypot(input.moveX, input.moveY)
        : Math.cos(player.facing);
    const dirY =
      Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1
        ? input.moveY / Math.hypot(input.moveX, input.moveY)
        : Math.sin(player.facing);

    if (player.hasBall) {
      if (input.shootReleased) {
        this.launchShot(player, dirX, dirY, clamp(input.shootCharge, 0.18, 1), input.sweetSpot);
        return;
      }
      if (input.passPressed) {
        this.launchPass(player, dirX, dirY, 0.56, 'ground');
        this.bumpTrainingObjective('pass', 1);
        return;
      }
      if (input.throughPressed) {
        this.launchPass(player, dirX, dirY, 0.72, 'through');
        this.bumpTrainingObjective('pass', 1);
        return;
      }
      if (input.loftPressed) {
        this.launchPass(player, dirX, dirY, 0.76, 'loft');
        this.bumpTrainingObjective('pass', 1);
        return;
      }
    } else {
      // Off-ball tackle
      if (input.tacklePressed && player.tackleCooldown <= 0) {
        this.triggerTackle(player, dirX, dirY);
      }
    }
  }

  private applyAIAction(player: PlayerState, action: AIControlOutput['action']): void {
    if (action.type === 'none') return;
    if (player.hasBall) {
      if (action.type === 'pass') {
        this.launchPass(player, action.dirX, action.dirY, action.power, 'ground');
      } else if (action.type === 'through') {
        this.launchPass(player, action.dirX, action.dirY, action.power, 'through');
      } else if (action.type === 'loft') {
        this.launchPass(player, action.dirX, action.dirY, action.power, 'loft');
      } else if (action.type === 'shoot') {
        this.launchShot(player, action.dirX, action.dirY, action.power, action.sweetSpot);
      }
    } else {
      if (action.type === 'tackle' && player.tackleCooldown <= 0) {
        this.triggerTackle(player, Math.cos(player.facing), Math.sin(player.facing));
      } else if (action.type === 'gk_dive' && player.diveTimer <= 0) {
        player.diveTimer = 0.42;
        player.diveDirX = action.dirX;
        player.diveDirY = action.dirY;
        player.tackleCooldown = 0.85;
        player.animState = 'gk_dive';
      }
    }
  }

  private triggerTackle(player: PlayerState, dirX: number, dirY: number): void {
    const speed = Math.hypot(player.vx, player.vy);
    const isSlide = player.isSprinting && speed > 175;
    player.facing = Math.atan2(dirY, dirX);

    if (isSlide) {
      player.slideTimer = 0.34;
      player.slideDirX = dirX * 370;
      player.slideDirY = dirY * 370;
      player.tackleCooldown = 0.78;
      player.animState = 'slide';
      this.emit('TACKLE_DUST', { x: player.x, y: player.y });
    } else {
      player.actionLockTimer = 0.18;
      player.tackleCooldown = 0.48;
      player.vx += dirX * 120;
      player.vy += dirY * 120;
      player.animState = 'tackle';
      this.emit('TACKLE_DUST', { x: player.x, y: player.y });
    }
  }

  private resolveTacklesAndFouls(): void {
    const carrier = this.ball.ownerId ? this.players.find((p) => p.id === this.ball.ownerId) ?? null : null;

    for (const tackler of this.players) {
      const isTackling = tackler.slideTimer > 0.08 || (tackler.animState === 'tackle' && tackler.actionLockTimer > 0.06);
      if (!isTackling) continue;

      // Check loose ball deflection during tackle
      if (!carrier && this.ball.z < 24) {
        const db = Math.hypot(this.ball.x - tackler.x, this.ball.y - tackler.y);
        if (db < PLAYER_RADIUS + BALL_RADIUS + 10) {
          this.ball.vx = Math.cos(tackler.facing) * 280;
          this.ball.vy = Math.sin(tackler.facing) * 280;
          this.ball.lastTouchSide = tackler.side;
          this.ball.lastTouchPlayerId = tackler.id;
          this.ball.lastTouchName = tackler.profile.name;
          this.emit('PASS', { x: this.ball.x, y: this.ball.y });
        }
        continue;
      }

      if (!carrier || carrier.side === tackler.side) continue;

      const distToBall = Math.hypot(this.ball.x - tackler.x, this.ball.y - tackler.y);
      const distToCarrier = Math.hypot(carrier.x - tackler.x, carrier.y - tackler.y);

      // Clean tackle on ball!
      const reach = tackler.slideTimer > 0 ? 34 : 28;
      if (distToBall < reach) {
        const tackleAttr = tackler.profile.attributes.tackling / 100;
        if (Math.random() < 0.78 + tackleAttr * 0.18) {
          carrier.hasBall = false;
          carrier.stunTimer = 0.28;
          this.ball.ownerId = tackler.id;
          tackler.hasBall = true;
          this.ball.lastTouchSide = tackler.side;
          this.ball.lastTouchPlayerId = tackler.id;
          this.ball.lastTouchName = tackler.profile.name;
          this.ball.pickupCooldown = 0.12;
          this.stats[tackler.side].tackles += 1;
          this.emit('PASS', { x: this.ball.x, y: this.ball.y });
          if (tackler.side === 'home') this.bumpTrainingObjective('tackle', 1);
          return;
        }
      }

      // Late / reckless slide tackle hitting carrier from behind -> FOUL!
      if (tackler.slideTimer > 0.1 && distToCarrier < PLAYER_RADIUS * 2 + 4 && distToBall > reach + 4) {
        const carrierFacingVecX = Math.cos(carrier.facing);
        const carrierFacingVecY = Math.sin(carrier.facing);
        const fromTacklerX = carrier.x - tackler.x;
        const fromTacklerY = carrier.y - tackler.y;
        const dotBehind = fromTacklerX * carrierFacingVecX + fromTacklerY * carrierFacingVecY;
        const isFromBehind = dotBehind > 0.25;

        if (isFromBehind || Math.random() < 0.45) {
          this.triggerFoul(tackler, carrier);
          return;
        }
      }
    }
  }

  private triggerFoul(offender: PlayerState, victim: PlayerState): void {
    if (this.config.mode === 'training') {
      // No disruptive whistle stops in training; just push ball loose
      victim.hasBall = false;
      this.ball.ownerId = null;
      this.ball.vx = Math.cos(offender.facing) * 160;
      this.ball.vy = Math.sin(offender.facing) * 160;
      return;
    }

    this.stats[offender.side].fouls += 1;
    victim.hasBall = false;
    this.ball.ownerId = null;
    this.ball.vx = 0;
    this.ball.vy = 0;
    offender.slideTimer = 0;
    offender.stunTimer = 0.35;

    const victimAtkDir = this.getAttackDir(victim.side);
    const inOppPenaltyBox =
      victim.y >= PENALTY_BOX_TOP &&
      victim.y <= PENALTY_BOX_BOTTOM &&
      ((victimAtkDir === 1 && victim.x >= PITCH_RIGHT - PENALTY_BOX_WIDTH) ||
        (victimAtkDir === -1 && victim.x <= PITCH_LEFT + PENALTY_BOX_WIDTH));

    if (inOppPenaltyBox) {
      const spotX = victimAtkDir === 1 ? PITCH_RIGHT - PENALTY_SPOT_OFFSET : PITCH_LEFT + PENALTY_SPOT_OFFSET;
      const spotY = PITCH_CENTER_Y;
      this.prepareSetPiece('penalty', victim.side, spotX, spotY);
      this.phase = 'PENALTY_KICK';
      this.emit('PENALTY_AWARDED', { side: victim.side, x: spotX, y: spotY });
      this.setBanner('PÊNALTI!', `Falta dentro da área para ${victim.side === 'home' ? this.config.homeClub.shortName : this.config.awayClub.shortName}`, 2.4);
    } else {
      const spotX = clamp(victim.x, PITCH_LEFT + 75, PITCH_RIGHT - 75);
      const spotY = clamp(victim.y, PITCH_TOP + 55, PITCH_BOTTOM - 55);
      this.prepareSetPiece('free_kick', victim.side, spotX, spotY);
      this.phase = 'FOUL_FREEKICK';
      this.emit('FOUL', { side: offender.side, x: spotX, y: spotY });
      this.setBanner('Falta Marcada', `Cobrança para ${victim.side === 'home' ? this.config.homeClub.shortName : this.config.awayClub.shortName}`, 1.8);
    }
  }

  private launchPass(
    player: PlayerState,
    rawDirX: number,
    rawDirY: number,
    power: number,
    kind: 'ground' | 'through' | 'loft',
  ): void {
    player.hasBall = false;
    this.ball.ownerId = null;
    this.ball.pickupCooldown = 0.16;
    this.ball.lastTouchSide = player.side;
    this.ball.lastTouchPlayerId = player.id;
    this.ball.lastTouchName = player.profile.name;
    this.ball.isShot = false;
    this.ball.shotPower = 0;

    // Gentle directional pass assistance toward best teammate inside ±36° cone
    const teammates = this.players.filter((p) => p.side === player.side && p.id !== player.id);
    const inputAngle = Math.atan2(rawDirY, rawDirX);
    let finalDirX = rawDirX;
    let finalDirY = rawDirY;
    let targetDist = 260;

    let bestScore = -Infinity;
    for (const mate of teammates) {
      const dx = mate.x - player.x;
      const dy = mate.y - player.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 40 || dist > 680) continue;
      const ang = Math.atan2(dy, dx);
      let diff = ang - inputAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const absDiff = Math.abs(diff);
      if (absDiff < 0.64) {
        const score = (1 - absDiff / 0.64) * 120 - dist * 0.08;
        if (score > bestScore) {
          bestScore = score;
          const lead = kind === 'through' ? 0.34 : 0.12;
          const tx = mate.x + mate.vx * lead + (kind === 'through' ? this.getAttackDir(player.side) * 48 : 0);
          const ty = mate.y + mate.vy * lead;
          const td = Math.hypot(tx - player.x, ty - player.y) || 1;
          finalDirX = (tx - player.x) / td;
          finalDirY = (ty - player.y) / td;
          targetDist = td;
        }
      }
    }

    const passAttr = player.profile.attributes.passing / 100;
    const speedFactor = 0.86 + passAttr * 0.24;

    if (kind === 'loft') {
      const horizSpeed = clamp(320 + targetDist * 0.42, 340, 560) * speedFactor;
      this.ball.vx = finalDirX * horizSpeed;
      this.ball.vy = finalDirY * horizSpeed;
      this.ball.vz = 265 + power * 110;
      this.ball.z = 4;
    } else if (kind === 'through') {
      const speed = clamp(420 + targetDist * 0.48, 430, 660) * speedFactor;
      this.ball.vx = finalDirX * speed;
      this.ball.vy = finalDirY * speed;
      this.ball.vz = 0;
    } else {
      const speed = clamp(360 + targetDist * 0.45, 360, 590) * speedFactor;
      this.ball.vx = finalDirX * speed;
      this.ball.vy = finalDirY * speed;
      this.ball.vz = 0;
    }

    player.facing = Math.atan2(finalDirY, finalDirX);
    player.animState = 'pass';
    player.actionLockTimer = 0.22;
    this.stats[player.side].passes += 1;
    this.emit('PASS', { x: this.ball.x, y: this.ball.y });
  }

  private launchShot(
    player: PlayerState,
    rawDirX: number,
    rawDirY: number,
    charge: number,
    sweetSpot: boolean,
  ): void {
    player.hasBall = false;
    this.ball.ownerId = null;
    this.ball.pickupCooldown = 0.2;
    this.ball.lastTouchSide = player.side;
    this.ball.lastTouchPlayerId = player.id;
    this.ball.lastTouchName = player.profile.name;
    this.ball.isShot = true;

    const atkDir = this.getAttackDir(player.side);
    const oppGoalX = atkDir === 1 ? PITCH_RIGHT : PITCH_LEFT;
    let aimAng = Math.atan2(rawDirY, rawDirX);

    // Subtle aim assist toward goal mouth if player is facing attacking half
    const toGoalAng = Math.atan2(PITCH_CENTER_Y - player.y, oppGoalX - player.x);
    let angDiff = toGoalAng - aimAng;
    while (angDiff > Math.PI) angDiff -= Math.PI * 2;
    while (angDiff < -Math.PI) angDiff += Math.PI * 2;
    if (Math.abs(angDiff) < 0.72) {
      // Gently blend toward intended corner rather than locking center
      const cornerBias = clamp(rawDirY * 85, -85, 85);
      const assistedTargetAng = Math.atan2(PITCH_CENTER_Y + cornerBias - player.y, oppGoalX - player.x);
      let d2 = assistedTargetAng - aimAng;
      while (d2 > Math.PI) d2 -= Math.PI * 2;
      while (d2 < -Math.PI) d2 += Math.PI * 2;
      aimAng += d2 * 0.42;
    }

    const shootAttr = player.profile.attributes.shooting / 100;
    const spreadBase = sweetSpot ? 0.015 : 0.065 * (1 - shootAttr * 0.45) + Math.max(0, charge - 0.88) * 0.35;
    aimAng += (Math.random() - 0.5) * spreadBase;

    const powerNorm = clamp(charge + (sweetSpot ? 0.12 : 0), 0.25, 1.08);
    const shotSpeed = (510 + powerNorm * 320) * (0.86 + shootAttr * 0.22);

    this.ball.vx = Math.cos(aimAng) * shotSpeed;
    this.ball.vy = Math.sin(aimAng) * shotSpeed;
    // Higher charge lifts shot off the turf slightly (below crossbar on good charge, rising on overcharge!)
    this.ball.vz = 55 + powerNorm * 135;
    this.ball.z = 3;
    this.ball.shotPower = clamp(powerNorm, 0.2, 1);

    player.facing = aimAng;
    player.animState = 'kick';
    player.actionLockTimer = 0.26;
    this.stats[player.side].shots += 1;

    this.emit('SHOT', { side: player.side, x: this.ball.x, y: this.ball.y, power: powerNorm });
    this.emit('KICK_FLASH', { x: this.ball.x, y: this.ball.y, power: powerNorm });
  }

  private resolveBallOwnership(): void {
    if (this.ball.ownerId || this.ball.pickupCooldown > 0) return;
    // Lofted ball above chest height cannot be trapped cleanly yet
    if (this.ball.z > 28) return;

    const ballSpeed = Math.hypot(this.ball.vx, this.ball.vy);
    let bestPlayer: PlayerState | null = null;
    let bestDist = Infinity;

    for (const p of this.players) {
      if (p.stunTimer > 0) continue;
      const isGk = p.profile.role === 'GOL';
      const pickupRadius = isGk && p.diveTimer > 0 ? 36 : isGk ? 28 : 22;
      const d = Math.hypot(this.ball.x - p.x, this.ball.y - p.y);

      if (d < pickupRadius && d < bestDist) {
        bestDist = d;
        bestPlayer = p;
      }
    }

    if (!bestPlayer) return;

    // Goalkeeper save check if stopping an opponent shot!
    if (
      bestPlayer.profile.role === 'GOL' &&
      this.ball.isShot &&
      this.ball.lastTouchSide !== bestPlayer.side
    ) {
      this.stats[bestPlayer.side].saves += 1;
      if (this.ball.lastTouchSide) {
        this.stats[this.ball.lastTouchSide].shotsOnTarget += 1;
      }
      this.emit('SAVE', { side: bestPlayer.side, x: bestPlayer.x, y: bestPlayer.y });

      const shotPower = this.ball.shotPower;
      const reflexes = bestPlayer.profile.attributes.reflexes / 100;

      // Very hard shots may be parried into rebound or out for corner rather than caught cleanly
      if (shotPower > 0.84 && Math.random() > reflexes * 0.72) {
        const atkDir = this.getAttackDir(bestPlayer.side);
        const parryAngle = (atkDir === 1 ? 0 : Math.PI) + (Math.random() - 0.5) * 1.4;
        this.ball.vx = Math.cos(parryAngle) * 290;
        this.ball.vy = Math.sin(parryAngle) * 290;
        this.ball.vz = 75;
        this.ball.isShot = false;
        this.ball.lastTouchSide = bestPlayer.side;
        this.ball.lastTouchPlayerId = bestPlayer.id;
        this.ball.lastTouchName = bestPlayer.profile.name;
        this.ball.pickupCooldown = 0.22;
        this.setBanner('Defesa Espetacular!', bestPlayer.profile.name, 1.5);
        return;
      }
      this.setBanner('Grande Defesa!', bestPlayer.profile.name, 1.3);
    } else if (ballSpeed > 470 && bestPlayer.profile.role !== 'GOL') {
      // Very fast ball deflects off feet slightly instead of sticking instantaneously
      const control = bestPlayer.profile.attributes.passing / 100;
      if (Math.random() > 0.55 + control * 0.35) {
        this.ball.vx *= 0.42;
        this.ball.vy *= 0.42;
        this.ball.lastTouchSide = bestPlayer.side;
        this.ball.lastTouchPlayerId = bestPlayer.id;
        this.ball.lastTouchName = bestPlayer.profile.name;
        this.ball.pickupCooldown = 0.14;
        return;
      }
    }

    // Grant clean single-player ownership
    for (const p of this.players) p.hasBall = false;
    bestPlayer.hasBall = true;
    this.ball.ownerId = bestPlayer.id;
    this.ball.lastTouchSide = bestPlayer.side;
    this.ball.lastTouchPlayerId = bestPlayer.id;
    this.ball.lastTouchName = bestPlayer.profile.name;
    this.ball.isShot = false;
    this.ball.shotPower = 0;

    if (bestPlayer.side === 'home' && bestPlayer.profile.role !== 'GOL') {
      this.selectedPlayerId = bestPlayer.id;
    }
  }

  private handleGoal(goalEnteredSide: 'home' | 'away'): void {
    // goalEnteredSide from Physics: 'home' = LEFT goal entered, 'away' = RIGHT goal entered
    const defendingTeam = this.getGoalDefendingTeam(goalEnteredSide === 'home' ? 'left' : 'right');
    const scoringTeam: TeamSide = defendingTeam === 'home' ? 'away' : 'home';

    if (scoringTeam === 'home') this.homeScore += 1;
    else this.awayScore += 1;

    this.stats[scoringTeam].goals += 1;
    this.stats[scoringTeam].shotsOnTarget += 1;

    const scorer =
      this.ball.lastTouchSide === scoringTeam && this.ball.lastTouchPlayerId
        ? this.players.find((p) => p.id === this.ball.lastTouchPlayerId)
        : this.players.find((p) => p.side === scoringTeam && p.profile.role === 'ATA');

    const minute = this.getDisplayMinute();
    if (scorer) {
      this.goalLog.push({
        side: scoringTeam,
        scorerName: scorer.profile.name,
        scorerNumber: scorer.profile.number,
        minute,
      });
    }

    this.ball.ownerId = null;
    this.ball.lastTouchSide = scoringTeam;
    for (const p of this.players) p.hasBall = false;

    const club = scoringTeam === 'home' ? this.config.homeClub : this.config.awayClub;
    this.emit('GOAL', {
      side: scoringTeam,
      x: this.ball.x,
      y: this.ball.y,
      label: goalEnteredSide === 'home' ? 'left' : 'right',
    });
    this.setBanner(`GOOOL! ${club.name.toUpperCase()}!`, scorer ? `${scorer.profile.name} (${scorer.profile.number}) · ${minute}'` : null, 2.4);

    if (scoringTeam === 'home') {
      this.bumpTrainingObjective('goal', 1);
    }

    this.phase = 'GOAL_CELEBRATION';
    this.phaseTimer = 2.4;
  }

  private handleOutOfBounds(edge: 'left' | 'right' | 'top' | 'bottom'): void {
    this.ball.ownerId = null;
    for (const p of this.players) p.hasBall = false;

    if (this.config.mode === 'training') {
      // Quick bounce / reset inside training so drills stay snappy
      if (edge === 'top' || edge === 'bottom') {
        this.ball.y = clamp(this.ball.y, PITCH_TOP + 18, PITCH_BOTTOM - 18);
        this.ball.vy = -this.ball.vy * 0.5;
        return;
      }
      this.setupKickoff('home', false);
      this.phase = 'PLAYING';
      return;
    }

    const lastSide = this.ball.lastTouchSide ?? 'home';
    const oppSide: TeamSide = lastSide === 'home' ? 'away' : 'home';

    if (edge === 'top' || edge === 'bottom') {
      const spotX = clamp(this.ball.x, PITCH_LEFT + 32, PITCH_RIGHT - 32);
      const spotY = edge === 'top' ? PITCH_TOP + 4 : PITCH_BOTTOM - 4;
      this.prepareSetPiece('throw_in', oppSide, spotX, spotY);
      this.phase = 'SET_PIECE_PREP';
      this.emit('THROW_IN', { side: oppSide, x: spotX, y: spotY });
      this.setBanner('Lateral', `${oppSide === 'home' ? this.config.homeClub.shortName : this.config.awayClub.shortName}`, 1.4);
      return;
    }

    // Left or Right goal line
    const defendingTeam = this.getGoalDefendingTeam(edge);
    const attackingTeam: TeamSide = defendingTeam === 'home' ? 'away' : 'home';

    if (lastSide === defendingTeam) {
      // CORNER KICK for attacking team
      const spotX = edge === 'left' ? PITCH_LEFT + 14 : PITCH_RIGHT - 14;
      const spotY = this.ball.y < PITCH_CENTER_Y ? PITCH_TOP + 14 : PITCH_BOTTOM - 14;
      this.prepareSetPiece('corner', attackingTeam, spotX, spotY);
      this.phase = 'SET_PIECE_PREP';
      this.emit('CORNER', { side: attackingTeam, x: spotX, y: spotY });
      this.setBanner('Escanteio', `${attackingTeam === 'home' ? this.config.homeClub.shortName : this.config.awayClub.shortName}`, 1.6);
    } else {
      // GOAL KICK for defending team
      const spotX = edge === 'left' ? PITCH_LEFT + GOAL_AREA_WIDTH - 10 : PITCH_RIGHT - GOAL_AREA_WIDTH + 10;
      const spotY = this.ball.y < PITCH_CENTER_Y ? PITCH_CENTER_Y - 75 : PITCH_CENTER_Y + 75;
      this.prepareSetPiece('goal_kick', defendingTeam, spotX, spotY);
      this.phase = 'SET_PIECE_PREP';
      this.emit('GOAL_KICK', { side: defendingTeam, x: spotX, y: spotY });
      this.setBanner('Tiro de Meta', `${defendingTeam === 'home' ? this.config.homeClub.shortName : this.config.awayClub.shortName}`, 1.4);
    }
  }

  private prepareSetPiece(
    type: SetPieceState['type'],
    side: TeamSide,
    spotX: number,
    spotY: number,
  ): void {
    const candidates = this.players.filter((p) => p.side === side);
    let taker: PlayerState | undefined;

    if (type === 'goal_kick') {
      taker = candidates.find((p) => p.profile.role === 'GOL');
    } else if (type === 'penalty') {
      taker = candidates.find((p) => p.profile.role === 'ATA') ?? candidates[candidates.length - 1];
    } else {
      // Closest outfielder
      const outfield = candidates.filter((p) => p.profile.role !== 'GOL');
      outfield.sort((a, b) => Math.hypot(a.x - spotX, a.y - spotY) - Math.hypot(b.x - spotX, b.y - spotY));
      taker = outfield[0];
    }

    // Move opposing players back to respectful set-piece distance & teammates near formation
    for (const p of this.players) {
      p.vx = 0;
      p.vy = 0;
      p.slideTimer = 0;
      p.diveTimer = 0;
      p.hasBall = false;
      if (p.id === taker?.id) continue;

      if (type === 'penalty') {
        const atkDir = this.getAttackDir(side);
        if (p.profile.role === 'GOL' && p.side !== side) {
          p.x = atkDir === 1 ? PITCH_RIGHT - 22 : PITCH_LEFT + 22;
          p.y = PITCH_CENTER_Y;
          p.facing = atkDir === 1 ? Math.PI : 0;
        } else if (p.profile.role === 'GOL') {
          p.x = atkDir === 1 ? PITCH_LEFT + 54 : PITCH_RIGHT - 54;
          p.y = PITCH_CENTER_Y;
        } else {
          // Outside penalty arc
          p.x = atkDir === 1 ? PITCH_RIGHT - PENALTY_BOX_WIDTH - 45 : PITCH_LEFT + PENALTY_BOX_WIDTH + 45;
          p.y = clamp(p.homeAnchorY, PITCH_TOP + 80, PITCH_BOTTOM - 80);
        }
      } else if (p.side !== side) {
        const d = Math.hypot(p.x - spotX, p.y - spotY);
        if (d < 130 && d > 0.1) {
          p.x = clamp(spotX + ((p.x - spotX) / d) * 145, PITCH_LEFT + 30, PITCH_RIGHT - 30);
          p.y = clamp(spotY + ((p.y - spotY) / d) * 145, PITCH_TOP + 30, PITCH_BOTTOM - 30);
        }
      }
    }

    this.ball.x = spotX;
    this.ball.y = spotY;
    this.ball.z = 0;
    this.ball.vx = 0;
    this.ball.vy = 0;
    this.ball.vz = 0;

    this.setPiece = {
      type,
      side,
      spotX,
      spotY,
      takerId: taker?.id ?? null,
      timer: side === 'home' ? 0.45 : 0.95,
      executed: false,
    };
  }

  private switchHumanPlayer(): void {
    const outfield = this.players.filter((p) => p.side === 'home' && p.profile.role !== 'GOL');
    if (outfield.length === 0) return;

    // Sort by distance to ball (favoring players goalside when defending)
    const sorted = [...outfield].sort((a, b) => {
      const da = Math.hypot(a.x - this.ball.x, a.y - this.ball.y);
      const db = Math.hypot(b.x - this.ball.x, b.y - this.ball.y);
      return da - db;
    });

    if (sorted[0].id !== this.selectedPlayerId) {
      this.selectedPlayerId = sorted[0].id;
    } else if (sorted[1]) {
      this.selectedPlayerId = sorted[1].id;
    }
  }

  private updatePassTargetPreview(input: InputState): void {
    const sel = this.players.find((p) => p.id === this.selectedPlayerId);
    if (!sel || !sel.hasBall) {
      this.passTargetPreviewId = null;
      return;
    }
    const dirX = Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1 ? input.moveX : Math.cos(sel.facing);
    const dirY = Math.abs(input.moveX) > 0.1 || Math.abs(input.moveY) > 0.1 ? input.moveY : Math.sin(sel.facing);
    const inAng = Math.atan2(dirY, dirX);

    let bestId: string | null = null;
    let bestScore = -Infinity;
    for (const mate of this.players) {
      if (mate.side !== 'home' || mate.id === sel.id) continue;
      const dx = mate.x - sel.x;
      const dy = mate.y - sel.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 40 || dist > 680) continue;
      let diff = Math.atan2(dy, dx) - inAng;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      if (Math.abs(diff) < 0.65) {
        const s = (1 - Math.abs(diff) / 0.65) * 100 - dist * 0.08;
        if (s > bestScore) {
          bestScore = s;
          bestId = mate.id;
        }
      }
    }
    this.passTargetPreviewId = bestId;
  }

  // ================= PLAYABLE PENALTY SHOOTOUT (CUP KNOCKOUT TIEBREAKER) =================
  private startPenaltyShootout(): void {
    this.phase = 'PENALTY_SHOOTOUT';
    this.shootout = {
      round: 1,
      turnSide: 'home',
      kicksTakenHome: 0,
      kicksTakenAway: 0,
      homeScore: 0,
      awayScore: 0,
      homeResults: [],
      awayResults: [],
      phase: 'AIMING',
      timer: 0,
      aimY: 0,
      power: 0.78,
      winnerSide: null,
    };
    this.setupPenaltyShootoutKick('home');
    this.setBanner('Disputa de Pênaltis!', 'Mire com W/S e chute com K', 3.0);
  }

  private setupPenaltyShootoutKick(kickingSide: TeamSide): void {
    // Always shoot at RIGHT goal for clean camera framing
    const spotX = PITCH_RIGHT - PENALTY_SPOT_OFFSET;
    const spotY = PITCH_CENTER_Y;
    this.ball = this.createInitialBall();
    this.ball.x = spotX;
    this.ball.y = spotY;

    const shooters = this.players.filter((p) => p.side === kickingSide && p.profile.role !== 'GOL');
    const takerIdx = (kickingSide === 'home' ? this.shootout!.kicksTakenHome : this.shootout!.kicksTakenAway) % shooters.length;
    const taker = shooters[takerIdx] ?? this.players[1];

    const defSide: TeamSide = kickingSide === 'home' ? 'away' : 'home';
    const gk = this.players.find((p) => p.side === defSide && p.profile.role === 'GOL')!;

    for (const p of this.players) {
      p.hasBall = false;
      p.vx = 0;
      p.vy = 0;
      p.diveTimer = 0;
      p.slideTimer = 0;
      p.animState = 'idle';
      if (p.id === taker.id) {
        p.x = spotX - 36;
        p.y = spotY;
        p.facing = 0;
      } else if (p.id === gk.id) {
        p.x = PITCH_RIGHT - 18;
        p.y = PITCH_CENTER_Y;
        p.facing = Math.PI;
        p.animState = 'gk_ready';
      } else {
        // Line up spectators at midfield
        p.x = PITCH_CENTER_X - 40 + (p.side === 'home' ? -30 : 30);
        p.y = PITCH_TOP + 180 + (p.profile.number % 7) * 55;
        p.facing = 0;
      }
    }

    this.selectedPlayerId = kickingSide === 'home' ? taker.id : gk.id;
    if (this.shootout) {
      this.shootout.turnSide = kickingSide;
      this.shootout.phase = 'AIMING';
      this.shootout.timer = kickingSide === 'away' ? 1.1 : 0;
      this.shootout.aimY = 0;
    }
  }

  private stepPenaltyShootout(input: InputState, dt: number): void {
    const so = this.shootout;
    if (!so) return;

    const spotX = PITCH_RIGHT - PENALTY_SPOT_OFFSET;
    const spotY = PITCH_CENTER_Y;
    const kickingSide = so.turnSide;
    const defSide: TeamSide = kickingSide === 'home' ? 'away' : 'home';
    const gk = this.players.find((p) => p.side === defSide && p.profile.role === 'GOL')!;
    const taker = this.players.find((p) => p.side === kickingSide && Math.hypot(p.x - (spotX - 36), p.y - spotY) < 90) ?? this.players[1];

    if (so.phase === 'AIMING') {
      if (kickingSide === 'home') {
        // Human aims with W/S or Up/Down and fires with K (or J)
        so.aimY = clamp(so.aimY + input.moveY * dt * 1.85, -1, 1);
        so.power = input.shootHeld ? clamp(input.shootCharge, 0.45, 1) : 0.78;
        if (input.shootReleased || input.passPressed) {
          const targetY = PITCH_CENTER_Y + so.aimY * 95;
          const ang = Math.atan2(targetY - spotY, PITCH_RIGHT - spotX);
          const speed = 640 + so.power * 210;
          this.ball.vx = Math.cos(ang) * speed;
          this.ball.vy = Math.sin(ang) * speed;
          this.ball.vz = 65 + so.power * 55;
          this.ball.isShot = true;
          this.ball.shotPower = so.power;
          taker.animState = 'kick';
          this.emit('SHOT', { side: 'home', x: spotX, y: spotY, power: so.power });
          // CPU GK dives
          const gkDiveDir = (Math.random() < 0.38 ? Math.sign(so.aimY || 1) : (Math.random() > 0.5 ? 1 : -1)) * 280;
          gk.diveTimer = 0.42;
          gk.diveDirX = 0;
          gk.diveDirY = gkDiveDir;
          so.phase = 'SHOT_IN_FLIGHT';
          so.timer = 1.6;
        }
      } else {
        // Human controls GK with W/S while CPU prepares penalty!
        stepPlayerPhysics(gk, 0, input.moveY, false, dt);
        gk.x = PITCH_RIGHT - 18;
        gk.y = clamp(gk.y, GOAL_TOP + 14, GOAL_BOTTOM - 14);
        gk.facing = Math.PI;
        if (input.tacklePressed && gk.diveTimer <= 0) {
          gk.diveTimer = 0.4;
          gk.diveDirX = 0;
          gk.diveDirY = (input.moveY !== 0 ? Math.sign(input.moveY) : 1) * 310;
        }
        so.timer -= dt;
        if (so.timer <= 0) {
          const targetY = PITCH_CENTER_Y + (Math.random() > 0.5 ? 1 : -1) * (35 + Math.random() * 58);
          const ang = Math.atan2(targetY - spotY, PITCH_RIGHT - spotX);
          const speed = 680 + Math.random() * 140;
          this.ball.vx = Math.cos(ang) * speed;
          this.ball.vy = Math.sin(ang) * speed;
          this.ball.vz = 75;
          this.ball.isShot = true;
          this.ball.shotPower = 0.85;
          taker.animState = 'kick';
          this.emit('SHOT', { side: 'away', x: spotX, y: spotY, power: 0.85 });
          so.phase = 'SHOT_IN_FLIGHT';
          so.timer = 1.6;
        }
      }
      return;
    }

    if (so.phase === 'SHOT_IN_FLIGHT') {
      // Allow GK movement/dive
      if (kickingSide === 'away') {
        stepPlayerPhysics(gk, 0, input.moveY, false, dt);
        gk.x = PITCH_RIGHT - 18;
        gk.y = clamp(gk.y, GOAL_TOP + 12, GOAL_BOTTOM - 12);
        if (input.tacklePressed && gk.diveTimer <= 0) {
          gk.diveTimer = 0.38;
          gk.diveDirX = 0;
          gk.diveDirY = (input.moveY !== 0 ? Math.sign(input.moveY) : 1) * 320;
        }
      } else {
        stepPlayerPhysics(gk, 0, 0, false, dt);
        gk.x = PITCH_RIGHT - 18;
      }

      const res = stepBallPhysics(this.ball, this.players, dt, false);
      const gkDist = Math.hypot(this.ball.x - gk.x, this.ball.y - gk.y);
      if (gkDist < 30 && this.ball.vx > 0) {
        this.ball.vx = -this.ball.vx * 0.45;
        this.ball.vy *= 0.6;
        this.emit('SAVE', { side: defSide, x: gk.x, y: gk.y });
        this.recordShootoutKick(kickingSide, 'miss');
        this.setBanner('DEFENDEU!', gk.profile.name, 1.4);
        return;
      }

      if (res.goalScoredSide === 'away') {
        this.emit('GOAL', { side: kickingSide, x: this.ball.x, y: this.ball.y, label: 'right' });
        this.recordShootoutKick(kickingSide, 'goal');
        this.setBanner('GOL DE PÊNALTI!', taker.profile.name, 1.4);
        return;
      }

      so.timer -= dt;
      if (res.outSide || res.hitPost || so.timer <= 0 || Math.hypot(this.ball.vx, this.ball.vy) < 40) {
        if (res.hitPost) this.emit('POST_HIT', { x: res.hitPostX, y: res.hitPostY });
        this.recordShootoutKick(kickingSide, 'miss');
        this.setBanner('PARA FORA!', null, 1.4);
      }
      return;
    }

    if (so.phase === 'RESULT_PAUSE') {
      so.timer -= dt;
      if (so.timer <= 0) {
        // Check winner
        const winner = this.evaluateShootoutWinner(so);
        if (winner) {
          so.winnerSide = winner;
          so.phase = 'DONE';
          this.phase = 'FULLTIME';
          this.emit('FULL_TIME');
          const winClub = winner === 'home' ? this.config.homeClub : this.config.awayClub;
          this.setBanner(`VITÓRIA NOS PÊNALTIS!`, `${winClub.name} (${so.homeScore} × ${so.awayScore})`, 4.0);
          return;
        }
        const nextSide: TeamSide = so.turnSide === 'home' ? 'away' : 'home';
        if (nextSide === 'home') so.round += 1;
        this.setupPenaltyShootoutKick(nextSide);
      }
    }
  }

  private recordShootoutKick(side: TeamSide, outcome: 'goal' | 'miss'): void {
    const so = this.shootout!;
    if (side === 'home') {
      so.kicksTakenHome += 1;
      so.homeResults.push(outcome);
      if (outcome === 'goal') so.homeScore += 1;
    } else {
      so.kicksTakenAway += 1;
      so.awayResults.push(outcome);
      if (outcome === 'goal') so.awayScore += 1;
    }
    so.phase = 'RESULT_PAUSE';
    so.timer = 1.35;
  }

  private evaluateShootoutWinner(so: PenaltyShootoutState): TeamSide | null {
    // Standard best-of-5 first, then sudden death
    if (so.kicksTakenHome <= 5 && so.kicksTakenAway <= 5) {
      const remHome = 5 - so.kicksTakenHome;
      const remAway = 5 - so.kicksTakenAway;
      if (so.homeScore > so.awayScore + remAway) return 'home';
      if (so.awayScore > so.homeScore + remHome) return 'away';
      if (so.kicksTakenHome === 5 && so.kicksTakenAway === 5 && so.homeScore !== so.awayScore) {
        return so.homeScore > so.awayScore ? 'home' : 'away';
      }
      return null;
    }
    // Sudden death: only decide when both sides took equal kicks
    if (so.kicksTakenHome === so.kicksTakenAway && so.homeScore !== so.awayScore) {
      return so.homeScore > so.awayScore ? 'home' : 'away';
    }
    return null;
  }

  public getDisplayMinute(): number {
    if (this.config.mode === 'training') return 0;
    const halfSec = this.config.halfDurationMinutes * 60;
    const pct = clamp(this.halfElapsedSeconds / halfSec, 0, 1);
    return this.half === 1 ? Math.min(45, Math.floor(pct * 45)) : Math.min(90, 45 + Math.floor(pct * 45));
  }

  public getHUDState(): MatchHUDState {
    const sel = this.players.find((p) => p.id === this.selectedPlayerId) ?? null;
    const totalPoss = this.stats.home.possessionTime + this.stats.away.possessionTime;
    const homePossPct = totalPoss > 0.1 ? Math.round((this.stats.home.possessionTime / totalPoss) * 100) : 50;

    return {
      phase: this.phase,
      half: this.half,
      displayMinute: this.getDisplayMinute(),
      homeScore: this.homeScore,
      awayScore: this.awayScore,
      bannerText: this.bannerText,
      bannerSubtext: this.bannerSubtext,
      selectedPlayer: sel
        ? {
            id: sel.id,
            name: sel.profile.name,
            number: sel.profile.number,
            role: sel.profile.role,
            stamina: Math.round(sel.stamina),
            hasBall: sel.hasBall,
          }
        : null,
      shootCharge: this.lastShootCharge,
      sweetSpotActive: this.lastSweetSpot,
      stats: {
        home: { ...this.stats.home },
        away: { ...this.stats.away },
        homePossessionPct: homePossPct,
        awayPossessionPct: 100 - homePossPct,
      },
      goalLog: [...this.goalLog],
      shootout: this.shootout ? { ...this.shootout } : null,
      trainingObjectives: this.config.mode === 'training' ? this.trainingObjectives.map((o) => ({ ...o })) : undefined,
      minimapPlayers: this.players.map((p) => ({
        id: p.id,
        side: p.side,
        xNorm: clamp((p.x - PITCH_LEFT) / (PITCH_RIGHT - PITCH_LEFT), 0, 1),
        yNorm: clamp((p.y - PITCH_TOP) / (PITCH_BOTTOM - PITCH_TOP), 0, 1),
        isSelected: p.id === this.selectedPlayerId,
        isGk: p.profile.role === 'GOL',
      })),
      minimapBall: {
        xNorm: clamp((this.ball.x - PITCH_LEFT) / (PITCH_RIGHT - PITCH_LEFT), 0, 1),
        yNorm: clamp((this.ball.y - PITCH_TOP) / (PITCH_BOTTOM - PITCH_TOP), 0, 1),
      },
    };
  }
}
