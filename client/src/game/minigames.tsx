import { useEffect, useRef, useState } from "react";

interface MiniProps {
  onClose: () => void;
  blip: (freq: number, dur?: number) => void;
}

function Panel({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div className="modal-overlay bg-black/35" data-ui>
      <div className="modal-panel w-full max-w-[560px] rounded-3xl border-2 border-[#1d1d22] bg-white p-3 shadow-[0_6px_0_#1d1d22] sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-lg font-extrabold text-[#1d1d22] sm:text-xl">{title}</h2>
          <button type="button" className="btn-hard min-h-10 min-w-10 px-3 py-1 text-sm font-bold" onClick={onClose} aria-label={`Cerrar ${title}`}>
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// --- Futbolín: timing shot, first to 3 --------------------------------------
export function Futbolin({ onClose, blip, onWin }: MiniProps & { onWin: () => void }) {
  const [mine, setMine] = useState(0);
  const [theirs, setTheirs] = useState(0);
  const [message, setMessage] = useState("Para la aguja en la zona verde para marcar gol.");
  const [ball, setBall] = useState<{ x: number; y: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const markerRef = useRef<HTMLDivElement>(null);
  const posRef = useRef(0);
  const dirRef = useRef(1);
  const rafRef = useRef(0);
  const over = mine >= 3 || theirs >= 3;

  useEffect(() => {
    let last = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(50, now - last);
      last = now;
      posRef.current += dirRef.current * dt * 0.11;
      if (posRef.current > 100) {
        posRef.current = 100;
        dirRef.current = -1;
      } else if (posRef.current < 0) {
        posRef.current = 0;
        dirRef.current = 1;
      }
      if (markerRef.current) markerRef.current.style.left = `${posRef.current}%`;
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafRef.current);
  }, []);

  const shoot = () => {
    if (busy || over) return;
    setBusy(true);
    const p = posRef.current;
    const goal = p >= 38 && p <= 62;
    const near = p >= 26 && p <= 74;
    setBall({ x: 50 + (p - 50) * 0.9, y: goal ? 6 : 16 });
    blip(goal ? 880 : 220, 0.18);
    window.setTimeout(() => {
      if (goal) {
        const next = mine + 1;
        setMine(next);
        setMessage(next >= 3 ? "¡Has ganado el partido de futbolín!" : "¡GOOOL! Qué puntería.");
        if (next >= 3) onWin();
      } else {
        setMessage(near ? "¡Al palo! Casi…" : "Fuera. La aguja se te ha escapado.");
      }
      setBall(null);
      if (mine + (goal ? 1 : 0) < 3) {
        window.setTimeout(() => {
          const rivalGoal = Math.random() < 0.45;
          if (rivalGoal) {
            const next = theirs + 1;
            setTheirs(next);
            blip(196, 0.2);
            setMessage(next >= 3 ? "El rival se lleva el partido. ¡Revancha!" : "Gol del rival. ¡A por el siguiente!");
          } else {
            setMessage("El rival falla. Tu turno: para la aguja en verde.");
          }
          setBusy(false);
        }, 700);
      } else {
        setBusy(false);
      }
    }, 650);
  };

  const reset = () => {
    setMine(0);
    setTheirs(0);
    setMessage("Para la aguja en la zona verde para marcar gol.");
  };

  return (
    <Panel title="Futbolín" onClose={onClose}>
      <div className="minigame-field relative overflow-hidden rounded-2xl border-2 border-[#1d1d22] bg-[#7fc98f]">
        <div className="absolute left-1/2 top-0 h-full w-0.5 -translate-x-1/2 bg-white/70" />
        <div className="absolute left-1/2 top-1/2 h-20 w-20 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white/70" />
        <div className="absolute left-1/2 top-0 h-7 w-36 -translate-x-1/2 rounded-b-xl border-2 border-t-0 border-[#1d1d22] bg-white" />
        <div className="absolute bottom-2 left-1/2 h-9 w-7 -translate-x-1/2 rounded-t-full border-2 border-[#1d1d22] bg-[#f7e9ab]" aria-hidden />
        {ball && (
          <div
            className="absolute h-5 w-5 -translate-x-1/2 rounded-full border-2 border-[#1d1d22] bg-white transition-all duration-500"
            style={{ left: `${ball.x}%`, top: `${ball.y}%` }}
            aria-hidden
          />
        )}
        <div className="absolute right-3 top-2 rounded-full border-2 border-[#1d1d22] bg-white px-3 py-0.5 font-extrabold">
          Tú {mine} – {theirs} Rival
        </div>
      </div>
      <p className="mt-3 min-h-6 text-center text-sm font-semibold text-[#1d1d22] sm:text-base" role="status">
        {message}
      </p>
      <div className="relative mt-2 h-7 overflow-hidden rounded-full border-2 border-[#1d1d22] bg-[#f6c3d2]" aria-hidden>
        <div className="absolute left-[38%] top-0 h-full w-[24%] bg-[#7fc98f]" />
        <div className="absolute left-[26%] top-0 h-full w-[12%] bg-[#f7e8a0]" />
        <div className="absolute left-[62%] top-0 h-full w-[12%] bg-[#f7e8a0]" />
        <div ref={markerRef} className="absolute top-0 h-full w-1.5 -translate-x-1/2 bg-[#1d1d22]" style={{ left: "0%" }} />
      </div>
      <div className="mt-4 flex justify-center gap-3">
        {over ? (
          <button type="button" className="btn-hard min-h-11 bg-[#f7e8a0] px-5 py-2 font-extrabold" onClick={reset}>
            Jugar otra vez
          </button>
        ) : (
          <button type="button" className="btn-hard min-h-11 bg-[#f7e8a0] px-6 py-2 text-lg font-extrabold" onClick={shoot} disabled={busy}>
            ¡Chuta!
          </button>
        )}
      </div>
      <p className="mt-2 text-center text-sm text-neutral-500">Gana quien llegue antes a 3 goles.</p>
    </Panel>
  );
}

// --- Ping pong: keep the rally going ----------------------------------------
export function PingPong({
  onClose,
  blip,
  best,
  onScore,
}: MiniProps & { best: number; onScore: (score: number) => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [score, setScore] = useState(0);
  const [state, setState] = useState<"ready" | "playing" | "over">("ready");
  const gameRef = useRef({
    ballX: 260,
    ballY: 120,
    vx: 190,
    vy: 240,
    paddleX: 260,
    hits: 0,
    running: false,
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    let raf = 0;
    let last = performance.now();
    const W = 520;
    const H = 340;
    const draw = (now: number) => {
      const dt = Math.min(0.033, (now - last) / 1000);
      last = now;
      const g = gameRef.current;
      if (g.running) {
        g.ballX += g.vx * dt;
        g.ballY += g.vy * dt;
        if (g.ballX < 12 || g.ballX > W - 12) {
          g.vx *= -1;
          g.ballX = Math.max(12, Math.min(W - 12, g.ballX));
          blip(520, 0.05);
        }
        if (g.ballY < 12) {
          g.vy = Math.abs(g.vy);
          blip(620, 0.05);
        }
        const paddleY = H - 26;
        if (g.vy > 0 && g.ballY >= paddleY - 10 && g.ballY <= paddleY + 8 && Math.abs(g.ballX - g.paddleX) <= 58) {
          g.vy = -Math.abs(g.vy) * 1.045;
          g.vx += (g.ballX - g.paddleX) * 3.2;
          g.ballY = paddleY - 11;
          g.hits += 1;
          setScore(g.hits);
          blip(760, 0.06);
        }
        if (g.ballY > H + 16) {
          g.running = false;
          setState("over");
          onScore(g.hits);
          blip(180, 0.25);
        }
      }
      // table
      ctx.fillStyle = "#3e7d5b";
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = "rgba(255,255,255,.85)";
      ctx.lineWidth = 4;
      ctx.strokeRect(10, 10, W - 20, H - 20);
      ctx.beginPath();
      ctx.moveTo(W / 2, 10);
      ctx.lineTo(W / 2, H - 10);
      ctx.stroke();
      // net
      ctx.fillStyle = "rgba(29,29,34,.75)";
      ctx.fillRect(0, 54, W, 5);
      // paddle
      ctx.fillStyle = "#e05252";
      ctx.strokeStyle = "#1d1d22";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(g.paddleX - 56, H - 26, 112, 14, 7);
      ctx.fill();
      ctx.stroke();
      // ball
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(g.ballX, g.ballY, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const movePaddle = (clientX: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = ((clientX - rect.left) / rect.width) * 520;
    gameRef.current.paddleX = Math.max(58, Math.min(462, x));
  };

  const start = () => {
    const g = gameRef.current;
    g.ballX = 140 + Math.random() * 240;
    g.ballY = 90;
    g.vx = (Math.random() < 0.5 ? -1 : 1) * 170;
    g.vy = 235;
    g.hits = 0;
    g.running = true;
    setScore(0);
    setState("playing");
  };

  return (
    <Panel title="Ping pong" onClose={onClose}>
      <div className="mb-2 flex items-center justify-between text-sm font-extrabold text-[#1d1d22] sm:text-base">
        <span>Toques: {score}</span>
        <span className="rounded-full border-2 border-[#1d1d22] bg-[#f4b8c9] px-3 py-0.5 text-sm">
          Récord: {Math.max(best, score)}
        </span>
      </div>
      <canvas
        ref={canvasRef}
        width={520}
        height={340}
        className="pingpong-canvas touch-none rounded-2xl border-2 border-[#1d1d22]"
        aria-label="Mesa de ping pong: mueve la pala con el ratón o el dedo"
        onPointerMove={(e) => movePaddle(e.clientX)}
        onPointerDown={(e) => movePaddle(e.clientX)}
      />
      <p className="mt-3 text-center text-sm font-semibold text-[#1d1d22] sm:text-base" role="status">
        {state === "ready" && "Mueve la pala con el ratón o el dedo y aguanta el peloteo."}
        {state === "playing" && "¡Sigue, sigue…!"}
        {state === "over" && `Fin del peloteo: ${score} toques. ${score >= best && score > 0 ? "¡Nuevo récord!" : ""}`}
      </p>
      <div className="mt-3 flex justify-center">
        <button type="button" className="btn-hard min-h-11 bg-[#f7e8a0] px-6 py-2 text-lg font-extrabold" onClick={start}>
          {state === "playing" ? "Reiniciar" : "¡A jugar!"}
        </button>
      </div>
    </Panel>
  );
}
