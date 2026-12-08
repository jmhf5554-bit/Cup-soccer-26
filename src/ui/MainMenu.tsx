import React from 'react';
import { Play, Trophy, Target, Settings, HelpCircle, ChevronRight } from 'lucide-react';
import { CupState } from '../types/game';

interface MainMenuProps {
  activeCup: CupState | null;
  onQuickMatch: () => void;
  onCupMode: () => void;
  onTraining: () => void;
  onOpenSettings: () => void;
  onOpenControls: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  activeCup,
  onQuickMatch,
  onCupMode,
  onTraining,
  onOpenSettings,
  onOpenControls,
}) => {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-slate-950 flex flex-col justify-between">
      {/* Stadium Hero Backdrop */}
      <div className="absolute inset-0">
        <img
          src="/assets/ui/hero_stadium_backdrop.jpg"
          alt="Estádio iluminado de futebol"
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover object-center opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-slate-950 via-slate-950/82 to-slate-950/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-slate-950 via-transparent to-slate-950/55" />
      </div>

      {/* Top Bar */}
      <header className="relative z-10 flex items-center justify-between gap-8 px-8 py-5 border-b border-white/10">
        <span className="font-display text-2xl font-extrabold tracking-wide text-white whitespace-nowrap shrink-0">
          LENDAS DA ARENA
        </span>
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-300">
          <button
            type="button"
            onClick={onQuickMatch}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Jogo Rápido
          </button>
          <button
            type="button"
            onClick={onCupMode}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Modo Copa
          </button>
          <button
            type="button"
            onClick={onTraining}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Treino
          </button>
          <button
            type="button"
            onClick={onOpenControls}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Controles
          </button>
        </nav>
        <button
          type="button"
          onClick={onOpenSettings}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-900/90 border border-white/15 text-sm font-medium text-slate-200 hover:bg-slate-800 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Settings className="w-4 h-4" />
          <span>Configurações</span>
        </button>
      </header>

      {/* Main Content */}
      <main className="relative z-10 max-w-6xl w-full mx-auto px-8 py-10 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-7 space-y-6">
          <div className="flex items-center gap-2 text-xs font-medium text-emerald-400 tracking-wide">
            <span>Futebol Arcade 7v7</span>
            <span aria-hidden="true">·</span>
            <span>Brasileirão, Premier League & Europa</span>
          </div>

          <h1 className="font-display text-5xl sm:text-6xl lg:text-7xl font-extrabold tracking-tight text-white leading-[0.95] text-balance">
            Futebol: Lendas da Arena
          </h1>

          <p className="text-base sm:text-lg text-slate-300 max-w-xl leading-relaxed">
            Partidas dinâmicas 7 contra 7 com física de bola realista, passes em profundidade,
            marcação tática por setor e 16 clubes de elite prontos para entrar em campo.
          </p>

          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <button
              type="button"
              onClick={onQuickMatch}
              className="inline-flex items-center justify-center gap-2.5 px-7 py-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-base shadow-lg shadow-emerald-950/50 transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>Jogo Rápido</span>
            </button>

            <button
              type="button"
              onClick={onCupMode}
              className="inline-flex items-center justify-center gap-2.5 px-6 py-3.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-white/15 text-white font-semibold text-base transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Trophy className="w-5 h-5 text-amber-400" />
              <span>{activeCup && !activeCup.eliminated && !activeCup.championId ? 'Continuar Copa' : 'Modo Copa'}</span>
            </button>

            <button
              type="button"
              onClick={onTraining}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 rounded-xl bg-slate-900/75 hover:bg-slate-800 border border-white/10 text-slate-200 font-medium text-base transition-all cursor-pointer whitespace-nowrap shrink-0"
            >
              <Target className="w-4 h-4 text-sky-400" />
              <span>Treino Livre</span>
            </button>
          </div>
        </div>

        {/* Right Summary Card */}
        <div className="lg:col-span-5">
          <div className="rounded-2xl bg-slate-900/85 backdrop-blur-md border border-white/10 p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-white/10 pb-4">
              <div>
                <h2 className="font-display text-xl font-bold text-white tracking-wide">
                  Guia Rápido de Campo
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Regras 7v7 sem impedimento · Dois tempos com troca de lado
                </p>
              </div>
              <button
                type="button"
                onClick={onOpenControls}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-400 hover:text-emerald-300 cursor-pointer whitespace-nowrap shrink-0"
              >
                <HelpCircle className="w-4 h-4" />
                <span>Ver Tudo</span>
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-slate-950/60 border border-white/5 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-slate-300">Mover</span>
                <kbd className="font-mono-num text-xs font-semibold text-amber-300">W A S D</kbd>
              </div>
              <div className="rounded-lg bg-slate-950/60 border border-white/5 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-slate-300">Arrancar</span>
                <kbd className="font-mono-num text-xs font-semibold text-amber-300">Shift</kbd>
              </div>
              <div className="rounded-lg bg-slate-950/60 border border-white/5 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-slate-300">Passe Rasteiro</span>
                <kbd className="font-mono-num text-xs font-semibold text-emerald-300">J</kbd>
              </div>
              <div className="rounded-lg bg-slate-950/60 border border-white/5 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-slate-300">Chute (Segurar)</span>
                <kbd className="font-mono-num text-xs font-semibold text-rose-300">K</kbd>
              </div>
              <div className="rounded-lg bg-slate-950/60 border border-white/5 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-slate-300">Enfiada / Alto</span>
                <kbd className="font-mono-num text-xs font-semibold text-sky-300">U / I</kbd>
              </div>
              <div className="rounded-lg bg-slate-950/60 border border-white/5 px-3.5 py-2.5 flex items-center justify-between">
                <span className="text-slate-300">Desarme / Trocar</span>
                <kbd className="font-mono-num text-xs font-semibold text-amber-300">L / Q</kbd>
              </div>
            </div>

            {activeCup && !activeCup.eliminated && !activeCup.championId && (
              <button
                type="button"
                onClick={onCupMode}
                className="w-full flex items-center justify-between rounded-xl bg-amber-500/12 border border-amber-400/25 px-4 py-3 text-left hover:bg-amber-500/20 transition-colors cursor-pointer"
              >
                <div>
                  <div className="text-xs font-semibold text-amber-300">Torneio em andamento</div>
                  <div className="text-sm text-white font-medium mt-0.5">
                    Fase atual: {activeCup.currentRound === 'QF' ? 'Quartas de Final' : activeCup.currentRound === 'SF' ? 'Semifinal' : 'Grande Final'}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4 text-amber-300" />
              </button>
            )}
          </div>
        </div>
      </main>

      {/* Quiet Footer */}
      <footer className="relative z-10 px-8 py-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-400">
        <span>16 Clubes · Brasileirão, Premier League e Europa</span>
        <span>Compatível com Teclado e Controle (Gamepad)</span>
      </footer>
    </div>
  );
};
