import {
  Application,
  Container,
  Graphics,
  RendererType,
  Sprite,
  Text,
  TextStyle,
  TilingSprite,
} from 'pixi.js';
import {
  PITCH_BOTTOM,
  PITCH_CENTER_X,
  PITCH_CENTER_Y,
  PITCH_LEFT,
  PITCH_RIGHT,
  PITCH_TOP,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from '../core/PitchConstants';
import { clamp } from '../engine/Physics';
import {
  MatchConfig,
  MatchEvent,
  PlayerAnimState,
  PlayerState,
} from '../types/game';
import { MatchEngine } from '../engine/MatchEngine';
import { LoadedGameTextures, loadMatchTextures } from './AssetLoader';

interface PlayerVisual {
  container: Container;
  shadow: Sprite;
  selectionRing: Sprite;
  targetRing: Sprite;
  bodySprite: Sprite;
  headSprite: Sprite;
  numberLabel: Text;
}

interface PooledParticle {
  sprite: Sprite;
  active: boolean;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
  rotSpeed: number;
}

const ANIM_FRAMES: Record<PlayerAnimState, number[]> = {
  idle: [0, 1],
  celebrate: [2, 3],
  gk_ready: [5],
  run: [6, 7, 8, 9, 10, 11],
  sprint: [6, 7, 8, 9, 10, 11],
  dribble: [12, 13],
  pass: [14, 15],
  kick: [16, 17],
  tackle: [18, 19],
  slide: [20, 21],
  gk_dive: [22, 23],
};

export class PixiMatchRenderer {
  private app: Application;
  private textures!: LoadedGameTextures;
  private worldContainer = new Container();
  private crowdContainer = new Container();
  private pitchContainer = new Container();
  private shadowLayer = new Container();
  private entityLayer = new Container();
  private goalLayer = new Container();
  private effectsLayer = new Container();
  private overlayLayer = new Container();

  private goalLeftSprite!: Sprite;
  private goalRightSprite!: Sprite;
  private leftNetTimer = 0;
  private rightNetTimer = 0;

  private ballShadow!: Sprite;
  private ballSprite!: Sprite;
  private chargeArc!: Graphics;
  private penaltyAimGraphic!: Graphics;
  private nightVignette!: Graphics;

  private playerVisuals = new Map<string, PlayerVisual>();
  private particlePool: PooledParticle[] = [];

  private camX = PITCH_CENTER_X;
  private camY = PITCH_CENTER_Y;
  private shakeTime = 0;
  private shakeIntensity = 0;
  private trailCooldown = 0;
  private destroyed = false;

  private config: MatchConfig;
  private cameraShakeEnabled: boolean;
  private highQuality: boolean;

  constructor(config: MatchConfig, cameraShakeEnabled: boolean, highQuality: boolean) {
    this.app = new Application();
    this.config = config;
    this.cameraShakeEnabled = cameraShakeEnabled;
    this.highQuality = highQuality;
  }

  public setSettings(cameraShake: boolean, highQuality: boolean): void {
    this.cameraShakeEnabled = cameraShake;
    this.highQuality = highQuality;
  }

  public async mount(hostEl: HTMLElement, engine: MatchEngine): Promise<void> {
    this.textures = await loadMatchTextures();
    if (this.destroyed) return;

    await this.app.init({
      resizeTo: hostEl,
      preference: 'webgl',
      antialias: true,
      backgroundColor: 0x0b1320,
      resolution: Math.min(window.devicePixelRatio || 1, this.highQuality ? 2 : 1.25),
      autoDensity: true,
    });

    if (this.destroyed) {
      this.app.destroy(true);
      return;
    }

    // Strict WebGL guard: never silently run on Canvas 2D
    if (this.app.renderer.type !== RendererType.WEBGL) {
      throw new Error('Renderizador WebGL não pôde ser inicializado neste navegador.');
    }

    hostEl.appendChild(this.app.canvas);
    this.buildScene(engine);
  }

  private buildScene(engine: MatchEngine): void {
    const tex = this.textures;

    this.worldContainer.addChild(
      this.crowdContainer,
      this.pitchContainer,
      this.shadowLayer,
      this.entityLayer,
      this.goalLayer,
      this.effectsLayer,
      this.overlayLayer,
    );
    this.app.stage.addChild(this.worldContainer);

    // 1. Stadium Crowd Perimeter (surrounds pitch smoothly)
    const padX = 280;
    const padY = 220;
    const crowdBg = new TilingSprite({
      texture: tex.stadiumStands,
      width: WORLD_WIDTH + padX * 2,
      height: WORLD_HEIGHT + padY * 2,
    });
    crowdBg.position.set(-padX, -padY);
    crowdBg.tileScale.set(0.45, 0.45);
    crowdBg.tint = this.config.stadium === 'night' ? 0x9fb3cc : 0xe2e8f0;
    this.crowdContainer.addChild(crowdBg);

    // Stadium concrete apron border around pitch
    const apron = new Graphics();
    apron.roundRect(-10, -10, WORLD_WIDTH + 20, WORLD_HEIGHT + 20, 18);
    apron.fill({ color: 0x1e293b });
    apron.stroke({ width: 6, color: 0x334155 });
    this.pitchContainer.addChild(apron);

    // 2. Pitch Turf (Day or Night real image texture) + Pitch Markings PNG
    const turf = new Sprite(this.config.stadium === 'night' ? tex.pitchNight : tex.pitchDay);
    turf.position.set(0, 0);
    turf.width = WORLD_WIDTH;
    turf.height = WORLD_HEIGHT;
    this.pitchContainer.addChild(turf);

    const lines = new Sprite(tex.pitchLines);
    lines.position.set(0, 0);
    lines.width = WORLD_WIDTH;
    lines.height = WORLD_HEIGHT;
    this.pitchContainer.addChild(lines);

    // Corner flags
    const corners = [
      [PITCH_LEFT, PITCH_TOP],
      [PITCH_RIGHT, PITCH_TOP],
      [PITCH_LEFT, PITCH_BOTTOM],
      [PITCH_RIGHT, PITCH_BOTTOM],
    ];
    for (const [cx, cy] of corners) {
      const flag = new Sprite(tex.cornerFlag);
      flag.anchor.set(0.45, 0.5);
      flag.position.set(cx, cy);
      this.pitchContainer.addChild(flag);
    }

    // 3. Goals (aligned precisely to PITCH_LEFT=100, PITCH_RIGHT=1700, GOAL_TOP=450, GOAL_BOTTOM=670)
    this.goalLeftSprite = new Sprite(tex.goalLeftFrames[0]);
    this.goalLeftSprite.position.set(-2, 430);
    this.goalLayer.addChild(this.goalLeftSprite);

    this.goalRightSprite = new Sprite(tex.goalRightFrames[0]);
    this.goalRightSprite.position.set(1682, 430);
    this.goalLayer.addChild(this.goalRightSprite);

    // 4. Ball & Ball Shadow
    this.ballShadow = new Sprite(tex.ballShadow);
    this.ballShadow.anchor.set(0.5);
    this.ballShadow.scale.set(0.56);
    this.shadowLayer.addChild(this.ballShadow);

    this.ballSprite = new Sprite(tex.ballFrames[0]);
    this.ballSprite.anchor.set(0.5);
    this.ballSprite.scale.set(0.42);
    this.entityLayer.addChild(this.ballSprite);

    // 5. WebGL indicators (shot charge arc + penalty aim reticle)
    this.chargeArc = new Graphics();
    this.overlayLayer.addChild(this.chargeArc);

    this.penaltyAimGraphic = new Graphics();
    this.overlayLayer.addChild(this.penaltyAimGraphic);

    // 6. Players
    const numStyle = new TextStyle({
      fontFamily: 'Barlow Condensed, sans-serif',
      fontSize: 15,
      fontWeight: '800',
      fill: '#FFFFFF',
      stroke: { color: '#0F172A', width: 3 },
    });

    for (const p of engine.players) {
      const shadow = new Sprite(tex.playerShadow);
      shadow.anchor.set(0.5);
      shadow.scale.set(0.62);
      this.shadowLayer.addChild(shadow);

      const container = new Container();

      const selectionRing = new Sprite(tex.selectionRing);
      selectionRing.anchor.set(0.5);
      selectionRing.scale.set(0.60);
      selectionRing.visible = false;

      const targetRing = new Sprite(tex.targetRing);
      targetRing.anchor.set(0.5);
      targetRing.scale.set(0.58);
      targetRing.visible = false;

      const kitKey =
        p.profile.role === 'GOL'
          ? (p.side === 'home' ? this.config.homeClub.gkKitId : this.config.awayClub.gkKitId)
          : p.clubId;
      const frames = tex.kitFrames.get(kitKey) ?? tex.kitFrames.values().next().value!;
      const bodySprite = new Sprite(frames[0]);
      bodySprite.anchor.set(0.5);
      bodySprite.scale.set(0.54);

      const headSprite = new Sprite(tex.headFrames[p.profile.headIndex % tex.headFrames.length]);
      headSprite.anchor.set(0.5);
      headSprite.position.set(1.5, 0);
      headSprite.scale.set(0.46);
      bodySprite.addChild(headSprite);

      const numberLabel = new Text({
        text: String(p.profile.number),
        style: numStyle,
      });
      numberLabel.anchor.set(0.5, 1);
      numberLabel.position.set(0, -25);

      container.addChild(selectionRing, targetRing, bodySprite, numberLabel);
      this.entityLayer.addChild(container);

      this.playerVisuals.set(p.id, {
        container,
        shadow,
        selectionRing,
        targetRing,
        bodySprite,
        headSprite,
        numberLabel,
      });
    }

    // 7. Particle pool (96 reusable sprites)
    for (let i = 0; i < 96; i++) {
      const s = new Sprite(tex.dustTuft);
      s.anchor.set(0.5);
      s.visible = false;
      this.effectsLayer.addChild(s);
      this.particlePool.push({
        sprite: s,
        active: false,
        vx: 0,
        vy: 0,
        life: 0,
        maxLife: 1,
        startScale: 0.4,
        endScale: 0.8,
        rotSpeed: 0,
      });
    }

    // 8. Night Floodlight Vignette
    if (this.config.stadium === 'night') {
      this.nightVignette = new Graphics();
      this.nightVignette.rect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
      this.nightVignette.fill({ color: 0x061024, alpha: 0.14 });
      this.overlayLayer.addChild(this.nightVignette);
    }
  }

  public handleEvents(events: MatchEvent[]): void {
    for (const ev of events) {
      if (ev.type === 'GOAL') {
        if (ev.label === 'left') this.leftNetTimer = 1.1;
        else this.rightNetTimer = 1.1;
        this.triggerShake(11, 0.42);
        this.spawnConfettiBurst(ev.x ?? PITCH_CENTER_X, ev.y ?? PITCH_CENTER_Y);
      } else if (ev.type === 'POST_HIT') {
        this.triggerShake(6, 0.22);
        this.spawnFlash(ev.x ?? PITCH_CENTER_X, ev.y ?? PITCH_CENTER_Y, 0.65);
      } else if (ev.type === 'KICK_FLASH') {
        this.spawnFlash(ev.x ?? PITCH_CENTER_X, ev.y ?? PITCH_CENTER_Y, ev.power ?? 0.7);
      } else if (ev.type === 'TACKLE_DUST') {
        this.spawnDust(ev.x ?? PITCH_CENTER_X, ev.y ?? PITCH_CENTER_Y, 4);
      }
    }
  }

  private triggerShake(intensity: number, duration: number): void {
    if (!this.cameraShakeEnabled) return;
    this.shakeIntensity = Math.max(this.shakeIntensity, intensity);
    this.shakeTime = Math.max(this.shakeTime, duration);
  }

  private acquireParticle(): PooledParticle | null {
    for (const p of this.particlePool) {
      if (!p.active) return p;
    }
    return null;
  }

  private spawnDust(x: number, y: number, count: number): void {
    for (let i = 0; i < count; i++) {
      const p = this.acquireParticle();
      if (!p) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 55;
      p.sprite.texture = this.textures.dustTuft;
      p.sprite.tint = 0xe7eed5;
      p.sprite.position.set(x + (Math.random() - 0.5) * 14, y + (Math.random() - 0.5) * 14);
      p.sprite.alpha = 0.78;
      p.sprite.visible = true;
      p.active = true;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd;
      p.life = 0.42;
      p.maxLife = 0.42;
      p.startScale = 0.35;
      p.endScale = 0.78;
      p.rotSpeed = (Math.random() - 0.5) * 3;
    }
  }

  private spawnFlash(x: number, y: number, power: number): void {
    const p = this.acquireParticle();
    if (!p) return;
    p.sprite.texture = this.textures.kickFlash;
    p.sprite.tint = 0xffffff;
    p.sprite.position.set(x, y);
    p.sprite.alpha = 0.92;
    p.sprite.visible = true;
    p.active = true;
    p.vx = 0;
    p.vy = 0;
    p.life = 0.16;
    p.maxLife = 0.16;
    p.startScale = 0.35 + power * 0.25;
    p.endScale = 0.85 + power * 0.35;
    p.rotSpeed = 6;
  }

  private spawnTrail(x: number, y: number, z: number): void {
    const p = this.acquireParticle();
    if (!p) return;
    p.sprite.texture = this.textures.ballTrail;
    p.sprite.tint = 0xfef08a;
    p.sprite.position.set(x, y - z * 0.55);
    p.sprite.alpha = 0.55;
    p.sprite.visible = true;
    p.active = true;
    p.vx = 0;
    p.vy = 0;
    p.life = 0.22;
    p.maxLife = 0.22;
    p.startScale = 0.38;
    p.endScale = 0.12;
    p.rotSpeed = 0;
  }

  private spawnConfettiBurst(x: number, y: number): void {
    const frames = this.textures.confettiFrames;
    for (let i = 0; i < 36; i++) {
      const p = this.acquireParticle();
      if (!p) break;
      const ang = Math.random() * Math.PI * 2;
      const spd = 80 + Math.random() * 240;
      p.sprite.texture = frames[i % frames.length];
      p.sprite.tint = 0xffffff;
      p.sprite.position.set(x, y);
      p.sprite.alpha = 1;
      p.sprite.visible = true;
      p.active = true;
      p.vx = Math.cos(ang) * spd;
      p.vy = Math.sin(ang) * spd - 60;
      p.life = 1.45;
      p.maxLife = 1.45;
      p.startScale = 0.95;
      p.endScale = 0.65;
      p.rotSpeed = (Math.random() - 0.5) * 12;
    }
  }

  public render(engine: MatchEngine, dt: number, shootCharge: number, sweetSpot: boolean): void {
    if (this.destroyed || !this.textures || !this.app.renderer) return;

    // 1. Update Players
    for (const p of engine.players) {
      const vis = this.playerVisuals.get(p.id);
      if (!vis) continue;

      vis.container.position.set(p.x, p.y);
      vis.shadow.position.set(p.x, p.y + 10);

      const isSelected = p.id === engine.selectedPlayerId && engine.phase !== 'GOAL_CELEBRATION';
      const isPassTarget = p.id === engine.passTargetPreviewId;
      vis.selectionRing.visible = isSelected;
      vis.targetRing.visible = !isSelected && isPassTarget;
      if (isSelected) {
        vis.selectionRing.rotation += dt * 1.4;
      }

      const kitKey =
        p.profile.role === 'GOL'
          ? (p.side === 'home' ? this.config.homeClub.gkKitId : this.config.awayClub.gkKitId)
          : p.clubId;
      const frames = this.textures.kitFrames.get(kitKey);
      if (frames) {
        const animList = ANIM_FRAMES[p.animState] ?? ANIM_FRAMES.idle;
        const fps =
          p.animState === 'sprint'
            ? 14
            : p.animState === 'run' || p.animState === 'dribble'
              ? 10
              : p.animState === 'celebrate'
                ? 7
                : 4;
        const idx = animList[Math.floor(p.animTimer * fps) % animList.length];
        vis.bodySprite.texture = frames[idx] ?? frames[0];
      }
      vis.bodySprite.rotation = p.facing;
      vis.container.zIndex = p.y;

      // Subtle dust puff on sprint starts
      if (p.isSprinting && Math.random() < dt * 4.5) {
        this.spawnDust(p.x - Math.cos(p.facing) * 10, p.y - Math.sin(p.facing) * 10, 1);
      }
    }

    // 2. Update Ball & Z-height perspective
    const ball = engine.ball;
    const zVisual = ball.z * 0.58;
    this.ballSprite.position.set(ball.x, ball.y - zVisual);
    const scaleBoost = 1 + clamp(ball.z / 170, 0, 0.42);
    this.ballSprite.scale.set(0.42 * scaleBoost);
    this.ballSprite.zIndex = ball.y + 4;

    const ballFrameIdx = Math.abs(Math.floor(ball.rotation * 1.6)) % this.textures.ballFrames.length;
    this.ballSprite.texture = this.textures.ballFrames[ballFrameIdx];

    this.ballShadow.position.set(ball.x + ball.z * 0.14, ball.y + 6);
    const shadowScale = clamp(0.56 - ball.z / 260, 0.28, 0.56);
    this.ballShadow.scale.set(shadowScale);
    this.ballShadow.alpha = clamp(0.85 - ball.z / 220, 0.3, 0.85);

    // Ball trail on powerful shots
    this.trailCooldown -= dt;
    if (ball.isShot && ball.shotPower > 0.55 && this.trailCooldown <= 0 && Math.hypot(ball.vx, ball.vy) > 360) {
      this.trailCooldown = 0.025;
      this.spawnTrail(ball.x, ball.y, ball.z);
    }

    // 3. Y-sort players & ball
    this.entityLayer.sortChildren();

    // 4. Goal Net Ripple Animations
    if (this.leftNetTimer > 0) {
      this.leftNetTimer = Math.max(0, this.leftNetTimer - dt);
      const idx = Math.floor(this.leftNetTimer * 12) % 3;
      this.goalLeftSprite.texture = this.textures.goalLeftFrames[idx];
    } else {
      this.goalLeftSprite.texture = this.textures.goalLeftFrames[0];
    }

    if (this.rightNetTimer > 0) {
      this.rightNetTimer = Math.max(0, this.rightNetTimer - dt);
      const idx = Math.floor(this.rightNetTimer * 12) % 3;
      this.goalRightSprite.texture = this.textures.goalRightFrames[idx];
    } else {
      this.goalRightSprite.texture = this.textures.goalRightFrames[0];
    }

    // 5. Charge Arc under selected player
    this.chargeArc.clear();
    if (shootCharge > 0.05 && engine.selectedPlayerId) {
      const sel = engine.players.find((p) => p.id === engine.selectedPlayerId);
      if (sel && (sel.hasBall || engine.phase === 'PENALTY_SHOOTOUT' || engine.phase === 'PENALTY_KICK')) {
        const startAng = sel.facing - 0.85;
        const endAng = startAng + 1.7 * shootCharge;
        const col = sweetSpot ? 0x22c55e : shootCharge > 0.88 ? 0xef4444 : 0xfacc15;
        this.chargeArc.arc(sel.x, sel.y, 33, startAng, endAng);
        this.chargeArc.stroke({ width: 4.5, color: col, alpha: 0.95 });
      }
    }

    // 6. Penalty Shootout Aim Reticle
    this.penaltyAimGraphic.clear();
    if (engine.phase === 'PENALTY_SHOOTOUT' && engine.shootout && engine.shootout.turnSide === 'home' && engine.shootout.phase === 'AIMING') {
      const targetY = PITCH_CENTER_Y + engine.shootout.aimY * 95;
      this.penaltyAimGraphic.circle(PITCH_RIGHT - 6, targetY, 12);
      this.penaltyAimGraphic.stroke({ width: 3, color: 0xfacc15 });
      this.penaltyAimGraphic.moveTo(ball.x + 14, ball.y);
      this.penaltyAimGraphic.lineTo(PITCH_RIGHT - 20, targetY);
      this.penaltyAimGraphic.stroke({ width: 2, color: 0xfacc15, alpha: 0.45 });
    }

    // 7. Step Pooled Particles
    for (const pt of this.particlePool) {
      if (!pt.active) continue;
      pt.life -= dt;
      if (pt.life <= 0) {
        pt.active = false;
        pt.sprite.visible = false;
        continue;
      }
      const prog = 1 - pt.life / pt.maxLife;
      pt.sprite.x += pt.vx * dt;
      pt.sprite.y += pt.vy * dt;
      pt.sprite.rotation += pt.rotSpeed * dt;
      const sc = pt.startScale + (pt.endScale - pt.startScale) * prog;
      pt.sprite.scale.set(sc);
      pt.sprite.alpha = clamp(1 - prog, 0, 1);
    }

    // 8. Smooth Camera with World Clamping & Optional Shake
    this.updateCamera(engine, dt);
  }

  private updateCamera(engine: MatchEngine, dt: number): void {
    const viewW = this.app.screen.width;
    const viewH = this.app.screen.height;
    if (viewW <= 0 || viewH <= 0) return;

    // Fit comfortable tactical zoom so ~75% of pitch width is visible in 16:9
    const baseZoom = clamp(Math.min(viewW / 1280, viewH / 740), 0.72, 1.35);
    this.worldContainer.scale.set(baseZoom);

    let focalX = engine.ball.x;
    let focalY = engine.ball.y;

    // Look slightly toward goal when in attacking third or shootout
    if (engine.phase === 'PENALTY_SHOOTOUT') {
      focalX = PITCH_RIGHT - 190;
      focalY = PITCH_CENTER_Y;
    } else if (engine.ball.ownerId) {
      const owner = engine.players.find((p) => p.id === engine.ball.ownerId);
      if (owner) {
        focalX = owner.x + Math.cos(owner.facing) * 65;
        focalY = owner.y + Math.sin(owner.facing) * 40;
      }
    }

    const smooth = 1 - Math.exp(-5.8 * dt);
    this.camX += (focalX - this.camX) * smooth;
    this.camY += (focalY - this.camY) * smooth;

    // Clamp camera strictly inside stadium world + stands perimeter (-240..WORLD+240)
    const halfViewWorldW = viewW / (2 * baseZoom);
    const halfViewWorldH = viewH / (2 * baseZoom);
    const minWorldX = -220;
    const maxWorldX = WORLD_WIDTH + 220;
    const minWorldY = -170;
    const maxWorldY = WORLD_HEIGHT + 170;

    let clampedX = this.camX;
    let clampedY = this.camY;
    if (halfViewWorldW * 2 >= maxWorldX - minWorldX) {
      clampedX = WORLD_WIDTH / 2;
    } else {
      clampedX = clamp(clampedX, minWorldX + halfViewWorldW, maxWorldX - halfViewWorldW);
    }

    if (halfViewWorldH * 2 >= maxWorldY - minWorldY) {
      clampedY = WORLD_HEIGHT / 2;
    } else {
      clampedY = clamp(clampedY, minWorldY + halfViewWorldH, maxWorldY - halfViewWorldH);
    }

    let shakeOffX = 0;
    let shakeOffY = 0;
    if (this.shakeTime > 0) {
      this.shakeTime = Math.max(0, this.shakeTime - dt);
      const decay = this.shakeTime * 2.5;
      shakeOffX = (Math.random() - 0.5) * this.shakeIntensity * clamp(decay, 0, 1);
      shakeOffY = (Math.random() - 0.5) * this.shakeIntensity * clamp(decay, 0, 1);
    }

    this.worldContainer.position.set(
      viewW / 2 - clampedX * baseZoom + shakeOffX,
      viewH / 2 - clampedY * baseZoom + shakeOffY,
    );
  }

  public destroy(): void {
    this.destroyed = true;
    try {
      this.app.destroy(true, { children: true });
    } catch {
      // Safe cleanup if unmounted mid-init
    }
    this.playerVisuals.clear();
    this.particlePool = [];
  }
}
