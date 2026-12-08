import React from 'react';
import { X, Keyboard, Gamepad2 } from 'lucide-react';

interface ControlsModalProps {
  onClose: () => void;
}

const KEYBOARD_ROWS = [
  { key: 'W A S D', action: 'Mover atleta em 8 direções (ou mirar nos pênaltis)' },
  { key: 'Shift', action: 'Arrancar / correr (consome fôlego)' },
  { key: 'J', action: 'Passe rasteiro direcionado / reposição curta' },
  { key: 'U', action: 'Passe em profundidade à frente do companheiro' },
  { key: 'I', action: 'Lançamento alto com curva e quique' },
  { key: 'K (Segurar)', action: 'Carregar chute · Solte na zona verde para precisão máxima' },
  { key: 'L', action: 'Desarme em pé (parado) ou Carrinho (em arrancada)' },
  { key: 'Q', action: 'Alternar atleta para o mais próximo da jogada' },
  { key: 'Esc', action: 'Pausar / retomar partida' },
];

const GAMEPAD_ROWS = [
  { key: 'Analógico Esq.', action: 'Movimentação 360° e mira' },
  { key: 'RT / RB', action: 'Arrancar / correr' },
  { key: 'A / Cruz', action: 'Passe rasteiro' },
  { key: 'Y / Triângulo', action: 'Passe em profundidade' },
  { key: 'B / Círculo', action: 'Lançamento alto' },
  { key: 'X / Quadrado', action: 'Chute carregado' },
  { key: 'LT / LB', action: 'Desarme ou Carrinho / Trocar jogador (LB)' },
];

export const ControlsModal: React.FC<ControlsModalProps> = ({ onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-slate-900 border border-white/12 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <Keyboard className="w-5 h-5 text-emerald-400" />
            <h2 className="font-display text-2xl font-bold text-white">Controles e Regras 7v7</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar controles"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-6 max-h-[76vh] overflow-y-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400 tracking-wide">
                <Keyboard className="w-4 h-4" />
                <span>Teclado</span>
              </div>
              <div className="space-y-1.5">
                {KEYBOARD_ROWS.map((row) => (
                  <div
                    key={row.key}
                    className="flex items-start justify-between gap-3 rounded-lg bg-slate-950/60 border border-white/5 px-3 py-2 text-xs"
                  >
                    <kbd className="font-mono-num font-bold text-amber-300 shrink-0">{row.key}</kbd>
                    <span className="text-slate-300 text-right leading-snug">{row.action}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-sky-400 tracking-wide">
                  <Gamepad2 className="w-4 h-4" />
                  <span>Controle (Gamepad)</span>
                </div>
                <div className="space-y-1.5">
                  {GAMEPAD_ROWS.map((row) => (
                    <div
                      key={row.key}
                      className="flex items-start justify-between gap-3 rounded-lg bg-slate-950/60 border border-white/5 px-3 py-2 text-xs"
                    >
                      <kbd className="font-mono-num font-bold text-sky-300 shrink-0">{row.key}</kbd>
                      <span className="text-slate-300 text-right leading-snug">{row.action}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/70 border border-white/10 p-4 space-y-1.5 text-xs text-slate-300 leading-relaxed">
                <div className="font-semibold text-white">Regras do Formato 7v7</div>
                <p>Sem impedimento para ritmo arcade dinâmico. Laterais, escanteios, tiros de meta, faltas e pênaltis seguem a posição real da bola. Na Copa, empates vão para disputa de pênaltis jogável.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex justify-end px-6 py-4 bg-slate-950/60 border-t border-white/10">
          <button
            type="button"
            onClick={onClose}
            className="px-6 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors cursor-pointer"
          >
            Entendi
          </button>
        </div>
      </div>
    </div>
  );
};
