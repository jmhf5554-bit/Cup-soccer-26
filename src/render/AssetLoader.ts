import { Assets, Rectangle, Texture } from 'pixi.js';
import { CLUBS } from '../data/clubs';

export interface LoadedGameTextures {
  pitchDay: Texture;
  pitchNight: Texture;
  pitchLines: Texture;
  stadiumStands: Texture;
  cornerFlag: Texture;
  playerShadow: Texture;
  ballShadow: Texture;
  selectionRing: Texture;
  targetRing: Texture;
  dustTuft: Texture;
  kickFlash: Texture;
  ballTrail: Texture;
  confettiFrames: Texture[];
  ballFrames: Texture[];
  goalLeftFrames: Texture[];
  goalRightFrames: Texture[];
  headFrames: Texture[];
  kitFrames: Map<string, Texture[]>; // 24 frames (6x4) per clubId and gk_*
}

let cachedTextures: LoadedGameTextures | null = null;
let loadingPromise: Promise<LoadedGameTextures> | null = null;

function sliceGrid(base: Texture, cols: number, rows: number, frameW: number, frameH: number): Texture[] {
  const out: Texture[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      out.push(
        new Texture({
          source: base.source,
          frame: new Rectangle(c * frameW, r * frameH, frameW, frameH),
        }),
      );
    }
  }
  return out;
}

export async function loadMatchTextures(): Promise<LoadedGameTextures> {
  if (cachedTextures) return cachedTextures;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    const gkIds = ['gk_orange', 'gk_lime', 'gk_purple', 'gk_cyan'];
    const urls: Record<string, string> = {
      pitchDay: '/assets/pitch/pitch_turf_day.jpg',
      pitchNight: '/assets/pitch/pitch_turf_night.jpg',
      pitchLines: '/assets/pitch/pitch_lines.png',
      stadiumStands: '/assets/pitch/stadium_crowd_stands.jpg',
      cornerFlag: '/assets/pitch/corner_flag.png',
      playerShadow: '/assets/pitch/player_shadow.png',
      ballShadow: '/assets/pitch/ball_shadow.png',
      selectionRing: '/assets/ui/selection_ring.png',
      targetRing: '/assets/ui/target_ring.png',
      dustTuft: '/assets/effects/dust_tuft.png',
      kickFlash: '/assets/effects/kick_flash.png',
      ballTrail: '/assets/effects/ball_trail.png',
      confetti: '/assets/effects/confetti.png',
      ballSheet: '/assets/pitch/ball_spritesheet.png',
      goalLeftSheet: '/assets/pitch/goal_left_sheet.png',
      goalRightSheet: '/assets/pitch/goal_right_sheet.png',
      headsSheet: '/assets/players/heads_sheet.png',
    };

    for (const club of CLUBS) {
      urls[`kit_${club.id}`] = club.kitPath;
    }
    for (const gkId of gkIds) {
      urls[gkId] = `/assets/players/${gkId}.png`;
    }

    const loaded = await Promise.all(
      Object.entries(urls).map(async ([key, url]) => {
        try {
          const tex = await Assets.load<Texture>(url);
          return [key, tex] as const;
        } catch (err) {
          throw new Error(`Falha ao carregar asset "${url}": ${(err as Error)?.message ?? String(err)}`);
        }
      }),
    );

    const map = new Map<string, Texture>(loaded);
    const get = (k: string): Texture => {
      const t = map.get(k);
      if (!t) throw new Error(`Textura ausente após carregamento: ${k}`);
      return t;
    };

    const kitFrames = new Map<string, Texture[]>();
    for (const club of CLUBS) {
      kitFrames.set(club.id, sliceGrid(get(`kit_${club.id}`), 6, 4, 96, 96));
    }
    for (const gkId of gkIds) {
      kitFrames.set(gkId, sliceGrid(get(gkId), 6, 4, 96, 96));
    }

    const result: LoadedGameTextures = {
      pitchDay: get('pitchDay'),
      pitchNight: get('pitchNight'),
      pitchLines: get('pitchLines'),
      stadiumStands: get('stadiumStands'),
      cornerFlag: get('cornerFlag'),
      playerShadow: get('playerShadow'),
      ballShadow: get('ballShadow'),
      selectionRing: get('selectionRing'),
      targetRing: get('targetRing'),
      dustTuft: get('dustTuft'),
      kickFlash: get('kickFlash'),
      ballTrail: get('ballTrail'),
      confettiFrames: sliceGrid(get('confetti'), 4, 1, 16, 16),
      ballFrames: sliceGrid(get('ballSheet'), 4, 1, 64, 64),
      goalLeftFrames: sliceGrid(get('goalLeftSheet'), 3, 1, 120, 260),
      goalRightFrames: sliceGrid(get('goalRightSheet'), 3, 1, 120, 260),
      headFrames: sliceGrid(get('headsSheet'), 6, 1, 64, 64),
      kitFrames,
    };

    cachedTextures = result;
    return result;
  })();

  try {
    return await loadingPromise;
  } catch (err) {
    loadingPromise = null;
    throw err;
  }
}
