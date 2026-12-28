// Lo que comparten Comecocos, Breakout y Asteroids: pantalla, teclas, pausa, sonido, marcador y récord.
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
// Se dibuja al doble de resolución para que se vea nítido también en el móvil.
const SHARP = 2;
const STEP = 1 / 120;

let WIDTH = 0;
let HEIGHT = 0;
let audioContext = null;
let gameOver = false;
let paused = false;
let score = 0;
let lives = 3;
let level = 1;
let record = 0;
let clock = 0;
let arcade = null;
let hintTime = 0;
const held = {};
const particles = [];
const pops = [];

function tone(freq, length, { type = 'square', volume = 0.06, to = freq, delay = 0 } = {}) {
    if (!audioContext) return;
    const start = audioContext.currentTime + delay;
    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(freq, start);
    oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    oscillator.connect(gain).connect(audioContext.destination);
    oscillator.start(start);
    oscillator.stop(start + length + 0.02);
}

function boom(length = 0.3, volume = 0.16, cut = 900) {
    if (!audioContext) return;
    const size = Math.floor(audioContext.sampleRate * length);
    const buffer = audioContext.createBuffer(1, size, audioContext.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < size; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 2;
    const source = audioContext.createBufferSource();
    const filter = audioContext.createBiquadFilter();
    const gain = audioContext.createGain();
    source.buffer = buffer;
    filter.type = 'lowpass';
    filter.frequency.value = cut;
    gain.gain.value = volume;
    source.connect(filter).connect(gain).connect(audioContext.destination);
    source.start();
}

function tune(notes, each = 0.11) {
    notes.forEach((freq, i) => tone(freq, each * 1.3, { delay: i * each, volume: 0.07 }));
}

// El navegador solo deja sonar después de una tecla o un toque.
function wakeAudio() {
    if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
    if (audioContext.state === 'suspended') audioContext.resume();
}

function makeCanvas(width, height, paint) {
    const image = document.createElement('canvas');
    image.width = width * SHARP;
    image.height = height * SHARP;
    const c = image.getContext('2d');
    c.scale(SHARP, SHARP);
    paint(c);
    return image;
}

function burst(x, y, color, amount, force = 160) {
    for (let i = 0; i < amount && particles.length < 260; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = force * (0.2 + Math.random() * 0.8);
        particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 2 + Math.random() * 3, color, age: 0 });
    }
}

function pop(text, x, y, color = '#ffd93d') {
    pops.push({ text, x, y, color, age: 0 });
}

function addScore(points) {
    score += points;
    if (score > record) {
        record = score;
        try { localStorage.setItem(`record-${arcade.name}`, record); } catch { /* Sin permiso para guardar: se juega igual. */ }
    }
}

function loseLife() {
    lives -= 1;
    if (lives > 0) return false;
    gameOver = true;
    tune([392, 330, 262, 196], 0.17);
    return true;
}

function drawParticles() {
    particles.forEach(p => {
        ctx.globalAlpha = Math.max(0, 1 - p.age / 0.6);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    });
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px Arial';
    pops.forEach(p => {
        ctx.globalAlpha = Math.max(0, 1 - p.age);
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, Math.min(WIDTH - 60, Math.max(60, p.x)), p.y - p.age * 34);
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';
}

function drawHud(drawLife) {
    const columns = [['PUNTOS', String(score).padStart(5, '0'), 16], ['RÉCORD', String(record).padStart(5, '0'), 128], ['NIVEL', String(level), 240]];
    for (const [label, value, x] of columns) {
        ctx.fillStyle = '#93a5d6';
        ctx.font = 'bold 13px Arial';
        ctx.fillText(label, x, 19);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 24px "Courier New", monospace';
        ctx.fillText(value, x - 1, 42);
    }
    for (let i = 0; i < Math.min(lives, 6); i++) {
        ctx.save();
        ctx.translate(WIDTH - 26 - i * 30, 27);
        drawLife();
        ctx.restore();
    }
}

function drawPanel(title, color, lines) {
    const width = 350;
    const height = 70 + lines.length * 30;
    const top = HEIGHT / 2 - 100;
    ctx.fillStyle = 'rgba(3, 5, 15, 0.7)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#10183a';
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(WIDTH / 2 - width / 2, top, width, height);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.font = 'bold 36px Arial';
    ctx.fillText(title, WIDTH / 2, top + 48);
    lines.forEach((line, i) => {
        ctx.fillStyle = i ? '#b9c6ee' : '#fff';
        ctx.font = i ? '16px Arial' : 'bold 22px Arial';
        ctx.fillText(line, WIDTH / 2, top + 80 + i * 29);
    });
    ctx.textAlign = 'left';
}

function drawBanner(text, y = HEIGHT / 2) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 28px Arial';
    ctx.lineWidth = 6;
    ctx.lineJoin = 'round';
    ctx.strokeStyle = 'rgba(3, 5, 15, 0.85)';
    ctx.strokeText(text, WIDTH / 2, y);
    ctx.fillStyle = '#ffd93d';
    ctx.fillText(text, WIDTH / 2, y);
    ctx.textAlign = 'left';
}

function drawAll() {
    ctx.setTransform(SHARP, 0, 0, SHARP, 0, 0);
    arcade.draw();
    drawParticles();
    if (hintTime > 0 && !window.TACTIL && !gameOver) {
        ctx.globalAlpha = Math.min(1, hintTime);
        ctx.textAlign = 'center';
        ctx.font = '14px Arial';
        ctx.fillStyle = 'rgba(223, 232, 255, 0.85)';
        ctx.fillText(arcade.hint, WIDTH / 2, HEIGHT - 10);
        ctx.textAlign = 'left';
        ctx.globalAlpha = 1;
    }
    if (gameOver) {
        const lines = [`${score} puntos`];
        if (score > 0 && score === record) lines.push('¡Es tu récord!');
        if (!window.TACTIL) lines.push('Pulsa R para jugar otra vez');
        drawPanel('FIN DEL JUEGO', '#ff5d6c', lines);
    } else if (paused) {
        drawPanel('PAUSA', '#ffd93d', [window.TACTIL ? 'Toca Pausa para seguir' : 'Pulsa P para seguir']);
    }
}

function stepAll(delta) {
    clock += delta;
    hintTime -= delta;
    for (const list of [particles, pops]) {
        for (let i = list.length - 1; i >= 0; i--) {
            const p = list[i];
            p.age += delta;
            if (list === particles) {
                p.x += p.vx * delta;
                p.y += p.vy * delta;
            }
            if (p.age > (list === particles ? 0.6 : 1)) list.splice(i, 1);
        }
    }
    if (!gameOver) arcade.step(delta);
}

function restart() {
    score = 0;
    lives = 3;
    level = 1;
    gameOver = false;
    paused = false;
    hintTime = 8;
    particles.length = 0;
    pops.length = 0;
    arcade.reset();
}

function startArcade(game) {
    arcade = game;
    WIDTH = game.width;
    HEIGHT = game.height;
    canvas.width = WIDTH * SHARP;
    canvas.height = HEIGHT * SHARP;
    if (!window.TACTIL) canvas.style.width = `${WIDTH}px`;
    try { record = Number(localStorage.getItem(`record-${game.name}`)) || 0; } catch { /* Sin récord guardado. */ }

    window.addEventListener('keydown', event => {
        wakeAudio();
        const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
        if (key.startsWith('Arrow') || key === ' ') event.preventDefault();
        const again = held[key];
        held[key] = true;
        if (again || event.repeat) return;
        if (key === 'r' && gameOver) restart();
        else if (key === 'p' && !gameOver) paused = !paused;
        else if (!paused && !gameOver) game.press?.(key);
    });
    window.addEventListener('keyup', event => { held[event.key.length === 1 ? event.key.toLowerCase() : event.key] = false; });
    window.addEventListener('pointerdown', wakeAudio);
    const leave = () => {
        Object.keys(held).forEach(key => { held[key] = false; });
        if (!gameOver) paused = true;
    };
    window.addEventListener('blur', leave);
    document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

    restart();
    let last = 0;
    let pending = 0;
    const frame = now => {
        pending = paused ? 0 : pending + Math.min(0.1, (now - last) / 1000);
        last = now;
        while (pending >= STEP) {
            stepAll(STEP);
            pending -= STEP;
        }
        drawAll();
        requestAnimationFrame(frame);
    };
    requestAnimationFrame(now => { last = now; frame(now); });
}
