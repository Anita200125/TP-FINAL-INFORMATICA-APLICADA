// Pruebas E2E para verificar navegacion entre paginas PHP/HTML, apertura por parametros y carga de recursos/assets.
const { test, expect } = require('@playwright/test');

test.describe('Navegacion, links PHP/HTML y recursos del proyecto', () => {
    test('Todos los enlaces de navegacion responden 200 OK, renderizan sin errores JS y abren las acciones esperadas', async ({ page }) => {
        const erroresJs = [];
        const erroresInternos = [];

        page.on('pageerror', err => erroresJs.push(err.message));
        page.on('response', res => {
            const url = res.url();
            const esLocal = url.startsWith('http://localhost') || url.startsWith('http://127.0.0.1');
            const esOpcional = url.includes('favicon.ico') || url.includes('jugador1.png') || url.includes('jugador2.png');
            if (esLocal && !esOpcional && res.status() >= 400) {
                erroresInternos.push(`${res.status()} ${url}`);
            }
        });

        await page.goto('index.php');
        await expect(page.locator('#abm')).toBeVisible();

        const enlaces = await page.locator('header nav a').evaluateAll(nodos =>
            nodos.map(a => ({
                texto: a.textContent.trim(),
                href: a.getAttribute('href'),
            }))
        );

        expect(enlaces.length).toBeGreaterThanOrEqual(7);
        const destinosUnicos = [...new Set(enlaces.map(e => e.href))];

        for (const href of destinosUnicos) {
            const respuesta = await page.goto(href);
            expect(respuesta.status()).toBe(200);

            if (href.startsWith('index.php') || href.startsWith('resultados.php')) {
                await expect(page.locator('#abm')).toBeVisible();
                if (href.includes('accion=alta')) {
                    await expect(page.locator('#editor')).toBeVisible();
                    await page.click('#cancelar');
                    await expect(page.locator('#editor')).toBeHidden();
                }
            } else if (href === 'juego/index.php') {
                await expect(page.locator('#entrada')).toBeVisible();
                await expect(page.locator('#comenzar-sesion')).toBeEnabled();
            } else if (href === 'ranking/index.html') {
                await expect(page.locator('#titulo-ranking')).toBeVisible();
                await expect(page.locator('#navegacion a')).toHaveAttribute('href', '../juego/index.php');
                await page.click('#navegacion a');
                await expect(page).toHaveURL(/juego\/index\.php/);
                await expect(page.locator('#entrada')).toBeVisible();
            }
        }

        expect(erroresJs).toEqual([]);
        expect(erroresInternos).toEqual([]);
    });

    test('Scripts locales, CSS y los 13 assets multimedia del juego responden 200 OK', async ({ page, request }) => {
        const recursosLocales = [
            'css/estilos.css',
            'js/abm.js',
            'juego/registro.js',
            'juego/sketch.js',
            'juego/flujo.js',
            'ranking/sketch.js',
            'juego/assets/img/fondo.png',
            'juego/assets/img/llaves.png',
            'juego/assets/img/celular.png',
            'juego/assets/img/billetera.png',
            'juego/assets/img/zapato.png',
            'juego/assets/img/tele.png',
            'juego/assets/img/cafe.png',
            'juego/assets/img/reloj.png',
            'juego/assets/img/perro.png',
            'juego/assets/img/gato.png',
            'juego/assets/audio/alarma.mp3',
            'juego/assets/audio/recolectar.mp3',
            'juego/assets/audio/trampa.mp3',
        ];

        for (const recurso of recursosLocales) {
            const res = await request.get(recurso);
            expect(res.status(), `Fallo al solicitar ${recurso}`).toBe(200);
        }

        // Comprobar tambien que juego/index.php carga los assets de imagen durante el arranque de p5.js.
        const imagenesCargadas = [];
        page.on('response', res => {
            if (res.url().includes('/juego/assets/img/') && res.status() === 200) {
                imagenesCargadas.push(res.url());
            }
        });

        await page.goto('juego/index.php');
        await expect(page.locator('#comenzar-sesion')).toBeEnabled();
        expect(imagenesCargadas.length).toBeGreaterThanOrEqual(10);
    });
});
