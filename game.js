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
  const hudIntegrityBar = document.getElementById('hudIntegrityBar');
  const hudIntegrityText = document.getElementById('hudIntegrityText');
  const hudSoundBtn = document.getElementById('hudSoundBtn');
  const homeBtn = document.getElementById('homeBtn');
  const ctrlBtns = document.querySelectorAll('.ctrl-btn');
  const fireBtn = document.getElementById('fireBtn');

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

  // Game state
  const keys = new Set();
  const pointer = { x: width / 2, y: height / 2, active: false };

  let selectedLevel = 1;
  let isPlaying = false;
  let score = 0;
  let wave = 1;
  let integrity = 100;
  let gameOver = false;
  let lastTime = 0;
  let spawnTimer = 0;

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
  const particles = [];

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

    hydras.push({
      x,
      y,
      radius: 20 + Math.random() * 8,
      speed: 55 + wave * 8 + Math.random() * 25,
      hp: 2,
      maxHp: 2,
      generation: 1,
    });
  }

  function firePulse() {
    if (player.cooldown > 0 || gameOver) return;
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
    wave = selectedLevel;
    integrity = 100;
    gameOver = false;
    spawnTimer = 0;
    player.x = width / 2;
    player.y = height / 2;
    pulses.length = 0;
    hydras.length = 0;
    particles.length = 0;
  }

  // Home screen controls
  levelBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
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
    if (soundEnabled) playTone(660, 0.08, 'sine', 0.06);
  });

  hudSoundBtn.addEventListener('click', () => {
    soundBtn.click();
  });

  homeBtn.addEventListener('click', () => {
    isPlaying = false;
    hud.classList.add('hidden');
    homeScreen.classList.remove('hidden');
    playTone(440, 0.08, 'sine', 0.05);
  });

  startBtn.addEventListener('click', () => {
    homeScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    isPlaying = true;
    resetGame();
    playTone(587, 0.12, 'triangle', 0.08);
  });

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

  fireBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    if (gameOver) resetGame();
    else firePulse();
  });

  // Input listeners
  window.addEventListener('keydown', (e) => {
    keys.add(e.code);
    if (e.code === 'Space') {
      e.preventDefault();
      if (gameOver) resetGame();
      else firePulse();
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
    if (gameOver) {
      resetGame();
    } else {
      firePulse();
    }
  });

  window.addEventListener('pointerup', () => {
    pointer.active = false;
  });

  function update(dt) {
    if (!isPlaying || gameOver) return;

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

    if (player.cooldown > 0) player.cooldown -= dt;
    if (pointer.active || keys.has('Space')) firePulse();

    // Spawn hydras
    spawnTimer -= dt;
    if (spawnTimer <= 0) {
      spawnHydra();
      spawnTimer = Math.max(0.45, 1.8 - wave * 0.12);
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
            score += 10 * h.generation;
            spawnBurst(h.x, h.y, '#7dffb3', 12);
            // Hydra splits once if generation === 1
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
            wave = 1 + Math.floor(score / 150);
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
  }

  function drawEnvironment(time) {
    // Deep industrial slate background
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

    // Subtle industrial floor plating grid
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

    // Braided Delta Aqueducts (flowing across the chamber)
    ctx.save();
    const numChannels = 3;
    for (let c = 0; c < numChannels; c++) {
      const baseY = height * (0.28 + c * 0.22);
      ctx.beginPath();
      for (let x = 0; x <= width; x += 24) {
        const wave1 = Math.sin(x * 0.008 + time * 1.4 + c * 2.1) * 26;
        const wave2 = Math.cos(x * 0.015 - time * 0.9 + c * 1.3) * 12;
        const y = baseY + wave1 + wave2;
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      // Outer aqueduct glow
      ctx.strokeStyle = c % 2 === 0 ? 'rgba(0, 245, 212, 0.14)' : 'rgba(58, 134, 255, 0.14)';
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.stroke();

      // Inner flowing water core
      ctx.strokeStyle = c % 2 === 0 ? 'rgba(0, 245, 212, 0.45)' : 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 5;
      ctx.stroke();
    }
    ctx.restore();

    // Steam Pipes along top and bottom edges
    ctx.save();
    const pipePositions = [22, height - 22];
    for (const py of pipePositions) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, py - 8, width, 16);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(0, py - 8, width, 16);

      // Pipe joints & glowing pressure valves
      for (let vx = 80; vx < width; vx += 180) {
        ctx.fillStyle = '#475569';
        ctx.fillRect(vx - 6, py - 11, 12, 22);

        const pulse = 0.5 + 0.5 * Math.sin(time * 4 + vx);
        ctx.fillStyle = `rgba(255, 190, 11, ${0.4 + pulse * 0.6})`;
        ctx.beginPath();
        ctx.arc(vx, py, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    // Corner Autoclave & Industrial Machinery Units
    const machines = [
      { x: 54, y: 74, color: '#00f5d4' },
      { x: width - 54, y: 74, color: '#ffbe0b' },
      { x: 54, y: height - 74, color: '#ff006e' },
      { x: width - 54, y: height - 74, color: '#38bdf8' },
    ];

    for (let i = 0; i < machines.length; i++) {
      const m = machines[i];
      ctx.save();
      ctx.translate(m.x, m.y);

      // Machine housing
      ctx.fillStyle = '#16202e';
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-24, -24, 48, 48, 8);
      ctx.fill();
      ctx.stroke();

      // Glowing autoclave core
      const glow = 0.6 + 0.4 * Math.sin(time * 3 + i * 1.5);
      ctx.shadowColor = m.color;
      ctx.shadowBlur = 16 * glow;
      ctx.fillStyle = m.color;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Emergency ambient corner vignette
    const emergencyPulse = 0.08 + 0.06 * Math.sin(time * 3.5);
    ctx.fillStyle = `rgba(255, 0, 110, ${emergencyPulse})`;
    ctx.fillRect(0, 0, width, 4);
    ctx.fillRect(0, height - 4, width, 4);
  }

  function draw(time) {
    drawEnvironment(time);

    // Particles
    for (const pt of particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // Pulses
    ctx.fillStyle = '#5ce1e6';
    for (const p of pulses) {
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hydras
    for (const h of hydras) {
      ctx.fillStyle = h.generation === 1 ? '#38d399' : '#a7f3d0';
      ctx.beginPath();
      ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#064e3b';
      ctx.lineWidth = 2;
      ctx.stroke();
    }

    // Player (Autoclave Unit)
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

    // Update HTML HUD
    if (isPlaying) {
      hudScore.textContent = score;
      hudWave.textContent = wave;
      hudIntegrityText.textContent = `${integrity}%`;
      hudIntegrityBar.style.width = `${integrity}%`;
      hudIntegrityBar.style.background =
        integrity > 40
          ? 'linear-gradient(90deg, #00f5d4, #38bdf8)'
          : 'linear-gradient(90deg, #ff006e, #ffbe0b)';
    }

    if (gameOver) {
      ctx.fillStyle = 'rgba(11, 17, 23, 0.75)';
      ctx.fillRect(0, 0, width, height);
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.font = '700 36px system-ui, sans-serif';
      ctx.fillText('AUTOCLAVE BREACHED', width / 2, height / 2 - 20);
      ctx.font = '500 18px system-ui, sans-serif';
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(`Final Score: ${score}  •  Press Space or Click to Restart`, width / 2, height / 2 + 20);
      ctx.textAlign = 'left';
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
