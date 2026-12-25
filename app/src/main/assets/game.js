(function () {
  'use strict';

  // ---- Rules you may want to tune ----
  const SEALS_PER_QUESTION = 5;
  const ANSWERS_PER_STAGE = 5;
  const BEAR_SPEED = 430;
  // One villain per stage, then round again, faster. warn: seconds of red lane before the
  // attack; speed: pixels per second; attacks: how many to dodge; rest: seconds between them;
  // reach: how close (sideways from its path) it can catch the bear.
  const VILLAINS = [
    { id: 'orca', name: 'orca', an: 'An', warn: 0.6, speed: 1100, attacks: 4, rest: 0.5, reach: 62, tip: 'Swim up or down, out of the red lane.' },
    { id: 'walrus', name: 'walrus', an: 'A', warn: 0.74, speed: 800, attacks: 4, rest: 0.5, reach: 78, tip: 'It dives from above. Swim left or right.' },
    { id: 'squid', name: 'giant squid', an: 'A', warn: 0.48, speed: 1500, attacks: 5, rest: 0.45, reach: 64, tip: 'It shoots across at a slant. Watch which way the arrows point.' },
    { id: 'shark', name: 'Greenland shark', an: 'A', warn: 0.6, speed: 1150, attacks: 6, rest: 0.5, reach: 62, tip: 'It turns around and comes straight back, so keep moving.' },
    { id: 'crab', name: 'giant crab', an: 'A', warn: 0.75, speed: 900, attacks: 5, rest: 0.45, reach: 74, tip: 'Two claws reach up at once. Swim to the open side.' }
  ];
  const villainFor = (stage) => VILLAINS[(stage - 1) % VILLAINS.length];
  const lapFor = (stage) => Math.floor((stage - 1) / VILLAINS.length);
  // Grades 1 and 2 get longer to react.
  const warnFor = (stage) => Math.max(0.42, villainFor(stage).warn * Math.pow(0.88, lapFor(stage))) + (grade <= 2 ? 0.25 : 0);
  const attacksFor = (stage) => villainFor(stage).attacks + Math.min(3, lapFor(stage));
  // Traps, and the first stage each one appears in. A trap holds the bear and costs one seal.
  const TRAPS = [
    { id: 'net', from: 3, name: 'fishing nets', hit: 'Tangled in a net!' },
    { id: 'hook', from: 4, name: 'fish hooks', hit: 'Caught on a hook!' },
    { id: 'mine', from: 5, name: 'sea mines', hit: 'Boom! A sea mine!' }
  ];
  const STUCK_TIME = 1.2;
  // A bonus for every 10 seals, given in this order, then round again.
  const SEALS_PER_BONUS = 10;
  const BONUSES = [
    { id: 'shield', text: 'Bonus! A shield saves you once' },
    { id: 'fast', text: 'Bonus! Fast swimming', secs: 15 },
    { id: 'double', text: 'Bonus! Seals count double', secs: 15 }
  ];
  // Boss boxing match, after every fifth stage. Times are in seconds.
  const BOSS = { name: 'Donald Trump', every: 5, health: 18, hearts: 5, windup: 0.75, open: 1.3, hitsPerQuestion: 5, powerPunch: 3 };
  const sealSpeedFor = (stage) => 90 + Math.min(stage, 8) * 18;

  const $ = (id) => document.getElementById(id);
  const canvas = $('c'), ctx = canvas.getContext('2d');
  const TAU = Math.PI * 2, SURF = 118;
  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  const THEMES = [
    { sky: ['#8fd0ea', '#e6f4f3'], sea: ['#2f9dbd', '#0b3f63'], berg: '#c8e4ec', stars: false },
    { sky: ['#f08a5d', '#fbd9a5'], sea: ['#3a7f9c', '#172f55'], berg: '#e9b9a4', stars: false },
    { sky: ['#0b1a3a', '#1f5a6b'], sea: ['#1b6a7d', '#071c36'], berg: '#4f8292', stars: true },
    { sky: ['#a9b8bf', '#dfe6e3'], sea: ['#3f8c8a', '#0d3a40'], berg: '#c9d3d4', stars: false },
    { sky: ['#e58fa8', '#fbe0d6'], sea: ['#4b86b4', '#2a2350'], berg: '#eac3cb', stars: false }
  ];

  // ---- Saved settings ----
  const store = {
    get(k, d) { try { const v = localStorage.getItem('pbm.' + k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('pbm.' + k, JSON.stringify(v)); } catch (e) { /* storage off */ } }
  };

  // ---- Sound ----
  let audio = null, muted = store.get('muted', false);
  function tone(freq, dur, opt) {
    if (muted || !audio) return;
    opt = opt || {};
    const t = audio.currentTime + (opt.at || 0), o = audio.createOscillator(), g = audio.createGain();
    o.type = opt.type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (opt.to) o.frequency.exponentialRampToValueAtTime(opt.to, t + dur);
    g.gain.setValueAtTime(opt.vol || 0.16, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(audio.destination);
    o.start(t);
    o.stop(t + dur);
  }
  const sfx = {
    chomp() { tone(260, 0.09, { to: 120, type: 'triangle' }); tone(420, 0.1, { at: 0.08, to: 700 }); },
    right() { [523, 659, 784].forEach((f, i) => tone(f, 0.2, { at: i * 0.1 })); },
    wrong() { tone(220, 0.35, { to: 140, type: 'triangle' }); },
    warn() { tone(170, 0.22, { type: 'sawtooth', vol: 0.07 }); tone(170, 0.22, { type: 'sawtooth', vol: 0.07, at: 0.28 }); },
    charge() { tone(120, 0.7, { to: 50, type: 'sawtooth', vol: 0.1 }); },
    bonus() { [659, 880, 1175, 1568].forEach((f, i) => tone(f, 0.16, { at: i * 0.07, type: 'triangle' })); },
    pop() { tone(700, 0.18, { to: 180, type: 'triangle' }); },
    trap() { tone(190, 0.3, { to: 70, type: 'square', vol: 0.08 }); },
    punch() { tone(150, 0.14, { to: 55, type: 'square', vol: 0.12 }); },
    block() { tone(330, 0.06, { to: 240, type: 'triangle', vol: 0.1 }); },
    dodge() { tone(500, 0.14, { to: 900 }); },
    win() { [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, 0.24, { at: i * 0.12 })); },
    caught() { tone(300, 0.7, { to: 60, type: 'triangle' }); }
  };
  addEventListener('pointerdown', () => {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!audio && AC) audio = new AC();
    if (audio && audio.state === 'suspended') audio.resume();
  }, true);

  // ---- State ----
  let W = 960, H = 540, scale = 1;
  let state = 'menu';       // menu, play, quiz, chase, caught, win
  let paused = false;
  let grade = store.get('grade', 3), stage = 1, correct = 0, eaten = 0;
  let time = 0, scroll = 0, spawnIn = 0, shake = 0;
  let seals = [], bubbles = [], ink = [], blood = [], traps = [], foe = null, fight = null;
  let trapIn = 0, stuck = 0, safe = 0;            // safe: seconds the bear cannot be caught
  let total = 0, bonusDue = 0, bonusCount = 0, shields = 0, fast = 0, double = 0;
  const bear = { x: 240, y: 300, vx: 0, vy: 0, tx: 240, ty: 300, mouth: 0, visible: true };
  const keys = {};
  const fish = Array.from({ length: 14 }, () => ({ x: rand(0, 1600), y: rand(0, 1), d: rand(0.4, 1), p: rand(0, TAU) }));

  let sizedFor = '';
  function resize() {
    // Android can start the page before the screen has a size; frame() tries again.
    if (!innerWidth || !innerHeight) return;
    const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio || 1, 2);
    sizedFor = w + 'x' + h;
    scale = Math.min(h / 540, w / 760);
    W = w / scale;
    H = h / scale;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    ctx.setTransform(scale * dpr, 0, 0, scale * dpr, 0, 0);
    holdBear();
  }
  const floorY = () => H - 46;
  function holdBear() {
    bear.x = clamp(bear.x, 70, W - 90);
    bear.y = clamp(bear.y, SURF + 22, floorY() - 40);
    bear.tx = bear.x;
    bear.ty = bear.y;
  }

  // ---- Controls: the bear swims to your finger; arrow keys also work ----
  function aim(e) {
    bear.tx = e.clientX / scale;
    bear.ty = e.clientY / scale;
  }
  canvas.addEventListener('pointerdown', aim);
  canvas.addEventListener('pointermove', aim);
  addEventListener('keydown', (e) => {
    keys[e.key] = true;
    if (e.key === 'Escape') back();
    if (state === 'boss' && !e.repeat) {
      if (e.key === 'ArrowDown') duck();
      if (e.key === ' ' || e.key === 'ArrowRight') { e.preventDefault(); punch(); }
    }
  });
  addEventListener('keyup', (e) => { keys[e.key] = false; });

  // ---- Screens ----
  const overlay = $('overlay'), panel = $('panel');
  function screen(html) {
    panel.innerHTML = html;
    panel.scrollTop = 0;
    overlay.hidden = false;
  }
  function onTap(sel, fn) { panel.querySelectorAll(sel).forEach((b) => b.addEventListener('click', () => fn(b))); }

  let toastTimer = 0;
  function toast(text, ms) {
    $('toast').textContent = text;
    $('toast').classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => $('toast').classList.remove('show'), ms || 1600);
  }

  function hud() {
    const n = (count, total, on, off) => on.repeat(count) + off.repeat(total - count);
    $('stageChip').textContent = fight ? `Grade ${grade}, boss match` : `Grade ${grade}, Stage ${stage}`;
    $('starChip').innerHTML = n(correct, ANSWERS_PER_STAGE, '<span class="star on">\u2605</span>', '<span class="star">\u2605</span>');
    $('starChip').setAttribute('aria-label', `${correct} of ${ANSWERS_PER_STAGE} questions right`);
    $('sealChip').innerHTML = 'Seals ' + n(eaten, SEALS_PER_QUESTION, '<span class="pip on"></span>', '<span class="pip"></span>');
    $('sealChip').setAttribute('aria-label', `${eaten} of ${SEALS_PER_QUESTION} seals`);
    $('bonusChip').textContent = `Bonus ${total % SEALS_PER_BONUS}/${SEALS_PER_BONUS}`;
    showPowers();
    $('mute').innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9v6h4l5 4V5L8 9z" fill="currentColor"/>' +
      (muted ? '<path d="M17 9l5 6M22 9l-5 6"/>' : '<path d="M16.5 9a4 4 0 010 6M19 6.5a8 8 0 010 11"/>') + '</svg>';
    $('mute').setAttribute('aria-label', muted ? 'Turn sound on' : 'Turn sound off');
  }

  function showPowers() {
    const on = [];
    if (shields) on.push(shields > 1 ? `Shield \u00d7${shields}` : 'Shield');
    if (fast > 0) on.push(`Fast ${Math.ceil(fast)}s`);
    if (double > 0) on.push(`Double seals ${Math.ceil(double)}s`);
    const text = on.join(', ');
    if ($('powers').textContent !== text) $('powers').textContent = text;
    $('powers').hidden = !text;
  }

  function dropPowers() { shields = fast = double = bonusDue = 0; }

  // Hands over an earned bonus and returns its message, or '' if none is due.
  function giveBonus() {
    if (!bonusDue) return '';
    bonusDue = 0;
    const b = BONUSES[bonusCount++ % BONUSES.length];
    if (b.id === 'shield') shields = Math.min(3, shields + 1);
    else if (b.id === 'fast') fast = b.secs;
    else double = b.secs;
    sfx.bonus();
    hud();
    return b.text;
  }

  function leaveRing() {
    fight = null;
    $('fight').hidden = true;
    $('hud').classList.remove('boss');
  }

  function showMenu() {
    leaveRing();
    state = 'menu';
    paused = false;
    foe = null;
    seals = [];
    traps = [];
    blood = [];
    stuck = safe = 0;
    dropPowers();
    bear.visible = true;
    $('hud').hidden = true;
    $('powers').hidden = true;
    const btn = (g) => {
      const best = store.get('best' + g, 0);
      return `<button class="btn" data-g="${g}">Grade ${g}<small>${best ? 'Stages won: ' + best : 'Not played yet'}</small></button>`;
    };
    screen(`<h1>Polar Bear Math</h1>
      <p>Drag to swim and eat seals. Every ${SEALS_PER_QUESTION} seals, answer a math question. Get ${ANSWERS_PER_STAGE} right to win the stage. Every ${SEALS_PER_BONUS} seals earn a bonus.</p>
      <div class="grid">${[1, 2, 3, 4, 5, 6].map(btn).join('')}</div>
      <button class="btn" id="boss">Practice the boss match</button>`);
    $('boss').addEventListener('click', () => { stage = 1; startBoss(true); });
    onTap('[data-g]', (b) => {
      grade = Number(b.dataset.g);
      store.set('grade', grade);
      total = bonusCount = 0;
      startStage(1);
    });
  }

  function startStage(n) {
    leaveRing();
    stage = n;
    correct = 0;
    eaten = 0;
    seals = [];
    traps = [];
    blood = [];
    stuck = 0;
    bear.visible = true;
    bear.x = 200;
    bear.y = H * 0.55;
    bear.vx = bear.vy = 0;
    $('hud').hidden = false;
    const trap = TRAPS.find((t) => t.from === stage);
    trapIn = 2.5;
    if (!swim()) toast(trap ? `Stage ${stage}: dodge the ${trap.name}!` : `Stage ${stage}`, trap ? 2600 : 1600);
  }

  function swim() {
    state = 'play';
    foe = null;
    spawnIn = 0.4;
    overlay.hidden = true;
    holdBear();
    hud();
    safe = Math.max(safe, 1);
    const bonus = giveBonus();
    if (bonus) toast(bonus, 2400);
    return bonus;
  }

  // Shows a question. done(ok) updates the game and returns the next button: [label, action].
  function quiz(title, done) {
    state = 'quiz';
    const item = Questions.next(grade, stage);
    screen(`<p>${title}</p><h2>${item.q}</h2>
      <div class="grid answers">${item.choices.map((c) => `<button class="btn" data-a="${c}">${c}</button>`).join('')}</div>
      <div id="after"></div>`);
    const shownAt = performance.now();
    let answered = false;
    onTap('[data-a]', (b) => {
      // Ignore a tap left over from swimming or boxing.
      if (answered || performance.now() - shownAt < 350) return;
      answered = true;
      const ok = b.dataset.a === item.a;
      panel.querySelectorAll('[data-a]').forEach((x) => {
        x.disabled = true;
        if (x.dataset.a === item.a) x.classList.add('right');
      });
      if (!ok) b.classList.add('wrong');
      if (ok) sfx.right(); else sfx.wrong();
      const [label, action] = done(ok);
      hud();
      $('after').innerHTML = `<p>${ok ? 'Correct!' : 'Not quite.'} ${item.why}</p><button class="btn main" id="go">${label}</button>`;
      $('go').addEventListener('click', action);
      $('go').scrollIntoView({ block: 'nearest' });
    });
  }

  function askQuestion() {
    quiz(`Question ${correct + 1} of ${ANSWERS_PER_STAGE}`, (ok) => {
      eaten = 0;
      if (!ok) return [`${villainFor(stage).an} ${villainFor(stage).name} is coming! Swim!`, startChase];
      correct++;
      return correct >= ANSWERS_PER_STAGE ? ['Finish the stage', winStage] : ['Keep swimming', swim];
    });
  }

  // ---- Boss boxing match ----
  function startBoss(practice) {
    fight = { practice, lap: Math.max(0, Math.floor(stage / BOSS.every) - 1), hearts: BOSS.hearts, health: BOSS.health, phase: 'guard', t: 2.6,
      duck: 0, rest: 0, punch: 0, power: 0, stun: 0, hurt: 0, landed: 0, openHits: 0, note: '', noteT: 0 };
    seals = []; traps = []; blood = []; bubbles = []; foe = null;
    $('hud').hidden = false;
    ring();
    hud();
    toast(`Boss match! Bear against ${BOSS.name}`, 2000);
  }

  function ring() {
    state = 'boss';
    overlay.hidden = true;
    $('hud').classList.add('boss');
    $('fight').hidden = false;
  }

  function say(text) { fight.note = text; fight.noteT = 0.8; }

  function duck() {
    const f = fight;
    if (state !== 'boss' || paused || f.duck > 0 || f.rest > 0 || f.stun > 0 || f.punch > 0) return;
    // Ducking on the warning keeps the bear down until the punch has passed.
    f.duck = f.phase === 'windup' ? f.t + 0.3 : 0.6;
  }

  function punch() {
    const f = fight;
    if (state !== 'boss' || paused || f.duck > 0 || f.punch > 0 || f.stun > 0 || f.phase === 'down' || f.phase === 'lost') return;
    f.punch = 0.26;
    if (f.phase !== 'open') { sfx.block(); say('Blocked!'); return; }
    f.health--;
    f.landed++;
    f.openHits++;
    f.hurt = 0.25;
    sfx.punch();
    if (f.health <= 0) { knockOut(); return; }
    // Three hits and the guard goes back up.
    if (f.openHits >= 3) { f.phase = 'guard'; f.t = 0.9; }
    if (f.landed % BOSS.hitsPerQuestion === 0) f.ask = 0.3;
  }

  function knockOut() { fight.phase = 'down'; fight.t = 2; fight.ask = 0; sfx.win(); }

  function loseHeart() {
    const f = fight;
    f.hearts--;
    f.stun = 0.5;
    shake = 0.25;
    sfx.punch();
    if (f.hearts <= 0) { f.phase = 'lost'; f.t = 1.6; f.ask = 0; sfx.caught(); }
  }

  function askBoss() {
    $('fight').hidden = true;
    quiz('Get this right for a power punch!', (ok) => [ok ? 'Power punch!' : 'Back to the ring', () => {
      const f = fight;
      ring();
      f.phase = 'guard';
      f.t = 1.3;
      f.duck = f.punch = 0;
      if (!ok) { loseHeart(); say('Ouch!'); return; }
      f.power = f.punch = 0.5;
      f.hurt = 0.6;
      f.health -= BOSS.powerPunch;
      shake = 0.35;
      sfx.punch();
      say('Pow!');
      if (f.health <= 0) knockOut();
    }]);
  }

  function endBoss(won) {
    const f = fight;
    state = 'win';
    $('fight').hidden = true;
    if (won) store.set('bosses', store.get('bosses', 0) + 1);
    screen(won
      ? `<h1>The bear wins!</h1><p>${BOSS.name} is seeing stars. The bear is the champion of the Arctic!</p><div class="row">${f.practice ? '<button class="btn main" id="again">Fight again</button>' : `<button class="btn main" id="next">Stage ${stage + 1}</button>`}<button class="btn" id="menu">Change grade</button></div>`
      : `<h1>Knocked out!</h1><p>Wait for the red sign, duck under the punch, then hit back while he is tired.</p><div class="row"><button class="btn main" id="again">Fight again</button><button class="btn" id="menu">Change grade</button></div>`);
    if ($('next')) $('next').addEventListener('click', () => startStage(stage + 1));
    if ($('again')) $('again').addEventListener('click', () => startBoss(f.practice));
    $('menu').addEventListener('click', showMenu);
  }

  function stepBoss(dt) {
    const f = fight;
    if (f.duck > 0) { f.duck -= dt; if (f.duck <= 0) f.rest = 0.3; }
    for (const k of ['rest', 'punch', 'power', 'stun', 'hurt', 'noteT']) f[k] = Math.max(0, f[k] - dt);
    if (f.ask > 0) { f.ask -= dt; if (f.ask <= 0) { f.ask = 0; askBoss(); } return; }
    f.t -= dt;
    if (f.t > 0) return;
    if (f.phase === 'down' || f.phase === 'lost') endBoss(f.phase === 'down');
    else if (f.phase === 'guard') {
      f.phase = 'windup';
      // He speeds up once he is losing.
      f.t = Math.max(0.42, BOSS.windup - f.lap * 0.08 - (f.health <= BOSS.health / 2 ? 0.2 : 0)) + (grade <= 2 ? 0.25 : 0);
      sfx.warn();
    } else if (f.phase === 'windup') { f.phase = 'swing'; f.t = 0.12; }
    else if (f.phase === 'swing') {
      if (f.duck > 0) { f.phase = 'open'; f.t = BOSS.open; f.openHits = 0; say('Now punch!'); sfx.dodge(); }
      else { f.phase = 'back'; f.t = 0.2; say('Ouch!'); loseHeart(); }
    } else { f.phase = 'guard'; f.t = rand(0.5, 1.3); }
  }

  function winStage() {
    state = 'win';
    const newTrap = TRAPS.find((t) => t.from === stage + 1);
    store.set('best' + grade, Math.max(store.get('best' + grade, 0), stage));
    sfx.win();
    const boss = stage % BOSS.every === 0;
    screen(`<h1>Stage ${stage} won!</h1><p>You answered ${ANSWERS_PER_STAGE} questions right. ${boss ? `Now for the boss: a boxing match with ${BOSS.name}!</p>` : `Next stage: faster seals, ${newTrap ? newTrap.name + ' to dodge, ' : ''}and watch out for the ${villainFor(stage + 1).name}!</p>`}
      <div class="row"><button class="btn main" id="next">${boss ? 'Boss match' : `Stage ${stage + 1}`}</button><button class="btn" id="menu">Change grade</button></div>`);
    $('next').addEventListener('click', () => (boss ? startBoss(false) : startStage(stage + 1)));
    $('menu').addEventListener('click', showMenu);
  }

  function startChase() {
    state = 'chase';
    seals = [];
    overlay.hidden = true;
    holdBear();
    ink = [];
    foe = { v: villainFor(stage), phase: 'gap', t: 1.6, side: 1, hits: [], done: 0, need: attacksFor(stage) };
    traps = [];
    trapIn = 2.5;
    stuck = safe = 0;
    const bonus = giveBonus();
    toast((bonus ? bonus + '. ' : '') + `Dodge the ${foe.v.name} ${foe.need} times!`, 1500);
  }

  function useShield() {
    shields--;
    safe = 1.4;
    burst(bear.x, bear.y, 26);
    sfx.pop();
    toast('Your shield saved you!', 1200);
    hud();
  }

  // Returns false if a shield took the hit.
  function caught() {
    if (shields > 0) { useShield(); return false; }
    state = 'caught';
    dropPowers();
    hud();
    bear.visible = false;
    shake = 0.5;
    burst(bear.x, bear.y, 34);
    sfx.caught();
    setTimeout(() => {
      if (state !== 'caught') return;
      screen(`<h1>The ${foe.v.name} got you!</h1><p>${foe.v.tip}</p>
        <div class="row"><button class="btn main" id="again">Try stage ${stage} again</button><button class="btn" id="menu">Change grade</button></div>`);
      $('again').addEventListener('click', () => startStage(stage));
      $('menu').addEventListener('click', showMenu);
    }, 1100);
    return true;
  }

  let heldQuestion = null; // the question's elements, kept while the pause screen covers them
  function setPaused(on) {
    if (on === paused || !['play', 'chase', 'boss', 'quiz'].includes(state)) return;
    paused = on;
    if (!on && state === 'quiz') { panel.replaceChildren(...heldQuestion); heldQuestion = null; return; }
    if (!on) { overlay.hidden = true; holdBear(); return; }
    if (state === 'quiz') { heldQuestion = [...panel.childNodes]; panel.replaceChildren(); }
    screen(`<h1>Paused</h1><div class="row"><button class="btn main" id="resume">${state === 'quiz' ? 'Back to the question' : state === 'boss' ? 'Keep boxing' : 'Keep swimming'}</button><button class="btn" id="menu">Change grade</button></div>`);
    $('resume').addEventListener('click', () => setPaused(false));
    $('menu').addEventListener('click', showMenu);
  }

  // Android's back button. Returns false when the app should close.
  function back() {
    if (state === 'menu') return false;
    if (paused || state === 'win') showMenu();
    else if (state === 'caught') { if (!overlay.hidden) showMenu(); }
    else setPaused(true);
    return true;
  }
  window.gameBack = back;

  $('duck').addEventListener('pointerdown', duck);
  $('punch').addEventListener('pointerdown', punch);
  $('pause').addEventListener('click', () => setPaused(true));
  $('mute').addEventListener('click', () => { muted = !muted; store.set('muted', muted); hud(); });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { if (state !== 'quiz') setPaused(true); if (audio) audio.suspend(); } else if (audio) audio.resume();
  });

  // ---- Simulation ----
  function burst(x, y, n) {
    for (let i = 0; i < n; i++) bubbles.push({ x: x + rand(-24, 24), y: y + rand(-18, 18), r: rand(2, 8), vx: rand(-70, 70), vy: rand(-120, -20) });
  }

  function moveBear(dt) {
    safe = Math.max(0, safe - dt);
    fast = Math.max(0, fast - dt);
    showPowers();
    if (stuck > 0) {
      stuck -= dt;
      bear.vx = bear.vy = 0;
      if (stuck <= 0) holdBear();
      return;
    }
    const kx = (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0), ky = (keys.ArrowDown ? 1 : 0) - (keys.ArrowUp ? 1 : 0);
    if (kx || ky) { bear.tx = bear.x + kx * 90; bear.ty = bear.y + ky * 90; }
    let vx = (bear.tx - bear.x) * 6, vy = (bear.ty - bear.y) * 6;
    const sp = Math.hypot(vx, vy);
    const top = BEAR_SPEED * (fast > 0 ? 1.4 : 1);
    if (sp > top) { vx *= top / sp; vy *= top / sp; }
    const k = Math.min(1, dt * 12);
    bear.vx += (vx - bear.vx) * k;
    bear.vy += (vy - bear.vy) * k;
    bear.x = clamp(bear.x + bear.vx * dt, 70, W - 90);
    bear.y = clamp(bear.y + bear.vy * dt, SURF + 22, floorY() - 40);
    if (Math.random() < dt * 5) bubbles.push({ x: bear.x + 66, y: bear.y - 4, r: rand(1.5, 4), vx: -30, vy: -50 });
  }

  function stepSeals(dt) {
    double = Math.max(0, double - dt);
    spawnIn -= dt;
    if (spawnIn <= 0 && seals.length < 6) {
      seals.push({ x: W + 60, y: rand(SURF + 45, floorY() - 40), v: sealSpeedFor(stage) * rand(0.85, 1.25), p: rand(0, TAU), size: rand(0.85, 1.1), vy: 0 });
      spawnIn = rand(0.8, 1.5);
    }
    let near = false;
    for (const s of seals) {
      const dx = s.x - (bear.x + 48), dy = s.y - bear.y, d = Math.hypot(dx, dy);
      // Seals notice the bear and dodge, a bit better each stage.
      const dodge = d < 190 && dx > -20 ? (dy >= 0 ? 1 : -1) * Math.min(150, 45 + stage * 15) : 0;
      s.vy += (dodge + Math.sin(time * 2 + s.p) * 26 - s.vy) * Math.min(1, dt * 5);
      s.x -= s.v * dt;
      s.y = clamp(s.y + s.vy * dt, SURF + 30, floorY() - 26);
      if (d < 120) near = true;
      if (d < 46 || Math.hypot(s.x - bear.x, dy) < 44) {
        s.eaten = true;
        eaten = Math.min(SEALS_PER_QUESTION, eaten + (double > 0 ? 2 : 1));
        total++;
        if (total % SEALS_PER_BONUS === 0) bonusDue = 1;
        burst(s.x, s.y, 8);
        bleed(bear.x + 92, bear.y + 2); // at the mouth, so the bear does not look hurt
        sfx.chomp();
        hud();
        if (eaten >= SEALS_PER_QUESTION) break;
      }
    }
    bear.mouth += ((near ? 1 : 0) - bear.mouth) * Math.min(1, dt * 12);
    seals = seals.filter((s) => !s.eaten && s.x > -80);
    // If a question is due, the bonus waits until it has been answered.
    if (eaten >= SEALS_PER_QUESTION) askQuestion();
    else if (bonusDue) toast(giveBonus(), 2400);
  }

  // A small red puff that fades in under a second.
  function bleed(x, y) {
    for (let i = 0; i < 9; i++) blood.push({ x: x + rand(-14, 14), y: y + rand(-8, 8), r: rand(4, 10), vx: rand(-60, 30), vy: rand(-32, 32), t: rand(0.6, 1) });
  }

  function stepTraps(dt) {
    const kinds = TRAPS.filter((t) => t.from <= stage);
    if (!kinds.length) return;
    trapIn -= dt;
    if (trapIn <= 0) {
      const kind = kinds[Math.floor(Math.random() * kinds.length)], deep = floorY() - SURF;
      traps.push({ kind, x: W + 90, p: rand(0, TAU), base: SURF + deep * rand(0.3, 0.7), y: 0, h: deep * rand(0.35, 0.55) });
      trapIn = rand(3, 4.4) * Math.max(0.65, 1 - (stage - 3) * 0.05);
    }
    for (const t of traps) {
      t.x -= 130 * dt;
      const id = t.kind.id;
      t.y = id === 'net' ? SURF + t.h : clamp(t.base + Math.sin(time * (id === 'hook' ? 1.7 : 1) + t.p) * (id === 'hook' ? 75 : 22), SURF + 50, floorY() - 50);
      const dx = Math.abs(bear.x + 8 - t.x), dy = Math.abs(bear.y - t.y);
      const hit = id === 'net' ? dx < 78 && bear.y - 20 < t.y : dx < 68 && dy < 48;
      if (!hit || safe > 0) continue;
      t.gone = true;
      if (shields > 0) { useShield(); continue; }
      const lost = eaten > 0;
      if (lost) eaten--;
      stuck = STUCK_TIME;
      safe = STUCK_TIME + 1.5;
      bear.trap = id;
      if (id === 'mine') { shake = 0.4; burst(t.x, t.y, 30); }
      sfx.trap();
      hud();
      toast(t.kind.hit + (lost ? ' You lost a seal.' : ''), 1500);
    }
    traps = traps.filter((t) => !t.gone && t.x > -120);
  }

  // Each hit is one attacker: it starts at x, y and moves along the unit vector dx, dy.
  function aimFoe(o) {
    const hit = (x, y, dx, dy, len) => ({ x, y, dx, dy, len, s: 0 });
    const lane = clamp(bear.y, SURF + 40, floorY() - 40);
    if (o.v.id === 'walrus') return [hit(bear.x, SURF - 30, 0, 1, H - SURF + 220)];
    if (o.v.id === 'squid') {
      // Comes from the far side, high or low, aimed at the bear.
      const right = bear.x < W / 2, x = right ? W + 50 : -50, y = Math.random() < 0.5 ? SURF + 50 : floorY() - 30;
      const d = Math.hypot(bear.x - x, bear.y - y);
      return [hit(x, y, (bear.x - x) / d, (bear.y - y) / d, W + 350)];
    }
    if (o.v.id === 'crab') {
      // The second claw never traps the bear against the edge of the screen.
      const side = bear.x < 330 ? -1 : bear.x > W - 330 ? 1 : Math.random() < 0.5 ? -1 : 1, len = H - SURF - 20;
      return [bear.x, bear.x + side * 165].map((x) => hit(x, H - 20, 0, -1, len));
    }
    return [hit(o.side > 0 ? -70 : W + 70, lane, o.side, 0, W + 300)];
  }

  function stepFoe(dt) {
    const o = foe, crab = o.v.id === 'crab';
    o.t -= dt;
    if (o.phase === 'gap') {
      if (o.t > 0) return;
      o.phase = 'warn';
      o.t = warnFor(stage);
      o.hits = aimFoe(o);
      sfx.warn();
    } else if (o.phase === 'warn') {
      if (o.t <= 0) { o.phase = 'charge'; sfx.charge(); }
    } else {
      const move = o.v.speed * (1 + 0.06 * lapFor(stage)) * dt;
      for (const h of o.hits) {
        // Claws reach up, then pull back down.
        if (crab && h.s >= h.len) h.back = true;
        const m = h.back ? -move : move;
        h.s += m;
        h.x += h.dx * m;
        h.y += h.dy * m;
        if (Math.random() < dt * 40) bubbles.push({ x: h.x - h.dx * 120 + rand(-20, 20), y: h.y - h.dy * 120 + rand(-20, 20), r: rand(2, 7), vx: 0, vy: -40 });
        if (o.v.id === 'squid' && Math.random() < dt * 9) ink.push({ x: h.x - h.dx * 90, y: h.y - h.dy * 90, r: rand(24, 44), t: 2.4 });
        const rx = bear.x - h.x, ry = bear.y - h.y;
        const ahead = rx * h.dx + ry * h.dy, aside = Math.abs(rx * h.dy - ry * h.dx);
        if (ahead < (h.dx ? 160 : 110) && ahead > (crab ? -2000 : -105) && aside < o.v.reach && safe <= 0 && caught()) return;
      }
      if (o.hits.every((h) => (crab ? h.back && h.s <= 0 : h.s > h.len))) {
        o.done++;
        if (o.done >= o.need) { sfx.right(); if (!swim()) toast('You got away!'); return; }
        toast(`Dodged! ${o.need - o.done} to go`, 800);
        o.side = -o.side;
        o.phase = 'gap';
        o.hits = [];
        // The shark comes straight back after every first pass.
        o.t = o.v.id === 'shark' && o.done % 2 ? 0.08 : o.v.rest;
      }
    }
  }

  function step(dt) {
    if (paused) return;
    time += dt;
    shake = Math.max(0, shake - dt);
    if (state !== 'quiz' && state !== 'win') scroll += dt * (state === 'chase' ? 260 : 120);
    if (state === 'play') { moveBear(dt); stepTraps(dt); stepSeals(dt); }
    else if (state === 'chase') { bear.mouth *= 0.9; moveBear(dt); stepFoe(dt); }
    else if (state === 'boss') stepBoss(dt);
    else if (state === 'caught' && foe && foe.v.id !== 'crab') foe.hits.forEach((h) => { h.x += h.dx * 700 * dt; h.y += h.dy * 700 * dt; });
    else if (state === 'menu') { bear.x = W * 0.2; bear.y = H * 0.6 + Math.sin(time) * 14; bear.vx = 60; bear.vy = 0; bear.mouth = 0; }
    for (const b of bubbles) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.97; }
    for (const b of blood) { b.t -= dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += dt * 12; }
    blood = blood.filter((b) => b.t > 0);
    for (const i of ink) { i.t -= dt; i.r += dt * 14; }
    ink = ink.filter((i) => i.t > 0);
    bubbles = bubbles.filter((b) => b.y > SURF);
  }

  // ---- Drawing ----
  const ell = (x, y, rx, ry, rot, color) => { ctx.fillStyle = color; ctx.beginPath(); ctx.ellipse(x, y, rx, ry, rot || 0, 0, TAU); ctx.fill(); };
  const poly = (pts, color) => { ctx.fillStyle = color; ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1]))); ctx.closePath(); ctx.fill(); };
  const wrap = (v, m) => ((v % m) + m) % m;

  function drawWorld() {
    const th = THEMES[(stage - 1) % THEMES.length];
    let g = ctx.createLinearGradient(0, 0, 0, SURF);
    g.addColorStop(0, th.sky[0]);
    g.addColorStop(1, th.sky[1]);
    ctx.fillStyle = g;
    ctx.fillRect(-20, -20, W + 40, SURF + 24);
    if (th.stars) {
      ctx.fillStyle = '#dff';
      for (let i = 0; i < 40; i++) ctx.fillRect((i * 137.5) % W, (i * 53) % 90, 2, 2);
    }
    // Icebergs far away
    const span = W + 500;
    for (let i = 0; i < 5; i++) {
      const x = wrap(i * (span / 5) + (i % 2) * 60 - scroll * 0.12, span) - 250, h = 34 + (i * 29) % 40;
      poly([[x, SURF], [x + 34, SURF - h * 0.7], [x + 72, SURF - h], [x + 118, SURF - h * 0.55], [x + 170, SURF]], th.berg);
    }
    g = ctx.createLinearGradient(0, SURF, 0, H);
    g.addColorStop(0, th.sea[0]);
    g.addColorStop(1, th.sea[1]);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-20, H + 20);
    for (let x = -20; x <= W + 20; x += 12) ctx.lineTo(x, SURF + Math.sin(x * 0.025 + time * 1.6 + scroll * 0.02) * 4);
    ctx.lineTo(W + 20, H + 20);
    ctx.fill();
    // Light shafts
    ctx.fillStyle = 'rgba(255,255,255,.05)';
    for (let i = 0; i < 6; i++) {
      const x = wrap(i * 240 - scroll * 0.25, W + 400) - 200;
      ctx.beginPath(); ctx.moveTo(x, SURF + 5); ctx.lineTo(x + 55, SURF + 5); ctx.lineTo(x - 60, H); ctx.lineTo(x - 180, H); ctx.fill();
    }
    // Small fish in the distance
    for (const f of fish) {
      const x = wrap(f.x - scroll * f.d * 0.5, W + 60) - 30, y = SURF + 60 + f.y * (floorY() - SURF - 110) + Math.sin(time + f.p) * 6;
      ctx.globalAlpha = 0.28;
      ell(x, y, 9 * f.d, 4 * f.d, 0, '#cfeef2');
      poly([[x + 7 * f.d, y], [x + 15 * f.d, y - 5 * f.d], [x + 15 * f.d, y + 5 * f.d]], '#cfeef2');
      ctx.globalAlpha = 1;
    }
    // Sea floor and kelp
    const fy = floorY();
    ctx.strokeStyle = 'rgba(18,84,78,.85)';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    for (let i = 0; i < 9; i++) {
      const x = wrap(i * ((W + 200) / 9) + (i * 47) % 60 - scroll * 0.8, W + 200) - 100, h = 40 + (i * 31) % 50;
      ctx.beginPath(); ctx.moveTo(x, fy + 14);
      ctx.quadraticCurveTo(x + Math.sin(time + i) * 14, fy - h * 0.4, x + Math.sin(time * 1.2 + i) * 20, fy - h);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(8,30,44,.9)';
    ctx.beginPath(); ctx.moveTo(-20, H + 20);
    for (let x = -20; x <= W + 40; x += 20) ctx.lineTo(x, fy + 14 + Math.sin((x + scroll * 0.8) * 0.018) * 8);
    ctx.lineTo(W + 40, H + 20); ctx.fill();
    // Ice floes on the surface
    const fs = W + 400;
    for (let i = 0; i < 4; i++) {
      const x = wrap(i * (fs / 4) + (i * 83) % 90 - scroll, fs) - 200, w = 90 + (i * 37) % 70, y = SURF + Math.sin(time * 1.3 + i) * 3;
      poly([[x + 8, y + 4], [x + w - 8, y + 4], [x + w * 0.72, y + 24], [x + w * 0.25, y + 20]], 'rgba(190,228,236,.55)');
      poly([[x, y - 8], [x + w, y - 8], [x + w - 7, y + 5], [x + 7, y + 5]], '#f4fbfb');
    }
  }

  function drawNet(w, top, bottom) {
    ctx.strokeStyle = 'rgba(226,205,150,.9)';
    ctx.lineWidth = 2;
    const sway = Math.sin(time * 2) * 6;
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) { const x = -w + (i * w) / 3; ctx.moveTo(x, top); ctx.quadraticCurveTo(x + sway, (top + bottom) / 2, x * 0.8 + sway, bottom); }
    for (let y = top + 16; y < bottom; y += 20) { const k = 1 - 0.2 * ((y - top) / (bottom - top)); ctx.moveTo(-w * k + sway * 0.6, y); ctx.lineTo(w * k + sway * 0.6, y); }
    ctx.stroke();
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.moveTo(-w * 0.8 + sway, bottom); ctx.lineTo(w * 0.8 + sway, bottom); ctx.stroke();
  }

  function drawTraps() {
    for (const t of traps) {
      ctx.save();
      ctx.translate(t.x, 0);
      if (t.kind.id === 'net') {
        drawNet(48, SURF + 4, t.y);
        for (const x of [-46, 0, 46]) ell(x, SURF + 2 + Math.sin(time * 2 + x) * 2, 12, 9, 0, '#e8641b');
      } else if (t.kind.id === 'hook') {
        ctx.strokeStyle = 'rgba(240,245,245,.8)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(0, -10); ctx.lineTo(0, t.y - 24); ctx.stroke();
        ctx.strokeStyle = '#d5dde0'; ctx.lineWidth = 7; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(0, t.y - 22); ctx.lineTo(0, t.y + 8); ctx.arc(-15, t.y + 8, 15, 0, Math.PI); ctx.lineTo(-30, t.y - 2); ctx.stroke();
        poly([[-30, t.y - 12], [-36, t.y + 4], [-20, t.y + 2]], '#d5dde0');
        ell(0, t.y - 26, 7, 7, 0, '#e8641b');
      } else {
        ctx.strokeStyle = 'rgba(20,28,34,.8)'; ctx.lineWidth = 4; ctx.setLineDash([9, 6]);
        ctx.beginPath(); ctx.moveTo(0, t.y + 24); ctx.lineTo(0, floorY() + 20); ctx.stroke(); ctx.setLineDash([]);
        ctx.translate(0, t.y);
        for (let i = 0; i < 8; i++) { ctx.save(); ctx.rotate((i * TAU) / 8 + 0.2); poly([[20, -6], [39, -3], [39, 3], [20, 6]], '#59636b'); ctx.restore(); }
        ell(0, 0, 28, 28, 0, '#2c353c');
        ell(-9, -10, 9, 6, -0.6, '#66727b');
        ell(4, 4, 7, 7, 0, Math.sin(time * 8) > 0 ? '#ff4a3d' : '#7a1b16');
      }
      ctx.restore();
    }
  }

  function drawBlood() {
    for (const b of blood) { ctx.globalAlpha = Math.min(0.6, b.t * 0.8); ell(b.x, b.y, b.r, b.r * 0.8, 0, '#c21f2c'); }
    ctx.globalAlpha = 1;
  }

  function drawBear() {
    if (!bear.visible) return;
    const p = stuck > 0 ? time * 22 : time * 7;
    ctx.save();
    if (safe > 0 && stuck <= 0 && Math.sin(time * 24) > 0.2) ctx.globalAlpha = 0.6;
    if (fast > 0) { ctx.strokeStyle = 'rgba(255,255,255,.6)'; ctx.lineWidth = 3; ctx.beginPath(); for (const y of [-16, 2, 20]) { ctx.moveTo(bear.x - 84, bear.y + y); ctx.lineTo(bear.x - 124 - Math.sin(time * 20 + y) * 12, bear.y + y); } ctx.stroke(); }
    ctx.translate(bear.x, bear.y);
    ctx.rotate(clamp(bear.vy / 900, -0.42, 0.42));
    const leg = (x, y, a, len, c) => {
      ctx.save(); ctx.translate(x, y); ctx.rotate(a); ell(0, len / 2, 10, len / 2 + 6, 0, c); ell(3, len + 1, 11, 7, 0, c); ctx.restore();
    };
    const back1 = '#d3d3c4', fur = '#f7f4e9', shade = '#e2dfcf';
    leg(-34, 8, 0.7 + Math.sin(p) * 0.4, 30, back1);
    leg(26, 10, -0.2 + Math.sin(p + 2) * 0.7, 32, back1);
    ell(-60, -6, 7, 6, 0, shade);
    ell(-24, 0, 40, 27, 0, fur);
    ell(12, -1, 38, 24, 0, fur);
    ell(-8, 15, 42, 11, 0, shade);
    ell(40, -8, 24, 17, -0.25, fur);
    ell(47, -28, 7, 7, 0, shade);
    ell(47, -27, 3.5, 3.5, 0, '#b9a99b');
    ell(58, -13, 20, 17, 0, fur);
    const m = bear.mouth;
    if (m > 0.05) {
      ell(74, -1 + m * 4, 12, 4 + m * 6, 0.2, '#7d2f3b');
      ell(71, 5 + m * 8, 11, 4, 0.25, shade);
    }
    ell(75, -9 - m * 2, 13, 8, 0, fur);
    ell(86, -12 - m * 2, 5, 4, 0, '#1b2229');
    ell(63, -18, 2.8, 3.2, 0, '#1b2229');
    ell(56, -29, 7, 7, 0, fur);
    ell(56, -28, 3.5, 3.5, 0, '#cdb9ab');
    leg(-26, 10, 0.7 + Math.sin(p + Math.PI) * 0.4, 32, fur);
    leg(18, 12, -0.2 + Math.sin(p + 5) * 0.7, 34, fur);
    if (stuck > 0 && bear.trap === 'net') drawNet(80, -44, 48);
    if (shields > 0) {
      ctx.globalAlpha = 1;
      ctx.beginPath(); ctx.ellipse(10, 2, 98, 62, 0, 0, TAU);
      ctx.fillStyle = 'rgba(190,240,255,.16)'; ctx.fill();
      ctx.strokeStyle = 'rgba(225,250,255,.9)'; ctx.lineWidth = 3; ctx.stroke();
      ell(-34, -36, 15, 6, -0.6, 'rgba(255,255,255,.7)');
    }
    ctx.restore();
  }

  function drawSeal(s) {
    const c = '#74879a', dark = '#57697b', w = Math.sin(time * 9 + s.p);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.scale(s.size, s.size);
    ctx.rotate(-s.vy / 500);
    poly([[30, 0], [54, -11 + w * 6], [48, 1 + w * 3], [54, 12 + w * 6]], dark);
    ell(4, 0, 34, 14, 0, c);
    ell(6, 7, 26, 6, 0, '#b9c6cf');
    ell(-26, -4, 15, 13, 0, c);
    ell(-38, 0, 7, 6, 0, '#b9c6cf');
    ell(-43, -2, 3, 2.4, 0, '#1b2229');
    ell(-30, -7, 3.6, 4, 0, '#10181f');
    ell(-31, -8.4, 1.2, 1.2, 0, '#fff');
    ctx.save(); ctx.translate(-6, 9); ctx.rotate(0.6 + w * 0.3); ell(6, 7, 5, 13, 0, dark); ctx.restore();
    ell(8, -7, 3, 2, 0, dark); ell(17, -4, 2.4, 1.8, 0, dark); ell(-3, -9, 2, 1.4, 0, dark);
    ctx.restore();
  }

  // Red lanes that show where the villain will strike; drawn behind the bear.
  function drawLanes() {
    if (!foe || foe.phase !== 'warn') return;
    for (const h of foe.hits) {
      const half = foe.v.reach - 16;
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(Math.atan2(h.dy, h.dx));
      ctx.fillStyle = `rgba(226,38,48,${0.55 + 0.15 * Math.sin(time * 18)})`;
      ctx.fillRect(-120, -half, h.len + 240, half * 2);
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      for (let x = 150; x < h.len; x += 170) poly([[x + 16, 0], [x - 16, -18], [x - 16, 18]], 'rgba(255,255,255,.75)');
      ctx.restore();
    }
  }

  // Villains are drawn facing right, then turned to face the way they move.
  const SPRITES = {
    orca() {
      const w = Math.sin(time * 14), black = '#141c26', white = '#f3f7f8';
      poly([[-100, 0], [-150, -30 + w * 12], [-134, w * 6], [-150, 28 + w * 12]], black);
      poly([[-22, -34], [-34, -86], [8, -34]], black);
      ctx.fillStyle = black;
      ctx.beginPath(); ctx.moveTo(-112, 0); ctx.quadraticCurveTo(-30, -56, 60, -36); ctx.quadraticCurveTo(122, -24, 128, -4);
      ctx.quadraticCurveTo(100, 34, 20, 38); ctx.quadraticCurveTo(-50, 34, -112, 0); ctx.fill();
      ctx.fillStyle = white;
      ctx.beginPath(); ctx.moveTo(120, 8); ctx.quadraticCurveTo(70, 18, 30, 18); ctx.quadraticCurveTo(-20, 16, -62, 20);
      ctx.quadraticCurveTo(0, 42, 40, 36); ctx.quadraticCurveTo(100, 30, 120, 8); ctx.fill();
      ell(66, -18, 17, 7, -0.15, white);
      ell(86, -10, 3.4, 3.4, 0, white);
      ell(87, -10, 1.8, 1.8, 0, black);
      // Open mouth
      poly([[130, -8], [84, 4], [122, 20]], '#7d2f3b');
      for (let i = 0; i < 4; i++) poly([[96 + i * 8, 1 - i * 2.6], [103 + i * 8, -1 - i * 2.6], [100 + i * 8, 6 - i * 2]], white);
      ctx.save(); ctx.translate(24, 26); ctx.rotate(0.5 + w * 0.2); ell(0, 18, 12, 26, 0, black); ctx.restore();
    },
    walrus() {
      const w = Math.sin(time * 12), skin = '#9a6248', dark = '#74452f', pale = '#c08d70';
      poly([[-92, 0], [-136, -26 + w * 10], [-122, w * 5], [-136, 26 + w * 10]], dark);
      ell(-26, 0, 80, 46, 0, skin);
      ell(-20, 20, 66, 22, 0, pale);
      ell(48, -6, 40, 36, 0, skin);
      ell(-14, 42 + w * 4, 13, 28, 0.5, dark);
      for (let i = 0; i < 3; i++) { ctx.strokeStyle = dark; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(20 - i * 24, -8, 30, -1.1, 0.2); ctx.stroke(); }
      poly([[70, 12], [84, 10], [96, 62], [88, 60]], '#fbf6e2');
      poly([[56, 14], [69, 14], [76, 64], [68, 60]], '#efe7cb');
      ell(80, 2, 21, 16, 0, pale);
      ell(66, 6, 17, 15, 0, pale);
      ell(94, -8, 7, 5, 0, '#2a1a16');
      for (let i = 0; i < 6; i++) ell(68 + (i % 3) * 9, 3 + (i > 2 ? 7 : 0), 1.8, 1.8, 0, dark);
      ell(62, -22, 5, 5.5, 0, '#fff');
      ell(64, -21, 3, 3.4, 0, '#1b1210');
      poly([[50, -34], [74, -26], [72, -22], [50, -29]], dark);
    },
    squid() {
      const skin = '#c2415b', dark = '#8d2743', pale = '#e88a96';
      // Arms reach forward
      ctx.lineCap = 'round';
      for (let i = 0; i < 7; i++) {
        const y = (i - 3) * 9, k = Math.sin(time * 11 + i) * 9, long = i === 1 || i === 5 ? 44 : 0;
        ctx.strokeStyle = i % 2 ? dark : skin;
        ctx.lineWidth = 9;
        ctx.beginPath(); ctx.moveTo(28, y * 0.7); ctx.quadraticCurveTo(70, y * 1.7 + k, 108 + long, y * 1.2 - k); ctx.stroke();
        if (long) ell(108 + long, y * 1.2 - k, 13, 8, 0, pale);
      }
      poly([[-150, 0], [-96, -52], [-74, 0], [-96, 52]], dark);
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.moveTo(-150, 0); ctx.quadraticCurveTo(-70, -48, 18, -30); ctx.lineTo(18, 30); ctx.quadraticCurveTo(-70, 48, -150, 0); ctx.fill();
      ell(24, 0, 26, 29, 0, skin);
      ell(-60, -8, 8, 5, 0, pale); ell(-34, 10, 6, 4, 0, pale); ell(-84, 6, 5, 4, 0, pale); ell(-22, -14, 5, 4, 0, pale);
      for (const y of [-17, 17]) { ell(28, y, 12, 12, 0, '#fdf3d8'); ell(32, y, 6, 8, 0, '#1d0d18'); }
    },
    shark() {
      const w = Math.sin(time * 15), skin = '#66717a', dark = '#495159', pale = '#aab4b8';
      poly([[-104, 0], [-158, -48 + w * 12], [-134, w * 6], [-150, 32 + w * 12]], dark);
      poly([[-20, -30], [-36, -62], [16, -32]], dark);
      ctx.fillStyle = skin;
      ctx.beginPath(); ctx.moveTo(-118, 0); ctx.quadraticCurveTo(-20, -52, 80, -30); ctx.quadraticCurveTo(132, -20, 140, -6);
      ctx.quadraticCurveTo(100, 34, 20, 34); ctx.quadraticCurveTo(-60, 28, -118, 0); ctx.fill();
      ctx.fillStyle = pale;
      ctx.beginPath(); ctx.moveTo(110, 14); ctx.quadraticCurveTo(20, 20, -80, 12); ctx.quadraticCurveTo(-20, 34, 30, 34); ctx.quadraticCurveTo(80, 32, 110, 14); ctx.fill();
      poly([[130, 2], [80, 6], [108, 24]], '#6e2430');
      for (let i = 0; i < 4; i++) poly([[88 + i * 9, 5 - i * 0.6], [95 + i * 9, 5 - i * 0.6], [92 + i * 9, 12 - i]], '#fff');
      ctx.strokeStyle = dark; ctx.lineWidth = 3;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(56 - i * 10, -4, 14, -0.7, 0.7); ctx.stroke(); }
      ell(98, -14, 5, 5, 0, '#d9f2c4');
      ell(99, -14, 2.4, 2.4, 0, '#10181f');
      poly([[20, 24], [-22, 62 + w * 5], [-14, 26]], dark);
    },
    crab() {
      const shell = '#d2512b', dark = '#97310f', open = foe.phase === 'warn' ? 0.5 + Math.sin(time * 16) * 0.12 : 0.3;
      ctx.lineCap = 'round';
      ctx.strokeStyle = dark; ctx.lineWidth = 30;
      ctx.beginPath(); ctx.moveTo(-700, 0); ctx.lineTo(-20, 0); ctx.stroke();
      ctx.strokeStyle = shell; ctx.lineWidth = 20;
      ctx.beginPath(); ctx.moveTo(-700, 0); ctx.lineTo(-20, 0); ctx.stroke();
      for (let x = -120; x > -640; x -= 130) ell(x, 0, 14, 19, 0, dark);
      ell(8, 0, 42, 36, 0, shell);
      for (const k of [-1, 1]) {
        ctx.save(); ctx.scale(1, k); ctx.translate(26, 14); ctx.rotate(open - 0.25);
        ctx.fillStyle = shell;
        ctx.beginPath(); ctx.moveTo(-14, -10); ctx.quadraticCurveTo(24, 40, 88, -4); ctx.quadraticCurveTo(40, 8, 14, -16); ctx.fill();
        for (let i = 0; i < 3; i++) ell(32 + i * 14, 5 - i * 1.5, 4, 4, 0, '#fbe3c8');
        ctx.restore();
      }
      ell(-4, -12, 6, 4, 0, '#ee8a5e'); ell(10, 12, 5, 4, 0, '#ee8a5e'); ell(-14, 8, 4, 3, 0, '#ee8a5e');
    }
  };

  function drawFoe() {
    if (!foe) return;
    for (const h of foe.hits) {
      ctx.save();
      ctx.translate(h.x, h.y);
      ctx.rotate(Math.atan2(h.dy, h.dx));
      if (h.dx < 0) ctx.scale(1, -1); // stay the right way up when heading left
      SPRITES[foe.v.id]();
      ctx.restore();
    }
    for (const i of ink) { ctx.globalAlpha = Math.min(0.6, i.t * 0.4); ell(i.x, i.y, i.r, i.r * 0.85, 0, '#160f26'); ctx.globalAlpha = 1; }
  }

  // ---- Boss match drawing ----
  function arm(x1, y1, x2, y2, sleeve, glove, size) {
    ctx.strokeStyle = sleeve; ctx.lineWidth = 26; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ell(x2, y2, 27 * size, 24 * size, 0, glove);
    ell(x2 - 6, y2 - 8, 9 * size, 6 * size, -0.4, 'rgba(255,255,255,.35)');
  }

  // Feet at 0, 0, facing right.
  function drawBearBoxer(f) {
    const fur = '#f7f4e9', shade = '#e2dfcf', low = clamp(f.duck * 6, 0, 1) * 74, bob = Math.sin(time * 5) * 3;
    const out = f.punch > 0 ? Math.sin(Math.min(1, f.punch / (f.power > 0 ? 0.5 : 0.26)) * Math.PI) : 0;
    ell(-30, -14, 24, 20, 0, shade); ell(28, -14, 24, 20, 0, fur);
    ell(-34, -4, 28, 11, 0, shade); ell(34, -4, 28, 11, 0, fur);
    arm(20, -128 + low, 66, -158 + low + bob, shade, '#a3222b', 1);
    ell(0, -92 + low * 0.55, 60, 74 - low * 0.35, 0, fur);
    ell(10, -84 + low * 0.55, 38, 50 - low * 0.3, 0, '#fffdf6');
    ctx.fillStyle = '#2456a6'; ctx.beginPath(); ctx.ellipse(0, -42 + low * 0.2, 58, 34, 0, 0, Math.PI); ctx.fill();
    ctx.fillRect(-58, -54 + low * 0.2, 116, 14);
    ctx.fillStyle = '#fff'; ctx.fillRect(-59, -58 + low * 0.2, 118, 8);
    const hy = -196 + low + bob;
    ell(-12, hy - 34, 14, 14, 0, shade); ell(-12, hy - 33, 7, 7, 0, '#cdb9ab');
    ell(14, hy, 44, 39, 0, fur);
    ell(22, hy - 35, 14, 14, 0, fur); ell(22, hy - 34, 7, 7, 0, '#cdb9ab');
    ell(48, hy + 9, 27, 18, 0, '#fffdf6'); ell(71, hy + 2, 9, 7, 0, '#1b2229');
    if (f.stun > 0 || f.phase === 'lost') { ctx.strokeStyle = '#1b2229'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(24, hy - 14); ctx.lineTo(36, hy - 4); ctx.moveTo(36, hy - 14); ctx.lineTo(24, hy - 4); ctx.stroke(); }
    else { ell(31, hy - 9, 5, 6, 0, '#1b2229'); ell(33, hy - 11, 1.8, 1.8, 0, '#fff'); }
    arm(-4, -128 + low, 58 + out * 108, -140 + low + bob - out * 48, fur, '#d8303c', 1 + (f.power > 0 ? 0.5 : 0));
  }

  // Feet at 0, 0, facing left.
  function drawBossBoxer(f) {
    const suit = '#1f2f57', dark = '#16223f', skin = '#f0b183', hair = '#f2cf6b', tired = f.phase === 'open', bob = Math.sin(time * (tired ? 9 : 4.5)) * 3;
    const wind = f.phase === 'windup' ? 1 : 0, swing = f.phase === 'swing' || f.phase === 'back' ? 1 : 0, sag = tired ? 14 : 0;
    ctx.strokeStyle = dark; ctx.lineWidth = 36; ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.moveTo(24, -78); ctx.lineTo(32, -8); ctx.stroke();
    ctx.strokeStyle = suit; ctx.beginPath(); ctx.moveTo(-20, -78); ctx.lineTo(-28, -8); ctx.stroke();
    ell(26, -5, 27, 10, 0, '#15171b'); ell(-34, -5, 27, 10, 0, '#15171b');
    if (tired) arm(36, -146, 58, -84 + bob, dark, '#2a62b8', 1); else arm(36, -146, -48, -152 + bob, dark, '#1d4a91', 1);
    // Jacket, shirt and long tie
    ctx.fillStyle = suit;
    ctx.beginPath(); ctx.moveTo(-40, -168 + sag); ctx.quadraticCurveTo(0, -182 + sag, 44, -168 + sag); ctx.quadraticCurveTo(66, -110, 54, -58); ctx.lineTo(-52, -58); ctx.quadraticCurveTo(-68, -112, -40, -168 + sag); ctx.fill();
    poly([[-30, -174 + sag], [14, -174 + sag], [-10, -104]], '#fff');
    poly([[-15, -172 + sag], [-1, -172 + sag], [2, -66], [-9, -48], [-20, -66]], '#cf2230');
    poly([[-32, -174 + sag], [-12, -100], [-42, -128]], dark); poly([[16, -174 + sag], [-8, -100], [28, -128]], dark);
    // Head
    const hx = -8, hy = -212 + sag + bob;
    ell(hx + 4, hy + 32, 24, 16, 0, '#dc9a6c');
    ell(hx + 34, hy + 4, 8, 11, 0, '#dc9a6c');
    ell(hx, hy, 38, 43, 0, skin);
    ell(hx - 4, hy + 25, 27, 16, 0, skin);
    ctx.fillStyle = hair;
    ctx.beginPath(); ctx.moveTo(hx + 40, hy + 6); ctx.quadraticCurveTo(hx + 56, hy - 40, hx + 14, hy - 54); ctx.quadraticCurveTo(hx - 34, hy - 64, hx - 60, hy - 34);
    ctx.quadraticCurveTo(hx - 48, hy - 22, hx - 20, hy - 24); ctx.quadraticCurveTo(hx + 18, hy - 28, hx + 28, hy - 6); ctx.quadraticCurveTo(hx + 30, hy + 8, hx + 40, hy + 6); ctx.fill();
    ctx.strokeStyle = '#d3a93f'; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(hx - 50, hy - 36); ctx.quadraticCurveTo(hx - 10, hy - 52, hx + 32, hy - 26); ctx.moveTo(hx - 34, hy - 45); ctx.quadraticCurveTo(hx + 8, hy - 54, hx + 40, hy - 18); ctx.stroke();
    ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(hx - 32, hy - 13); ctx.lineTo(hx - 16, hy - 15); ctx.moveTo(hx + 1, hy - 15); ctx.lineTo(hx + 17, hy - 12); ctx.stroke();
    ctx.strokeStyle = '#2b2320'; ctx.lineWidth = 3.5;
    if (f.hurt > 0 || f.phase === 'down') { ctx.beginPath(); for (const x of [hx - 24, hx + 9]) { ctx.moveTo(x - 5, hy - 8); ctx.lineTo(x + 5, hy + 2); ctx.moveTo(x + 5, hy - 8); ctx.lineTo(x - 5, hy + 2); } ctx.stroke(); }
    else for (const x of [hx - 24, hx + 9]) { ell(x, hy - 3, 7, 5, 0, '#fff'); ell(x - 2, hy - 3, 3, 3.6, 0, '#35506b'); }
    ctx.strokeStyle = '#d08a5c'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(hx - 10, hy - 2); ctx.quadraticCurveTo(hx - 22, hy + 10, hx - 9, hy + 12); ctx.stroke();
    if (tired || f.hurt > 0 || f.phase === 'down') ell(hx - 9, hy + 26, 9, 7, 0, '#7d2f3b');
    else { ctx.strokeStyle = '#a9553f'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(hx - 21, hy + 25); ctx.quadraticCurveTo(hx - 9, hy + 20, hx + 4, hy + 25); ctx.stroke(); }
    if (tired) for (let i = 0; i < 3; i++) ell(hx + 48 + i * 9, hy - 24 + i * 15 + ((time * 40) % 14), 3.5, 5.5, 0, '#8fdcf5');
    // Punching arm
    if (tired) arm(-30, -146, -56, -86 - bob, suit, '#2f6fd0', 1);
    else if (wind) arm(-20, -148, 62, -182 + bob, suit, '#2f6fd0', 1.15);
    else arm(-26, -148, -66 - swing * 104, -132 - swing * 56 + (swing ? 0 : bob), suit, '#2f6fd0', 1 + swing * 0.2);
  }

  function drawFight() {
    const f = fight, cx = W / 2, fy = Math.min(H * 0.76, H / 2 + 150), down = f.phase === 'down', lost = f.phase === 'lost';
    const g = ctx.createLinearGradient(0, 0, 0, fy);
    g.addColorStop(0, '#151a46'); g.addColorStop(1, '#e27a6e');
    ctx.fillStyle = g; ctx.fillRect(-20, -20, W + 40, H + 40);
    ctx.fillStyle = '#dff'; for (let i = 0; i < 40; i++) ctx.fillRect((i * 137.5) % W, (i * 53) % (fy * 0.5), 2, 2);
    for (let i = 0; i < 6; i++) { const x = (i * (W + 200)) / 6 - 80, h = 60 + (i * 41) % 60; poly([[x, fy - 40], [x + 60, fy - 40 - h * 0.7], [x + 110, fy - 40 - h], [x + 170, fy - 40 - h * 0.5], [x + 250, fy - 40]], '#74528a'); }
    ctx.fillStyle = '#1b4f74'; ctx.fillRect(-20, fy - 42, W + 40, H);
    // Seals in the crowd
    for (let i = 0; i * 74 < W + 60; i++) {
      const x = i * 74 + 10, y = fy - 46 - Math.abs(Math.sin(time * 4 + i * 1.7)) * (down ? 16 : 6);
      ell(x, y + 14, 19, 26, 0, i % 2 ? '#74879a' : '#5f7285'); ell(x, y + 2, 12, 9, 0, '#b9c6cf'); ell(x, y - 1, 3, 2.4, 0, '#1b2229'); ell(x - 7, y - 6, 2.6, 3, 0, '#10181f'); ell(x + 7, y - 6, 2.6, 3, 0, '#10181f');
    }
    // Ice ring
    const rw = Math.min(400, W / 2 - 20);
    poly([[cx - rw, fy + 24], [cx + rw, fy + 24], [cx + rw * 0.72, fy + 92], [cx - rw * 0.76, fy + 84]], '#8fc4d6');
    poly([[cx - rw + 26, fy - 20], [cx + rw - 26, fy - 20], [cx + rw, fy + 26], [cx - rw, fy + 26]], '#eef9fb');
    for (const x of [cx - rw + 30, cx + rw - 30]) { ctx.fillStyle = '#33405e'; ctx.fillRect(x - 7, fy - 138, 14, 128); ell(x, fy - 140, 11, 11, 0, '#e8641b'); }
    [['#e23b46', 122], ['#fff', 88], ['#3f7fe0', 54]].forEach(([c, y]) => { ctx.strokeStyle = c; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(cx - rw + 30, fy - y); ctx.quadraticCurveTo(cx, fy - y + 9, cx + rw - 30, fy - y); ctx.stroke(); });

    const fall = (t, len) => clamp((len - t) * 3, 0, 1);
    ell(cx - 105, fy + 4, 66, 10, 0, 'rgba(30,70,100,.22)'); ell(cx + 105, fy + 4, 66, 10, 0, 'rgba(30,70,100,.22)');
    ctx.save(); ctx.translate(cx + 105 + (f.hurt > 0 ? 14 : 0), fy); ctx.rotate(down ? fall(f.t, 2) * 1.35 : f.hurt > 0 ? 0.14 : f.phase === 'windup' ? 0.08 : 0); drawBossBoxer(f); ctx.restore();
    ctx.save(); ctx.translate(cx - 105 - (f.stun > 0 ? 12 : 0), fy); ctx.rotate(lost ? -fall(f.t, 1.6) * 1.35 : f.stun > 0 ? -0.14 : 0); drawBearBoxer(f); ctx.restore();
    if (down || lost) {
      const sx = down ? cx + 300 : cx - 300;
      for (let i = 0; i < 5; i++) { const a = time * 3 + (i * TAU) / 5, x = clamp(sx, 60, W - 60) + Math.cos(a) * 50, y = fy - 70 + Math.sin(a) * 15; ctx.fillStyle = '#ffd75e'; ctx.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 5 : 12, b = (k * Math.PI) / 5 - Math.PI / 2; ctx.lineTo(x + Math.cos(b) * r, y + Math.sin(b) * r); } ctx.fill(); }
    }
    // Health
    ctx.textBaseline = 'middle';
    const font = (px) => { ctx.font = `700 ${px}px ui-rounded, "Arial Rounded MT Bold", system-ui, sans-serif`; };
    const top = 92, bw = Math.min(300, W / 2 - 40);
    font(20); ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; ctx.fillText('Polar Bear', 24, top); ctx.textAlign = 'right'; ctx.fillText(BOSS.name, W - 24, top);
    for (let i = 0; i < BOSS.hearts; i++) {
      const x = 38 + i * 36, y = top + 28; ctx.fillStyle = i < f.hearts ? '#ff5a63' : 'rgba(255,255,255,.25)';
      ctx.beginPath(); ctx.moveTo(x, y + 12); ctx.bezierCurveTo(x - 24, y - 6, x - 9, y - 19, x, y - 6); ctx.bezierCurveTo(x + 9, y - 19, x + 24, y - 6, x, y + 12); ctx.fill();
    }
    ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(W - 24 - bw, top + 16, bw, 20);
    ctx.fillStyle = '#ffd75e'; const hw = (bw * Math.max(0, f.health)) / BOSS.health; ctx.fillRect(W - 24 - hw, top + 16, hw, 20);
    // Signs
    ctx.textAlign = 'center';
    if (f.phase === 'windup') {
      const y = fy - 306, k = 1 + Math.sin(time * 20) * 0.06;
      ctx.save(); ctx.translate(cx, y + 30); ctx.scale(k, k); ctx.fillStyle = '#d3202d'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(-74, -26, 148, 52, 16); else ctx.rect(-74, -26, 148, 52); ctx.fill(); font(30); ctx.fillStyle = '#fff'; ctx.fillText('Duck!', 0, 2); ctx.restore();
    } else if (f.noteT > 0) {
      font(36); ctx.lineWidth = 8; ctx.lineJoin = 'round'; ctx.strokeStyle = '#0d2b3e'; ctx.strokeText(f.note, cx, fy - 276); ctx.fillStyle = '#ffd75e'; ctx.fillText(f.note, cx, fy - 276);
    }
  }

  function draw() {
    ctx.save();
    if (shake > 0) ctx.translate(rand(-8, 8) * shake * 2, rand(-8, 8) * shake * 2);
    if (fight) { drawFight(); ctx.restore(); return; }
    drawWorld();
    drawLanes();
    drawTraps();
    seals.forEach(drawSeal);
    drawBear();
    drawBlood();
    drawFoe();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = 'rgba(255,255,255,.75)';
    ctx.fillStyle = 'rgba(255,255,255,.22)';
    for (const b of bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, TAU); ctx.fill(); ctx.stroke(); }
    ctx.restore();
  }

  let prev = 0;
  function frame(now) {
    requestAnimationFrame(frame); // first, so one bad frame can never stop the game
    if (sizedFor !== innerWidth + 'x' + innerHeight) resize();
    if (!sizedFor) return;
    step(Math.min(0.033, (now - prev) / 1000 || 0));
    prev = now;
    draw();
  }

  addEventListener('resize', resize);
  resize();
  showMenu();
  requestAnimationFrame(frame);

  // Used by the browser play-test to run the game faster than real time.
  window.gameTest = { step, draw, startStage, startChase, startBoss, duck, punch, get: () => ({ fight, state, paused, stage, correct, eaten, grade, W, H, bear, seals, foe, traps, blood, total, shields, fast, double, stuck, safe }), grant(i) { bonusCount = i; bonusDue = 1; return giveBonus(); }, floorY };
})();
