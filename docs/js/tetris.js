const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const COLS = 10;
const ROWS = 20;
const CELL = 25;
const WIDTH = COLS * CELL + 160;
const HEIGHT = ROWS * CELL;
// Se dibuja al doble de resolución para que se vea nítido también en el móvil.
const SHARP = 2;
canvas.width = WIDTH * SHARP;
canvas.height = HEIGHT * SHARP;
if (!window.TACTIL) canvas.style.width = `${WIDTH}px`;
ctx.scale(SHARP, SHARP);

const audioContext = new (window.AudioContext || window.webkitAudioContext)();
let musicStarted = false;

const tetrisTheme = [
    { freq: 659.25, dur: 0.25 }, // E5
    { freq: 523.25, dur: 0.25 }, // C5
    { freq: 587.33, dur: 0.25 }, // D5
    { freq: 659.25, dur: 0.25 },
    { freq: 587.33, dur: 0.25 },
    { freq: 523.25, dur: 0.25 },
    { freq: 493.88, dur: 0.25 }, // B4
    { freq: 523.25, dur: 0.25 },
    { freq: 587.33, dur: 0.25 },
    { freq: 659.25, dur: 0.25 },
    { freq: 659.25, dur: 0.25 },
    { freq: 659.25, dur: 0.5 },
    { freq: 587.33, dur: 0.25 },
    { freq: 587.33, dur: 0.25 },
    { freq: 587.33, dur: 0.5 },
    { freq: 659.25, dur: 0.25 },
    { freq: 783.99, dur: 0.25 }, // G5
    { freq: 880.00, dur: 0.5 }, // A5
    { freq: 698.46, dur: 0.25 }, // F5
    { freq: 698.46, dur: 0.25 },
    { freq: 698.46, dur: 0.5 },
    { freq: 659.25, dur: 0.25 },
    { freq: 523.25, dur: 0.25 },
    { freq: 587.33, dur: 0.25 },
    { freq: 659.25, dur: 0.25 },
    { freq: 587.33, dur: 0.25 },
    { freq: 523.25, dur: 0.25 },
    { freq: 493.88, dur: 0.25 },
    { freq: 523.25, dur: 0.25 },
    { freq: 587.33, dur: 0.25 },
    { freq: 659.25, dur: 0.25 },
    { freq: 659.25, dur: 0.25 },
    { freq: 659.25, dur: 0.5 }
];

function playTone(frequency, startTime, duration) {
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();
    oscillator.type = 'square';
    oscillator.frequency.value = frequency;
    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);
    gainNode.gain.setValueAtTime(0.0001, startTime);
    gainNode.gain.exponentialRampToValueAtTime(0.2, startTime + 0.01);
    gainNode.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
    oscillator.start(startTime);
    oscillator.stop(startTime + duration + 0.05);
}

function scheduleThemeLoop() {
    if (!musicStarted) return;
    const startTime = audioContext.currentTime + 0.1;
    let time = startTime;
    tetrisTheme.forEach(note => {
        playTone(note.freq, time, note.dur);
        time += note.dur;
    });
    const loopDuration = time - startTime;
    setTimeout(() => {
        if (musicStarted) scheduleThemeLoop();
    }, loopDuration * 1000 - 50);
}

function activateMusic() {
    if (musicStarted) return;
    if (audioContext.state === 'suspended') {
        audioContext.resume()
            .then(() => {
                if (musicStarted) return;
                musicStarted = true;
                scheduleThemeLoop();
            })
            .catch(() => {
                musicStarted = false;
            });
    } else {
        musicStarted = true;
        scheduleThemeLoop();
    }
}

activateMusic();
window.addEventListener('keydown', activateMusic, { once: true });
window.addEventListener('click', activateMusic, { once: true });
window.addEventListener('pointerup', activateMusic, { once: true });

const COLORS = [
    '#000', '#35d0ff', '#4a7dff', '#ff9a3c', '#ffd93d', '#5fdc5a', '#a66bff', '#ff5468', '#ffaa00'
];

const SHAPES = [
    [[1, 1, 1, 1]],
    [[0, 2, 2], [2, 2, 0]],
    [[3, 3, 0], [0, 3, 3]],
    [[4, 4], [4, 4]],
    [[5, 0, 0], [5, 5, 5]],
    [[0, 0, 6], [6, 6, 6]],
    [[7, 7, 7], [0, 7, 0]],
    [[8]]
];

let grid = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
let currentPiece = null;
let nextPiece = null;
let score = 0;
let dropCounter = 0;
let dropInterval = 800;
let lastTime = 0;
let gameOver = false;

function createPiece() {
    const index = Math.floor(Math.random() * (SHAPES.length - 1));
    const shape = SHAPES[index].map(row => row.slice());
    return { x: 3, y: -2, shape, color: index + 1, isBomb: false };
}

function createBomb() {
    return { x: 4, y: -1, shape: SHAPES[7], color: 8, isBomb: true };
}

function newPiece() {
    if (!nextPiece) nextPiece = Math.random() < 0.1 ? createBomb() : createPiece();
    currentPiece = nextPiece;
    nextPiece = Math.random() < 0.1 ? createBomb() : createPiece();
}

function rotate(matrix) {
    return matrix[0].map((_, index) => matrix.map(row => row[row.length - 1 - index]));
}

function validMove(piece, offsetX = 0, offsetY = 0, shape = null) {
    const m = shape || piece.shape;
    for (let y = 0; y < m.length; y++) {
        for (let x = 0; x < m[y].length; x++) {
            if (m[y][x] !== 0) {
                const newX = piece.x + x + offsetX;
                const newY = piece.y + y + offsetY;
                if (newX < 0 || newX >= COLS || newY >= ROWS) return false;
                if (newY >= 0 && grid[newY][newX] !== 0) return false;
            }
        }
    }
    return true;
}

function mergePiece() {
    const { shape, color, x: px, y: py } = currentPiece;
    for (let y = 0; y < shape.length; y++) {
        for (let x = 0; x < shape[y].length; x++) {
            if (shape[y][x] !== 0 && py + y >= 0) {
                grid[py + y][px + x] = color;
            }
        }
    }
}

function clearLines() {
    let lines = 0;
    outer: for (let y = ROWS - 1; y >= 0; y--) {
        for (let x = 0; x < COLS; x++) {
            if (grid[y][x] === 0) continue outer;
        }
        lineEffect(y - lines, grid[y]);
        grid.splice(y, 1);
        grid.unshift(Array(COLS).fill(0));
        lines += 1;
        y++;
    }
    if (lines > 0) {
        score += lines * 100;
        dropInterval = Math.max(150, dropInterval - lines * 30);
    }
}

function explodeBomb(px, py) {
    bombEffect(px, py);
    for (let y = py - 2; y <= py + 2; y++) {
        for (let x = px - 2; x <= px + 2; x++) {
            if (x >= 0 && x < COLS && y >= 0 && y < ROWS) {
                grid[y][x] = 0;
            }
        }
    }
}

function playerDrop() {
    if (!validMove(currentPiece, 0, 1)) {
        if (currentPiece.y < 0) {
            gameOver = true;
            return;
        }
        if (currentPiece.isBomb) {
            explodeBomb(currentPiece.x, currentPiece.y);
        } else {
            mergePiece();
        }
        clearLines();
        newPiece();
        return;
    }
    currentPiece.y += 1;
}

function update(time = 0) {
    const delta = time - lastTime;
    lastTime = time;
    dropCounter += delta;
    if (dropCounter > dropInterval) {
        playerDrop();
        dropCounter = 0;
    }
    updateEffects(Math.min(delta, 100));
    draw();
    if (!gameOver) requestAnimationFrame(update);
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

const BOARD = COLS * CELL;
const flashes = [];
const blasts = [];
let shownScore = 0;
let sceneClock = 0;

function roundedRect(c, x, y, width, height, radius) {
    c.beginPath();
    c.moveTo(x + radius, y);
    c.arcTo(x + width, y, x + width, y + height, radius);
    c.arcTo(x + width, y + height, x, y + height, radius);
    c.arcTo(x, y + height, x, y, radius);
    c.arcTo(x, y, x + width, y, radius);
    c.closePath();
}

const blockSprites = COLORS.map(color => makeCanvas(CELL, CELL, c => {
    c.fillStyle = color;
    roundedRect(c, 0.5, 0.5, CELL - 1, CELL - 1, 4);
    c.fill();
    c.clip();
    // Bisel: luz arriba y a la izquierda, sombra abajo y a la derecha.
    c.fillStyle = 'rgba(255, 255, 255, 0.45)';
    c.beginPath();
    [[0, 0], [CELL, 0], [CELL - 5, 5], [5, 5], [5, CELL - 5], [0, CELL]].forEach(([x, y]) => c.lineTo(x, y));
    c.fill();
    c.fillStyle = 'rgba(0, 0, 0, 0.35)';
    c.beginPath();
    [[CELL, CELL], [0, CELL], [5, CELL - 5], [CELL - 5, CELL - 5], [CELL - 5, 5], [CELL, 0]].forEach(([x, y]) => c.lineTo(x, y));
    c.fill();
    const shine = c.createLinearGradient(5, 5, CELL - 5, CELL - 5);
    shine.addColorStop(0, 'rgba(255, 255, 255, 0.35)');
    shine.addColorStop(0.55, 'rgba(255, 255, 255, 0)');
    c.fillStyle = shine;
    c.fillRect(5, 5, CELL - 10, CELL - 10);
}));

const background = makeCanvas(WIDTH, HEIGHT, c => {
    const sky = c.createLinearGradient(0, 0, 0, HEIGHT);
    sky.addColorStop(0, '#070918');
    sky.addColorStop(1, '#17264c');
    c.fillStyle = sky;
    c.fillRect(0, 0, WIDTH, HEIGHT);
    for (const [x, y, radius, color] of [[60, 380, 230, '40, 90, 170'], [330, 330, 200, '110, 45, 125'], [180, 90, 190, '25, 100, 120']]) {
        const cloud = c.createRadialGradient(x, y, 0, x, y, radius);
        cloud.addColorStop(0, `rgba(${color}, 0.3)`);
        cloud.addColorStop(1, `rgba(${color}, 0)`);
        c.fillStyle = cloud;
        c.fillRect(0, 0, WIDTH, HEIGHT);
    }
    c.fillStyle = '#dfe8ff';
    for (let i = 0; i < 70; i++) {
        c.globalAlpha = 0.15 + Math.random() * 0.4;
        const size = 0.8 + Math.random() * 1.2;
        c.fillRect(Math.random() * WIDTH, Math.random() * HEIGHT, size, size);
    }
    c.globalAlpha = 1;
    // El pozo donde caen las piezas.
    c.fillStyle = 'rgba(2, 4, 14, 0.55)';
    c.fillRect(0, 0, BOARD, HEIGHT);
    c.strokeStyle = 'rgba(140, 165, 230, 0.1)';
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 1; x < COLS; x++) { c.moveTo(x * CELL, 0); c.lineTo(x * CELL, HEIGHT); }
    for (let y = 1; y < ROWS; y++) { c.moveTo(0, y * CELL); c.lineTo(BOARD, y * CELL); }
    c.stroke();
    c.fillStyle = '#5a6fb5';
    c.fillRect(BOARD, 0, 3, HEIGHT);
});

function lineEffect(row, cells) {
    flashes.push({ row, age: 0 });
    cells.forEach((color, x) => burst((x + 0.5) * CELL, (row + 0.5) * CELL, COLORS[color], 4));
}

function bombEffect(px, py) {
    blasts.push({ x: (px + 0.5) * CELL, y: (py + 0.5) * CELL, age: 0 });
    for (let y = Math.max(0, py - 2); y <= Math.min(ROWS - 1, py + 2); y++) {
        for (let x = Math.max(0, px - 2); x <= Math.min(COLS - 1, px + 2); x++) {
            if (grid[y][x]) burst((x + 0.5) * CELL, (y + 0.5) * CELL, COLORS[grid[y][x]], 5);
        }
    }
}

function updateEffects(delta) {
    sceneClock += delta;
    shownScore = Math.min(score, shownScore + Math.max(1, Math.ceil((score - shownScore) / 8)));
    updateParticles(delta);
    for (const list of [flashes, blasts]) {
        list.forEach(item => { item.age += delta; });
        while (list.length && list[0].age > 350) list.shift();
    }
}

function drawBomb(x, y) {
    const cx = x + CELL / 2 - 1;
    const cy = y + CELL / 2 + 2;
    const ball = ctx.createRadialGradient(cx - 4, cy - 4, 1, cx, cy, 11);
    ball.addColorStop(0, '#aab4d4');
    ball.addColorStop(0.35, '#4a5273');
    ball.addColorStop(1, '#1b2036');
    ctx.fillStyle = ball;
    ctx.beginPath();
    ctx.arc(cx, cy, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#ff5d5d';
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.strokeStyle = '#d9b67a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx + 5, cy - 9);
    ctx.quadraticCurveTo(cx + 7, cy - 14, cx + 10, cy - 12);
    ctx.stroke();
    const spark = 3 + Math.sin(sceneClock / 40) * 1.3;
    ctx.fillStyle = '#ffb02e';
    ctx.beginPath();
    ctx.arc(cx + 10, cy - 12, spark, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff6cf';
    ctx.beginPath();
    ctx.arc(cx + 10, cy - 12, spark / 2, 0, Math.PI * 2);
    ctx.fill();
}

function drawBlock(x, y, colorIndex) {
    if (colorIndex === 8) drawBomb(x, y);
    else ctx.drawImage(blockSprites[colorIndex], x, y, CELL, CELL);
}

function drawCell(x, y, colorIndex) {
    drawBlock(x * CELL, y * CELL, colorIndex);
}

function drawSide() {
    const left = BOARD + 16;
    ctx.fillStyle = '#93a5d6';
    ctx.font = 'bold 14px Arial';
    ctx.fillText('PUNTOS', left, 28);
    ctx.fillText('SIGUIENTE', left, 98);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 28px "Courier New", monospace';
    ctx.fillText(String(gameOver ? score : shownScore).padStart(5, '0'), left - 1, 56);

    ctx.fillStyle = 'rgba(2, 4, 14, 0.5)';
    ctx.strokeStyle = '#5a6fb5';
    ctx.lineWidth = 1.5;
    roundedRect(ctx, left, 108, 128, 84, 8);
    ctx.fill();
    ctx.stroke();
    if (nextPiece) {
        const { shape, color } = nextPiece;
        const x0 = left + 64 - shape[0].length * CELL / 2;
        const y0 = 150 - shape.length * CELL / 2;
        shape.forEach((row, y) => row.forEach((value, x) => {
            if (value) drawBlock(x0 + x * CELL, y0 + y * CELL, color);
        }));
    }

    if (window.TACTIL) return;
    ctx.fillStyle = '#93a5d6';
    ctx.font = 'bold 14px Arial';
    ctx.fillText('CONTROLES', left, 232);
    ctx.fillStyle = '#dfe8ff';
    ctx.font = '16px Arial';
    ['← →  mover', '↑  girar', '↓  bajar'].forEach((line, i) => ctx.fillText(line, left, 258 + i * 26));
}

function draw() {
    ctx.drawImage(background, 0, 0, WIDTH, HEIGHT);
    for (let y = 0; y < ROWS; y++) {
        for (let x = 0; x < COLS; x++) {
            if (grid[y][x] !== 0) drawCell(x, y, grid[y][x]);
        }
    }
    if (currentPiece) {
        currentPiece.shape.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value !== 0 && currentPiece.y + y >= 0) {
                    drawCell(currentPiece.x + x, currentPiece.y + y, currentPiece.color);
                }
            });
        });
    }
    flashes.forEach(flash => {
        ctx.fillStyle = `rgba(255, 255, 255, ${0.85 * Math.max(0, 1 - flash.age / 350)})`;
        ctx.fillRect(0, flash.row * CELL, BOARD, CELL);
    });
    blasts.forEach(blast => {
        const progress = Math.min(1, blast.age / 350);
        const radius = CELL * 2.6 * (0.4 + 0.6 * progress);
        const fire = ctx.createRadialGradient(blast.x, blast.y, 0, blast.x, blast.y, radius);
        fire.addColorStop(0, '#fff3c4');
        fire.addColorStop(0.5, '#ff9f1c');
        fire.addColorStop(1, 'rgba(255, 60, 30, 0)');
        ctx.globalAlpha = 1 - progress;
        ctx.fillStyle = fire;
        ctx.fillRect(Math.max(0, blast.x - radius), blast.y - radius, Math.min(BOARD, blast.x + radius) - Math.max(0, blast.x - radius), radius * 2);
        ctx.globalAlpha = 1;
    });
    drawParticles();
    drawSide();
    if (gameOver) drawPanel('GAME OVER', '#ff5d6c', window.TACTIL ? [`${score} puntos`] : [`${score} puntos`, 'Pulsa R para jugar otra vez'], WIDTH / 2, 150, 290);
}

window.addEventListener('keydown', event => {
    if (event.key.toLowerCase() === 'r' && gameOver) {
        grid = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
        score = 0;
        shownScore = 0;
        particles.length = 0;
        flashes.length = 0;
        blasts.length = 0;
        dropInterval = 800;
        gameOver = false;
        newPiece();
        requestAnimationFrame(update);
        return;
    }
    if (gameOver) return;
    if (event.key === 'ArrowLeft' && validMove(currentPiece, -1, 0)) currentPiece.x -= 1;
    if (event.key === 'ArrowRight' && validMove(currentPiece, 1, 0)) currentPiece.x += 1;
    if (event.key === 'ArrowDown') playerDrop();
    if (event.key === 'ArrowUp') {
        const rotated = rotate(currentPiece.shape);
        if (validMove(currentPiece, 0, 0, rotated)) currentPiece.shape = rotated;
    }
});

newPiece();
nextPiece = createPiece();
requestAnimationFrame(update);
