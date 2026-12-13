// Pruebas E2E para las interfaces ABM de jugadores (index.php) y partidas agrupadas (resultados.php).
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

test.describe('E2E ABM UI — Jugadores y Partidas agrupadas', () => {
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

    test('ABM Jugadores (index.php): renderiza tabla, valida modal, alta, edicion, filtros, link y baja', async ({ page }) => {
        const sufijo = Date.now().toString().slice(-6);
        const nombreOriginal = `PW_TEST_UI_${sufijo}`;
        const aliasOriginal = `PWUI_${sufijo}`;
        const aliasEditado = `PWED_${sufijo}`;

        await page.goto('index.php');
        await expect(page.locator('#abm h1')).toContainText('JUGADORES');
        await expect(page.locator('#abm thead th')).toHaveText([
            'ID', 'Nombre / alias', 'Edad', 'Fecha', 'Partidas', 'Acciones',
        ]);

        // Abrir modal de alta y validar rechazo de espacios en blanco.
        await page.click('#nuevo');
        await expect(page.locator('#editor')).toBeVisible();
        await expect(page.locator('#titulo-editor')).toHaveText('Nuevo jugador');

        await page.fill('#form-editor input[name="nombre"]', '   ');
        await page.fill('#form-editor input[name="alias"]', '   ');
        await page.fill('#form-editor input[name="edad"]', '23');
        await page.click('#guardar');
        await expect(page.locator('#error-editor')).toContainText('Completá nombre y alias');

        // Completar alta valida y comprobar persistencia en tabla y MariaDB.
        await page.fill('#form-editor input[name="nombre"]', nombreOriginal);
        await page.fill('#form-editor input[name="alias"]', aliasOriginal);
        await page.fill('#form-editor input[name="edad"]', '23');

        const pAlta = page.waitForResponse(
            res => res.url().includes('api/jugadores.php') && res.request().method() === 'POST'
        );
        await page.click('#guardar');
        const resAlta = await pAlta;
        expect(resAlta.status()).toBe(201);
        const idJugador = Number((await resAlta.json()).datos.id);
        idsParaLimpiar.push(idJugador);

        await expect(page.locator('#editor')).toBeHidden();
        await expect(page.locator('#mensaje')).toContainText('Jugador registrado');

        const filaJugador = page.locator('#registros tr', { hasText: aliasOriginal });
        await expect(filaJugador).toHaveCount(1);
        await expect(filaJugador).toContainText(nombreOriginal);
        expect(await obtenerJugadorPorId(idJugador)).toMatchObject({
            nombre: nombreOriginal,
            alias: aliasOriginal,
            edad: 23,
        });

        // Editar el jugador desde la fila de la tabla.
        await filaJugador.locator('button', { hasText: 'Editar' }).click();
        await expect(page.locator('#editor')).toBeVisible();
        await expect(page.locator('#titulo-editor')).toHaveText('Editar jugador');
        await expect(page.locator('#form-editor input[name="alias"]')).toHaveValue(aliasOriginal);

        await page.fill('#form-editor input[name="alias"]', aliasEditado);
        await page.fill('#form-editor input[name="edad"]', '29');

        const pEditar = page.waitForResponse(
            res => res.url().includes('api/jugadores.php') && res.request().method() === 'POST'
        );
        await page.click('#guardar');
        expect((await pEditar).status()).toBe(200);
        await expect(page.locator('#mensaje')).toContainText('Jugador actualizado');

        // Probar filtro por texto, estado vacio y boton Limpiar.
        await page.fill('#filtros input[name="buscar"]', aliasEditado);
        await page.click('#filtros button:has-text("Aplicar")');
        await expect(page.locator('#registros tr')).toHaveCount(1);
        await expect(page.locator('#registros tr').first()).toContainText('29');

        await page.fill('#filtros input[name="buscar"]', `NO_EXISTE_${sufijo}`);
        await page.click('#filtros button:has-text("Aplicar")');
        await expect(page.locator('#registros tr')).toHaveCount(1);
        await expect(page.locator('#registros')).toContainText('No hay registros para estos criterios');

        await page.click('#limpiar');
        await expect(page.locator('#registros tr', { hasText: aliasEditado })).toHaveCount(1);

        // Probar link "Ver partidas" hacia resultados.php con filtro precargado.
        await page.locator('#registros tr', { hasText: aliasEditado }).locator('a', { hasText: 'Ver partidas' }).click();
        await expect(page).toHaveURL(new RegExp(`resultados\\.php\\?id_jugador=${idJugador}`));
        await expect(page.locator('#filtro-jugador')).toHaveValue(String(idJugador));

        // Volver a index.php y probar cancelar y confirmar eliminacion.
        await page.goto('index.php');
        await page.fill('#filtros input[name="buscar"]', aliasEditado);
        await page.click('#filtros button:has-text("Aplicar")');
        const filaEditada = page.locator('#registros tr', { hasText: aliasEditado });

        page.once('dialog', dialog => dialog.dismiss());
        await filaEditada.locator('button', { hasText: 'Eliminar' }).click();
        await expect(filaEditada).toHaveCount(1);

        page.once('dialog', dialog => dialog.accept());
        const pEliminar = page.waitForResponse(
            res => res.url().includes('api/jugadores.php') && res.request().method() === 'POST'
        );
        await filaEditada.locator('button', { hasText: 'Eliminar' }).click();
        expect((await pEliminar).status()).toBe(200);
        await expect(page.locator('#mensaje')).toContainText('Jugador eliminado');
        expect(await obtenerJugadorPorId(idJugador)).toBeNull();
    });

    test('ABM Partidas (resultados.php): renderiza columnas agrupadas, alta, edicion, filtros, orden y baja', async ({ page, request }) => {
        const csrf = await iniciarSesionConCsrf(request);
        const j1 = await crearJugador(request, csrf, { alias: `PW_P1_${Date.now().toString().slice(-4)}` });
        const j2 = await crearJugador(request, csrf, { alias: `PW_P2_${Date.now().toString().slice(-4)}` });
        idsParaLimpiar.push(j1.id, j2.id);

        await page.goto('resultados.php');
        await expect(page.locator('#abm h1')).toContainText('PARTIDAS // RESULTADOS');
        await expect(page.locator('#abm thead th')).toHaveText([
            'Partida', 'Jugador', 'Living (J1)', 'Pepino (J2)', 'Pájaros (J3)',
            'Puntaje total', 'Tiempo total', 'Fecha', 'Acciones',
        ]);

        // Validar rechazo si no se marca ningun minijuego en el modal.
        await page.click('#nuevo');
        await expect(page.locator('#editor')).toBeVisible();
        await expect(page.locator('#titulo-editor')).toHaveText('Nueva partida');
        await page.selectOption('#form-editor select[name="id_jugador"]', String(j1.id));
        await page.uncheck('#form-editor input[name="j1_activo"]');
        await page.uncheck('#form-editor input[name="j2_activo"]');
        await page.uncheck('#form-editor input[name="j3_activo"]');
        await page.click('#guardar');
        await expect(page.locator('#error-editor')).toContainText('Completá al menos un minijuego');

        // Cargar partida completa de 3 minijuegos para j1.
        await page.check('#form-editor input[name="j1_activo"]');
        await page.check('#form-editor input[name="j2_activo"]');
        await page.check('#form-editor input[name="j3_activo"]');

        await page.selectOption('#form-editor select[name="j1_modo"]', 'individual');
        await page.selectOption('#form-editor select[name="j1_resultado"]', 'victoria');
        await page.fill('#form-editor input[name="j1_tiempo_ms"]', '12000');

        await page.fill('#form-editor input[name="j2_puntos"]', '4');
        await page.selectOption('#form-editor select[name="j2_resultado"]', 'victoria');

        await page.selectOption('#form-editor select[name="j3_personaje"]', 'gato');
        await page.fill('#form-editor input[name="j3_puntos"]', '8');
        await page.fill('#form-editor input[name="j3_tiempo_ms"]', '18000');
        await page.selectOption('#form-editor select[name="j3_resultado"]', 'victoria');

        const pAlta = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.click('#guardar');
        const resAlta = await pAlta;
        expect(resAlta.status()).toBe(201);
        const idPartida = (await resAlta.json()).datos.id_partida;
        await expect(page.locator('#editor')).toBeHidden();

        // Filtrar por j1 y verificar fila agrupada: 4 + 8 = 12 pts, 12000 + 18000 = 30.00 s.
        await page.selectOption('#filtro-jugador', String(j1.id));
        await page.click('#filtros button:has-text("Aplicar")');

        const filaPartida = page.locator('#registros tr', { hasText: j1.alias });
        await expect(filaPartida).toHaveCount(1);
        await expect(filaPartida.locator('td').first()).toHaveAttribute('title', idPartida);
        await expect(filaPartida).toContainText('12.00 s (victoria)');
        await expect(filaPartida).toContainText('4 rondas (victoria)');
        await expect(filaPartida).toContainText('8 aves');
        await expect(filaPartida).toContainText('12 pts');
        await expect(filaPartida).toContainText('30.00 s');

        // Editar la partida y comprobar actualizacion de totales en UI y MariaDB.
        await filaPartida.locator('button', { hasText: 'Editar' }).click();
        await expect(page.locator('#editor')).toBeVisible();
        await expect(page.locator('#titulo-editor')).toHaveText('Editar partida');
        await expect(page.locator('#form-editor select[name="id_jugador"]')).toBeDisabled();

        await page.fill('#form-editor input[name="j2_puntos"]', '5');
        await page.fill('#form-editor input[name="j3_puntos"]', '9');
        await page.fill('#form-editor input[name="j3_tiempo_ms"]', '15000');

        const pEditar = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await page.click('#guardar');
        expect((await pEditar).status()).toBe(200);

        await expect(filaPartida).toContainText('14 pts');
        await expect(filaPartida).toContainText('27.00 s');
        expect(await obtenerResultadosPorJugador(j1.id)).toHaveLength(3);

        // Probar cambios de orden y filtro por jugador sin partidas.
        for (const criterio of ['puntos', 'tiempo', 'fecha']) {
            const pOrden = page.waitForResponse(
                res => res.url().includes('api/resultados.php') && res.url().includes(`orden=${criterio}`)
            );
            await page.selectOption('#filtros select[name="orden"]', criterio);
            await page.click('#filtros button:has-text("Aplicar")');
            expect((await pOrden).status()).toBe(200);
        }

        await page.selectOption('#filtro-jugador', String(j2.id));
        await page.click('#filtros button:has-text("Aplicar")');
        await expect(page.locator('#registros')).toContainText('No hay registros para estos criterios');

        await page.click('#limpiar');
        const filaTrasLimpiar = page.locator('#registros tr', { hasText: idPartida.slice(0, 8) });
        await expect(filaTrasLimpiar).toHaveCount(1);

        // Eliminar la partida completa desde el boton de la tabla.
        page.once('dialog', dialog => dialog.accept());
        const pEliminar = page.waitForResponse(
            res => res.url().includes('api/resultados.php') && res.request().method() === 'POST'
        );
        await filaTrasLimpiar.locator('button', { hasText: 'Eliminar' }).click();
        expect((await pEliminar).status()).toBe(200);
        await expect(page.locator('#mensaje')).toContainText('Partida eliminada');
        expect(await obtenerResultadosPorJugador(j1.id)).toHaveLength(0);
    });
});
