const W = 640;
const H = 700;
const TOP = 56;
const BRICK_W = 58;
const BRICK_H = 24;
const BRICK_COLS = 10;
const LEFT = (W - BRICK_COLS * 62) / 2 + 2;
const PADDLE_Y = 640;
const RADIUS = 8;
const COLORS = { r: '#ff5d6c', o: '#ff9a4a', y: '#ffd93d', g: '#6fdc5a', c: '#45dfe0', b: '#6f8cff', p: '#c17bff' };
// Cada letra es un color. m = metal (dos golpes), x = explosivo, . = hueco.
const LEVELS = [
    ['rrrrrrrrrr', 'oooooooooo', 'yyyyxxyyyy', 'gggggggggg', 'cccccccccc'],
    ['....bb....', '...bccb...', '..bcggcb..', '.bcgxxgcb.', 'bcgyyyygcb', 'mm..mm..mm'],
    ['p.p.p.p.p.', '.b.b.b.b.b', 'c.c.x.c.c.', '.g.x.g.g.g', 'y.y.y.y.y.', '.o.o.o.o.o'],
    ['mrrrrrrrrm', 'mrxrrrrxrm', 'moooooooom', 'myyyyyyyym', 'm..gggg..m', 'mm......mm'],
    ['..r....r..', '...r..r...', '..rrrrrr..', '.rrmrrmrr.', 'rrrrxxrrrr', 'r.rrrrrr.r', 'r.r....r.r'],
];
const POWERS = {
    ancha: { icon: '↔', color: '#6fdc5a', text: 'Pala ancha' },
    bolas: { icon: '3', color: '#45dfe0', text: 'Tres bolas' },
    fuego: { icon: '✦', color: '#ff8a3a', text: 'Bola de fuego' },
    lenta: { icon: '~', color: '#c17bff', text: 'Más despacio' },
    vida: { icon: '+', color: '#ff5d6c', text: '+1 vida' },
};

const paddle = { x: W / 2, width: 104 };
let bricks = [];
let balls = [];
let drops = [];
let wide = 0;
let fire = 0;
let slow = 0;
let combo = 0;
let shake = 0;
let pointerX = null;
// Segundos sin tocar un ladrillo: si son muchos, la bola se desvía un poco al rebotar.
let idle = 0;

function buildLevel() {
    bricks = [];
    LEVELS[(level - 1) % LEVELS.length].forEach((row, y) => [...row].forEach((kind, x) => {
        if (kind !== '.') bricks.push({ x: LEFT + x * 62, y: 92 + y * 28, col: x, row: y, kind, hits: kind === 'm' ? 2 : 1, flash: 0 });
    }));
    drops = [];
    serve();
}

function serve() {
    wide = fire = slow = combo = 0;
    paddle.width = 104;
    balls = [{ x: paddle.x, y: PADDLE_Y - RADIUS - 1, vx: 0, vy: 0, stuck: true, trail: [] }];
}

function speed() {
    return Math.min(560, 345 + level * 22) * (slow > 0 ? 0.65 : 1);
}

function launch() {
    balls.forEach(ball => {
        if (!ball.stuck) return;
        ball.stuck = false;
        const angle = -Math.PI / 2 + (Math.random() - 0.5) * 0.7;
        ball.vx = Math.cos(angle);
        ball.vy = Math.sin(angle);
        tone(520, 0.08, { to: 780 });
    });
}

function hitBrick(brick, burning) {
    idle = 0;
    brick.hits -= burning ? 2 : 1;
    brick.flash = 0.12;
    if (brick.hits > 0) {
        tone(900, 0.07, { type: 'triangle', volume: 0.1 });
        return;
    }
    const index = bricks.indexOf(brick);
    if (index < 0) return;
    bricks.splice(index, 1);
    combo += 1;
    addScore(10 + Math.min(combo, 10) * 2);
    const x = brick.x + BRICK_W / 2;
    const y = brick.y + BRICK_H / 2;
    burst(x, y, COLORS[brick.kind] || (brick.kind === 'x' ? '#ff8a3a' : '#c6d0ea'), 9);
    tone(300 + Math.min(combo, 14) * 45, 0.08);
    if (brick.kind === 'x') {
        // Se lleva por delante los ladrillos de alrededor.
        boom(0.45, 0.22, 700);
        burst(x, y, '#ffd93d', 24, 260);
        shake = 0.25;
        bricks.filter(b => Math.abs(b.col - brick.col) <= 1 && Math.abs(b.row - brick.row) <= 1).forEach(b => hitBrick(b, true));
    } else if (Math.random() < 0.16) {
        const roll = Math.random();
        const kind = roll < 0.3 ? 'ancha' : roll < 0.56 ? 'bolas' : roll < 0.76 ? 'fuego' : roll < 0.93 ? 'lenta' : 'vida';
        drops.push({ x, y, kind });
    }
}

function takePower(kind) {
    if (kind === 'ancha') wide = 15;
    if (kind === 'fuego') fire = 7;
    if (kind === 'lenta') slow = 10;
    if (kind === 'vida') lives += 1;
    if (kind === 'bolas') {
        balls.filter(b => !b.stuck).slice(0, 4).forEach(ball => {
            for (const turn of [-0.45, 0.45]) {
                const angle = Math.atan2(ball.vy, ball.vx) + turn;
                balls.push({ x: ball.x, y: ball.y, vx: Math.cos(angle), vy: Math.sin(angle), stuck: false, trail: [] });
            }
        });
    }
    addScore(25);
    pop(POWERS[kind].text, paddle.x, PADDLE_Y - 20, POWERS[kind].color);
    tune([523, 784], 0.07);
}

function moveBall(ball, delta) {
    if (ball.stuck) {
        ball.x = paddle.x;
        ball.y = PADDLE_Y - RADIUS - 1;
        return;
    }
    // Nunca casi horizontal: se quedaría rebotando de lado a lado.
    if (Math.abs(ball.vy) < 0.22) ball.vy = 0.22 * (ball.vy < 0 ? -1 : 1);
    const length = Math.hypot(ball.vx, ball.vy);
    ball.vx /= length;
    ball.vy /= length;
    ball.x += ball.vx * speed() * delta;
    ball.y += ball.vy * speed() * delta;

    if (ball.x < RADIUS || ball.x > W - RADIUS) {
        ball.vx = Math.abs(ball.vx) * (ball.x < RADIUS ? 1 : -1);
        ball.x = Math.min(W - RADIUS, Math.max(RADIUS, ball.x));
        if (idle > 9) ball.vy += (Math.random() - 0.5) * 0.8;
        tone(240, 0.04, { volume: 0.04 });
    }
    if (ball.y < TOP + RADIUS) {
        ball.vy = Math.abs(ball.vy);
        ball.y = TOP + RADIUS;
        tone(240, 0.04, { volume: 0.04 });
    }

    const reach = paddle.width / 2 + RADIUS;
    if (ball.vy > 0 && ball.y > PADDLE_Y - RADIUS && ball.y < PADDLE_Y + 12 && Math.abs(ball.x - paddle.x) < reach) {
        // Según dónde dé en la pala, sale hacia un lado u otro.
        let angle = -Math.PI / 2 + (ball.x - paddle.x) / reach * 1.05;
        if (idle > 15) {
            // Cuando se resisten los últimos, la pala echa una mano y apunta a uno.
            const goal = bricks[Math.floor(Math.random() * bricks.length)];
            angle = Math.atan2(goal.y - ball.y, goal.x + BRICK_W / 2 - ball.x);
        }
        ball.vx = Math.cos(angle);
        ball.vy = Math.sin(angle);
        ball.y = PADDLE_Y - RADIUS;
        combo = 0;
        tone(200, 0.08, { to: 320, volume: 0.08 });
    }

    for (const brick of bricks) {
        const nearX = Math.max(brick.x, Math.min(ball.x, brick.x + BRICK_W));
        const nearY = Math.max(brick.y, Math.min(ball.y, brick.y + BRICK_H));
        const dx = ball.x - nearX;
        const dy = ball.y - nearY;
        if (dx * dx + dy * dy > RADIUS * RADIUS) continue;
        if (fire <= 0) {
            const overX = BRICK_W / 2 + RADIUS - Math.abs(ball.x - brick.x - BRICK_W / 2);
            const overY = BRICK_H / 2 + RADIUS - Math.abs(ball.y - brick.y - BRICK_H / 2);
            if (overX < overY) {
                ball.vx = Math.abs(ball.vx) * (ball.x < brick.x + BRICK_W / 2 ? -1 : 1);
                ball.x += Math.sign(ball.vx) * overX;
            } else {
                ball.vy = Math.abs(ball.vy) * (ball.y < brick.y + BRICK_H / 2 ? -1 : 1);
                ball.y += Math.sign(ball.vy) * overY;
            }
        }
        hitBrick(brick, fire > 0);
        break;
    }
}

function step(delta) {
    wide = Math.max(0, wide - delta);
    fire = Math.max(0, fire - delta);
    slow = Math.max(0, slow - delta);
    shake = Math.max(0, shake - delta);
    idle = balls.some(b => b.stuck) ? 0 : idle + delta;
    bricks.forEach(b => { b.flash = Math.max(0, b.flash - delta); });

    paddle.width += ((wide > 0 ? 164 : 104) - paddle.width) * Math.min(1, delta * 10);
    const side = (held.ArrowRight || held.d ? 1 : 0) - (held.ArrowLeft || held.a ? 1 : 0);
    if (side) {
        pointerX = null;
        paddle.x += side * 560 * delta;
    } else if (pointerX !== null) {
        paddle.x += Math.max(-1600 * delta, Math.min(1600 * delta, pointerX - paddle.x));
    }
    paddle.x = Math.min(W - paddle.width / 2, Math.max(paddle.width / 2, paddle.x));

    balls.forEach(ball => moveBall(ball, delta));
    balls = balls.filter(ball => ball.y < H + 20);

    for (let i = drops.length - 1; i >= 0; i--) {
        const drop = drops[i];
        drop.y += 150 * delta;
        if (Math.abs(drop.y - PADDLE_Y - 6) < 18 && Math.abs(drop.x - paddle.x) < paddle.width / 2 + 16) {
            drops.splice(i, 1);
            takePower(drop.kind);
        } else if (drop.y > H + 20) {
            drops.splice(i, 1);
        }
    }

    if (!bricks.length) {
        level += 1;
        addScore(100);
        tune([523, 659, 784, 1047]);
        buildLevel();
        pop(`Nivel ${level}`, W / 2, H / 2);
    } else if (!balls.length) {
        drops = [];
        boom(0.3, 0.12, 400);
        if (!loseLife()) serve();
    }
}

// ---- Dibujo ----
const background = makeCanvas(W, H, c => {
    const sky = c.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1b1038');
    sky.addColorStop(1, '#0a0f26');
    c.fillStyle = sky;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = 'rgba(140, 150, 255, 0.07)';
    c.lineWidth = 1;
    c.beginPath();
    for (let x = 0; x <= W; x += 32) {
        c.moveTo(x, TOP);
        c.lineTo(x, H);
    }
    for (let y = TOP; y <= H; y += 32) {
        c.moveTo(0, y);
        c.lineTo(W, y);
    }
    c.stroke();
    c.fillStyle = 'rgba(6, 8, 24, 0.75)';
    c.fillRect(0, 0, W, TOP);
    c.fillStyle = '#3d4a8f';
    c.fillRect(0, TOP - 3, W, 3);
});

function brickImage(color, paint) {
    return makeCanvas(BRICK_W, BRICK_H, c => {
        c.fillStyle = color;
        c.beginPath();
        c.roundRect(0, 0, BRICK_W, BRICK_H, 5);
        c.fill();
        c.save();
        c.clip();
        c.fillStyle = 'rgba(255, 255, 255, 0.32)';
        c.fillRect(0, 0, BRICK_W, 4);
        c.fillRect(0, 0, 3, BRICK_H);
        c.fillStyle = 'rgba(0, 0, 0, 0.28)';
        c.fillRect(0, BRICK_H - 5, BRICK_W, 5);
        paint?.(c);
        c.restore();
    });
}

const images = Object.fromEntries(Object.entries(COLORS).map(([kind, color]) => [kind, brickImage(color)]));
const rivets = c => {
    c.fillStyle = '#566084';
    for (const x of [8, BRICK_W - 8]) {
        c.beginPath();
        c.arc(x, BRICK_H / 2, 2.6, 0, Math.PI * 2);
        c.fill();
    }
};
images.m = brickImage('#a9b4d0', rivets);
images.roto = brickImage('#8590ae', c => {
    rivets(c);
    c.strokeStyle = '#3a4260';
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(22, 0);
    c.lineTo(29, 9);
    c.lineTo(24, 14);
    c.lineTo(35, BRICK_H);
    c.moveTo(29, 9);
    c.lineTo(40, 6);
    c.stroke();
});
images.x = brickImage('#3a2030', c => {
    c.fillStyle = '#ff8a3a';
    for (let x = -20; x < BRICK_W; x += 20) {
        c.beginPath();
        c.moveTo(x, BRICK_H);
        c.lineTo(x + 14, 0);
        c.lineTo(x + 24, 0);
        c.lineTo(x + 10, BRICK_H);
        c.fill();
    }
});

function drawBall(x, y, radius = RADIUS) {
    const skin = ctx.createRadialGradient(x - radius * 0.35, y - radius * 0.4, 1, x, y, radius);
    skin.addColorStop(0, '#fff');
    skin.addColorStop(1, fire > 0 ? '#ff7a2a' : '#a8c4ff');
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
}

function draw() {
    ctx.save();
    if (shake > 0) ctx.translate((Math.random() - 0.5) * shake * 26, (Math.random() - 0.5) * shake * 26);
    ctx.drawImage(background, 0, 0, W, H);
    bricks.forEach(b => {
        ctx.drawImage(images[b.kind === 'm' && b.hits < 2 ? 'roto' : b.kind], b.x, b.y, BRICK_W, BRICK_H);
        if (b.flash > 0) {
            ctx.fillStyle = `rgba(255, 255, 255, ${b.flash * 6})`;
            ctx.fillRect(b.x, b.y, BRICK_W, BRICK_H);
        }
    });

    balls.forEach(ball => {
        if (!paused && !gameOver) {
            ball.trail.push([ball.x, ball.y]);
            if (ball.trail.length > 9) ball.trail.shift();
        }
        ball.trail.forEach(([x, y], i) => {
            ctx.globalAlpha = i / ball.trail.length * 0.35;
            ctx.fillStyle = fire > 0 ? '#ff7a2a' : '#8fb0ff';
            ctx.beginPath();
            ctx.arc(x, y, RADIUS * (0.4 + i / ball.trail.length * 0.6), 0, Math.PI * 2);
            ctx.fill();
        });
        ctx.globalAlpha = 1;
        drawBall(ball.x, ball.y);
    });

    drops.forEach(drop => {
        const power = POWERS[drop.kind];
        ctx.fillStyle = power.color;
        ctx.beginPath();
        ctx.roundRect(drop.x - 18, drop.y - 11, 36, 22, 11);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.4)';
        ctx.fillRect(drop.x - 10, drop.y - 8, 20, 3);
        ctx.fillStyle = '#10183a';
        ctx.font = 'bold 17px Arial';
        ctx.textAlign = 'center';
        ctx.fillText(power.icon, drop.x, drop.y + 6);
        ctx.textAlign = 'left';
    });

    const left = paddle.x - paddle.width / 2;
    const metal = ctx.createLinearGradient(0, PADDLE_Y, 0, PADDLE_Y + 16);
    metal.addColorStop(0, '#f3f6ff');
    metal.addColorStop(0.5, '#9fb2e6');
    metal.addColorStop(1, '#5a6bab');
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.roundRect(left, PADDLE_Y, paddle.width, 16, 8);
    ctx.fill();
    ctx.fillStyle = wide > 0 && (wide > 3 || Math.floor(wide * 6) % 2) ? '#6fdc5a' : '#ff5d6c';
    ctx.beginPath();
    ctx.roundRect(left, PADDLE_Y, 18, 16, 8);
    ctx.roundRect(left + paddle.width - 18, PADDLE_Y, 18, 16, 8);
    ctx.fill();
    ctx.restore();

    drawHud(() => drawBall(0, 0, 9));
    if (!gameOver && balls.some(b => b.stuck)) drawBanner(window.TACTIL ? 'Toca Lanzar' : 'Espacio o clic para lanzar', 470);
}

startArcade({
    name: 'breakout',
    width: W,
    height: H,
    hint: 'Flechas o ratón: mover la pala  ·  P: pausa',
    reset() {
        paddle.x = W / 2;
        pointerX = null;
        buildLevel();
    },
    step,
    draw,
    press(key) {
        if (key === ' ' || key === 'ArrowUp') launch();
    },
});

// La pala también sigue al ratón o al dedo.
const follow = event => {
    const box = canvas.getBoundingClientRect();
    pointerX = (event.clientX - box.left) / box.width * W;
};
window.addEventListener('pointermove', event => { if (event.pointerType === 'mouse' || event.target === canvas) follow(event); });
canvas.addEventListener('pointerdown', event => {
    follow(event);
    // Con el dedo se lanza al soltar, para poder apuntar antes.
    if (event.pointerType === 'mouse' && !paused && !gameOver) launch();
});
canvas.addEventListener('pointerup', event => { if (event.pointerType !== 'mouse' && !paused && !gameOver) launch(); });
