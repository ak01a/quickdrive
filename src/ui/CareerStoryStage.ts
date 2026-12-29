/**
 * Animated Story Engine & Cinematic Cutscene Stage for Career Mode ("Midnight Syndicate: Highway Zero"):
 * - 60 FPS HTML5 Canvas Chapter Scene Renderer (Swirling Sakura & AE86 on Mt. Haruna, Tokyo Wangan
 *   Skyline & Boosted Coupes, Spinning 13B Wankel Rotary Chamber, Cyberpunk Holo-Bridge & Deep-Sea
 *   Bubbles, Aurora vs. Volcanic Magma, and Pad-39 Rocket Ignition Finale!)
 * - Stylized Animated SVG Character Portraits (blinking eyes, breathing bob, visor glint & scanlines)
 * - Live Typewriter Radio Transmission with 8-bar Audio Equalizer & Synthesized Comms Blips
 * - Full-Screen Interactive Multi-Beat Chapter Cutscene Theater
 */

import {
  type CareerChapter,
  type CharacterAvatarId,
} from './CareerData.js';

interface SceneParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  phase: number;
  hue: string;
}

/** Generate stylized animated SVG portrait for each Career character! */
export function renderCharacterAvatarSvg(avatarId: CharacterAvatarId, accentHex: string): string {
  let headgear = '';
  let eyewear = '';
  let emblem = '';
  let hairCol = '#1c2230';
  let jacketCol = '#161b28';

  switch (avatarId) {
    case 'kenji':
      hairCol = '#4a5262';
      jacketCol = '#263248';
      // White mechanic hachimaki headband + amber tinted glasses
      headgear = `<rect x="24" y="24" width="52" height="8" rx="3" fill="#f8f9fa"/><path d="M74 26 L88 21 L85 31 Z" fill="#ff7eb6"/>`;
      eyewear = `<rect x="30" y="38" width="17" height="10" rx="3" fill="rgba(255,190,80,0.38)" stroke="#ffd166" stroke-width="2"/><rect x="53" y="38" width="17" height="10" rx="3" fill="rgba(255,190,80,0.38)" stroke="#ffd166" stroke-width="2"/><line x1="47" y1="42" x2="53" y2="42" stroke="#ffd166" stroke-width="2"/>`;
      emblem = `<circle cx="50" cy="84" r="6" fill="none" stroke="${accentHex}" stroke-width="2"/>`;
      break;

    case 'reina':
      hairCol = '#13283c';
      jacketCol = '#112233';
      // Cyber Wangan comms headset + glowing cyan visor
      headgear = `<path d="M22 46 Q22 14 50 14 Q78 14 78 46" fill="none" stroke="${accentHex}" stroke-width="3.5"/><circle cx="22" cy="46" r="6" fill="${accentHex}"/><circle cx="78" cy="46" r="6" fill="${accentHex}"/>`;
      eyewear = `<path d="M28 37 L72 37 L68 48 L32 48 Z" fill="rgba(0,245,212,0.55)" stroke="#ffffff" stroke-width="1.5" class="svg-visor-glow"/>`;
      emblem = `<path d="M40 82 L50 76 L60 82" fill="none" stroke="${accentHex}" stroke-width="2.5"/>`;
      break;

    case 'sora':
      hairCol = '#16382b';
      jacketCol = '#102820';
      // Emerald MotoGP comms headset + flipped-up tinted racing visor + carbon shoulder armor
      headgear = `<path d="M24 34 Q50 12 76 34 L72 24 Q50 8 28 24 Z" fill="${accentHex}" opacity="0.88"/><circle cx="24" cy="44" r="5" fill="${accentHex}"/><circle cx="76" cy="44" r="5" fill="${accentHex}"/>`;
      eyewear = `<path d="M29 36 Q50 32 71 36 L68 45 Q50 42 32 45 Z" fill="rgba(82,183,136,0.36)" stroke="${accentHex}" stroke-width="1.6"/>`;
      emblem = `<polygon points="38,83 50,75 62,83 50,89" fill="none" stroke="${accentHex}" stroke-width="2.2"/>`;
      break;

    case 'ryosuke':
      hairCol = '#231c18';
      jacketCol = '#2a1d15';
      // Sleek frameless glasses + glowing 13B triangular Wankel rotor badge!
      eyewear = `<rect x="30" y="39" width="17" height="8" rx="1.5" fill="rgba(255,255,255,0.22)" stroke="#f8f9fa" stroke-width="1.6"/><rect x="53" y="39" width="17" height="8" rx="1.5" fill="rgba(255,255,255,0.22)" stroke="#f8f9fa" stroke-width="1.6"/>`;
      emblem = `<polygon points="50,75 58,88 42,88" fill="none" stroke="${accentHex}" stroke-width="2.4"/>`;
      break;

    case 'nova':
      hairCol = '#1e1035';
      jacketCol = '#140c28';
      // Futuristic holographic courier hood + full neon HUD visor
      headgear = `<path d="M18 60 Q20 12 50 12 Q80 12 82 60" fill="none" stroke="#9b5de5" stroke-width="4"/>`;
      eyewear = `<rect x="26" y="35" width="48" height="14" rx="7" fill="${accentHex}" opacity="0.82" class="svg-visor-glow"/><line x1="30" y1="42" x2="70" y2="42" stroke="#ffffff" stroke-width="2"/>`;
      emblem = `<circle cx="50" cy="83" r="5" fill="${accentHex}"/>`;
      break;

    case 'viktor':
      hairCol = '#2b1412';
      jacketCol = '#2d110e';
      // Heavy Syndicate enforcer tactical visor + high magma collar
      headgear = `<path d="M24 26 L50 18 L76 26" fill="none" stroke="${accentHex}" stroke-width="3.5"/>`;
      eyewear = `<polygon points="27,36 73,36 67,48 50,44 33,48" fill="${accentHex}" opacity="0.86" class="svg-visor-glow"/>`;
      emblem = `<path d="M38 80 L50 88 L62 80" fill="none" stroke="${accentHex}" stroke-width="3"/>`;
      break;

    case 'elena':
      hairCol = '#3b2e1e';
      jacketCol = '#122438';
      // Golden stratosphere aero diadem + sky-blue HUD telemetry lenses
      headgear = `<path d="M28 24 Q50 14 72 24" fill="none" stroke="#ffd166" stroke-width="3"/><circle cx="50" cy="18" r="3.5" fill="${accentHex}"/>`;
      eyewear = `<rect x="29" y="38" width="18" height="9" rx="4" fill="rgba(56,189,248,0.34)" stroke="${accentHex}" stroke-width="1.7"/><rect x="53" y="38" width="18" height="9" rx="4" fill="rgba(56,189,248,0.34)" stroke="${accentHex}" stroke-width="1.7"/>`;
      emblem = `<path d="M36 84 L50 75 L64 84" fill="none" stroke="#ffd166" stroke-width="2.4"/>`;
      break;

    case 'cipher':
      hairCol = '#180826';
      jacketCol = '#1b092c';
      // 1986 Synthwave holographic angular hood + neon magenta laser-bar visor!
      headgear = `<polygon points="18,58 24,14 50,10 76,14 82,58 76,58 71,20 50,16 29,20 24,58" fill="${accentHex}" opacity="0.55"/>`;
      eyewear = `<rect x="25" y="35" width="50" height="13" rx="3" fill="${accentHex}" opacity="0.88" class="svg-visor-glow"/><line x1="27" y1="40" x2="73" y2="40" stroke="#00f0ff" stroke-width="2"/><line x1="27" y1="44" x2="73" y2="44" stroke="#ffd166" stroke-width="1.4"/>`;
      emblem = `<polygon points="50,74 60,88 40,88" fill="none" stroke="#00f0ff" stroke-width="2.3"/>`;
      break;

    case 'kuro':
      hairCol = '#121218';
      jacketCol = '#14121d';
      // Syndicate Boss golden crown crest + dark obsidian racing mask
      headgear = `<polygon points="32,24 40,12 50,21 60,12 68,24" fill="#ffd166"/>`;
      eyewear = `<polygon points="28,37 72,37 66,47 34,47" fill="#ffd166" class="svg-visor-glow"/>`;
      emblem = `<polygon points="50,74 57,84 50,91 43,84" fill="#ffd166"/>`;
      break;

    case 'driver':
    default:
      hairCol = '#0d1522';
      jacketCol = '#102238';
      // Full-face aero racing helmet + iridium cyan visor!
      return `
        <svg viewBox="0 0 100 100" class="story-avatar-svg">
          <defs>
            <linearGradient id="helmGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#1e293b"/>
              <stop offset="100%" stop-color="#090d16"/>
            </linearGradient>
          </defs>
          <g class="svg-avatar-bob">
            <path d="M18 96 Q22 70 50 70 Q78 70 82 96 Z" fill="${jacketCol}" stroke="${accentHex}" stroke-width="2"/>
            <path d="M24 52 Q24 16 50 16 Q76 16 76 54 L70 68 Q50 74 30 68 Z" fill="url(#helmGrad)" stroke="${accentHex}" stroke-width="2.4"/>
            <path d="M29 36 Q50 31 71 36 L67 51 Q50 56 33 51 Z" fill="${accentHex}" opacity="0.88" class="svg-visor-glow"/>
            <path d="M34 38 L48 38 L42 49 L32 49 Z" fill="#ffffff" opacity="0.45"/>
          </g>
        </svg>
      `;
  }

  return `
    <svg viewBox="0 0 100 100" class="story-avatar-svg">
      <g class="svg-avatar-bob">
        <!-- Racing Jacket & Collar -->
        <path d="M15 96 Q20 68 50 68 Q80 68 85 96 Z" fill="${jacketCol}" stroke="${accentHex}" stroke-width="2"/>
        <path d="M34 68 L50 82 L66 68" fill="none" stroke="${accentHex}" stroke-width="2"/>
        ${emblem}
        <!-- Neck & Stylized Head -->
        <rect x="43" y="58" width="14" height="13" rx="4" fill="#d8a488"/>
        <path d="M28 34 Q28 16 50 16 Q72 16 72 34 L70 54 Q50 66 30 54 Z" fill="#e6b69a"/>
        <!-- Hair Silhouette -->
        <path d="M25 38 Q24 13 50 13 Q76 13 75 38 Q68 24 50 24 Q32 24 25 38 Z" fill="${hairCol}"/>
        <!-- Animated Blinking Eyes -->
        <g class="svg-avatar-eyes">
          <ellipse cx="38.5" cy="42.5" rx="3.2" ry="3.2" fill="#10141f"/>
          <ellipse cx="61.5" cy="42.5" rx="3.2" ry="3.2" fill="#10141f"/>
          <circle cx="39.5" cy="41.5" r="1.1" fill="#ffffff"/>
          <circle cx="62.5" cy="41.5" r="1.1" fill="#ffffff"/>
        </g>
        <!-- Animated Speaking Mouth -->
        <rect x="44" y="53" width="12" height="2.8" rx="1.4" fill="#6e3b32" class="svg-avatar-mouth"/>
        ${eyewear}
        ${headgear}
      </g>
    </svg>
  `;
}

/**
 * 60 FPS Procedural Chapter Backdrop Animator!
 * Renders living, dynamic street-racing animations tailored to each of the 6 Career Chapters.
 */
export class CareerSceneAnimator {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private chapterIndex: number;
  private shotMode: 'wide' | 'focus' | 'clash' = 'wide';
  private rafId = 0;
  private startMs = performance.now();
  private particles: SceneParticle[] = [];
  private disposed = false;

  constructor(canvas: HTMLCanvasElement, chapterIndex: number, shotMode: 'wide' | 'focus' | 'clash' = 'wide') {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.chapterIndex = chapterIndex;
    this.shotMode = shotMode;
    this.initParticles();
    this.tick = this.tick.bind(this);
    this.rafId = requestAnimationFrame(this.tick);
  }

  setChapterAndShot(chapterIndex: number, shotMode: 'wide' | 'focus' | 'clash' = 'wide'): void {
    if (this.chapterIndex !== chapterIndex) {
      this.chapterIndex = chapterIndex;
      this.initParticles();
    }
    this.shotMode = shotMode;
  }

  dispose(): void {
    this.disposed = true;
    if (this.rafId) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }
  }

  private initParticles(): void {
    this.particles = [];
    const count = 38;
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: Math.random(),
        y: Math.random(),
        vx: (Math.random() - 0.5) * 0.18,
        vy: 0.08 + Math.random() * 0.22,
        size: 2.0 + Math.random() * 3.8,
        phase: Math.random() * Math.PI * 2,
        hue: i % 2 === 0 ? '#ff9ebb' : '#ffd6e6',
      });
    }
  }

  private tick(nowMs: number): void {
    if (this.disposed || !this.canvas.isConnected) {
      this.dispose();
      return;
    }
    const t = (nowMs - this.startMs) * 0.001;
    this.render(t);
    this.rafId = requestAnimationFrame(this.tick);
  }

  private render(t: number): void {
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, Math.round(rect.width || 680));
    const h = Math.max(120, Math.round(rect.height || 180));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }

    const ctx = this.ctx;
    ctx.save();

    // Subtle cinematic Ken-Burns camera pan & shot zoom!
    const zoom = this.shotMode === 'clash' ? 1.10 : (this.shotMode === 'focus' ? 1.05 : 1.0 + Math.sin(t * 0.6) * 0.02);
    const panX = Math.sin(t * 0.45) * 8 * (this.shotMode === 'focus' ? -1 : 1);
    ctx.translate(w * 0.5 + panX, h * 0.5);
    ctx.scale(zoom, zoom);
    ctx.translate(-w * 0.5, -h * 0.5);

    switch (this.chapterIndex) {
      case 0:
        this.drawChapter1Haruna(ctx, w, h, t);
        break;
      case 1:
        this.drawChapter2Wangan(ctx, w, h, t);
        break;
      case 2:
        this.drawChapterRedwood(ctx, w, h, t);
        break;
      case 3:
        this.drawChapter3Rotary(ctx, w, h, t);
        break;
      case 4:
        this.drawChapter4NeonAbyss(ctx, w, h, t);
        break;
      case 5:
        this.drawChapter5FireIce(ctx, w, h, t);
        break;
      case 6:
        this.drawChapterSkyRuins(ctx, w, h, t);
        break;
      case 7:
        this.drawChapterSynthgrid(ctx, w, h, t);
        break;
      case 8:
        this.drawChapter6Finale(ctx, w, h, t);
        break;
      case 9:
      default:
        this.drawChapterLunarFinale(ctx, w, h, t);
        break;
    }

    ctx.restore();
  }

  /** Chapter 1: Mt. Haruna Twilight Pass, Shinto Torii Gate, AE86 Headlight Sweep & Swirling Sakura! */
  private drawChapter1Haruna(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#121838');
    sky.addColorStop(0.58, '#4a244f');
    sky.addColorStop(1, '#c85a7c');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // Glowing Full Moon / Sunset Disc behind Mt. Fuji
    ctx.fillStyle = 'rgba(255, 222, 198, 0.88)';
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.34, h * 0.19, 0, Math.PI * 2);
    ctx.fill();

    // Mt. Fuji Silhouette + Snow Crown
    ctx.fillStyle = '#1e1c36';
    ctx.beginPath();
    ctx.moveTo(w * 0.42, h * 0.78);
    ctx.lineTo(w * 0.67, h * 0.25);
    ctx.lineTo(w * 0.73, h * 0.25);
    ctx.lineTo(w * 0.98, h * 0.78);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f8edeb';
    ctx.beginPath();
    ctx.moveTo(w * 0.62, h * 0.36);
    ctx.lineTo(w * 0.67, h * 0.25);
    ctx.lineTo(w * 0.73, h * 0.25);
    ctx.lineTo(w * 0.78, h * 0.36);
    ctx.lineTo(w * 0.73, h * 0.33);
    ctx.lineTo(w * 0.68, h * 0.37);
    ctx.closePath();
    ctx.fill();

    // Winding Mountain Road Perspective + Scrolling Lane Dashes
    const horizonY = h * 0.64;
    ctx.fillStyle = '#151926';
    ctx.fillRect(-20, horizonY, w + 40, h - horizonY + 20);

    const vanishX = w * 0.52 + Math.sin(t * 0.9) * 28;
    ctx.fillStyle = '#232736';
    ctx.beginPath();
    ctx.moveTo(vanishX - 18, horizonY);
    ctx.lineTo(vanishX + 18, horizonY);
    ctx.lineTo(w * 0.86, h + 10);
    ctx.lineTo(w * 0.14, h + 10);
    ctx.closePath();
    ctx.fill();

    // Scrolling dashed centerline
    ctx.strokeStyle = '#ffd166';
    ctx.lineWidth = 3;
    for (let i = 0; i < 6; i++) {
      const p0 = ((i / 6 + t * 1.35) % 1);
      const p1 = Math.min(1, p0 + 0.09);
      const y0 = horizonY + p0 * p0 * (h - horizonY);
      const y1 = horizonY + p1 * p1 * (h - horizonY);
      const x0 = vanishX + (w * 0.5 - vanishX) * p0;
      const x1 = vanishX + (w * 0.5 - vanishX) * p1;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }

    // Road-spanning Vermilion Shinto Torii Gate (left side of road cleanly to right side!)
    const leftPostX = w * 0.24;
    const rightPostX = w * 0.76;
    ctx.fillStyle = '#e02424';
    ctx.fillRect(leftPostX, h * 0.24, 9, h * 0.64);
    ctx.fillRect(rightPostX, h * 0.24, 9, h * 0.64);
    ctx.fillRect(leftPostX - 16, h * 0.30, (rightPostX - leftPostX) + 41, 7);
    ctx.fillStyle = '#11131c';
    ctx.fillRect(leftPostX - 22, h * 0.22, (rightPostX - leftPostX) + 53, 8);

    // Animated Panda-White AE86 Carving the Pass with Warm Pop-Up Headlight Cones!
    const carX = w * 0.50 + Math.sin(t * 2.1) * 42;
    const carY = h * 0.81;
    const headGrad = ctx.createLinearGradient(carX, carY, carX + Math.sin(t * 2.1) * 55, horizonY);
    headGrad.addColorStop(0, 'rgba(255, 240, 170, 0.48)');
    headGrad.addColorStop(1, 'rgba(255, 240, 170, 0.0)');
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.moveTo(carX - 16, carY - 4);
    ctx.lineTo(carX + 16, carY - 4);
    ctx.lineTo(carX + 75, horizonY + 8);
    ctx.lineTo(carX - 75, horizonY + 8);
    ctx.closePath();
    ctx.fill();

    // AE86 Body
    ctx.fillStyle = '#11141d';
    ctx.fillRect(carX - 24, carY - 6, 48, 12);
    ctx.fillStyle = '#f8f9fa';
    ctx.fillRect(carX - 22, carY - 14, 44, 9);
    ctx.fillStyle = '#ff2a55';
    ctx.fillRect(carX - 20, carY - 11, 11, 4);
    ctx.fillRect(carX + 9, carY - 11, 11, 4);

    // Drifting Animated Cherry-Blossom Sakura Petals!
    for (const p of this.particles) {
      const px = ((p.x + t * 0.14 + Math.sin(t * 1.5 + p.phase) * 0.04) % 1.0 + 1.0) % 1.0 * w;
      const py = ((p.y + t * p.vy) % 1.0) * h;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(t * 2.4 + p.phase);
      ctx.fillStyle = p.hue;
      ctx.beginPath();
      ctx.ellipse(0, 0, p.size, p.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  /** Chapter 2: Tokyo Wangan Midnight Skyline, Passing Green Gantries & Twin Boosted Coupes! */
  private drawChapter2Wangan(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#040816');
    sky.addColorStop(0.65, '#0b1e38');
    sky.addColorStop(1, '#122944');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // Scrolling Tokyo Bayshore Skyscrapers
    for (let i = 0; i < 14; i++) {
      const bx = ((i * 68 - t * 38) % (w + 90) + (w + 90)) % (w + 90) - 45;
      const bh = 45 + ((i * 37) % 68);
      ctx.fillStyle = '#091122';
      ctx.fillRect(bx, h * 0.68 - bh, 44, bh);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0, 245, 212, 0.55)' : 'rgba(255, 198, 92, 0.48)';
      for (let wy = h * 0.68 - bh + 8; wy < h * 0.66; wy += 10) {
        ctx.fillRect(bx + 6, wy, 32, 3);
      }
    }

    // Elevated Shuto Expressway Deck + High-Speed Neon Light Streaks
    ctx.fillStyle = '#111726';
    ctx.fillRect(-20, h * 0.68, w + 40, h * 0.36);

    for (let i = 0; i < 12; i++) {
      const sx = ((i * 95 - t * 480) % (w + 140) + (w + 140)) % (w + 140) - 70;
      const sy = h * 0.72 + (i % 3) * (h * 0.08);
      ctx.fillStyle = i % 3 === 0 ? '#00f5d4' : '#ffbe0b';
      ctx.fillRect(sx, sy, 64, 2.5);
    }

    // Glowing Green Shuto Sign Gantry
    const gx = ((w - (t * 210) % (w + 180)));
    ctx.strokeStyle = '#5c677d';
    ctx.lineWidth = 4;
    ctx.strokeRect(gx, h * 0.24, 16, h * 0.45);
    ctx.fillStyle = '#068a4c';
    ctx.fillRect(gx - 34, h * 0.26, 84, 24);
    ctx.fillStyle = '#e8fff5';
    ctx.fillRect(gx - 26, h * 0.32, 68, 4);

    // Side-by-Side Boosted Street Coupes with Cyan Turbo Flame Pops!
    const c1x = w * 0.36 + Math.sin(t * 3.0) * 18;
    const c2x = w * 0.54 + Math.cos(t * 2.6) * 16;
    const drawSideCar = (cx: number, cy: number, color: string, flame: boolean): void => {
      if (flame) {
        ctx.fillStyle = '#00f0ff';
        ctx.beginPath();
        ctx.moveTo(cx - 32, cy + 4);
        ctx.lineTo(cx - 56 - Math.random() * 16, cy + 2);
        ctx.lineTo(cx - 32, cy - 1);
        ctx.fill();
      }
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(cx - 32, cy - 8, 64, 14, 4);
      ctx.fill();
      ctx.fillStyle = '#0c1829';
      ctx.beginPath();
      ctx.moveTo(cx - 16, cy - 8);
      ctx.lineTo(cx - 4, cy - 17);
      ctx.lineTo(cx + 16, cy - 17);
      ctx.lineTo(cx + 26, cy - 8);
      ctx.fill();
    };
    drawSideCar(c2x, h * 0.79, '#3a86ff', Math.sin(t * 9) > 0.2);
    drawSideCar(c1x, h * 0.87, '#00f5d4', Math.sin(t * 12) > 0.0);
  }

  /** Chapter 3: Monument Canyon Sunset + Live Spinning 13B Wankel Rotary Combustion Chamber! */
  private drawChapter3Rotary(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#2b1108');
    sky.addColorStop(0.55, '#9e3b14');
    sky.addColorStop(1, '#ff9f1c');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // Red Mesa Sandstone Arch Silhouette
    ctx.strokeStyle = '#541e0d';
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.arc(w * 0.34, h * 0.88, h * 0.56, Math.PI, 0);
    ctx.stroke();

    ctx.fillStyle = '#241009';
    ctx.fillRect(-20, h * 0.76, w + 40, h * 0.30);

    // Live Mechanical 13B Wankel Triangular Rotor Hologram on Right Side!
    const rx = w * 0.73;
    const ry = h * 0.50;
    const rad = Math.min(w, h) * 0.31;

    ctx.save();
    ctx.translate(rx, ry);

    // Epitrochoid Housing Glow
    ctx.strokeStyle = 'rgba(255, 190, 11, 0.75)';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    for (let i = 0; i <= 64; i++) {
      const a = (i / 64) * Math.PI * 2;
      const hx = Math.cos(a) * rad * 1.04 + Math.cos(3 * a) * rad * 0.11;
      const hy = Math.sin(a) * rad * 0.94 + Math.sin(3 * a) * rad * 0.11;
      if (i === 0) ctx.moveTo(hx, hy);
      else ctx.lineTo(hx, hy);
    }
    ctx.closePath();
    ctx.stroke();

    // Ignition Flash when rotor apex passes spark plugs (left side)!
    const flash = Math.pow(Math.max(0, Math.sin(t * 11.0)), 4);
    if (flash > 0.15) {
      const fg = ctx.createRadialGradient(-rad * 0.65, 0, 2, -rad * 0.65, 0, rad * 0.7);
      fg.addColorStop(0, `rgba(255, 120, 20, ${0.85 * flash})`);
      fg.addColorStop(1, 'rgba(255, 120, 20, 0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.arc(-rad * 0.55, 0, rad * 0.7, 0, Math.PI * 2);
      ctx.fill();
    }

    //Eccentric Shaft + Spinning Reuleaux Triangular 13B Rotor!
    const eccAngle = t * 5.4;
    const rotorAngle = eccAngle / 3.0;
    const ex = Math.cos(eccAngle) * rad * 0.12;
    const ey = Math.sin(eccAngle) * rad * 0.12;

    ctx.translate(ex, ey);
    ctx.rotate(rotorAngle);
    ctx.fillStyle = 'rgba(255, 190, 11, 0.24)';
    ctx.strokeStyle = '#ffbe0b';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let v = 0; v < 3; v++) {
      const a0 = (v / 3) * Math.PI * 2;
      const a1 = ((v + 1) / 3) * Math.PI * 2;
      const vx0 = Math.cos(a0) * rad * 0.84;
      const vy0 = Math.sin(a0) * rad * 0.84;
      const vx1 = Math.cos(a1) * rad * 0.84;
      const vy1 = Math.sin(a1) * rad * 0.84;
      const midA = a0 + Math.PI / 3;
      const cx = Math.cos(midA) * rad * 0.62;
      const cy = Math.sin(midA) * rad * 0.62;
      if (v === 0) ctx.moveTo(vx0, vy0);
      ctx.quadraticCurveTo(cx, cy, vx1, vy1);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Internal Rotor Gear
    ctx.beginPath();
    ctx.arc(0, 0, rad * 0.26, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  /** Chapter 4: Cyberpunk Holo-Portal Rain + Deep-Sea Bioluminescent Abyssal Bubbles! */
  private drawChapter4NeonAbyss(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    const bg = ctx.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, '#16052b');
    bg.addColorStop(0.5, '#071c38');
    bg.addColorStop(1, '#033642');
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // Expanding Holographic Portal Rings
    for (let r = 0; r < 5; r++) {
      const prog = ((r / 5 + t * 0.38) % 1);
      const radius = 16 + prog * h * 0.85;
      ctx.strokeStyle = r % 2 === 0
        ? `rgba(0, 240, 255, ${(1 - prog) * 0.75})`
        : `rgba(255, 42, 133, ${(1 - prog) * 0.70})`;
      ctx.lineWidth = 2.5 + prog * 3;
      ctx.beginPath();
      ctx.arc(w * 0.50, h * 0.56, radius, Math.PI, 0);
      ctx.stroke();
    }

    // Rising Bioluminescent Bubbles & Cyber Rain Streaks
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (i % 2 === 0) {
        // Diagonal Neon Rain on left
        const rx = ((p.x * 0.6 + t * 0.25) % 0.65) * w;
        const ry = ((p.y + t * 1.4) % 1.0) * h;
        ctx.strokeStyle = 'rgba(0, 240, 255, 0.42)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(rx, ry);
        ctx.lineTo(rx - 8, ry + 16);
        ctx.stroke();
      } else {
        // Rising Abyssal Bubbles on right
        const bx = (0.45 + p.x * 0.52) * w + Math.sin(t * 2 + p.phase) * 8;
        const by = (1.0 - ((p.y + t * p.vy * 0.9) % 1.0)) * h;
        ctx.strokeStyle = 'rgba(6, 214, 160, 0.65)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(bx, by, p.size, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }

  /** Chapter 5: Polar Green Aurora Borealis Curtains Colliding with Volcanic Magma Embers! */
  private drawChapter5FireIce(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    const bg = ctx.createLinearGradient(0, 0, w, 0);
    bg.addColorStop(0, '#071b34');
    bg.addColorStop(0.5, '#1b1128');
    bg.addColorStop(1, '#4a1106');
    ctx.fillStyle = bg;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // Undulating Aurora Ribbon on Left
    ctx.strokeStyle = 'rgba(6, 214, 160, 0.48)';
    ctx.lineWidth = 18;
    ctx.beginPath();
    for (let x = 0; x < w * 0.62; x += 14) {
      const y = h * 0.34 + Math.sin(x * 0.02 + t * 1.8) * 18;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Glowing Lava Waves at Bottom Right
    ctx.fillStyle = 'rgba(255, 77, 0, 0.78)';
    ctx.beginPath();
    ctx.moveTo(w * 0.35, h + 10);
    for (let x = w * 0.35; x <= w + 20; x += 16) {
      const y = h * 0.80 + Math.sin(x * 0.03 - t * 3.2) * 8;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(w + 20, h + 10);
    ctx.closePath();
    ctx.fill();

    // Snowflakes vs Rising Volcanic Embers
    for (let i = 0; i < this.particles.length; i++) {
      const p = this.particles[i];
      if (i % 2 === 0) {
        const sx = (p.x * 0.52 * w + t * 24) % (w * 0.55);
        const sy = ((p.y + t * p.vy) % 1.0) * h;
        ctx.fillStyle = 'rgba(220, 245, 255, 0.8)';
        ctx.beginPath();
        ctx.arc(sx, sy, p.size * 0.6, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const ex = w * 0.48 + p.x * 0.52 * w + Math.sin(t * 3 + p.phase) * 10;
        const ey = (1.0 - ((p.y + t * p.vy * 1.3) % 1.0)) * h;
        ctx.fillStyle = '#ff9f1c';
        ctx.beginPath();
        ctx.arc(ex, ey, p.size * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  /** Chapter 6: Orbital Spaceport Launchpad Searchlights, Igniting Rocket Booster & V12 Showdown! */
  private drawChapter6Finale(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#040612');
    sky.addColorStop(0.65, '#14122e');
    sky.addColorStop(1, '#52291c');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // Twinkling Stars
    for (let i = 0; i < 24; i++) {
      const p = this.particles[i];
      const alpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 2.5 + p.phase));
      ctx.fillStyle = `rgba(255,255,255,${alpha.toFixed(2)})`;
      ctx.fillRect(p.x * w, p.y * h * 0.6, 2, 2);
    }

    // Sweeping Spaceport Searchlight Beams!
    for (const dir of [-1, 1]) {
      const baseX = dir < 0 ? w * 0.24 : w * 0.82;
      const sway = Math.sin(t * 1.1 + (dir < 0 ? 0 : 1.8)) * 0.38;
      ctx.save();
      ctx.translate(baseX, h * 0.88);
      ctx.rotate(sway);
      const beam = ctx.createLinearGradient(0, 0, 0, -h * 1.1);
      beam.addColorStop(0, 'rgba(255, 225, 150, 0.34)');
      beam.addColorStop(1, 'rgba(255, 225, 150, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.lineTo(6, 0);
      ctx.lineTo(44, -h * 1.1);
      ctx.lineTo(-44, -h * 1.1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Orbital Rocket on Pad-39 + Flickering Pre-Launch Ignition Plume!
    const rx = w * 0.72;
    const plumeR = 18 + Math.sin(t * 28) * 5;
    const pg = ctx.createRadialGradient(rx, h * 0.78, 2, rx, h * 0.78, plumeR * 2.2);
    pg.addColorStop(0, 'rgba(255, 240, 170, 0.95)');
    pg.addColorStop(0.45, 'rgba(255, 120, 20, 0.65)');
    pg.addColorStop(1, 'rgba(255, 80, 10, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(rx, h * 0.78, plumeR * 2.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(rx - 7, h * 0.22, 14, h * 0.54);
    ctx.beginPath();
    ctx.moveTo(rx - 7, h * 0.22);
    ctx.lineTo(rx, h * 0.11);
    ctx.lineTo(rx + 7, h * 0.22);
    ctx.fill();
    // Umbilical Gantry
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(rx + 12, h * 0.20, 10, h * 0.56);

    // Causeway Deck + Kuro's V12 Silhouette Headlights!
    ctx.fillStyle = '#0e111d';
    ctx.fillRect(-20, h * 0.80, w + 40, h * 0.25);
    const kx = w * 0.36 + Math.sin(t * 2.4) * 14;
    ctx.fillStyle = '#9b5de5';
    ctx.fillRect(kx - 28, h * 0.83, 56, 10);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(kx - 24, h * 0.85, 12, 3);
    ctx.fillRect(kx + 12, h * 0.85, 12, 3);
  }

  /** Chapter 3: Giant Redwood Skywalk, 55m Sequoia Trunks, Volumetric Sunbeams & Superbike! */
  private drawChapterRedwood(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0d2b24');
    sky.addColorStop(0.55, '#1e4d3b');
    sky.addColorStop(1, '#688f4e');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // Towering Giant Sequoia Trunks & Volumetric Sunbeam Shafts
    const trunks = [0.08, 0.23, 0.41, 0.63, 0.81, 0.93];
    for (let i = 0; i < trunks.length; i++) {
      const tx = w * trunks[i] + Math.sin(t * 0.4 + i) * 3;
      const tw = 22 + (i % 3) * 10;
      ctx.fillStyle = i % 2 === 0 ? '#2b1912' : '#3a2218';
      ctx.fillRect(tx - tw * 0.5, -10, tw, h * 0.85);
    }

    for (let b = 0; b < 4; b++) {
      const bx = w * (0.18 + b * 0.22);
      ctx.save();
      ctx.translate(bx, -10);
      ctx.rotate(0.32 + Math.sin(t * 0.7 + b) * 0.04);
      const beam = ctx.createLinearGradient(0, 0, 0, h * 1.15);
      beam.addColorStop(0, 'rgba(255, 240, 165, 0.26)');
      beam.addColorStop(1, 'rgba(255, 240, 165, 0.0)');
      ctx.fillStyle = beam;
      ctx.fillRect(-18, 0, 36, h * 1.15);
      ctx.restore();
    }

    // Timber-and-Steel Elevated Skywalk Deck + Carving Emerald Superbike
    ctx.fillStyle = '#181c1a';
    ctx.fillRect(-20, h * 0.74, w + 40, h * 0.30);
    ctx.strokeStyle = '#52b788';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.75);
    ctx.lineTo(w, h * 0.75);
    ctx.stroke();

    const bx = w * 0.48 + Math.sin(t * 2.6) * 52;
    const lean = Math.cos(t * 2.6) * 0.24;
    ctx.save();
    ctx.translate(bx, h * 0.86);
    ctx.rotate(lean);
    ctx.fillStyle = '#52b788';
    ctx.fillRect(-7, -22, 14, 22);
    ctx.fillStyle = '#ff2a55';
    ctx.fillRect(-4, -14, 8, 3);
    ctx.restore();
  }

  /** Chapter 7: Celestial Sky Ruins, Floating Marble Temple Colonnades & Golden Cloud Sea! */
  private drawChapterSkyRuins(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#0f3460');
    sky.addColorStop(0.58, '#38bdf8');
    sky.addColorStop(1, '#fef3c7');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // Floating Golden Obelisks
    for (let i = 0; i < 4; i++) {
      const ox = w * (0.16 + i * 0.23);
      const oy = h * 0.28 + Math.sin(t * 1.4 + i * 1.5) * 9;
      ctx.fillStyle = '#f8fafc';
      ctx.beginPath();
      ctx.moveTo(ox, oy - 18);
      ctx.lineTo(ox + 9, oy);
      ctx.lineTo(ox, oy + 22);
      ctx.lineTo(ox - 9, oy);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#ffd166';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Billowing Stratosphere Cloud Deck + Marble Viaduct Arch
    ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
    for (let c = 0; c < 9; c++) {
      const cx = ((c / 8) * w + t * 18) % (w + 80) - 40;
      ctx.beginPath();
      ctx.arc(cx, h * 0.78 + Math.sin(c + t) * 5, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(w * 0.24, h * 0.26, 12, h * 0.54);
    ctx.fillRect(w * 0.76, h * 0.26, 12, h * 0.54);
    ctx.fillStyle = '#ffd166';
    ctx.fillRect(w * 0.22, h * 0.23, w * 0.56 + 12, 8);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-20, h * 0.79, w + 40, h * 0.24);
  }

  /** Chapter 8: 1986 Synthwave OutRun Sliced Sun, Chrome Pyramid & Scrolling Magenta Laser Grid! */
  private drawChapterSynthgrid(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.66);
    sky.addColorStop(0, '#09021c');
    sky.addColorStop(0.55, '#3b0764');
    sky.addColorStop(1, '#ff2a85');
    ctx.fillStyle = sky;
    ctx.fillRect(-20, -20, w + 40, h + 40);

    // Iconic 1980s Sliced OutRun Sun
    const sunGrad = ctx.createLinearGradient(0, h * 0.16, 0, h * 0.62);
    sunGrad.addColorStop(0, '#ffe66d');
    sunGrad.addColorStop(1, '#ff2a85');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(w * 0.5, h * 0.44, h * 0.26, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#240542';
    for (let s = 0; s < 5; s++) {
      const sy = h * (0.43 + s * 0.045);
      ctx.fillRect(w * 0.30, sy, w * 0.40, 2 + s * 1.1);
    }

    // Horizon Floor + Scrolling Perspective Laser Grid
    const hy = h * 0.64;
    ctx.fillStyle = '#0b031d';
    ctx.fillRect(-20, hy, w + 40, h - hy + 20);
    ctx.strokeStyle = '#ff2a85';
    ctx.lineWidth = 1.6;
    for (let i = -6; i <= 6; i++) {
      ctx.beginPath();
      ctx.moveTo(w * 0.5 + i * 14, hy);
      ctx.lineTo(w * 0.5 + i * 95, h + 10);
      ctx.stroke();
    }
    ctx.strokeStyle = '#00f0ff';
    for (let r = 0; r < 6; r++) {
      const p = ((r / 6 + t * 0.9) % 1);
      const y = hy + p * p * (h - hy);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
  }

  /** Chapter 10: Lunar Crater Moonbase, Starlit Vacuum, Giant Blue Earthrise & Geodesic Biodomes! */
  private drawChapterLunarFinale(ctx: CanvasRenderingContext2D, w: number, h: number, t: number): void {
    ctx.fillStyle = '#030611';
    ctx.fillRect(-20, -20, w + 40, h + 40);

    for (let i = 0; i < 30; i++) {
      const p = this.particles[i % this.particles.length];
      ctx.fillStyle = i % 3 === 0 ? '#90e0ef' : '#ffffff';
      ctx.fillRect(p.x * w, p.y * h * 0.62, 2, 2);
    }

    // Glowing Giant Blue Earthrise above Lunar Horizon!
    const ex = w * 0.66;
    const ey = h * 0.34 + Math.sin(t * 0.5) * 3;
    const er = h * 0.22;
    const earthGlow = ctx.createRadialGradient(ex, ey, er * 0.6, ex, ey, er * 1.55);
    earthGlow.addColorStop(0, 'rgba(72, 202, 228, 0.45)');
    earthGlow.addColorStop(1, 'rgba(72, 202, 228, 0)');
    ctx.fillStyle = earthGlow;
    ctx.beginPath();
    ctx.arc(ex, ey, er * 1.55, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#0284c7';
    ctx.beginPath();
    ctx.arc(ex, ey, er, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.arc(ex - er * 0.25, ey - er * 0.15, er * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    ctx.fillRect(ex - er * 0.6, ey + er * 0.12, er * 1.1, 4);

    // Lunar Regolith Surface + Glowing Geodesic Biodome + Crimson Tail-Lamp Ribbons!
    ctx.fillStyle = '#334155';
    ctx.fillRect(-20, h * 0.68, w + 40, h * 0.36);
    ctx.strokeStyle = '#48cae4';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(w * 0.25, h * 0.68, 38, Math.PI, 0);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.moveTo(w * 0.44, h * 0.68);
    ctx.lineTo(w * 0.56, h * 0.68);
    ctx.lineTo(w * 0.84, h + 10);
    ctx.lineTo(w * 0.16, h + 10);
    ctx.closePath();
    ctx.fill();

    // Twin V12 & AE86/H2R Crimson Light Trails Racing Side-by-Side!
    const c1 = w * 0.43 + Math.sin(t * 2.2) * 10;
    const c2 = w * 0.58 + Math.cos(t * 2.4) * 10;
    ctx.strokeStyle = '#ff2a55';
    ctx.lineWidth = 3;
    for (const cx of [c1 - 8, c1 + 8, c2 - 8, c2 + 8]) {
      ctx.beginPath();
      ctx.moveTo(cx, h * 0.82);
      ctx.lineTo(cx + (cx - w * 0.5) * 0.45, h + 6);
      ctx.stroke();
    }
  }
}

/**
 * Typewriter Text & Live Equalizer Controller for Animated Story Banner & Cutscene Modal!
 */
export class StoryTypewriter {
  private timerId = 0;
  private fullText = '';
  private charIdx = 0;
  private targetEl: HTMLElement | null = null;
  private wrapEl: HTMLElement | null = null;
  private pitchHz = 500;
  private externalVoiceActive = false;
  private onBlip?: (pitchHz: number) => void;
  private onDone?: () => void;

  setExternalVoiceActive(active: boolean): void {
    this.externalVoiceActive = active;
    if (active) {
      this.wrapEl?.classList.add('story-speaking');
    } else if (!this.isTyping) {
      this.wrapEl?.classList.remove('story-speaking');
    }
  }

  start(
    targetEl: HTMLElement,
    wrapEl: HTMLElement | null,
    text: string,
    pitchHz: number = 500,
    onBlip?: (pitchHz: number) => void,
    onDone?: () => void
  ): void {
    this.stop();
    this.targetEl = targetEl;
    this.wrapEl = wrapEl;
    this.fullText = text;
    this.charIdx = Math.min(text.length, 4);
    this.pitchHz = pitchHz;
    this.onBlip = onBlip;
    this.onDone = onDone;

    this.targetEl.textContent = this.fullText.slice(0, this.charIdx);
    this.wrapEl?.classList.add('story-speaking');

    const startMs = performance.now();
    let lastBlipStep = 0;

    this.timerId = window.setInterval(() => {
      if (!this.targetEl || !this.targetEl.isConnected) {
        this.stop();
        return;
      }
      const elapsedSec = (performance.now() - startMs) * 0.001;
      this.charIdx = Math.min(this.fullText.length, Math.max(2, Math.floor(elapsedSec * 72)));
      this.targetEl.textContent = this.fullText.slice(0, this.charIdx);
      const blipStep = Math.floor(this.charIdx / 6);
      if (blipStep > lastBlipStep) {
        lastBlipStep = blipStep;
        this.onBlip?.(this.pitchHz);
      }
      if (this.charIdx >= this.fullText.length) {
        this.completeImmediately();
      }
    }, 24);
  }

  get isTyping(): boolean {
    return this.timerId !== 0 && this.charIdx < this.fullText.length;
  }

  completeImmediately(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = 0;
    }
    if (this.targetEl) {
      this.targetEl.textContent = this.fullText;
    }
    if (!this.externalVoiceActive) {
      this.wrapEl?.classList.remove('story-speaking');
    }
    const doneCb = this.onDone;
    this.onDone = undefined;
    doneCb?.();
  }

  stop(): void {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = 0;
    }
    this.externalVoiceActive = false;
    this.wrapEl?.classList.remove('story-speaking');
  }
}

export function buildEqualizerBarsHtml(): string {
  return `
    <div class="comms-eq" aria-hidden="true">
      <span></span><span></span><span></span><span></span><span></span><span></span><span></span><span></span>
    </div>
  `;
}

export function getSpeakerAvatarId(speakerName: string, fallback: CharacterAvatarId): CharacterAvatarId {
  const s = speakerName.toLowerCase();
  if (s.includes('kenji')) return 'kenji';
  if (s.includes('reina')) return 'reina';
  if (s.includes('sora')) return 'sora';
  if (s.includes('ryosuke')) return 'ryosuke';
  if (s.includes('nova')) return 'nova';
  if (s.includes('viktor')) return 'viktor';
  if (s.includes('elena')) return 'elena';
  if (s.includes('cipher')) return 'cipher';
  if (s.includes('kuro')) return 'kuro';
  if (s.includes('you') || s.includes('driver')) return 'driver';
  return fallback;
}

export function renderChapterCutsceneModalHtml(
  chap: CareerChapter,
  beatIdx: number,
  voiceEnabled: boolean = true
): string {
  const beat = chap.cutsceneBeats[beatIdx] ?? chap.cutsceneBeats[0];
  const dots = chap.cutsceneBeats
    .map((_, idx) => `<span class="cs-dot ${idx === beatIdx ? 'active' : (idx < beatIdx ? 'done' : '')}"></span>`)
    .join('');
  const isLast = beatIdx >= chap.cutsceneBeats.length - 1;

  return `
    <div class="cutscene-overlay" id="career-cutscene-modal" style="--accent:${beat.accentHex}">
      <div class="cutscene-theater">
        <div class="cutscene-topbar">
          <div class="cs-kicker">
            <span class="cs-live-dot"></span> VOICED STORY TRANSMISSION · ${chap.title}
          </div>
          <div class="cs-top-actions">
            <button type="button" class="sec-btn cs-skip-btn" id="btn-cs-voice-replay" title="Replay Character Voice">🔁 REPLAY</button>
            <button type="button" class="sec-btn cs-skip-btn" id="btn-cs-voice-toggle">
              ${voiceEnabled ? '🔊 VOICE: ON' : '🔇 VOICE: OFF'}
            </button>
            <button type="button" class="sec-btn cs-skip-btn" id="btn-cs-skip">SKIP ⏭</button>
          </div>
        </div>

        <div class="cutscene-stage-wrap">
          <canvas id="cutscene-live-canvas" class="cutscene-canvas"></canvas>
          <div class="cutscene-letterbox-vignette"></div>
          <div class="cutscene-chapter-watermark">${chap.subtitle.toUpperCase()}</div>
        </div>

        <div class="cutscene-dialogue-deck" id="cs-dialogue-wrap">
          <div class="cs-avatar-frame" id="cs-avatar-slot">
            ${renderCharacterAvatarSvg(beat.avatarId, beat.accentHex)}
            <div class="cs-scanlines"></div>
          </div>

          <div class="cs-speech-col">
            <div class="cs-speaker-row">
              <div>
                <strong class="cs-speaker-name" id="cs-speaker-name">${beat.speaker}</strong>
                <span class="cs-speaker-role" id="cs-speaker-role">${beat.role}</span>
              </div>
              ${buildEqualizerBarsHtml()}
            </div>
            <p class="cs-speech-text"><span id="cs-typewriter-txt"></span><span class="tw-cursor">▌</span></p>

            <div class="cs-controls-row">
              <div class="cs-dots" id="cs-progress-dots">${dots}</div>
              <button type="button" class="primary-btn" id="btn-cs-next">
                ${isLast ? '🏁 ENTER CHAPTER MISSIONS' : 'NEXT TRANSMISSION ▶'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
