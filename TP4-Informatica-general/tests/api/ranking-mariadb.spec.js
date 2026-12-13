// Pruebas de consistencia entre MariaDB (resultados_partidas), ABM agrupado y api/ranking_global.php.
const crypto = require('node:crypto');
const { test, expect } = require('@playwright/test');
const {
    verificarEsquema,
    obtenerResultadosPorJugador,
    limpiarJugadoresDePrueba,
    cerrarPool,
} = require('../helpers/db');
const {
    fechaHoyIso,
    iniciarSesionConCsrf,
    crearJugador,
    obtenerResultadosAbm,
    enviarResultadoAbm,
    enviarResultado,
    obtenerRankingGlobal,
} = require('../helpers/api');

test.describe('API ranking_global.php y ABM agrupado — Consistencia contra MariaDB', () => {
    const idsParaLimpiar = [];
    let csrf = '';

    test.beforeAll(async () => {
        await verificarEsquema();
    });

    test.beforeEach(async ({ request }) => {
        csrf = await iniciarSesionConCsrf(request);
    });

    test.afterAll(async () => {
        await limpiarJugadoresDePrueba(idsParaLimpiar);
        await cerrarPool();
    });

    test('Calcula mejores marcas, negativos, empates y el ABM agrupa la partida sumando puntaje y tiempo total', async ({ request }) => {
        const j1 = await crearJugador(request, csrf, { alias: `PW_RK1_${Date.now().toString().slice(-4)}` });
        const j2 = await crearJugador(request, csrf, { alias: `PW_RK2_${Date.now().toString().slice(-4)}` });
        idsParaLimpiar.push(j1.id, j2.id);

        const idRecorridoCompartido = crypto.randomUUID();

        const partidas = [
            // Recorrido 1 de j1 y j2 con id_partida unico compartido.
            {
                id_partida: idRecorridoCompartido,
                minijuego: 1,
                modo: 'individual',
                resultados: [{ id_jugador: j1.id, puntos: null, tiempo_ms: 18000, personaje: 'persona', resultado: 'victoria' }],
            },
            {
                id_partida: idRecorridoCompartido,
                minijuego: 2,
                modo: 'competitivo',
                resultados: [
                    { id_jugador: j1.id, puntos: 3, tiempo_ms: null, personaje: 'persona', resultado: 'victoria' },
                    { id_jugador: j2.id, puntos: 2, tiempo_ms: null, personaje: 'persona', resultado: 'derrota' },
                ],
            },
            {
                id_partida: idRecorridoCompartido,
                minijuego: 3,
                modo: 'individual',
                resultados: [{ id_jugador: j1.id, puntos: 8, tiempo_ms: 14000, personaje: 'gato', resultado: 'victoria' }],
            },
            // Segunda partida de j1 (Living 1J mas lento y Living CPU negativo).
            {
                id_partida: crypto.randomUUID(),
                minijuego: 1,
                modo: 'individual',
                resultados: [{ id_jugador: j1.id, puntos: null, tiempo_ms: 30000, personaje: 'persona', resultado: 'victoria' }],
            },
            {
                id_partida: crypto.randomUUID(),
                minijuego: 1,
                modo: 'competitivo',
                rival_cpu: true,
                puntos_cpu: 1,
                resultados: [{ id_jugador: j1.id, puntos: -2, tiempo_ms: 45000, personaje: 'persona', resultado: 'derrota' }],
            },
            {
                id_partida: crypto.randomUUID(),
                minijuego: 1,
                modo: 'competitivo',
                rival_cpu: true,
                puntos_cpu: 1,
                resultados: [{ id_jugador: j1.id, puntos: -5, tiempo_ms: 45000, personaje: 'persona', resultado: 'derrota' }],
            },
            // Empate de j2 en Living 1J (18s) y victoria en Pajaros (9 aves).
            {
                id_partida: crypto.randomUUID(),
                minijuego: 1,
                modo: 'individual',
                resultados: [{ id_jugador: j2.id, puntos: null, tiempo_ms: 18000, personaje: 'persona', resultado: 'victoria' }],
            },
            {
                id_partida: crypto.randomUUID(),
                minijuego: 3,
                modo: 'individual',
                resultados: [{ id_jugador: j2.id, puntos: 9, tiempo_ms: 25000, personaje: 'gato', resultado: 'victoria' }],
            },
        ];

        for (const partida of partidas) {
            const res = await enviarResultado(request, csrf, partida);
            expect(res.status).toBe(201);
        }

        const categorias = await obtenerRankingGlobal(request);
        const buscarFila = (idCategoria, idJugador) => {
            const cat = categorias.find(c => c.id === idCategoria);
            expect(cat).toBeTruthy();
            return cat.filas.find(f => f.id_jugador === idJugador);
        };

        const fila1J_j1 = buscarFila('living_individual', j1.id);
        const fila1J_j2 = buscarFila('living_individual', j2.id);
        expect(fila1J_j1.marca).toBe(18);
        expect(fila1J_j2.marca).toBe(18);
        expect(fila1J_j1.posicion).toBe(fila1J_j2.posicion);
        expect(fila1J_j1.partidas).toBe(2);

        const filaCpu_j1 = buscarFila('living_cpu', j1.id);
        expect(filaCpu_j1.marca).toBe(-2);
        expect(filaCpu_j1.partidas).toBe(2);

        expect(buscarFila('pepino_humano', j1.id).marca).toBe(3);
        expect(buscarFila('pepino_humano', j2.id).marca).toBe(2);
        expect(buscarFila('pajaros_gato', j2.id).marca).toBe(9);

        const genJ1 = buscarFila('general_historico', j1.id);
        const genJ2 = buscarFila('general_historico', j2.id);
        expect(genJ1.evaluadas).toBe(6);
        expect(genJ1.marca).toBeCloseTo(400 / 6, 5);
        expect(genJ2.evaluadas).toBe(3);
        expect(genJ2.marca).toBeCloseTo(200 / 3, 5);

        // El listado ABM agrupa los 3 minijuegos de idRecorridoCompartido para j1 y suma puntaje/tiempo.
        const abmJ1 = await obtenerResultadosAbm(request, { id_jugador: j1.id });
        expect(abmJ1.status).toBe(200);
        expect(abmJ1.body.datos).toHaveLength(4);

        const partidaAgrupada = abmJ1.body.datos.find(p => p.id_partida === idRecorridoCompartido);
        expect(partidaAgrupada).toMatchObject({
            id_partida: idRecorridoCompartido,
            id_jugador: j1.id,
            cantidad_minijuegos: 3,
            puntaje_total: 11,
            tiempo_total_ms: 32000,
        });
    });

    test('ABM agrupado: permite alta, edicion y eliminacion de una partida de 3 minijuegos en MariaDB', async ({ request }) => {
        const jugador = await crearJugador(request, csrf);
        idsParaLimpiar.push(jugador.id);

        const resAlta = await enviarResultadoAbm(request, csrf, {
            accion: 'alta',
            id_jugador: jugador.id,
            fecha: fechaHoyIso(),
            j1_activo: '1',
            j1_modo: 'individual',
            j1_resultado: 'victoria',
            j1_tiempo_ms: 12000,
            j1_rival_tipo: 'ninguno',
            j2_activo: '1',
            j2_puntos: 4,
            j2_resultado: 'victoria',
            j2_rival_tipo: 'cpu',
            j2_puntos_rival: 1,
            j3_activo: '1',
            j3_personaje: 'perro',
            j3_puntos: 8,
            j3_tiempo_ms: 20000,
            j3_resultado: 'victoria',
        });
        expect(resAlta.status).toBe(201);
        const idPartida = resAlta.body.datos.id_partida;

        let filasDb = await obtenerResultadosPorJugador(jugador.id);
        expect(filasDb).toHaveLength(3);
        expect(filasDb.every(f => f.id_partida === idPartida)).toBe(true);

        const resEditar = await enviarResultadoAbm(request, csrf, {
            accion: 'editar',
            id_partida: idPartida,
            id_jugador: jugador.id,
            fecha: fechaHoyIso(),
            j1_activo: '1',
            j1_modo: 'individual',
            j1_resultado: 'victoria',
            j1_tiempo_ms: 10000,
            j1_rival_tipo: 'ninguno',
            j2_activo: '1',
            j2_puntos: 5,
            j2_resultado: 'victoria',
            j2_rival_tipo: 'cpu',
            j2_puntos_rival: 0,
            j3_activo: '1',
            j3_personaje: 'gato',
            j3_puntos: 9,
            j3_tiempo_ms: 15000,
            j3_resultado: 'victoria',
        });
        expect(resEditar.status).toBe(200);

        const abm = await obtenerResultadosAbm(request, { id_partida: idPartida, id_jugador: jugador.id });
        expect(abm.body.datos[0]).toMatchObject({
            puntaje_total: 14,
            tiempo_total_ms: 25000,
            cantidad_minijuegos: 3,
        });

        const resEliminar = await enviarResultadoAbm(request, csrf, {
            accion: 'eliminar',
            id_partida: idPartida,
            id_jugador: jugador.id,
        });
        expect(resEliminar.status).toBe(200);
        expect(await obtenerResultadosPorJugador(jugador.id)).toHaveLength(0);
    });
});
