// Controles táctiles de los clásicos. Cada botón hace de tecla, así los juegos no cambian.
window.TACTIL = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('tactil');

const MANDOS = {
    tetris: {
        izquierda: [['←', 'ArrowLeft', 'Mover a la izquierda'], ['↓', 'ArrowDown', 'Bajar'], ['→', 'ArrowRight', 'Mover a la derecha']],
        derecha: [['Girar', 'ArrowUp', 'Girar la pieza', 'grande']],
        repetir: { ArrowLeft: 90, ArrowRight: 90, ArrowDown: 55 },
    },
    invaders: {
        izquierda: [['←', 'ArrowLeft', 'Mover a la izquierda'], ['→', 'ArrowRight', 'Mover a la derecha']],
        derecha: [['Disparar', ' ', 'Disparar', 'grande']],
        repetir: { ' ': 200 },
    },
    snake: {
        izquierda: [['←', 'ArrowLeft', 'Izquierda'], ['→', 'ArrowRight', 'Derecha']],
        derecha: [['↑', 'ArrowUp', 'Arriba'], ['↓', 'ArrowDown', 'Abajo'], ['Pausa', 'p', 'Pausa', 'texto']],
        repetir: {},
    },
    comecocos: {
        izquierda: [['←', 'ArrowLeft', 'Izquierda'], ['→', 'ArrowRight', 'Derecha']],
        derecha: [['↑', 'ArrowUp', 'Arriba'], ['↓', 'ArrowDown', 'Abajo'], ['Pausa', 'p', 'Pausa', 'texto']],
        repetir: {},
    },
    breakout: {
        izquierda: [['←', 'ArrowLeft', 'Mover a la izquierda'], ['→', 'ArrowRight', 'Mover a la derecha']],
        derecha: [['Lanzar', ' ', 'Lanzar la bola', 'texto'], ['Pausa', 'p', 'Pausa', 'texto']],
        repetir: {},
    },
    asteroids: {
        izquierda: [['←', 'ArrowLeft', 'Girar a la izquierda'], ['→', 'ArrowRight', 'Girar a la derecha']],
        derecha: [['Motor', 'ArrowUp', 'Encender el motor', 'texto'], ['Fuego', ' ', 'Disparar', 'texto'], ['Pausa', 'p', 'Pausa', 'texto']],
        repetir: {},
    },
};


function tecla(tipo, key) {
    window.dispatchEvent(new KeyboardEvent(tipo, { key, code: key === ' ' ? 'Space' : key, bubbles: true, cancelable: true }));
}

function crearBoton([texto, key, nombre, clase = ''], repetir) {
    const boton = document.createElement('button');
    boton.type = 'button';
    boton.className = `mando ${clase}`;
    boton.textContent = texto;
    boton.setAttribute('aria-label', nombre);
    let espera = 0;
    const soltar = () => {
        if (!boton.classList.contains('pulsado')) return;
        boton.classList.remove('pulsado');
        clearTimeout(espera);
        tecla('keyup', key);
    };
    boton.addEventListener('pointerdown', event => {
        event.preventDefault();
        soltar();
        boton.setPointerCapture?.(event.pointerId);
        boton.classList.add('pulsado');
        tecla('keydown', key);
        if (repetir) {
            const otra = () => {
                if (key === ' ') tecla('keyup', key);
                tecla('keydown', key);
                espera = setTimeout(otra, repetir);
            };
            espera = setTimeout(otra, Math.max(200, repetir));
        }
    });
    for (const fin of ['pointerup', 'pointercancel', 'lostpointercapture']) boton.addEventListener(fin, soltar);
    window.addEventListener('blur', soltar);
    return boton;
}

function ponerMandos(juego) {
    const mandos = MANDOS[juego];
    if (!window.TACTIL || !mandos) return;
    document.body.classList.add('tactil');
    for (const lado of ['izquierda', 'derecha']) {
        const grupo = document.createElement('div');
        grupo.className = `mandos ${lado}`;
        mandos[lado].forEach(m => grupo.appendChild(crearBoton(m, mandos.repetir[m[1]])));
        document.querySelector('.container').appendChild(grupo);
    }

    // Al perder, un botón para empezar otra vez.
    const otra = document.createElement('button');
    otra.type = 'button';
    otra.className = 'otra';
    otra.textContent = 'Jugar otra vez';
    otra.hidden = true;
    otra.addEventListener('click', () => { tecla('keydown', 'r'); tecla('keyup', 'r'); });
    document.getElementById('gameContainer').appendChild(otra);
    setInterval(() => { otra.hidden = !(typeof gameOver !== 'undefined' && gameOver); }, 150);

    // En Snake y Comecocos también vale deslizar el dedo.
    if (juego === 'snake' || juego === 'comecocos') {
        const zona = document.getElementById('gameContainer');
        let desde = null;
        zona.addEventListener('pointerdown', e => { desde = [e.clientX, e.clientY]; });
        zona.addEventListener('pointermove', e => {
            if (!desde) return;
            const dx = e.clientX - desde[0], dy = e.clientY - desde[1];
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
            tecla('keydown', Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'ArrowRight' : 'ArrowLeft') : (dy > 0 ? 'ArrowDown' : 'ArrowUp'));
            desde = [e.clientX, e.clientY];
        });
        for (const fin of ['pointerup', 'pointercancel']) zona.addEventListener(fin, () => { desde = null; });
    }

    document.addEventListener('contextmenu', e => e.preventDefault());
    // Al cambiar de aplicación, que no siga sonando la música.
    document.addEventListener('visibilitychange', () => {
        const fuera = document.hidden;
        if (typeof audioContext !== 'undefined' && audioContext) fuera ? audioContext.suspend() : audioContext.resume();
        if (typeof backgroundMusic !== 'undefined') fuera ? backgroundMusic.pause() : backgroundMusic.play().catch(() => {});
    });
}
