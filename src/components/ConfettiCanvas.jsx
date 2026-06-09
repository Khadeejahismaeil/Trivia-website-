'use client';
import { useEffect, useRef, forwardRef, useImperativeHandle } from 'react';

const ConfettiCanvas = forwardRef(function ConfettiCanvas(_, ref) {
  const cvRef = useRef(null);
  const stateRef = useRef({ pieces: [], raf: null });

  useImperativeHandle(ref, () => ({
    launch() {
      const cv = cvRef.current;
      if (!cv) return;
      cv.width = window.innerWidth;
      cv.height = window.innerHeight;
      const ctx = cv.getContext('2d');
      const s = stateRef.current;

      s.pieces = Array.from({ length: 170 }, () => ({
        x: Math.random() * cv.width,
        y: -Math.random() * 350,
        w: Math.random() * 11 + 4,
        h: Math.random() * 7 + 3,
        col: `hsl(${Math.floor(Math.random() * 360)},85%,65%)`,
        sy: Math.random() * 4.5 + 1.8,
        sx: (Math.random() - 0.5) * 3,
        rot: Math.random() * 360,
        rs: (Math.random() - 0.5) * 7,
        op: 1,
      }));

      if (s.raf) cancelAnimationFrame(s.raf);

      function step() {
        ctx.clearRect(0, 0, cv.width, cv.height);
        let alive = false;
        s.pieces.forEach(p => {
          if (p.y < cv.height + 20) {
            alive = true;
            p.x += p.sx; p.y += p.sy; p.rot += p.rs;
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate((p.rot * Math.PI) / 180);
            ctx.fillStyle = p.col;
            ctx.globalAlpha = p.op;
            ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
            ctx.restore();
          }
        });
        if (alive) s.raf = requestAnimationFrame(step);
        else ctx.clearRect(0, 0, cv.width, cv.height);
      }

      step();
    },
  }));

  useEffect(() => {
    function onResize() {
      if (stateRef.current.pieces.length) {
        const cv = cvRef.current;
        if (cv) { cv.width = window.innerWidth; cv.height = window.innerHeight; }
      }
    }
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  return <canvas ref={cvRef} id="c-confetti" />;
});

export default ConfettiCanvas;
