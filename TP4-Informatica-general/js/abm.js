// ABM asincronico: envia JSON al servidor, muestra la respuesta y recarga el listado.
const raiz = document.querySelector('#abm');
const entidad = raiz.dataset.entidad;
const esJugadores = entidad === 'jugadores';

const filtros = document.querySelector('#filtros');
const cuerpoTabla = document.querySelector('#registros');
const editor = document.querySelector('#editor');
const form = document.querySelector('#form-editor');
const mensaje = document.querySelector('#mensaje');
const errorEditor = document.querySelector('#error-editor');
const botonGuardar = document.querySelector('#guardar');
const tokenCsrf = document.querySelector('meta[name="csrf-token"]').content;

let secuenciaConsulta = 0;
let ocupado = false;

// Ejecuta una peticion GET o POST JSON contra api/ reutilizando el helper compartido.
function pedir(servicio, consulta = {}, datos = null) {
    const url = 'api/' + servicio + '.php?' + new URLSearchParams(consulta);
    return pedirJson(url, datos, { tokenCsrf });
}

function aviso(texto) {
    mensaje.textContent = texto;
}

function celda(fila, valor) {
    const td = fila.insertCell();
    td.textContent = String(valor ?? '');
    return td;
}

function boton(texto, clase, alHacerClick) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = texto;
    btn.className = 'abm-btn ' + clase;
    btn.addEventListener('click', alHacerClick);
    return btn;
}

function formatearTiempoMs(ms) {
    return ms === null || ms === undefined ? '—' : `${(ms / 1000).toFixed(2)} s`;
}

function formatearMinijuego(juegos, numero) {
    const juego = juegos?.[String(numero)];
    if (!juego) {
        return '—';
    }
    if (numero === 1) {
        const valor = juego.modo === 'individual'
            ? formatearTiempoMs(juego.tiempo_ms)
            : `${juego.puntos ?? 0} pts`;
        return `${valor} (${juego.resultado})`;
    }
    if (numero === 2) {
        return `${juego.puntos ?? 0} rondas (${juego.resultado})`;
    }
    return `${juego.puntos ?? 0} aves · ${juego.personaje || ''} (${juego.resultado})`;
}

// Renderiza las filas de jugadores o partidas agrupadas en la tabla principal.
function dibujar(datos) {
    cuerpoTabla.replaceChildren();

    if (!datos.length) {
        const td = celda(cuerpoTabla.insertRow(), 'No hay registros para estos criterios.');
        td.colSpan = esJugadores ? 6 : 9;
        return;
    }

    datos.forEach(registro => {
        const fila = cuerpoTabla.insertRow();

        if (esJugadores) {
            const id = registro.id_jugador;
            const valores = [
                id,
                `${registro.nombre} / ${registro.alias}`,
                registro.edad,
                String(registro.fecha || '').slice(0, 10),
                registro.cantidad_partidas,
            ];
            valores.forEach(valor => celda(fila, valor));

            const celdaAcciones = celda(fila, '');
            celdaAcciones.append(
                boton('Editar', 'abm-edit', () => abrir({ id })),
                document.createTextNode(' '),
                boton('Eliminar', 'abm-danger', () => eliminar({ id }))
            );

            const enlace = document.createElement('a');
            enlace.href = 'resultados.php?id_jugador=' + id;
            enlace.textContent = ' Ver partidas';
            enlace.className = 'text-cyan-300';
            celdaAcciones.append(enlace);
            return;
        }

        const valores = [
            registro.id_partida.slice(0, 8),
            `${registro.alias} / ${registro.nombre_jugador}`,
            formatearMinijuego(registro.juegos, 1),
            formatearMinijuego(registro.juegos, 2),
            formatearMinijuego(registro.juegos, 3),
            `${registro.puntaje_total} pts`,
            registro.tiempo_total_ms > 0 ? formatearTiempoMs(registro.tiempo_total_ms) : '—',
            String(registro.fecha || '').slice(0, 10),
        ];

        valores.forEach((valor, indice) => {
            const td = celda(fila, valor);
            if (indice === 0) {
                td.title = registro.id_partida;
            }
        });

        const clavePartida = { id_partida: registro.id_partida, id_jugador: registro.id_jugador };
        const celdaAcciones = celda(fila, '');
        celdaAcciones.append(
            boton('Editar', 'abm-edit', () => abrir(clavePartida)),
            document.createTextNode(' '),
            boton('Eliminar', 'abm-danger', () => eliminar(clavePartida))
        );
    });
}

// Consulta los registros vigentes aplicando los filtros actuales.
async function cargar() {
    const turno = ++secuenciaConsulta;
    try {
        const consulta = Object.fromEntries(new FormData(filtros));
        if (!esJugadores) {
            consulta.abm = '1';
        }
        const res = await pedir(entidad, consulta);
        if (turno === secuenciaConsulta) {
            dibujar(res.datos);
        }
    } catch (error) {
        if (turno === secuenciaConsulta) {
            aviso(error.message);
        }
        throw error;
    }
}

// Carga el listado de jugadores para los selectores de filtro y formulario de partidas.
async function cargarJugadores() {
    if (esJugadores) {
        return;
    }

    const res = await pedir('jugadores');
    const selectores = [
        [filtros.elements.id_jugador, true],
        [form.elements.id_jugador, false],
    ];

    for (const [select, incluirTodos] of selectores) {
        const seleccionPrevia = select.value;
        select.replaceChildren();
        select.add(new Option(incluirTodos ? 'Todos' : 'Seleccioná un jugador', incluirTodos ? '0' : ''));
        res.datos.forEach(j => select.add(new Option(`${j.alias} / ${j.nombre}`, j.id_jugador)));
        if ([...select.options].some(opcion => opcion.value === seleccionPrevia)) {
            select.value = seleccionPrevia;
        }
    }
}

function fechaHoy() {
    const hoy = new Date();
    return new Date(hoy.getTime() - hoy.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

function cargarPartidaEnFormulario(partida) {
    form.elements.id_partida.value = partida.id_partida;
    form.elements.id_jugador.value = String(partida.id_jugador);
    form.elements.id_jugador.disabled = true;
    form.elements.fecha.value = String(partida.fecha || '').slice(0, 10);

    for (const numero of [1, 2, 3]) {
        const prefijo = 'j' + numero + '_';
        const juego = partida.juegos?.[String(numero)];
        form.elements[prefijo + 'activo'].checked = Boolean(juego);
        if (!juego) {
            continue;
        }

        if (numero === 1) {
            form.elements.j1_modo.value = juego.modo || 'individual';
            form.elements.j1_resultado.value = juego.resultado || 'victoria';
            form.elements.j1_puntos.value = juego.puntos === null ? '' : juego.puntos;
            form.elements.j1_tiempo_ms.value = juego.tiempo_ms === null ? '' : juego.tiempo_ms;
            form.elements.j1_rival_tipo.value = juego.rival_tipo || 'ninguno';
            form.elements.j1_puntos_rival.value = juego.puntos_rival === null ? '' : juego.puntos_rival;
        } else if (numero === 2) {
            form.elements.j2_puntos.value = juego.puntos === null ? '' : juego.puntos;
            form.elements.j2_resultado.value = juego.resultado || 'victoria';
            form.elements.j2_rival_tipo.value = juego.rival_tipo || 'cpu';
            form.elements.j2_puntos_rival.value = juego.puntos_rival === null ? '' : juego.puntos_rival;
        } else {
            form.elements.j3_personaje.value = juego.personaje || 'gato';
            form.elements.j3_puntos.value = juego.puntos === null ? '' : juego.puntos;
            form.elements.j3_tiempo_ms.value = juego.tiempo_ms === null ? '' : juego.tiempo_ms;
            form.elements.j3_resultado.value = juego.resultado || 'victoria';
        }
    }
}

// Abre el dialogo modal para crear o editar un jugador o una partida agrupada.
async function abrir(clave = {}) {
    if (ocupado || editor.open) {
        return;
    }

    ocupado = true;
    errorEditor.textContent = '';

    try {
        form.reset();
        await cargarJugadores();
        form.elements.fecha.value = fechaHoy();

        if (esJugadores) {
            const id = clave.id || 0;
            form.elements.id.value = id || '';
            if (id) {
                const res = await pedir(entidad, { id });
                for (const [campoNombre, valor] of Object.entries(res.datos[0])) {
                    const campo = form.elements.namedItem(campoNombre);
                    if (campo) {
                        campo.value = campoNombre === 'fecha' ? String(valor || '').slice(0, 10) : (valor ?? '');
                    }
                }
            }
            document.querySelector('#titulo-editor').textContent = (id ? 'Editar ' : 'Nuevo ') + 'jugador';
        } else {
            const esEdicion = Boolean(clave.id_partida);
            form.elements.id_partida.value = clave.id_partida || '';
            form.elements.id_jugador.disabled = false;

            if (!esEdicion && filtros.elements.id_jugador.value !== '0') {
                form.elements.id_jugador.value = filtros.elements.id_jugador.value;
            }
            if (esEdicion) {
                const res = await pedir(entidad, {
                    abm: '1',
                    id_partida: clave.id_partida,
                    id_jugador: clave.id_jugador,
                });
                cargarPartidaEnFormulario(res.datos[0]);
            }
            document.querySelector('#titulo-editor').textContent = (esEdicion ? 'Editar ' : 'Nueva ') + 'partida';
        }

        editor.showModal();
    } catch (error) {
        aviso(error.message);
    } finally {
        ocupado = false;
    }
}

// Solicita confirmacion y elimina un jugador o una partida completa.
async function eliminar(clave) {
    const textoConfirmacion = esJugadores
        ? '¿Eliminar al jugador y sus resultados asociados?'
        : '¿Eliminar esta partida y todos sus minijuegos?';

    if (ocupado || !confirm(textoConfirmacion)) {
        return;
    }

    ocupado = true;
    try {
        const res = await pedir(entidad, {}, { accion: 'eliminar', ...clave });
        aviso(res.mensaje);
        try {
            await cargar();
        } catch {
            aviso(res.mensaje + ' No se pudo actualizar el listado; aplicá el filtro de nuevo.');
        }
    } catch (error) {
        aviso(error.message);
    } finally {
        ocupado = false;
    }
}

async function guardarFormulario(evento) {
    evento.preventDefault();
    if (ocupado || !form.reportValidity()) {
        return;
    }

    const datos = Object.fromEntries(new FormData(form));
    if (esJugadores) {
        if (!datos.nombre.trim() || !datos.alias.trim()) {
            errorEditor.textContent = 'Completá nombre y alias.';
            return;
        }
        datos.accion = datos.id ? 'editar' : 'alta';
    } else {
        datos.id_jugador = form.elements.id_jugador.value;
        datos.accion = datos.id_partida ? 'editar' : 'alta';
    }

    ocupado = true;
    botonGuardar.disabled = true;
    errorEditor.textContent = '';

    try {
        const res = await pedir(entidad, {}, datos);
        editor.close();
        aviso(res.mensaje);
        try {
            await cargar();
        } catch {
            aviso(res.mensaje + ' No se pudo refrescar el listado; aplicá el filtro de nuevo.');
        }
    } catch (error) {
        errorEditor.textContent = error.message;
    } finally {
        ocupado = false;
        botonGuardar.disabled = false;
    }
}

form.addEventListener('submit', guardarFormulario);
document.querySelector('#cancelar').addEventListener('click', () => {
    if (!ocupado) {
        editor.close();
    }
});
editor.addEventListener('cancel', evento => {
    if (ocupado) {
        evento.preventDefault();
    }
});
document.querySelector('#nuevo').addEventListener('click', () => abrir());
filtros.addEventListener('submit', evento => {
    evento.preventDefault();
    cargar().catch(() => {});
});
document.querySelector('#limpiar').addEventListener('click', () => {
    filtros.reset();
    cargar().catch(() => {});
});

// Carga inicial del listado y apertura directa si viene por parametro de URL.
(async () => {
    try {
        await cargarJugadores();
        const consulta = new URLSearchParams(location.search);

        if (!esJugadores && consulta.has('id_jugador')) {
            const idJugador = consulta.get('id_jugador');
            if ([...filtros.elements.id_jugador.options].some(opcion => opcion.value === idJugador)) {
                filtros.elements.id_jugador.value = idJugador;
            }
        }

        await cargar();

        if (consulta.get('accion') === 'alta') {
            await abrir();
        } else if (esJugadores && consulta.get('accion') === 'editar' && Number(consulta.get('id')) > 0) {
            await abrir({ id: consulta.get('id') });
        }
    } catch (error) {
        aviso(error.message);
    }
})();
