// Pruebas E2E de validaciones de pantalla de entrada, canvas p5.js, controles de teclado y transicion final.
const { test, expect } = require('@playwright/test');
const {
    verificarEsquema,
    limpiarJugadoresDePrueba,
    cerrarPool,
} = require('../helpers/db');
const {
    iniciarSesionConCsrf,
    crearJugador,
} = require('../helpers/api');

test.describe('E2E Videojuego UI — Validaciones, canvas, controles y transicion', () => {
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

    test('Pantalla de entrada: valida seleccion de jugadores, toggle 1J/2J, formulario inline y recarga', async ({ page, request }) => {
        const csrf = await iniciarSesionConCsrf(request);
        const jugador = await crearJugador(request, csrf, { alias: `PW_ENT_${Date.now().toString().slice(-4)}` });
        idsParaLimpiar.push(jugador.id);

        await page.goto('juego/index.php');
        await expect(page.locator('#comenzar-sesion')).toBeEnabled();
        await expect(page.locator('#campo-j2')).toBeHidden();

        // Intentar comenzar sin elegir Jugador 1.
        await page.click('#comenzar-sesion');
        await expect(page.locator('#aviso-entrada')).toContainText('Seleccioná o registrá al Jugador 1');
        await expect(page.locator('#entrada')).toBeVisible();

        // Cambiar a modo 2 jugadores y elegir al mismo jugador en ambos selectores.
        await page.check('input[name="modo-sesion"][value="2"]');
        await expect(page.locator('#campo-j2')).toBeVisible();
        await page.selectOption('#jugador-registro-1', String(jugador.id));
        await page.selectOption('#jugador-registro-2', String(jugador.id));
        await page.click('#comenzar-sesion');
        await expect(page.locator('#aviso-entrada')).toContainText('Elegí dos jugadores distintos');

        // Abrir registro inline para Jugador 2 y verificar aria-expanded y cierre al volver a 1J.
        const botonNuevoJ2 = page.locator('.nuevo-jugador[data-slot="1"]');
        await botonNuevoJ2.click();
        await expect(page.locator('#form-nuevo-jugador')).toBeVisible();
        await expect(botonNuevoJ2).toHaveAttribute('aria-expanded', 'true');

        await page.check('input[name="modo-sesion"][value="1"]');
        await expect(page.locator('#campo-j2')).toBeHidden();
        await expect(page.locator('#form-nuevo-jugador')).toBeHidden();
        await expect(botonNuevoJ2).toHaveAttribute('aria-expanded', 'false');

        // Probar boton Actualizar jugadores.
        const pActualizar = page.waitForResponse(
            res => res.url().includes('api/jugadores.php') && res.request().method() === 'GET'
        );
        await page.click('#cargar-jugadores');
        expect((await pActualizar).status()).toBe(200);
        await expect(page.locator('#estado-registro')).toContainText('Elegí un jugador existente');
    });

    test('Canvas p5.js, controles (M/P) y transicion gradual al finalizar Pajaros', async ({ page, request }) => {
        const csrf = await iniciarSesionConCsrf(request);
        const jugador = await crearJugador(request, csrf, { alias: `PW_CTRL_${Date.now().toString().slice(-4)}` });
        idsParaLimpiar.push(jugador.id);

        await page.goto('juego/index.php');
        await expect(page.locator('#comenzar-sesion')).toBeEnabled();
        await page.selectOption('#jugador-registro-1', String(jugador.id));
        await page.click('#comenzar-sesion');

        const canvas = page.locator('#zona-juego canvas');
        await expect(canvas).toBeVisible();

        const infoCanvas = await canvas.evaluate(c => {
            const rect = c.getBoundingClientRect();
            const ctx = c.getContext('2d');
            const muestra = ctx.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1).data;
            return {
                width: c.width,
                height: c.height,
                rectW: rect.width,
                rectH: rect.height,
                alphaCentro: muestra[3],
            };
        });
        expect(infoCanvas.width).toBeGreaterThanOrEqual(700);
        expect(infoCanvas.height).toBeGreaterThanOrEqual(700);
        expect(infoCanvas.rectW).toBeGreaterThan(200);
        expect(infoCanvas.rectH).toBeGreaterThan(200);
        expect(infoCanvas.alphaCentro).toBeGreaterThan(0);

        // Alternar sonido con tecla M.
        expect(await page.evaluate(() => sonidoActivado)).toBe(true);
        await page.keyboard.press('m');
        expect(await page.evaluate(() => sonidoActivado)).toBe(false);
        await page.keyboard.press('m');
        expect(await page.evaluate(() => sonidoActivado)).toBe(true);

        // Entrar a Living y alternar pausa con tecla P.
        await page.evaluate(() => {
            gameMode = '1J';
            irAInstrucciones();
            iniciarPartida();
        });
        expect(await page.evaluate(() => ({ gameState, pausado }))).toEqual({ gameState: 'JUEGO', pausado: false });
        await page.keyboard.press('p');
        expect(await page.evaluate(() => pausado)).toBe(true);
        await page.keyboard.press('p');
        expect(await page.evaluate(() => pausado)).toBe(false);

        // Disparar cierre de Pajaros y verificar fase transicion-final antes de abrir #fin-sesion.
        const pPajaros = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.evaluate(() => {
            elegirAnimalPajaro('gato');
            iniciarJuegoPajaro();
            tiempoInicioPajaro = millis() - 14000;
            pajarosAtrapados = PAJAROS_PARA_GANAR;
            actualizarJuegoPajaro();
        });
        expect((await pPajaros).status()).toBe(201);

        await page.waitForFunction(() => faseSesion === 'transicion-final');
        await expect(page.locator('#zona-juego')).toBeVisible();
        await expect(page.locator('#fin-sesion')).toBeHidden();

        // Tras la espera (~1.5 s) y el fade (~380 ms), debe completarse el paso a #fin-sesion.
        await expect(page.locator('#fin-sesion')).toBeVisible();
        expect(await page.evaluate(() => faseSesion)).toBe('final');
    });
});
