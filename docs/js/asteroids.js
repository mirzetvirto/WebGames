const SIZE = 700;
// Radio, velocidad y puntos de las rocas: pequeña, mediana y grande.
const ROCKS = [null, { radius: 15, speed: 105, points: 100 }, { radius: 28, speed: 75, points: 50 }, { radius: 50, speed: 48, points: 20 }];
// weight: cuánto sale cada mejora respecto a las otras.
const PICKUPS = {
    escudo: { color: '#6fdcff', text: 'Escudo', weight: 24 },
    triple: { color: '#ffd93d', text: 'Disparo triple', weight: 22 },
    rapido: { color: '#ff8a3a', text: 'Disparo rápido', weight: 22 },
    lento: { color: '#c17bff', text: 'Rocas lentas', weight: 15 },
    bomba: { color: '#ff5d6c', text: '¡Bomba!', weight: 11 },
    vida: { color: '#6fdc5a', text: '+1 vida', weight: 6 },
};
// Probabilidad de soltar una mejora al romper una roca pequeña, mediana o grande.
const DROP_CHANCE = [0, 0.22, 0.14, 0.08];

let ship = null;
let rocks = [];
let shots = [];
let enemyShots = [];
let pickups = [];
let ufo = null;
let ufoWait = 20;
let respawn = 0;
let nextWave = 0;
let nextLife = 5000;
let slow = 0;

const wrap = thing => {
    thing.x = (thing.x + SIZE) % SIZE;
    thing.y = (thing.y + SIZE) % SIZE;
};

// Distancia contando que por un borde se sale por el otro.
function apart(a, b) {
    const dx = Math.abs(a.x - b.x);
    const dy = Math.abs(a.y - b.y);
    return Math.hypot(Math.min(dx, SIZE - dx), Math.min(dy, SIZE - dy));
}

function makeRock(size, x, y) {
    const angle = Math.random() * Math.PI * 2;
    const speed = ROCKS[size].speed * (0.7 + Math.random() * 0.6) * (1 + level * 0.06);
    const radius = ROCKS[size].radius;
    const points = Array.from({ length: 9 + size }, (_, i, all = 9 + size) => {
        const at = i / all * Math.PI * 2;
        const reach = radius * (0.82 + Math.random() * 0.3);
        return [Math.cos(at) * reach, Math.sin(at) * reach];
    });
    const craters = Array.from({ length: size }, () => {
        const at = Math.random() * Math.PI * 2;
        return [Math.cos(at) * radius * 0.42, Math.sin(at) * radius * 0.42, radius * (0.12 + Math.random() * 0.12)];
    });
    const box = radius * 2.5;
    const image = makeCanvas(box, box, c => {
        c.translate(box / 2, box / 2);
        const outline = new Path2D();
        points.forEach(([px, py]) => outline.lineTo(px, py));
        outline.closePath();
        const skin = c.createRadialGradient(-radius * 0.4, -radius * 0.5, radius * 0.1, 0, 0, radius * 1.25);
        skin.addColorStop(0, '#b9a99b');
        skin.addColorStop(0.55, '#75675f');
        skin.addColorStop(1, '#332c33');
        c.fillStyle = skin;
        c.fill(outline);
        c.lineWidth = 2;
        c.strokeStyle = '#d8c8b6';
        c.lineJoin = 'round';
        c.stroke(outline);
        for (const [cx, cy, cr] of craters) {
            c.fillStyle = 'rgba(25, 20, 28, 0.5)';
            c.beginPath();
            c.arc(cx, cy, cr, 0, Math.PI * 2);
            c.fill();
            c.strokeStyle = 'rgba(230, 215, 200, 0.35)';
            c.lineWidth = 1.5;
            c.beginPath();
            c.arc(cx, cy, cr, 0.2, 1.9);
            c.stroke();
        }
    });
    return { size, x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, radius, turn: 0, spin: (Math.random() - 0.5) * 1.6, image, box };
}

function wave() {
    for (let i = 0; i < Math.min(9, 3 + level); i++) {
        let x;
        let y;
        // Siempre lejos de la nave.
        do {
            x = Math.random() * SIZE;
            y = Math.random() * SIZE;
        } while (apart({ x, y }, ship || { x: SIZE / 2, y: SIZE / 2 }) < 190);
        rocks.push(makeRock(3, x, y));
    }
}

function newShip() {
    ship = { x: SIZE / 2, y: SIZE / 2, vx: 0, vy: 0, angle: -Math.PI / 2, safe: 2.5, shield: 0, triple: 0, rapid: 0, wait: 0, thrust: false };
}

function shoot() {
    if (!ship || ship.wait > 0 || shots.length > 36) return;
    ship.wait = ship.rapid > 0 ? 0.09 : 0.19;
    for (const turn of ship.triple > 0 ? [-0.2, 0, 0.2] : [0]) {
        const x = Math.cos(ship.angle + turn);
        const y = Math.sin(ship.angle + turn);
        shots.push({ x: ship.x + x * 16, y: ship.y + y * 16, vx: x * 520 + ship.vx * 0.4, vy: y * 520 + ship.vy * 0.4, life: 0.95 });
    }
    tone(880, 0.12, { to: 220, volume: 0.05 });
}

function gain(points, x, y) {
    addScore(points);
    pop(`+${points}`, x, y);
    if (score >= nextLife) {
        nextLife += 5000;
        lives += 1;
        pop('+1 vida', SIZE / 2, SIZE / 2, '#6fdc5a');
        tune([523, 659, 784], 0.08);
    }
}

function dropPickup(x, y) {
    if (pickups.length >= 4) return;
    const kinds = Object.keys(PICKUPS);
    let roll = Math.random() * kinds.reduce((sum, kind) => sum + PICKUPS[kind].weight, 0);
    const kind = kinds.find(name => (roll -= PICKUPS[name].weight) < 0) || 'escudo';
    pickups.push({ x, y, vx: (Math.random() - 0.5) * 50, vy: (Math.random() - 0.5) * 50, kind, left: 11 });
}

function breakUfo() {
    burst(ufo.x, ufo.y, '#8dff9a', 30, 220);
    boom(0.5, 0.2, 1100);
    gain(300, ufo.x, ufo.y);
    dropPickup(Math.min(SIZE - 20, Math.max(20, ufo.x)), ufo.y);
    ufo = null;
}

function takePickup(kind) {
    if (kind === 'escudo') ship.shield = 1;
    if (kind === 'triple') ship.triple = 12;
    if (kind === 'rapido') ship.rapid = 12;
    if (kind === 'lento') slow = 8;
    if (kind === 'vida') lives += 1;
    if (kind === 'bomba') {
        // Rompe a la vez todas las rocas que hay ahora, y el platillo.
        enemyShots = [];
        [...rocks].forEach(rock => breakRock(rock));
        if (ufo) breakUfo();
        ship.safe = Math.max(ship.safe, 1.2);
        boom(0.8, 0.3, 600);
    }
}

function breakRock(rock, byPlayer = true) {
    rocks.splice(rocks.indexOf(rock), 1);
    burst(rock.x, rock.y, '#c9b8a6', 6 + rock.size * 5, 80 + rock.size * 40);
    boom(0.15 + rock.size * 0.12, 0.1 + rock.size * 0.04, 1500 - rock.size * 380);
    if (byPlayer) gain(ROCKS[rock.size].points, rock.x, rock.y);
    if (byPlayer && Math.random() < DROP_CHANCE[rock.size]) dropPickup(rock.x, rock.y);
    if (rock.size > 1) {
        rocks.push(makeRock(rock.size - 1, rock.x, rock.y), makeRock(rock.size - 1, rock.x, rock.y));
    }
}

// Devuelve si de verdad ha explotado la nave.
function crash() {
    if (!ship || ship.safe > 0) return false;
    if (ship.shield > 0) {
        ship.shield = 0;
        ship.safe = 1.2;
        pop('Escudo roto', ship.x, ship.y - 20, '#6fdcff');
        tone(500, 0.3, { to: 120, type: 'triangle', volume: 0.12 });
        return false;
    }
    burst(ship.x, ship.y, '#ffb347', 30, 240);
    burst(ship.x, ship.y, '#dfe8ff', 14, 150);
    boom(0.7, 0.26, 700);
    ship = null;
    respawn = 1.8;
    return true;
}

function stepShip(delta) {
    if (!ship) {
        respawn -= delta;
        if (respawn > 0) return;
        if (!loseLife()) newShip();
        return;
    }
    ship.wait -= delta;
    ship.safe = Math.max(0, ship.safe - delta);
    ship.triple = Math.max(0, ship.triple - delta);
    ship.rapid = Math.max(0, ship.rapid - delta);
    const side = (held.ArrowRight || held.d ? 1 : 0) - (held.ArrowLeft || held.a ? 1 : 0);
    ship.angle += side * 4.3 * delta;
    ship.thrust = Boolean(held.ArrowUp || held.w);
    if (ship.thrust) {
        ship.vx += Math.cos(ship.angle) * 330 * delta;
        ship.vy += Math.sin(ship.angle) * 330 * delta;
        if (Math.random() < delta * 14) boom(0.12, 0.05, 260);
    }
    const drag = Math.exp(-0.65 * delta);
    ship.vx *= drag;
    ship.vy *= drag;
    ship.x += ship.vx * delta;
    ship.y += ship.vy * delta;
    wrap(ship);
    if (held[' ']) shoot();
}

function stepUfo(delta) {
    if (!ufo) {
        ufoWait -= delta;
        if (ufoWait > 0) return;
        const right = Math.random() < 0.5;
        ufo = { x: right ? -30 : SIZE + 30, y: 110 + Math.random() * (SIZE - 220), dir: right ? 1 : -1, shot: 1.2, hum: 0, base: 0 };
        ufo.base = ufo.y;
        ufoWait = Math.max(11, 24 - level * 1.5);
        return;
    }
    ufo.x += ufo.dir * (85 + level * 5) * delta;
    ufo.y = ufo.base + Math.sin(ufo.x / 55) * 38;
    ufo.hum -= delta;
    if (ufo.hum <= 0) {
        ufo.hum = 0.36;
        tone(330, 0.17, { to: 470, type: 'triangle', volume: 0.05 });
    }
    ufo.shot -= delta;
    if (ufo.shot <= 0 && ship) {
        ufo.shot = Math.max(0.9, 1.9 - level * 0.1);
        // Apunta con un poco de error, menos en cada nivel.
        const angle = Math.atan2(ship.y - ufo.y, ship.x - ufo.x) + (Math.random() - 0.5) * Math.max(0.15, 0.75 - level * 0.07);
        enemyShots.push({ x: ufo.x, y: ufo.y, vx: Math.cos(angle) * 230, vy: Math.sin(angle) * 230, life: 2.3 });
        tone(260, 0.18, { to: 700, type: 'sawtooth', volume: 0.05 });
    }
    if (ufo.x < -40 || ufo.x > SIZE + 40) ufo = null;
}

function step(delta) {
    stepShip(delta);
    if (gameOver) return;
    stepUfo(delta);
    slow = Math.max(0, slow - delta);
    const pace = delta * (slow > 0 ? 0.35 : 1);
    for (const rock of rocks) {
        rock.x += rock.vx * pace;
        rock.y += rock.vy * pace;
        rock.turn += rock.spin * pace;
        wrap(rock);
    }
    for (const list of [shots, enemyShots]) {
        for (let i = list.length - 1; i >= 0; i--) {
            const shot = list[i];
            shot.x += shot.vx * delta;
            shot.y += shot.vy * delta;
            wrap(shot);
            shot.life -= delta;
            if (shot.life <= 0) list.splice(i, 1);
        }
    }
    for (let i = shots.length - 1; i >= 0; i--) {
        const rock = rocks.find(r => apart(r, shots[i]) < r.radius + 2);
        if (rock) {
            breakRock(rock);
        } else if (ufo && Math.hypot(ufo.x - shots[i].x, ufo.y - shots[i].y) < 22) {
            breakUfo();
        } else {
            continue;
        }
        shots.splice(i, 1);
    }
    if (ship) {
        const rock = rocks.find(r => apart(r, ship) < r.radius * 0.88 + 9);
        if (rock && ship.safe <= 0) {
            breakRock(rock, false);
            crash();
        }
    }
    if (ship) {
        const hit = enemyShots.findIndex(s => apart(s, ship) < 12);
        if (hit >= 0) {
            enemyShots.splice(hit, 1);
            crash();
        } else if (ufo && Math.hypot(ufo.x - ship.x, ufo.y - ship.y) < 28) {
            crash();
        }
    }
    for (let i = pickups.length - 1; i >= 0; i--) {
        const p = pickups[i];
        p.x += p.vx * delta;
        p.y += p.vy * delta;
        wrap(p);
        p.left -= delta;
        if (ship && apart(p, ship) < 27) {
            pickups.splice(i, 1);
            takePickup(p.kind);
            pop(PICKUPS[p.kind].text, p.x, p.y - 16, PICKUPS[p.kind].color);
            tune([523, 784], 0.07);
        } else if (p.left <= 0) pickups.splice(i, 1);
    }
    if (!rocks.length) {
        nextWave += delta;
        if (nextWave > 1.5) {
            nextWave = 0;
            level += 1;
            wave();
            pop(`Nivel ${level}`, SIZE / 2, SIZE / 2 - 60);
        }
    }
}

// ---- Dibujo ----
const space = makeCanvas(SIZE, SIZE, c => {
    c.fillStyle = '#05060f';
    c.fillRect(0, 0, SIZE, SIZE);
    for (const [x, y, radius, color] of [[170, 520, 330, 'rgba(120, 60, 170, 0.22)'], [560, 190, 300, 'rgba(30, 120, 160, 0.2)'], [420, 610, 220, 'rgba(190, 80, 90, 0.12)']]) {
        const cloud = c.createRadialGradient(x, y, 0, x, y, radius);
        cloud.addColorStop(0, color);
        cloud.addColorStop(1, 'rgba(0, 0, 0, 0)');
        c.fillStyle = cloud;
        c.fillRect(0, 0, SIZE, SIZE);
    }
    for (let i = 0; i < 190; i++) {
        c.fillStyle = `rgba(${Math.random() < 0.2 ? '255, 220, 180' : '215, 228, 255'}, ${0.25 + Math.random() * 0.6})`;
        const size = Math.random() < 0.08 ? 2.4 : 1.2;
        c.fillRect(Math.random() * SIZE, Math.random() * SIZE, size, size);
    }
});

function drawHull() {
    const hull = ctx.createLinearGradient(0, -11, 0, 11);
    hull.addColorStop(0, '#f4f7ff');
    hull.addColorStop(0.5, '#a9bbe8');
    hull.addColorStop(1, '#5d6ea8');
    ctx.fillStyle = hull;
    ctx.strokeStyle = '#1a2247';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(18, 0);
    ctx.lineTo(-12, 12);
    ctx.lineTo(-6, 0);
    ctx.lineTo(-12, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ff5d6c';
    ctx.beginPath();
    ctx.moveTo(-12, 12);
    ctx.lineTo(-1, 7.6);
    ctx.lineTo(-7.5, 2.5);
    ctx.moveTo(-12, -12);
    ctx.lineTo(-1, -7.6);
    ctx.lineTo(-7.5, -2.5);
    ctx.fill();
    ctx.fillStyle = '#4fd4ff';
    ctx.beginPath();
    ctx.ellipse(5, 0, 5, 2.8, 0, 0, Math.PI * 2);
    ctx.fill();
}

// Lo que está en un borde se ve también por el otro lado.
function around(thing, reach, paint) {
    for (const dx of [-SIZE, 0, SIZE]) {
        for (const dy of [-SIZE, 0, SIZE]) {
            const x = thing.x + dx;
            const y = thing.y + dy;
            if (x < -reach || x > SIZE + reach || y < -reach || y > SIZE + reach) continue;
            ctx.save();
            ctx.translate(x, y);
            paint();
            ctx.restore();
        }
    }
}

function drawShip() {
    if (ship.safe > 0 && ship.shield <= 0 && Math.floor(ship.safe * 9) % 2) ctx.globalAlpha = 0.3;
    ctx.save();
    ctx.rotate(ship.angle);
    if (ship.thrust && !paused) {
        const flame = 15 + Math.random() * 12;
        for (const [color, size] of [['#ff7a2a', 1], ['#ffe27a', 0.55]]) {
            ctx.fillStyle = color;
            ctx.beginPath();
            ctx.moveTo(-8, 5.5 * size);
            ctx.lineTo(-8 - flame * size, 0);
            ctx.lineTo(-8, -5.5 * size);
            ctx.fill();
        }
    }
    drawHull();
    ctx.restore();
    ctx.globalAlpha = 1;
    if (ship.shield > 0) {
        ctx.strokeStyle = '#6fdcff';
        ctx.fillStyle = 'rgba(111, 220, 255, 0.12)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 24 + Math.sin(clock * 5), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }
}

function drawUfo() {
    ctx.save();
    ctx.translate(ufo.x, ufo.y);
    ctx.fillStyle = 'rgba(160, 240, 255, 0.75)';
    ctx.beginPath();
    ctx.arc(0, -4, 11, Math.PI, 0);
    ctx.fill();
    ctx.fillStyle = '#5fce4a';
    ctx.beginPath();
    ctx.arc(0, -6, 4.5, 0, Math.PI * 2);
    ctx.fill();
    const metal = ctx.createLinearGradient(0, -8, 0, 10);
    metal.addColorStop(0, '#e6ecff');
    metal.addColorStop(1, '#6a5fa8');
    ctx.fillStyle = metal;
    ctx.beginPath();
    ctx.ellipse(0, 1, 24, 8, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = -2; i <= 2; i++) {
        ctx.fillStyle = (i + Math.floor(clock * 8)) % 2 ? '#ffd93d' : '#ff5d6c';
        ctx.beginPath();
        ctx.arc(i * 8, 2 - Math.abs(i) * 0.6, 2, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

function drawPickup(p) {
    if (p.left < 3 && Math.floor(p.left * 6) % 2) return;
    ctx.strokeStyle = ctx.fillStyle = PICKUPS[p.kind].color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14 + Math.sin(clock * 5), 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    if (p.kind === 'escudo') {
        ctx.moveTo(0, -8);
        ctx.lineTo(7, -5);
        ctx.quadraticCurveTo(7, 5, 0, 9);
        ctx.quadraticCurveTo(-7, 5, -7, -5);
        ctx.closePath();
        ctx.fill();
    } else if (p.kind === 'rapido') {
        ctx.moveTo(2, -9);
        ctx.lineTo(-6, 2);
        ctx.lineTo(-1, 2);
        ctx.lineTo(-2, 9);
        ctx.lineTo(6, -2);
        ctx.lineTo(1, -2);
        ctx.closePath();
        ctx.fill();
    } else if (p.kind === 'lento') {
        ctx.arc(0, 0, 7, 0, Math.PI * 2);
        ctx.moveTo(0, -4);
        ctx.lineTo(0, 0);
        ctx.lineTo(3, 2);
        ctx.stroke();
    } else if (p.kind === 'bomba') {
        ctx.arc(-1, 2, 6.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(3, -3);
        ctx.quadraticCurveTo(5, -8, 8, -7);
        ctx.stroke();
    } else if (p.kind === 'vida') {
        ctx.moveTo(0, 8);
        ctx.bezierCurveTo(-13, -1, -6, -10, 0, -4);
        ctx.bezierCurveTo(6, -10, 13, -1, 0, 8);
        ctx.fill();
    } else {
        for (const turn of [-0.5, 0, 0.5]) {
            ctx.moveTo(Math.sin(turn) * 3, 6 - Math.cos(turn) * 3);
            ctx.lineTo(Math.sin(turn) * 14, 6 - Math.cos(turn) * 14);
        }
        ctx.stroke();
    }
}

function draw() {
    ctx.drawImage(space, 0, 0, SIZE, SIZE);
    pickups.forEach(p => around(p, 18, () => drawPickup(p)));
    rocks.forEach(rock => around(rock, rock.box / 2, () => {
        ctx.rotate(rock.turn);
        ctx.drawImage(rock.image, -rock.box / 2, -rock.box / 2, rock.box, rock.box);
    }));
    for (const [list, color] of [[shots, '#8ff7ff'], [enemyShots, '#ff6ad5']]) {
        ctx.lineCap = 'round';
        for (const shot of list) {
            ctx.strokeStyle = color;
            ctx.lineWidth = 3.5;
            ctx.beginPath();
            ctx.moveTo(shot.x, shot.y);
            ctx.lineTo(shot.x - shot.vx * 0.018, shot.y - shot.vy * 0.018);
            ctx.stroke();
        }
        ctx.lineCap = 'butt';
    }
    if (ufo) drawUfo();
    if (ship) around(ship, 30, drawShip);
    drawHud(() => {
        ctx.rotate(-Math.PI / 2);
        ctx.scale(0.75, 0.75);
        drawHull();
    });
    // Lo que le queda a cada mejora.
    const active = [['triple', ship?.triple, 12], ['rapido', ship?.rapid, 12], ['lento', slow, 8]].filter(([, left]) => left > 0);
    active.forEach(([kind, left, total], i) => {
        const y = 70 + i * 24;
        ctx.fillStyle = PICKUPS[kind].color;
        ctx.font = 'bold 13px Arial';
        ctx.fillText(PICKUPS[kind].text, 16, y);
        ctx.fillRect(16, y + 5, 100 * left / total, 4);
    });
}

startArcade({
    name: 'asteroids',
    width: SIZE,
    height: SIZE,
    hint: 'Izquierda y derecha: girar  ·  Arriba: motor  ·  Espacio: disparar  ·  P: pausa',
    reset() {
        rocks = [];
        shots = [];
        enemyShots = [];
        pickups = [];
        ufo = null;
        ufoWait = 15;
        slow = 0;
        nextWave = 0;
        nextLife = 5000;
        newShip();
        wave();
    },
    step,
    draw,
    press(key) {
        if (key === ' ') shoot();
    },
});
