const CELL = 30;
const TOP = 54;
// Media pared: la otra mitad es igual pero al revés. o = coco grande, - = puerta de los fantasmas.
const HALF = [
    '##########',
    '#........#',
    '#o##.###.#',
    '#.........',
    '#.##.#.###',
    '#....#...#',
    '####.###.#',
    '####.#    ',
    '####.# ##-',
    '    .  #  ',
    '####.# ###',
    '####.#    ',
    '####.# ###',
    '#........#',
    '#.##.###.#',
    '#o.#......',
    '##.#.#.###',
    '#....#...#',
    '#.######.#',
    '#.........',
    '##########',
];
const MAP = HALF.map(row => row + [...row.slice(0, 9)].reverse().join(''));
const COLS = 19;
const ROWS = MAP.length;
const DIRS = { ArrowUp: { x: 0, y: -1 }, ArrowLeft: { x: -1, y: 0 }, ArrowDown: { x: 0, y: 1 }, ArrowRight: { x: 1, y: 0 } };
const WASD = { w: 'ArrowUp', a: 'ArrowLeft', s: 'ArrowDown', d: 'ArrowRight' };
const HOUSE = { x: 9, y: 9 };
const EXIT = { x: 9, y: 7 };
const BONUS_AT = { x: 9, y: 11 };
const GHOSTS = [
    { color: '#ff5d6c', home: EXIT, wait: 0, corner: { x: 17, y: 0 } },
    { color: '#ff9de2', home: { x: 9, y: 9 }, wait: 2, corner: { x: 1, y: 0 } },
    { color: '#45dfe0', home: { x: 8, y: 9 }, wait: 7, corner: { x: 17, y: 20 } },
    { color: '#ffa54a', home: { x: 10, y: 9 }, wait: 13, corner: { x: 1, y: 20 } },
];

const wrap = x => (x + COLS) % COLS;
const at = (x, y) => MAP[y]?.[wrap(x)] ?? '#';

function open(x, y, door = false) {
    const tile = at(x, y);
    return tile !== '#' && (tile !== '-' || door);
}

// Pasos que faltan hasta la casa desde cada casilla, para los ojos que vuelven.
const wayHome = new Map([[`${HOUSE.x},${HOUSE.y}`, 0]]);
for (const queue = [HOUSE]; queue.length;) {
    const cell = queue.shift();
    for (const dir of Object.values(DIRS)) {
        const next = { x: wrap(cell.x + dir.x), y: cell.y + dir.y };
        const key = `${next.x},${next.y}`;
        if (!open(next.x, next.y, true) || wayHome.has(key)) continue;
        wayHome.set(key, wayHome.get(`${cell.x},${cell.y}`) + 1);
        queue.push(next);
    }
}

let dots = new Map();
let eaten = 0;
let player = null;
let ghosts = [];
let wanted = null;
let scare = 0;
let frozen = 0;
let chain = 0;
let bonus = null;
let bonusCount = 0;
let ready = 0;
let dying = 0;
let won = 0;
let phase = 0;
let chasing = false;

function actor(x, y) {
    return { x, y, dir: null, t: 0, face: DIRS.ArrowLeft };
}

function place(a) {
    return { x: a.x + (a.dir ? a.dir.x * a.t : 0), y: a.y + (a.dir ? a.dir.y * a.t : 0) };
}

function turnBack(a) {
    if (!a.dir) return;
    a.x = wrap(a.x + a.dir.x);
    a.y += a.dir.y;
    a.dir = Object.values(DIRS).find(d => d.x === -a.dir.x && d.y === -a.dir.y);
    a.t = 1 - a.t;
}

// Avanza por el centro de los pasillos y decide el camino en cada casilla.
function advance(a, distance, choose, arrive) {
    if (!a.dir) choose(a);
    while (a.dir && distance > 0) {
        const left = 1 - a.t;
        if (distance < left) {
            a.t += distance;
            return;
        }
        distance -= left;
        a.x = wrap(a.x + a.dir.x);
        a.y += a.dir.y;
        a.t = 0;
        arrive?.(a);
        choose(a);
    }
}

function steer(a) {
    if (wanted && open(a.x + wanted.x, a.y + wanted.y)) a.dir = wanted;
    else if (a.dir && !open(a.x + a.dir.x, a.y + a.dir.y)) a.dir = null;
    if (a.dir) a.face = a.dir;
}

function startRound() {
    player = actor(9, 15);
    wanted = null;
    ghosts = GHOSTS.map(g => ({ ...actor(g.home.x, g.home.y), ...g, state: g.wait ? 'wait' : 'hunt', scared: false }));
    scare = frozen = phase = dying = 0;
    chasing = false;
    bonus = null;
    ready = 1.6;
}

function startLevel() {
    dots = new Map();
    MAP.forEach((row, y) => [...row].forEach((tile, x) => {
        if ((tile === '.' || tile === 'o') && !(x === 9 && y === 15)) dots.set(`${x},${y}`, tile);
    }));
    eaten = 0;
    won = 0;
    startRound();
}

function eat(a) {
    const key = `${a.x},${a.y}`;
    const dot = dots.get(key);
    if (!dot) return;
    dots.delete(key);
    eaten += 1;
    addScore(dot === 'o' ? 50 : 10);
    tone(eaten % 2 ? 420 : 560, 0.06, { to: eaten % 2 ? 560 : 420, volume: 0.05 });
    if (dot === 'o') {
        scare = Math.max(2, 7.5 - level * 0.7);
        chain = 0;
        tone(180, 0.5, { to: 720, type: 'sawtooth', volume: 0.05 });
        ghosts.forEach(g => {
            if (g.state !== 'hunt') return;
            g.scared = true;
            turnBack(g);
        });
    }
    if (eaten === 60 || eaten === 125) {
        // Se turnan: una cereza que da puntos y un hielo que congela a los fantasmas.
        bonus = { kind: bonusCount++ % 2 ? 'cereza' : 'hielo', left: 10 };
    }
    if (!dots.size) {
        won = 1.8;
        tune([523, 659, 784, 1047]);
    }
}

function target(g, index) {
    if (g.state === 'leave') return EXIT;
    if (!chasing) return g.corner;
    const me = { x: player.x, y: player.y };
    const face = player.face;
    if (index === 1) return { x: me.x + face.x * 4, y: me.y + face.y * 4 };
    if (index === 2) {
        const red = ghosts[0];
        return { x: 2 * (me.x + face.x * 2) - red.x, y: 2 * (me.y + face.y * 2) - red.y };
    }
    if (index === 3 && Math.hypot(me.x - g.x, me.y - g.y) < 6) return g.corner;
    return me;
}

function chooseGhost(g, index) {
    const door = g.state !== 'hunt';
    let ways = Object.values(DIRS).filter(d => open(g.x + d.x, g.y + d.y, door));
    if (g.state === 'eyes') {
        const steps = d => wayHome.get(`${wrap(g.x + d.x)},${g.y + d.y}`);
        g.dir = ways.reduce((a, b) => (steps(b) < steps(a) ? b : a));
        return;
    }
    const ahead = ways.filter(d => !g.dir || d.x !== -g.dir.x || d.y !== -g.dir.y);
    if (ahead.length) ways = ahead;
    if (g.scared) {
        g.dir = ways[Math.floor(Math.random() * ways.length)];
        return;
    }
    const goal = target(g, index);
    const far = d => (g.x + d.x - goal.x) ** 2 + (g.y + d.y - goal.y) ** 2;
    g.dir = ways.reduce((a, b) => (far(b) < far(a) ? b : a));
}

function arriveGhost(g) {
    if (g.state === 'eyes' && g.x === HOUSE.x && g.y === HOUSE.y) g.state = 'leave';
    else if (g.state === 'leave' && g.x === EXIT.x && g.y === EXIT.y) g.state = 'hunt';
}

function ghostSpeed(g) {
    if (g.state === 'eyes') return 14;
    if (frozen > 0) return 0;
    if (g.state === 'leave') return 4;
    if (g.scared) return 3.6;
    const tunnel = g.y === 9 && (g.x < 4 || g.x > 14);
    return tunnel ? 3.8 : Math.min(7.6, 5.5 + level * 0.35);
}

function step(delta) {
    if (won > 0) {
        won -= delta;
        if (won <= 0) {
            level += 1;
            startLevel();
        }
        return;
    }
    if (dying > 0) {
        dying -= delta;
        if (dying <= 0 && !loseLife()) startRound();
        return;
    }
    if (ready > 0) {
        ready -= delta;
        return;
    }

    if (wanted && player.dir && wanted.x === -player.dir.x && wanted.y === -player.dir.y) turnBack(player);
    advance(player, delta * Math.min(8.4, 6.8 + level * 0.2), steer, eat);

    if (scare > 0) {
        scare -= delta;
        if (scare <= 0) ghosts.forEach(g => { g.scared = false; });
    } else {
        // Primero se reparten por las esquinas y luego persiguen.
        phase += delta;
        if (phase > (chasing ? 20 : 5)) {
            phase = 0;
            chasing = !chasing;
            ghosts.forEach(g => { if (g.state === 'hunt') turnBack(g); });
        }
    }
    frozen = Math.max(0, frozen - delta);

    ghosts.forEach((g, i) => {
        if (g.state === 'wait') {
            if (frozen <= 0) g.wait -= delta;
            if (g.wait <= 0) g.state = 'leave';
            return;
        }
        advance(g, delta * ghostSpeed(g), a => chooseGhost(a, i), arriveGhost);
    });

    const me = place(player);
    if (bonus) {
        bonus.left -= delta;
        if (Math.hypot(me.x - BONUS_AT.x, me.y - BONUS_AT.y) < 0.6) {
            const x = (BONUS_AT.x + 0.5) * CELL;
            const y = TOP + BONUS_AT.y * CELL;
            if (bonus.kind === 'hielo') {
                frozen = 5;
                addScore(100);
                pop('¡Congelados!', x, y, '#9be8ff');
                tone(1200, 0.4, { to: 500, type: 'triangle', volume: 0.12 });
            } else {
                addScore(200 * level);
                pop(`+${200 * level}`, x, y);
                tune([660, 880, 1100], 0.07);
            }
            bonus = null;
        } else if (bonus.left <= 0) {
            bonus = null;
        }
    }

    for (const g of ghosts) {
        if (g.state === 'eyes') continue;
        const it = place(g);
        if (Math.hypot(it.x - me.x, it.y - me.y) > 0.65) continue;
        const x = (it.x + 0.5) * CELL;
        const y = TOP + (it.y + 0.5) * CELL;
        if (g.scared) {
            const prize = 200 * 2 ** chain;
            chain = Math.min(3, chain + 1);
            g.scared = false;
            g.state = 'eyes';
            addScore(prize);
            pop(`+${prize}`, x, y);
            burst(x, y, '#8ea2ff', 14);
            tone(300, 0.3, { to: 1200, volume: 0.07 });
        } else if (frozen <= 0) {
            dying = 1.3;
            tone(700, 1.1, { to: 70, type: 'sawtooth', volume: 0.08 });
            return;
        }
    }
}

// ---- Dibujo ----
const maze = makeCanvas(COLS * CELL, ROWS * CELL, c => {
    c.fillStyle = '#070b1c';
    c.fillRect(0, 0, COLS * CELL, ROWS * CELL);
    const wall = (x, y) => x >= 0 && x < COLS && MAP[y]?.[x] === '#';
    c.lineCap = 'round';
    // Tres pasadas cada vez más finas: brillo, borde y relleno.
    for (const [color, width] of [['rgba(86, 120, 255, 0.16)', 24], ['#5b7cff', 17], ['#141d4d', 12]]) {
        c.strokeStyle = c.fillStyle = color;
        c.lineWidth = width;
        c.beginPath();
        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                if (!wall(x, y)) continue;
                const px = (x + 0.5) * CELL;
                const py = (y + 0.5) * CELL;
                c.moveTo(px, py);
                c.lineTo(px, py);
                if (wall(x + 1, y)) c.lineTo(px + CELL, py);
                c.moveTo(px, py);
                if (wall(x, y + 1)) c.lineTo(px, py + CELL);
            }
        }
        c.stroke();
        if (color.startsWith('rgba')) continue;
        for (let y = 0; y < ROWS; y++) {
            for (let x = 0; x < COLS; x++) {
                if (wall(x, y) && wall(x + 1, y) && wall(x, y + 1) && wall(x + 1, y + 1)) c.fillRect((x + 0.5) * CELL, (y + 0.5) * CELL, CELL, CELL);
            }
        }
    }
    c.fillStyle = '#ffb8e6';
    c.fillRect(9 * CELL - 5, 8.5 * CELL - 2.5, CELL + 10, 5);
});

function drawCoco(size, face, bite) {
    ctx.save();
    ctx.rotate(Math.atan2(face.y, face.x));
    if (face.x < 0) ctx.scale(1, -1);
    const skin = ctx.createRadialGradient(-size * 0.2, -size * 0.4, 1, 0, 0, size);
    skin.addColorStop(0, '#fff3a0');
    skin.addColorStop(0.5, '#ffd93d');
    skin.addColorStop(1, '#f0a51c');
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.moveTo(-size * 0.15, 0);
    ctx.arc(0, 0, size, bite, Math.PI * 2 - bite);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#5fce4a';
    ctx.beginPath();
    ctx.ellipse(-size * 0.45, -size * 1.02, size * 0.42, size * 0.2, 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#1a1430';
    ctx.beginPath();
    ctx.arc(size * 0.12, -size * 0.52, size * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawGhost(g) {
    const p = place(g);
    ctx.save();
    ctx.translate((p.x + 0.5) * CELL, TOP + (p.y + 0.5) * CELL + (g.state === 'wait' ? Math.sin(clock * 6 + g.x) * 3 : 0));
    const ending = scare < 2 && Math.floor(scare * 5) % 2 === 1;
    if (g.state !== 'eyes') {
        ctx.fillStyle = g.scared ? (ending ? '#e8ecff' : '#3850e0') : g.color;
        ctx.beginPath();
        ctx.arc(0, -1, 12.5, Math.PI, 0);
        const wave = Math.floor(clock * 7) % 2;
        ctx.lineTo(12.5, 13);
        for (let i = 1; i <= 6; i++) ctx.lineTo(12.5 - i * 25 / 6, (i + wave) % 2 ? 9 : 13);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.beginPath();
        ctx.ellipse(-5, -7, 4, 2.6, -0.6, 0, Math.PI * 2);
        ctx.fill();
    }
    if (g.scared) {
        ctx.fillStyle = ctx.strokeStyle = ending ? '#ff5d6c' : '#ffd9c0';
        ctx.fillRect(-6, -5, 4, 4);
        ctx.fillRect(2, -5, 4, 4);
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (let i = 0; i <= 6; i++) ctx.lineTo(-7.5 + i * 2.5, i % 2 ? 3 : 6);
        ctx.stroke();
    } else {
        const look = g.dir || DIRS.ArrowLeft;
        for (const side of [-1, 1]) {
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.ellipse(side * 5 + look.x * 1.5, -3 + look.y * 1.5, 3.8, 4.8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#1b2b8f';
            ctx.beginPath();
            ctx.arc(side * 5 + look.x * 3.4, -3 + look.y * 4, 2.1, 0, Math.PI * 2);
            ctx.fill();
        }
    }
    if (frozen > 0 && g.state !== 'eyes' && (frozen > 1.2 || Math.floor(frozen * 8) % 2)) {
        ctx.fillStyle = 'rgba(165, 232, 255, 0.5)';
        ctx.strokeStyle = '#dff8ff';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-15, -16, 30, 32, 5);
        ctx.fill();
        ctx.stroke();
    }
    ctx.restore();
}

function drawBonus() {
    ctx.save();
    ctx.translate((BONUS_AT.x + 0.5) * CELL, TOP + (BONUS_AT.y + 0.5) * CELL + Math.sin(clock * 4) * 1.5);
    if (bonus.kind === 'hielo') {
        ctx.strokeStyle = '#b9f2ff';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
            ctx.save();
            ctx.rotate(i * Math.PI / 3);
            ctx.moveTo(0, 0);
            ctx.lineTo(0, -12);
            ctx.moveTo(-3.5, -10);
            ctx.lineTo(0, -6.5);
            ctx.lineTo(3.5, -10);
            ctx.restore();
        }
        ctx.stroke();
    } else {
        ctx.strokeStyle = '#6fcf55';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-5, 4);
        ctx.quadraticCurveTo(-2, -7, 7, -11);
        ctx.quadraticCurveTo(5, -3, 6, 5);
        ctx.stroke();
        for (const [x, y] of [[-5, 6], [6, 7]]) {
            ctx.fillStyle = '#e92f49';
            ctx.beginPath();
            ctx.arc(x, y, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
            ctx.fillRect(x - 3, y - 3, 2, 2);
        }
    }
    ctx.restore();
}

function draw() {
    ctx.fillStyle = '#070b1c';
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
    if (won > 0 && Math.floor(won * 6) % 2) ctx.globalAlpha = 0.45;
    ctx.drawImage(maze, 0, TOP, COLS * CELL, ROWS * CELL);
    ctx.globalAlpha = 1;
    dots.forEach((dot, key) => {
        const [x, y] = key.split(',').map(Number);
        ctx.fillStyle = dot === 'o' ? '#fff3c4' : '#f3c9a5';
        ctx.beginPath();
        ctx.arc((x + 0.5) * CELL, TOP + (y + 0.5) * CELL, dot === 'o' ? 7.5 + Math.sin(clock * 6) * 1.5 : 2.6, 0, Math.PI * 2);
        ctx.fill();
    });
    if (bonus) drawBonus();
    if (dying <= 0 && !gameOver && won <= 0) ghosts.forEach(drawGhost);

    if (!gameOver) {
        const p = place(player);
        ctx.save();
        ctx.translate((p.x + 0.5) * CELL, TOP + (p.y + 0.5) * CELL);
        const bite = dying > 0 ? 0.3 + (1.3 - dying) / 1.3 * (Math.PI - 0.32) : player.dir ? 0.08 + Math.abs(Math.sin(clock * 13)) * 0.7 : 0.35;
        drawCoco(12.5, player.face, bite);
        ctx.restore();
    }
    // Lo que asoma por el túnel queda detrás del marco.
    drawHud(() => drawCoco(10, DIRS.ArrowRight, 0.5));
    if (ready > 0) drawBanner('¡PREPARADOS!', TOP + 11.5 * CELL + 10);
}

startArcade({
    name: 'comecocos',
    width: COLS * CELL,
    height: TOP + ROWS * CELL + 6,
    hint: 'Flechas: mover  ·  P: pausa',
    reset() {
        bonusCount = 0;
        startLevel();
    },
    step,
    draw,
    press(key) {
        const dir = DIRS[WASD[key] || key];
        if (dir) wanted = dir;
    },
});
