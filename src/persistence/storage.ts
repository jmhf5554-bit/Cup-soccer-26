import { CupState, SettingsData } from '../types/game';

const SETTINGS_KEY = 'lendas_arena_settings_v1';
const CUP_KEY = 'lendas_arena_cup_v1';

export const DEFAULT_SETTINGS: SettingsData = {
  musicVolume: 0.45,
  sfxVolume: 0.8,
  crowdVolume: 0.45,
  graphicsQuality: 'high',
  cameraShake: true,
  showControlsHelp: true,
  defaultDifficulty: 'normal',
  defaultStadium: 'day',
};

export function loadSettings(): SettingsData {
  try {
    const raw = window.localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<SettingsData>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings: SettingsData): void {
  try {
    window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch (err) {
    console.warn('Falha ao salvar configurações no armazenamento local:', err);
  }
}

export function loadCupState(): CupState | null {
  try {
    const raw = window.localStorage.getItem(CUP_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as CupState;
    if (!parsed || !Array.isArray(parsed.matches) || parsed.matches.length !== 7) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveCupState(cup: CupState): void {
  try {
    window.localStorage.setItem(CUP_KEY, JSON.stringify(cup));
  } catch (err) {
    console.warn('Falha ao salvar progresso da Copa no armazenamento local:', err);
  }
}

export function clearCupState(): void {
  try {
    window.localStorage.removeItem(CUP_KEY);
  } catch (err) {
    console.warn('Falha ao limpar Copa:', err);
  }
}
