import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Settings,
  LogOut,
} from 'lucide-react';
import { FIXED_DT } from '../core/PitchConstants';
import { MatchEngine } from '../engine/MatchEngine';
import { PixiMatchRenderer } from '../render/PixiMatchRenderer';
import { audioEngine } from '../systems/AudioEngine';
import { InputManager } from '../systems/InputManager';
import {
  MatchConfig,
  MatchEvent,
  MatchHUDState,
  SettingsData,
} from '../types/game';
import { ClubBadge } from './ClubBadge';

interface MatchViewProps {
  config: MatchConfig;
  settings: SettingsData;
  onOpenSettings: () => void;
  onOpenControls: () => void;
  onExitToMenu: () => void;
  onFinishCupMatch?: (
    homeGoals: number,
    awayGoals: number,
    winnerSide: 'home' | 'away',
    penaltiesHome?: number,
    penaltiesAway?: number,
  ) => void;
}

export const MatchView: React.FC<MatchViewProps> = ({
  config,
  settings,
  onOpenSettings,
  onOpenControls,
  onExitToMenu,
  onFinishCupMatch,
}) => {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<MatchEngine | null>(null);
  const rendererRef = useRef<PixiMatchRenderer | null>(null);
  const inputRef = useRef<InputManager | null>(null);

  const [hud, setHud] = useState<MatchHUDState | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmRestart, setConfirmRestart] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [matchKey, setMatchKey] = useState(0);
  const cupReportedRef = useRef(false);

  useEffect(() => {
    pausedRef.current = paused;
    if (paused) {
      inputRef.current?.resetAll();
    }
  }, [paused]);

  useEffect(() => {
    rendererRef.current?.setSettings(settings.cameraShake, settings.graphicsQuality === 'high');
  }, [settings.cameraShake, settings.graphicsQuality]);

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    let cancelled = false;
    let rafId = 0;
    cupReportedRef.current = false;
    setLoadError(null);
    setPaused(false);
    pausedRef.current = false;

    const engine = new MatchEngine(config);
    engineRef.current = engine;
    setHud(engine.getHUDState());

    const input = new InputManager();
    inputRef.current = input;
    input.attach(() => {
      setConfirmExit(false);
      setConfirmRestart(false);
      setPaused((prev) => !prev);
    });

    const renderer = new PixiMatchRenderer(
      config,
      settings.cameraShake,
      settings.graphicsQuality === 'high',
    );
    rendererRef.current = renderer;

    const dispatchAudioEvents = (events: MatchEvent[]) => {
      for (const ev of events) {
        switch (ev.type) {
          case 'SHOT':
            audioEngine.playSfx('kick', 0.9);
            break;
          case 'PASS':
            audioEngine.playSfx('pass', 0.72);
            break;
          case 'POST_HIT':
            audioEngine.playSfx('post', 0.95);
            break;
          case 'SAVE':
            audioEngine.playSfx('save', 0.9);
            break;
          case 'GOAL':
            audioEngine.playSfx('goal_cheer', 1.0);
            break;
          case 'KICKOFF':
          case 'HALF_TIME':
            audioEngine.playSfx('whistle_start', 0.85);
            break;
          case 'FULL_TIME':
            audioEngine.playSfx('whistle_end', 0.95);
            break;
          case 'FOUL':
          case 'PENALTY_AWARDED':
            audioEngine.playSfx('whistle_foul', 0.9);
            break;
        }
      }
    };

    (async () => {
      try {
        await audioEngine.unlockAndPreload();
        await renderer.mount(host, engine);
        if (cancelled) return;

        audioEngine.startCrowdAmbient();

        let lastTime = performance.now();
        let accumulator = 0;
        let hudSyncAcc = 0;

        const loop = (now: number) => {
          if (cancelled) return;
          const rawDt = Math.min((now - lastTime) / 1000, 0.05);
          lastTime = now;

          let latestCharge = 0;
          let latestSweet = false;

          if (!pausedRef.current) {
            accumulator += rawDt;
            while (accumulator >= FIXED_DT) {
              const inp = input.step(FIXED_DT);
              latestCharge = inp.shootHeld ? inp.shootCharge : 0;
              latestSweet = inp.shootHeld && inp.sweetSpot;

              engine.step(inp, FIXED_DT);
              input.consumePass();
              input.consumeThrough();
              input.consumeLoft();
              input.consumeTackle();
              input.consumeSwitch();

              const events = engine.drainEvents();
              if (events.length > 0) {
                renderer.handleEvents(events);
                dispatchAudioEvents(events);
              }
              accumulator -= FIXED_DT;
            }
          }

          renderer.render(engine, pausedRef.current ? 0 : rawDt, latestCharge, latestSweet);

          hudSyncAcc += rawDt;
          if (hudSyncAcc >= 0.05) {
            hudSyncAcc = 0;
            setHud(engine.getHUDState());
          }

          rafId = requestAnimationFrame(loop);
        };

        rafId = requestAnimationFrame(loop);
      } catch (err) {
        console.error('Erro ao inicializar partida WebGL/Assets:', err);
        if (!cancelled) {
          setLoadError((err as Error)?.message ?? 'Erro inesperado ao carregar recursos da partida.');
        }
      }
    })();

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
      input.detach();
      renderer.destroy();
      audioEngine.stopCrowdAmbient();
      while (host.firstChild) {
        host.removeChild(host.firstChild);
      }
    };
  }, [config, matchKey]);

  const handleRestartMatch = () => {
    setConfirmRestart(false);
    setConfirmExit(false);
    setPaused(false);
    setMatchKey((k) => k + 1);
  };

  const handleStartSecondHalf = () => {
    engineRef.current?.startSecondHalf();
    if (engineRef.current) {
      setHud(engineRef.current.getHUDState());
    }
  };

  const handleFinishCup = () => {
    if (!hud || !onFinishCupMatch || cupReportedRef.current) return;
    cupReportedRef.current = true;
    let winnerSide: 'home' | 'away' = hud.homeScore >= hud.awayScore ? 'home' : 'away';
    let penH: number | undefined;
    let penA: number | undefined;
    if (hud.shootout && hud.shootout.winnerSide) {
      winnerSide = hud.shootout.winnerSide;
      penH = hud.shootout.homeScore;
      penA = hud.shootout.awayScore;
    }
    onFinishCupMatch(hud.homeScore, hud.awayScore, winnerSide, penH, penA);
  };

  if (loadError) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-2xl bg-slate-900 border border-rose-500/40 p-6 space-y-4 text-center">
          <AlertTriangle className="w-10 h-10 text-rose-400 mx-auto" />
          <h2 className="font-display text-2xl font-bold text-white">Falha ao Iniciar Partida</h2>
          <p className="text-sm text-slate-300 leading-relaxed">{loadError}</p>
          <div className="flex gap-3 justify-center pt-2">
            <button
              type="button"
              onClick={handleRestartMatch}
              className="px-4 py-2 rounded-lg bg-emerald-500 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              Tentar Novamente
            </button>
            <button
              type="button"
              onClick={onExitToMenu}
              className="px-4 py-2 rounded-lg bg-slate-800 text-slate-200 text-sm cursor-pointer"
            >
              Voltar ao Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="relative w-screen h-screen overflow-hidden bg-slate-950 select-none"
      onMouseDown={() => audioEngine.unlockAndPreload()}
    >
      {/* PixiJS WebGL Viewport Host */}
      <div ref={canvasHostRef} className="absolute inset-0 w-full h-full" />

      {/* ================= HUD OVERLAYS ================= */}
      {hud && (
        <>
          {/* Top-Center Broadcast Scoreboard */}
          <div className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center">
            <div className="flex items-center rounded-lg bg-slate-950/90 border border-white/15 shadow-xl overflow-hidden backdrop-blur-sm">
              <div
                className="w-1.5 self-stretch"
                style={{ backgroundColor: config.homeClub.primaryColor }}
              />
              <div className="flex items-center gap-2 px-3 py-1.5">
                <ClubBadge club={config.homeClub} size={24} />
                <span className="font-display text-lg font-extrabold tracking-wide text-white">
                  {config.homeClub.shortName}
                </span>
              </div>

              <div className="bg-amber-400 text-slate-950 font-mono-num font-extrabold text-xl px-3.5 py-1 flex items-center gap-2">
                <span>{hud.homeScore}</span>
                <span className="text-slate-800">-</span>
                <span>{hud.awayScore}</span>
              </div>

              <div className="flex items-center gap-2 px-3 py-1.5">
                <span className="font-display text-lg font-extrabold tracking-wide text-white">
                  {config.awayClub.shortName}
                </span>
                <ClubBadge club={config.awayClub} size={24} />
              </div>
              <div
                className="w-1.5 self-stretch"
                style={{ backgroundColor: config.awayClub.primaryColor }}
              />
            </div>

            <div className="mt-0.5 px-3 py-0.5 rounded-b-md bg-slate-950/88 border-x border-b border-white/10 text-[11px] font-bold tracking-wider text-slate-200 font-mono-num">
              {config.mode === 'training' ? (
                'TREINO LIVRE'
              ) : hud.phase === 'PENALTY_SHOOTOUT' ? (
                <span className="text-amber-300">DISPUTA DE PÊNALTIS</span>
              ) : (
                <>
                  {hud.half}º TEMPO <span className="text-amber-300">{hud.displayMinute}&apos;</span>
                </>
              )}
            </div>
          </div>

          {/* Top-Right Controls / Pause Buttons */}
          <div className="absolute top-3 right-4 z-20 flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setPaused(true);
                onOpenControls();
              }}
              aria-label="Controles"
              className="p-2 rounded-lg bg-slate-950/80 border border-white/15 text-slate-200 hover:text-white hover:bg-slate-900 transition-colors cursor-pointer"
            >
              <HelpCircle className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              aria-label="Pausar"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-slate-950/80 border border-white/15 text-xs font-semibold text-slate-200 hover:text-white hover:bg-slate-900 transition-colors cursor-pointer"
            >
              <Pause className="w-3.5 h-3.5" />
              <span>Esc</span>
            </button>
          </div>

          {/* Top-Left: Training Objectives OR Compact Controls Strip */}
          {config.mode === 'training' && hud.trainingObjectives ? (
            <div className="pointer-events-none absolute top-3 left-4 z-20 w-64 rounded-xl bg-slate-950/85 border border-white/12 p-3.5 space-y-2 backdrop-blur-sm">
              <div className="text-xs font-bold text-emerald-400 tracking-wide">
                Objetivos do Treino
              </div>
              {hud.trainingObjectives.map((obj) => (
                <div key={obj.id} className="flex items-start justify-between gap-2 text-xs">
                  <div className="flex items-start gap-1.5">
                    <CheckCircle2
                      className={`w-3.5 h-3.5 mt-0.5 shrink-0 ${
                        obj.completed ? 'text-emerald-400' : 'text-slate-600'
                      }`}
                    />
                    <div>
                      <div className={obj.completed ? 'text-emerald-300 font-semibold' : 'text-slate-200'}>
                        {obj.title}
                      </div>
                      <div className="text-[11px] text-slate-400">{obj.description}</div>
                    </div>
                  </div>
                  <span className="font-mono-num text-[11px] text-slate-300 shrink-0">
                    {obj.progress}/{obj.target}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            settings.showControlsHelp && (
              <div className="pointer-events-none hidden lg:flex absolute top-3 left-4 z-20 items-center gap-2.5 rounded-lg bg-slate-950/75 border border-white/10 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-sm">
                <span><strong className="text-amber-300">WASD</strong> Mover</span>
                <span>·</span>
                <span><strong className="text-amber-300">Shift</strong> Correr</span>
                <span>·</span>
                <span><strong className="text-emerald-300">J/U/I</strong> Passes</span>
                <span>·</span>
                <span><strong className="text-rose-300">K</strong> Chute</span>
                <span>·</span>
                <span><strong className="text-sky-300">L</strong> Desarme</span>
                <span>·</span>
                <span><strong className="text-amber-300">Q</strong> Trocar</span>
              </div>
            )
          )}

          {/* Broadcast Event Banner */}
          {hud.bannerText && (
            <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-20 text-center">
              <div className="px-6 py-2 rounded-xl bg-slate-950/90 border border-amber-400/40 shadow-2xl backdrop-blur-sm">
                <div className="font-display text-2xl sm:text-3xl font-extrabold tracking-wide text-amber-300">
                  {hud.bannerText}
                </div>
                {hud.bannerSubtext && (
                  <div className="text-xs font-medium text-slate-200 mt-0.5">{hud.bannerSubtext}</div>
                )}
              </div>
            </div>
          )}

          {/* Penalty Shootout HUD */}
          {hud.phase === 'PENALTY_SHOOTOUT' && hud.shootout && (
            <div className="pointer-events-none absolute top-20 left-1/2 -translate-x-1/2 z-20 rounded-xl bg-slate-950/90 border border-white/15 px-5 py-3 text-center space-y-2 backdrop-blur-sm">
              <div className="text-xs font-semibold text-amber-300">
                {hud.shootout.turnSide === 'home'
                  ? 'Sua cobrança: Mire com W/S e pressione K para bater'
                  : 'Defenda! Mova o goleiro com W/S e pressione L para saltar'}
              </div>
              <div className="flex items-center justify-center gap-6 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="font-bold text-white">{config.homeClub.shortName}</span>
                  {hud.shootout.homeResults.map((r, i) => (
                    <span
                      key={i}
                      className={`w-3 h-3 rounded-full ${r === 'goal' ? 'bg-emerald-400' : 'bg-rose-500'}`}
                    />
                  ))}
                </div>
                <span className="font-mono-num font-bold text-amber-300">
                  {hud.shootout.homeScore} × {hud.shootout.awayScore}
                </span>
                <div className="flex items-center gap-1.5">
                  {hud.shootout.awayResults.map((r, i) => (
                    <span
                      key={i}
                      className={`w-3 h-3 rounded-full ${r === 'goal' ? 'bg-emerald-400' : 'bg-rose-500'}`}
                    />
                  ))}
                  <span className="font-bold text-white">{config.awayClub.shortName}</span>
                </div>
              </div>
            </div>
          )}

          {/* Bottom-Left Selected Player & Shot Charge Card */}
          {hud.selectedPlayer && (
            <div className="pointer-events-none absolute bottom-4 left-4 z-20 w-56 rounded-xl bg-slate-950/88 border border-white/12 p-3 space-y-2 backdrop-blur-sm">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono-num text-sm font-extrabold text-amber-300">
                    #{hud.selectedPlayer.number}
                  </span>
                  <span className="font-semibold text-sm text-white truncate">
                    {hud.selectedPlayer.name}
                  </span>
                </div>
                <span className="text-[11px] font-medium text-slate-400">
                  {hud.selectedPlayer.role}
                </span>
              </div>

              {/* Stamina Bar */}
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>Fôlego</span>
                  <span className="font-mono-num">{hud.selectedPlayer.stamina}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full transition-all duration-75 ${
                      hud.selectedPlayer.stamina > 35 ? 'bg-emerald-400' : 'bg-amber-400'
                    }`}
                    style={{ width: `${hud.selectedPlayer.stamina}%` }}
                  />
                </div>
              </div>

              {/* Kick Charge Meter (visible when holding K) */}
              {hud.shootCharge > 0.04 && (
                <div className="space-y-1 pt-0.5">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-slate-300">Força do Chute</span>
                    {hud.sweetSpotActive && (
                      <span className="text-emerald-400 font-bold">PRECISÃO!</span>
                    )}
                  </div>
                  <div className="relative h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                    {/* Sweet spot marker 68%..87% */}
                    <div
                      className="absolute top-0 bottom-0 bg-emerald-500/35"
                      style={{ left: '68%', width: '19%' }}
                    />
                    <div
                      className={`h-full ${
                        hud.sweetSpotActive
                          ? 'bg-emerald-400'
                          : hud.shootCharge > 0.88
                            ? 'bg-rose-500'
                            : 'bg-amber-400'
                      }`}
                      style={{ width: `${Math.round(hud.shootCharge * 100)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Bottom-Center SVG Pitch Minimap */}
          <div className="pointer-events-none absolute bottom-3 left-1/2 -translate-x-1/2 z-20 rounded-lg bg-emerald-950/90 border border-white/20 p-1 shadow-xl">
            <svg width="168" height="100" viewBox="0 0 168 100" className="block">
              <rect x="2" y="2" width="164" height="96" rx="3" fill="#14532d" stroke="rgba(255,255,255,0.45)" strokeWidth="1.2" />
              <line x1="84" y1="2" x2="84" y2="98" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
              <circle cx="84" cy="50" r="14" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
              <rect x="2" y="26" width="22" height="48" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
              <rect x="144" y="26" width="22" height="48" fill="none" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />

              {hud.minimapPlayers.map((mp) => {
                const cx = 4 + mp.xNorm * 160;
                const cy = 4 + mp.yNorm * 92;
                const col = mp.isGk
                  ? '#f59e0b'
                  : mp.side === 'home'
                    ? config.homeClub.primaryColor
                    : config.awayClub.primaryColor;
                return (
                  <g key={mp.id}>
                    {mp.isSelected && (
                      <circle cx={cx} cy={cy} r="5.2" fill="none" stroke="#facc15" strokeWidth="1.2" />
                    )}
                    <circle cx={cx} cy={cy} r="3" fill={col} stroke="#0f172a" strokeWidth="0.8" />
                  </g>
                );
              })}

              <circle
                cx={4 + hud.minimapBall.xNorm * 160}
                cy={4 + hud.minimapBall.yNorm * 92}
                r="2.6"
                fill="#ffffff"
                stroke="#0f172a"
                strokeWidth="0.8"
              />
            </svg>
          </div>
        </>
      )}

      {/* ================= PAUSE MODAL ================= */}
      {paused && hud?.phase !== 'HALFTIME' && hud?.phase !== 'FULLTIME' && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl bg-slate-900 border border-white/12 p-6 space-y-4 shadow-2xl">
            <h2 className="font-display text-3xl font-extrabold text-white text-center">
              Jogo Pausado
            </h2>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setPaused(false)}
                className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Continuar</span>
              </button>

              {confirmRestart ? (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleRestartMatch}
                    className="flex-1 py-2.5 rounded-xl bg-amber-400 text-slate-950 font-bold text-xs cursor-pointer"
                  >
                    Confirmar Reinício
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmRestart(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                  >
                    Não
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmRestart(true)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Reiniciar Partida</span>
                </button>
              )}

              <button
                type="button"
                onClick={onOpenSettings}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm cursor-pointer"
              >
                <Settings className="w-4 h-4" />
                <span>Configurações</span>
              </button>

              <button
                type="button"
                onClick={onOpenControls}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium text-sm cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
                <span>Controles</span>
              </button>

              {confirmExit ? (
                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={onExitToMenu}
                    className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold text-xs cursor-pointer"
                  >
                    Confirmar Saída
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmExit(false)}
                    className="px-4 py-2.5 rounded-xl bg-slate-800 text-slate-300 text-xs cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmExit(true)}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-xl bg-slate-950 border border-white/10 hover:border-rose-500/40 text-rose-300 font-medium text-sm cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Voltar ao Menu</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ================= HALFTIME & FULLTIME RESULT MODAL ================= */}
      {hud && (hud.phase === 'HALFTIME' || hud.phase === 'FULLTIME') && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/82 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-white/12 p-6 space-y-5 shadow-2xl">
            <div className="text-center space-y-1">
              <div className="text-xs font-semibold text-emerald-400 tracking-wide">
                {hud.phase === 'HALFTIME' ? 'Intervalo · Fim do 1º Tempo' : 'Placar Final'}
              </div>
              <div className="flex items-center justify-center gap-5 pt-2">
                <div className="flex items-center gap-3">
                  <ClubBadge club={config.homeClub} size={46} />
                  <span className="font-display text-2xl font-bold text-white">{config.homeClub.name}</span>
                </div>
                <div className="font-mono-num text-4xl font-extrabold text-amber-300 px-3">
                  {hud.homeScore} – {hud.awayScore}
                </div>
                <div className="flex items-center gap-3">
                  <span className="font-display text-2xl font-bold text-white">{config.awayClub.name}</span>
                  <ClubBadge club={config.awayClub} size={46} />
                </div>
              </div>
              {hud.shootout && hud.shootout.winnerSide && (
                <div className="text-xs font-semibold text-amber-300 pt-1">
                  Pênaltis: {config.homeClub.shortName} {hud.shootout.homeScore} × {hud.shootout.awayScore}{' '}
                  {config.awayClub.shortName}
                </div>
              )}
            </div>

            {/* Goal Log */}
            {hud.goalLog.length > 0 && (
              <div className="rounded-xl bg-slate-950/60 border border-white/8 px-4 py-2.5 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-300">
                {hud.goalLog.map((g, idx) => (
                  <span key={idx}>
                    <strong className={g.side === 'home' ? 'text-emerald-400' : 'text-sky-400'}>
                      {g.side === 'home' ? config.homeClub.shortName : config.awayClub.shortName}
                    </strong>{' '}
                    {g.scorerName} ({g.minute}&apos;)
                  </span>
                ))}
              </div>
            )}

            {/* Real Match Stats */}
            <div className="space-y-2.5 rounded-xl bg-slate-950/60 border border-white/8 p-4 text-xs">
              <StatRow label="Posse de Bola" left={`${hud.stats.homePossessionPct}%`} right={`${hud.stats.awayPossessionPct}%`} />
              <StatRow label="Finalizações" left={hud.stats.home.shots} right={hud.stats.away.shots} />
              <StatRow label="Chutes no Alvo" left={hud.stats.home.shotsOnTarget} right={hud.stats.away.shotsOnTarget} />
              <StatRow label="Defesas do Goleiro" left={hud.stats.home.saves} right={hud.stats.away.saves} />
              <StatRow label="Faltas Cometidas" left={hud.stats.home.fouls} right={hud.stats.away.fouls} />
            </div>

            {/* Actions */}
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              {hud.phase === 'HALFTIME' ? (
                <button
                  type="button"
                  onClick={handleStartSecondHalf}
                  className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  Iniciar 2º Tempo (Trocar Lados)
                </button>
              ) : config.mode === 'cup' && onFinishCupMatch ? (
                <button
                  type="button"
                  onClick={handleFinishCup}
                  className="flex-1 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-sm cursor-pointer"
                >
                  Avançar na Copa
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={handleRestartMatch}
                    className="flex-1 py-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-bold text-sm cursor-pointer"
                  >
                    Revanche
                  </button>
                  <button
                    type="button"
                    onClick={onExitToMenu}
                    className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm cursor-pointer"
                  >
                    Menu Principal
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const StatRow: React.FC<{ label: string; left: string | number; right: string | number }> = ({
  label,
  left,
  right,
}) => (
  <div className="flex items-center justify-between py-1 border-b border-white/5 last:border-b-0">
    <span className="font-mono-num font-bold text-emerald-300 w-14 text-left">{left}</span>
    <span className="text-slate-400 text-center flex-1">{label}</span>
    <span className="font-mono-num font-bold text-sky-300 w-14 text-right">{right}</span>
  </div>
);
