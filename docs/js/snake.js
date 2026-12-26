const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const CELL = 20;
const COLS = 30;
const ROWS = 30;
const WIDTH = COLS * CELL;
const HEIGHT = ROWS * CELL;
// Se dibuja al doble de resolución para que se vea nítido también en el móvil.
const SHARP = 2;
canvas.width = WIDTH * SHARP;
canvas.height = HEIGHT * SHARP;
if (!window.TACTIL) canvas.style.width = `${WIDTH}px`;
ctx.scale(SHARP, SHARP);

let audioContext = null;
let snakeMusicStarted = false;

function getAudioContext() {
    if (!audioContext) {
        audioContext = new (window.AudioContext || window.webkitAudioContext)();
    }
    return audioContext;
}

const snakeTheme = [
    { freq: 440.00, dur: 0.3 }, // A4
    { freq: 523.25, dur: 0.3 }, // C5
    { freq: 587.33, dur: 0.3 }, // D5
    { freq: 659.25, dur: 0.3 }, // E5
    { freq: 587.33, dur: 0.3 },
    { freq: 523.25, dur: 0.3 },
    { freq: 440.00, dur: 0.3 },
    { freq: 392.00, dur: 0.3 }, // G4
    { freq: 440.00, dur: 0.3 },
    { freq: 523.25, dur: 0.3 },
    { freq: 587.33, dur: 0.3 },
    { freq: 523.25, dur: 0.3 },
    { freq: 440.00, dur: 0.3 },
    { freq: 392.00, dur: 0.3 },
    { freq: 349.23, dur: 0.6 }, // F4
];

function playSnakeTone(frequency, startTime, duration) {
    const ctx = getAudioContext();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    oscillator.type = 'square';
    oscillator.frequency.value = frequency;
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(0.2, startTime + 0.02);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.05);
}

function scheduleSnakeTheme() {
    if (!snakeMusicStarted) return;
    const ctx = getAudioContext();
    const startTime = ctx.currentTime + 0.1;
    let time = startTime;
    snakeTheme.forEach(note => {
        playSnakeTone(note.freq, time, note.dur);
        time += note.dur;
    });
    const loopDuration = time - startTime;
    setTimeout(() => {
        if (snakeMusicStarted) scheduleSnakeTheme();
    }, loopDuration * 1000 - 50);
}

function activateSnakeMusic() {
    const ctx = getAudioContext();
    if (snakeMusicStarted) return;
    if (ctx.state === 'suspended') {
        ctx.resume()
            .then(() => {
                if (snakeMusicStarted) return;
                snakeMusicStarted = true;
                scheduleSnakeTheme();
            })
            .catch(() => {
                snakeMusicStarted = false;
            });
    } else {
        snakeMusicStarted = true;
        scheduleSnakeTheme();
    }
}

activateSnakeMusic();
window.addEventListener('keydown', activateSnakeMusic, { once: true });
window.addEventListener('click', activateSnakeMusic, { once: true });
window.addEventListener('pointerdown', activateSnakeMusic, { once: true });

let snake = [{ x: 15, y: 15 }, { x: 14, y: 15 }, { x: 13, y: 15 }];
let direction = { x: 1, y: 0 };
let nextDirection = { x: 1, y: 0 };
let food = { x: 20, y: 15 };
let speed = 100;
let lastTime = 0;
let elapsed = 0;
let score = 0;
let paused = false;
let gameOver = false;

function randomFood() {
    const positions = new Set(snake.map(cell => `${cell.x},${cell.y}`));
    while (true) {
        const x = Math.floor(Math.random() * COLS);
        const y = Math.floor(Math.random() * ROWS);
        if (!positions.has(`${x},${y}`)) {
            return { x, y };
        }
    }
}

function resetGame() {
    snake = [{ x: 15, y: 15 }, { x: 14, y: 15 }, { x: 13, y: 15 }];
    direction = { x: 1, y: 0 };
    nextDirection = { x: 1, y: 0 };
    food = randomFood();
    score = 0;
    speed = 100;
    paused = false;
    gameOver = false;
    oldTail = snake[snake.length - 1];
    particles.length = 0;
    pops.length = 0;
}

// ---- Aspecto: solo dibuja, no cambia las reglas. ----
function makeCanvas(width, height, paint) {
    const image = document.createElement('canvas');
    image.width = width * SHARP;
    image.height = height * SHARP;
    const c = image.getContext('2d');
    c.scale(SHARP, SHARP);
    paint(c);
    return image;
}

const particles = [];

function burst(x, y, color, amount) {
    for (let i = 0; i < amount && particles.length < 220; i++) {
        const angle = Math.random() * Math.PI * 2;
        const force = 0.03 + Math.random() * 0.15;
        particles.push({ x, y, vx: Math.cos(angle) * force, vy: Math.sin(angle) * force, size: 3 + Math.random() * 3, color, age: 0 });
    }
}

function updateParticles(delta) {
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx * delta;
        p.y += p.vy * delta;
        p.vy += 0.0003 * delta;
        p.age += delta;
        if (p.age > 500) particles.splice(i, 1);
    }
}

function drawParticles() {
    particles.forEach(p => {
        ctx.globalAlpha = Math.max(0, 1 - p.age / 500);
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    });
    ctx.globalAlpha = 1;
}

function drawPanel(title, color, lines, centerX, top, width) {
    const height = 70 + lines.length * 30;
    ctx.fillStyle = 'rgba(3, 5, 15, 0.7)';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    ctx.fillStyle = '#10183a';
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(centerX - width / 2, top, width, height);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.font = 'bold 36px Arial';
    ctx.fillText(title, centerX, top + 48);
    lines.forEach((line, i) => {
        ctx.fillStyle = i ? '#b9c6ee' : '#fff';
        ctx.font = i ? '16px Arial' : 'bold 22px Arial';
        ctx.fillText(line, centerX, top + 80 + i * 29);
    });
    ctx.textAlign = 'left';
}

const pops = [];
let oldTail = snake[snake.length - 1];
let sceneClock = 0;
// De 0 a 1: cuánto ha avanzado la serpiente hacia su casilla actual.
let glide = 1;

const background = makeCanvas(WIDTH, HEIGHT, c => {
    for (let y = 0; y < ROWS; y += 2) {
        for (let x = 0; x < COLS; x += 2) {
            c.fillStyle = (x + y) % 4 ? '#12352f' : '#153c34';
            c.fillRect(x * CELL, y * CELL, CELL * 2, CELL * 2);
        }
    }
    // Hierba y florecillas, apagadas para que no se confundan con la fruta.
    for (let i = 0; i < 150; i++) {
        const x = Math.random() * WIDTH;
        const y = Math.random() * HEIGHT;
        c.strokeStyle = 'rgba(95, 175, 125, 0.28)';
        c.lineWidth = 1.5;
        c.beginPath();
        for (const lean of [-3, 0, 3]) {
            c.moveTo(x, y);
            c.lineTo(x + lean, y - 6 + Math.abs(lean) / 2);
        }
        c.stroke();
        if (i % 9) continue;
        c.fillStyle = 'rgba(190, 205, 255, 0.35)';
        for (let petal = 0; petal < 5; petal++) {
            c.beginPath();
            c.arc(x + Math.cos(petal * 1.257) * 2.6, y - 8 + Math.sin(petal * 1.257) * 2.6, 1.7, 0, Math.PI * 2);
            c.fill();
        }
    }
    const light = c.createRadialGradient(WIDTH / 2, HEIGHT / 2, 150, WIDTH / 2, HEIGHT / 2, 430);
    light.addColorStop(0, 'rgba(4, 10, 25, 0)');
    light.addColorStop(1, 'rgba(4, 10, 25, 0.6)');
    c.fillStyle = light;
    c.fillRect(0, 0, WIDTH, HEIGHT);
});

function updateEffects(delta) {
    sceneClock += delta;
    updateParticles(delta);
    pops.forEach(pop => { pop.age += delta; });
    while (pops.length && pops[0].age > 700) pops.shift();
}

function drawFood() {
    ctx.save();
    ctx.translate((food.x + 0.5) * CELL, (food.y + 0.5) * CELL);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 24);
    glow.addColorStop(0, 'rgba(255, 90, 100, 0.4)');
    glow.addColorStop(1, 'rgba(255, 90, 100, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(-24, -24, 48, 48);
    const size = 1.05 + Math.sin(sceneClock / 220) * 0.07;
    ctx.scale(size, size);
    const skin = ctx.createRadialGradient(-3, -2, 1, 0, 1, 11);
    skin.addColorStop(0, '#ff9a9a');
    skin.addColorStop(0.4, '#f2384c');
    skin.addColorStop(1, '#a3122b');
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.bezierCurveTo(5, -10, 11, -5, 9, 2);
    ctx.bezierCurveTo(8, 9, 3, 11, 0, 9);
    ctx.bezierCurveTo(-3, 11, -8, 9, -9, 2);
    ctx.bezierCurveTo(-11, -5, -5, -10, 0, -5);
    ctx.fill();
    ctx.strokeStyle = '#7a4a25';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -5);
    ctx.lineTo(1, -10);
    ctx.stroke();
    ctx.fillStyle = '#7be04b';
    ctx.beginPath();
    ctx.ellipse(5, -9, 4.5, 2.2, -0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function between(from, to) {
    return { x: from.x + (to.x - from.x) * glide, y: from.y + (to.y - from.y) * glide };
}

function drawSnake() {
    const cells = [between(snake[1], snake[0]), ...snake.slice(1), between(oldTail, snake[snake.length - 1])];
    const body = cells.map(cell => ({ x: (cell.x + 0.5) * CELL, y: (cell.y + 0.5) * CELL }));
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const trunk = Math.max(1, body.length - 5);
    // Contorno, cuerpo y lomo; los últimos tramos se afinan para hacer la cola.
    for (const [color, width, shift] of [['#0b2a1c', 20, 0], ['#3fbf4f', 16, 0], ['#a8f05a', 6, -1.5]]) {
        ctx.strokeStyle = color;
        for (let i = body.length - 1; i > trunk; i--) {
            ctx.lineWidth = Math.max(2, width * (0.45 + (body.length - 1 - i) * 0.16));
            ctx.beginPath();
            ctx.moveTo(body[i].x, body[i].y + shift);
            ctx.lineTo(body[i - 1].x, body[i - 1].y + shift);
            ctx.stroke();
        }
        // El resto del cuerpo va de un solo trazo: así una serpiente larga no frena el móvil.
        ctx.lineWidth = width;
        ctx.beginPath();
        for (let i = trunk; i >= 0; i--) ctx.lineTo(body[i].x, body[i].y + shift);
        ctx.stroke();
    }
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'miter';

    const head = body[0];
    const near = Math.hypot(food.x - snake[0].x, food.y - snake[0].y) < 3.2;
    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(Math.atan2(snake[0].y - snake[1].y, snake[0].x - snake[1].x));
    if (!near && !gameOver && sceneClock % 1400 < 350) {
        ctx.strokeStyle = '#ff5468';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(10, 0);
        ctx.lineTo(17, 0);
        ctx.lineTo(21, -3);
        ctx.moveTo(17, 0);
        ctx.lineTo(21, 3);
        ctx.stroke();
    }
    ctx.fillStyle = '#4fd35a';
    ctx.strokeStyle = '#0b2a1c';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(1, 0, 13, 11, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (near && !gameOver) {
        // Abre la boca cuando tiene la fruta cerca.
        ctx.fillStyle = '#7c1428';
        ctx.beginPath();
        ctx.moveTo(4, 0);
        ctx.lineTo(14, -6);
        ctx.lineTo(14, 6);
        ctx.fill();
    }
    for (const side of [-1, 1]) {
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(2, side * 6, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#14141f';
        if (gameOver) {
            ctx.fillRect(-1, side * 6 - 1, 6, 2);
        } else {
            ctx.beginPath();
            ctx.arc(3.5, side * 6, 2.3, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    ctx.restore();
}

function draw() {
    if (!paused && !gameOver) glide = Math.min(1, elapsed / speed);
    ctx.drawImage(background, 0, 0, WIDTH, HEIGHT);
    drawFood();
    drawSnake();
    drawParticles();

    ctx.font = 'bold 20px Arial';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd93d';
    pops.forEach(pop => {
        ctx.globalAlpha = Math.max(0, 1 - pop.age / 700);
        ctx.fillText('+1', pop.x, Math.max(24, pop.y - pop.age / 25));
    });
    ctx.globalAlpha = 0.85;
    ctx.textAlign = 'left';
    ctx.fillStyle = '#b5cfe0';
    ctx.font = 'bold 14px Arial';
    ctx.fillText('PUNTOS', 14, 22);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px "Courier New", monospace';
    ctx.fillText(String(score).padStart(3, '0'), 13, 48);
    ctx.globalAlpha = 1;

    if (gameOver) {
        drawPanel('FIN DEL JUEGO', '#ff5d6c', window.TACTIL ? [`${score} puntos`] : [`${score} puntos`, 'Pulsa R para jugar otra vez'], WIDTH / 2, 215, 340);
    } else if (paused) {
        drawPanel('PAUSA', '#ffd93d', [window.TACTIL ? 'Toca Pausa para seguir' : 'Pulsa P para seguir'], WIDTH / 2, 230, 340);
    }
}

function update() {
    if (paused || gameOver) {
        draw();
        requestAnimationFrame(gameLoop);
        return;
    }

    const head = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
    if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS || snake.some(cell => cell.x === head.x && cell.y === head.y)) {
        gameOver = true;
        burst((snake[0].x + 0.5) * CELL, (snake[0].y + 0.5) * CELL, '#a8f05a', 24);
        draw();
        requestAnimationFrame(gameLoop);
        return;
    }

    snake.unshift(head);
    if (head.x === food.x && head.y === food.y) {
        score += 1;
        oldTail = snake[snake.length - 1];
        burst((food.x + 0.5) * CELL, (food.y + 0.5) * CELL, '#ff5468', 14);
        pops.push({ x: (food.x + 0.5) * CELL, y: food.y * CELL, age: 0 });
        food = randomFood();
        if (score % 5 === 0) {
            speed = Math.max(40, speed - 10);
        }
    } else {
        oldTail = snake.pop();
    }

    draw();
    requestAnimationFrame(gameLoop);
}

function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    elapsed += timestamp - lastTime;
    updateEffects(Math.min(100, timestamp - lastTime));
    lastTime = timestamp;

    if (elapsed >= speed) {
        elapsed = 0;
        direction = nextDirection;
        update();
    } else {
        draw();
        requestAnimationFrame(gameLoop);
    }
}

window.addEventListener('keydown', event => {
    if (event.key === 'ArrowUp' && direction.y !== 1) nextDirection = { x: 0, y: -1 };
    if (event.key === 'ArrowDown' && direction.y !== -1) nextDirection = { x: 0, y: 1 };
    if (event.key === 'ArrowLeft' && direction.x !== 1) nextDirection = { x: -1, y: 0 };
    if (event.key === 'ArrowRight' && direction.x !== -1) nextDirection = { x: 1, y: 0 };
    if (event.key.toLowerCase() === 'p') paused = !paused;
    if (event.key.toLowerCase() === 'r' && gameOver) resetGame();
});

resetGame();
requestAnimationFrame(gameLoop);
