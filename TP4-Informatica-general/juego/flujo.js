// Interfaz de tres pantallas sobre el sketch p5.js y los endpoints JSON.
const entradaJuego = document.querySelector('#entrada');
const zonaJuego = document.querySelector('#zona-juego');
const finSesion = document.querySelector('#fin-sesion');
const empezarSesion = document.querySelector('#comenzar-sesion');
const avisoEntrada = document.querySelector('#aviso-entrada');
const rankingFinal = document.querySelector('#ranking-final');
const estadoFinal = document.querySelector('#estado-final');
const reintentarFinal = document.querySelector('#reintentar-final');
const nuevaSesion = document.querySelector('#nueva-sesion');
const menuPrincipalFinal = document.querySelector('#menu-principal-final');

const ESPERA_FIN_PAJARO_MS = 1500;
const DURACION_FADE_MS = 380;

let faseSesion = 'entrada';
let motorPreparado = false;
let monitorFinal = null;
let temporizadorFinal = null;
let rankingCargado = false;
let rankingConPendientes = false;

const modosSesion = [...document.querySelectorAll('input[name="modo-sesion"]')];

function modoElegido() {
    return modosSesion.find(radio => radio.checked)?.value || '1';
}

function actualizarModoEntrada() {
    if (altaJuegoEnCurso) {
        return;
    }

    const esDosJugadores = modoElegido() === '2';
    document.querySelector('#campo-j2').hidden = !esDosJugadores;
    if (!esDosJugadores) {
        registroSelects[1].value = '';
        if (!formularioAltaJuego.hidden && destinoAltaJuego === 1) {
            ocultarAltaJuego();
        }
    }
    avisoEntrada.textContent = '';
}

modosSesion.forEach(radio => radio.addEventListener('change', actualizarModoEntrada));

function jugadorElegido(indice) {
    return Number(registroSelects[indice].value) > 0;
}

function participantesValidos() {
    return jugadorElegido(0) && jugadorElegido(1) && registroSelects[0].value !== registroSelects[1].value;
}

function aliasPorId(id) {
    const opcion = [...registroSelects[0].options].find(o => Number(o.value) === id);
    return opcion?.textContent?.split(' (')[0] || ('Jugador ' + id);
}

function mostrarJuego() {
    faseSesion = 'juego';
    entradaJuego.hidden = true;
    finSesion.hidden = true;
    zonaJuego.hidden = false;
    document.activeElement?.blur();
    window.scrollTo(0, 0);
}

empezarSesion.addEventListener('click', () => {
    if (!motorPreparado || altaJuegoEnCurso || !formularioAltaJuego.hidden) {
        avisoEntrada.textContent = 'Terminá o cancelá el registro antes de continuar.';
        return;
    }
    if (!jugadorElegido(0)) {
        avisoEntrada.textContent = 'Seleccioná o registrá al Jugador 1.';
        return;
    }
    if (modoElegido() === '2' && !participantesValidos()) {
        avisoEntrada.textContent = 'Elegí dos jugadores distintos para la competencia.';
        return;
    }

    avisoEntrada.textContent = '';
    sesionCPU = modoElegido() === '1';
    idsSesion = sesionCPU ? [Number(registroSelects[0].value)] : registroSelects.map(s => Number(s.value));
    try {
        sessionStorage.removeItem('contrareloj_comparacion_sesion');
    } catch (_) {}

    cargarMejorTiempo();
    if (typeof nuevaPartidaSesion === 'function') {
        nuevaPartidaSesion();
    }
    mostrarJuego();
});

function filaResumen(etiqueta, valor) {
    const fila = document.createElement('div');
    fila.className = 'dato-final';

    const nombre = document.createElement('span');
    nombre.textContent = etiqueta;

    const dato = document.createElement('strong');
    dato.textContent = valor;

    fila.append(nombre, dato);
    document.querySelector('#resumen-final').append(fila);
}

// La comparacion de la partida usa solo competencias compartidas por los dos humanos.
function guardarComparacionSesion() {
    const pareja = !sesionCPU && idsSesion.length === 2 ? idsSesion : [];
    const jugadores = pareja.map(id => ({
        id_jugador: id,
        alias: aliasPorId(id),
        partidas: 0,
        victorias: 0,
        empates: 0,
        derrotas: 0,
        marca: 0,
        posicion: null,
    }));

    for (const partida of resultadosSesion) {
        const esDueloHumano = partida.modo === 'competitivo'
            && !partida.rival_cpu
            && jugadores.length === 2
            && partida.resultados.length === 2
            && jugadores.every(j => partida.resultados.some(r => r.id_jugador === j.id_jugador));

        if (!esDueloHumano) {
            continue;
        }

        for (const jugador of jugadores) {
            const resultado = partida.resultados.find(r => r.id_jugador === jugador.id_jugador).resultado;
            jugador.partidas++;
            if (resultado === 'victoria') {
                jugador.victorias++;
                jugador.marca += 1;
            } else if (resultado === 'empate') {
                jugador.empates++;
                jugador.marca += 0.5;
            } else if (resultado === 'derrota') {
                jugador.derrotas++;
            }
        }
    }

    jugadores.sort((a, b) => b.marca - a.marca || a.id_jugador - b.id_jugador);
    jugadores.forEach((jugador, indice) => {
        if (!jugador.partidas) {
            jugador.posicion = null;
            jugador.marca = null;
            return;
        }
        const empataConAnterior = indice > 0 && jugador.marca === jugadores[indice - 1].marca;
        jugador.posicion = empataConAnterior ? jugadores[indice - 1].posicion : indice + 1;
    });

    try {
        sessionStorage.setItem(
            'contrareloj_comparacion_sesion',
            JSON.stringify({ jugadores, pendientes: pendientesRegistro.size > 0 })
        );
    } catch (_) {}
}

function formatearValorPartida(partida, registro) {
    if (partida.minijuego === 1 && partida.modo === 'individual') {
        return (registro.tiempo_ms / 1000).toFixed(2) + ' s';
    }
    if (partida.minijuego === 1) {
        return registro.puntos + ' puntos';
    }
    if (partida.minijuego === 2) {
        return registro.puntos + ' rondas ganadas';
    }
    return `${registro.puntos} pájaros · ${(registro.tiempo_ms / 1000).toFixed(2)} s · ${registro.personaje}`;
}

function iniciarTransicionFinal() {
    if (faseSesion !== 'juego') {
        return;
    }

    // Mantiene compatibilidad sincrona si el entorno de prueba no provee temporizadores.
    if (typeof setTimeout !== 'function') {
        mostrarFinal();
        return;
    }

    faseSesion = 'transicion-final';
    clearTimeout(temporizadorFinal);

    temporizadorFinal = setTimeout(() => {
        zonaJuego.classList?.add('pantalla-ocultando');
        temporizadorFinal = setTimeout(() => {
            zonaJuego.classList?.remove('pantalla-ocultando');
            mostrarFinal();
        }, DURACION_FADE_MS);
    }, ESPERA_FIN_PAJARO_MS);
}

function mostrarFinal() {
    if (faseSesion !== 'juego' && faseSesion !== 'transicion-final') {
        return;
    }

    faseSesion = 'final';
    zonaJuego.hidden = true;
    entradaJuego.hidden = true;
    finSesion.classList?.add('pantalla-entrando');
    finSesion.hidden = false;

    if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => {
            requestAnimationFrame(() => finSesion.classList?.remove('pantalla-entrando'));
        });
    } else {
        finSesion.classList?.remove('pantalla-entrando');
    }

    const participantes = new Set(resultadosSesion.flatMap(p => p.resultados.map(r => r.id_jugador)));
    document.querySelector('#participantes-final').textContent = [...participantes].map(aliasPorId).join(' · ');
    document.querySelector('#resumen-final').replaceChildren();
    document.querySelector('#titulo-final').textContent = '¡RECORRIDO COMPLETADO!';

    const etiquetasEstado = { victoria: 'Victoria', derrota: 'Derrota', empate: 'Empate' };
    for (const partida of resultadosSesion) {
        const titulo = partida.minijuego === 1
            ? 'Living ' + (partida.modo === 'individual' ? 'individual' : 'competitivo')
            : (partida.minijuego === 2 ? 'Pepino' : 'Pájaros');

        for (const registro of partida.resultados) {
            const estado = etiquetasEstado[registro.resultado] || registro.resultado;
            filaResumen(`${titulo} · ${aliasPorId(registro.id_jugador)}`, `${formatearValorPartida(partida, registro)} · ${estado}`);
        }

        if (partida.rival_cpu) {
            const unidad = partida.minijuego === 2 ? ' rondas ganadas' : ' puntos';
            filaResumen(`${titulo} · Rival`, partida.puntos_cpu + unidad);
        }
    }

    if (!resultadosSesion.length) {
        filaResumen('Partida', 'No hay resultados registrados.');
    }

    window.scrollTo(0, 0);
    actualizarFin();
    monitorFinal = setInterval(actualizarFin, 300);
}

function actualizarFin() {
    const pendientes = pendientesRegistro.size > 0;
    const ocupado = enviandoRegistro;

    estadoFinal.textContent = registroEstado.textContent;
    reintentarFinal.hidden = !pendientes || ocupado;
    nuevaSesion.disabled = ocupado || pendientes;
    if (menuPrincipalFinal) {
        menuPrincipalFinal.disabled = ocupado || pendientes;
    }

    // Consulta el ranking despues de confirmar las escrituras pendientes.
    if (!ocupado && (!rankingCargado || (rankingConPendientes && !pendientes))) {
        guardarComparacionSesion();
        rankingFinal.hidden = false;
        rankingFinal.src = '../ranking/index.html?embed=1&vista=general&v=final1';
        rankingCargado = true;
        rankingConPendientes = pendientes;
    }
}

function reiniciarMismaSesion() {
    if (enviandoRegistro || pendientesRegistro.size) {
        return;
    }

    clearInterval(monitorFinal);
    clearTimeout(temporizadorFinal);
    resultadosSesion.length = 0;
    rankingCargado = false;
    rankingConPendientes = false;
    rankingFinal.hidden = true;
    rankingFinal.src = 'about:blank';

    try {
        sessionStorage.removeItem('contrareloj_comparacion_sesion');
    } catch (_) {}

    gameState = 'MENU';
    controlarAlarmaDeJuego();
    cargarMejorTiempo();
    if (typeof nuevaPartidaSesion === 'function') {
        nuevaPartidaSesion();
    }
    mostrarJuego();
}

reintentarFinal.addEventListener('click', () => enviarPendientesRegistro());
nuevaSesion.addEventListener('click', reiniciarMismaSesion);
if (menuPrincipalFinal) {
    menuPrincipalFinal.addEventListener('click', () => {
        if (!enviandoRegistro && !pendientesRegistro.size) {
            clearInterval(monitorFinal);
            clearTimeout(temporizadorFinal);
            location.reload();
        }
    });
}

// Envoltorios sobre las funciones globales de p5.js para mantener aislada la pantalla activa.
const setupOriginalSesion = setup;
setup = function () {
    setupOriginalSesion();
    const canvas = document.querySelector('canvas');
    if (canvas) {
        zonaJuego.append(canvas);
    }
    motorPreparado = true;
    empezarSesion.disabled = false;
};

const drawOriginalSesion = draw;
draw = function () {
    if (faseSesion !== 'juego' && faseSesion !== 'transicion-final') {
        return;
    }
    drawOriginalSesion();
    if (faseSesion === 'juego' && gameState === 'FIN_PAJARO') {
        iniciarTransicionFinal();
    }
};

const volverMenuOriginalSesion = volverAlMenu;
volverAlMenu = function () {
    if (gameState === 'FIN') {
        gameState = 'MENU_PEPINO';
        controlarAlarmaDeJuego();
    } else if (gameState === 'FIN_PEPINO') {
        gameState = 'ELEGIR_ANIMAL';
    } else {
        volverMenuOriginalSesion();
    }
};

const tecladoOriginalSesion = keyPressed;
const mouseOriginalSesion = mousePressed;
const touchOriginalSesion = touchStarted;

keyPressed = function (evento) {
    if (faseSesion === 'juego') {
        return tecladoOriginalSesion(evento);
    }
};

mousePressed = function (evento) {
    if (faseSesion === 'juego') {
        return mouseOriginalSesion(evento);
    }
};

touchStarted = function (evento) {
    if (faseSesion === 'juego') {
        return touchOriginalSesion(evento);
    }
};

// Ajusta el alto del iframe del ranking a su contenido real.
window.addEventListener('message', evento => {
    if (evento.origin !== location.origin || evento.source !== rankingFinal.contentWindow || evento.data?.tipo !== 'altura-ranking') {
        return;
    }
    const alto = Number(evento.data.alto);
    if (Number.isFinite(alto) && alto >= 0) {
        rankingFinal.style.height = Math.max(120, Math.ceil(alto)) + 'px';
    }
});
