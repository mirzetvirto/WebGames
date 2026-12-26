const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
canvas.width = 640;
canvas.height = 700;

const PLAYER_WIDTH = 50;
const PLAYER_HEIGHT = 18;
const PLAYER_SPEED = 6;
const BULLET_SPEED = 7;
const SHOT_COOLDOWN = 180;
const ALIEN_SIZE = 40;
const ALIEN_ROWS = 4;
const ALIEN_COLS = 8;

// Bombas de los marcianos: el escudo para las amarillas, pero no las moradas.
const PURPLE_CHANCE = 0.2;
const DROP_CHANCE = 0.16;
const DROP_SIZE = 36;
const DROP_SPEED = 2.8;
const POWER_TIME = 10000;
const RAPID_COOLDOWN = 90;
const BLAST_RADIUS = 95;
// `peso`: cuanto más alto, más a menudo cae.
const POWERS = {
    vida: { peso: 10, color: '#ff5470', aviso: '+1 vida' },
    puntos: { peso: 22, color: '#ffd23f', aviso: 'Puntos x2' },
    escudo: { peso: 22, color: '#3fc1ff', aviso: 'Escudo' },
    rapido: { peso: 15, color: '#ff9f1c', aviso: 'Disparo rápido', arma: true },
    doble: { peso: 15, color: '#5be37d', aviso: 'Disparo doble', arma: true },
    explosivo: { peso: 15, color: '#ff6b2c', aviso: 'Disparo explosivo', arma: true },
};

const player = { x: canvas.width / 2 - PLAYER_WIDTH / 2, y: canvas.height - 80, lives: 5 };
const bullets = [];
const enemyBullets = [];
const aliens = [];
const drops = [];
const blasts = [];
const notices = [];
// Milisegundos que le quedan a cada potenciador activo.
const active = {};
let alienDirection = 1;
let alienSpeed = 0.8;
let score = 0;
let gameOver = false;
let lastTime = 0;
const STEP = 1000 / 60;
let pending = 0;
let lastShotTime = 0;
let spaceHeld = false;
const keys = {};

const backgroundMusic = new Audio('audio/musica_aliens1.mp3');
backgroundMusic.loop = true;
backgroundMusic.volume = 0.4;
backgroundMusic.load();

const tryPlayMusic = () => {
    backgroundMusic.play().catch(() => {
        // autoplay blocked until a user gesture occurs
    });
};

tryPlayMusic();
window.addEventListener('keydown', tryPlayMusic, { once: true });
window.addEventListener('click', tryPlayMusic, { once: true });

function setupAliens() {
    aliens.length = 0;
    const offsetX = 60;
    const offsetY = 80;
    const gapX = 70;
    const gapY = 60;
    for (let row = 0; row < ALIEN_ROWS; row++) {
        for (let col = 0; col < ALIEN_COLS; col++) {
            aliens.push({ x: offsetX + col * gapX, y: offsetY + row * gapY, row, alive: true });
        }
    }
}

function reset() {
    player.x = canvas.width / 2 - PLAYER_WIDTH / 2;
    player.lives = 5;
    bullets.length = 0;
    enemyBullets.length = 0;
    drops.length = 0;
    blasts.length = 0;
    notices.length = 0;
    particles.length = 0;
    hurt = 0;
    shownScore = 0;
    Object.keys(active).forEach(name => delete active[name]);
    alienDirection = 1;
    alienSpeed = 0.8;
    score = 0;
    gameOver = false;
    spaceHeld = false;
    lastShotTime = 0;
    setupAliens();
}

// ---- Aspecto: todo esto solo dibuja, no cambia las reglas ni las zonas de golpe. ----
const ALIEN_COLORS = ['#ff5d8f', '#35d0ba', '#7be04b', '#8fa8ff'];
// Media figura por fila; la otra media es su reflejo. La última columna es el centro.
// # cuerpo, + luz, - sombra, o ojo, * pupila. Cada marciano tiene dos posturas.
const ALIEN_SHAPES = [
    [['..+....', '...+...', '...####', '..+####', '.+#####', '.##oo##', '.##o*##', '-######', '-##-###', '.-##---', '..-####', '.-#..-#', '-#.....'],
     ['+......', '..++...', '...####', '..+####', '.+#####', '.##oo##', '.##o*##', '-######', '-##-###', '.-##---', '..-####', '..-#.-#', '..-#...']],
    [['.....++', '...+###', '..+####', '.+#####', '+######', '+#ooo##', '##o**##', '-#ooo##', '-######', '.--####', '..#-.-#', '.#-..#-', '#-...-.'],
     ['.....++', '...+###', '..+####', '.+#####', '+######', '+#ooo##', '##o**##', '-#ooo##', '-######', '.--####', '..#-.-#', '..#-.-#', '...#-.-']],
    [['..+....', '+..+...', '#..####', '#.+####', '#+#####', '###oo##', '-##o*##', '.-#####', '.-##---', '..-#ooo', '...-###', '..-#-..', '.-#-...'],
     ['..+....', '...+...', '...####', '..+####', '.+#####', '+##oo##', '###o*##', '#-#####', '#-##---', '#.-#ooo', '...-###', '...-#..', '...-#-.']],
    [['......+', '.....+#', '...++##', '.++####', '+######', '#######', '#ooo##o', '#o**##o', '-######', '.-#####', '..-#--#', '..#...#', '.#....-'],
     ['......+', '.....+#', '...++##', '.++####', '+######', '#######', '#ooo##o', '#o**##o', '-######', '.-#####', '..-#--#', '..#...-', '..-#...']],
];

function makeCanvas(width, height, paint) {
    const image = document.createElement('canvas');
    image.width = width;
    image.height = height;
    paint(image.getContext('2d'));
    return image;
}

const alienSprites = ALIEN_SHAPES.map((frames, type) => frames.map(rows => makeCanvas(56, 56, c => {
    const tones = { '#': ALIEN_COLORS[type], '+': '#ffffff', '-': '#000000', 'o': '#f6fbff', '*': '#14141f' };
    const paintCells = () => rows.forEach((half, y) => {
        const row = half + [...half.slice(0, 6)].reverse().join('');
        [...row].forEach((cell, x) => {
            if (cell === '.') return;
            const body = cell === '+' || cell === '-';
            c.fillStyle = body ? ALIEN_COLORS[type] : tones[cell];
            c.fillRect(8.5 + x * 3, 8.5 + y * 3, 3, 3);
            if (!body) return;
            c.globalAlpha = cell === '+' ? 0.55 : 0.4;
            c.fillStyle = tones[cell];
            c.fillRect(8.5 + x * 3, 8.5 + y * 3, 3, 3);
            c.globalAlpha = 1;
        });
    });
    // El brillo se dibuja una sola vez aquí, así no cuesta nada durante la partida.
    c.shadowColor = ALIEN_COLORS[type];
    c.shadowBlur = 5;
    paintCells();
    c.shadowBlur = 0;
    paintCells();
})));

const background = makeCanvas(canvas.width, canvas.height, c => {
    const sky = c.createLinearGradient(0, 0, 0, canvas.height);
    sky.addColorStop(0, '#04050f');
    sky.addColorStop(0.6, '#0a1026');
    sky.addColorStop(1, '#152244');
    c.fillStyle = sky;
    c.fillRect(0, 0, canvas.width, canvas.height);
    for (const [x, y, radius, color] of [[120, 420, 260, '30, 70, 130'], [540, 250, 280, '80, 30, 90'], [330, 90, 220, '20, 80, 100']]) {
        const cloud = c.createRadialGradient(x, y, 0, x, y, radius);
        cloud.addColorStop(0, `rgba(${color}, 0.28)`);
        cloud.addColorStop(1, `rgba(${color}, 0)`);
        c.fillStyle = cloud;
        c.fillRect(0, 0, canvas.width, canvas.height);
    }
    // Un planeta lejano con anillo, apagado para no distraer.
    c.save();
    c.translate(520, 470);
    c.rotate(-0.35);
    c.lineWidth = 7;
    c.strokeStyle = 'rgba(140, 150, 190, 0.22)';
    c.beginPath();
    c.ellipse(0, 0, 88, 20, 0, Math.PI, Math.PI * 2);
    c.stroke();
    const globe = c.createRadialGradient(-20, -22, 6, 0, 0, 52);
    globe.addColorStop(0, '#43507c');
    globe.addColorStop(1, '#141a35');
    c.fillStyle = globe;
    c.beginPath();
    c.arc(0, 0, 50, 0, Math.PI * 2);
    c.fill();
    c.beginPath();
    c.ellipse(0, 0, 88, 20, 0, 0, Math.PI);
    c.stroke();
    c.restore();
    // El suelo de la luna que defendemos.
    const ground = c.createLinearGradient(0, 645, 0, canvas.height);
    ground.addColorStop(0, '#55618c');
    ground.addColorStop(0.12, '#333d63');
    ground.addColorStop(1, '#171c33');
    c.fillStyle = ground;
    c.beginPath();
    c.ellipse(canvas.width / 2, 1250, 1150, 600, 0, 0, Math.PI * 2);
    c.fill();
    for (const [x, y, width] of [[70, 688, 34], [190, 668, 22], [318, 684, 40], [452, 669, 26], [575, 687, 32]]) {
        c.fillStyle = '#1d2340';
        c.beginPath();
        c.ellipse(x, y, width, width * 0.2, 0, 0, Math.PI * 2);
        c.fill();
        c.strokeStyle = 'rgba(150, 165, 215, 0.35)';
        c.lineWidth = 1.5;
        c.beginPath();
        c.ellipse(x, y + 1, width, width * 0.2, 0, 0.15, Math.PI - 0.15);
        c.stroke();
    }
});

const stars = Array.from({ length: 80 }, (_, i) => ({ x: Math.random() * canvas.width, y: Math.random() * 640, depth: i % 3 + 1, phase: Math.random() * 6 }));
const particles = [];
let sceneClock = 0;
let hurt = 0;
let shownScore = 0;
let shipTilt = 0;

function burst(x, y, color, amount) {
    if (particles.length > 150) return;
    for (let i = 0; i < amount; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1 + Math.random() * 3;
        particles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, size: 3 + Math.random() * 3, color, age: 0 });
    }
}

function updateScenery(delta) {
    sceneClock += delta;
    hurt = Math.max(0, hurt - delta);
    shownScore = Math.min(score, shownScore + Math.max(1, Math.ceil((score - shownScore) / 8)));
    const push = gameOver ? 0 : (keys.ArrowRight ? 1 : 0) - (keys.ArrowLeft ? 1 : 0);
    shipTilt += (push - shipTilt) * 0.2;
    stars.forEach(star => {
        star.y += star.depth * 0.12;
        if (star.y > 660) {
            star.y = 0;
            star.x = Math.random() * canvas.width;
        }
    });
    for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.06;
        p.age += delta;
        if (p.age > 500) particles.splice(i, 1);
    }
}

function drawScenery() {
    ctx.drawImage(background, 0, 0);
    ctx.fillStyle = '#dfe8ff';
    stars.forEach(star => {
        // El suelo es una curva: las estrellas no deben verse encima.
        if (star.y > 640) return;
        ctx.globalAlpha = 0.18 + star.depth * 0.13 + Math.sin(sceneClock / 700 + star.phase) * 0.12;
        ctx.fillRect(star.x, star.y, star.depth * 0.8, star.depth * 0.8);
    });
    ctx.globalAlpha = 1;
}

function shipPath(c, points) {
    c.beginPath();
    points.forEach(([x, y]) => c.lineTo(x, y));
    points.slice().reverse().forEach(([x, y]) => c.lineTo(-x, y));
    c.closePath();
}

// La nave, con el centro en x = 0 y las mismas medidas que la zona de golpe.
function paintShip(c, flame) {
    if (flame) {
        for (const x of [-13, 13]) {
            const fire = c.createLinearGradient(0, 16, 0, 18 + flame);
            fire.addColorStop(0, '#e8fbff');
            fire.addColorStop(0.35, '#4fc3ff');
            fire.addColorStop(1, 'rgba(40, 90, 255, 0)');
            c.fillStyle = fire;
            c.beginPath();
            c.moveTo(x - 5, 16);
            c.lineTo(x + 5, 16);
            c.lineTo(x, 18 + flame);
            c.fill();
        }
    }
    const wing = c.createLinearGradient(0, -4, 0, 18);
    wing.addColorStop(0, '#3f8be0');
    wing.addColorStop(1, '#1b3f8f');
    c.fillStyle = wing;
    shipPath(c, [[5, -6], [25, 9], [25, 17], [16, 14], [6, 16]]);
    c.fill();
    c.fillStyle = '#ff5d5d';
    for (const side of [-1, 1]) c.fillRect(side * 23.5 - 1.5, 2, 3, 14);
    c.fillStyle = '#5c6a8c';
    for (const x of [-13, 13]) c.fillRect(x - 5, 11, 10, 6);
    const hull = c.createLinearGradient(-9, 0, 9, 0);
    hull.addColorStop(0, '#8ea4c8');
    hull.addColorStop(0.45, '#f4f8ff');
    hull.addColorStop(1, '#7388b0');
    c.fillStyle = hull;
    shipPath(c, [[0, -20], [4, -12], [8, 4], [7, 17]]);
    c.fill();
    c.fillStyle = '#17315f';
    c.beginPath();
    c.ellipse(0, -2, 3.6, 7, 0, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#79dcff';
    c.beginPath();
    c.ellipse(-1, -4, 1.7, 3.6, 0, 0, Math.PI * 2);
    c.fill();
}

const lifeIcon = makeCanvas(30, 24, c => {
    c.translate(15, 12);
    c.scale(0.55, 0.55);
    paintShip(c, 0);
});

function drawShip() {
    if (hurt > 0 && Math.floor(hurt / 70) % 2) return;
    ctx.save();
    ctx.translate(player.x + PLAYER_WIDTH / 2, player.y);
    ctx.transform(1, shipTilt * 0.08, 0, 1, 0, 0);
    paintShip(ctx, gameOver ? 0 : 13 + Math.sin(sceneClock / 35) * 4);
    ctx.restore();
}

function drawAliens() {
    const frame = Math.floor(sceneClock / 420) % 2;
    aliens.forEach(alien => {
        if (alien.alive) ctx.drawImage(alienSprites[alien.row % alienSprites.length][frame], Math.round(alien.x) - 8, Math.round(alien.y) - 8);
    });
}

function drawParticles() {
    particles.forEach(p => {
        ctx.globalAlpha = 1 - p.age / 500;
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    });
    ctx.globalAlpha = 1;
}

function drawHud() {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#93a5d6';
    ctx.font = 'bold 14px Arial';
    ctx.fillText('PUNTOS', 18, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 28px "Courier New", monospace';
    ctx.fillText(String(shownScore).padStart(5, '0'), 16, 48);
    // Hasta cinco vidas se ven como naves; si hay más, una nave y el número.
    const many = player.lives > 5;
    for (let i = 0; i < (many ? 1 : player.lives); i++) ctx.drawImage(lifeIcon, 118 + i * 31, 25);
    if (many) {
        ctx.font = 'bold 22px Arial';
        ctx.fillText(`x ${player.lives}`, 154, 46);
    }
    ctx.fillStyle = '#93a5d6';
    ctx.font = 'bold 14px Arial';
    ctx.fillText('VIDAS', 122, 22);
    if (!window.TACTIL) {
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(223, 232, 255, 0.75)';
        ctx.font = '14px Arial';
        ctx.fillText('Flechas: mover  ·  Espacio: disparar', canvas.width / 2, 692);
        ctx.textAlign = 'left';
    }

    if (hurt > 0) {
        const edge = ctx.createRadialGradient(320, 350, 220, 320, 350, 480);
        edge.addColorStop(0, 'rgba(255, 40, 60, 0)');
        edge.addColorStop(1, `rgba(255, 40, 60, ${0.55 * hurt / 400})`);
        ctx.fillStyle = edge;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
}

function drawGameOver() {
    ctx.fillStyle = 'rgba(3, 5, 15, 0.72)';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#10183a';
    ctx.strokeStyle = '#ff5d6c';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.rect(130, 230, 380, window.TACTIL ? 142 : 180);
    ctx.fill();
    ctx.stroke();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ff5d6c';
    ctx.font = 'bold 46px Arial';
    ctx.fillText('GAME OVER', 320, 295);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 26px Arial';
    ctx.fillText(`${score} puntos`, 320, 342);
    if (!window.TACTIL) {
        ctx.fillStyle = '#b9c6ee';
        ctx.font = '18px Arial';
        ctx.fillText('Pulsa R para jugar otra vez', 320, 384);
    }
    ctx.textAlign = 'left';
}

function shoot(now) {
    const cooldown = active.rapido ? RAPID_COOLDOWN : SHOT_COOLDOWN;
    if (gameOver || now - lastShotTime < cooldown) return false;
    const center = player.x + PLAYER_WIDTH / 2 - 3;
    const offsets = active.doble ? [-15, 15] : [0];
    offsets.forEach(offset => bullets.push({ x: center + offset, y: player.y, width: 6, height: 18, explosive: Boolean(active.explosivo) }));
    lastShotTime = now;
    return true;
}

function killAlien(alien) {
    alien.alive = false;
    burst(alien.x + ALIEN_SIZE / 2, alien.y + ALIEN_SIZE / 2, ALIEN_COLORS[alien.row % ALIEN_COLORS.length], 12);
    score += active.puntos ? 20 : 10;
    if (Math.random() >= DROP_CHANCE) return;
    let ticket = Math.random() * Object.values(POWERS).reduce((sum, power) => sum + power.peso, 0);
    const type = Object.keys(POWERS).find(name => (ticket -= POWERS[name].peso) < 0) || 'puntos';
    drops.push({ type, x: alien.x + (ALIEN_SIZE - DROP_SIZE) / 2, y: alien.y, width: DROP_SIZE, height: DROP_SIZE });
}

function explode(x, y) {
    blasts.push({ x, y, age: 0 });
    aliens.forEach(alien => {
        if (alien.alive && Math.hypot(alien.x + ALIEN_SIZE / 2 - x, alien.y + ALIEN_SIZE / 2 - y) <= BLAST_RADIUS) killAlien(alien);
    });
}

function collect(type) {
    const power = POWERS[type];
    if (type === 'vida') {
        player.lives += 1;
    } else {
        // Solo se lleva un arma especial a la vez: la nueva sustituye a la anterior.
        if (power.arma) Object.keys(active).forEach(name => { if (POWERS[name].arma) delete active[name]; });
        active[type] = POWER_TIME;
    }
    notices.push({ text: power.aviso, color: power.color, x: player.x + PLAYER_WIDTH / 2, y: player.y - 50, age: 0 });
}

function updatePowers(delta) {
    Object.keys(active).forEach(name => {
        active[name] -= delta;
        if (active[name] <= 0) delete active[name];
    });
    const ship = { x: player.x, y: player.y - 20, width: PLAYER_WIDTH, height: PLAYER_HEIGHT + 20 };
    for (let i = drops.length - 1; i >= 0; i--) {
        drops[i].y += DROP_SPEED;
        if (collideRect(drops[i], ship)) {
            collect(drops[i].type);
            drops.splice(i, 1);
        } else if (drops[i].y > canvas.height) {
            drops.splice(i, 1);
        }
    }
    for (const [list, life] of [[blasts, 350], [notices, 1200]]) {
        list.forEach(item => { item.age += delta; });
        while (list.length && list[0].age > life) list.shift();
    }
}

// Dibujo de cada potenciador, centrado en (0, 0) y de unos 20 píxeles.
function drawIcon(type) {
    ctx.fillStyle = '#10131c';
    ctx.beginPath();
    if (type === 'vida') {
        ctx.moveTo(0, 10);
        ctx.bezierCurveTo(-18, -3, -8, -15, 0, -5);
        ctx.bezierCurveTo(8, -15, 18, -3, 0, 10);
    } else if (type === 'puntos') {
        ctx.font = 'bold 19px Arial';
        ctx.textAlign = 'center';
        ctx.fillText('x2', 0, 7);
        ctx.textAlign = 'left';
    } else if (type === 'escudo') {
        ctx.moveTo(0, -11);
        ctx.lineTo(10, -7);
        ctx.quadraticCurveTo(10, 6, 0, 12);
        ctx.quadraticCurveTo(-10, 6, -10, -7);
    } else if (type === 'rapido') {
        for (const y of [-10, -2, 6]) {
            ctx.moveTo(-9, y + 7);
            ctx.lineTo(0, y - 1);
            ctx.lineTo(9, y + 7);
            ctx.lineTo(0, y + 3);
            ctx.closePath();
        }
    } else if (type === 'doble') {
        ctx.rect(-8, -10, 5, 20);
        ctx.rect(3, -10, 5, 20);
    } else {
        for (let i = 0; i < 16; i++) {
            const radius = i % 2 ? 5 : 13;
            ctx.lineTo(Math.cos(i * Math.PI / 8) * radius, Math.sin(i * Math.PI / 8) * radius);
        }
    }
    ctx.fill();
}

function drawPower(type, x, y, scale = 1) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.fillStyle = POWERS[type].color;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, DROP_SIZE / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    drawIcon(type);
    ctx.restore();
}

function drawPowers() {
    drops.forEach(drop => drawPower(drop.type, drop.x + DROP_SIZE / 2, drop.y + DROP_SIZE / 2));

    blasts.forEach(blast => {
        const progress = Math.min(1, blast.age / 350);
        ctx.globalAlpha = 1 - progress;
        ctx.fillStyle = '#ff9f1c';
        ctx.beginPath();
        ctx.arc(blast.x, blast.y, BLAST_RADIUS * (0.4 + 0.6 * progress), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
    });

    // El escudo parpadea cuando está a punto de acabarse.
    if (active.escudo && (active.escudo > 2500 || Math.floor(active.escudo / 180) % 2)) {
        ctx.strokeStyle = POWERS.escudo.color;
        ctx.fillStyle = 'rgba(63, 193, 255, 0.18)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(player.x + PLAYER_WIDTH / 2, player.y, 42, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
    }

    ctx.font = 'bold 22px Arial';
    ctx.textAlign = 'center';
    notices.forEach(notice => {
        ctx.globalAlpha = Math.max(0, 1 - notice.age / 1200);
        ctx.fillStyle = notice.color;
        ctx.fillText(notice.text, Math.max(100, Math.min(canvas.width - 100, notice.x)), notice.y - notice.age / 30);
    });
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';

    // Arriba a la derecha, lo que está activo y cuánto le queda.
    Object.keys(active).forEach((name, index) => {
        const x = canvas.width - 40 - index * 62;
        drawPower(name, x, 28, 0.95);
        ctx.fillStyle = '#333';
        ctx.fillRect(x - 24, 52, 48, 7);
        ctx.fillStyle = POWERS[name].color;
        ctx.fillRect(x - 24, 52, 48 * active[name] / POWER_TIME, 7);
    });
}

function draw() {
    drawScenery();
    drawShip();

    bullets.forEach(b => {
        ctx.fillStyle = b.explosive ? POWERS.explosivo.color : '#8ff';
        ctx.fillRect(b.x, b.y, 6, 18);
        if (b.explosive) {
            ctx.beginPath();
            ctx.arc(b.x + 3, b.y + 3, 8, 0, Math.PI * 2);
            ctx.fill();
        }
    });
    enemyBullets.forEach(b => {
        if (!b.purple) {
            ctx.fillStyle = '#ff0';
            ctx.fillRect(b.x, b.y, 6, 18);
            return;
        }
        // Las moradas también tienen otra forma, para distinguirlas de un vistazo.
        ctx.fillStyle = '#c04dff';
        ctx.strokeStyle = '#f0d0ff';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(b.x + 3, b.y - 5);
        ctx.lineTo(b.x + 13, b.y + 9);
        ctx.lineTo(b.x + 3, b.y + 23);
        ctx.lineTo(b.x - 7, b.y + 9);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
    });

    drawAliens();
    drawParticles();
    drawPowers();
    drawHud();
    if (gameOver) drawGameOver();
}

function collideRect(a, b) {
    return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function update(delta) {
    updateScenery(delta);
    if (gameOver) return;

    if (keys.ArrowLeft) player.x = Math.max(0, player.x - PLAYER_SPEED);
    if (keys.ArrowRight) player.x = Math.min(canvas.width - PLAYER_WIDTH, player.x + PLAYER_SPEED);

    updatePowers(delta);
    // Con el disparo rápido basta con mantener pulsado.
    if (active.rapido && spaceHeld) shoot(performance.now());

    if (Math.random() < Math.min(0.005 + score * 0.0002, 0.02)) {
        const aliveAliens = aliens.filter(alien => alien.alive);
        if (aliveAliens.length > 0) {
            const shooter = aliveAliens[Math.floor(Math.random() * aliveAliens.length)];
            enemyBullets.push({ x: shooter.x + ALIEN_SIZE / 2 - 3, y: shooter.y + ALIEN_SIZE, width: 6, height: 18, purple: Math.random() < PURPLE_CHANCE });
        }
    }

    aliens.forEach(alien => {
        if (!alien.alive) return;
        alien.x += alienDirection * alienSpeed;
    });
    const aliveAliens = aliens.filter(a => a.alive);
    const leftMost = Math.min(...aliveAliens.map(a => a.x));
    const rightMost = Math.max(...aliveAliens.map(a => a.x + ALIEN_SIZE));
    if (rightMost >= canvas.width - 20 && alienDirection === 1) {
        alienDirection = -1;
        aliens.forEach(alien => alien.y += 20);
    } else if (leftMost <= 20 && alienDirection === -1) {
        alienDirection = 1;
        aliens.forEach(alien => alien.y += 20);
    }

    for (let i = bullets.length - 1; i >= 0; i--) {
        const bullet = bullets[i];
        bullet.y -= BULLET_SPEED;
        const hit = aliens.find(alien => alien.alive && collideRect(bullet, { x: alien.x, y: alien.y, width: ALIEN_SIZE, height: ALIEN_SIZE }));
        if (hit) {
            if (bullet.explosive) explode(hit.x + ALIEN_SIZE / 2, hit.y + ALIEN_SIZE / 2);
            else killAlien(hit);
        }
        if (hit || bullet.y < 0) bullets.splice(i, 1);
    }

    const ship = { x: player.x, y: player.y, width: PLAYER_WIDTH, height: PLAYER_HEIGHT };
    for (let i = enemyBullets.length - 1; i >= 0; i--) {
        const bullet = enemyBullets[i];
        bullet.y += BULLET_SPEED;
        const hit = collideRect(bullet, ship);
        if (hit && (bullet.purple || !active.escudo)) {
            player.lives -= 1;
            hurt = 400;
            burst(player.x + PLAYER_WIDTH / 2, player.y, '#7fd4ff', 16);
            if (player.lives <= 0) gameOver = true;
        }
        if (hit || bullet.y > canvas.height) enemyBullets.splice(i, 1);
    }

    aliens.forEach(alien => {
        if (!alien.alive) return;
        if (alien.y + ALIEN_SIZE >= player.y) gameOver = true;
    });

    if (aliens.every(a => !a.alive)) {
        setupAliens();
        alienSpeed = Math.min(2.5, alienSpeed + 0.2);
    }
}

function gameLoop(timestamp) {
    if (!lastTime) lastTime = timestamp;
    // Siempre 60 pasos por segundo: en pantallas de 120 Hz iba al doble de velocidad.
    pending = Math.min(100, pending + timestamp - lastTime);
    lastTime = timestamp;
    while (pending >= STEP - 1) {
        pending -= STEP;
        update(STEP);
    }
    draw();
    requestAnimationFrame(gameLoop);
}

window.addEventListener('keydown', event => {
    keys[event.key] = true;

    const isSpaceKey = event.code === 'Space' || event.key === ' ' || event.key === 'Spacebar';
    if (isSpaceKey) {
        event.preventDefault();
        if (!spaceHeld && shoot(performance.now())) spaceHeld = true;
    }

    if (event.key.toLowerCase() === 'r' && gameOver) reset();
});
window.addEventListener('keyup', event => {
    keys[event.key] = false;

    const isSpaceKey = event.code === 'Space' || event.key === ' ' || event.key === 'Spacebar';
    if (isSpaceKey) {
        spaceHeld = false;
    }
});

reset();
requestAnimationFrame(gameLoop);
