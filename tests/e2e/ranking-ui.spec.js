// Pruebas E2E para el modulo de rankings (ranking/index.html) en modo standalone y embebido.
const crypto = require('node:crypto');
const { test, expect } = require('@playwright/test');
const {
    verificarEsquema,
    limpiarJugadoresDePrueba,
    cerrarPool,
} = require('../helpers/db');
const {
    iniciarSesionConCsrf,
    crearJugador,
    enviarResultado,
} = require('../helpers/api');

test.describe('E2E Ranking UI — Vistas, filtros y renderizado del grafico p5.js', () => {
    let idsParaLimpiar = [];

    test.beforeAll(async () => {
        await verificarEsquema();
    });

    test.beforeEach(() => {
        idsParaLimpiar = [];
    });

    test.afterEach(async () => {
        await limpiarJugadoresDePrueba(idsParaLimpiar);
    });

    test.afterAll(async () => {
        await cerrarPool();
    });

    test('Modo standalone: muestra Ranking general y Ranking por juego con datos reales y canvas dibujado', async ({ page, request }) => {
        const csrf = await iniciarSesionConCsrf(request);
        const j1 = await crearJugador(request, csrf, { alias: `PW_RKU1_${Date.now().toString().slice(-4)}` });
        const j2 = await crearJugador(request, csrf, { alias: `PW_RKU2_${Date.now().toString().slice(-4)}` });
        idsParaLimpiar.push(j1.id, j2.id);

        const idRecorrido = crypto.randomUUID();
        for (const partida of [
            {
                id_partida: idRecorrido,
                minijuego: 1,
                modo: 'individual',
                resultados: [{ id_jugador: j1.id, puntos: null, tiempo_ms: 14250, personaje: 'persona', resultado: 'victoria' }],
            },
            {
                id_partida: idRecorrido,
                minijuego: 2,
                modo: 'competitivo',
                resultados: [
                    { id_jugador: j1.id, puntos: 4, tiempo_ms: null, personaje: 'persona', resultado: 'victoria' },
                    { id_jugador: j2.id, puntos: 1, tiempo_ms: null, personaje: 'persona', resultado: 'derrota' },
                ],
            },
            {
                id_partida: idRecorrido,
                minijuego: 3,
                modo: 'individual',
                resultados: [{ id_jugador: j1.id, puntos: 8, tiempo_ms: 17000, personaje: 'gato', resultado: 'victoria' }],
            },
            {
                id_partida: crypto.randomUUID(),
                minijuego: 1,
                modo: 'competitivo',
                rival_cpu: true,
                puntos_cpu: 4,
                resultados: [{ id_jugador: j2.id, puntos: -3, tiempo_ms: 45000, personaje: 'persona', resultado: 'derrota' }],
            },
            {
                id_partida: crypto.randomUUID(),
                minijuego: 3,
                modo: 'individual',
                resultados: [{ id_jugador: j2.id, puntos: 9, tiempo_ms: 19000, personaje: 'perro', resultado: 'victoria' }],
            },
        ]) {
            expect((await enviarResultado(request, csrf, partida)).status).toBe(201);
        }

        const pConsultaRanking = page.waitForResponse(
            res => res.url().includes('api/ranking_global.php') && res.status() === 200
        );
        await page.goto('ranking/index.html');
        await pConsultaRanking;

        await expect(page.locator('#navegacion')).toBeVisible();
        await expect(page.locator('#titulo-ranking')).toBeVisible();
        await expect(page.locator('[data-vista="general"]')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('[data-vista="pareja"]')).toBeHidden();
        await expect(page.locator('#filtro-juego')).toBeHidden();
        await expect(page.locator('#estado')).toContainText('jugadores con resultados en esta vista');

        // Verificar que las filas calculadas para el canvas coinciden con MariaDB.
        await page.waitForFunction(() => Array.isArray(secciones) && secciones.length === 1 && secciones[0].filas.length > 0);
        const filasGeneral = await page.evaluate(() => secciones[0].filas.map(f => ({
            id_jugador: f.id_jugador,
            alias: f.alias,
            marca: f.marca,
            evaluadas: f.evaluadas,
        })));

        expect(filasGeneral.find(f => f.id_jugador === j1.id)).toMatchObject({
            alias: j1.alias,
            evaluadas: 3,
            marca: 100,
        });
        const filaGenJ2 = filasGeneral.find(f => f.id_jugador === j2.id);
        expect(filaGenJ2.alias).toBe(j2.alias);
        expect(filaGenJ2.evaluadas).toBe(3);
        expect(filaGenJ2.marca).toBeCloseTo(100 / 3, 5);

        // Verificar dimensiones del canvas y contenido dibujado distinto al fondo #1d1b29.
        const canvas = page.locator('#grafico canvas');
        await expect(canvas).toBeVisible();
        const estadoCanvas = await canvas.evaluate(c => {
            const ctx = c.getContext('2d');
            const pixeles = ctx.getImageData(0, 0, c.width, Math.min(c.height, 250)).data;
            let pixelesDistintosFondo = 0;
            for (let i = 0; i < pixeles.length; i += 4) {
                if (pixeles[i] !== 29 || pixeles[i + 1] !== 27 || pixeles[i + 2] !== 41) {
                    pixelesDistintosFondo++;
                }
            }
            return { width: c.width, height: c.height, pixelesDistintosFondo };
        });
        expect(estadoCanvas.width).toBeGreaterThanOrEqual(750);
        expect(estadoCanvas.height).toBeGreaterThan(155);
        expect(estadoCanvas.pixelesDistintosFondo).toBeGreaterThan(100);

        // Cambiar a Ranking por juego y verificar Living (1), Pepino (2) y Pajaros (3).
        await page.click('[data-vista="juego"]');
        await expect(page.locator('[data-vista="juego"]')).toHaveAttribute('aria-pressed', 'true');
        await expect(page.locator('#filtro-juego')).toBeVisible();

        // Living: 3 categorias (living_individual, living_humano, living_cpu).
        await page.selectOption('#juego-elegido', '1');
        const secLiving = await page.evaluate(() => secciones.map(s => ({ id: s.id, filas: s.filas })));
        expect(secLiving.map(s => s.id)).toEqual(['living_individual', 'living_humano', 'living_cpu']);
        expect(secLiving.find(s => s.id === 'living_individual').filas.find(f => f.id_jugador === j1.id).marca).toBeCloseTo(14.25, 2);
        expect(secLiving.find(s => s.id === 'living_cpu').filas.find(f => f.id_jugador === j2.id).marca).toBe(-3);

        // Pepino: 2 categorias (pepino_humano, pepino_cpu).
        await page.selectOption('#juego-elegido', '2');
        const secPepino = await page.evaluate(() => secciones.map(s => ({ id: s.id, filas: s.filas })));
        expect(secPepino.map(s => s.id)).toEqual(['pepino_humano', 'pepino_cpu']);
        const pepinoHumano = secPepino.find(s => s.id === 'pepino_humano');
        expect(pepinoHumano.filas.find(f => f.id_jugador === j1.id).marca).toBe(4);
        expect(pepinoHumano.filas.find(f => f.id_jugador === j2.id).marca).toBe(1);

        // Pajaros: 2 categorias (pajaros_gato, pajaros_perro).
        await page.selectOption('#juego-elegido', '3');
        const secPajaros = await page.evaluate(() => secciones.map(s => ({ id: s.id, filas: s.filas })));
        expect(secPajaros.map(s => s.id)).toEqual(['pajaros_gato', 'pajaros_perro']);
        expect(secPajaros.find(s => s.id === 'pajaros_gato').filas.find(f => f.id_jugador === j1.id).marca).toBe(8);
        expect(secPajaros.find(s => s.id === 'pajaros_perro').filas.find(f => f.id_jugador === j2.id).marca).toBe(9);
    });

    test('Modo embebido (?embed=1): aplica clase embebido y oculta navegacion y titulo', async ({ page }) => {
        await page.goto('ranking/index.html?embed=1&vista=general');
        await expect(page.locator('body')).toHaveClass(/embebido/);
        await expect(page.locator('#navegacion')).toBeHidden();
        await expect(page.locator('#titulo-ranking')).toBeHidden();
        await expect(page.locator('[data-vista="general"]')).toBeVisible();
    });
});
