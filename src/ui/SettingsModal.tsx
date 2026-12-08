import React from 'react';
import { X, Maximize2, Volume2 } from 'lucide-react';
import { Difficulty, SettingsData, StadiumLighting } from '../types/game';

interface SettingsModalProps {
  settings: SettingsData;
  onChange: (next: SettingsData) => void;
  onClose: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ settings, onChange, onClose }) => {
  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignored if iframe disallows fullscreen
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-lg rounded-2xl bg-slate-900 border border-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Volume2 className="w-5 h-5 text-emerald-400" />
            <h2 className="font-display text-2xl font-bold text-white">Configurações</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar configurações"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5 max-h-[75vh] overflow-y-auto">
          {/* Volumes */}
          <div className="space-y-3.5">
            <h3 className="text-xs font-semibold text-slate-400 tracking-wide">Áudio</h3>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-slate-200">Música do Menu</span>
                <span className="font-mono-num text-emerald-400">{Math.round(settings.musicVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.musicVolume}
                onChange={(e) => onChange({ ...settings, musicVolume: Number(e.target.value) })}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-slate-200">Efeitos (Chutes, Apito, Defesas)</span>
                <span className="font-mono-num text-emerald-400">{Math.round(settings.sfxVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.sfxVolume}
                onChange={(e) => onChange({ ...settings, sfxVolume: Number(e.target.value) })}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </label>

            <label className="block space-y-1.5">
              <div className="flex justify-between text-sm">
                <span className="text-slate-200">Torcida e Estádio</span>
                <span className="font-mono-num text-emerald-400">{Math.round(settings.crowdVolume * 100)}%</span>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.crowdVolume}
                onChange={(e) => onChange({ ...settings, crowdVolume: Number(e.target.value) })}
                className="w-full accent-emerald-500 cursor-pointer"
              />
            </label>
          </div>

          <hr className="border-white/10" />

          {/* Visuals & Preferences */}
          <div className="space-y-4">
            <h3 className="text-xs font-semibold text-slate-400 tracking-wide">Gráficos e Jogabilidade</h3>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-200">Qualidade Gráfica</span>
              <div className="flex gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                {(['balanced', 'high'] as const).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => onChange({ ...settings, graphicsQuality: q })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      settings.graphicsQuality === q
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {q === 'high' ? 'Alta' : 'Equilibrada'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-200">Dificuldade Padrão</span>
              <div className="flex gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                {(['easy', 'normal', 'hard'] as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => onChange({ ...settings, defaultDifficulty: d })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      settings.defaultDifficulty === d
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {d === 'easy' ? 'Fácil' : d === 'normal' ? 'Normal' : 'Difícil'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-4">
              <span className="text-sm text-slate-200">Estádio Padrão</span>
              <div className="flex gap-1 p-1 rounded-lg bg-slate-950 border border-white/10">
                {(['day', 'night'] as StadiumLighting[]).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => onChange({ ...settings, defaultStadium: s })}
                    className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                      settings.defaultStadium === s
                        ? 'bg-emerald-500 text-slate-950 font-semibold'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    {s === 'day' ? 'Dia' : 'Noite'}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between cursor-pointer py-1">
              <span className="text-sm text-slate-200">Tremor sutil de câmera (gols e trave)</span>
              <input
                type="checkbox"
                checked={settings.cameraShake}
                onChange={(e) => onChange({ ...settings, cameraShake: e.target.checked })}
                className="w-4 h-4 accent-emerald-500 cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between cursor-pointer py-1">
              <span className="text-sm text-slate-200">Mostrar ajuda de controles em campo</span>
              <input
                type="checkbox"
                checked={settings.showControlsHelp}
                onChange={(e) => onChange({ ...settings, showControlsHelp: e.target.checked })}
                className="w-4 h-4 accent-emerald-500 cursor-pointer"
              />
            </label>
          </div>
        </div>

        <div className="flex items-center justify-between px-6 py-4 bg-slate-950/60 border-t border-white/10">
          <button
            type="button"
            onClick={toggleFullscreen}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-sm text-slate-200 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Maximize2 className="w-4 h-4" />
            <span>Tela Cheia</span>
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            Concluir
          </button>
        </div>
      </div>
    </div>
  );
};
