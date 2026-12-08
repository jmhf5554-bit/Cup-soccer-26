import { describe, expect, it } from 'vitest';
import {
  FIXED_DT,
  GOAL_BOTTOM,
  GOAL_TOP,
  PITCH_BOTTOM,
  PITCH_CENTER_Y,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
} from '../core/PitchConstants';
import { CLUBS, getClubById } from '../data/clubs';
import { computeTeamAI } from '../ai/TeamAI';
import { advanceCupAfterUserMatch, createNewCup } from '../engine/CupManager';
import { MatchEngine } from '../engine/MatchEngine';
import { stepBallPhysics } from '../engine/Physics';
import { InputState, MatchConfig } from '../types/game';

function idleInput(): InputState {
  return {
    moveX: 0,
    moveY: 0,
    sprint: false,
    passPressed: false,
    throughPressed: false,
    loftPressed: false,
    shootHeld: false,
    shootReleased: false,
    shootCharge: 0,
    sweetSpot: false,
    tacklePressed: false,
    switchPressed: false,
  };
}

function makeConfig(overrides: Partial<MatchConfig> = {}): MatchConfig {
  return {
    mode: 'quick',
    homeClub: getClubById('fla'),
    awayClub: getClubById('mci'),
    homeFormation: '2-3-1',
    awayFormation: '3-2-1',
    difficulty: 'normal',
    halfDurationMinutes: 2,
    stadium: 'day',
    allowDraw: true,
    ...overrides,
  };
}

describe('Futebol: Lendas da Arena — Core Simulation & Rules', () => {
  it('contains 16 valid 7v7 clubs across Brasileirão, Premier League, and Europa', () => {
    expect(CLUBS.length).toBe(16);
    for (const club of CLUBS) {
      expect(club.squad.length).toBe(7);
      expect(club.squad[0].role).toBe('GOL');
      expect(club.crestPath.startsWith('/assets/ui/crests/')).toBe(true);
      expect(club.kitPath.startsWith('/assets/players/kit_')).toBe(true);
    }
  });

  it('spawns 7 players per team (14 total) in Quick Match', () => {
    const engine = new MatchEngine(makeConfig());
    const home = engine.players.filter((p) => p.side === 'home');
    const away = engine.players.filter((p) => p.side === 'away');
    expect(home.length).toBe(7);
    expect(away.length).toBe(7);
  });

  it('detects a valid goal between posts and updates score & events', () => {
    const engine = new MatchEngine(makeConfig());
    engine.phase = 'PLAYING';
    engine.ball.ownerId = null;
    engine.ball.lastTouchSide = 'home';
    engine.ball.lastTouchPlayerId = engine.players[6].id;
    engine.ball.x = PITCH_RIGHT - 4;
    engine.ball.y = PITCH_CENTER_Y;
    engine.ball.z = 8;
    engine.ball.vx = 600;
    engine.ball.vy = 0;

    // Move away GK out of the mouth
    const awayGk = engine.players.find((p) => p.side === 'away' && p.profile.role === 'GOL')!;
    awayGk.y = PITCH_TOP + 40;

    for (let i = 0; i < 6; i++) {
      engine.step(idleInput(), FIXED_DT);
    }

    expect(engine.homeScore).toBe(1);
    expect(engine.phase).toBe('GOAL_CELEBRATION');
    const events = engine.drainEvents();
    expect(events.some((e) => e.type === 'GOAL' && e.side === 'home')).toBe(true);
  });

  it('does NOT count wide shots near the post as goals; distinguishes Corner vs Goal Kick', () => {
    // Case A: Shot misses wide touched last by attacker -> Goal Kick
    const engineGK = new MatchEngine(makeConfig());
    engineGK.phase = 'PLAYING';
    engineGK.ball.lastTouchSide = 'home';
    engineGK.ball.x = PITCH_RIGHT - 4;
    engineGK.ball.y = GOAL_TOP - 28;
    engineGK.ball.vx = 520;
    engineGK.ball.vy = 0;
    for (let i = 0; i < 6; i++) engineGK.step(idleInput(), FIXED_DT);
    expect(engineGK.homeScore).toBe(0);
    expect(engineGK.setPiece?.type).toBe('goal_kick');
    expect(engineGK.setPiece?.side).toBe('away');

    // Case B: Deflected over goal line by defender -> Corner Kick
    const engineCorner = new MatchEngine(makeConfig());
    engineCorner.phase = 'PLAYING';
    engineCorner.ball.lastTouchSide = 'away';
    engineCorner.ball.x = PITCH_RIGHT - 4;
    engineCorner.ball.y = GOAL_BOTTOM + 30;
    engineCorner.ball.vx = 520;
    engineCorner.ball.vy = 0;
    for (let i = 0; i < 6; i++) engineCorner.step(idleInput(), FIXED_DT);
    expect(engineCorner.homeScore).toBe(0);
    expect(engineCorner.setPiece?.type).toBe('corner');
    expect(engineCorner.setPiece?.side).toBe('home');
  });

  it('bounces ball off goalpost and emits hitPost', () => {
    const engine = new MatchEngine(makeConfig());
    const res = stepBallPhysics(
      {
        ...engine.ball,
        x: PITCH_RIGHT - 13,
        y: GOAL_TOP,
        z: 10,
        vx: 450,
        vy: 0,
      },
      engine.players,
      FIXED_DT,
      false,
    );
    expect(res.hitPost).toBe(true);
    expect(res.goalScoredSide).toBeNull();
  });

  it('triggers throw-in when crossing touchline', () => {
    const engine = new MatchEngine(makeConfig());
    engine.phase = 'PLAYING';
    engine.ball.lastTouchSide = 'home';
    engine.ball.x = 900;
    engine.ball.y = PITCH_TOP - 2;
    engine.ball.vy = -420;
    for (let i = 0; i < 4; i++) engine.step(idleInput(), FIXED_DT);
    expect(engine.setPiece?.type).toBe('throw_in');
    expect(engine.setPiece?.side).toBe('away');
  });

  it('reaches halftime, swaps sides, finishes match, and triggers Penalty Shootout in tied Cup match', () => {
    const engine = new MatchEngine(makeConfig({ mode: 'cup', allowDraw: false, halfDurationMinutes: 2 }));
    engine.phase = 'PLAYING';
    engine.halfElapsedSeconds = 119.98;
    engine.step(idleInput(), FIXED_DT);
    engine.step(idleInput(), FIXED_DT);
    expect(engine.phase).toBe('HALFTIME');

    engine.startSecondHalf();
    expect(engine.half).toBe(2);
    expect(engine.homeAttackDir).toBe(-1);

    engine.phase = 'PLAYING';
    engine.halfElapsedSeconds = 119.98;
    engine.step(idleInput(), FIXED_DT);
    engine.step(idleInput(), FIXED_DT);
    expect(engine.phase).toBe('PENALTY_SHOOTOUT');
    expect(engine.shootout).not.toBeNull();
  });

  it('tactical AI assigns distinct press, cover, and mark roles rather than swarming ball', () => {
    const engine = new MatchEngine(makeConfig());
    engine.phase = 'PLAYING';
    engine.ball.ownerId = engine.players[6].id;
    engine.players[6].hasBall = true;

    const awayTeam = engine.players.filter((p) => p.side === 'away');
    computeTeamAI(
      awayTeam,
      engine.players,
      engine.ball,
      engine.config.awayClub,
      '3-2-1',
      -1,
      'normal',
      null,
      FIXED_DT,
    );

    const states = awayTeam.filter((p) => p.profile.role !== 'GOL').map((p) => p.aiState);
    expect(states.filter((s) => s === 'press').length).toBe(1);
    expect(states.filter((s) => s === 'cover').length).toBe(1);
    expect(states.some((s) => s === 'mark')).toBe(true);
  });

  it('Cup manager advances 8-club bracket cleanly to Champion', () => {
    let cup = createNewCup({
      theme: 'supercup',
      userClubId: 'fla',
      difficulty: 'normal',
      halfDurationMinutes: 2,
      formation: '2-3-1',
      stadium: 'day',
    });
    expect(cup.matches.length).toBe(7);

    // Win QF -> SF -> FINAL
    cup = advanceCupAfterUserMatch(cup, 'qf1', 2, 1, 'fla');
    expect(cup.currentRound).toBe('SF');
    cup = advanceCupAfterUserMatch(cup, 'sf1', 1, 0, 'fla');
    expect(cup.currentRound).toBe('FINAL');
    cup = advanceCupAfterUserMatch(cup, 'final', 3, 2, 'fla');
    expect(cup.currentRound).toBe('COMPLETED');
    expect(cup.championId).toBe('fla');
  });
});
