export type LeagueId = 'brasileirao' | 'premier_league' | 'europa';

export type TacticalStyle =
  | 'wing_play'
  | 'physical_press'
  | 'possession'
  | 'long_shots'
  | 'counter'
  | 'balanced';

export type KitPattern =
  | 'solid'
  | 'stripes'
  | 'hoops'
  | 'chest_band'
  | 'shoulder'
  | 'sash'
  | 'center_band'
  | 'sleeves';

export type PlayerRole = 'GOL' | 'ZAG' | 'MEI' | 'ATA';

export interface PlayerAttributes {
  speed: number;        // 0-100 top sprint/run speed
  acceleration: number; // 0-100 burst & agility
  stamina: number;      // 0-100 energy pool & recovery
  passing: number;      // 0-100 pass speed & accuracy
  shooting: number;     // 0-100 shot power & precision
  tackling: number;     // 0-100 tackle reach & recovery
  reflexes: number;     // 0-100 GK reaction & dive speed
  positioning: number;  // 0-100 tactical/GK positioning
  distribution: number; // 0-100 GK throw/kick accuracy
}

export interface PlayerProfile {
  id: string;
  name: string;
  number: number;
  role: PlayerRole;
  headIndex: number; // 0-5 index into heads_sheet.png
  attributes: PlayerAttributes;
}

export interface Club {
  id: string;
  name: string;
  shortName: string;
  league: LeagueId;
  leagueName: string;
  primaryColor: string;
  secondaryColor: string;
  trimColor: string;
  kitPattern: KitPattern;
  gkKitId: 'gk_orange' | 'gk_lime' | 'gk_purple' | 'gk_cyan';
  crestPath: string;
  kitPath: string;
  style: TacticalStyle;
  styleLabel: string;
  description: string;
  squad: PlayerProfile[]; // 7 players: index 0 is GOL, 1..6 outfield
}

export type FormationId = '2-3-1' | '3-2-1';
export type Difficulty = 'easy' | 'normal' | 'hard';
export type StadiumLighting = 'day' | 'night';
export type HalfDurationMinutes = 2 | 3 | 5;
export type TeamSide = 'home' | 'away';

export type PlayerAnimState =
  | 'idle'
  | 'run'
  | 'sprint'
  | 'dribble'
  | 'pass'
  | 'kick'
  | 'tackle'
  | 'slide'
  | 'celebrate'
  | 'gk_ready'
  | 'gk_dive';

export type AIState =
  | 'idle'
  | 'mark'
  | 'press'
  | 'cover'
  | 'support'
  | 'run_into_space'
  | 'dribble_attack'
  | 'shoot'
  | 'intercept'
  | 'recover'
  | 'goalkeeper_track'
  | 'goalkeeper_dive'
  | 'goalkeeper_distribute';

export interface PlayerState {
  id: string;
  clubId: string;
  side: TeamSide;
  profile: PlayerProfile;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: number; // radians
  stamina: number; // 0..100
  isSprinting: boolean;
  animState: PlayerAnimState;
  animTimer: number;
  actionLockTimer: number;
  tackleCooldown: number;
  slideTimer: number;
  slideDirX: number;
  slideDirY: number;
  diveTimer: number;
  diveDirX: number;
  diveDirY: number;
  stunTimer: number;
  hasBall: boolean;
  aiState: AIState;
  aiDecisionTimer: number;
  homeAnchorX: number;
  homeAnchorY: number;
  targetX: number;
  targetY: number;
}

export interface BallState {
  x: number;
  y: number;
  z: number; // virtual height above ground (px)
  vx: number;
  vy: number;
  vz: number;
  spin: number;
  rotation: number;
  ownerId: string | null;
  lastTouchSide: TeamSide | null;
  lastTouchPlayerId: string | null;
  lastTouchName: string | null;
  pickupCooldown: number;
  isShot: boolean;
  shotPower: number; // 0..1 for trail/flash intensity
}

export type MatchPhase =
  | 'INTRO'
  | 'KICKOFF'
  | 'PLAYING'
  | 'GOAL_CELEBRATION'
  | 'SET_PIECE_PREP'
  | 'FOUL_FREEKICK'
  | 'PENALTY_KICK'
  | 'HALFTIME'
  | 'FULLTIME'
  | 'PENALTY_SHOOTOUT';

export type SetPieceType = 'kickoff' | 'throw_in' | 'corner' | 'goal_kick' | 'free_kick' | 'penalty';

export interface SetPieceState {
  type: SetPieceType;
  side: TeamSide;
  spotX: number;
  spotY: number;
  takerId: string | null;
  timer: number;
  executed: boolean;
}

export interface PenaltyShootoutState {
  round: number; // 1-based
  turnSide: TeamSide;
  kicksTakenHome: number;
  kicksTakenAway: number;
  homeScore: number;
  awayScore: number;
  homeResults: Array<'goal' | 'miss'>;
  awayResults: Array<'goal' | 'miss'>;
  phase: 'AIMING' | 'SHOT_IN_FLIGHT' | 'RESULT_PAUSE' | 'DONE';
  timer: number;
  aimY: number; // -1..1 vertical target inside goal
  power: number; // 0..1
  winnerSide: TeamSide | null;
}

export interface TeamMatchStats {
  possessionTime: number;
  shots: number;
  shotsOnTarget: number;
  goals: number;
  fouls: number;
  saves: number;
  passes: number;
  tackles: number;
}

export interface GoalLogEntry {
  side: TeamSide;
  scorerName: string;
  scorerNumber: number;
  minute: number;
}

export type MatchEventType =
  | 'GOAL'
  | 'SAVE'
  | 'SHOT'
  | 'POST_HIT'
  | 'FOUL'
  | 'PENALTY_AWARDED'
  | 'CORNER'
  | 'GOAL_KICK'
  | 'THROW_IN'
  | 'KICKOFF'
  | 'HALF_TIME'
  | 'FULL_TIME'
  | 'PASS'
  | 'TACKLE_DUST'
  | 'KICK_FLASH';

export interface MatchEvent {
  id: number;
  type: MatchEventType;
  side?: TeamSide;
  x?: number;
  y?: number;
  power?: number;
  label?: string;
}

export interface MatchConfig {
  mode: 'quick' | 'cup' | 'training';
  homeClub: Club;
  awayClub: Club;
  homeFormation: FormationId;
  awayFormation: FormationId;
  difficulty: Difficulty;
  halfDurationMinutes: HalfDurationMinutes;
  stadium: StadiumLighting;
  allowDraw: boolean;
}

export interface InputState {
  moveX: number;
  moveY: number;
  sprint: boolean;
  passPressed: boolean;
  throughPressed: boolean;
  loftPressed: boolean;
  shootHeld: boolean;
  shootReleased: boolean;
  shootCharge: number; // 0..1
  sweetSpot: boolean;
  tacklePressed: boolean;
  switchPressed: boolean;
}

export interface SettingsData {
  musicVolume: number; // 0..1
  sfxVolume: number;   // 0..1
  crowdVolume: number; // 0..1
  graphicsQuality: 'high' | 'balanced';
  cameraShake: boolean;
  showControlsHelp: boolean;
  defaultDifficulty: Difficulty;
  defaultStadium: StadiumLighting;
}

export type CupThemeId = 'supercup' | 'brasileirao' | 'premier_league';

export interface CupMatchNode {
  id: string;
  round: 'QF' | 'SF' | 'FINAL';
  homeClubId: string | null;
  awayClubId: string | null;
  homeGoals: number | null;
  awayGoals: number | null;
  penaltiesHome?: number;
  penaltiesAway?: number;
  winnerId: string | null;
}

export interface CupState {
  id: string;
  theme: CupThemeId;
  userClubId: string;
  difficulty: Difficulty;
  halfDurationMinutes: HalfDurationMinutes;
  formation: FormationId;
  stadium: StadiumLighting;
  currentRound: 'QF' | 'SF' | 'FINAL' | 'COMPLETED';
  matches: CupMatchNode[]; // 4 QF, 2 SF, 1 FINAL = 7 matches
  championId: string | null;
  eliminated: boolean;
}

export interface TrainingObjective {
  id: string;
  title: string;
  description: string;
  target: number;
  progress: number;
  completed: boolean;
}

export interface MatchHUDState {
  phase: MatchPhase;
  half: 1 | 2;
  displayMinute: number;
  homeScore: number;
  awayScore: number;
  bannerText: string | null;
  bannerSubtext: string | null;
  selectedPlayer: {
    id: string;
    name: string;
    number: number;
    role: PlayerRole;
    stamina: number;
    hasBall: boolean;
  } | null;
  shootCharge: number;
  sweetSpotActive: boolean;
  stats: {
    home: TeamMatchStats;
    away: TeamMatchStats;
    homePossessionPct: number;
    awayPossessionPct: number;
  };
  goalLog: GoalLogEntry[];
  shootout: PenaltyShootoutState | null;
  trainingObjectives?: TrainingObjective[];
  minimapPlayers: Array<{
    id: string;
    side: TeamSide;
    xNorm: number;
    yNorm: number;
    isSelected: boolean;
    isGk: boolean;
  }>;
  minimapBall: { xNorm: number; yNorm: number };
}
