// Pruebas de API para api/jugadores.php: filtros, validaciones, CSRF y conteo de partidas en MariaDB.
const crypto = require('node:crypto');
const { test, expect } = require('@playwright/test');
const {
    verificarEsquema,
    obtenerJugadorPorId,
    limpiarJugadoresDePrueba,
    cerrarPool,
} = require('../helpers/db');
const {
    fechaHoyIso,
    iniciarSesionConCsrf,
    crearJugador,
    eliminarJugador,
    enviarResultado,
} = require('../helpers/api');

test.describe('API jugadores.php — Consultas, validaciones y MariaDB', () => {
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

    test('GET lista jugadores, filtra por ?buscar= (nombre y alias) y consulta por ?id=', async ({ request }) => {
        const marca = Date.now().toString().slice(-6);
        const jugador = await crearJugador(request, csrf, {
            nombre: `PW_TEST_BuscarNombre_${marca}`,
            alias: `PW_Alias_${marca}`,
            edad: 24,
        });
        idsParaLimpiar.push(jugador.id);

        const resLista = await request.get('api/jugadores.php');
        expect(resLista.status()).toBe(200);
        const bodyLista = await resLista.json();
        expect(bodyLista.ok).toBe(true);
        expect(bodyLista.datos.some(j => j.id_jugador === jugador.id)).toBe(true);

        const resPorNombre = await request.get(`api/jugadores.php?buscar=BuscarNombre_${marca}`);
        expect(resPorNombre.status()).toBe(200);
        const bodyPorNombre = await resPorNombre.json();
        expect(bodyPorNombre.datos.map(j => j.id_jugador)).toEqual([jugador.id]);

        const resPorAlias = await request.get(`api/jugadores.php?buscar=PW_Alias_${marca}`);
        expect(resPorAlias.status()).toBe(200);
        const bodyPorAlias = await resPorAlias.json();
        expect(bodyPorAlias.datos.map(j => j.id_jugador)).toEqual([jugador.id]);

        const resSinMatch = await request.get(`api/jugadores.php?buscar=INEXISTENTE_${marca}`);
        expect(resSinMatch.status()).toBe(200);
        expect((await resSinMatch.json()).datos).toHaveLength(0);

        const resPorId = await request.get(`api/jugadores.php?id=${jugador.id}`);
        expect(resPorId.status()).toBe(200);
        expect((await resPorId.json()).datos[0]).toMatchObject({
            id_jugador: jugador.id,
            nombre: jugador.nombre,
            alias: jugador.alias,
            edad: 24,
            cantidad_partidas: 0,
        });

        const resIdInexistente = await request.get('api/jugadores.php?id=999999999');
        expect(resIdInexistente.status()).toBe(404);
    });

    test('POST alta, editar y eliminar actualizan MariaDB y cantidad_partidas cuenta por id_partida unico', async ({ request }) => {
        const jugador = await crearJugador(request, csrf, { edad: 21 });
        idsParaLimpiar.push(jugador.id);

        const enDbInicial = await obtenerJugadorPorId(jugador.id);
        expect(enDbInicial).toMatchObject({ nombre: jugador.nombre, alias: jugador.alias, edad: 21 });

        const resEditar = await request.post('api/jugadores.php', {
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': csrf,
            },
            data: {
                accion: 'editar',
                id: jugador.id,
                nombre: `${jugador.nombre}_Edit`,
                alias: `${jugador.alias}_E`,
                edad: 30,
                fecha: fechaHoyIso(),
            },
        });
        expect(resEditar.status()).toBe(200);

        const enDbEditado = await obtenerJugadorPorId(jugador.id);
        expect(enDbEditado).toMatchObject({
            nombre: `${jugador.nombre}_Edit`,
            alias: `${jugador.alias}_E`,
            edad: 30,
        });

        // Guardar 3 minijuegos bajo el mismo id_partida: cantidad_partidas debe contar 1.
        const idPartida = crypto.randomUUID();
        for (const payload of [
            {
                id_partida: idPartida,
                minijuego: 1,
                modo: 'individual',
                resultados: [{ id_jugador: jugador.id, puntos: null, tiempo_ms: 14000, personaje: 'persona', resultado: 'victoria' }],
            },
            {
                id_partida: idPartida,
                minijuego: 2,
                modo: 'competitivo',
                rival_cpu: true,
                puntos_cpu: 1,
                resultados: [{ id_jugador: jugador.id, puntos: 4, tiempo_ms: null, personaje: 'persona', resultado: 'victoria' }],
            },
            {
                id_partida: idPartida,
                minijuego: 3,
                modo: 'individual',
                resultados: [{ id_jugador: jugador.id, puntos: 8, tiempo_ms: 16000, personaje: 'gato', resultado: 'victoria' }],
            },
        ]) {
            expect((await enviarResultado(request, csrf, payload)).status).toBe(201);
        }

        const resConPartida = await request.get(`api/jugadores.php?id=${jugador.id}`);
        expect((await resConPartida.json()).datos[0].cantidad_partidas).toBe(1);

        const resEliminar = await eliminarJugador(request, csrf, jugador.id);
        expect(resEliminar.status).toBe(200);
        expect(await obtenerJugadorPorId(jugador.id)).toBeNull();
    });

    test('Rechaza entradas invalidas (422) y peticiones sin token CSRF (403)', async ({ request }) => {
        const sinCsrf = await request.post('api/jugadores.php', {
            headers: { 'Content-Type': 'application/json' },
            data: {
                accion: 'alta',
                nombre: 'PW_TEST_SinCsrf',
                alias: 'PW_NoCsrf',
                edad: 20,
                fecha: fechaHoyIso(),
            },
        });
        expect(sinCsrf.status()).toBe(403);

        const casosInvalidos = [
            { accion: 'alta', nombre: '   ', alias: 'Valido', edad: 20, fecha: fechaHoyIso() },
            { accion: 'alta', nombre: 'A'.repeat(101), alias: 'Valido', edad: 20, fecha: fechaHoyIso() },
            { accion: 'alta', nombre: 'Valido', alias: '', edad: 20, fecha: fechaHoyIso() },
            { accion: 'alta', nombre: 'Valido', alias: 'B'.repeat(51), edad: 20, fecha: fechaHoyIso() },
            { accion: 'alta', nombre: 'Valido', alias: 'Alias', edad: 0, fecha: fechaHoyIso() },
            { accion: 'alta', nombre: 'Valido', alias: 'Alias', edad: 121, fecha: fechaHoyIso() },
            { accion: 'alta', nombre: 'Valido', alias: 'Alias', edad: 'abc', fecha: fechaHoyIso() },
            { accion: 'alta', nombre: 'Valido', alias: 'Alias', edad: 22, fecha: '2026-02-30' },
            { accion: 'desconocida', nombre: 'Valido', alias: 'Alias', edad: 22, fecha: fechaHoyIso() },
        ];

        for (const payload of casosInvalidos) {
            const res = await request.post('api/jugadores.php', {
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRF-Token': csrf,
                },
                data: payload,
            });
            expect(res.status()).toBe(422);
            expect((await res.json()).ok).toBe(false);
        }
    });
});
