// app.js — ScrollPulse audit engine (vanilla ES6+, zero dependencies).
// Flow: hero → step1 (15s impulse) → step2 (15s retention) → step3 (15s task-switch)
//       → step4 (10s habits) → result dashboard → SmarTok funnel CTA.

'use strict';

const $ = (s) => document.querySelector(s);
const t = (k, vars) => ScrollI18n.t(k, vars);
const SHARE_URL = 'https://pulse.smartok.app';
const PLAY_URL = 'https://play.google.com/store/apps/details?id=com.rios.smartok&utm_source=scrollpulse&utm_medium=web_audit&utm_campaign=doomscroll_test';
const WEB_URL = 'https://smartok.app?utm_source=scrollpulse';

const STEP_DURATIONS = { s1: 15, s2: 15, s3: 15, s4: 10 };

// ─── Screen management ───────────────────────────────────────────────
const SCREENS = ['screen-hero', 'screen-step', 'screen-result'];
function showScreen(id) {
  SCREENS.forEach((s) => $('#' + s).classList.toggle('active', s === id));
}

// ─── Generic countdown engine ────────────────────────────────────────
let activeTimer = null;
function runTimer(durationSec, onTick, onDone) {
  stopTimer();
  const start = performance.now();
  const total = durationSec * 1000;
  activeTimer = setInterval(() => {
    const left = total - (performance.now() - start);
    if (left <= 0) {
      onTick(0);
      stopTimer();
      onDone();
      return;
    }
    onTick(left / total); // 1 → 0
  }, 80);
}
function stopTimer() {
  if (activeTimer) { clearInterval(activeTimer); activeTimer = null; }
}
function paintTimer(fracLeft, totalSec) {
  $('#timer-bar').style.width = (fracLeft * 100).toFixed(1) + '%';
  $('#timer-num').textContent = t('time_left', { s: Math.ceil(fracLeft * totalSec) });
}

// ─── Audit state ─────────────────────────────────────────────────────
const audit = { s1: 0, s2: 0, s3: 0, habit: null, hIdx: 0, nIdx: 0 };
let stepCleanup = null;

function setStepChrome(n, titleKey, instrKey) {
  $('#step-label').textContent = t('step_of', { n });
  $('#step-title').textContent = t(titleKey);
  $('#step-instr').textContent = t(instrKey);
  ['area-s1', 'area-s2', 'area-s3', 'area-s4'].forEach((id) => { $('#' + id).hidden = true; });
  paintTimer(1, STEP_DURATIONS['s' + n]);
}

// ═══ STEP 1 — Thumb Autopilot (impulse inhibition) ═══════════════════
const S1_EMOJIS = ['💪', '📚', '🧠', '🎯', '🌱', '😴', '🚶', '🥗'];
const S1_TRAP_EMOJI = '⚠️';

function startStep1() {
  setStepChrome(1, 's1_title', 's1_instr');
  showScreen('screen-step');
  $('#area-s1').hidden = false;

  const feed = $('#s1-feed');
  feed.innerHTML = '';
  let hits = 0, traps = 0, missed = 0;
  let spawnTimer = null;

  function signalLabel() { return t('s1_sig' + Math.floor(Math.random() * 6)); }
  function trapLabel() { return t('s1_trp' + Math.floor(Math.random() * 6)); }

  function spawnCard() {
    // Flow list: cards stack vertically with CSS gap — never overlap.
    if (feed.children.length >= 6) feed.removeChild(feed.firstChild);
    const isSignal = Math.random() < 0.55;
    const card = document.createElement('div');
    card.className = 'feed-card ' + (isSignal ? 'signal' : 'trap');
    card.dataset.type = isSignal ? 'signal' : 'trap';
    card.dataset.done = '0';
    const emoji = isSignal ? S1_EMOJIS[Math.floor(Math.random() * S1_EMOJIS.length)] : S1_TRAP_EMOJI;
    const label = isSignal ? signalLabel() : trapLabel();
    card.innerHTML = '<span class="fc-emoji">' + emoji + '</span><span>' + escapeHtml(label) + '</span>';
    card.addEventListener('pointerdown', onCardTap);
    card.addEventListener('animationend', () => {
      if (card.dataset.done === '1') return;
      if (card.dataset.type === 'signal') missed++;
      card.remove();
    });
    feed.appendChild(card);
    // safety cleanup if animationend doesn't fire (2.4s lifetime + margin)
    setTimeout(() => { if (card.parentNode) card.remove(); }, 2600);
  }

  function onCardTap(e) {
    const card = e.currentTarget;
    if (card.dataset.done === '1') return;
    card.dataset.done = '1';
    const isSignal = card.dataset.type === 'signal';
    if (isSignal) {
      hits++;
      card.classList.add('hit');
    } else {
      traps++;
      card.classList.add('miss');
    }
    $('#s1-hits').textContent = hits;
    $('#s1-traps').textContent = traps;
    setTimeout(() => card.remove(), 260);
  }

  spawnTimer = setInterval(spawnCard, 1000);
  spawnCard(); spawnCard(); spawnCard(); // seed the feed

  runTimer(STEP_DURATIONS.s1, (frac) => paintTimer(frac, STEP_DURATIONS.s1), () => {
    clearInterval(spawnTimer);
    feed.querySelectorAll('.feed-card').forEach((c) => c.remove());
    // Impulse score: reward hits, punish traps and missed signals.
    audit.s1 = clamp(Math.round(hits * 13 - traps * 17 - missed * 4), 0, 100);
    nextStep();
  });

  stepCleanup = () => { clearInterval(spawnTimer); };
}

// ═══ STEP 2 — Context Retention ══════════════════════════════════════
function parseFact(i) {
  const parts = t('s2_f' + i).split('|');
  return { emoji: parts[0] || '•', title: parts[1] || '', desc: parts[2] || '' };
}

function startStep2() {
  setStepChrome(2, 's2_title', 's2_sub');
  showScreen('screen-step');
  $('#area-s2').hidden = false;

  // 8-card pool → pick 4 distinct cards in shuffled positions every run, so
  // retakes never repeat the same layout.
  const facts = shuffle([0, 1, 2, 3, 4, 5, 6, 7]).slice(0, 4).map(parseFact);
  const factsEl = $('#s2-facts');
  const phaseEl = $('#s2-phase-label');
  factsEl.innerHTML = '';
  const runId = stepRunId;

  // The 4 fact cards ARE the answer grid — no separate button row.
  facts.forEach((f, idx) => {
    const d = document.createElement('div');
    d.className = 's2-fact';
    d.dataset.idx = idx;
    d.innerHTML = '<span class="f-emoji">' + f.emoji + '</span>' +
      '<span class="f-title">' + escapeHtml(f.title) + '</span>';
    d.addEventListener('pointerdown', (e) => { e.preventDefault(); onFactTap(d, idx); });
    factsEl.appendChild(d);
  });

  // Recall prompts: 3 of the 4 shown cards, shuffled — each asks for the
  // card's main title (the bold word memorized on the face), e.g.
  // "Where was 'Octopus'?"
  const promptOrder = shuffle([0, 1, 2, 3]).slice(0, 3);
  let pi = 0, correct = 0, locked = false;

  function isRecalling() {
    return !!factsEl.querySelector('.s2-fact.masked');
  }

  function showPrompt() {
    if (runId !== stepRunId) return;
    if (pi >= promptOrder.length) { finishStep2(); return; }
    phaseEl.textContent = t('s2_q', { x: facts[promptOrder[pi]].title });
  }

  function onFactTap(card, idx) {
    if (runId !== stepRunId || locked || !isRecalling()) return;
    locked = true;
    const ok = idx === promptOrder[pi];
    if (ok) {
      correct++;
      card.classList.remove('masked'); // reveal the correct card's content
      card.classList.add('correct');
    } else {
      card.classList.add('wrong');
    }
    pi++;
    setTimeout(() => {
      if (runId !== stepRunId) return;
      factsEl.querySelectorAll('.s2-fact').forEach((el) => {
        el.classList.remove('correct', 'wrong');
        if (el.dataset.idx !== String(promptOrder[pi - 1])) el.classList.add('masked');
      });
      // keep the just-answered correct card revealed; re-mask others
      locked = false;
      showPrompt();
    }, 550);
  }

  function finishStep2() {
    if (runId !== stepRunId) return;
    factsEl.querySelectorAll('.s2-fact').forEach((el) => el.classList.remove('masked', 'correct', 'wrong'));
    audit.s2 = Math.round((correct / promptOrder.length) * 100);
    nextStep();
  }

  // Memorize 4s (live countdown badge) → flip all cards face-down → recall
  // prompts (25s safety cap).
  let secsLeft = 4;
  phaseEl.textContent = t('s2_memorize', { s: secsLeft });
  const countTimer = setInterval(() => {
    if (runId !== stepRunId) return;
    secsLeft--;
    if (secsLeft > 0) phaseEl.textContent = t('s2_memorize', { s: secsLeft });
  }, 1000);
  const maskTimer = setTimeout(() => {
    if (runId !== stepRunId) return;
    clearInterval(countTimer);
    factsEl.querySelectorAll('.s2-fact').forEach((el) => el.classList.add('masked'));
    showPrompt();
  }, 4000);

  runTimer(25, (frac) => paintTimer(frac, 25), () => {
    clearTimeout(maskTimer);
    clearInterval(countTimer);
    audit.s2 = Math.round((correct / promptOrder.length) * 100);
    nextStep();
  });

  stepCleanup = () => { clearTimeout(maskTimer); clearInterval(countTimer); };
}

// ═══ STEP 3 — Rapid Focus Switch ═════════════════════════════════════
const S3_SHAPES = ['▲', '●', '■', '◆'];
const S3_COLORS = [
  { name: 'cyan', hex: '#00f0ff' },
  { name: 'coral', hex: '#ff2e63' },
  { name: 'gold', hex: '#ffd166' },
  { name: 'emerald', hex: '#2ee66b' },
];

function startStep3() {
  setStepChrome(3, 's3_title', 's3_instr');
  showScreen('screen-step');
  $('#area-s3').hidden = false;

  const targetEl = $('#s3-target');
  const ruleEl = $('#s3-rule');
  const optsEl = $('#s3-opts');
  const scoreEl = $('#s3-score');
  let rule = 'shape'; // alternates every 4s
  let hits = 0, errors = 0;
  let target = null;
  let roundTimer = null;
  const runId = stepRunId;

  function pickTarget() {
    target = {
      shape: S3_SHAPES[Math.floor(Math.random() * S3_SHAPES.length)],
      color: S3_COLORS[Math.floor(Math.random() * S3_COLORS.length)],
    };
    // Single unmistakable Target: ONE large geometric shape rendered in the
    // target color — the user reads both shape and color off the same glyph.
    targetEl.innerHTML = '<span class="tc-shape" style="color:' + target.color.hex + '">' + target.shape + '</span>';
  }

  function renderOptions() {
    optsEl.innerHTML = '';
    const correctVal = rule === 'shape' ? target.shape : target.color;
    // Build 4 options; exactly one matches the active rule attribute. Every
    // card shows ONE colored shape — both attributes stay visible so the user
    // must actively filter shape vs. color.
    const options = [];
    if (rule === 'shape') {
      // all different shapes; colors random
      S3_SHAPES.forEach((shape) => {
        options.push({ shape, color: S3_COLORS[Math.floor(Math.random() * S3_COLORS.length)] });
      });
    } else {
      // all different colors; shapes random
      S3_COLORS.forEach((color) => {
        options.push({ shape: S3_SHAPES[Math.floor(Math.random() * S3_SHAPES.length)], color });
      });
    }
    shuffle(options).forEach((opt) => {
      const b = document.createElement('button');
      b.className = 's3-opt';
      b.innerHTML = '<span class="so-shape" style="color:' + opt.color.hex + '">' + opt.shape + '</span>';
      b.addEventListener('click', () => {
        const val = rule === 'shape' ? opt.shape : opt.color;
        const ok = val === correctVal;
        if (ok) { hits++; b.classList.add('hit'); }
        else { errors++; b.classList.add('bad'); }
        scoreEl.textContent = '✓ ' + hits + '   ✗ ' + errors;
        setTimeout(() => { if (runId === stepRunId) newRound(); }, 220);
      });
      optsEl.appendChild(b);
    });
  }

  function setRule(r, announce) {
    rule = r;
    // High-contrast pill banner: big bold MATCH SHAPE / MATCH COLOR label on
    // top, localized instruction as a smaller sub-line.
    ruleEl.innerHTML =
      '<span class="srb-rule">' + t(r === 'shape' ? 's3_match_shape' : 's3_match_color') + '</span>' +
      '<span class="srb-sub">' + t(r === 'shape' ? 's3_instr_shape' : 's3_instr_color') + '</span>';
    ruleEl.className = 's3-rule-banner ' + r;
    if (announce) {
      // Restart the pulse animation on every rule flip.
      ruleEl.classList.remove('flip');
      void ruleEl.offsetWidth;
      ruleEl.classList.add('flip');
    }
    newRound();
  }

  function newRound() {
    pickTarget();
    renderOptions();
  }

  setRule('shape', false);

  // Rule flips every 4.5s: shape → color → shape → color …
  let flip = 0;
  roundTimer = setInterval(() => {
    flip++;
    setRule(flip % 2 === 1 ? 'color' : 'shape', true);
  }, 4500);

  runTimer(STEP_DURATIONS.s3, (frac) => paintTimer(frac, STEP_DURATIONS.s3), () => {
    clearInterval(roundTimer);
    audit.s3 = clamp(Math.round(hits * 9 - errors * 6), 0, 100);
    nextStep();
  });

  stepCleanup = () => clearInterval(roundTimer);
}

// ═══ STEP 4 — Scroll Habits ══════════════════════════════════════════
function startStep4() {
  setStepChrome(4, 's4_title', 's4_instr');
  showScreen('screen-step');
  $('#area-s4').hidden = false;

  const questions = [
    { key: 's4_q1', opts: ['s4_h0', 's4_h1', 's4_h2', 's4_h3'] },
    { key: 's4_q2', opts: ['s4_n0', 's4_n1', 's4_n2', 's4_n3'] },
  ];
  let qi = 0;
  const answers = [null, null];
  const runId = stepRunId;

  // No auto-advance: the user answers at their own pace. The calm progress
  // dots are the only indicator; the step ends when Q2 is answered.
  $('#timer-num').textContent = '—';
  $('#timer-bar').style.width = '100%';

  function renderQ() {
    if (runId !== stepRunId) return;
    const q = questions[qi];
    $('#s4-q-text').textContent = t(q.key);
    const wrap = $('#s4-opts');
    wrap.innerHTML = '';
    q.opts.forEach((ok, i) => {
      const b = document.createElement('button');
      b.className = 's4-opt';
      b.textContent = t(ok);
      b.addEventListener('click', () => pick(i));
      wrap.appendChild(b);
    });
    // progress dots
    const prog = $('#s4-progress');
    prog.innerHTML = '';
    for (let i = 0; i < questions.length; i++) {
      const d = document.createElement('i');
      d.className = i < qi ? 'done' : (i === qi ? 'cur' : '');
      prog.appendChild(d);
    }
  }

  function pick(idx) {
    if (runId !== stepRunId) return;
    if (answers[qi] !== null) return; // question already answered — ignore double-taps
    if (idx !== null) {
      answers[qi] = idx;
      const btns = $('#s4-opts').querySelectorAll('.s4-opt');
      btns.forEach((b) => { b.disabled = true; });
      if (btns[idx]) btns[idx].classList.add('sel');
    }
    qi++;
    if (qi < questions.length) {
      setTimeout(renderQ, 350);
    } else {
      finish();
    }
  }

  function finish() {
    if (runId !== stepRunId) return;
    audit.hIdx = answers[0] === null ? 1 : answers[0]; // neutral default = middle option
    audit.nIdx = answers[1] === null ? 1 : answers[1];
    audit.habit = clamp(Math.round(((audit.hIdx + audit.nIdx) / 6) * 100), 0, 100);
    nextStep();
  }

  renderQ();
  stepCleanup = () => {};
}

// ═══ STEP ORCHESTRATION ══════════════════════════════════════════════
const STEPS = [startStep1, startStep2, startStep3, startStep4];
let stepIndex = 0;
// Incremented by cleanupActiveStep(); async callbacks captured a stale id
// and bail out, guaranteeing zero leftover timers/DOM after any transition.
let stepRunId = 0;

function cleanupActiveStep() {
  stepRunId++;
  stopTimer();
  if (stepCleanup) { stepCleanup(); stepCleanup = null; }
}

function nextStep() {
  cleanupActiveStep();
  stepIndex++;
  if (stepIndex < STEPS.length) {
    STEPS[stepIndex]();
  } else {
    showResults();
  }
}

function startAudit() {
  cleanupActiveStep();
  // Reset every score, counter, and dynamically spawned node so a retake
  // starts 100% fresh regardless of where the previous run ended.
  audit.s1 = audit.s2 = audit.s3 = 0;
  audit.habit = null; audit.hIdx = 0; audit.nIdx = 0;
  $('#s1-hits').textContent = '0';
  $('#s1-traps').textContent = '0';
  $('#s1-feed').innerHTML = '';
  $('#s2-phase-label').textContent = '';
  $('#s2-facts').innerHTML = '';
  $('#s3-target').innerHTML = '';
  $('#s3-rule').textContent = '';
  $('#s3-opts').innerHTML = '';
  $('#s3-score').textContent = '';
  $('#s4-q-text').textContent = '';
  $('#s4-opts').innerHTML = '';
  $('#s4-progress').innerHTML = '';
  $('#timer-bar').style.width = '100%';
  stepIndex = 0;
  STEPS[0]();
}

// ═══ Results ═════════════════════════════════════════════════════════
function computeScores() {
  const autopilot = clamp(Math.round(
    audit.s1 * 0.30 + audit.s2 * 0.25 + audit.s3 * 0.25 + (audit.habit || 0) * 0.20
  ), 0, 100);
  const focusSpan = Math.max(8, Math.round(90 - autopilot * 0.72)); // seconds
  let arch;
  if (autopilot >= 70) arch = 1;
  else if (autopilot >= 45) arch = 2;
  else if (autopilot >= 22) arch = 3;
  else arch = 4;
  return { autopilot, focusSpan, arch };
}

function showResults() {
  // Strict isolation: hide every step panel before showing the dashboard.
  ['area-s1', 'area-s2', 'area-s3', 'area-s4'].forEach((id) => { $('#' + id).hidden = true; });
  showScreen('screen-result');
  // Ghost-click guard: the tap that answered the last step must never
  // fall through onto a result button (e.g. Retake Audit).
  ['btn-share', 'btn-card', 'btn-again'].forEach((id) => {
    const b = $('#' + id);
    b.style.pointerEvents = 'none';
    setTimeout(() => { b.style.pointerEvents = ''; }, 450);
  });
  const { autopilot, focusSpan, arch } = computeScores();

  // Ring
  const ring = $('#ring-fg');
  const CIRC = 326.7;
  ring.style.strokeDashoffset = CIRC;
  ring.classList.toggle('hot', autopilot >= 55);
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      ring.style.strokeDashoffset = (CIRC * (1 - autopilot / 100)).toFixed(1);
    });
  });
  // Count-up number
  animateCount($('#r-score-num'), autopilot, '%', 1100);
  $('#r-focus-val').textContent = focusSpan + 's';

  $('#arch-name').textContent = t('arch_' + arch);
  $('#arch-desc').textContent = t('archd_' + arch);
  const dot = $('#arch-dot');
  dot.className = 'arch-dot' + (arch === 1 ? ' hot' : arch === 4 ? ' cool' : '');

  // Android highlight
  const isAndroid = /Android/i.test(navigator.userAgent || '');
  document.body.classList.toggle('is-android', isAndroid);
  $('#btn-play').classList.toggle('cta-btn-play-android', isAndroid);

  window.__lastResult = { autopilot, focusSpan, arch };
}

// ═══ Share + result card ═════════════════════════════════════════════
function shareText() {
  const r = window.__lastResult || { autopilot: 0, focusSpan: 0, arch: 1 };
  return 'ScrollPulse — ' + t('arch_' + r.arch) + ' (' + r.autopilot + '%). ' +
    t('r_focus') + ': ' + r.focusSpan + 's. ' + SHARE_URL;
}

function initShare() {
  $('#btn-share').addEventListener('click', async () => {
    const text = shareText();
    if (navigator.share) {
      try {
        await navigator.share({ title: 'ScrollPulse', text, url: SHARE_URL });
        return;
      } catch (e) { /* user cancelled or unsupported — fall through */ }
    }
    try {
      await navigator.clipboard.writeText(text + ' ' + SHARE_URL);
      flashButton($('#btn-share'), t('r_share_copied'));
    } catch (e) {
      // clipboard blocked — show the URL in a prompt-free way
      flashButton($('#btn-share'), SHARE_URL);
    }
  });
}

function flashButton(btn, msg) {
  const orig = btn.textContent;
  btn.textContent = msg;
  setTimeout(() => { btn.textContent = orig; }, 2200);
}

function initResultCard() {
  $('#btn-card').addEventListener('click', () => {
    const r = window.__lastResult || { autopilot: 0, focusSpan: 0, arch: 1 };
    const canvas = document.createElement('canvas');
    canvas.width = 720; canvas.height = 405;
    const ctx = canvas.getContext('2d');

    // background
    const grad = ctx.createLinearGradient(0, 0, 720, 405);
    grad.addColorStop(0, '#09090d');
    grad.addColorStop(1, '#12121c');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 720, 405);

    // accent glows
    ctx.save();
    ctx.globalAlpha = 0.16;
    const g1 = ctx.createRadialGradient(620, -20, 10, 620, -20, 260);
    g1.addColorStop(0, '#00f0ff'); g1.addColorStop(1, 'transparent');
    ctx.fillStyle = g1; ctx.fillRect(0, 0, 720, 405);
    const g2 = ctx.createRadialGradient(-30, 430, 10, -30, 430, 260);
    g2.addColorStop(0, '#ff2e63'); g2.addColorStop(1, 'transparent');
    ctx.fillStyle = g2; ctx.fillRect(0, 0, 720, 405);
    ctx.restore();

    // wordmark
    ctx.fillStyle = '#00f0ff';
    ctx.font = '800 30px system-ui, sans-serif';
    ctx.fillText('◉ ScrollPulse', 48, 66);
    ctx.fillStyle = '#9a9ab0';
    ctx.font = '600 15px system-ui, sans-serif';
    ctx.fillText('60-Second Doomscrolling & Focus Audit', 50, 92);

    // score
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 96px system-ui, sans-serif';
    ctx.fillText(r.autopilot + '%', 48, 220);
    ctx.fillStyle = '#9a9ab0';
    ctx.font = '700 17px system-ui, sans-serif';
    ctx.fillText(t('r_score'), 52, 252);

    // archetype
    ctx.fillStyle = '#ffd166';
    ctx.font = '900 30px system-ui, sans-serif';
    ctx.fillText(t('arch_' + r.arch), 48, 312);
    ctx.fillStyle = '#9a9ab0';
    ctx.font = '600 16px system-ui, sans-serif';
    ctx.fillText(t('r_focus') + ': ' + r.focusSpan + 's', 48, 342);

    // footer URL
    ctx.fillStyle = '#00f0ff';
    ctx.font = '800 20px system-ui, sans-serif';
    ctx.fillText('pulse.smartok.app', 48, 378);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = 'scrollpulse-result.png';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    }, 'image/png');
  });
}

// ═══ Helpers ═════════════════════════════════════════════════════════
function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}
function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function animateCount(el, target, suffix, dur) {
  const start = performance.now();
  function frame(now) {
    const p = clamp((now - start) / dur, 0, 1);
    el.textContent = Math.round(target * (1 - Math.pow(1 - p, 3))) + suffix;
    if (p < 1) requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

// ═══ FIXED INTERACTIVE BACKGROUND ════════════════════════════════════
// Ported from SmarTokWebsite's showcase FX: cursor spotlight + spark
// particles on a fixed full-viewport canvas. Initializes immediately via
// ResizeObserver + devicePixelRatio scaling (no reload needed), reacts to
// mousemove/touchmove, and drifts autonomously when idle.
(function initBgFx() {
  // Self-healing: if the markup is missing or was stripped, build the layer
  // dynamically and prepend it to <body> so the effect can never silently
  // fail to exist.
  var fx = document.querySelector('.bg-fx');
  if (!fx) {
    fx = document.createElement('div');
    fx.className = 'bg-fx';
    fx.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(fx, document.body.firstChild);
  }
  var spot = document.getElementById('bg-spot');
  if (!spot) {
    spot = document.createElement('div');
    spot.id = 'bg-spot';
    spot.className = 'bg-spot';
    fx.insertBefore(spot, fx.firstChild);
  }
  var canvas = document.getElementById('bg-sparks');
  if (!canvas) {
    canvas = document.createElement('canvas');
    canvas.id = 'bg-sparks';
    fx.appendChild(canvas);
  }
  // Inline critical styles: the canvas must be visible even if the
  // stylesheet fails to load or is cached stale.
  canvas.style.cssText = 'position:fixed;inset:0;z-index:0;width:100vw;height:100vh;' +
    'display:block;opacity:1;visibility:visible;pointer-events:none;';
  fx.style.cssText = 'position:fixed;inset:0;z-index:0;overflow:hidden;' +
    'pointer-events:none;display:block;opacity:1;visibility:visible;';

  var ctx = canvas.getContext('2d');
  if (!ctx) return;
  var W = 0, H = 0;
  var SPOT_RADIUS = 380;
  var pointer = { x: 0, y: 0, tx: 0, ty: 0, inside: false };
  var spotOpacity = 0.32;
  var idleT = Math.random() * Math.PI * 2;
  var particles = [];
  var rafId = null;
  // Cursor dynamics: smoothed speed drives glow intensity, spark trails,
  // repulsion strength and spawn bursts.
  var ptrSpeed = 0, lastPX = -1, lastPY = -1, lastPT = 0, moveBoost = 0;

  var SPARK_COLORS = [
    '0, 240, 255',   // electric cyan (dominant)
    '0, 240, 255',
    '0, 240, 255',
    '255, 255, 255', // soft white
    '255, 46, 99'    // ScrollPulse coral accent
  ];

  function resize() {
    W = window.innerWidth || document.documentElement.clientWidth;
    H = window.innerHeight || document.documentElement.clientHeight;
    if (W <= 0 || H <= 0) return;
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (!pointer.inside) { pointer.tx = W / 2; pointer.ty = H / 2; }
  }

  function makeSpark() {
    return {
      x: Math.random() * W,
      y: Math.random() * H,
      vx: 0, vy: 0,
      bx: (Math.random() - 0.5) * 0.3,
      by: (Math.random() - 0.5) * 0.22 - 0.04,
      r: 1 + Math.random() * 1.25, // 2px–4.5px diameter
      c: SPARK_COLORS[Math.floor(Math.random() * SPARK_COLORS.length)],
      tw: Math.random() * Math.PI * 2,
      ts: 0.01 + Math.random() * 0.025,
      boost: 0
    };
  }

  function seedSparks() {
    particles = [];
    // Fixed vivid density: 45–60 sparks regardless of viewport size.
    var count = Math.max(45, Math.min(60, Math.round((W * H) / 28000)));
    for (var i = 0; i < count; i++) particles.push(makeSpark());
  }

  function frame() {
    // Idle drift: gentle autonomous orbit when no pointer is active.
    if (!pointer.inside) {
      idleT += 0.004;
      pointer.tx = (W / 2) + Math.sin(idleT) * W * 0.22;
      pointer.ty = (H / 2) + Math.cos(idleT * 0.7) * H * 0.18;
    }
    pointer.x += (pointer.tx - pointer.x) * 0.09;
    pointer.y += (pointer.ty - pointer.y) * 0.09;
    spotOpacity += ((pointer.inside ? 0.6 : 0.32) - spotOpacity) * 0.06;
    spot.style.opacity = spotOpacity.toFixed(3);
    spot.style.transform = 'translate3d(' +
      (pointer.x - SPOT_RADIUS) + 'px,' + (pointer.y - SPOT_RADIUS) + 'px,0)';

    ctx.clearRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'lighter';

    var repelR = 120, repelR2 = repelR * repelR;
    var glintR = 140, glintR2 = glintR * glintR;

    // Interactive cursor glow: cyan→coral radial gradient that flares while
    // the pointer moves (moveBoost) and relaxes when idle.
    moveBoost *= 0.93;
    if (ptrSpeed > 0.05) ptrSpeed *= 0.92;
    var glowA = 0.10 + moveBoost * 0.45;
    var gr = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 220);
    gr.addColorStop(0, 'rgba(0,240,255,' + (glowA * 0.9).toFixed(3) + ')');
    gr.addColorStop(0.45, 'rgba(0,240,255,' + (glowA * 0.35).toFixed(3) + ')');
    gr.addColorStop(0.78, 'rgba(255,46,99,' + (glowA * 0.20).toFixed(3) + ')');
    gr.addColorStop(1, 'rgba(255,46,99,0)');
    ctx.fillStyle = gr;
    ctx.fillRect(pointer.x - 220, pointer.y - 220, 440, 440);

    for (var i = 0; i < particles.length; i++) {
      var p = particles[i];
      var dx = p.x - pointer.x, dy = p.y - pointer.y;
      var d2 = dx * dx + dy * dy;
      if (d2 < repelR2 && d2 > 0.01) {
        var d = Math.sqrt(d2);
        var f = ((repelR - d) / repelR) * 0.95;
        p.vx += (dx / d) * f;
        p.vy += (dy / d) * f;
        p.boost = Math.min(1, p.boost + f * 0.3);
      }
      p.boost *= 0.94;
      p.vx = p.vx * 0.95 + p.bx * 0.05;
      p.vy = p.vy * 0.95 + p.by * 0.05;
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < -10) p.x = W + 10; else if (p.x > W + 10) p.x = -10;
      if (p.y < -10) p.y = H + 10; else if (p.y > H + 10) p.y = -10;

      p.tw += p.ts;
      // Cursor proximity brightens the spark (drives the "reaction" read).
      var proxBoost = Math.min(1, (1 - Math.sqrt(d2) / repelR) * 1.4);
      var alpha = (0.45 + 0.5 * (0.5 + 0.5 * Math.sin(p.tw))) * (0.7 + Math.max(p.boost, proxBoost) * 0.9 + moveBoost * 0.25);
      alpha = Math.min(0.95, alpha);

      var glowR = p.r * (4 + p.boost * 3);
      // Short motion trail behind each spark.
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(' + p.c + ',' + (alpha * 0.22).toFixed(3) + ')';
      ctx.lineWidth = p.r * 0.8;
      ctx.lineCap = 'round';
      ctx.moveTo(p.x - p.vx * 4, p.y - p.vy * 4);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
      // Outer glow halo.
      ctx.beginPath();
      ctx.fillStyle = 'rgba(' + p.c + ',' + (alpha * 0.3).toFixed(3) + ')';
      ctx.arc(p.x, p.y, glowR, 0, Math.PI * 2);
      ctx.fill();
      // Bright core with shadowBlur glow.
      ctx.save();
      ctx.shadowColor = 'rgba(' + p.c + ',0.9)';
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.fillStyle = 'rgba(' + p.c + ',' + alpha.toFixed(3) + ')';
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      if (d2 < glintR2 && d2 > 1) {
        var gd = Math.sqrt(d2);
        // Fine glowing threads linking nearby sparks to the cursor.
        var ga = (1 - gd / glintR) * (0.30 + moveBoost * 0.40) * (pointer.inside ? 1 : 0.4);
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(0, 240, 255,' + ga.toFixed(3) + ')';
        ctx.lineWidth = 0.6;
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(pointer.x, pointer.y);
        ctx.stroke();
      }
    }

    // Fast pointer movement emits tiny spark bursts at the cursor.
    if (pointer.inside && ptrSpeed > 6 && particles.length < 110 && Math.random() < 0.5) {
      var burst = 2 + (Math.random() < 0.4 ? 1 : 0);
      for (var s = 0; s < burst; s++) {
        var ang = Math.random() * Math.PI * 2;
        var sp = 1 + Math.random() * 2.2;
        var np = makeSpark();
        np.x = pointer.x + (Math.random() - 0.5) * 30;
        np.y = pointer.y + (Math.random() - 0.5) * 30;
        np.vx = Math.cos(ang) * sp;
        np.vy = Math.sin(ang) * sp;
        np.boost = 0.8;
        particles.push(np);
      }
    }
    if (particles.length > 140) particles.splice(0, particles.length - 140);

    ctx.globalCompositeOperation = 'source-over';
    rafId = requestAnimationFrame(frame);
  }

  function start() { if (rafId === null) rafId = requestAnimationFrame(frame); }
  function stop() { if (rafId !== null) { cancelAnimationFrame(rafId); rafId = null; } }

  // Pointer input: pointermove covers mouse/pen/touch-drag; mousemove and
  // touchstart/touchmove are fallbacks for older engines. Coordinates are
  // viewport-relative because the layer is position:fixed.
  function onMove(clientX, clientY) {
    var now = performance.now();
    if (lastPX >= 0 && lastPT > 0) {
      var dt = Math.max(1, now - lastPT);
      // px per ~16ms frame, smoothed — drives glow, threads and bursts.
      var inst = Math.sqrt((clientX - lastPX) * (clientX - lastPX) +
        (clientY - lastPY) * (clientY - lastPY)) / dt * 16;
      ptrSpeed = ptrSpeed * 0.75 + inst * 0.25;
      if (inst > 0.4) moveBoost = Math.min(1, moveBoost + inst * 0.08);
    }
    lastPX = clientX; lastPY = clientY; lastPT = now;
    pointer.tx = clientX;
    pointer.ty = clientY;
    pointer.inside = true;
  }
  // Listen at every level so no browser/element quirk can swallow the move.
  [window, document.body, document].forEach(function (host) {
    if (!host || !host.addEventListener) return;
    host.addEventListener('pointermove', function (e) { onMove(e.clientX, e.clientY); }, { passive: true });
    host.addEventListener('mousemove', function (e) { onMove(e.clientX, e.clientY); }, { passive: true });
    host.addEventListener('touchstart', function (e) {
      if (e.touches.length) onMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
    host.addEventListener('touchmove', function (e) {
      if (e.touches.length) onMove(e.touches[0].clientX, e.touches[0].clientY);
    }, { passive: true });
  });
  document.documentElement.addEventListener('pointerleave', function () { pointer.inside = false; });
  document.documentElement.addEventListener('mouseleave', function () { pointer.inside = false; });
  window.addEventListener('touchend', function () { pointer.inside = false; }, { passive: true });
  window.addEventListener('touchcancel', function () { pointer.inside = false; }, { passive: true });

  // Resize pipeline: ResizeObserver (content/viewport changes), window
  // resize/orientation/visualViewport, plus pageshow/visibilitychange so the
  // effect always renders correctly on first visit — never 0x0.
  var resizeTimer = null;
  function scheduleResize() {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(function () {
      resize();
      seedSparks();
    }, 120);
  }
  if ('ResizeObserver' in window) {
    var fxParent = canvas.parentNode;
    var ro = new ResizeObserver(scheduleResize);
    ro.observe(fxParent);
    ro.observe(document.body);
  }
  window.addEventListener('resize', scheduleResize);
  window.addEventListener('orientationchange', scheduleResize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', scheduleResize);
  }
  window.addEventListener('pageshow', scheduleResize);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) scheduleResize();
  });

  // Recovery kick: re-measure, re-seed and guarantee the rAF loop is alive
  // after full load, bfcache restores and tab re-activation.
  function kick() {
    resize();
    seedSparks();
    pointer.x = pointer.tx = W / 2;
    pointer.y = pointer.ty = H / 2;
    start();
  }
  window.addEventListener('load', kick);
  window.addEventListener('pageshow', kick);
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) kick();
  });

  // Immediate first pass: measure + seed + start synchronously so the
  // canvas has explicit non-zero width/height before first paint.
  resize();
  seedSparks();
  pointer.x = pointer.tx = W / 2;
  pointer.y = pointer.ty = H / 2;
  start();
  scheduleResize();
})();

// ═══ Init ════════════════════════════════════════════════════════════
function init() {
  window.applyScrollI18n();

  // Android: highlight the Play Store CTA
  if (/Android/i.test(navigator.userAgent || '')) document.body.classList.add('is-android');

  $('#btn-start').addEventListener('click', startAudit);
  $('#btn-again').addEventListener('click', startAudit);
  $('#btn-play').addEventListener('click', () => {
    // UTM already baked into href; no-op beyond navigation.
  });
  initShare();
  initResultCard();

  // Language switcher
  const sel = $('#lang-select');
  sel.value = ScrollI18n.lang();
  sel.addEventListener('change', () => ScrollI18n.setLanguage(sel.value));

  // Re-render dynamic strings when language changes mid-flow
  window.addEventListener('sp:lang', () => {
    if ($('#screen-step').classList.contains('active')) {
      // Re-localize static chrome of current step
      const labels = { 1: ['s1_title', 's1_instr'], 2: ['s2_title', 's2_instr'], 3: ['s3_title', 's3_instr'], 4: ['s4_title', 's4_instr'] };
      const l = labels[stepIndex + 1];
      if (l) {
        $('#step-title').textContent = t(l[0]);
        $('#step-instr').textContent = t(l[1]);
        $('#step-label').textContent = t('step_of', { n: stepIndex + 1 });
      }
    }
    if ($('#screen-result').classList.contains('active') && window.__lastResult) {
      showResults();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
