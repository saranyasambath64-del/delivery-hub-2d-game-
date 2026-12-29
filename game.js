(() => {
  const canvas = document.getElementById('gameCanvas');
  const ctx = canvas.getContext('2d');

  let width = 0;
  let height = 0;
  let dpr = 1;

  function resizeCanvas() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.floor(width * dpr);
    canvas.height = Math.floor(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  window.addEventListener('resize', resizeCanvas);
  resizeCanvas();

  // UI Elements
  const homeScreen = document.getElementById('homeScreen');
  const startBtn = document.getElementById('startBtn');
  const instructionsBtn = document.getElementById('instructionsBtn');
  const instructionsPanel = document.getElementById('instructionsPanel');
  const soundBtn = document.getElementById('soundBtn');
  const levelBtns = document.querySelectorAll('.level-btn');
  const hud = document.getElementById('hud');
  const hudScore = document.getElementById('hudScore');
  const hudWave = document.getElementById('hudWave');
  const hudObjective = document.getElementById('hudObjective');
  const hudTimer = document.getElementById('hudTimer');
  const pressurePill = document.getElementById('pressurePill');
  const hudPressure = document.getElementById('hudPressure');
  const pressureBPill = document.getElementById('pressureBPill');
  const hudPressureB = document.getElementById('hudPressureB');
  const hudIntegrityBar = document.getElementById('hudIntegrityBar');
  const hudIntegrityText = document.getElementById('hudIntegrityText');
  const hudSoundBtn = document.getElementById('hudSoundBtn');
  const homeBtn = document.getElementById('homeBtn');
  const ctrlBtns = document.querySelectorAll('.ctrl-btn');
  const valveBBtn = document.getElementById('valveBBtn');
  const valveBtn = document.getElementById('valveBtn');
  const fireBtn = document.getElementById('fireBtn');
  const levelCompleteScreen = document.getElementById('levelCompleteScreen');
  const lcSummary = document.getElementById('lcSummary');
  const nextLevelBtn = document.getElementById('nextLevelBtn');
  const lcRestartBtn = document.getElementById('lcRestartBtn');
  const lcMenuBtn = document.getElementById('lcMenuBtn');
  const gameOverScreen = document.getElementById('gameOverScreen');
  const goSummary = document.getElementById('goSummary');
  const goRestartBtn = document.getElementById('goRestartBtn');
  const goMenuBtn = document.getElementById('goMenuBtn');

  // Sound synthesis (Web Audio API)
  let soundEnabled = true;
  let audioCtx = null;

  function playTone(freq, duration, type = 'sine', gainVal = 0.08) {
    if (!soundEnabled) return;
    if (!audioCtx) {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      audioCtx = new AudioContext();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
    gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + duration);
  }

  let musicInterval = null;
  let musicStep = 0;

  function startMusic() {
    if (musicInterval || !soundEnabled) return;
    const bassNotes = [55, 55, 65.4, 55, 73.4, 55, 61.7, 51.9];
    musicInterval = setInterval(() => {
      if (!soundEnabled || !isPlaying || gameOver || levelComplete) return;
      const freq = bassNotes[musicStep % bassNotes.length];
      playTone(freq, 0.18, 'sawtooth', 0.035);
      if (musicStep % 2 === 0) playTone(110, 0.05, 'square', 0.015);
      musicStep += 1;
    }, 220);
  }

  function stopMusic() {
    if (musicInterval) {
      clearInterval(musicInterval);
      musicInterval = null;
    }
  }

  // Level definitions with progressive difficulty, time limits & unique objectives
  const LEVELS = [
    { id: 1, name: '1. Training', type: 'trays', target: 5, timeLimit: 75, spawnRate: 2.2, speed: 0 },
    { id: 2, name: '2. Conduit', type: 'trays2', target: 8, timeLimit: 70, spawnRate: 1.8, speed: 65 },
    { id: 3, name: '3. Surge', type: 'trays3', target: 10, timeLimit: 65, spawnRate: 1.3, speed: 85 },
    { id: 4, name: '4. Core', type: 'trays4', target: 12, timeLimit: 55, spawnRate: 1.0, speed: 100 },
    { id: 5, name: '5. Breach', type: 'trays5', target: 15, timeLimit: 50, spawnRate: 0.75, speed: 115 },
  ];

  // Game state
  const keys = new Set();
  const pointer = { x: width / 2, y: height / 2, active: false };

  let unlockedLevel = parseInt(localStorage.getItem('hydraAutoclaveUnlocked') || '1', 10);
  let selectedLevel = 1;
  let isPlaying = false;
  let score = 0;
  let kills = 0;
  let traysSterilized = 0;
  let steamPressure = 50;
  let steamPressureB = 50;
  let valveAActive = false;
  let valveBActive = false;
  let elapsedTime = 0;
  let integrity = 100;
  let gameOver = false;
  let levelComplete = false;
  let lastTime = 0;
  let spawnTimer = 0;

  function refreshLevelButtons() {
    levelBtns.forEach((btn) => {
      const lvl = parseInt(btn.dataset.level, 10);
      const cfg = LEVELS[lvl - 1];
      if (lvl <= unlockedLevel) {
        btn.disabled = false;
        btn.textContent = cfg.name;
      } else {
        btn.disabled = true;
        btn.textContent = `${cfg.name} 🔒`;
      }
      btn.classList.toggle('active', lvl === selectedLevel);
    });
  }
  refreshLevelButtons();

  const player = {
    x: width / 2,
    y: height / 2,
    radius: 18,
    speed: 280,
    angle: 0,
    cooldown: 0,
  };

  const pulses = [];
  const hydras = [];
  const trays = [];
  const obstacles = [];
  const particles = [];

  function spawnObstaclesForLevel() {
    obstacles.length = 0;
    if (selectedLevel === 1) {
      obstacles.push(
        { x: width * 0.3, y: height * 0.35, w: 48, h: 48, type: 'bulkhead', vx: 0 },
        { x: width * 0.7, y: height * 0.65, w: 48, h: 48, type: 'bulkhead', vx: 0 }
      );
    } else if (selectedLevel === 2) {
      obstacles.push(
        { x: width * 0.35, y: height * 0.3, w: 44, h: 44, type: 'vent', vx: 0 },
        { x: width * 0.65, y: height * 0.7, w: 44, h: 44, type: 'vent', vx: 0 }
      );
    } else if (selectedLevel === 3) {
      obstacles.push(
        { x: width * 0.22, y: height * 0.5, w: 52, h: 52, type: 'bulkhead', vx: 0 },
        { x: width * 0.5, y: height * 0.25, w: 52, h: 52, type: 'bulkhead', vx: 0 },
        { x: width * 0.78, y: height * 0.5, w: 52, h: 52, type: 'bulkhead', vx: 0 }
      );
    } else if (selectedLevel === 4) {
      obstacles.push(
        { x: width * 0.3, y: height * 0.5, w: 54, h: 42, type: 'mover', vx: 90 },
        { x: width * 0.7, y: height * 0.5, w: 54, h: 42, type: 'mover', vx: -90 }
      );
    } else if (selectedLevel === 5) {
      obstacles.push(
        { x: width * 0.25, y: height * 0.25, w: 46, h: 46, type: 'vent', vx: 0 },
        { x: width * 0.75, y: height * 0.75, w: 46, h: 46, type: 'vent', vx: 0 },
        { x: width * 0.5, y: height * 0.5, w: 56, h: 44, type: 'mover', vx: 120 }
      );
    }
  }

  function spawnTray() {
    const pad = 90;
    trays.push({
      x: pad + Math.random() * Math.max(80, width - pad * 2),
      y: pad + Math.random() * Math.max(80, height - pad * 2),
      w: 54,
      h: 36,
      progress: 0,
      sterilized: false,
      doneTimer: 0,
    });
  }

  function updateValveButtons() {
    valveBtn.textContent = `VALVE A [E]: ${valveAActive ? 'ON' : 'OFF'}`;
    valveBtn.classList.toggle('is-active', valveAActive);
    valveBBtn.textContent = `VALVE B [Q]: ${valveBActive ? 'ON' : 'OFF'}`;
    valveBBtn.classList.toggle('is-active', valveBActive);
  }

  function operateValve(which = 'A') {
    if (!isPlaying || selectedLevel > 5 || gameOver || levelComplete) return;
    if (which === 'A') {
      valveAActive = !valveAActive;
      playTone(valveAActive ? 520 : 280, 0.08, 'triangle', 0.06);
      spawnBurst(width * 0.5, 22, valveAActive ? '#00f5d4' : '#94a3b8', 10);
    } else if (selectedLevel >= 2) {
      valveBActive = !valveBActive;
      playTone(valveBActive ? 480 : 240, 0.08, 'triangle', 0.06);
      spawnBurst(width * 0.5, height - 22, valveBActive ? '#00f5d4' : '#94a3b8', 10);
    }
    updateValveButtons();
  }

  function spawnHydra() {
    const edge = Math.floor(Math.random() * 4);
    let x = 0;
    let y = 0;
    const margin = 30;
    if (edge === 0) {
      x = Math.random() * width;
      y = -margin;
    } else if (edge === 1) {
      x = width + margin;
      y = Math.random() * height;
    } else if (edge === 2) {
      x = Math.random() * width;
      y = height + margin;
    } else {
      x = -margin;
      y = Math.random() * height;
    }

    const cfg = LEVELS[selectedLevel - 1];
    hydras.push({
      x,
      y,
      radius: 20 + Math.random() * 8,
      speed: cfg.speed + Math.random() * 20,
      hp: 2,
      maxHp: 2,
      generation: 1,
    });
  }

  function firePulse() {
    if (player.cooldown > 0 || gameOver || levelComplete) return;
    const speed = 520;
    pulses.push({
      x: player.x + Math.cos(player.angle) * (player.radius + 6),
      y: player.y + Math.sin(player.angle) * (player.radius + 6),
      vx: Math.cos(player.angle) * speed,
      vy: Math.sin(player.angle) * speed,
      radius: 6,
      life: 1.4,
    });
    player.cooldown = 0.18;
    playTone(720, 0.05, 'sine', 0.04);
  }

  function spawnBurst(x, y, color, count = 10) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 140;
      particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        radius: 2 + Math.random() * 3,
        life: 0.4 + Math.random() * 0.3,
        maxLife: 0.7,
        color,
      });
    }
  }

  function resetGame() {
    score = 0;
    kills = 0;
    traysSterilized = 0;
    steamPressure = 50;
    steamPressureB = 50;
    valveAActive = false;
    valveBActive = false;
    elapsedTime = 0;
    integrity = 100;
    gameOver = false;
    levelComplete = false;
    levelCompleteScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    spawnTimer = 0;
    player.x = width / 2;
    player.y = height / 2;
    pulses.length = 0;
    hydras.length = 0;
    trays.length = 0;
    particles.length = 0;

    const hasValveA = selectedLevel >= 1 && selectedLevel <= 5;
    const hasValveB = selectedLevel >= 2 && selectedLevel <= 5;
    pressurePill.classList.toggle('hidden', !hasValveA);
    valveBtn.classList.toggle('hidden', !hasValveA);
    pressureBPill.classList.toggle('hidden', !hasValveB);
    valveBBtn.classList.toggle('hidden', !hasValveB);
    updateValveButtons();
    spawnObstaclesForLevel();
    if (hasValveA) spawnTray();
  }

  // Home screen & HUD controls
  levelBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      levelBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      selectedLevel = parseInt(btn.dataset.level, 10) || 1;
      playTone(440, 0.06, 'triangle', 0.05);
    });
  });

  instructionsBtn.addEventListener('click', () => {
    instructionsPanel.classList.toggle('hidden');
    playTone(520, 0.06, 'sine', 0.05);
  });

  soundBtn.addEventListener('click', () => {
    soundEnabled = !soundEnabled;
    const label = soundEnabled ? 'Sound: ON' : 'Sound: OFF';
    soundBtn.textContent = label;
    hudSoundBtn.textContent = label;
    if (soundEnabled) {
      playTone(660, 0.08, 'sine', 0.06);
      if (isPlaying) startMusic();
    } else {
      stopMusic();
    }
  });

  hudSoundBtn.addEventListener('click', () => {
    soundBtn.click();
  });

  homeBtn.addEventListener('click', () => {
    isPlaying = false;
    stopMusic();
    hud.classList.add('hidden');
    homeScreen.classList.remove('hidden');
    refreshLevelButtons();
    playTone(440, 0.08, 'sine', 0.05);
  });

  startBtn.addEventListener('click', () => {
    homeScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    isPlaying = true;
    resetGame();
    startMusic();
    playTone(587, 0.12, 'triangle', 0.08);
  });

  nextLevelBtn.addEventListener('click', () => {
    if (selectedLevel < LEVELS.length) selectedLevel += 1;
    refreshLevelButtons();
    resetGame();
    playTone(587, 0.12, 'triangle', 0.08);
  });

  lcRestartBtn.addEventListener('click', () => {
    resetGame();
    playTone(520, 0.1, 'triangle', 0.06);
  });

  goRestartBtn.addEventListener('click', () => {
    resetGame();
    playTone(520, 0.1, 'triangle', 0.06);
  });

  function returnToMenu() {
    isPlaying = false;
    stopMusic();
    hud.classList.add('hidden');
    levelCompleteScreen.classList.add('hidden');
    gameOverScreen.classList.add('hidden');
    homeScreen.classList.remove('hidden');
    refreshLevelButtons();
  }

  lcMenuBtn.addEventListener('click', returnToMenu);
  goMenuBtn.addEventListener('click', returnToMenu);

  // On-screen directional & fire controls
  ctrlBtns.forEach((btn) => {
    const code = btn.dataset.key;
    btn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      keys.add(code);
    });
    btn.addEventListener('pointerup', () => keys.delete(code));
    btn.addEventListener('pointerleave', () => keys.delete(code));
  });

  valveBBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    operateValve('B');
  });

  valveBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    operateValve('A');
  });

  fireBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (levelComplete) {
      if (selectedLevel < LEVELS.length) selectedLevel += 1;
      refreshLevelButtons();
      resetGame();
    } else if (gameOver) {
      resetGame();
    } else {
      firePulse();
    }
  });

  // Keyboard & canvas pointer listeners
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      if (levelComplete) {
        if (selectedLevel < LEVELS.length) selectedLevel += 1;
        refreshLevelButtons();
        resetGame();
      } else if (gameOver) {
        resetGame();
      } else {
        firePulse();
      }
    }
    if (e.code === 'KeyE') {
      operateValve('A');
    }
    if (e.code === 'KeyQ') {
      operateValve('B');
    }
    if (e.code === 'KeyR' && gameOver) {
      resetGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    keys.delete(e.code);
  });

  canvas.addEventListener('pointermove', (e) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
  });

  canvas.addEventListener('pointerdown', (e) => {
    const rect = canvas.getBoundingClientRect();
    pointer.x = e.clientX - rect.left;
    pointer.y = e.clientY - rect.top;
    pointer.active = true;
    if (levelComplete) {
      if (selectedLevel < LEVELS.length) selectedLevel += 1;
      refreshLevelButtons();
      resetGame();
    } else if (gameOver) {
      resetGame();
    } else {
      firePulse();
    }
  });

  window.addEventListener('pointerup', () => {
    pointer.active = false;
  });

  function update(dt) {
    if (!isPlaying || gameOver || levelComplete) return;

    elapsedTime += dt;
    const cfg = LEVELS[selectedLevel - 1];

    // Player movement
    let dx = 0;
    let dy = 0;
    if (keys.has('KeyW') || keys.has('ArrowUp')) dy -= 1;
    if (keys.has('KeyS') || keys.has('ArrowDown')) dy += 1;
    if (keys.has('KeyA') || keys.has('ArrowLeft')) dx -= 1;
    if (keys.has('KeyD') || keys.has('ArrowRight')) dx += 1;

    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      player.x += (dx / len) * player.speed * dt;
      player.y += (dy / len) * player.speed * dt;
    }

    player.x = Math.max(player.radius, Math.min(width - player.radius, player.x));
    player.y = Math.max(player.radius, Math.min(height - player.radius, player.y));
    player.angle = Math.atan2(pointer.y - player.y, pointer.x - player.x);

    // Update & collide with level-specific industrial obstacles
    for (const ob of obstacles) {
      if (ob.type === 'mover') {
        ob.x += ob.vx * dt;
        if (ob.x < 90 || ob.x > width - 90) ob.vx *= -1;
      }
      const halfW = ob.w / 2 + player.radius;
      const halfH = ob.h / 2 + player.radius;
      const diffX = player.x - ob.x;
      const diffY = player.y - ob.y;
      if (Math.abs(diffX) < halfW && Math.abs(diffY) < halfH) {
        if (ob.type === 'vent') {
          integrity = Math.max(0, integrity - 12 * dt);
          if (integrity <= 0) gameOver = true;
        }
        const overlapX = halfW - Math.abs(diffX);
        const overlapY = halfH - Math.abs(diffY);
        if (overlapX < overlapY) {
          player.x += diffX > 0 ? overlapX : -overlapX;
        } else {
          player.y += diffY > 0 ? overlapY : -overlapY;
        }
      }
    }

    if (player.cooldown > 0) player.cooldown -= dt;
    if (pointer.active || keys.has('Space')) firePulse();

    // Level 1-5: Steam Pressure (Active = pressurize, Deactivated = decay) & Sealed Trays
    if (selectedLevel >= 1 && selectedLevel <= 5) {
      const decay =
        selectedLevel === 5 ? 12.0 : selectedLevel === 4 ? 10.5 : selectedLevel === 3 ? 9.0 : selectedLevel === 2 ? 7.5 : 5.5;
      if (valveAActive) {
        steamPressure = Math.min(100, steamPressure + 14 * dt);
      } else {
        steamPressure = Math.max(0, steamPressure - decay * dt);
      }
      if (selectedLevel >= 2) {
        if (valveBActive) {
          steamPressureB = Math.min(100, steamPressureB + 14 * dt);
        } else {
          steamPressureB = Math.max(0, steamPressureB - decay * dt);
        }
      }
      // Pressure Danger Zone: Overpressure (> 85%) damages integrity
      if (steamPressure > 85 || (selectedLevel >= 2 && steamPressureB > 85)) {
        integrity = Math.max(0, integrity - 8 * dt);
        if (Math.random() < 0.08) playTone(920, 0.07, 'square', 0.04);
        if (integrity <= 0) gameOver = true;
      }

      // Continuous steam animations from active valves
      if (valveAActive && Math.random() < 0.35) {
        particles.push({
          x: 80 + Math.random() * Math.max(100, width - 160),
          y: 26,
          vx: (Math.random() - 0.5) * 20,
          vy: 25 + Math.random() * 35,
          radius: 3 + Math.random() * 3,
          life: 0.5,
          maxLife: 0.5,
          color: 'rgba(226, 232, 240, 0.5)',
        });
      }
      if (selectedLevel >= 2 && valveBActive && Math.random() < 0.35) {
        particles.push({
          x: 80 + Math.random() * Math.max(100, width - 160),
          y: height - 26,
          vx: (Math.random() - 0.5) * 20,
          vy: -(25 + Math.random() * 35),
          radius: 3 + Math.random() * 3,
          life: 0.5,
          maxLife: 0.5,
          color: 'rgba(226, 232, 240, 0.5)',
        });
      }

      const optimalA = steamPressure >= 60 && steamPressure <= 85;
      const optimalB = selectedLevel === 1 || (steamPressureB >= 60 && steamPressureB <= 85);
      const optimal = optimalA && optimalB;

      for (let i = trays.length - 1; i >= 0; i--) {
        const t = trays[i];
        if (t.sterilized) {
          t.doneTimer -= dt;
          if (t.doneTimer <= 0) {
            trays.splice(i, 1);
            if (traysSterilized < cfg.target) spawnTray();
          }
          continue;
        }
        for (let j = pulses.length - 1; j >= 0; j--) {
          const p = pulses[j];
          if (Math.abs(p.x - t.x) < t.w / 2 + p.radius && Math.abs(p.y - t.y) < t.h / 2 + p.radius) {
            pulses.splice(j, 1);
            if (optimal) {
              t.progress = Math.min(100, t.progress + 34);
              spawnBurst(t.x, t.y, '#00f5d4', 8);
              if (t.progress >= 100) {
                t.sterilized = true;
                t.doneTimer = 0.55;
                traysSterilized += 1;
                score += 50;
                spawnBurst(t.x, t.y, '#7dffb3', 16);
                playTone(780, 0.12, 'triangle', 0.07);
              }
            } else {
              spawnBurst(t.x, t.y, '#ffbe0b', 6);
            }
            break;
          }
        }
      }
    }

    // Spawn hydras for Levels 2-5
    if (selectedLevel >= 2) {
      spawnTimer -= dt;
      if (spawnTimer <= 0) {
        spawnHydra();
        spawnTimer = cfg.spawnRate;
      }
    }

    // Update pulses
    for (let i = pulses.length - 1; i >= 0; i--) {
      const p = pulses[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.life -= dt;
      if (p.life <= 0 || p.x < -20 || p.x > width + 20 || p.y < -20 || p.y > height + 20) {
        pulses.splice(i, 1);
      }
    }

    // Update hydras
    for (let i = hydras.length - 1; i >= 0; i--) {
      const h = hydras[i];
      const ang = Math.atan2(player.y - h.y, player.x - h.x);
      h.x += Math.cos(ang) * h.speed * dt;
      h.y += Math.sin(ang) * h.speed * dt;

      // Check collision with player
      if (Math.hypot(player.x - h.x, player.y - h.y) < player.radius + h.radius) {
        integrity -= 20;
        spawnBurst(h.x, h.y, '#ff5c5c', 14);
        hydras.splice(i, 1);
        if (integrity <= 0) {
          integrity = 0;
          gameOver = true;
        }
        continue;
      }

      // Check collision with pulses
      for (let j = pulses.length - 1; j >= 0; j--) {
        const p = pulses[j];
        if (Math.hypot(p.x - h.x, p.y - h.y) < p.radius + h.radius) {
          pulses.splice(j, 1);
          h.hp -= 1;
          spawnBurst(p.x, p.y, '#5ce1e6', 6);
          if (h.hp <= 0) {
            kills += 1;
            score += 10 * h.generation;
            spawnBurst(h.x, h.y, '#7dffb3', 12);
            if (h.generation === 1) {
              for (let s = 0; s < 2; s++) {
                hydras.push({
                  x: h.x + (Math.random() - 0.5) * 20,
                  y: h.y + (Math.random() - 0.5) * 20,
                  radius: 12,
                  speed: h.speed * 1.25,
                  hp: 1,
                  maxHp: 1,
                  generation: 2,
                });
              }
            }
            hydras.splice(i, 1);
            break;
          }
        }
      }
    }

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const pt = particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.life -= dt;
      if (pt.life <= 0) particles.splice(i, 1);
    }

    // Level 3 & 5: Animated 3-State Color-Coded Barriers (0=Cyan Safe, 1=Amber Warning, 2=Red Hazard)
    if (selectedLevel === 3 || selectedLevel === 5) {
      const barrierPhase = Math.floor(elapsedTime / 3) % 3;
      const bx1 = width * 0.36;
      const bx2 = width * 0.64;
      const touching =
        Math.abs(player.x - bx1) < player.radius + 8 || Math.abs(player.x - bx2) < player.radius + 8;

      if (touching) {
        if (barrierPhase === 1) {
          // Amber: slows player
          player.x -= (dx ? (dx / Math.hypot(dx, dy)) * player.speed * 0.45 * dt : 0);
          player.y -= (dy ? (dy / Math.hypot(dx, dy)) * player.speed * 0.45 * dt : 0);
        } else if (barrierPhase === 2) {
          // Red: damages integrity
          integrity = Math.max(0, integrity - 22 * dt);
          if (integrity <= 0) gameOver = true;
        }
      }
    }

    // Level 4 & 5: Active Floodgate Locks
    if (selectedLevel === 4 || selectedLevel === 5) {
      const gateClosed = Math.floor(elapsedTime / 3) % 2 === 1;
      if (gateClosed) {
        const g1 = height * 0.35;
        const g2 = height * 0.65;
        if (Math.abs(player.y - g1) < player.radius + 8) {
          player.y = player.y < g1 ? g1 - player.radius - 8 : g1 + player.radius + 8;
        }
        if (Math.abs(player.y - g2) < player.radius + 8) {
          player.y = player.y < g2 ? g2 - player.radius - 8 : g2 + player.radius + 8;
        }
      }
    }

    // Countdown timer check for all levels
    if (cfg.timeLimit && elapsedTime >= cfg.timeLimit && traysSterilized < cfg.target) {
      gameOver = true;
    }

    // Check level objective completion
    const done =
      ((cfg.type === 'trays' ||
        cfg.type === 'trays2' ||
        cfg.type === 'trays3' ||
        cfg.type === 'trays4' ||
        cfg.type === 'trays5') &&
        traysSterilized >= cfg.target) ||
      (cfg.type === 'kills' && kills >= cfg.target) ||
      (cfg.type === 'score' && score >= cfg.target) ||
      (cfg.type === 'time' && elapsedTime >= cfg.target);

    if (done) {
      levelComplete = true;
      if (selectedLevel >= unlockedLevel && unlockedLevel < LEVELS.length) {
        unlockedLevel = selectedLevel + 1;
        localStorage.setItem('hydraAutoclaveUnlocked', String(unlockedLevel));
        refreshLevelButtons();
      }
      playTone(880, 0.2, 'triangle', 0.1);
    }
  }

  function drawEnvironment(time) {
    const bgGrad = ctx.createRadialGradient(
      width * 0.5,
      height * 0.5,
      40,
      width * 0.5,
      height * 0.5,
      Math.max(width, height) * 0.75
    );
    bgGrad.addColorStop(0, '#121d2b');
    bgGrad.addColorStop(1, '#070b10');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.lineWidth = 1;
    const gridSize = 56;
    for (let x = 0; x < width; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
      ctx.stroke();
    }
    for (let y = 0; y < height; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }

    // Braided Delta Aqueducts
    ctx.save();
    for (let c = 0; c < 3; c++) {
      const baseY = height * (0.28 + c * 0.22);
      ctx.beginPath();
      for (let x = 0; x <= width; x += 24) {
        const wave1 = Math.sin(x * 0.008 + time * 1.4 + c * 2.1) * 26;
        const wave2 = Math.cos(x * 0.015 - time * 0.9 + c * 1.3) * 12;
        const y = baseY + wave1 + wave2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = c % 2 === 0 ? 'rgba(0, 245, 212, 0.14)' : 'rgba(58, 134, 255, 0.14)';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.strokeStyle = c % 2 === 0 ? 'rgba(0, 245, 212, 0.45)' : 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 5;
      ctx.stroke();
    }

    // Interconnected Cross-Canals & Color-Coded Barriers (Level 3+)
    if (selectedLevel >= 3) {
      ctx.strokeStyle = 'rgba(0, 245, 212, 0.25)';
      ctx.lineWidth = 8;
      for (const cx of [width * 0.36, width * 0.64]) {
        ctx.beginPath();
        ctx.moveTo(cx, height * 0.22);
        ctx.lineTo(cx, height * 0.78);
        ctx.stroke();
      }
      const barrierPhase = Math.floor(elapsedTime / 3) % 3;
      const bColor = barrierPhase === 2 ? '#ff006e' : barrierPhase === 1 ? '#ffbe0b' : '#00f5d4';
      ctx.strokeStyle = bColor;
      ctx.shadowColor = bColor;
      ctx.shadowBlur = barrierPhase === 2 ? 20 : 12;
      ctx.lineWidth = barrierPhase === 2 ? 8 : 6;
      ctx.setLineDash([14, 8]);
      ctx.lineDashOffset = -time * 60;
      for (const bx of [width * 0.36, width * 0.64]) {
        ctx.beginPath();
        ctx.moveTo(bx, 40);
        ctx.lineTo(bx, height - 40);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.shadowBlur = 0;

      if (barrierPhase === 1 || barrierPhase === 2) {
        ctx.fillStyle = bColor;
        ctx.font = '800 13px system-ui, sans-serif';
        ctx.textAlign = 'center';
        const warnText =
          barrierPhase === 2
            ? '⚠ RED BARRIER ACTIVE: DO NOT CROSS!'
            : '⚠ AMBER BARRIER: CHARGING (SLOW)';
        ctx.fillText(warnText, width / 2, 86);
        ctx.textAlign = 'left';
      }
    }

    // Active Floodgate Locks (Level 4+)
    if (selectedLevel >= 4) {
      const gateClosed = Math.floor(elapsedTime / 3) % 2 === 1;
      ctx.strokeStyle = gateClosed ? '#ffbe0b' : 'rgba(56, 189, 248, 0.25)';
      ctx.lineWidth = gateClosed ? 10 : 4;
      for (const gy of [height * 0.35, height * 0.65]) {
        ctx.beginPath();
        ctx.moveTo(40, gy);
        ctx.lineTo(width - 40, gy);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Steam Pipes & Valves
    ctx.save();
    const pipePositions = [22, height - 22];
    for (const py of pipePositions) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, py - 8, width, 16);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, py - 8, width, 16);

      for (let vx = 80; vx < width; vx += 180) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(vx - 6, py - 11, 12, 22);

        const isTop = py < height / 2;
        const active = isTop ? valveAActive : valveBActive;
        const pulse = 0.5 + 0.5 * Math.sin(time * 4 + vx);
        ctx.fillStyle = active
          ? `rgba(0, 245, 212, ${0.55 + pulse * 0.45})`
          : `rgba(255, 190, 11, ${0.25 + pulse * 0.35})`;
        ctx.beginPath();
        ctx.arc(vx, py, active ? 5.5 : 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Corner & Additional Autoclave Machines
    const machines = [
      { x: 54, y: 74, color: '#00f5d4' },
      { x: width - 54, y: 74, color: '#ffbe0b' },
      { x: 54, y: height - 74, color: '#ff006e' },
      { x: width - 54, y: height - 74, color: '#38bdf8' },
    ];
    if (selectedLevel >= 2) {
      machines.push(
        { x: width * 0.28, y: height * 0.5, color: '#00f5d4' },
        { x: width * 0.72, y: height * 0.5, color: '#ffbe0b' }
      );
    }

    for (let i = 0; i < machines.length; i++) {
      const m = machines[i];
      ctx.save();
      ctx.translate(m.x, m.y);
      ctx.fillStyle = '#16202e';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -24, 48, 48, 8);
      ctx.fill();
      ctx.stroke();

      const glow = 0.6 + 0.4 * Math.sin(time * 3 + i * 1.5);
      ctx.shadowColor = m.color;
      ctx.shadowBlur = 16 * glow;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const emergencyPulse = 0.08 + 0.06 * Math.sin(time * 3.5);
    ctx.fillStyle = `rgba(255, 0, 110, ${emergencyPulse})`;
    ctx.fillRect(0, 0, width, 4);
    ctx.fillRect(0, height - 4, width, 4);
  }

  function draw(time) {
    drawEnvironment(time);

    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = '#5ce1e6';
    for (const p of pulses) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Draw Industrial Obstacles
    for (const ob of obstacles) {
      ctx.save();
      ctx.translate(ob.x, ob.y);
      ctx.fillStyle = ob.type === 'vent' ? '#2a1822' : ob.type === 'mover' ? '#1e293b' : '#16202e';
      ctx.strokeStyle = ob.type === 'vent' ? '#ff006e' : ob.type === 'mover' ? '#ffbe0b' : '#475569';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-ob.w / 2, -ob.h / 2, ob.w, ob.h, 6);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = '700 9px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const tag = ob.type === 'vent' ? 'VENT' : ob.type === 'mover' ? 'CARGO' : 'SILT';
      ctx.fillText(tag, 0, 3);
      ctx.restore();
    }

    // Draw Sealed Trays with Sterilization Progress & Completion Status
    for (const t of trays) {
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.fillStyle = t.sterilized ? 'rgba(0, 245, 212, 0.18)' : '#1e293b';
      ctx.strokeStyle = t.sterilized ? '#00f5d4' : '#ffbe0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-t.w / 2, -t.h / 2, t.w, t.h, 6);
      ctx.fill();
      ctx.stroke();

      // Status text
      ctx.fillStyle = t.sterilized ? '#00f5d4' : '#ffbe0b';
      ctx.font = '700 10px system-ui, sans-serif';
      ctx.textAlign = 'center';
      const label = t.sterilized ? 'STERILE ✓' : t.progress > 0 ? `${Math.round(t.progress)}%` : 'SEALED';
      ctx.fillText(label, 0, -1);

      // Progress bar
      const barW = t.w - 12;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-barW / 2, 6, barW, 5);
      ctx.fillStyle = t.sterilized ? '#00f5d4' : '#38bdf8';
      ctx.fillRect(-barW / 2, 6, (barW * t.progress) / 100, 5);
      ctx.restore();
    }

    for (const h of hydras) {
      ctx.fillStyle = h.generation === 1 ? '#38d399' : '#a7f3d0';
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(0, 0, player.radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5ce1e6';
    ctx.fillRect(6, -4, player.radius, 8);
    ctx.restore();

    if (isPlaying) {
      const cfg = LEVELS[selectedLevel - 1];
      hudScore.textContent = score;
      hudWave.textContent = selectedLevel;
      if (
        cfg.type === 'trays' ||
        cfg.type === 'trays2' ||
        cfg.type === 'trays3' ||
        cfg.type === 'trays4' ||
        cfg.type === 'trays5'
      ) {
      const remaining = Math.max(0, Math.ceil((cfg.timeLimit || 60) - elapsedTime));
      hudTimer.textContent = `${remaining}s`;
      hudTimer.style.color = remaining <= 10 ? '#ff006e' : '#f8fafc';
      hudObjective.textContent = `Trays: ${traysSterilized} / ${cfg.target}`;
        const pVal = Math.round(steamPressure);
        const zoneA = pVal > 85 ? 'DANGER!' : pVal >= 60 ? 'SAFE' : 'LOW';
        hudPressure.textContent = `${pVal}% (${zoneA})`;
        hudPressure.style.color = pVal > 85 ? '#ff006e' : pVal >= 60 ? '#00f5d4' : '#ffbe0b';
        if (cfg.type === 'trays2' || cfg.type === 'trays3' || cfg.type === 'trays4' || cfg.type === 'trays5') {
          const pValB = Math.round(steamPressureB);
          const zoneB = pValB > 85 ? 'DANGER!' : pValB >= 60 ? 'SAFE' : 'LOW';
          hudPressureB.textContent = `${pValB}% (${zoneB})`;
          hudPressureB.style.color = pValB > 85 ? '#ff006e' : pValB >= 60 ? '#00f5d4' : '#ffbe0b';
        }
      } else if (cfg.type === 'kills') {
        hudObjective.textContent = `Spores: ${kills} / ${cfg.target}`;
      } else if (cfg.type === 'score') {
        hudObjective.textContent = `Score: ${score} / ${cfg.target}`;
      } else {
        hudObjective.textContent = `Survive: ${Math.floor(elapsedTime)}s / ${cfg.target}s`;
      }

      hudIntegrityText.textContent = `${integrity}%`;
      hudIntegrityBar.style.width = `${integrity}%`;
      hudIntegrityBar.style.background =
        integrity > 40
          ? 'linear-gradient(90deg, #00f5d4, #38bdf8)'
          : 'linear-gradient(90deg, #ff006e, #ffbe0b)';
    }

    if (levelComplete) {
      levelCompleteScreen.classList.remove('hidden');
      lcSummary.textContent = `Sector ${selectedLevel} Cleared • Score: ${score}`;
      nextLevelBtn.textContent = selectedLevel < LEVELS.length ? 'NEXT SECTOR' : 'PLAY SECTOR 5 AGAIN';
    } else if (gameOver) {
      gameOverScreen.classList.remove('hidden');
      goSummary.textContent = `Sector ${selectedLevel} • Final Score: ${score}`;
    }
  }

  function loop(timestamp) {
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05) || 0;
    lastTime = timestamp;
    update(dt);
    draw(timestamp / 1000);
    requestAnimationFrame(loop);
  }

  requestAnimationFrame(loop);
})();
