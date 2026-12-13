// Pruebas E2E en navegador real (Chromium) verificando el registro en MariaDB y el ranking embebido.
const { test, expect } = require('@playwright/test');
const {
    verificarEsquema,
    obtenerJugadorPorId,
    obtenerResultadosPorJugador,
    limpiarJugadoresDePrueba,
    cerrarPool,
} = require('../helpers/db');
const {
    iniciarSesionConCsrf,
    crearJugador,
} = require('../helpers/api');

test.describe('E2E Videojuego — Flujo completo en Chromium contra MariaDB', () => {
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

    test('1 Jugador + alta inline: guarda los 3 niveles en MariaDB y renderiza resumen y ranking', async ({ page }) => {
        await page.goto('juego/index.php');
        await expect(page.locator('#comenzar-sesion')).toBeEnabled();

        // Alta de jugador desde el formulario embebido del juego.
        const sufijo = Date.now().toString().slice(-6);
        const nombre = `PW_TEST_E2E_${sufijo}`;
        const alias = `PWE2E_${sufijo}`;

        await page.click('.nuevo-jugador[data-slot="0"]');
        await expect(page.locator('#form-nuevo-jugador')).toBeVisible();
        await page.fill('#alta-nombre', nombre);
        await page.fill('#alta-alias', alias);
        await page.fill('#alta-edad', '27');

        const promesaAlta = page.waitForResponse(
            res => res.url().includes('api/jugadores.php') && res.request().method() === 'POST'
        );
        await page.click('#guardar-nuevo-jugador');
        const respuestaAlta = await promesaAlta;
        expect(respuestaAlta.status()).toBe(201);

        await expect(page.locator('#form-nuevo-jugador')).toBeHidden();
        const idJugador = Number(await page.locator('#jugador-registro-1').inputValue());
        expect(idJugador).toBeGreaterThan(0);
        idsParaLimpiar.push(idJugador);

        // Auditar jugador creado directamente en MariaDB.
        const jugadorDb = await obtenerJugadorPorId(idJugador);
        expect(jugadorDb).toMatchObject({ nombre, alias, edad: 27 });

        // Iniciar sesion 1 jugador.
        await page.click('#comenzar-sesion');
        await expect(page.locator('#zona-juego')).toBeVisible();

        // Nivel 1: Living individual (victoria por tiempo).
        const pLiving = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.evaluate(() => {
            gameMode = '1J';
            irAInstrucciones();
            iniciarPartida();
            objetivosRecolectados = new Set(TIPOS_OBJETO);
            tiempoTranscurrido = 21.4;
            revisarObjetivoCompleto1J();
        });
        expect((await pLiving).status()).toBe(201);

        // Avanzar a Nivel 2: Pepino contra CPU.
        const pPepino = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.evaluate(() => {
            volverAlMenu();
            iniciarCompetenciaPepino();
            rondaPepino = TOTAL_RONDAS_PEPINO;
            puntosPepinoJ1 = 4;
            puntosPepinoJ2 = 1;
            siguienteRondaPepino();
        });
        expect((await pPepino).status()).toBe(201);

        // Avanzar a Nivel 3: Pajaros (gato, victoria).
        const pPajaros = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.evaluate(() => {
            volverAlMenu();
            elegirAnimalPajaro('gato');
            iniciarJuegoPajaro();
            tiempoInicioPajaro = millis() - 18500;
            pajarosAtrapados = PAJAROS_PARA_GANAR;
            actualizarJuegoPajaro();
        });
        expect((await pPajaros).status()).toBe(201);

        // Verificar pantalla final tras la transicion, resumen y carga del iframe de ranking.
        const pRankingGeneral = page.waitForResponse(
            res => res.url().includes('api/ranking_global.php') && res.status() === 200
        );
        await expect(page.locator('#fin-sesion')).toBeVisible();
        await expect(page.locator('#resumen-final .dato-final')).toHaveCount(4);
        await expect(page.locator('#ranking-final')).toBeVisible();
        await expect(page.locator('#nueva-sesion')).toBeEnabled();
        await expect(page.locator('#menu-principal-final')).toBeEnabled();

        const resRanking = await pRankingGeneral;
        const jsonRanking = await resRanking.json();
        const catGeneral = jsonRanking.datos.find(c => c.id === 'general_historico');
        const filaRankingJugador = catGeneral.filas.find(f => f.id_jugador === idJugador);
        expect(filaRankingJugador).toMatchObject({ partidas: 3, evaluadas: 3, victorias: 3, marca: 100 });

        const marcoRanking = page.frameLocator('#ranking-final');
        await expect(marcoRanking.locator('[data-vista="general"]')).toBeVisible();
        await expect(marcoRanking.locator('[data-vista="pareja"]')).toBeHidden();
        await expect(marcoRanking.locator('#estado')).toContainText('jugadores con resultados en esta vista');

        // Verificar los 3 registros en MariaDB compartiendo un unico id_partida.
        const filasDb = await obtenerResultadosPorJugador(idJugador);
        expect(filasDb).toHaveLength(3);
        const idsUnicos = new Set(filasDb.map(f => f.id_partida));
        expect(idsUnicos.size).toBe(1);
        const idPartidaJugada = filasDb[0].id_partida;

        const r1 = filasDb.find(f => f.minijuego === 1);
        const r2 = filasDb.find(f => f.minijuego === 2);
        const r3 = filasDb.find(f => f.minijuego === 3);

        expect(r1).toMatchObject({ modo: 'individual', puntos: null, resultado: 'victoria', rival_tipo: 'ninguno' });
        expect(r2).toMatchObject({ modo: 'competitivo', puntos: 4, tiempo_ms: null, resultado: 'victoria', rival_tipo: 'cpu', puntos_rival: 1 });
        expect(r3).toMatchObject({ modo: 'individual', personaje: 'gato', puntos: 8, resultado: 'victoria', rival_tipo: 'ninguno' });

        // "VOLVER A JUGAR" reinicia directo en el juego conservando el jugador seleccionado y creando un nuevo id_partida.
        await page.click('#nueva-sesion');
        await expect(page.locator('#zona-juego')).toBeVisible();
        await expect(page.locator('#fin-sesion')).toBeHidden();
        const estadoReinicio = await page.evaluate(() => ({
            gameState,
            idsSesion,
            sesionCPU,
            cantidadResultados: resultadosSesion.length,
            nuevoIdPartida: idPartidaSesion,
        }));
        expect(estadoReinicio.gameState).toBe('MENU');
        expect(estadoReinicio.idsSesion).toEqual([idJugador]);
        expect(estadoReinicio.sesionCPU).toBe(true);
        expect(estadoReinicio.cantidadResultados).toBe(0);
        expect(estadoReinicio.nuevoIdPartida).not.toBe(idPartidaJugada);

        // Verificar que el ABM resultados.php agrupa la partida en 1 sola fila con puntaje total (4 + 8 = 12) y tiempo total.
        await page.goto(`resultados.php?id_jugador=${idJugador}`);
        await expect(page.locator('#registros tr')).toHaveCount(1);
        await expect(page.locator('#registros tr').first()).toContainText('12 pts');
    });

    test('2 Jugadores (duelo humano): guarda pares por id_partida y habilita vista pareja en ranking', async ({ page, request }) => {
        const csrf = await iniciarSesionConCsrf(request);
        const j1 = await crearJugador(request, csrf, { alias: `PW_E1_${Date.now().toString().slice(-4)}` });
        const j2 = await crearJugador(request, csrf, { alias: `PW_E2_${Date.now().toString().slice(-4)}` });
        idsParaLimpiar.push(j1.id, j2.id);

        await page.goto('juego/index.php');
        await expect(page.locator('#comenzar-sesion')).toBeEnabled();

        await page.check('input[name="modo-sesion"][value="2"]');
        await page.selectOption('#jugador-registro-1', String(j1.id));
        await page.selectOption('#jugador-registro-2', String(j2.id));
        await page.click('#comenzar-sesion');
        await expect(page.locator('#zona-juego')).toBeVisible();

        // Nivel 1: Living competitivo 2J.
        const pLiving = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.evaluate(() => {
            gameMode = '2J';
            irAInstrucciones();
            iniciarPartida();
            jugador1.puntos = 7;
            jugador2.puntos = -2;
            tiempoInicio = millis() - 46000;
            pantallaJuego2J();
        });
        expect((await pLiving).status()).toBe(201);

        // Nivel 2: Pepino 2J.
        const pPepino = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.evaluate(() => {
            volverAlMenu();
            iniciarCompetenciaPepino();
            rondaPepino = TOTAL_RONDAS_PEPINO;
            puntosPepinoJ1 = 2;
            puntosPepinoJ2 = 3;
            siguienteRondaPepino();
        });
        expect((await pPepino).status()).toBe(201);

        // Nivel 3: Pajaros (individual J1).
        const pPajaros = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.evaluate(() => {
            volverAlMenu();
            elegirAnimalPajaro('perro');
            iniciarJuegoPajaro();
            tiempoInicioPajaro = millis() - 20000;
            pajarosAtrapados = PAJAROS_PARA_GANAR;
            actualizarJuegoPajaro();
        });
        expect((await pPajaros).status()).toBe(201);

        await expect(page.locator('#fin-sesion')).toBeVisible();

        // Verificar que la vista de pareja aparece habilitada en el ranking embebido.
        const marcoRanking = page.frameLocator('#ranking-final');
        const botonPareja = marcoRanking.locator('[data-vista="pareja"]');
        await expect(botonPareja).toBeVisible();
        await botonPareja.click();
        await expect(marcoRanking.locator('#estado')).toContainText('2 competencias compartidas');

        // Verificar MariaDB para ambos jugadores: toda la sesion comparte el mismo id_partida.
        const filasJ1 = await obtenerResultadosPorJugador(j1.id);
        const filasJ2 = await obtenerResultadosPorJugador(j2.id);
        expect(filasJ1).toHaveLength(3);
        expect(filasJ2).toHaveLength(2);
        expect(new Set(filasJ1.map(f => f.id_partida)).size).toBe(1);
        expect(new Set(filasJ2.map(f => f.id_partida)).size).toBe(1);

        const livingJ1 = filasJ1.find(f => f.minijuego === 1);
        const livingJ2 = filasJ2.find(f => f.minijuego === 1);
        expect(livingJ1.id_partida).toBe(livingJ2.id_partida);
        expect(livingJ1).toMatchObject({ puntos: 7, resultado: 'victoria', rival_tipo: 'humano' });
        expect(livingJ2).toMatchObject({ puntos: -2, resultado: 'derrota', rival_tipo: 'humano' });

        const pepinoJ1 = filasJ1.find(f => f.minijuego === 2);
        const pepinoJ2 = filasJ2.find(f => f.minijuego === 2);
        expect(pepinoJ1.id_partida).toBe(pepinoJ2.id_partida);
        expect(pepinoJ1).toMatchObject({ puntos: 2, resultado: 'derrota', rival_tipo: 'humano' });
        expect(pepinoJ2).toMatchObject({ puntos: 3, resultado: 'victoria', rival_tipo: 'humano' });

        // "REGRESAR AL MENÚ PRINCIPAL" vuelve a la pantalla inicial de seleccion de jugadores.
        await page.click('#menu-principal-final');
        await expect(page.locator('#entrada')).toBeVisible();
        await expect(page.locator('#fin-sesion')).toBeHidden();
    });

    test('Resiliencia de red: ante fallo de envio permite reintentar desde pantalla final sin duplicar en MariaDB', async ({ page, request }) => {
        const csrf = await iniciarSesionConCsrf(request);
        const j1 = await crearJugador(request, csrf, { alias: `PW_RET_${Date.now().toString().slice(-4)}` });
        idsParaLimpiar.push(j1.id);

        let fallarSiguienteEnvio = false;
        await page.route('**/api/resultados.php', async route => {
            if (route.request().method() === 'POST' && fallarSiguienteEnvio) {
                fallarSiguienteEnvio = false;
                await route.fulfill({
                    status: 500,
                    contentType: 'application/json',
                    body: JSON.stringify({ ok: false, mensaje: 'Fallo simulado de red' }),
                });
                return;
            }
            await route.continue();
        });

        await page.goto('juego/index.php');
        await expect(page.locator('#comenzar-sesion')).toBeEnabled();
        await page.selectOption('#jugador-registro-1', String(j1.id));
        await page.click('#comenzar-sesion');

        // Completar Living y Pepino normalmente.
        const pLiving = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.evaluate(() => {
            gameMode = '1J';
            irAInstrucciones();
            iniciarPartida();
            objetivosRecolectados = new Set(TIPOS_OBJETO);
            tiempoTranscurrido = 25.0;
            revisarObjetivoCompleto1J();
        });
        expect((await pLiving).status()).toBe(201);

        const pPepino = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.evaluate(() => {
            volverAlMenu();
            iniciarCompetenciaPepino();
            rondaPepino = TOTAL_RONDAS_PEPINO;
            puntosPepinoJ1 = 3;
            puntosPepinoJ2 = 2;
            siguienteRondaPepino();
        });
        expect((await pPepino).status()).toBe(201);

        // Activar fallo simulado para el ultimo nivel (Pajaros).
        fallarSiguienteEnvio = true;
        const pPajarosFallido = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.evaluate(() => {
            volverAlMenu();
            elegirAnimalPajaro('gato');
            iniciarJuegoPajaro();
            tiempoInicioPajaro = millis() - 16000;
            pajarosAtrapados = PAJAROS_PARA_GANAR;
            actualizarJuegoPajaro();
        });
        expect((await pPajarosFallido).status()).toBe(500);

        // Debe aparecer el boton de reintento y bloquearse ambos botones de salida.
        await expect(page.locator('#fin-sesion')).toBeVisible();
        await expect(page.locator('#reintentar-final')).toBeVisible();
        await expect(page.locator('#nueva-sesion')).toBeDisabled();
        await expect(page.locator('#menu-principal-final')).toBeDisabled();
        expect(await obtenerResultadosPorJugador(j1.id)).toHaveLength(2);

        // Reintentar guardado y confirmar persistencia unica en MariaDB.
        const pReintento = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.click('#reintentar-final');
        expect((await pReintento).status()).toBe(201);

        await expect(page.locator('#reintentar-final')).toBeHidden();
        await expect(page.locator('#nueva-sesion')).toBeEnabled();
        await expect(page.locator('#menu-principal-final')).toBeEnabled();

        const filasFinales = await obtenerResultadosPorJugador(j1.id);
        expect(filasFinales).toHaveLength(3);
        expect(new Set(filasFinales.map(f => f.id_partida)).size).toBe(1);
        expect(filasFinales.filter(f => f.minijuego === 3)).toHaveLength(1);
    });
});
