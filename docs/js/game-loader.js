const GAMES = {
    tetris: {
        title: 'Tetris',
        description: 'Un Tetris con piezas, bombas especiales y puntaje.',
    },
    invaders: {
        title: 'Space Invaders',
        description: 'Dispara a los invasores y recoge lo que cae: vidas, puntos dobles, escudo y armas. El escudo para las bombas amarillas, pero no las moradas.',
    },
    snake: {
        title: 'Snake',
        description: 'Juega la serpiente con velocidad creciente y pausa.',
    },
    comecocos: {
        title: 'Comecocos',
        description: 'Cómete todos los cocos sin que te pillen los fantasmas. Con un coco grande te los puedes comer tú, y el copo de hielo los congela.',
        arcade: true,
    },
    breakout: {
        title: 'Breakout',
        description: 'Rompe todos los ladrillos sin que se caiga la bola. Los de rayas naranjas explotan y algunos sueltan mejoras.',
        arcade: true,
    },
    asteroids: {
        title: 'Asteroids',
        description: 'Rompe las rocas en trozos cada vez más pequeños y vigila el platillo. Al romperlas sueltan mejoras: escudo, disparo triple o rápido, rocas lentas, bombas y vidas.',
        arcade: true,
    },
};


function getQueryParam(name) {
    const params = new URLSearchParams(window.location.search);
    return params.get(name);
}

function showInvalidGame(message) {
    const invalidMessage = document.getElementById('invalidMessage');
    const gameContainer = document.getElementById('gameContainer');
    invalidMessage.textContent = message;
    invalidMessage.style.display = 'block';
    gameContainer.style.display = 'none';
    document.getElementById('gameTitle').textContent = 'Juego no encontrado';
    document.getElementById('gameDescription').textContent = '';
}

function loadGame(gameKey) {
    const game = GAMES[gameKey];
    if (!game) {
        showInvalidGame('El juego no existe o el enlace está dañado. Vuelve al menú e intenta otro juego.');
        return;
    }

    document.title = `${game.title} - Juegos Web`;
    document.getElementById('gameTitle').textContent = game.title;
    document.getElementById('gameDescription').textContent = game.description;

    ponerMandos(gameKey);

    const script = document.createElement('script');
    script.src = `js/${gameKey}.js?v=8`;
    script.onload = () => {
        console.log(`${gameKey} cargado correctamente.`);
    };
    script.onerror = () => {
        showInvalidGame('No se pudo cargar el juego. Comprueba que el archivo js exista en el directorio.');
    };
    if (game.arcade) {
        // Primero la parte común de los juegos nuevos.
        const base = document.createElement('script');
        base.src = 'js/arcade.js?v=1';
        base.onload = () => document.body.appendChild(script);
        base.onerror = script.onerror;
        document.body.appendChild(base);
    } else {
        document.body.appendChild(script);
    }
}

window.addEventListener('DOMContentLoaded', () => {
    const gameKey = getQueryParam('game');
    if (!gameKey) {
        showInvalidGame('No se ha especificado un juego. Usa el menú principal para iniciar un juego.');
        return;
    }
    loadGame(gameKey);
});
