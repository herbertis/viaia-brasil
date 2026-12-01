import React, { useEffect, useRef } from 'react';

interface AntigravityHomeCanvasProps {
  theme: 'light' | 'dark';
  reduceMotion?: boolean;
}

type GlyphKind = 'dot' | 'plane' | 'car' | 'ship';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  alpha: number;
  colorIndex: number;
  kind: GlyphKind;
  angle: number;
  spin: number;
  phase: number;
}

const LIGHT_COLORS = ['#0071e3', '#0ea5e9', '#14b8a6', '#6366f1', '#0284c7'];
const DARK_COLORS = ['#38bdf8', '#2dd4bf', '#818cf8', '#60a5fa', '#34d399'];

function drawPlaneGlyph(ctx: CanvasRenderingContext2D, size: number) {
  ctx.beginPath();
  ctx.moveTo(size, 0);
  ctx.lineTo(-size * 0.2, -size * 0.25);
  ctx.lineTo(-size * 0.55, -size * 0.95);
  ctx.lineTo(-size * 0.85, -size * 0.95);
  ctx.lineTo(-size * 0.55, -size * 0.18);
  ctx.lineTo(-size * 0.95, -size * 0.15);
  ctx.lineTo(-size * 1.15, -size * 0.45);
  ctx.lineTo(-size * 1.25, -size * 0.45);
  ctx.lineTo(-size * 1.08, 0);
  ctx.lineTo(-size * 1.25, size * 0.45);
  ctx.lineTo(-size * 1.15, size * 0.45);
  ctx.lineTo(-size * 0.95, size * 0.15);
  ctx.lineTo(-size * 0.55, size * 0.18);
  ctx.lineTo(-size * 0.85, size * 0.95);
  ctx.lineTo(-size * 0.55, size * 0.95);
  ctx.lineTo(-size * 0.2, size * 0.25);
  ctx.closePath();
  ctx.fill();
}

function drawCarGlyph(ctx: CanvasRenderingContext2D, size: number) {
  const s = size * 0.85;
  ctx.lineWidth = 1.35;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-s * 1.05, s * 0.25);
  ctx.lineTo(-s * 0.9, -s * 0.12);
  ctx.lineTo(-s * 0.45, -s * 0.52);
  ctx.lineTo(s * 0.45, -s * 0.52);
  ctx.lineTo(s * 0.88, -s * 0.12);
  ctx.lineTo(s * 1.08, s * 0.25);
  ctx.closePath();
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(-s * 0.55, s * 0.34, s * 0.2, 0, Math.PI * 2);
  ctx.arc(s * 0.55, s * 0.34, s * 0.2, 0, Math.PI * 2);
  ctx.stroke();
}

function drawShipGlyph(ctx: CanvasRenderingContext2D, size: number) {
  const s = size * 0.88;
  ctx.lineWidth = 1.35;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  // Casco
  ctx.beginPath();
  ctx.moveTo(-s, s * 0.05);
  ctx.lineTo(s, s * 0.05);
  ctx.lineTo(s * 0.72, s * 0.52);
  ctx.lineTo(-s * 0.72, s * 0.52);
  ctx.closePath();
  ctx.stroke();
  // Cabine
  ctx.beginPath();
  ctx.moveTo(-s * 0.45, s * 0.05);
  ctx.lineTo(-s * 0.35, -s * 0.38);
  ctx.lineTo(s * 0.35, -s * 0.38);
  ctx.lineTo(s * 0.45, s * 0.05);
  ctx.stroke();
}

/**
 * Campo gravitacional estilo Google Antigravity:
 * Bolinhas luminosas flutuantes com resposta suave ao ponteiro + micro-ícones sutis
 * de avião, carro e navio deslizando pela periferia da Home.
 */
export const AntigravityHomeCanvas: React.FC<AntigravityHomeCanvasProps> = ({
  theme,
  reduceMotion = false,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion =
      reduceMotion || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const palette = theme === 'dark' ? DARK_COLORS : LIGHT_COLORS;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const isMobile = width < 640;
    const dotCount = isMobile ? 26 : 44;
    const glyphKinds: GlyphKind[] = ['plane', 'car', 'ship', 'plane', 'car', 'ship'];

    const particles: Particle[] = [];
    for (let i = 0; i < dotCount; i += 1) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.34,
        vy: (Math.random() - 0.5) * 0.34,
        radius: 1.8 + Math.random() * 2.9,
        alpha: (theme === 'dark' ? 0.28 : 0.22) + Math.random() * 0.34,
        colorIndex: i % palette.length,
        kind: 'dot',
        angle: Math.random() * Math.PI * 2,
        spin: 0,
        phase: Math.random() * Math.PI * 2,
      });
    }

    // Micro-ícones de viagem flutuando suavemente na periferia
    const glyphTotal = isMobile ? 3 : glyphKinds.length;
    for (let g = 0; g < glyphTotal; g += 1) {
      const side = g % 2 === 0 ? 0.08 + Math.random() * 0.18 : 0.74 + Math.random() * 0.18;
      particles.push({
        x: width * side,
        y: height * (0.14 + (g / glyphTotal) * 0.72),
        vx: (g % 2 === 0 ? 1 : -1) * (0.18 + Math.random() * 0.14),
        vy: (Math.random() - 0.5) * 0.14,
        radius: 7.5 + (g % 2) * 1.5,
        alpha: theme === 'dark' ? 0.3 : 0.24,
        colorIndex: g % palette.length,
        kind: glyphKinds[g],
        angle: 0,
        spin: (Math.random() - 0.5) * 0.004,
        phase: Math.random() * Math.PI * 2,
      });
    }

    const pointer = { x: -9999, y: -9999, active: false };
    const onPointerMove = (event: PointerEvent) => {
      pointer.x = event.clientX;
      pointer.y = event.clientY;
      pointer.active = true;
    };
    const onPointerLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('resize', resize);
    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('pointerleave', onPointerLeave, { passive: true });

    let rafId = 0;
    let tick = 0;

    const renderFrame = (animate: boolean) => {
      ctx.clearRect(0, 0, width, height);
      tick += 0.012;

      const centerX = width * 0.5;
      const centerY = height * 0.48;
      const safeRadiusX = Math.min(width * 0.39, 410);
      const safeRadiusY = Math.min(height * 0.37, 290);

      for (const p of particles) {
        if (animate) {
          p.x += p.vx + Math.sin(tick + p.phase) * 0.09;
          p.y += p.vy + Math.cos(tick * 0.85 + p.phase) * 0.08;

          // Repulsão antigravidade sutil em torno do cursor
          if (pointer.active) {
            const dx = p.x - pointer.x;
            const dy = p.y - pointer.y;
            const distSq = dx * dx + dy * dy;
            const influence = 135;
            if (distSq > 4 && distSq < influence * influence) {
              const dist = Math.sqrt(distSq);
              const force = ((influence - dist) / influence) * 0.42;
              p.x += (dx / dist) * force;
              p.y += (dy / dist) * force;
            }
          }

          // Wrap suave pelas bordas
          const margin = 26;
          if (p.x < -margin) p.x = width + margin;
          if (p.x > width + margin) p.x = -margin;
          if (p.y < -margin) p.y = height + margin;
          if (p.y > height + margin) p.y = -margin;
        }

        // Zona central limpa: impede bolinhas e ícones de passar em cima dos textos
        const nx = (p.x - centerX) / safeRadiusX;
        const ny = (p.y - centerY) / safeRadiusY;
        const centerDist = Math.sqrt(nx * nx + ny * ny);
        if (centerDist < 0.92) continue;
        const centerFade = Math.min(1, (centerDist - 0.92) / 0.48);

        const color = palette[p.colorIndex];
        ctx.save();
        ctx.globalAlpha = p.alpha * centerFade;
        ctx.fillStyle = color;
        ctx.strokeStyle = color;

        if (p.kind === 'dot') {
          const pulse = animate ? 1 + Math.sin(tick * 1.4 + p.phase) * 0.16 : 1;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius * pulse, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.translate(p.x, p.y);
          if (p.kind === 'plane') {
            ctx.rotate(Math.atan2(p.vy, p.vx));
            drawPlaneGlyph(ctx, p.radius);
          } else if (p.kind === 'car') {
            ctx.rotate(Math.sin(tick + p.phase) * 0.07);
            drawCarGlyph(ctx, p.radius);
          } else {
            ctx.rotate(Math.sin(tick * 1.2 + p.phase) * 0.08);
            drawShipGlyph(ctx, p.radius);
          }
        }
        ctx.restore();
      }

      // Linhas constelação ultra-sutis entre bolinhas próximas (somente na periferia)
      ctx.save();
      ctx.lineWidth = 0.75;
      const maxLinkDist = 112;
      for (let i = 0; i < dotCount; i += 1) {
        const a = particles[i];
        const adx = (a.x - centerX) / safeRadiusX;
        const ady = (a.y - centerY) / safeRadiusY;
        if (Math.sqrt(adx * adx + ady * ady) < 1.05) continue;
        for (let j = i + 1; j < dotCount; j += 1) {
          const b = particles[j];
          const bdx = (b.x - centerX) / safeRadiusX;
          const bdy = (b.y - centerY) / safeRadiusY;
          if (Math.sqrt(bdx * bdx + bdy * bdy) < 1.05) continue;
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const distSq = dx * dx + dy * dy;
          if (distSq < maxLinkDist * maxLinkDist) {
            const dist = Math.sqrt(distSq);
            const strength = (1 - dist / maxLinkDist) * (theme === 'dark' ? 0.12 : 0.09);
            ctx.strokeStyle = palette[a.colorIndex];
            ctx.globalAlpha = strength;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      ctx.restore();
    };

    if (reducedMotion) {
      renderFrame(false);
    } else {
      const loop = () => {
        renderFrame(true);
        rafId = window.requestAnimationFrame(loop);
      };
      rafId = window.requestAnimationFrame(loop);
    }

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerleave', onPointerLeave);
    };
  }, [theme, reduceMotion]);

  return (
    <canvas
      ref={canvasRef}
      className="antigravity-home-canvas"
      aria-hidden="true"
    />
  );
};
