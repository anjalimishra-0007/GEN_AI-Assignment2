"use client";

import { useEffect, useRef } from "react";

interface WebGraphCanvasProps {
  progress: number; // 0.0 to 1.0 across the scroll intro
}

interface NodePoint {
  baseX: number;
  baseY: number;
  vx: number;
  vy: number;
  radius: number;
  group: number; // 0: noise, 1: signal, 2: core
  phase: number;
}

const NODE_COUNT = 54;

function createNodes(): NodePoint[] {
  const nodes: NodePoint[] = [];
  for (let i = 0; i < NODE_COUNT; i++) {
    const angle = (i / NODE_COUNT) * Math.PI * 2 + (i % 3) * 0.4;
    const dist = 0.16 + ((i * 37) % 100) / 260;
    nodes.push({
      baseX: 0.5 + Math.cos(angle) * dist,
      baseY: 0.5 + Math.sin(angle) * dist,
      vx: Math.cos(i * 1.7) * 0.00018,
      vy: Math.sin(i * 2.3) * 0.00018,
      radius: i % 5 === 0 ? 4.5 : 2.5 + (i % 3),
      group: i % 4 === 0 ? 0 : i % 3 === 0 ? 2 : 1,
      phase: i * 0.45,
    });
  }
  return nodes;
}

export function WebGraphCanvas({ progress }: WebGraphCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const progressRef = useRef(progress);
  progressRef.current = progress;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const nodes = createNodes();
    let rafId = 0;
    let tick = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const draw = () => {
      const rect = canvas.getBoundingClientRect();
      const w = rect.width;
      const h = rect.height;
      const p = progressRef.current;
      if (!prefersReduced) {
        tick += 0.016;
      }

      ctx.clearRect(0, 0, w, h);

      // Soft ambient glow centered in canvas
      const glow = ctx.createRadialGradient(
        w * 0.5,
        h * 0.5,
        10,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.45
      );
      glow.addColorStop(0, `rgba(16, 185, 129, ${0.12 + p * 0.14})`);
      glow.addColorStop(0.55, `rgba(6, 182, 212, ${0.06 + p * 0.08})`);
      glow.addColorStop(1, "rgba(7, 11, 18, 0)");
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, w, h);

      // Compute node positions based on scroll stage (p: 0 -> 1)
      // Stage 1-2: dispersed web links -> Stage 3-4: ordered vector ring -> Stage 5: focused hub
      const positions = nodes.map((n, idx) => {
        const driftX = prefersReduced ? 0 : Math.sin(tick + n.phase) * 0.015;
        const driftY = prefersReduced ? 0 : Math.cos(tick * 0.8 + n.phase) * 0.015;

        const gridCols = 9;
        const gx = 0.22 + ((idx % gridCols) / (gridCols - 1)) * 0.56;
        const gy = 0.24 + (Math.floor(idx / gridCols) / 5) * 0.52;

        const ringAngle = (idx / NODE_COUNT) * Math.PI * 2 + p * 1.4;
        const ringRadius = n.group === 2 ? 0.14 : 0.28;
        const rx = 0.5 + Math.cos(ringAngle) * ringRadius;
        const ry = 0.5 + Math.sin(ringAngle) * ringRadius;

        let nx = n.baseX + driftX;
        let ny = n.baseY + driftY;

        if (p < 0.5) {
          const t = p * 2;
          nx = nx * (1 - t) + gx * t;
          ny = ny * (1 - t) + gy * t;
        } else {
          const t = (p - 0.5) * 2;
          nx = gx * (1 - t) + rx * t;
          ny = gy * (1 - t) + ry * t;
        }

        return {
          x: nx * w,
          y: ny * h,
          node: n,
        };
      });

      // Draw edges between nearby nodes
      const maxDist = Math.min(w, h) * (0.17 + p * 0.07);
      for (let i = 0; i < positions.length; i++) {
        const a = positions[i];
        // Fade out noise nodes as cleaning stage progresses (p > 0.2)
        if (a.node.group === 0 && p > 0.35) continue;
        for (let j = i + 1; j < positions.length; j++) {
          const b = positions[j];
          if (b.node.group === 0 && p > 0.35) continue;
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          const dist = Math.hypot(dx, dy);
          if (dist < maxDist) {
            const alpha = (1 - dist / maxDist) * (0.28 + p * 0.22);
            ctx.strokeStyle =
              a.node.group === 2 || b.node.group === 2
                ? `rgba(6, 182, 212, ${alpha})`
                : `rgba(16, 185, 129, ${alpha * 0.75})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // Draw central query core when p > 0.55
      if (p > 0.55) {
        const coreStrength = (p - 0.55) / 0.45;
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, 10 + coreStrength * 14, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(16, 185, 129, ${0.18 * coreStrength})`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(w * 0.5, h * 0.5, 5 + coreStrength * 3, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(52, 211, 153, ${0.9 * coreStrength})`;
        ctx.fill();
      }

      // Draw nodes
      for (const pos of positions) {
        const isNoise = pos.node.group === 0;
        const noiseOpacity = isNoise ? Math.max(0.08, 1 - p * 2.2) : 0.92;
        if (noiseOpacity <= 0.1 && isNoise) continue;

        ctx.beginPath();
        ctx.arc(pos.x, pos.y, pos.node.radius, 0, Math.PI * 2);
        if (isNoise) {
          ctx.fillStyle = `rgba(244, 63, 94, ${noiseOpacity * 0.65})`;
        } else if (pos.node.group === 2) {
          ctx.fillStyle = `rgba(34, 211, 238, ${noiseOpacity})`;
        } else {
          ctx.fillStyle = `rgba(52, 211, 153, ${noiseOpacity})`;
        }
        ctx.fill();
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();
    return () => {
      window.removeEventListener("resize", resize);
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="w-full h-full block"
    />
  );
}
