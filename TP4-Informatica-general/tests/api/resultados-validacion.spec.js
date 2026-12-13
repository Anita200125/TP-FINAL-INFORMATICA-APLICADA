// Pruebas de validacion de reglas de negocio y persistencia en MariaDB para api/resultados.php.
const crypto = require('node:crypto');
const { test, expect } = require('@playwright/test');
const {
    verificarEsquema,
    obtenerResultadosPorPartida,
    limpiarJugadoresDePrueba,
    cerrarPool,
} = require('../helpers/db');
const {
    iniciarSesionConCsrf,
    crearJugador,
    enviarResultado,
} = require('../helpers/api');

test.describe('API resultados.php — Validaciones por minijuego y persistencia en MariaDB', () => {
    const idsParaLimpiar = [];
    let csrf = '';
    let jugadorA = null;
    let jugadorB = null;

    test.beforeAll(async ({ request }) => {
        await verificarEsquema();
        const csrfInicial = await iniciarSesionConCsrf(request);
        jugadorA = await crearJugador(request, csrfInicial, { alias: `PW_VA_${Date.now().toString().slice(-5)}` });
        jugadorB = await crearJugador(request, csrfInicial, { alias: `PW_VB_${Date.now().toString().slice(-5)}` });
        idsParaLimpiar.push(jugadorA.id, jugadorB.id);
    });

    test.beforeEach(async ({ request }) => {
        csrf = await iniciarSesionConCsrf(request);
    });

    test.afterAll(async () => {
        await limpiarJugadoresDePrueba(idsParaLimpiar);
        await cerrarPool();
    });

    test('Living individual (1J): guarda victoria por tiempo y derrota en MariaDB', async ({ request }) => {
        const idVictoria = crypto.randomUUID();
        const resVictoria = await enviarResultado(request, csrf, {
            id_partida: idVictoria,
            minijuego: 1,
            modo: 'individual',
            resultados: [{
                id_jugador: jugadorA.id,
                puntos: null,
                tiempo_ms: 32500,
                personaje: 'persona',
                resultado: 'victoria',
            }],
        });

        expect(resVictoria.status).toBe(201);
        expect(resVictoria.body.ok).toBe(true);

        const filasVictoria = await obtenerResultadosPorPartida(idVictoria);
        expect(filasVictoria).toHaveLength(1);
        expect(filasVictoria[0]).toMatchObject({
            id_partida: idVictoria,
            id_jugador: jugadorA.id,
            minijuego: 1,
            modo: 'individual',
            personaje: 'persona',
            puntos: null,
            tiempo_ms: 32500,
            resultado: 'victoria',
            rival_tipo: 'ninguno',
            puntos_rival: null,
        });

        const idDerrota = crypto.randomUUID();
        const resDerrota = await enviarResultado(request, csrf, {
            id_partida: idDerrota,
            minijuego: 1,
            modo: 'individual',
            resultados: [{
                id_jugador: jugadorA.id,
                puntos: null,
                tiempo_ms: 90000,
                personaje: 'persona',
                resultado: 'derrota',
            }],
        });

        expect(resDerrota.status).toBe(201);
        const filasDerrota = await obtenerResultadosPorPartida(idDerrota);
        expect(filasDerrota).toHaveLength(1);
        expect(filasDerrota[0].resultado).toBe('derrota');
        expect(filasDerrota[0].tiempo_ms).toBe(90000);
    });

    test('Living individual (1J): rechaza (422) puntos no nulos, empate, tiempo incompatible y personaje invalido', async ({ request }) => {
        const casosInvalidos = [
            { puntos: 5, tiempo_ms: 20000, personaje: 'persona', resultado: 'victoria' },
            { puntos: null, tiempo_ms: 40000, personaje: 'persona', resultado: 'empate' },
            { puntos: null, tiempo_ms: 95000, personaje: 'persona', resultado: 'victoria' },
            { puntos: null, tiempo_ms: 85000, personaje: 'persona', resultado: 'derrota' },
            { puntos: null, tiempo_ms: 25000, personaje: 'gato', resultado: 'victoria' },
        ];

        for (const registro of casosInvalidos) {
            const idPartida = crypto.randomUUID();
            const res = await enviarResultado(request, csrf, {
                id_partida: idPartida,
                minijuego: 1,
                modo: 'individual',
                resultados: [{ id_jugador: jugadorA.id, ...registro }],
            });
            expect(res.status).toBe(422);
            expect(res.body.ok).toBe(false);
            expect(await obtenerResultadosPorPartida(idPartida)).toHaveLength(0);
        }
    });

    test('Living competitivo (2J humanos): guarda puntos negativos y empate en MariaDB', async ({ request }) => {
        const idNegativos = crypto.randomUUID();
        const resNegativos = await enviarResultado(request, csrf, {
            id_partida: idNegativos,
            minijuego: 1,
            modo: 'competitivo',
            resultados: [
                { id_jugador: jugadorA.id, puntos: -5, tiempo_ms: 45000, personaje: 'persona', resultado: 'victoria' },
                { id_jugador: jugadorB.id, puntos: -12, tiempo_ms: 45000, personaje: 'persona', resultado: 'derrota' },
            ],
        });

        expect(resNegativos.status).toBe(201);
        const filas = await obtenerResultadosPorPartida(idNegativos);
        expect(filas).toHaveLength(2);
        const filaA = filas.find(f => f.id_jugador === jugadorA.id);
        const filaB = filas.find(f => f.id_jugador === jugadorB.id);

        expect(filaA).toMatchObject({ puntos: -5, tiempo_ms: 45000, resultado: 'victoria', rival_tipo: 'humano', puntos_rival: null });
        expect(filaB).toMatchObject({ puntos: -12, tiempo_ms: 45000, resultado: 'derrota', rival_tipo: 'humano', puntos_rival: null });

        const idEmpate = crypto.randomUUID();
        const resEmpate = await enviarResultado(request, csrf, {
            id_partida: idEmpate,
            minijuego: 1,
            modo: 'competitivo',
            resultados: [
                { id_jugador: jugadorA.id, puntos: 4, tiempo_ms: 45000, personaje: 'persona', resultado: 'empate' },
                { id_jugador: jugadorB.id, puntos: 4, tiempo_ms: 45000, personaje: 'persona', resultado: 'empate' },
            ],
        });
        expect(resEmpate.status).toBe(201);
        const filasEmpate = await obtenerResultadosPorPartida(idEmpate);
        expect(filasEmpate.every(f => f.resultado === 'empate')).toBe(true);
    });

    test('Living competitivo contra CPU: guarda 1 sola fila humana con rival_tipo=cpu y puntos_rival', async ({ request }) => {
        const idPartida = crypto.randomUUID();
        const res = await enviarResultado(request, csrf, {
            id_partida: idPartida,
            minijuego: 1,
            modo: 'competitivo',
            rival_cpu: true,
            puntos_cpu: 7,
            resultados: [
                { id_jugador: jugadorA.id, puntos: 3, tiempo_ms: 45000, personaje: 'persona', resultado: 'derrota' },
            ],
        });

        expect(res.status).toBe(201);
        const filas = await obtenerResultadosPorPartida(idPartida);
        expect(filas).toHaveLength(1);
        expect(filas[0]).toMatchObject({
            id_jugador: jugadorA.id,
            minijuego: 1,
            modo: 'competitivo',
            puntos: 3,
            tiempo_ms: 45000,
            resultado: 'derrota',
            rival_tipo: 'cpu',
            puntos_rival: 7,
        });
    });

    test('Living competitivo: rechaza (422) tiempo != 45000, jugador repetido, ganador falso o cpu en individual', async ({ request }) => {
        const payloadsInvalidos = [
            {
                id_partida: crypto.randomUUID(),
                minijuego: 1,
                modo: 'competitivo',
                resultados: [
                    { id_jugador: jugadorA.id, puntos: 4, tiempo_ms: 30000, personaje: 'persona', resultado: 'victoria' },
                    { id_jugador: jugadorB.id, puntos: 1, tiempo_ms: 30000, personaje: 'persona', resultado: 'derrota' },
                ],
            },
            {
                id_partida: crypto.randomUUID(),
                minijuego: 1,
                modo: 'competitivo',
                resultados: [
                    { id_jugador: jugadorA.id, puntos: 4, tiempo_ms: 45000, personaje: 'persona', resultado: 'victoria' },
                    { id_jugador: jugadorA.id, puntos: 1, tiempo_ms: 45000, personaje: 'persona', resultado: 'derrota' },
                ],
            },
            {
                id_partida: crypto.randomUUID(),
                minijuego: 1,
                modo: 'competitivo',
                resultados: [
                    { id_jugador: jugadorA.id, puntos: 1, tiempo_ms: 45000, personaje: 'persona', resultado: 'victoria' },
                    { id_jugador: jugadorB.id, puntos: 8, tiempo_ms: 45000, personaje: 'persona', resultado: 'derrota' },
                ],
            },
            {
                id_partida: crypto.randomUUID(),
                minijuego: 1,
                modo: 'individual',
                rival_cpu: true,
                puntos_cpu: 2,
                resultados: [
                    { id_jugador: jugadorA.id, puntos: null, tiempo_ms: 20000, personaje: 'persona', resultado: 'victoria' },
                ],
            },
        ];

        for (const payload of payloadsInvalidos) {
            const res = await enviarResultado(request, csrf, payload);
            expect(res.status).toBe(422);
            expect(await obtenerResultadosPorPartida(payload.id_partida)).toHaveLength(0);
        }
    });

    test('Pepino (minijuego 2): guarda duelos 2J y CPU con tiempo_ms=null y rechaza inconsistencias', async ({ request }) => {
        const idHumano = crypto.randomUUID();
        const resHumano = await enviarResultado(request, csrf, {
            id_partida: idHumano,
            minijuego: 2,
            modo: 'competitivo',
            resultados: [
                { id_jugador: jugadorA.id, puntos: 3, tiempo_ms: null, personaje: 'persona', resultado: 'victoria' },
                { id_jugador: jugadorB.id, puntos: 2, tiempo_ms: null, personaje: 'persona', resultado: 'derrota' },
            ],
        });
        expect(resHumano.status).toBe(201);
        const filasHumano = await obtenerResultadosPorPartida(idHumano);
        expect(filasHumano).toHaveLength(2);
        expect(filasHumano.every(f => f.tiempo_ms === null && f.rival_tipo === 'humano')).toBe(true);

        const idCpu = crypto.randomUUID();
        const resCpu = await enviarResultado(request, csrf, {
            id_partida: idCpu,
            minijuego: 2,
            modo: 'competitivo',
            rival_cpu: true,
            puntos_cpu: 3,
            resultados: [
                { id_jugador: jugadorA.id, puntos: 2, tiempo_ms: null, personaje: 'persona', resultado: 'derrota' },
            ],
        });
        expect(resCpu.status).toBe(201);
        const filasCpu = await obtenerResultadosPorPartida(idCpu);
        expect(filasCpu[0]).toMatchObject({ puntos: 2, tiempo_ms: null, rival_tipo: 'cpu', puntos_rival: 3 });

        const invalidos = [
            {
                id_partida: crypto.randomUUID(),
                minijuego: 2,
                modo: 'competitivo',
                resultados: [
                    { id_jugador: jugadorA.id, puntos: 4, tiempo_ms: null, personaje: 'persona', resultado: 'victoria' },
                    { id_jugador: jugadorB.id, puntos: 3, tiempo_ms: null, personaje: 'persona', resultado: 'derrota' },
                ],
            },
            {
                id_partida: crypto.randomUUID(),
                minijuego: 2,
                modo: 'competitivo',
                rival_cpu: true,
                puntos_cpu: 1,
                resultados: [
                    { id_jugador: jugadorA.id, puntos: 4, tiempo_ms: 12000, personaje: 'persona', resultado: 'victoria' },
                ],
            },
            {
                id_partida: crypto.randomUUID(),
                minijuego: 2,
                modo: 'individual',
                resultados: [
                    { id_jugador: jugadorA.id, puntos: 3, tiempo_ms: null, personaje: 'persona', resultado: 'victoria' },
                ],
            },
        ];

        for (const payload of invalidos) {
            const res = await enviarResultado(request, csrf, payload);
            expect(res.status).toBe(422);
            expect(await obtenerResultadosPorPartida(payload.id_partida)).toHaveLength(0);
        }
    });

    test('Pajaros (minijuego 3): guarda gato/perro (hasta 10 aves) y rechaza personaje o resultado incompatible', async ({ request }) => {
        const idGato = crypto.randomUUID();
        const resGato = await enviarResultado(request, csrf, {
            id_partida: idGato,
            minijuego: 3,
            modo: 'individual',
            resultados: [
                { id_jugador: jugadorA.id, puntos: 10, tiempo_ms: 19400, personaje: 'gato', resultado: 'victoria' },
            ],
        });
        expect(resGato.status).toBe(201);
        const filasGato = await obtenerResultadosPorPartida(idGato);
        expect(filasGato[0]).toMatchObject({ personaje: 'gato', puntos: 10, tiempo_ms: 19400, resultado: 'victoria', rival_tipo: 'ninguno' });

        const idPerro = crypto.randomUUID();
        const resPerro = await enviarResultado(request, csrf, {
            id_partida: idPerro,
            minijuego: 3,
            modo: 'individual',
            resultados: [
                { id_jugador: jugadorA.id, puntos: 5, tiempo_ms: 70000, personaje: 'perro', resultado: 'derrota' },
            ],
        });
        expect(resPerro.status).toBe(201);
        const filasPerro = await obtenerResultadosPorPartida(idPerro);
        expect(filasPerro[0]).toMatchObject({ personaje: 'perro', puntos: 5, resultado: 'derrota' });

        const invalidos = [
            { puntos: 8, tiempo_ms: 20000, personaje: 'persona', resultado: 'victoria' },
            { puntos: 7, tiempo_ms: 20000, personaje: 'gato', resultado: 'victoria' },
            { puntos: 8, tiempo_ms: 20000, personaje: 'perro', resultado: 'derrota' },
            { puntos: 11, tiempo_ms: 20000, personaje: 'gato', resultado: 'victoria' },
        ];

        for (const registro of invalidos) {
            const idPartida = crypto.randomUUID();
            const res = await enviarResultado(request, csrf, {
                id_partida: idPartida,
                minijuego: 3,
                modo: 'individual',
                resultados: [{ id_jugador: jugadorA.id, ...registro }],
            });
            expect(res.status).toBe(422);
            expect(await obtenerResultadosPorPartida(idPartida)).toHaveLength(0);
        }
    });

    test('Seguridad y protocolo: rechaza CSRF invalido (403), metodo PUT (405) y UUID invalido (422)', async ({ request }) => {
        const payloadValido = {
            id_partida: crypto.randomUUID(),
            minijuego: 1,
            modo: 'individual',
            resultados: [
                { id_jugador: jugadorA.id, puntos: null, tiempo_ms: 15000, personaje: 'persona', resultado: 'victoria' },
            ],
        };

        const sinToken = await enviarResultado(request, csrf, payloadValido, {
            'Content-Type': 'application/json',
        });
        expect(sinToken.status).toBe(403);

        const tokenFalso = await enviarResultado(request, csrf, payloadValido, {
            'Content-Type': 'application/json',
            'X-CSRF-Token': 'token-invalido-1234',
        });
        expect(tokenFalso.status).toBe(403);

        const metodoPut = await request.put('api/resultados.php', {
            headers: {
                'Content-Type': 'application/json',
                'X-CSRF-Token': csrf,
            },
            data: payloadValido,
        });
        expect(metodoPut.status()).toBe(405);

        const uuidMalo = await enviarResultado(request, csrf, {
            ...payloadValido,
            id_partida: 'no-es-un-uuid-v4',
        });
        expect(uuidMalo.status).toBe(422);
    });
});
