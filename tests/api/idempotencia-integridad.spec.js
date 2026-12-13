// Pruebas de idempotencia, rollback atomico, concurrencia FOR UPDATE y borrado en cascada en MariaDB.
const crypto = require('node:crypto');
const { test, expect } = require('@playwright/test');
const {
    verificarEsquema,
    obtenerResultadosPorPartida,
    contarResultadosPorJugador,
    limpiarJugadoresDePrueba,
    cerrarPool,
} = require('../helpers/db');
const {
    iniciarSesionConCsrf,
    crearJugador,
    eliminarJugador,
    enviarResultado,
} = require('../helpers/api');

test.describe('API resultados.php — Idempotencia, transacciones y concurrencia en MariaDB', () => {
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

    test('Idempotencia: reenviar el mismo id_partida con datos identicos responde 200 sin duplicar filas', async ({ request }) => {
        const jugador = await crearJugador(request, csrf);
        idsParaLimpiar.push(jugador.id);

        const idPartida = crypto.randomUUID();
        const payload = {
            id_partida: idPartida,
            minijuego: 3,
            modo: 'individual',
            resultados: [
                { id_jugador: jugador.id, puntos: 8, tiempo_ms: 21500, personaje: 'gato', resultado: 'victoria' },
            ],
        };

        const primerIntento = await enviarResultado(request, csrf, payload);
        expect(primerIntento.status).toBe(201);
        expect(primerIntento.body.ok).toBe(true);

        const segundoIntento = await enviarResultado(request, csrf, payload);
        expect(segundoIntento.status).toBe(200);
        expect(segundoIntento.body.ok).toBe(true);

        const filas = await obtenerResultadosPorPartida(idPartida);
        expect(filas).toHaveLength(1);
        expect(filas[0].puntos).toBe(8);
    });

    test('Conflicto 409: reutilizar un id_partida con distinto resultado falla y conserva el original', async ({ request }) => {
        const jugador = await crearJugador(request, csrf);
        idsParaLimpiar.push(jugador.id);

        const idPartida = crypto.randomUUID();
        const original = {
            id_partida: idPartida,
            minijuego: 1,
            modo: 'competitivo',
            rival_cpu: true,
            puntos_cpu: 2,
            resultados: [
                { id_jugador: jugador.id, puntos: 6, tiempo_ms: 45000, personaje: 'persona', resultado: 'victoria' },
            ],
        };

        const resOriginal = await enviarResultado(request, csrf, original);
        expect(resOriginal.status).toBe(201);

        const alterado = {
            ...original,
            resultados: [
                { id_jugador: jugador.id, puntos: 9, tiempo_ms: 45000, personaje: 'persona', resultado: 'victoria' },
            ],
        };

        const resConflicto = await enviarResultado(request, csrf, alterado);
        expect(resConflicto.status).toBe(409);
        expect(resConflicto.body.ok).toBe(false);

        const filas = await obtenerResultadosPorPartida(idPartida);
        expect(filas).toHaveLength(1);
        expect(filas[0].puntos).toBe(6);
    });

    test('Atomicidad transaccional: si el segundo jugador no existe (404), revierte el jugador 1 en MariaDB', async ({ request }) => {
        const jugadorValido = await crearJugador(request, csrf);
        idsParaLimpiar.push(jugadorValido.id);

        const idPartida = crypto.randomUUID();
        const res = await enviarResultado(request, csrf, {
            id_partida: idPartida,
            minijuego: 2,
            modo: 'competitivo',
            resultados: [
                { id_jugador: jugadorValido.id, puntos: 3, tiempo_ms: null, personaje: 'persona', resultado: 'victoria' },
                { id_jugador: 999999999, puntos: 2, tiempo_ms: null, personaje: 'persona', resultado: 'derrota' },
            ],
        });

        expect(res.status).toBe(404);
        expect(res.body.ok).toBe(false);

        const filas = await obtenerResultadosPorPartida(idPartida);
        expect(filas).toHaveLength(0);
        expect(await contarResultadosPorJugador(jugadorValido.id)).toBe(0);
    });

    test('Concurrencia FOR UPDATE: 3 envios simultaneos del mismo id_partida no generan 500 ni duplicados', async ({ request }) => {
        const jugadorA = await crearJugador(request, csrf);
        const jugadorB = await crearJugador(request, csrf);
        idsParaLimpiar.push(jugadorA.id, jugadorB.id);

        const idPartida = crypto.randomUUID();
        const payload = {
            id_partida: idPartida,
            minijuego: 1,
            modo: 'competitivo',
            resultados: [
                { id_jugador: jugadorA.id, puntos: 5, tiempo_ms: 45000, personaje: 'persona', resultado: 'victoria' },
                { id_jugador: jugadorB.id, puntos: 1, tiempo_ms: 45000, personaje: 'persona', resultado: 'derrota' },
            ],
        };

        const respuestas = await Promise.all([
            enviarResultado(request, csrf, payload),
            enviarResultado(request, csrf, payload),
            enviarResultado(request, csrf, payload),
        ]);

        const estados = respuestas.map(r => r.status);
        expect(estados.every(s => s === 200 || s === 201)).toBe(true);
        expect(estados.filter(s => s === 201)).toHaveLength(1);

        const filas = await obtenerResultadosPorPartida(idPartida);
        expect(filas).toHaveLength(2);
    });

    test('Integridad referencial ON DELETE CASCADE: eliminar un jugador borra sus resultados en MariaDB', async ({ request }) => {
        const jugador = await crearJugador(request, csrf);
        idsParaLimpiar.push(jugador.id);

        const idPartida = crypto.randomUUID();
        const resGuardar = await enviarResultado(request, csrf, {
            id_partida: idPartida,
            minijuego: 1,
            modo: 'individual',
            resultados: [
                { id_jugador: jugador.id, puntos: null, tiempo_ms: 28000, personaje: 'persona', resultado: 'victoria' },
            ],
        });
        expect(resGuardar.status).toBe(201);
        expect(await contarResultadosPorJugador(jugador.id)).toBe(1);

        const resEliminar = await eliminarJugador(request, csrf, jugador.id);
        expect(resEliminar.status).toBe(200);
        expect(resEliminar.body.ok).toBe(true);

        expect(await contarResultadosPorJugador(jugador.id)).toBe(0);
        expect(await obtenerResultadosPorPartida(idPartida)).toHaveLength(0);
    });

    test('Un mismo id_partida agrupa los 3 minijuegos de un jugador y mantiene 409 por minijuego', async ({ request }) => {
        const jugador = await crearJugador(request, csrf);
        idsParaLimpiar.push(jugador.id);

        const idPartida = crypto.randomUUID();
        const r1 = await enviarResultado(request, csrf, {
            id_partida: idPartida,
            minijuego: 1,
            modo: 'individual',
            resultados: [{ id_jugador: jugador.id, puntos: null, tiempo_ms: 19000, personaje: 'persona', resultado: 'victoria' }],
        });
        const r2 = await enviarResultado(request, csrf, {
            id_partida: idPartida,
            minijuego: 2,
            modo: 'competitivo',
            rival_cpu: true,
            puntos_cpu: 1,
            resultados: [{ id_jugador: jugador.id, puntos: 4, tiempo_ms: null, personaje: 'persona', resultado: 'victoria' }],
        });
        const r3 = await enviarResultado(request, csrf, {
            id_partida: idPartida,
            minijuego: 3,
            modo: 'individual',
            resultados: [{ id_jugador: jugador.id, puntos: 8, tiempo_ms: 15000, personaje: 'gato', resultado: 'victoria' }],
        });

        expect(r1.status).toBe(201);
        expect(r2.status).toBe(201);
        expect(r3.status).toBe(201);

        const filas = await obtenerResultadosPorPartida(idPartida);
        expect(filas).toHaveLength(3);
        expect(filas.map(f => f.minijuego).sort()).toEqual([1, 2, 3]);

        // Alterar el minijuego 2 del mismo id_partida debe seguir fallando con 409.
        const r2Conflicto = await enviarResultado(request, csrf, {
            id_partida: idPartida,
            minijuego: 2,
            modo: 'competitivo',
            rival_cpu: true,
            puntos_cpu: 2,
            resultados: [{ id_jugador: jugador.id, puntos: 3, tiempo_ms: null, personaje: 'persona', resultado: 'victoria' }],
        });
        expect(r2Conflicto.status).toBe(409);
    });
});
