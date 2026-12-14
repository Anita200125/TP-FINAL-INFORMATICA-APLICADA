// Vistas publicas filtradas. Cada categoria conserva sus reglas y sus marcas.
const ANCHO_RANK = 750;
const formatoNumero = new Intl.NumberFormat('es-AR');

let secciones = [];
let todasLasSecciones = [];
let consultaActual = 0;
let errorRanking = false;

const parametrosRanking = new URLSearchParams(location.search);
let vistaRanking = ['juego', 'general', 'pareja'].includes(parametrosRanking.get('vista'))
    ? parametrosRanking.get('vista')
    : 'general';

const categoriasPublicas = {
    general_historico: { titulo: 'Ranking general · todos los jugadores', vista: 'general' },
    living_individual: { titulo: 'Living · Contrarreloj', juego: 1, vista: 'individual' },
    living_cpu: { titulo: 'Living · Desafío de puntos · 1 jugador', juego: 1, vista: 'individual' },
    living_humano: { titulo: 'Living · Desafío de puntos · 2 jugadores', juego: 1, vista: 'jugadores' },
    pepino_cpu: { titulo: 'Pepino · 1 jugador', juego: 2, vista: 'individual' },
    pepino_humano: { titulo: 'Pepino · 2 jugadores', juego: 2, vista: 'jugadores' },
    pajaros_gato: { titulo: 'Pájaros · Gato', juego: 3, vista: 'individual' },
    pajaros_perro: { titulo: 'Pájaros · Perro', juego: 3, vista: 'individual' },
};

const textosCriterio = {
    general: 'Todos los participantes reales con resultados guardados. Éxito = (victorias + ½ empates) / partidas evaluadas × 100. No suma puntos de distintos juegos. La dificultad de las pruebas puede variar.',
    pareja: 'Solo las competencias compartidas por las dos personas de la última partida de esta pestaña. Victoria = 1, empate = ½, derrota = 0. Los juegos individuales no cuentan.',
    juego: 'Mejores marcas históricas del minijuego elegido, separadas por modalidad y personaje. Los empates comparten posición.',
};

function comparacionActual() {
    try {
        const datos = JSON.parse(sessionStorage.getItem('contrareloj_comparacion_sesion') || 'null');
        return datos && Array.isArray(datos.jugadores) && datos.jugadores.length === 2 ? datos : null;
    } catch (_) {
        return null;
    }
}

function comunicarAlturaRanking() {
    if (!document.body.classList.contains('embebido')) {
        return;
    }
    requestAnimationFrame(() => {
        const alto = document.body.getBoundingClientRect().height;
        window.parent.postMessage({ tipo: 'altura-ranking', alto: Math.ceil(alto) + 4 }, location.origin);
    });
}

function aplicarVistaRanking() {
    const juego = Number(document.querySelector('#juego-elegido').value);
    const hayPareja = !!comparacionActual()?.jugadores[0]?.partidas;

    document.querySelector('[data-vista=pareja]').hidden = !hayPareja;
    if (vistaRanking === 'pareja' && !hayPareja) {
        vistaRanking = 'general';
    }

    document.querySelector('#filtro-juego').hidden = vistaRanking !== 'juego';
    document.querySelectorAll('[data-vista]').forEach(boton => {
        boton.setAttribute('aria-pressed', String(boton.dataset.vista === vistaRanking));
    });
    document.querySelector('#criterio').textContent = textosCriterio[vistaRanking];

    const estado = document.querySelector('#estado');
    if (vistaRanking === 'pareja') {
        const comparacion = comparacionActual();
        secciones = comparacion
            ? [{
                id: 'pareja_actual',
                titulo: 'Comparación de esta partida',
                menor: false,
                unidad: 'pts',
                filas: comparacion.jugadores.map(fila => new BarraRanking(fila)),
            }]
            : [];

        if (!comparacion) {
            estado.textContent = 'Disponible al finalizar una partida de dos jugadores reales en esta pestaña.';
        } else if (comparacion.jugadores[0].partidas) {
            const notaGuardado = comparacion.pendientes
                ? 'Resultados locales; guardado pendiente.'
                : 'Resultados de esta partida.';
            estado.textContent = `${comparacion.jugadores[0].partidas} competencias compartidas. ${notaGuardado}`;
        } else {
            estado.textContent = 'Todavía no hay competencias compartidas.';
        }
    } else {
        secciones = todasLasSecciones
            .filter(c => (vistaRanking === 'juego' ? c.juego === juego : c.vista === 'general'))
            .map(c => ({ ...c, filas: c.filas.map(fila => new BarraRanking(fila)) }));

        const jugadoresUnicos = new Set(secciones.flatMap(c => c.filas.map(fila => fila.id_jugador)));
        if (errorRanking) {
            estado.textContent = 'No se pudo consultar el ranking histórico.';
        } else if (jugadoresUnicos.size) {
            estado.textContent = jugadoresUnicos.size + ' jugadores con resultados en esta vista.';
        } else {
            estado.textContent = 'Todavía no hay resultados en esta vista.';
        }
    }

    resizeCanvas(ANCHO_RANK, altoRanking());
    const sinFilasGenerales = vistaRanking === 'general' && !secciones.some(c => c.filas.length);
    document.querySelector('#grafico').hidden = !secciones.length || sinFilasGenerales;
    comunicarAlturaRanking();
}

class BarraRanking {
    constructor(registro) {
        Object.assign(this, registro);
        this.ancho = 0;
    }

    colorPosicion() {
        const coloresPodio = { 1: '#fbbf24', 2: '#cbd5e1', 3: '#d99a65' };
        return coloresPodio[this.posicion] || '#22d3ee';
    }

    formatearDetalle(categoria) {
        if (categoria.id === 'general_historico' || categoria.id === 'pareja_actual') {
            const total = categoria.id === 'general_historico' ? this.evaluadas : this.partidas;
            return `${this.victorias}V · ${this.empates}E · ${this.derrotas}D / ${total}`;
        }
        const sufijo = this.partidas === 1 ? ' partida' : ' partidas';
        const base = formatoNumero.format(this.partidas) + sufijo;
        if (categoria.juego === 3) {
            const textoTiempo = this.mejor_tiempo !== null && this.mejor_tiempo !== undefined
                ? `Mejor tiempo: ${this.mejor_tiempo.toFixed(2)} s`
                : 'Sin mejor tiempo';
            return `${base} · ${textoTiempo}`;
        }
        return base;
    }

    calcularAnchoObjetivo(categoria, anchoMaximo, maximo, minimo) {
        if (categoria.menor) {
            return anchoMaximo * (1 + minimo) / (1 + this.marca);
        }
        const rango = maximo - minimo || 1;
        if (minimo < 0) {
            return anchoMaximo * Math.abs(this.marca) / rango;
        }
        if (categoria.id === 'general_historico') {
            return anchoMaximo * this.marca / 100;
        }
        if (categoria.id === 'pareja_actual') {
            return anchoMaximo * this.marca / Math.max(1, this.partidas);
        }
        return maximo > 0 ? anchoMaximo * this.marca / maximo : 0;
    }

    formatearMarca(categoria) {
        if (this.marca === null) {
            return 'Sin marca';
        }
        if (categoria.menor) {
            return this.marca.toFixed(2) + ' s';
        }
        if (categoria.id === 'general_historico') {
            return this.marca.toLocaleString('es-AR', { maximumFractionDigits: 2 }) + ' %';
        }
        return formatoNumero.format(this.marca) + ' ' + categoria.unidad;
    }

    dibujar(y, categoria, maximo, minimo) {
        const xBarra = 252;
        const anchoBarra = 320;
        const color = this.colorPosicion();

        noStroke();
        fill(color);
        textAlign(LEFT, CENTER);
        textSize(15);
        text(this.posicion === null ? '—' : String(this.posicion).padStart(2, '0'), 17, y + 16);

        fill('#f4f4f5');
        textSize(14);
        text(this.alias, 55, y + 11, 185, 25);

        fill('#b9b5c8');
        textSize(11);
        text(this.formatearDetalle(categoria), 55, y + 39);

        fill('#353447');
        rect(xBarra, y, anchoBarra, 30, 4);

        if (this.marca !== null) {
            const hayNegativos = !categoria.menor && minimo < 0;
            const rango = maximo - minimo || 1;
            const xCero = hayNegativos ? xBarra + anchoBarra * (-minimo / rango) : xBarra;
            const objetivo = this.calcularAnchoObjetivo(categoria, anchoBarra, maximo, minimo);

            this.ancho = lerp(this.ancho, Math.max(0, objetivo), 0.13);
            fill(this.marca < 0 ? '#fb7185' : color);
            const xInicio = hayNegativos && this.marca < 0 ? xCero - this.ancho : xCero;
            rect(xInicio, y, this.ancho, 30, 4);

            if (hayNegativos) {
                stroke('#e4e4e7');
                line(xCero, y, xCero, y + 30);
                noStroke();
            }
        }

        fill(color);
        textSize(13);
        text(this.formatearMarca(categoria), 585, y + 15);

        stroke('#343241');
        line(16, y + 49, 734, y + 49);
        noStroke();
    }
}

function altoRanking() {
    return Math.max(155, 20 + secciones.reduce((h, c) => h + 90 + Math.max(1, c.filas.length) * 55, 0));
}


function subtituloCategoria(categoria) {
    if (categoria.id === 'general_historico') {
        return 'Porcentaje de éxito · V/E/D y partidas evaluadas';
    }
    if (categoria.id === 'pareja_actual') {
        return 'Puntos de competencia · V/E/D y partidas compartidas';
    }
    if (categoria.juego === 3) {
        return 'Mayor cantidad de ' + categoria.unidad + ' · desempate por menor tiempo válido';
    }
    return categoria.menor ? 'Menor tiempo válido' : 'Mayor cantidad de ' + categoria.unidad;
}


async function actualizar() {
    const turno = ++consultaActual;
    const estado = document.querySelector('#estado');
    estado.textContent = 'Consultando resultados…';

    try {
        const json = await pedirJson('../api/ranking_global.php', null, { mensajeError: 'Error del servidor.' });
        if (!Array.isArray(json.datos)) {
            throw Error('Formato de ranking inválido.');
        }
        if (turno !== consultaActual) {
            return;
        }

        todasLasSecciones = json.datos
            .filter(c => categoriasPublicas[c.id])
            .map(c => ({ ...c, ...categoriasPublicas[c.id] }));

        errorRanking = false;
        aplicarVistaRanking();
    } catch (error) {
        if (turno !== consultaActual) {
            return;
        }
        errorRanking = true;
        todasLasSecciones = [];
        aplicarVistaRanking();
        if (vistaRanking !== 'pareja') {
            estado.textContent = 'No se pudo consultar el ranking. ' + error.message;
        }
    }
}

function setup() {
    if (parametrosRanking.get('embed') === '1') {
        document.body.classList.add('embebido');
    }

    const lienzo = createCanvas(ANCHO_RANK, 155);
    lienzo.parent('grafico');
    textFont('monospace');

    document.querySelectorAll('[data-vista]').forEach(boton => {
        boton.addEventListener('click', () => {
            vistaRanking = boton.dataset.vista;
            aplicarVistaRanking();
        });
    });

    document.querySelector('#juego-elegido').addEventListener('change', aplicarVistaRanking);
    aplicarVistaRanking();

    if (document.body.classList.contains('embebido') && typeof ResizeObserver !== 'undefined') {
        new ResizeObserver(comunicarAlturaRanking).observe(document.body);
    }

    window.addEventListener('focus', actualizar);
    window.addEventListener('storage', evento => {
        if (evento.key === 'contrareloj_ranking_actualizado') {
            actualizar();
        }
    });

    actualizar();
}

function draw() {
    background('#1d1b29');
    let y = 17;

    for (const categoria of secciones) {
        noStroke();
        fill('#fbbf24');
        textSize(16);
        textAlign(LEFT, CENTER);
        text(categoria.titulo.toUpperCase(), 16, y + 15);

        fill('#c9c4d3');
        textSize(12);
        text(subtituloCategoria(categoria), 16, y + 40);

        const valores = categoria.filas.filter(f => f.marca !== null).map(f => f.marca);
        const maximo = valores.reduce((m, v) => Math.max(m, v), 0);
        const minimo = categoria.menor
            ? (valores.length ? valores.reduce((m, v) => Math.min(m, v), Infinity) : 0)
            : valores.reduce((m, v) => Math.min(m, v), 0);

        if (!categoria.filas.length) {
            fill('#b9b5c8');
            textSize(14);
            text('Sin resultados todavía.', 17, y + 79);
        }

        categoria.filas.forEach((fila, indice) => fila.dibujar(y + 62 + indice * 55, categoria, maximo, minimo));
        y += 90 + Math.max(1, categoria.filas.length) * 55;
    }
}
