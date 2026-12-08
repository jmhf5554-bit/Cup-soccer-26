import React, { useState } from 'react';
import { ArrowLeft, Play, RotateCcw, Trophy } from 'lucide-react';
import { CLUBS, getClubById } from '../data/clubs';
import { createNewCup, getNextUserMatch } from '../engine/CupManager';
import {
  Club,
  CupMatchNode,
  CupState,
  CupThemeId,
  Difficulty,
  FormationId,
  HalfDurationMinutes,
  MatchConfig,
  SettingsData,
  StadiumLighting,
} from '../types/game';
import { ClubBadge } from './ClubBadge';

interface CupScreenProps {
  cup: CupState | null;
  settings: SettingsData;
  onCreateCup: (cup: CupState) => void;
  onResetCup: () => void;
  onStartCupMatch: (config: MatchConfig, matchNodeId: string) => void;
  onBack: () => void;
}

const CUP_THEMES: Array<{ id: CupThemeId; title: string; subtitle: string }> = [
  { id: 'supercup', title: 'Supercopa Lendas', subtitle: 'Clássicos mistos entre Brasileirão, Premier League e Europa' },
  { id: 'brasileirao', title: 'Taça Brasileirão', subtitle: 'Disputa com foco nos grandes clubes do Brasil' },
  { id: 'premier_league', title: 'Copa Premier League', subtitle: 'Mata-mata com os gigantes ingleses' },
];

export const CupScreen: React.FC<CupScreenProps> = ({
  cup,
  settings,
  onCreateCup,
  onResetCup,
  onStartCupMatch,
  onBack,
}) => {
  const [theme, setTheme] = useState<CupThemeId>('supercup');
  const [selectedClub, setSelectedClub] = useState<Club>(CLUBS[0]);
  const [formation, setFormation] = useState<FormationId>('2-3-1');
  const [difficulty, setDifficulty] = useState<Difficulty>(settings.defaultDifficulty);
  const [halfDuration, setHalfDuration] = useState<HalfDurationMinutes>(2);
  const [stadium, setStadium] = useState<StadiumLighting>(settings.defaultStadium);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleStartNewCup = () => {
    const newCup = createNewCup({
      theme,
      userClubId: selectedClub.id,
      difficulty,
      halfDurationMinutes: halfDuration,
      formation,
      stadium,
    });
    onCreateCup(newCup);
  };

  // ================= SETUP VIEW IF NO ACTIVE CUP =================
  if (!cup) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
        <header className="flex items-center justify-between px-8 py-4 border-b border-white/10 bg-slate-900/60">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar</span>
          </button>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white">
            Novo Torneio — Modo Copa
          </h1>
          <div className="w-20" />
        </header>

        <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 space-y-4 rounded-xl bg-slate-900/80 border border-white/10 p-5">
            <h2 className="font-display text-xl font-bold text-white">Formato do Torneio</h2>
            <div className="space-y-2">
              {CUP_THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTheme(t.id)}
                  className={`w-full text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    theme === t.id
                      ? 'bg-emerald-500/12 border-emerald-500'
                      : 'bg-slate-950/60 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="font-semibold text-sm text-white">{t.title}</div>
                  <div className="text-xs text-slate-400 mt-0.5">{t.subtitle}</div>
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <div className="space-y-1">
                <span className="text-xs text-slate-400">Formação</span>
                <div className="flex gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                  {(['2-3-1', '3-2-1'] as FormationId[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setFormation(f)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                        formation === f ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-slate-400">Estádio</span>
                <div className="flex gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                  {(['day', 'night'] as StadiumLighting[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStadium(s)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                        stadium === s ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {s === 'day' ? 'Dia' : 'Noite'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <span className="text-xs text-slate-400">Dificuldade</span>
                <div className="flex gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                  {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                        difficulty === d ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {d === 'easy' ? 'Fácil' : d === 'normal' ? 'Normal' : 'Difícil'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-xs text-slate-400">Tempo</span>
                <div className="flex gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                  {([2, 3, 5] as HalfDurationMinutes[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setHalfDuration(m)}
                      className={`flex-1 py-1.5 text-xs font-mono-num font-medium rounded-md cursor-pointer ${
                        halfDuration === m ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-400'
                      }`}
                    >
                      {m}m
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleStartNewCup}
              className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-base transition-colors cursor-pointer"
            >
              <Trophy className="w-5 h-5" />
              <span>Sortear Chaveamento (8 Clubes)</span>
            </button>
          </div>

          <div className="lg:col-span-7 rounded-xl bg-slate-900/75 border border-white/10 p-5 space-y-3">
            <h2 className="font-display text-xl font-bold text-white">Selecione seu Clube para a Copa</h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {CLUBS.map((c) => {
                const active = c.id === selectedClub.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setSelectedClub(c)}
                    className={`flex flex-col items-center text-center p-3 rounded-xl border transition-all cursor-pointer ${
                      active
                        ? 'bg-emerald-500/15 border-emerald-400'
                        : 'bg-slate-950/60 border-white/10 hover:border-white/25'
                    }`}
                  >
                    <ClubBadge club={c} size={42} />
                    <span className="font-semibold text-xs text-white mt-2 truncate w-full">{c.name}</span>
                    <span className="text-[11px] text-slate-400 truncate w-full">{c.leagueName}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </main>
      </div>
    );
  }

  // ================= ACTIVE OR COMPLETED BRACKET VIEW =================
  const nextMatch = getNextUserMatch(cup);
  const championClub = cup.championId ? getClubById(cup.championId) : null;
  const userWonCup = cup.championId === cup.userClubId;

  const qfMatches = cup.matches.filter((m) => m.round === 'QF');
  const sfMatches = cup.matches.filter((m) => m.round === 'SF');
  const finalMatch = cup.matches.find((m) => m.round === 'FINAL')!;

  const launchNextMatch = () => {
    if (!nextMatch || !nextMatch.homeClubId || !nextMatch.awayClubId) return;
    const isUserHome = nextMatch.homeClubId === cup.userClubId;
    const userClub = getClubById(cup.userClubId);
    const oppClub = getClubById(isUserHome ? nextMatch.awayClubId : nextMatch.homeClubId);

    onStartCupMatch(
      {
        mode: 'cup',
        homeClub: userClub,
        awayClub: oppClub,
        homeFormation: cup.formation,
        awayFormation: Math.random() > 0.5 ? '2-3-1' : '3-2-1',
        difficulty: cup.difficulty,
        halfDurationMinutes: cup.halfDurationMinutes,
        stadium: cup.stadium,
        allowDraw: false, // Knockout! Goes to playable penalties if tied
      },
      nextMatch.id,
    );
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      <header className="flex items-center justify-between gap-4 px-8 py-4 border-b border-white/10 bg-slate-900/60">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-white/10 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Menu</span>
        </button>

        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white">
          Chaveamento da Copa
        </h1>

        {confirmReset ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setConfirmReset(false);
                onResetCup();
              }}
              className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white cursor-pointer"
            >
              Confirmar
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Zerar Copa</span>
          </button>
        )}
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-6 py-8 space-y-8">
        {/* Champion or Eliminated Banner */}
        {championClub && (
          <div className="rounded-2xl bg-slate-900 border border-amber-400/35 p-6 flex flex-col sm:flex-row items-center gap-6">
            <img
              src="/assets/ui/menu_trophy_cup.jpg"
              alt="Troféu de Campeão"
              referrerPolicy="no-referrer"
              className="w-28 h-28 rounded-xl object-cover border border-amber-400/30 shrink-0"
            />
            <div className="flex-1 text-center sm:text-left space-y-1.5">
              <div className="text-xs font-semibold text-amber-400 tracking-wide">
                {userWonCup ? 'VOCÊ CONQUISTOU O TÍTULO!' : 'TORNEIO ENCERRADO'}
              </div>
              <div className="flex items-center justify-center sm:justify-start gap-3">
                <ClubBadge club={championClub} size={40} />
                <h2 className="font-display text-3xl font-extrabold text-white">
                  {championClub.name} Campeão!
                </h2>
              </div>
              <p className="text-sm text-slate-300">
                {userWonCup
                  ? 'Campanha impecável até a final! Inicie uma nova Copa quando quiser.'
                  : 'Você pode iniciar um novo chaveamento para tentar a taça novamente.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onResetCup}
              className="px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm cursor-pointer whitespace-nowrap shrink-0"
            >
              Nova Copa
            </button>
          </div>
        )}

        {!championClub && cup.eliminated && (
          <div className="rounded-2xl bg-slate-900 border border-rose-500/30 p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-2xl font-bold text-white">Eliminado do Torneio</h2>
              <p className="text-sm text-slate-300 mt-0.5">
                Sua equipe foi superada no mata-mata. Zere o torneio para disputar uma nova edição.
              </p>
            </div>
            <button
              type="button"
              onClick={onResetCup}
              className="px-5 py-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer whitespace-nowrap"
            >
              Iniciar Nova Copa
            </button>
          </div>
        )}

        {/* Next Match Call to Action */}
        {nextMatch && nextMatch.homeClubId && nextMatch.awayClubId && (
          <div className="rounded-2xl bg-slate-900 border border-emerald-500/35 p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <ClubBadge club={getClubById(nextMatch.homeClubId)} size={48} />
              <div>
                <div className="text-xs font-semibold text-emerald-400">
                  {nextMatch.round === 'QF' ? 'Quartas de Final' : nextMatch.round === 'SF' ? 'Semifinal' : 'Grande Final'}
                </div>
                <div className="font-display text-2xl font-bold text-white">
                  {getClubById(nextMatch.homeClubId).name} × {getClubById(nextMatch.awayClubId).name}
                </div>
              </div>
              <ClubBadge club={getClubById(nextMatch.awayClubId)} size={48} />
            </div>

            <button
              type="button"
              onClick={launchNextMatch}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-base cursor-pointer whitespace-nowrap"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>Jogar Confronto</span>
            </button>
          </div>
        )}

        {/* Bracket Columns */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 items-center">
          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold text-slate-300">Quartas de Final</h3>
            {qfMatches.map((m) => (
              <BracketCard key={m.id} node={m} userClubId={cup.userClubId} />
            ))}
          </div>

          <div className="space-y-6">
            <h3 className="font-display text-lg font-bold text-slate-300">Semifinais</h3>
            {sfMatches.map((m) => (
              <BracketCard key={m.id} node={m} userClubId={cup.userClubId} />
            ))}
          </div>

          <div className="space-y-3">
            <h3 className="font-display text-lg font-bold text-amber-300">Grande Final</h3>
            <BracketCard node={finalMatch} userClubId={cup.userClubId} isFinal />
          </div>
        </div>
      </main>
    </div>
  );
};

const BracketCard: React.FC<{ node: CupMatchNode; userClubId: string; isFinal?: boolean }> = ({
  node,
  userClubId,
  isFinal,
}) => {
  const home = node.homeClubId ? getClubById(node.homeClubId) : null;
  const away = node.awayClubId ? getClubById(node.awayClubId) : null;

  const renderRow = (club: Club | null, goals: number | null, pen?: number) => {
    const isWinner = club && node.winnerId === club.id;
    const isUser = club && club.id === userClubId;
    return (
      <div
        className={`flex items-center justify-between gap-2 px-3 py-2 ${
          isWinner ? 'bg-emerald-500/10' : ''
        }`}
      >
        <div className="flex items-center gap-2.5 min-w-0">
          {club ? <ClubBadge club={club} size={24} /> : <div className="w-6 h-6 rounded bg-slate-800" />}
          <span
            className={`text-sm truncate ${
              isUser ? 'font-bold text-emerald-300' : isWinner ? 'font-semibold text-white' : 'text-slate-300'
            }`}
          >
            {club ? club.name : 'A definir'}
          </span>
        </div>
        <div className="font-mono-num text-sm font-bold text-white shrink-0">
          {goals !== null ? goals : '–'}
          {pen !== undefined ? <span className="text-xs text-amber-300 ml-1">({pen})</span> : null}
        </div>
      </div>
    );
  };

  return (
    <div
      className={`rounded-xl overflow-hidden border ${
        isFinal ? 'bg-slate-900 border-amber-400/40' : 'bg-slate-900/80 border-white/10'
      }`}
    >
      {renderRow(home, node.homeGoals, node.penaltiesHome)}
      <div className="border-t border-white/8" />
      {renderRow(away, node.awayGoals, node.penaltiesAway)}
    </div>
  );
};
