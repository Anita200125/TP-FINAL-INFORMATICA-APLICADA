// Helpers HTTP sobre Playwright APIRequestContext con sesion PHP y token CSRF.
const { expect } = require('@playwright/test');

function fechaHoyIso() {
    const hoy = new Date();
    const anio = hoy.getFullYear();
    const mes = String(hoy.getMonth() + 1).padStart(2, '0');
    const dia = String(hoy.getDate()).padStart(2, '0');
    return `${anio}-${mes}-${dia}`;
}

// Abre juego/index.php para inicializar PHPSESSID y extraer el token CSRF activo.
async function iniciarSesionConCsrf(request) {
    const respuesta = await request.get('juego/index.php');
    expect(respuesta.status()).toBe(200);
    const html = await respuesta.text();
    const coincidencia = html.match(/<meta\s+name="csrf-token"\s+content="([^"]+)"/i);
    if (!coincidencia) {
        throw new Error('No se encontró la meta csrf-token en juego/index.php.');
    }
    return coincidencia[1];
}

// Crea un jugador unico de prueba con prefijo PW_TEST_ y devuelve sus datos e id.
async function crearJugador(request, csrf, overrides = {}) {
    const sufijo = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const payload = {
        accion: 'alta',
        nombre: overrides.nombre || `PW_TEST_Jugador_${sufijo}`,
        alias: overrides.alias || `PW_${sufijo.slice(-10)}`,
        edad: overrides.edad ?? 25,
        fecha: overrides.fecha || fechaHoyIso(),
    };

    const respuesta = await request.post('api/jugadores.php', {
        headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf,
        },
        data: payload,
    });
    expect(respuesta.status()).toBe(201);

    const cuerpo = await respuesta.json();
    expect(cuerpo.ok).toBe(true);
    return {
        id: Number(cuerpo.datos.id),
        nombre: payload.nombre,
        alias: payload.alias,
        edad: payload.edad,
        fecha: payload.fecha,
    };
}

async function eliminarJugador(request, csrf, id) {
    const respuesta = await request.post('api/jugadores.php', {
        headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf,
        },
        data: { accion: 'eliminar', id },
    });
    return { status: respuesta.status(), body: await respuesta.json() };
}

async function obtenerResultadosAbm(request, params = {}) {
    const query = new URLSearchParams({ abm: '1', ...params }).toString();
    const respuesta = await request.get(`api/resultados.php?${query}`);
    return { status: respuesta.status(), body: await respuesta.json() };
}

async function enviarResultadoAbm(request, csrf, payload) {
    const respuesta = await request.post('api/resultados.php', {
        headers: {
            'Content-Type': 'application/json',
            'X-CSRF-Token': csrf,
        },
        data: payload,
    });
    return { status: respuesta.status(), body: await respuesta.json() };
}

async function enviarResultado(request, csrf, payload, headersExtra = null) {
    const headers = headersExtra ?? {
        'Content-Type': 'application/json',
        'X-CSRF-Token': csrf,
    };

    const respuesta = await request.post('api/resultados.php', {
        headers,
        data: payload,
    });

    let body = null;
    try {
        body = await respuesta.json();
    } catch {
        body = { raw: await respuesta.text() };
    }
    return { status: respuesta.status(), body };
}

async function obtenerRankingGlobal(request) {
    const respuesta = await request.get('api/ranking_global.php');
    expect(respuesta.status()).toBe(200);
    const body = await respuesta.json();
    expect(body.ok).toBe(true);
    return body.datos;
}

async function obtenerResultadosApi(request, params = {}) {
    const query = new URLSearchParams(params).toString();
    const respuesta = await request.get(`api/resultados.php?${query}`);
    return { status: respuesta.status(), body: await respuesta.json() };
}

module.exports = {
    fechaHoyIso,
    iniciarSesionConCsrf,
    crearJugador,
    eliminarJugador,
    obtenerResultadosAbm,
    enviarResultadoAbm,
    enviarResultado,
    obtenerRankingGlobal,
    obtenerResultadosApi,
};
