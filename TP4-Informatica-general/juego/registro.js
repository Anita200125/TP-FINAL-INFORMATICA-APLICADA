// Conecta el sketch con PHP; no modifica la mecánica ni las clases de p5.js.
const registroEstado = document.querySelector('#estado-registro');
const registroSelects = [document.querySelector('#jugador-registro-1'), document.querySelector('#jugador-registro-2')];
const botonReintentar = document.querySelector('#reintentar-registro');
const tokenRegistro = document.querySelector('meta[name="csrf-token"]').content;
let partidaRegistro = null;
// La elección inicial queda fija durante todo el recorrido.
let idsSesion = [], sesionCPU = false;
function rivalCPUActivo() { return partidaRegistro?.modo === 'competitivo' && partidaRegistro.cpu === true; }
function etiquetaRival() { return rivalCPUActivo() ? 'RIVAL' : 'J2'; }
const resultadosSesion = [];

const pendientesRegistro = new Map();
let enviandoRegistro = false;

let consultaJugadoresRegistro = 0;
async function cargarJugadoresRegistro() {
  const consulta = ++consultaJugadoresRegistro;
  try {
    const respuesta = await fetch('../api/jugadores.php', {cache:'no-store'});
    const json = await respuesta.json();
    if (!respuesta.ok || !json.ok) throw Error(json.mensaje || 'Error de consulta');
    if (consulta !== consultaJugadoresRegistro) return false;
    for (const selector of registroSelects) {
      const anterior = selector.value;
      selector.replaceChildren(new Option('Seleccioná un jugador', ''));
      for (const jugador of json.datos) selector.add(new Option(`${jugador.alias} (${jugador.nombre})`, jugador.id_jugador));
      selector.value = anterior;
      if (selector.selectedIndex === -1) selector.selectedIndex = 0;
    }
    registroEstado.textContent = 'Elegí un jugador existente o registrá uno nuevo.';
    return true;
  } catch (error) {
    if (consulta !== consultaJugadoresRegistro) return false;
    registroEstado.textContent = 'No se pudieron consultar jugadores: ' + error.message;
    return false;
  }
}
function iniciarRegistroPartida(minijuego, modo) {
  const cpu = modo === 'competitivo' && sesionCPU;
  const ids = idsSesion.slice(0, modo === 'competitivo' && !cpu ? 2 : 1);
  // El identificador y los jugadores se fijan al comenzar, no en draw().
  const valido = ids.length === (modo === 'competitivo' && !cpu ? 2 : 1) && ids.every(id => Number.isInteger(id) && id > 0) && new Set(ids).size === ids.length;
  partidaRegistro = valido && typeof crypto.randomUUID === 'function'
    ? {id_partida:crypto.randomUUID(), minijuego, modo, ids, cpu, cerrado:false} : null;
  registroEstado.textContent = partidaRegistro ? 'Partida en curso: se guardará al finalizar.' : 'Partida sin registro: faltan jugadores válidos o un identificador seguro.';
}
function cerrarRegistro(resultados) {
  if (!partidaRegistro || partidaRegistro.cerrado) return;
  partidaRegistro.cerrado = true;
  const {id_partida,minijuego,modo,ids,cpu} = partidaRegistro;
  const datos = {id_partida,minijuego,modo,resultados:resultados.slice(0,ids.length).map((r,i)=>({...r,id_jugador:ids[i]}))};
  if (cpu) { datos.rival_cpu = true; datos.puntos_cpu = resultados[1].puntos; }
  resultadosSesion.push(datos);
  pendientesRegistro.set(id_partida, datos);
  enviarPendientesRegistro();
}
function guardarResultadoIndividual(puntos, segundos, personaje, gano) {
  cerrarRegistro([{puntos,tiempo_ms:Math.round(segundos*1000),personaje,resultado:gano?'victoria':'derrota'}]);
}
function guardarCompetencia(puntos1,puntos2,tiempo_ms) {
  const resultado = (a,b) => a===b?'empate':a>b?'victoria':'derrota';
  cerrarRegistro([
    {puntos:puntos1,tiempo_ms,personaje:'persona',resultado:resultado(puntos1,puntos2)},
    {puntos:puntos2,tiempo_ms,personaje:'persona',resultado:resultado(puntos2,puntos1)}
  ]);
}
async function enviarPendientesRegistro() {
  if (enviandoRegistro) return;
  enviandoRegistro = true;
  botonReintentar.hidden = true;
  try {
    for (const [id, datos] of pendientesRegistro) {
      registroEstado.textContent = 'Guardando resultado en MySQL…';
      const respuesta = await fetch('../api/resultados.php', {
        method:'POST', headers:{'Content-Type':'application/json','X-CSRF-Token':tokenRegistro}, body:JSON.stringify(datos)
      });
      const json = await respuesta.json();
      if (!respuesta.ok || !json.ok) throw Error(json.mensaje || 'No se pudo guardar');
      pendientesRegistro.delete(id);
      registroEstado.textContent = 'Resultado confirmado por MySQL · Juego ' + datos.minijuego + '.';
      try { localStorage.setItem('contrareloj_ranking_actualizado', id); } catch (_) {}
    }
  } catch (error) {
    registroEstado.textContent = 'Guardado pendiente: ' + error.message + '. Podés continuar jugando y reintentar sin cerrar esta página.';
  } finally {
    enviandoRegistro = false;
    botonReintentar.hidden = pendientesRegistro.size === 0;
  }
}
document.querySelector('#cargar-jugadores').addEventListener('click', cargarJugadoresRegistro);
botonReintentar.addEventListener('click', enviarPendientesRegistro);
window.addEventListener('beforeunload', e => {if(pendientesRegistro.size){e.preventDefault();e.returnValue='';}});
cargarJugadoresRegistro();

// Conserva la corrección de las flechas. No bloquea controles de formulario.
window.addEventListener('keydown', evento => {
  if (evento.target.closest?.('#panel-registro, input, select, textarea, button, a, [contenteditable]')) return;
  if (typeof faseSesion !== 'undefined' && faseSesion === 'juego' && ['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(evento.key)) evento.preventDefault();
}, {capture:true});


// Alta de jugadores desde el propio juego. Reutiliza la API del ABM.
const formularioAltaJuego = document.querySelector('#form-nuevo-jugador');
const botonesAltaJuego = [...document.querySelectorAll('.nuevo-jugador')];
const estadoAltaJuego = document.querySelector('#estado-alta');
const botonActualizarJugadores = document.querySelector('#cargar-jugadores');
let destinoAltaJuego = 0;
let altaJuegoEnCurso = false;

function mostrarAltaJuego(indice) {
  if (altaJuegoEnCurso) return;
  destinoAltaJuego = indice;
  formularioAltaJuego.reset();
  estadoAltaJuego.textContent = '';
  document.querySelector('#titulo-alta').textContent = 'Nuevo jugador ' + (indice + 1);
  formularioAltaJuego.hidden = false;
  botonesAltaJuego.forEach((b, i) => b.setAttribute('aria-expanded', String(i === indice)));
  formularioAltaJuego.elements.nombre.focus();
}
function ocultarAltaJuego() {
  formularioAltaJuego.hidden = true;
  formularioAltaJuego.reset();
  estadoAltaJuego.textContent = '';
  botonesAltaJuego.forEach(b => b.setAttribute('aria-expanded', 'false'));
}
function fechaLocalRegistro() {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth()+1).padStart(2,'0')}-${String(hoy.getDate()).padStart(2,'0')}`;
}
async function registrarJugadorDesdeJuego(evento) {
  evento.preventDefault();
  if (altaJuegoEnCurso || !formularioAltaJuego.reportValidity()) return;
  const campos = formularioAltaJuego.elements;
  const nombre = campos.nombre.value.trim();
  const alias = campos.alias.value.trim();
  const edad = Number(campos.edad.value);
  if (!nombre || !alias || !Number.isInteger(edad) || edad < 1 || edad > 120) {
    estadoAltaJuego.textContent = 'Completá nombre, alias y una edad válida (1 a 120).';
    return;
  }
  const destino = destinoAltaJuego;
  const datos = {accion:'alta', nombre, alias, edad, fecha:fechaLocalRegistro()};
  altaJuegoEnCurso = true;
  const controles = [...formularioAltaJuego.querySelectorAll('input, button'), ...botonesAltaJuego, botonActualizarJugadores, ...document.querySelectorAll('input[name="modo-sesion"]')];
  controles.forEach(c => c.disabled = true);
  estadoAltaJuego.textContent = 'Registrando jugador…';
  try {
    const respuesta = await fetch('../api/jugadores.php', {
      method:'POST', headers:{'Content-Type':'application/json','X-CSRF-Token':tokenRegistro},
      body:JSON.stringify(datos)
    });
    const json = await respuesta.json();
    if (!respuesta.ok || !json.ok) throw Error(json.mensaje || 'No se pudo registrar');
    const id = String(json.datos.id);
    // La respuesta del alta permite seleccionarlo incluso si falla la recarga de la lista.
    for (const selector of registroSelects) {
      if (![...selector.options].some(o => o.value === id)) selector.add(new Option(`${alias} (${nombre})`, id));
    }
    registroSelects[destino].value = id;
    const listaActualizada = await cargarJugadoresRegistro();
    // Si otra consulta anterior reemplazó la lista, asegurar la selección recién creada.
    for (const selector of registroSelects) {
      if (![...selector.options].some(o => o.value === id)) selector.add(new Option(`${alias} (${nombre})`, id));
    }
    registroSelects[destino].value = id;
    ocultarAltaJuego();
    registroEstado.textContent = `${alias} registrado y seleccionado como Jugador ${destino+1} para la próxima partida.` +
      (listaActualizada ? '' : ' No se pudo actualizar la lista completa; el alta fue confirmada.');
  } catch (error) {
    estadoAltaJuego.textContent = 'No se confirmó el registro: ' + error.message + '. Si se cortó la conexión, consultá la lista antes de volver a guardar.';
  } finally {
    altaJuegoEnCurso = false;
    controles.forEach(c => c.disabled = false);
  }
}
botonesAltaJuego.forEach(b => b.addEventListener('click', () => mostrarAltaJuego(Number(b.dataset.slot))));
document.querySelector('#cancelar-nuevo-jugador').addEventListener('click', ocultarAltaJuego);
formularioAltaJuego.addEventListener('submit', registrarJugadorDesdeJuego);
