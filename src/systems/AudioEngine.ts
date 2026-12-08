import { SettingsData } from '../types/game';

export type SoundId =
  | 'kick'
  | 'pass'
  | 'post'
  | 'whistle_start'
  | 'whistle_end'
  | 'whistle_foul'
  | 'save'
  | 'goal_cheer'
  | 'crowd_ambient'
  | 'menu_click'
  | 'menu_music';

const SOUND_FILES: Record<SoundId, string> = {
  kick: '/assets/audio/kick.wav',
  pass: '/assets/audio/pass.wav',
  post: '/assets/audio/post.wav',
  whistle_start: '/assets/audio/whistle_start.wav',
  whistle_end: '/assets/audio/whistle_end.wav',
  whistle_foul: '/assets/audio/whistle_foul.wav',
  save: '/assets/audio/save.wav',
  goal_cheer: '/assets/audio/goal_cheer.wav',
  crowd_ambient: '/assets/audio/crowd_ambient.wav',
  menu_click: '/assets/audio/menu_click.wav',
  menu_music: '/assets/audio/menu_music.wav',
};

class AudioEngine {
  private ctx: AudioContext | null = null;
  private buffers = new Map<SoundId, AudioBuffer>();
  private loadingPromise: Promise<void> | null = null;

  private sfxGain: GainNode | null = null;
  private crowdGain: GainNode | null = null;
  private musicGain: GainNode | null = null;

  private crowdLoop: AudioBufferSourceNode | null = null;
  private musicLoop: AudioBufferSourceNode | null = null;
  private wantsMusic = false;
  private wantsCrowd = false;

  private volumes = {
    music: 0.45,
    sfx: 0.8,
    crowd: 0.45,
  };

  public applySettings(settings: SettingsData): void {
    this.volumes.music = settings.musicVolume;
    this.volumes.sfx = settings.sfxVolume;
    this.volumes.crowd = settings.crowdVolume;
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(settings.sfxVolume, this.ctx.currentTime, 0.03);
    }
    if (this.crowdGain && this.ctx) {
      this.crowdGain.gain.setTargetAtTime(settings.crowdVolume * 0.55, this.ctx.currentTime, 0.05);
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(settings.musicVolume * 0.65, this.ctx.currentTime, 0.05);
    }
  }

  public async unlockAndPreload(): Promise<void> {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
      this.sfxGain = this.ctx.createGain();
      this.crowdGain = this.ctx.createGain();
      this.musicGain = this.ctx.createGain();

      this.sfxGain.gain.value = this.volumes.sfx;
      this.crowdGain.gain.value = this.volumes.crowd * 0.55;
      this.musicGain.gain.value = this.volumes.music * 0.65;

      this.sfxGain.connect(this.ctx.destination);
      this.crowdGain.connect(this.ctx.destination);
      this.musicGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        // Ignore until user gesture
      }
    }
    if (!this.loadingPromise) {
      this.loadingPromise = this.preloadAll();
    }
    await this.loadingPromise;
    if (this.wantsMusic && !this.musicLoop) this.startMenuMusic();
    if (this.wantsCrowd && !this.crowdLoop) this.startCrowdAmbient();
  }

  private async preloadAll(): Promise<void> {
    if (!this.ctx) return;
    const entries = Object.entries(SOUND_FILES) as Array<[SoundId, string]>;
    await Promise.all(
      entries.map(async ([id, url]) => {
        try {
          const res = await fetch(url);
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          const arr = await res.arrayBuffer();
          const buf = await this.ctx!.decodeAudioData(arr);
          this.buffers.set(id, buf);
        } catch (err) {
          console.warn(`Aviso: falha ao carregar áudio ${url}:`, err);
        }
      }),
    );
  }

  public playSfx(id: SoundId, gainScale = 1.0, rate = 1.0): void {
    if (!this.ctx || !this.sfxGain || this.ctx.state !== 'running') return;
    const buf = this.buffers.get(id);
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate;
    const g = this.ctx.createGain();
    g.gain.value = gainScale;
    src.connect(g);
    g.connect(id === 'goal_cheer' && this.crowdGain ? this.crowdGain : this.sfxGain);
    src.start(0);
  }

  public startMenuMusic(): void {
    this.wantsMusic = true;
    this.stopCrowdAmbient();
    if (!this.ctx || !this.musicGain || this.ctx.state !== 'running') return;
    if (this.musicLoop) return;
    const buf = this.buffers.get('menu_music');
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.musicGain);
    src.start(0);
    this.musicLoop = src;
  }

  public stopMenuMusic(): void {
    this.wantsMusic = false;
    if (this.musicLoop) {
      try {
        this.musicLoop.stop();
      } catch {
        // Ignore
      }
      this.musicLoop.disconnect();
      this.musicLoop = null;
    }
  }

  public startCrowdAmbient(): void {
    this.wantsCrowd = true;
    this.stopMenuMusic();
    if (!this.ctx || !this.crowdGain || this.ctx.state !== 'running') return;
    if (this.crowdLoop) return;
    const buf = this.buffers.get('crowd_ambient');
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.crowdGain);
    src.start(0);
    this.crowdLoop = src;
  }

  public stopCrowdAmbient(): void {
    this.wantsCrowd = false;
    if (this.crowdLoop) {
      try {
        this.crowdLoop.stop();
      } catch {
        // Ignore
      }
      this.crowdLoop.disconnect();
      this.crowdLoop = null;
    }
  }
}

export const audioEngine = new AudioEngine();
