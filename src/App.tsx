import { useEffect, useState } from 'react';
import { CLUBS } from './data/clubs';
import { advanceCupAfterUserMatch } from './engine/CupManager';
import {
  clearCupState,
  loadCupState,
  loadSettings,
  saveCupState,
  saveSettings,
} from './persistence/storage';
import { audioEngine } from './systems/AudioEngine';
import { CupState, MatchConfig, SettingsData } from './types/game';
import { ControlsModal } from './ui/ControlsModal';
import { CupScreen } from './ui/CupScreen';
import { MainMenu } from './ui/MainMenu';
import { MatchSetup } from './ui/MatchSetup';
import { MatchView } from './ui/MatchView';
import { SettingsModal } from './ui/SettingsModal';

type Screen = 'menu' | 'quick_setup' | 'cup' | 'match';

export default function App() {
  const [screen, setScreen] = useState<Screen>('menu');
  const [settings, setSettings] = useState<SettingsData>(() => loadSettings());
  const [cup, setCup] = useState<CupState | null>(() => loadCupState());
  const [activeMatchConfig, setActiveMatchConfig] = useState<MatchConfig | null>(null);
  const [activeCupMatchId, setActiveCupMatchId] = useState<string | null>(null);

  const [showSettings, setShowSettings] = useState(false);
  const [showControls, setShowControls] = useState(false);

  useEffect(() => {
    audioEngine.applySettings(settings);
    saveSettings(settings);
  }, [settings]);

  useEffect(() => {
    if (screen !== 'match') {
      audioEngine.startMenuMusic();
    } else {
      audioEngine.stopMenuMusic();
    }
  }, [screen]);

  const handleInteractionUnlock = () => {
    void audioEngine.unlockAndPreload();
  };

  const clickSfx = () => {
    void audioEngine.unlockAndPreload();
    audioEngine.playSfx('menu_click', 0.85);
  };

  const startQuickMatch = (cfg: MatchConfig) => {
    clickSfx();
    setActiveCupMatchId(null);
    setActiveMatchConfig(cfg);
    setScreen('match');
  };

  const startTraining = () => {
    clickSfx();
    setActiveCupMatchId(null);
    setActiveMatchConfig({
      mode: 'training',
      homeClub: CLUBS[0], // Flamengo
      awayClub: CLUBS[6], // Man City
      homeFormation: '2-3-1',
      awayFormation: '3-2-1',
      difficulty: 'easy',
      halfDurationMinutes: 5,
      stadium: settings.defaultStadium,
      allowDraw: true,
    });
    setScreen('match');
  };

  const handleCreateCup = (newCup: CupState) => {
    clickSfx();
    setCup(newCup);
    saveCupState(newCup);
  };

  const handleResetCup = () => {
    clickSfx();
    clearCupState();
    setCup(null);
  };

  const handleStartCupMatch = (cfg: MatchConfig, matchNodeId: string) => {
    clickSfx();
    setActiveCupMatchId(matchNodeId);
    setActiveMatchConfig(cfg);
    setScreen('match');
  };

  const handleFinishCupMatch = (
    homeGoals: number,
    awayGoals: number,
    winnerSide: 'home' | 'away',
    penaltiesHome?: number,
    penaltiesAway?: number,
  ) => {
    if (!cup || !activeCupMatchId || !activeMatchConfig) {
      setScreen('cup');
      return;
    }
    const matchNode = cup.matches.find((m) => m.id === activeCupMatchId);
    if (!matchNode) {
      setScreen('cup');
      return;
    }
    const isUserNodeHome = matchNode.homeClubId === cup.userClubId;
    const nodeHomeGoals = isUserNodeHome ? homeGoals : awayGoals;
    const nodeAwayGoals = isUserNodeHome ? awayGoals : homeGoals;
    const nodePenHome = penaltiesHome !== undefined ? (isUserNodeHome ? penaltiesHome : penaltiesAway) : undefined;
    const nodePenAway = penaltiesAway !== undefined ? (isUserNodeHome ? penaltiesAway : penaltiesHome) : undefined;
    const winnerId = winnerSide === 'home' ? activeMatchConfig.homeClub.id : activeMatchConfig.awayClub.id;

    const nextCup = advanceCupAfterUserMatch(
      cup,
      activeCupMatchId,
      nodeHomeGoals,
      nodeAwayGoals,
      winnerId,
      nodePenHome,
      nodePenAway,
    );
    setCup(nextCup);
    saveCupState(nextCup);
    setActiveMatchConfig(null);
    setActiveCupMatchId(null);
    setScreen('cup');
  };

  return (
    <div onPointerDown={handleInteractionUnlock} className="min-h-screen bg-slate-950">
      {screen === 'menu' && (
        <MainMenu
          activeCup={cup}
          onQuickMatch={() => {
            clickSfx();
            setScreen('quick_setup');
          }}
          onCupMode={() => {
            clickSfx();
            setScreen('cup');
          }}
          onTraining={startTraining}
          onOpenSettings={() => {
            clickSfx();
            setShowSettings(true);
          }}
          onOpenControls={() => {
            clickSfx();
            setShowControls(true);
          }}
        />
      )}

      {screen === 'quick_setup' && (
        <MatchSetup
          settings={settings}
          onBack={() => {
            clickSfx();
            setScreen('menu');
          }}
          onStartMatch={startQuickMatch}
        />
      )}

      {screen === 'cup' && (
        <CupScreen
          cup={cup}
          settings={settings}
          onCreateCup={handleCreateCup}
          onResetCup={handleResetCup}
          onStartCupMatch={handleStartCupMatch}
          onBack={() => {
            clickSfx();
            setScreen('menu');
          }}
        />
      )}

      {screen === 'match' && activeMatchConfig && (
        <MatchView
          config={activeMatchConfig}
          settings={settings}
          onOpenSettings={() => {
            clickSfx();
            setShowSettings(true);
          }}
          onOpenControls={() => {
            clickSfx();
            setShowControls(true);
          }}
          onExitToMenu={() => {
            clickSfx();
            setActiveMatchConfig(null);
            setScreen(activeCupMatchId ? 'cup' : 'menu');
          }}
          onFinishCupMatch={activeCupMatchId ? handleFinishCupMatch : undefined}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          onChange={setSettings}
          onClose={() => {
            clickSfx();
            setShowSettings(false);
          }}
        />
      )}

      {showControls && (
        <ControlsModal
          onClose={() => {
            clickSfx();
            setShowControls(false);
          }}
        />
      )}
    </div>
  );
}
