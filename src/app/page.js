'use client';
import { useState, useRef, useEffect, useCallback } from 'react';
import { QUESTIONS } from '@/data/questions';
import { shuffle } from '@/utils/shuffle';
import ParticlesCanvas from '@/components/ParticlesCanvas';
import ConfettiCanvas from '@/components/ConfettiCanvas';

/* ─── Constants ─────────────────────────────────────────────── */
const AVATARS = [
  { em: '🦊', nm: 'Fox' }, { em: '🦄', nm: 'Unicorn' },
  { em: '🐰', nm: 'Bunny' }, { em: '🦁', nm: 'Lion' },
  { em: '🐺', nm: 'Wolf' }, { em: '🦋', nm: 'Butterfly' },
];
const DIFFICULTIES = [
  { diff: 'easy',   time: 20, icon: '🌱', label: 'Easy',   selClass: 'sel-easy'   },
  { diff: 'medium', time: 15, icon: '⚡', label: 'Medium', selClass: 'sel-medium' },
  { diff: 'hard',   time: 10, icon: '🔥', label: 'Hard',   selClass: 'sel-hard'   },
];
const TIMER_CIRC = 125.66;
const LB_KEY = 'bankiq-leaderboard';
const LB_MAX = 5;
const RANK_SYMBOLS = ['🥇', '🥈', '🥉', '4', '5'];
const RANK_CLASSES  = ['gold', 'silver', 'bronze', '', ''];
const COIN_EMOJIS   = ['💰', '🪙', '💵', '💴', '💎'];

/* ─── Helpers ────────────────────────────────────────────────── */
function freshGame(name, avatar, diff, timerMax, questions) {
  return { name, avatar, diff, timerMax, qi: 0, score: 0, lives: 3, combo: 0, bestCombo: 0, correct: 0, wrong: 0, done: false, questions };
}
function getLB() {
  try { return JSON.parse(localStorage.getItem(LB_KEY) || '[]'); } catch { return []; }
}
function saveLB(name, score, diff) {
  try {
    const lb = getLB();
    lb.push({ name, score, diff });
    lb.sort((a, b) => b.score - a.score);
    localStorage.setItem(LB_KEY, JSON.stringify(lb.slice(0, LB_MAX)));
  } catch { /* noop */ }
}

/* ─── Main Component ─────────────────────────────────────────── */
export default function BankIQ() {
  /* ── Screen state ── */
  const [screenCls, setScreenCls] = useState({ onboard: '', game: 'hidden', results: 'hidden' });

  /* ── Onboarding inputs ── */
  const [name, setName]           = useState('');
  const [nameError, setNameError] = useState(false);
  const [avatar, setAvatar]       = useState('🦊');
  const [selDiff, setSelDiff]     = useState(DIFFICULTIES[1]); // medium default

  /* ── Game state ── */
  const [game, setGame]             = useState(null);
  const gameRef                     = useRef(null);
  const [timerSecs, setTimerSecs]   = useState(15);
  const timerRef                    = useRef(null);
  const timerSecsRef                = useRef(15);
  const [cardCls, setCardCls]       = useState('');
  const [feedback, setFeedback]     = useState({ cls: 'feedback', text: '' });
  const [showNext, setShowNext]     = useState(false);
  const [nextLabel, setNextLabel]   = useState('Next Question →');
  const [ansBtns, setAnsBtns]       = useState([
    { cls: 'ans-btn', disabled: false }, { cls: 'ans-btn', disabled: false },
    { cls: 'ans-btn', disabled: false }, { cls: 'ans-btn', disabled: false },
  ]);
  const [scorePop, setScorePop]     = useState(false);

  /* ── Results state ── */
  const [lb, setLb]               = useState([]);
  const [lbCurrentId, setLbCurrentId] = useState(null); // index of current run entry

  /* ── Theme ── */
  const [theme, setTheme]         = useState('dark');

  /* ── Mute ── */
  const [muted, setMuted]         = useState(false);
  const mutedRef                  = useRef(false);

  /* ── Toast ── */
  const [toastMsg, setToastMsg]   = useState('');
  const [toastUp, setToastUp]     = useState(false);
  const toastTimerRef             = useRef(null);

  /* ── Coins ── */
  const [coins, setCoins]         = useState([]);
  const coinIdRef                 = useRef(0);

  /* ── Confetti ref ── */
  const confettiRef               = useRef(null);

  /* ── Audio ── */
  const acRef = useRef(null);

  /* ════════════════════ EFFECTS ════════════════════════════════ */

  // Restore theme from localStorage
  useEffect(() => {
    const saved = localStorage.getItem('bankiq-theme');
    if (saved === 'light') {
      setTheme('light');
      document.body.classList.add('light');
    }
  }, []);

  // Apply theme class
  useEffect(() => {
    document.body.classList.toggle('light', theme === 'light');
    localStorage.setItem('bankiq-theme', theme);
  }, [theme]);

  // Keep gameRef in sync
  useEffect(() => { gameRef.current = game; }, [game]);
  // Keep mutedRef in sync
  useEffect(() => { mutedRef.current = muted; }, [muted]);

  /* ════════════════════ AUDIO ══════════════════════════════════ */
  function initAC() {
    if (!acRef.current) acRef.current = new (window.AudioContext || window.webkitAudioContext)();
  }
  function beep(freq, dur, type = 'sine', vol = 0.28, delay = 0) {
    if (mutedRef.current || !acRef.current) return;
    try {
      const osc = acRef.current.createOscillator();
      const gain = acRef.current.createGain();
      osc.connect(gain); gain.connect(acRef.current.destination);
      osc.type = type;
      const t = acRef.current.currentTime + delay;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(vol, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
      osc.start(t); osc.stop(t + dur);
    } catch { /* noop */ }
  }
  const sndCorrect    = useCallback(() => { beep(523,.12,'sine',.25); beep(659,.12,'sine',.25,.12); beep(784,.22,'sine',.25,.24); }, []);
  const sndWrong      = useCallback(() => { beep(330,.1,'square',.2); beep(220,.28,'square',.2,.1); }, []);
  const sndCombo      = useCallback((n) => { const fs=[784,880,1047,1175,1319]; beep(fs[Math.min(n-2,4)],.18,'triangle',.22); }, []);
  const sndTick       = useCallback(() => beep(880,.06,'square',.07), []);
  const sndFinish     = useCallback(() => { [523,659,784,1047,784,1047,1319].forEach((f,i)=>beep(f,.15,'sine',.22,i*.11)); }, []);
  const sndAchieve    = useCallback(() => { [784,988,1175,1319,1568,1760].forEach((f,i)=>beep(f,.13,'sine',.24,i*.09)); }, []);

  /* ════════════════════ TOAST ══════════════════════════════════ */
  function showToast(msg) {
    setToastMsg(msg);
    setToastUp(true);
    clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastUp(false), 2600);
  }

  /* ════════════════════ COINS ══════════════════════════════════ */
  function launchCoins(x, y) {
    const newCoins = Array.from({ length: 7 }, (_, i) => ({
      id: coinIdRef.current++,
      x: x + (Math.random() - 0.5) * 120,
      y,
      emoji: COIN_EMOJIS[i % COIN_EMOJIS.length],
      delay: i * 0.06,
    }));
    setCoins(prev => [...prev, ...newCoins]);
    setTimeout(() => {
      const ids = new Set(newCoins.map(c => c.id));
      setCoins(prev => prev.filter(c => !ids.has(c.id)));
    }, 1500);
  }

  /* ════════════════════ SCREEN TRANSITIONS ═════════════════════ */
  function showScreen(id) {
    setScreenCls(prev => {
      const next = {};
      Object.keys(prev).forEach(k => {
        if (k === id)           next[k] = '';
        else if (prev[k] === '') next[k] = 'out';
        else                    next[k] = 'hidden';
      });
      return next;
    });
    setTimeout(() => {
      setScreenCls(prev => {
        const next = { ...prev };
        Object.keys(next).forEach(k => { if (next[k] === 'out') next[k] = 'hidden'; });
        return next;
      });
    }, 500);
  }

  /* ════════════════════ TIMER ══════════════════════════════════ */
  function stopTimer() {
    if (timerRef.current) { clearInterval(timerRef.current); timerRef.current = null; }
  }

  function startTimer(max) {
    stopTimer();
    timerSecsRef.current = max;
    setTimerSecs(max);
    timerRef.current = setInterval(() => {
      timerSecsRef.current--;
      const s = timerSecsRef.current;
      setTimerSecs(s);
      const max2 = gameRef.current?.timerMax ?? max;
      const dangerThresh = Math.floor(max2 * 0.22);
      if (s <= dangerThresh && s > 0) sndTick();
      if (s <= 0) { stopTimer(); timeUp(); }
    }, 1000);
  }

  /* ════════════════════ GAME LOGIC ═════════════════════════════ */

  function startGame() {
    if (!name.trim()) {
      setNameError(true);
      setTimeout(() => setNameError(false), 2200);
      return;
    }
    initAC();
    const g = freshGame(name.trim(), avatar, selDiff.diff, selDiff.time, shuffle(QUESTIONS));
    setGame(g);
    gameRef.current = g;

    // Reset hearts
    document.querySelectorAll('.heart').forEach(h => h.classList.remove('dead', 'losing'));

    showScreen('game');
    setTimeout(() => loadQ(g), 520);
  }

  function loadQ(g) {
    const q   = g.questions[g.qi];
    const tot = g.questions.length;

    // Reset answer buttons
    setAnsBtns([
      { cls: 'ans-btn', disabled: false }, { cls: 'ans-btn', disabled: false },
      { cls: 'ans-btn', disabled: false }, { cls: 'ans-btn', disabled: false },
    ]);
    setFeedback({ cls: 'feedback', text: '' });
    setShowNext(false);
    setNextLabel(g.qi === tot - 1 ? '🏁 See My Results →' : 'Next Question →');

    // Flip card animation
    setCardCls('');
    setTimeout(() => setCardCls('flip-in'), 10);

    setGame({ ...g, done: false });
    gameRef.current = { ...g, done: false };

    startTimer(g.timerMax);
  }

  function timeUp() {
    const g = gameRef.current;
    if (!g || g.done) return;

    const q        = g.questions[g.qi];
    const newLives = g.lives - 1;
    const updated  = { ...g, done: true, combo: 0, lives: newLives, wrong: g.wrong + 1 };
    setGame(updated);
    gameRef.current = updated;

    sndWrong();
    setAnsBtns(prev => prev.map((b, k) => ({
      cls: k === q.ans ? 'ans-btn correct' : 'ans-btn',
      disabled: true,
    })));
    setFeedback({ cls: 'feedback bad show', text: `⏱ Time's up! Correct: "${q.opts[q.ans]}"` });
    setCardCls('shake');
    setTimeout(() => setCardCls(''), 450);

    if (newLives >= 0 && newLives < 3) {
      const hEl = document.getElementById(`h${newLives + 1}`);
      if (hEl) {
        hEl.classList.add('losing');
        setTimeout(() => { hEl.classList.remove('losing'); hEl.classList.add('dead'); }, 350);
      }
    }

    setShowNext(true);
    setTimeout(() => advance(updated), 2200);
  }

  function pick(idx) {
    const g = gameRef.current;
    if (!g || g.done) return;
    stopTimer();

    const q  = g.questions[g.qi];
    const ok = idx === q.ans;

    setAnsBtns(prev => prev.map((b, k) => ({
      cls: k === q.ans ? 'ans-btn correct' : (k === idx && !ok ? 'ans-btn wrong' : 'ans-btn'),
      disabled: true,
    })));

    let updated;
    if (ok) {
      const combo    = g.combo + 1;
      const best     = Math.max(combo, g.bestCombo);
      const pts      = 100 * combo;
      const newScore = g.score + pts;
      updated = { ...g, done: true, combo, bestCombo: best, correct: g.correct + 1, score: newScore };
      setGame(updated);
      gameRef.current = updated;

      sndCorrect();
      if (combo >= 2) { sndCombo(combo); showToast(`🔥 ${combo}× COMBO! +${pts} pts`); }

      setFeedback({ cls: 'feedback ok show', text: combo >= 2 ? `🔥 ${combo}× Combo! +${pts} points` : `✅ Correct! +${pts} points` });
      setCardCls('pop-glow');
      setScorePop(true); setTimeout(() => setScorePop(false), 300);

      // Coin burst
      const btn = document.getElementById(`ans-${idx}`);
      if (btn) {
        const r = btn.getBoundingClientRect();
        launchCoins(r.left + r.width / 2, r.top);
      }
    } else {
      const newLives = g.lives - 1;
      updated = { ...g, done: true, combo: 0, wrong: g.wrong + 1, lives: newLives };
      setGame(updated);
      gameRef.current = updated;

      sndWrong();
      setFeedback({ cls: 'feedback bad show', text: `❌ Wrong! Correct answer: "${q.opts[q.ans]}"` });
      setCardCls('shake');
      setTimeout(() => setCardCls(''), 450);

      const hEl = document.getElementById(`h${newLives + 1}`);
      if (hEl) {
        hEl.classList.add('losing');
        setTimeout(() => { hEl.classList.remove('losing'); hEl.classList.add('dead'); }, 350);
      }
    }

    const isLast = g.qi === g.questions.length - 1;
    setNextLabel(isLast ? '🏁 See My Results →' : 'Next Question →');
    setShowNext(true);
  }

  function advance(g) {
    const cur = g ?? gameRef.current;
    if (!cur) return;
    const next = { ...cur, qi: cur.qi + 1 };
    if (next.qi >= cur.questions.length) {
      showResults(cur);
    } else {
      setGame(next);
      gameRef.current = next;
      loadQ(next);
    }
  }

  function showResults(g) {
    stopTimer();
    saveLB(g.name, g.score, g.diff);
    const lbData = getLB();
    setLb(lbData);
    // Find the index of this run's entry (first match by name+score)
    const idx = lbData.findIndex(e => e.name === g.name && e.score === g.score);
    setLbCurrentId(idx);
    showScreen('results');
    if (g.correct >= 4) { sndAchieve(); setTimeout(() => confettiRef.current?.launch(), 300); }
    else sndFinish();
  }

  function restart() {
    stopTimer();
    showScreen('onboard');
    // Reset hearts
    document.querySelectorAll('.heart').forEach(h => h.classList.remove('dead', 'losing'));
  }

  function clearLB() {
    try { localStorage.removeItem(LB_KEY); } catch { /* noop */ }
    setLb([]);
    setLbCurrentId(null);
  }

  /* ════════════════════ DERIVED VALUES ═════════════════════════ */
  const q          = game?.questions[game.qi];
  const tot        = game?.questions.length ?? 5;
  const pct        = game ? Math.round(((game.qi + 1) / tot) * 100) : 20;
  const timerMax   = game?.timerMax ?? 15;
  const warnThresh = Math.floor(timerMax * 0.47);
  const dangerThresh = Math.floor(timerMax * 0.22);
  const arcWarn    = timerSecs <= warnThresh && timerSecs > dangerThresh;
  const arcDanger  = timerSecs <= dangerThresh;
  const arcOffset  = TIMER_CIRC * (1 - timerSecs / timerMax);

  const rankInfo = (() => {
    if (!game) return { text: '📚 Beginner', cls: 'rank-pill rank-beginner' };
    if (game.correct >= 4) return { text: '🏆 Master',   cls: 'rank-pill rank-master'   };
    if (game.correct >= 2) return { text: '⭐ Expert',   cls: 'rank-pill rank-expert'    };
    return                        { text: '📚 Beginner', cls: 'rank-pill rank-beginner' };
  })();

  const playerTag = (() => {
    const tags = ['Banking Rookie','Money Learner','Finance Fan','Money Expert','Banking Master'];
    return tags[Math.min(game?.correct ?? 0, 4)];
  })();

  /* ════════════════════ RENDER ═════════════════════════════════ */
  return (
    <>
      <ParticlesCanvas />
      <ConfettiCanvas ref={confettiRef} />

      {/* Coin burst overlay */}
      <div id="coin-burst">
        {coins.map(c => (
          <span
            key={c.id}
            className="coin-particle"
            style={{ left: c.x, top: c.y, animationDelay: `${c.delay}s` }}
          >
            {c.emoji}
          </span>
        ))}
      </div>

      {/* Toast */}
      <div id="toast" className={toastUp ? 'up' : ''}>{toastMsg}</div>

      {/* Mute toggle */}
      <button id="mute-toggle" aria-label="Mute sounds" onClick={() => setMuted(m => !m)}>
        {muted ? '🔇' : '🔊'}
      </button>

      {/* Theme toggle */}
      <button id="theme-toggle" aria-label="Toggle theme" onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}>
        {theme === 'dark' ? '🌙' : '☀️'}
      </button>

      {/* ══════════════ ONBOARDING SCREEN ════════════════════════ */}
      <div className={`screen ${screenCls.onboard}`} id="screen-onboard">
        <div className="card">
          <div className="ob-logo">
            <span className="icon">🏦</span>
            <h1>BankIQ</h1>
            <p>Test your banking smarts — 5 rounds, let&apos;s go!</p>
          </div>

          <div className="field">
            <span className="label-tag">Your Name</span>
            <input
              type="text" maxLength={20}
              placeholder={nameError ? 'Please enter your name!' : 'Enter your name…'}
              className={nameError ? 'error' : ''}
              value={name}
              onChange={e => setName(e.target.value)}
              onKeyDown={e => e.key === 'Enter' && startGame()}
              autoComplete="off"
            />
          </div>

          <div className="field">
            <span className="label-tag" style={{ display: 'block', marginBottom: 12 }}>Pick Your Character</span>
            <div className="avatar-grid">
              {AVATARS.map(a => (
                <div
                  key={a.em}
                  className={`av-opt ${avatar === a.em ? 'sel' : ''}`}
                  onClick={() => setAvatar(a.em)}
                >
                  <span className="em">{a.em}</span>
                  <span className="nm">{a.nm}</span>
                </div>
              ))}
            </div>
          </div>

          <div className="diff-section">
            <span className="label-tag">Choose Difficulty</span>
            <div className="diff-group">
              {DIFFICULTIES.map(d => (
                <button
                  key={d.diff}
                  className={`diff-btn ${selDiff.diff === d.diff ? d.selClass : ''}`}
                  onClick={() => setSelDiff(d)}
                >
                  <span className="diff-icon">{d.icon}</span>
                  <span className="diff-name">{d.label}</span>
                  <span className="diff-time">{d.time} seconds</span>
                </button>
              ))}
            </div>
          </div>

          <button className="btn-primary" onClick={startGame}>Start Quiz →</button>
        </div>
      </div>

      {/* ══════════════ GAME SCREEN ═══════════════════════════════ */}
      <div className={`screen ${screenCls.game}`} id="screen-game">
        <div className="game-wrap">

          {/* Player bar */}
          <div className="player-bar">
            <div className="player-av">{game?.avatar ?? '🦊'}</div>
            <div className="player-info-text">
              <div className="player-name">{game?.name ?? 'Player'}</div>
              <div className="player-tag">{playerTag}</div>
            </div>
            <div style={{ marginLeft: 'auto' }}>
              <div className={`diff-badge-game ${game?.diff ?? 'medium'}`}>
                {game?.diff ? game.diff.charAt(0).toUpperCase() + game.diff.slice(1) : 'Medium'}
              </div>
            </div>
          </div>

          {/* HUD */}
          <div className="hud">
            <div className="hud-lives">
              <span className="heart" id="h1">❤️</span>
              <span className="heart" id="h2">❤️</span>
              <span className="heart" id="h3">❤️</span>
            </div>
            <div className="hud-score">
              <div className="label-tag">Score</div>
              <div className={`score-val${scorePop ? ' pop' : ''}`}>{game?.score ?? 0}</div>
            </div>
            <div className="hud-right">
              <div className="timer-wrap">
                <svg className="timer-svg" viewBox="0 0 48 48">
                  <circle className="timer-track" cx="24" cy="24" r="20" />
                  <circle
                    className={`timer-arc${arcWarn ? ' warning' : ''}${arcDanger ? ' danger' : ''}`}
                    cx="24" cy="24" r="20"
                    style={{ strokeDashoffset: arcOffset }}
                  />
                </svg>
                <span className={`timer-num${arcWarn ? ' warning' : ''}${arcDanger ? ' danger' : ''}`}>
                  {timerSecs}
                </span>
              </div>
              <div className={`combo-pill${(game?.combo ?? 0) >= 2 ? ' pop' : ' gone'}`}>
                🔥 ×{game?.combo ?? 1}
              </div>
            </div>
          </div>

          {/* Progress */}
          <div>
            <div className="progress-row">
              <span>Question {(game?.qi ?? 0) + 1} of {tot}</span>
              <span>{pct}%</span>
            </div>
            <div className="progress-track">
              <div className="progress-fill" style={{ width: `${pct}%` }} />
            </div>
          </div>

          {/* Question card */}
          <div className="q-card-wrap">
            <div className={`q-card ${cardCls}`} id="q-card">
              <div className="q-num">Question {(game?.qi ?? 0) + 1}  {q?.em ?? '🏦'}</div>
              <div className="q-text">{q?.q ?? 'Loading…'}</div>
            </div>
          </div>

          {/* Answer buttons */}
          <div className="answers">
            {['A','B','C','D'].map((lbl, k) => (
              <button
                key={k}
                id={`ans-${k}`}
                className={ansBtns[k]?.cls ?? 'ans-btn'}
                disabled={ansBtns[k]?.disabled ?? false}
                onClick={() => pick(k)}
              >
                <span className="ans-lbl">{lbl}</span>
                <span className="ans-txt">{q?.opts[k] ?? ''}</span>
              </button>
            ))}
          </div>

          {/* Feedback + Next */}
          <div className={feedback.cls}>{feedback.text}</div>
          {showNext && (
            <button className="next-btn show" onClick={() => advance()}>
              {nextLabel}
            </button>
          )}

        </div>
      </div>

      {/* ══════════════ RESULTS SCREEN ════════════════════════════ */}
      <div className={`screen ${screenCls.results}`} id="screen-results">
        <div className="card">
          <span className="res-av">{game?.avatar ?? '🦊'}</span>
          <div className="res-badge-top">Quiz Complete!</div>
          <div className="res-name">{game?.name ?? 'Player'}</div>

          <div className="res-score-num">{game?.score ?? 0}</div>
          <div className="res-score-lbl">points earned</div>

          <div className={rankInfo.cls}>{rankInfo.text}</div>

          <div className="res-stats">
            <div className="stat"><div className="stat-val">{game?.correct ?? 0}</div><div className="stat-lbl">Correct</div></div>
            <div className="stat"><div className="stat-val">{game?.wrong ?? 0}</div><div className="stat-lbl">Wrong</div></div>
            <div className="stat"><div className="stat-val">{game?.bestCombo ?? 0}×</div><div className="stat-lbl">Best Combo</div></div>
          </div>

          {/* Leaderboard */}
          <div className="leaderboard">
            <div className="lb-header">
              <span className="lb-title">🏆 Top Scores</span>
              <button className="lb-clear-btn" onClick={clearLB}>Clear</button>
            </div>
            <div className="lb-list">
              {lb.length === 0 ? (
                <div className="lb-empty">No scores yet — you&apos;re first!</div>
              ) : (
                lb.map((entry, i) => (
                  <div key={i} className={`lb-entry${i === lbCurrentId ? ' lb-you' : ''}`}>
                    <span className={`lb-rank ${RANK_CLASSES[i]}`}>{RANK_SYMBOLS[i]}</span>
                    <span className="lb-name">{entry.name}</span>
                    <span className="lb-diff">{entry.diff ? entry.diff.charAt(0).toUpperCase() + entry.diff.slice(1) : ''}</span>
                    <span className="lb-score">{entry.score}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <button className="btn-primary" onClick={restart}>🔄 Play Again</button>
        </div>
      </div>
    </>
  );
}
