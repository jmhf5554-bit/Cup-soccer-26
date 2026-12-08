import React, { useMemo, useState } from 'react';
import { ArrowLeft, Play, Shuffle } from 'lucide-react';
import { CLUBS, getClubSummaryRatings } from '../data/clubs';
import { FORMATIONS } from '../data/formations';
import {
  Club,
  Difficulty,
  FormationId,
  HalfDurationMinutes,
  LeagueId,
  MatchConfig,
  SettingsData,
  StadiumLighting,
} from '../types/game';
import { ClubBadge } from './ClubBadge';

interface MatchSetupProps {
  settings: SettingsData;
  onBack: () => void;
  onStartMatch: (config: MatchConfig) => void;
}

type LeagueFilter = 'all' | LeagueId;

export const MatchSetup: React.FC<MatchSetupProps> = ({ settings, onBack, onStartMatch }) => {
  const [leagueFilter, setLeagueFilter] = useState<LeagueFilter>('all');
  const [homeClub, setHomeClub] = useState<Club>(CLUBS[0]); // Flamengo
  const [awayClub, setAwayClub] = useState<Club>(CLUBS[6]); // Man City
  const [activeSlot, setActiveSlot] = useState<'home' | 'away'>('home');

  const [homeFormation, setHomeFormation] = useState<FormationId>('2-3-1');
  const [awayFormation, setAwayFormation] = useState<FormationId>('3-2-1');
  const [difficulty, setDifficulty] = useState<Difficulty>(settings.defaultDifficulty);
  const [halfDuration, setHalfDuration] = useState<HalfDurationMinutes>(3);
  const [stadium, setStadium] = useState<StadiumLighting>(settings.defaultStadium);

  const filteredClubs = useMemo(() => {
    if (leagueFilter === 'all') return CLUBS;
    return CLUBS.filter((c) => c.league === leagueFilter);
  }, [leagueFilter]);

  const selectClub = (club: Club) => {
    if (activeSlot === 'home') {
      if (club.id === awayClub.id) {
        setAwayClub(homeClub);
      }
      setHomeClub(club);
    } else {
      if (club.id === homeClub.id) {
        setHomeClub(awayClub);
      }
      setAwayClub(club);
    }
  };

  const randomizeMatchup = () => {
    const idx1 = Math.floor(Math.random() * CLUBS.length);
    let idx2 = Math.floor(Math.random() * CLUBS.length);
    if (idx2 === idx1) idx2 = (idx1 + 1) % CLUBS.length;
    setHomeClub(CLUBS[idx1]);
    setAwayClub(CLUBS[idx2]);
  };

  const homeRatings = getClubSummaryRatings(homeClub);
  const awayRatings = getClubSummaryRatings(awayClub);

  const handleLaunch = () => {
    onStartMatch({
      mode: 'quick',
      homeClub,
      awayClub,
      homeFormation,
      awayFormation,
      difficulty,
      halfDurationMinutes: halfDuration,
      stadium,
      allowDraw: true,
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Header */}
      <header className="flex items-center justify-between gap-4 px-8 py-4 border-b border-white/10 bg-slate-900/60">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Voltar</span>
        </button>

        <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-white">
          Jogo Rápido 7v7
        </h1>

        <button
          type="button"
          onClick={randomizeMatchup}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
        >
          <Shuffle className="w-3.5 h-3.5" />
          <span>Sortear Confronto</span>
        </button>
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left/Top: Selected Teams Comparison + Match Options */}
        <div className="lg:col-span-5 space-y-5">
          {/* Home vs Away Switcher */}
          <div className="grid grid-cols-2 gap-3">
            {([
              { side: 'home' as const, label: 'Seu Time (Casa)', club: homeClub, ratings: homeRatings },
              { side: 'away' as const, label: 'Adversário (CPU)', club: awayClub, ratings: awayRatings },
            ]).map((item) => {
              const isSelected = activeSlot === item.side;
              return (
                <button
                  key={item.side}
                  type="button"
                  onClick={() => setActiveSlot(item.side)}
                  className={`text-left rounded-xl p-4 border transition-all cursor-pointer ${
                    isSelected
                      ? 'bg-slate-900 border-emerald-500 ring-1 ring-emerald-500/40'
                      : 'bg-slate-900/60 border-white/10 hover:border-white/25'
                  }`}
                >
                  <div className="text-[11px] font-medium text-slate-400">
                    {item.label}
                  </div>
                  <div className="flex items-center gap-3 mt-2">
                    <ClubBadge club={item.club} size={44} />
                    <div className="min-w-0">
                      <div className="font-display text-xl font-bold text-white truncate">
                        {item.club.name}
                      </div>
                      <div className="text-xs text-slate-400 truncate">
                        {item.club.leagueName} · {item.club.styleLabel}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5 mt-3 pt-3 border-t border-white/10 text-center">
                    <div>
                      <div className="text-[10px] text-slate-400">VEL</div>
                      <div className="font-mono-num text-xs font-bold text-white">{item.ratings.pace}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">PAS</div>
                      <div className="font-mono-num text-xs font-bold text-white">{item.ratings.midfield}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">FIN</div>
                      <div className="font-mono-num text-xs font-bold text-white">{item.ratings.attack}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-slate-400">DEF</div>
                      <div className="font-mono-num text-xs font-bold text-white">{item.ratings.defense}</div>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Match Configuration Card */}
          <div className="rounded-xl bg-slate-900/80 border border-white/10 p-5 space-y-4">
            <h2 className="font-display text-lg font-bold text-white">Configuração da Partida</h2>

            <div className="space-y-1.5">
              <div className="flex justify-between text-xs text-slate-400">
                <span>Sua Formação</span>
                <span className="text-slate-300">{FORMATIONS[homeFormation].label}</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {(['2-3-1', '3-2-1'] as FormationId[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setHomeFormation(f)}
                    className={`py-2 px-3 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      homeFormation === f
                        ? 'bg-emerald-500 text-slate-950 border-emerald-400'
                        : 'bg-slate-950/60 text-slate-300 border-white/10 hover:border-white/25'
                    }`}
                  >
                    {FORMATIONS[f].label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-400 leading-relaxed pt-0.5">
                {FORMATIONS[homeFormation].description}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="text-xs text-slate-400">Formação CPU</div>
                <div className="flex gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                  {(['2-3-1', '3-2-1'] as FormationId[]).map((f) => (
                    <button
                      key={f}
                      type="button"
                      onClick={() => setAwayFormation(f)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                        awayFormation === f ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-slate-400">Estádio</div>
                <div className="flex gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                  {(['day', 'night'] as StadiumLighting[]).map((s) => (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setStadium(s)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer ${
                        stadium === s ? 'bg-slate-700 text-white' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {s === 'day' ? 'Dia' : 'Noite'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <div className="text-xs text-slate-400">Dificuldade IA</div>
                <div className="flex gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                  {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDifficulty(d)}
                      className={`flex-1 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                        difficulty === d ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {d === 'easy' ? 'Fácil' : d === 'normal' ? 'Normal' : 'Difícil'}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-xs text-slate-400">Duração (por tempo)</div>
                <div className="flex gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                  {([2, 3, 5] as HalfDurationMinutes[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setHalfDuration(m)}
                      className={`flex-1 py-1.5 text-xs font-mono-num font-medium rounded-md cursor-pointer ${
                        halfDuration === m ? 'bg-emerald-500 text-slate-950 font-semibold' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      {m} min
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLaunch}
              className="w-full mt-2 inline-flex items-center justify-center gap-2.5 py-3.5 px-6 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-base shadow-lg transition-colors cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>Entrar em Campo</span>
            </button>
          </div>
        </div>

        {/* Right: 16-Club Roster Grid with League Filter */}
        <div className="lg:col-span-7 rounded-xl bg-slate-900/75 border border-white/10 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Escolha o clube ({activeSlot === 'home' ? 'Seu Time' : 'Adversário'})
              </h2>
              <p className="text-xs text-slate-400">
                Clique em um card acima para alternar entre Casa e Adversário
              </p>
            </div>

            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
              {([
                { id: 'all', label: 'Todos' },
                { id: 'brasileirao', label: 'Brasileirão' },
                { id: 'premier_league', label: 'Premier League' },
                { id: 'europa', label: 'Europa' },
              ] as const).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setLeagueFilter(tab.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    leagueFilter === tab.id
                      ? 'bg-emerald-500 text-slate-950 font-semibold'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[540px] overflow-y-auto pr-1">
            {filteredClubs.map((club) => {
              const isHome = club.id === homeClub.id;
              const isAway = club.id === awayClub.id;
              const r = getClubSummaryRatings(club);
              return (
                <button
                  key={club.id}
                  type="button"
                  onClick={() => selectClub(club)}
                  className={`flex items-center gap-3 p-3 rounded-xl border text-left transition-all cursor-pointer ${
                    isHome
                      ? 'bg-emerald-500/12 border-emerald-500/70'
                      : isAway
                        ? 'bg-sky-500/12 border-sky-400/70'
                        : 'bg-slate-950/60 border-white/8 hover:border-white/25'
                  }`}
                >
                  <ClubBadge club={club} size={42} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-sm text-white truncate">{club.name}</span>
                      {(isHome || isAway) && (
                        <span className={`text-[11px] font-bold shrink-0 ${isHome ? 'text-emerald-400' : 'text-sky-400'}`}>
                          {isHome ? 'CASA' : 'CPU'}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {club.leagueName} · {club.styleLabel}
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-[11px] font-mono-num text-slate-300">
                      <span>VEL {r.pace}</span>
                      <span>PAS {r.midfield}</span>
                      <span>FIN {r.attack}</span>
                      <span>DEF {r.defense}</span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </main>
    </div>
  );
};
