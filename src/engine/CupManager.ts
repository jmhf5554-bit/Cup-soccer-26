import { CLUBS, getClubById, getClubSummaryRatings } from '../data/clubs';
import {
  CupMatchNode,
  CupState,
  CupThemeId,
  Difficulty,
  FormationId,
  HalfDurationMinutes,
  StadiumLighting,
} from '../types/game';

/**
 * Selects 8 clubs for the Cup tournament based on the user's chosen theme
 * (Supercopa Mista, Taça Brasileirão, or Copa Premier League), guaranteeing
 * the user's club is included.
 */
export function selectCupParticipants(theme: CupThemeId, userClubId: string): string[] {
  let pool = CLUBS;
  if (theme === 'brasileirao') {
    const br = CLUBS.filter((c) => c.league === 'brasileirao');
    const guests = CLUBS.filter((c) => c.league !== 'brasileirao');
    pool = [...br, ...guests];
  } else if (theme === 'premier_league') {
    const pl = CLUBS.filter((c) => c.league === 'premier_league');
    const guests = CLUBS.filter((c) => c.league !== 'premier_league');
    pool = [...pl, ...guests];
  } else {
    // Supercopa Mista: mix Brasileirão, Premier League, Europa
    pool = [
      getClubById('fla'),
      getClubById('pal'),
      getClubById('mci'),
      getClubById('liv'),
      getClubById('ars'),
      getClubById('rma'),
      getClubById('bar'),
      getClubById('bay'),
      ...CLUBS,
    ];
  }

  const uniqueIds: string[] = [userClubId];
  for (const c of pool) {
    if (!uniqueIds.includes(c.id)) {
      uniqueIds.push(c.id);
    }
    if (uniqueIds.length === 8) break;
  }

  // Deterministic-feeling shuffle of the 7 AI opponents around user
  const opponents = uniqueIds.slice(1).sort(() => Math.random() - 0.5);
  return [userClubId, ...opponents];
}

export function createNewCup(params: {
  theme: CupThemeId;
  userClubId: string;
  difficulty: Difficulty;
  halfDurationMinutes: HalfDurationMinutes;
  formation: FormationId;
  stadium: StadiumLighting;
}): CupState {
  const teams = selectCupParticipants(params.theme, params.userClubId);
  const matches: CupMatchNode[] = [
    // Quarterfinals (4)
    { id: 'qf1', round: 'QF', homeClubId: teams[0], awayClubId: teams[1], homeGoals: null, awayGoals: null, winnerId: null },
    { id: 'qf2', round: 'QF', homeClubId: teams[2], awayClubId: teams[3], homeGoals: null, awayGoals: null, winnerId: null },
    { id: 'qf3', round: 'QF', homeClubId: teams[4], awayClubId: teams[5], homeGoals: null, awayGoals: null, winnerId: null },
    { id: 'qf4', round: 'QF', homeClubId: teams[6], awayClubId: teams[7], homeGoals: null, awayGoals: null, winnerId: null },
    // Semifinals (2)
    { id: 'sf1', round: 'SF', homeClubId: null, awayClubId: null, homeGoals: null, awayGoals: null, winnerId: null },
    { id: 'sf2', round: 'SF', homeClubId: null, awayClubId: null, homeGoals: null, awayGoals: null, winnerId: null },
    // Final (1)
    { id: 'final', round: 'FINAL', homeClubId: null, awayClubId: null, homeGoals: null, awayGoals: null, winnerId: null },
  ];

  return {
    id: `cup_${Date.now()}`,
    theme: params.theme,
    userClubId: params.userClubId,
    difficulty: params.difficulty,
    halfDurationMinutes: params.halfDurationMinutes,
    formation: params.formation,
    stadium: params.stadium,
    currentRound: 'QF',
    matches,
    championId: null,
    eliminated: false,
  };
}

/**
 * Simulates a CPU vs CPU Cup match based on real club ratings, resolving draws with penalties.
 */
export function simulateCpuMatch(node: CupMatchNode): CupMatchNode {
  if (!node.homeClubId || !node.awayClubId || node.winnerId) return node;
  const home = getClubById(node.homeClubId);
  const away = getClubById(node.awayClubId);

  const hr = getClubSummaryRatings(home);
  const ar = getClubSummaryRatings(away);
  const homeStrength = (hr.attack + hr.midfield + hr.defense + hr.pace) / 4;
  const awayStrength = (ar.attack + ar.midfield + ar.defense + ar.pace) / 4;

  const diff = (homeStrength - awayStrength) * 0.04;
  const homeGoals = Math.max(0, Math.min(5, Math.round(Math.max(0, 1.3 + diff + (Math.random() - 0.45) * 2.2))));
  const awayGoals = Math.max(0, Math.min(5, Math.round(Math.max(0, 1.3 - diff + (Math.random() - 0.45) * 2.2))));

  let winnerId = homeGoals > awayGoals ? home.id : away.id;
  let penaltiesHome: number | undefined;
  let penaltiesAway: number | undefined;

  if (homeGoals === awayGoals) {
    // Knockout tie resolved by simulated penalty shootout
    let ph = 3 + Math.floor(Math.random() * 3);
    let pa = 3 + Math.floor(Math.random() * 3);
    if (ph === pa) {
      if (Math.random() + diff * 0.1 > 0.5) ph += 1;
      else pa += 1;
    }
    penaltiesHome = ph;
    penaltiesAway = pa;
    winnerId = ph > pa ? home.id : away.id;
  }

  return {
    ...node,
    homeGoals,
    awayGoals,
    penaltiesHome,
    penaltiesAway,
    winnerId,
  };
}

export function getNextUserMatch(cup: CupState): CupMatchNode | null {
  if (cup.currentRound === 'COMPLETED' || cup.eliminated) return null;
  return (
    cup.matches.find(
      (m) =>
        m.round === cup.currentRound &&
        !m.winnerId &&
        (m.homeClubId === cup.userClubId || m.awayClubId === cup.userClubId),
    ) ?? null
  );
}

/**
 * Records the user's match result, simulates remaining matches in the current round,
 * and advances winners to the next round (or crowns champion).
 */
export function advanceCupAfterUserMatch(
  cup: CupState,
  matchId: string,
  homeGoals: number,
  awayGoals: number,
  winnerId: string,
  penaltiesHome?: number,
  penaltiesAway?: number,
): CupState {
  let updatedMatches = cup.matches.map((m) => {
    if (m.id !== matchId) return m;
    return {
      ...m,
      homeGoals,
      awayGoals,
      penaltiesHome,
      penaltiesAway,
      winnerId,
    };
  });

  // Simulate all other CPU matches in the current round
  updatedMatches = updatedMatches.map((m) => {
    if (m.round === cup.currentRound && !m.winnerId) {
      return simulateCpuMatch(m);
    }
    return m;
  });

  const userLost = winnerId !== cup.userClubId;

  if (cup.currentRound === 'QF') {
    const qf1 = updatedMatches.find((m) => m.id === 'qf1')!;
    const qf2 = updatedMatches.find((m) => m.id === 'qf2')!;
    const qf3 = updatedMatches.find((m) => m.id === 'qf3')!;
    const qf4 = updatedMatches.find((m) => m.id === 'qf4')!;

    updatedMatches = updatedMatches.map((m) => {
      if (m.id === 'sf1') return { ...m, homeClubId: qf1.winnerId, awayClubId: qf2.winnerId };
      if (m.id === 'sf2') return { ...m, homeClubId: qf3.winnerId, awayClubId: qf4.winnerId };
      return m;
    });

    return {
      ...cup,
      matches: updatedMatches,
      currentRound: userLost ? 'COMPLETED' : 'SF',
      eliminated: userLost,
    };
  }

  if (cup.currentRound === 'SF') {
    const sf1 = updatedMatches.find((m) => m.id === 'sf1')!;
    const sf2 = updatedMatches.find((m) => m.id === 'sf2')!;

    updatedMatches = updatedMatches.map((m) => {
      if (m.id === 'final') return { ...m, homeClubId: sf1.winnerId, awayClubId: sf2.winnerId };
      return m;
    });

    return {
      ...cup,
      matches: updatedMatches,
      currentRound: userLost ? 'COMPLETED' : 'FINAL',
      eliminated: userLost,
    };
  }

  // FINAL completed
  const fin = updatedMatches.find((m) => m.id === 'final')!;
  return {
    ...cup,
    matches: updatedMatches,
    currentRound: 'COMPLETED',
    championId: fin.winnerId,
    eliminated: userLost,
  };
}
