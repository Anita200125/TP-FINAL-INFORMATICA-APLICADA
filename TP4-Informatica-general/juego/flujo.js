// Interfaz de tres pantallas. Las mecánicas del sketch y las API no cambian.
const entradaJuego = document.querySelector('#entrada');
const zonaJuego = document.querySelector('#zona-juego');
const finSesion = document.querySelector('#fin-sesion');
const empezarSesion = document.querySelector('#comenzar-sesion');
const avisoEntrada = document.querySelector('#aviso-entrada');
const rankingFinal = document.querySelector('#ranking-final');
const estadoFinal = document.querySelector('#estado-final');
const reintentarFinal = document.querySelector('#reintentar-final');
const nuevaSesion = document.querySelector('#nueva-sesion');
let faseSesion = 'entrada', motorPreparado = false;
let monitorFinal = null, rankingCargado = false, rankingConPendientes = false;

const modosSesion = [...document.querySelectorAll('input[name="modo-sesion"]')];
function modoElegido() { return modosSesion.find(r => r.checked)?.value || '1'; }
function actualizarModoEntrada() {
  if (altaJuegoEnCurso) return;
  const dos = modoElegido() === '2';
  document.querySelector('#campo-j2').hidden = !dos;
  if (!dos) { registroSelects[1].value = ''; if (!formularioAltaJuego.hidden && destinoAltaJuego === 1) ocultarAltaJuego(); }
  avisoEntrada.textContent = '';
}
modosSesion.forEach(r => r.addEventListener('change', actualizarModoEntrada));
function jugadorElegido(i) { return Number(registroSelects[i].value) > 0; }
function participantesValidos() {
  return jugadorElegido(0) && jugadorElegido(1) && registroSelects[0].value !== registroSelects[1].value;
}
function nombreParticipante(i) { return registroSelects[i].selectedOptions[0]?.textContent || 'Jugador ' + (i+1); }
function mostrarJuego() {
  faseSesion = 'juego';
  entradaJuego.hidden = true; finSesion.hidden = true; zonaJuego.hidden = false;
  document.activeElement?.blur(); window.scrollTo(0,0);
}
empezarSesion.addEventListener('click', () => {
  if (!motorPreparado || altaJuegoEnCurso || !formularioAltaJuego.hidden) {
    avisoEntrada.textContent = 'Terminá o cancelá el registro antes de continuar.'; return;
  }
  if (!jugadorElegido(0)) { avisoEntrada.textContent = 'Seleccioná o registrá al Jugador 1.'; return; }
  if (modoElegido() === '2' && !participantesValidos()) {
    avisoEntrada.textContent = 'Elegí dos jugadores distintos para la competencia.'; return;
  }
  avisoEntrada.textContent = '';
  sesionCPU = modoElegido() === '1';
  idsSesion = sesionCPU ? [Number(registroSelects[0].value)] : registroSelects.map(s => Number(s.value));
  try { sessionStorage.removeItem('contrareloj_comparacion_sesion'); } catch (_) {}
  cargarMejorTiempo();
  mostrarJuego();
});

// El rival se fijó al iniciar la sesión. No se vuelve a pedir un participante.
function filaResumen(etiqueta, valor) {
  const fila = document.createElement('div'); fila.className = 'dato-final';
  const nombre = document.createElement('span'); nombre.textContent = etiqueta;
  const dato = document.createElement('strong'); dato.textContent = valor;
  fila.append(nombre,dato); document.querySelector('#resumen-final').append(fila);
}
// La comparación de esta partida usa solo competencias compartidas por los dos humanos.
function guardarComparacionSesion() {
  const par = !sesionCPU && idsSesion.length === 2 ? idsSesion : [];
  const jugadores = par.map(id => ({id_jugador:id,alias:[...registroSelects[0].options].find(o=>Number(o.value)===id)?.textContent?.split(' (')[0] || ('Jugador '+id),partidas:0,victorias:0,empates:0,derrotas:0,marca:0,posicion:null}));
  for (const partida of resultadosSesion) {
    if (partida.modo !== 'competitivo' || partida.rival_cpu || jugadores.length!==2 || partida.resultados.length!==2 || !jugadores.every(j=>partida.resultados.some(r=>r.id_jugador===j.id_jugador))) continue;
    for (const j of jugadores) {
      const resultado=partida.resultados.find(r=>r.id_jugador===j.id_jugador).resultado;
      j.partidas++;
      if (resultado==='victoria') { j.victorias++; j.marca+=1; }
      else if (resultado==='empate') { j.empates++; j.marca+=0.5; }
      else if (resultado==='derrota') j.derrotas++;
    }
  }
  jugadores.sort((a,b)=>b.marca-a.marca || a.id_jugador-b.id_jugador);
  jugadores.forEach((j,i)=>{j.posicion=j.partidas?(i && j.marca===jugadores[i-1].marca?jugadores[i-1].posicion:i+1):null;if(!j.partidas)j.marca=null;});
  try { sessionStorage.setItem('contrareloj_comparacion_sesion',JSON.stringify({jugadores,pendientes:pendientesRegistro.size>0})); } catch (_) {}
}
function mostrarFinal() {
  if (faseSesion !== 'juego') return;
  faseSesion = 'final'; zonaJuego.hidden = true; entradaJuego.hidden = true; finSesion.hidden = false;
  const aliasPorId = id => {
    const opcion = [...registroSelects[0].options].find(o => Number(o.value) === id);
    return opcion?.textContent?.split(' (')[0] || ('Jugador ' + id);
  };
  const participantes = new Set(resultadosSesion.flatMap(p => p.resultados.map(r => r.id_jugador)));
  document.querySelector('#participantes-final').textContent = [...participantes].map(aliasPorId).join(' · ');
  document.querySelector('#resumen-final').replaceChildren();
  document.querySelector('#titulo-final').textContent = '¡RECORRIDO COMPLETADO!';
  for (const partida of resultadosSesion) {
    const titulo = (partida.minijuego === 1 ? 'Living ' + (partida.modo === 'individual' ? 'individual' : 'competitivo') : partida.minijuego === 2 ? 'Pepino' : 'Pájaros');
    for (const r of partida.resultados) {
      const estado = {victoria:'Victoria', derrota:'Derrota', empate:'Empate'}[r.resultado] || r.resultado;
      let valor;
      if (partida.minijuego === 1 && partida.modo === 'individual') valor = (r.tiempo_ms / 1000).toFixed(2) + ' s';
      else if (partida.minijuego === 1) valor = r.puntos + ' puntos';
      else if (partida.minijuego === 2) valor = r.puntos + ' rondas ganadas';
      else valor = r.puntos + ' pájaros · ' + (r.tiempo_ms / 1000).toFixed(2) + ' s · ' + r.personaje;
      filaResumen(titulo + ' · ' + aliasPorId(r.id_jugador), valor + ' · ' + estado);
    }
    if (partida.rival_cpu) filaResumen(titulo + ' · Rival', partida.puntos_cpu + (partida.minijuego === 2 ? ' rondas ganadas' : ' puntos'));
  }
  if (!resultadosSesion.length) filaResumen('Partida', 'No hay resultados registrados.');
  window.scrollTo(0,0);
  actualizarFin(); monitorFinal = setInterval(actualizarFin,300);
}
function actualizarFin() {
  const pendientes = pendientesRegistro.size > 0;
  const ocupado = enviandoRegistro;
  estadoFinal.textContent = registroEstado.textContent;
  reintentarFinal.hidden = !pendientes || ocupado;
  nuevaSesion.disabled = ocupado || pendientes;
  // Consultar el ranking después de que el servidor confirme las escrituras.
  // Si falla la red se muestran los resultados ya guardados y se permite reintentar.
  if (!ocupado && (!rankingCargado || (rankingConPendientes && !pendientes))) {
    guardarComparacionSesion();
    rankingFinal.hidden = false; rankingFinal.src = '../ranking/index.html?embed=1&vista=general&v=final1';
    rankingCargado = true; rankingConPendientes = pendientes;
  }
}
reintentarFinal.addEventListener('click', () => enviarPendientesRegistro());
nuevaSesion.addEventListener('click', () => { if (!enviandoRegistro && !pendientesRegistro.size) {clearInterval(monitorFinal);location.reload();} });

// p5 inicializa el canvas en setup; lo ubicamos dentro de su propia pantalla.
const setupOriginalSesion = setup;
setup = function () {
  setupOriginalSesion();
  const canvas = document.querySelector('canvas'); if (canvas) zonaJuego.append(canvas);
  motorPreparado = true; empezarSesion.disabled = false;
};
const drawOriginalSesion = draw;
draw = function () {
  if (faseSesion !== 'juego') return;
  drawOriginalSesion();
  if (gameState === 'FIN_PAJARO') mostrarFinal();
};
const volverMenuOriginalSesion = volverAlMenu;
volverAlMenu = function () {
  if (gameState === 'FIN') { gameState = 'MENU_PEPINO'; controlarAlarmaDeJuego(); }
  else if (gameState === 'FIN_PEPINO') { gameState = 'ELEGIR_ANIMAL'; }
  else volverMenuOriginalSesion();
};
const tecladoOriginalSesion = keyPressed, mouseOriginalSesion = mousePressed, touchOriginalSesion = touchStarted;
keyPressed = function (evento) { if (faseSesion === 'juego') return tecladoOriginalSesion(evento); };
mousePressed = function (evento) { if (faseSesion === 'juego') return mouseOriginalSesion(evento); };
touchStarted = function (evento) { if (faseSesion === 'juego') return touchOriginalSesion(evento); };

// Ajustar el iframe al contenido, sin un segundo desplazamiento vertical.
window.addEventListener('message', evento => {
  if (evento.origin !== location.origin || evento.source !== rankingFinal.contentWindow || evento.data?.tipo !== 'altura-ranking') return;
  const alto = Number(evento.data.alto);
  if (Number.isFinite(alto) && alto >= 0) rankingFinal.style.height = Math.max(120, Math.ceil(alto)) + 'px';
});
