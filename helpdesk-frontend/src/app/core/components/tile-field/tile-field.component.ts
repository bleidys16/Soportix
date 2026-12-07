import {
  Component, Input, ElementRef, ViewChild,
  AfterViewInit, OnDestroy, ChangeDetectionStrategy,
  NgZone,
} from '@angular/core';

// ─── Mulberry32 PRNG ──────────────────────────────────────────────────────────
function mulberry32(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ─── Color helpers ────────────────────────────────────────────────────────────
function hexToRgb(hex: string): [number, number, number] {
  const m = hex.replace('#', '').match(/.{2}/g)!;
  return [parseInt(m[0], 16), parseInt(m[1], 16), parseInt(m[2], 16)];
}

function lerpColor(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexToRgb(a);
  const [br, bg, bb] = hexToRgb(b);
  return `rgb(${Math.round(ar + (br - ar) * t)},${Math.round(ag + (bg - ag) * t)},${Math.round(ab + (bb - ab) * t)})`;
}

function triLerpColor(a: string, b: string, c: string, t: number): string {
  return t < 0.78
    ? lerpColor(a, b, t / 0.78)
    : lerpColor(b, c, (t - 0.78) / 0.22);
}

function hexToRgba(hex: string, alpha: number): string {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

// ─── Palettes ─────────────────────────────────────────────────────────────────
const PALETTES = {
  dark:  { off: '#0d1540', mid: '#4d2fb2', hot: '#ff6f61', glow: '#ff7a65' },
  light: { off: '#dce3f5', mid: '#1e2f7a', hot: '#5b3fd0', glow: '#5b3fd0' },
} as const;

// ─── Types ────────────────────────────────────────────────────────────────────
interface Tile  { base: number; phase: number; speed: number; hover: number; }
interface Wave  { x: number; y: number; born: number; }
interface Reg   { el: EventTarget; type: string; fn: EventListener; }

@Component({
  selector: 'app-tile-field',
  standalone: true,
  template: `<canvas #c aria-hidden="true" style="display:block;width:100%;height:100%"></canvas>`,
  styles: [`:host { display: block; pointer-events: none; width: 100%; height: 100%; }`],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TileFieldComponent implements AfterViewInit, OnDestroy {
  @Input() cols   = 6;
  @Input() rows   = 6;
  @Input() variant: 'dark' | 'light' = 'dark';
  @Input() rotate = 0;
  @Input() seed   = 7;
  /** El ancho fija el tamaño de ficha y se agregan filas hasta llenar el alto. */
  @Input() cover  = false;

  @ViewChild('c') canvasRef!: ElementRef<HTMLCanvasElement>;

  // geometry (recalculated on resize)
  private step = 0;
  private side = 0;
  private rad  = 0;    // corner radius
  private ox   = 0;    // grid origin x
  private oy   = 0;    // grid origin y

  // state
  private tiles: Tile[][] = [];
  private waves: Wave[]   = [];
  private cursor = { x: -99999, y: -99999 };

  // animation
  private rafId   = 0;
  private lastT   = 0;
  private visible = true;
  private reduced = false;
  private drawn   = false;   // static frame drawn flag

  // observers + listeners
  private ro!: ResizeObserver;
  private io!: IntersectionObserver;
  private regs: Reg[] = [];

  constructor(private zone: NgZone) {}

  // ─── Lifecycle ──────────────────────────────────────────────────────────────
  ngAfterViewInit() {
    this.reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.resize();
    this.watchResize();
    this.watchVisibility();
    if (!this.reduced) this.attachEvents();
    this.zone.runOutsideAngular(() => this.loop(performance.now()));
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.rafId);
    this.ro?.disconnect();
    this.io?.disconnect();
    for (const { el, type, fn } of this.regs)
      el.removeEventListener(type, fn);
  }

  // ─── Tile init ──────────────────────────────────────────────────────────────
  private buildTiles(rows: number) {
    const rng = mulberry32(this.seed);
    this.tiles = Array.from({ length: rows }, () =>
      Array.from({ length: this.cols }, () => {
        const r = rng();
        const base = r < 0.45 ? 0 : r < 0.62 ? 1 : r < 0.82 ? 0.5 : 0.18;
        return { base, phase: rng() * Math.PI * 2, speed: 0.6 + rng() * 1.4, hover: 0 };
      })
    );
  }

  // ─── Geometry ───────────────────────────────────────────────────────────────
  private resize() {
    const cv   = this.canvasRef.nativeElement;
    const dpr  = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = cv.offsetWidth;
    const cssH = cv.offsetHeight;
    cv.width   = cssW * dpr;
    cv.height  = cssH * dpr;

    const factor = this.rotate !== 0 ? 0.86 : 0.94;
    this.step = (this.cover ? cssW / this.cols : Math.min(cssW / this.cols, cssH / this.rows)) * factor;
    const rows = this.cover && this.step > 0
      ? Math.max(this.rows, Math.ceil(cssH / this.step) + 1)
      : this.rows;
    if (rows !== this.tiles.length) this.buildTiles(rows);
    this.side = this.step * 0.88;
    this.rad  = this.side * 0.3;
    this.ox   = (cssW - this.cols * this.step) / 2;
    this.oy   = (cssH - rows * this.step) / 2;
    this.drawn = false;
  }

  // ─── Observers ──────────────────────────────────────────────────────────────
  private watchResize() {
    this.ro = new ResizeObserver(() => {
      this.resize();
      if (this.reduced && !this.drawn) { this.drawFrame(0, 0); this.drawn = true; }
    });
    this.ro.observe(this.canvasRef.nativeElement);
  }

  private watchVisibility() {
    this.io = new IntersectionObserver(entries => {
      this.visible = entries[0].isIntersecting;
      if (this.visible && !this.reduced) {
        this.zone.runOutsideAngular(() => { this.lastT = 0; this.loop(performance.now()); });
      }
    }, { threshold: 0 });
    this.io.observe(this.canvasRef.nativeElement);
  }

  // ─── Events ─────────────────────────────────────────────────────────────────
  private reg(el: EventTarget, type: string, fn: EventListener) {
    el.addEventListener(type, fn, { passive: true } as AddEventListenerOptions);
    this.regs.push({ el, type, fn });
  }

  private toCanvas(cx: number, cy: number): { x: number; y: number } {
    const cv   = this.canvasRef.nativeElement;
    const rect = cv.getBoundingClientRect();
    let x = cx - rect.left;
    let y = cy - rect.top;
    if (this.rotate !== 0) {
      const a  = -(this.rotate * Math.PI) / 180;
      const mx = rect.width  / 2;
      const my = rect.height / 2;
      const dx = x - mx, dy = y - my;
      x = dx * Math.cos(a) - dy * Math.sin(a) + mx;
      y = dx * Math.sin(a) + dy * Math.cos(a) + my;
    }
    return { x, y };
  }

  private attachEvents() {
    this.reg(window, 'pointermove', (e: Event) => {
      const pe = e as PointerEvent;
      if (pe.pointerType === 'mouse' || pe.pointerType === 'pen') {
        const { x, y } = this.toCanvas(pe.clientX, pe.clientY);
        this.cursor = { x, y };
      }
    });

    this.reg(window, 'pointerdown', (e: Event) => {
      const pe = e as PointerEvent;
      const { x, y } = this.toCanvas(pe.clientX, pe.clientY);
      if (this.waves.length >= 4) this.waves.shift();
      this.waves.push({ x, y, born: performance.now() });
    });

    this.reg(window, 'pointerup', (e: Event) => {
      if ((e as PointerEvent).pointerType === 'touch')
        this.cursor = { x: -99999, y: -99999 };
    });

    this.reg(document, 'mouseleave', () => {
      this.cursor = { x: -99999, y: -99999 };
    });
  }

  // ─── RAF loop ───────────────────────────────────────────────────────────────
  private loop(t: number) {
    if (!this.visible) return;
    if (this.reduced) {
      if (!this.drawn) { this.drawFrame(t, 0); this.drawn = true; }
      return;
    }
    const dt = this.lastT ? Math.min(t - this.lastT, 64) : 16;
    this.lastT = t;
    this.drawFrame(t, dt);
    this.rafId = requestAnimationFrame(ts => this.loop(ts));
  }

  // ─── Render ─────────────────────────────────────────────────────────────────
  private drawFrame(t: number, dt: number) {
    const cv  = this.canvasRef.nativeElement;
    const ctx = cv.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w   = cv.offsetWidth;
    const h   = cv.offsetHeight;
    const pal = PALETTES[this.variant];

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    if (this.rotate !== 0) {
      ctx.translate(w / 2, h / 2);
      ctx.rotate((this.rotate * Math.PI) / 180);
      ctx.translate(-w / 2, -h / 2);
    }

    // expire waves
    const now = performance.now();
    this.waves = this.waves.filter(wv => now - wv.born < 1500);

    const sigma   = this.step * 1.25;
    const sigma2  = 2 * sigma * sigma;
    const waveSig = this.step * 0.8;

    for (let row = 0; row < this.tiles.length; row++) {
      for (let col = 0; col < this.cols; col++) {
        const tile = this.tiles[row][col];

        // tile center
        const cx = this.ox + col * this.step + this.step / 2;
        const cy = this.oy + row * this.step + this.step / 2;

        // ── Breathing
        const amb = 0.12 * (0.5 + 0.5 * Math.sin(t * 0.0011 + tile.phase + col * 0.5 + row * 0.35));

        // ── Flash
        const s   = Math.sin(t * 0.0006 * tile.speed + tile.phase * 3);
        const flash = s > 0.82 ? ((s - 0.82) / 0.18) * 0.55 : 0;
        const totalAmb = amb + flash;

        // ── Cursor hover
        const dx = this.cursor.x - cx;
        const dy = this.cursor.y - cy;
        const hoverTarget = Math.exp(-(dx * dx + dy * dy) / sigma2);
        if (!this.reduced && dt > 0)
          tile.hover += (hoverTarget - tile.hover) * (1 - Math.exp(-dt / 120));
        else
          tile.hover = hoverTarget;

        // ── Waves
        let waveVal = 0;
        for (const wv of this.waves) {
          const age   = now - wv.born;
          const r     = age * 0.55;
          const dist  = Math.hypot(cx - wv.x, cy - wv.y);
          const diff  = dist - r;
          const wv2   = Math.exp(-(diff * diff) / (2 * waveSig * waveSig));
          waveVal = Math.max(waveVal, wv2 * (1 - age / 1500));
        }

        // ── Composite
        const level = Math.min(1, Math.max(tile.base + totalAmb, tile.hover, waveVal));
        const scale = 1 + 0.16 * tile.hover + 0.10 * Math.min(waveVal, 1) + 0.03 * amb;
        const lift  = Math.max(tile.hover, waveVal);

        const drawSide = this.side * scale;
        const drawRad  = this.rad  * scale;
        const tx = cx - drawSide / 2;
        const ty = cy - drawSide / 2;

        ctx.save();

        if (lift > 0.15 || level > 0.85) {
          const glowHex = level > 0.78 ? pal.glow : '#8b6de0';
          ctx.shadowColor = hexToRgba(glowHex, 0.55 * Math.max(lift, 0.5));
          ctx.shadowBlur  = 8 + 26 * lift;
        }

        ctx.fillStyle = triLerpColor(pal.off, pal.mid, pal.hot, level);
        this.rrect(ctx, tx, ty, drawSide, drawSide, drawRad);
        ctx.fill();
        ctx.restore();
      }
    }

    // reset transform
    ctx.setTransform(1, 0, 0, 1, 0, 0);
  }

  private rrect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
