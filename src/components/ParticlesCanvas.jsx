'use client';
import { useEffect, useRef } from 'react';

export default function ParticlesCanvas() {
  const cvRef = useRef(null);

  useEffect(() => {
    const cv = cvRef.current;
    if (!cv) return;
    const ctx = cv.getContext('2d');
    let pts = [];
    let rafId;

    function resize() {
      cv.width = window.innerWidth;
      cv.height = window.innerHeight;
    }

    function mkPt() {
      const shapes = ['circle', 'diamond', 'plus', 'coin'];
      return {
        x: Math.random() * cv.width,
        y: Math.random() * cv.height,
        r: Math.random() * 2.5 + 0.8,
        sx: (Math.random() - 0.5) * 0.35,
        sy: -(Math.random() * 0.45 + 0.15),
        op: Math.random() * 0.45 + 0.08,
        fade: Math.random() * 0.0008 + 0.0003,
        hue: Math.random() * 80 + 230,
        shape: shapes[Math.floor(Math.random() * shapes.length)],
      };
    }

    function drawPt(p) {
      ctx.save();
      ctx.globalAlpha = p.op;
      const isLight = document.body.classList.contains('light');
      const pc = `hsl(${p.hue},${isLight ? '55%,38%' : '75%,72%'})`;
      ctx.fillStyle = pc;
      ctx.strokeStyle = pc;
      ctx.translate(p.x, p.y);
      if (p.shape === 'circle') {
        ctx.beginPath(); ctx.arc(0, 0, p.r, 0, Math.PI * 2); ctx.fill();
      } else if (p.shape === 'diamond') {
        const s = p.r * 1.6;
        ctx.beginPath();
        ctx.moveTo(0, -s); ctx.lineTo(s, 0); ctx.lineTo(0, s); ctx.lineTo(-s, 0);
        ctx.closePath(); ctx.fill();
      } else if (p.shape === 'coin') {
        ctx.beginPath(); ctx.arc(0, 0, p.r * 1.4, 0, Math.PI * 2);
        ctx.fillStyle = `hsl(45,${isLight ? '60%,45%' : '85%,65%'})`;
        ctx.fill();
        ctx.lineWidth = p.r * 0.3;
        ctx.strokeStyle = `hsl(45,${isLight ? '40%,30%' : '70%,50%'})`;
        ctx.stroke();
      } else {
        ctx.lineWidth = p.r * 0.7;
        ctx.beginPath();
        ctx.moveTo(0, -p.r * 2); ctx.lineTo(0, p.r * 2);
        ctx.moveTo(-p.r * 2, 0); ctx.lineTo(p.r * 2, 0);
        ctx.stroke();
      }
      ctx.restore();
    }

    function loop() {
      ctx.clearRect(0, 0, cv.width, cv.height);
      pts.forEach((p, i) => {
        p.x += p.sx; p.y += p.sy; p.op -= p.fade;
        if (p.y < -10 || p.op <= 0) {
          pts[i] = mkPt();
          pts[i].y = cv.height + 5;
        }
        drawPt(p);
      });
      rafId = requestAnimationFrame(loop);
    }

    resize();
    for (let i = 0; i < 90; i++) pts.push(mkPt());
    loop();
    window.addEventListener('resize', resize);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, []);

  return <canvas ref={cvRef} id="c-particles" />;
}
