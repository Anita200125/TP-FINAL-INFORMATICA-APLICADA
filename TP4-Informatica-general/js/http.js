// Helper compartido para peticiones JSON con soporte opcional de POST y token CSRF.
async function pedirJson(url, datos = null, opciones = {}) {
    const { tokenCsrf = '', mensajeError = '' } = opciones;
    const configFetch = datos === null
        ? { cache: 'no-store' }
        : {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                ...(tokenCsrf ? { 'X-CSRF-Token': tokenCsrf } : {}),
            },
            body: JSON.stringify(datos),
        };

    const respuesta = await fetch(url, configFetch);
    let json;
    try {
        json = await respuesta.json();
    } catch {
        throw new Error('El servidor no devolvió JSON válido.');
    }

    if (!respuesta.ok || !json.ok) {
        throw new Error(json.mensaje || mensajeError || ('Error HTTP ' + respuesta.status));
    }

    return json;
}
