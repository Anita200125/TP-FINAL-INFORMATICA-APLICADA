// Vistas públicas filtradas. Cada categoría conserva sus reglas y sus marcas.
let secciones=[], todasLasSecciones=[], consulta=0, errorRanking=false;
const parametrosRanking=new URLSearchParams(location.search);
let vistaRanking=['juego','general','pareja'].includes(parametrosRanking.get('vista'))?parametrosRanking.get('vista'):'general';
const categoriasPublicas={
 general_historico:{titulo:'Ranking general · todos los jugadores',vista:'general'},
 living_individual:{titulo:'Living · Contrarreloj',juego:1,vista:'individual'},
 living_cpu:{titulo:'Living · Desafío de puntos · 1 jugador',juego:1,vista:'individual'},
 living_humano:{titulo:'Living · Desafío de puntos · 2 jugadores',juego:1,vista:'jugadores'},
 pepino_cpu:{titulo:'Pepino · 1 jugador',juego:2,vista:'individual'},
 pepino_humano:{titulo:'Pepino · 2 jugadores',juego:2,vista:'jugadores'},
 pajaros_gato:{titulo:'Pájaros · Gato',juego:3,vista:'individual'},
 pajaros_perro:{titulo:'Pájaros · Perro',juego:3,vista:'individual'}
};
function comparacionActual(){
  try { const d=JSON.parse(sessionStorage.getItem('contrareloj_comparacion_sesion')||'null'); return d && Array.isArray(d.jugadores) && d.jugadores.length===2 ? d : null; } catch (_) { return null; }
}
function aplicarVistaRanking(){
  const juego=Number(document.querySelector('#juego-elegido').value);
  const hayPareja = !!comparacionActual()?.jugadores[0]?.partidas;
  document.querySelector('[data-vista=pareja]').hidden = !hayPareja;
  if (vistaRanking === 'pareja' && !hayPareja) vistaRanking = 'general';
  document.querySelector('#filtro-juego').hidden=vistaRanking!=='juego';
  document.querySelectorAll('[data-vista]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.vista===vistaRanking)));
  const textos={general:'Todos los participantes reales con resultados guardados. Éxito = (victorias + ½ empates) / partidas evaluadas × 100. No suma puntos de distintos juegos. La dificultad de las pruebas puede variar.',pareja:'Solo las competencias compartidas por las dos personas de la última partida de esta pestaña. Victoria = 1, empate = ½, derrota = 0. Los juegos individuales no cuentan.',juego:'Mejores marcas históricas del minijuego elegido, separadas por modalidad y personaje. Los empates comparten posición.'};
  document.querySelector('#criterio').textContent=textos[vistaRanking];
  let estado=document.querySelector('#estado');
  if(vistaRanking==='pareja'){
    const d=comparacionActual();
    secciones=d?[{id:'pareja_actual',titulo:'Comparación de esta partida',menor:false,unidad:'pts',filas:d.jugadores.map(r=>new BarraRanking(r))}]:[];
    estado.textContent=d?(d.jugadores[0].partidas?`${d.jugadores[0].partidas} competencias compartidas. ${d.pendientes?'Resultados locales; guardado pendiente.':'Resultados de esta partida.'}`:'Todavía no hay competencias compartidas.'):'Disponible al finalizar una partida de dos jugadores reales en esta pestaña.';
  }else{
    secciones=todasLasSecciones.filter(c=>vistaRanking==='juego'?c.juego===juego:c.vista==='general').map(c=>({...c,filas:c.filas.map(r=>new BarraRanking(r))}));
    const jugadores=new Set(secciones.flatMap(c=>c.filas.map(r=>r.id_jugador)));
    estado.textContent=errorRanking?'No se pudo consultar el ranking histórico.':jugadores.size?jugadores.size+' jugadores con resultados en esta vista.':'Todavía no hay resultados en esta vista.';
  }
  resizeCanvas(ANCHO_RANK,altoRanking());
  document.querySelector('#grafico').hidden = !secciones.length || (vistaRanking === 'general' && !secciones.some(c=>c.filas.length));
  comunicarAlturaRanking();
}
const formato=new Intl.NumberFormat('es-AR');
const ANCHO_RANK=750;
function comunicarAlturaRanking(){
  if (!document.body.classList.contains('embebido')) return;
  requestAnimationFrame(()=>{
    const alto = document.body.getBoundingClientRect().height;
    window.parent.postMessage({tipo:'altura-ranking',alto:Math.ceil(alto)+4},location.origin);
  });
}
class BarraRanking {
  constructor(r) {Object.assign(this,r);this.ancho=0;}
  dibujar(y,c,maximo,minimo) {
    const x=252,w=320, color=this.posicion===1?'#fbbf24':this.posicion===2?'#cbd5e1':this.posicion===3?'#d99a65':'#22d3ee';
    noStroke();fill(color);textAlign(LEFT,CENTER);textSize(15);text(this.posicion===null?'—':String(this.posicion).padStart(2,'0'),17,y+16);
    fill('#f4f4f5');textSize(14);text(this.alias,55,y+11,185,25);
    fill('#b9b5c8');textSize(11);const detalle=c.id==='general_historico'||c.id==='pareja_actual'?`${this.victorias}V · ${this.empates}E · ${this.derrotas}D / ${c.id==='general_historico'?this.evaluadas:this.partidas}`:formato.format(this.partidas)+(this.partidas===1?' partida':' partidas');text(detalle,55,y+39);
    fill('#353447');rect(x,y,w,30,4);
    if(this.marca!==null){
      const negativo=!c.menor&&minimo<0,rango=maximo-minimo||1;
      const cero=negativo?x+w*(-minimo/rango):x;
      const objetivo=c.menor?w*(1+minimo)/(1+this.marca):negativo?w*Math.abs(this.marca)/rango:c.id==='general_historico'?w*this.marca/100:c.id==='pareja_actual'?w*this.marca/Math.max(1,this.partidas):maximo>0?w*this.marca/maximo:0;
      this.ancho=lerp(this.ancho,Math.max(0,objetivo),.13);
      fill(this.marca<0?'#fb7185':color);rect(negativo&&this.marca<0?cero-this.ancho:cero,y,this.ancho,30,4);
      if(negativo){stroke('#e4e4e7');line(cero,y,cero,y+30);noStroke();}
    }
    fill(color);textSize(13);text(this.marca===null?'Sin marca':c.menor?this.marca.toFixed(2)+' s':(c.id==='general_historico'?this.marca.toLocaleString('es-AR',{maximumFractionDigits:2})+' %':formato.format(this.marca)+' '+c.unidad),585,y+15);
    stroke('#343241');line(16,y+49,734,y+49);noStroke();
  }
}
function altoRanking(){return Math.max(155,20+secciones.reduce((h,c)=>h+90+Math.max(1,c.filas.length)*55,0));}
async function actualizar(){
  const turno=++consulta,estado=document.querySelector('#estado');estado.textContent='Consultando resultados…';
  try{
    const res=await fetch('../api/ranking_global.php',{cache:'no-store'}), json=await res.json();
    if(!res.ok||!json.ok||!Array.isArray(json.datos))throw Error(json.mensaje||'Error del servidor.');
    if(turno!==consulta)return;
    todasLasSecciones=json.datos.filter(c=>categoriasPublicas[c.id]).map(c=>({...c,...categoriasPublicas[c.id]}));
    errorRanking=false;aplicarVistaRanking();
  }catch(e){if(turno===consulta){errorRanking=true;todasLasSecciones=[];aplicarVistaRanking();if(vistaRanking!=='pareja')estado.textContent='No se pudo consultar el ranking. '+e.message;}}
}
function setup(){
  if(new URLSearchParams(location.search).get('embed')==='1')document.body.classList.add('embebido');
  const c=createCanvas(ANCHO_RANK,155);c.parent('grafico');textFont('monospace');
  document.querySelectorAll('[data-vista]').forEach(b=>b.addEventListener('click',()=>{vistaRanking=b.dataset.vista;aplicarVistaRanking();}));
  document.querySelector('#juego-elegido').addEventListener('change',aplicarVistaRanking);
  aplicarVistaRanking();
  if (document.body.classList.contains('embebido') && typeof ResizeObserver !== 'undefined') new ResizeObserver(comunicarAlturaRanking).observe(document.body);
  window.addEventListener('focus',actualizar);
  window.addEventListener('storage',e=>{if(e.key==='contrareloj_ranking_actualizado')actualizar();});actualizar();
}
function draw(){
  background('#1d1b29');let y=17;
  for(const c of secciones){
    noStroke();fill('#fbbf24');textSize(16);textAlign(LEFT,CENTER);text(c.titulo.toUpperCase(),16,y+15);
    fill('#c9c4d3');textSize(12);text(c.id==='general_historico'?'Porcentaje de éxito · V/E/D y partidas evaluadas':c.id==='pareja_actual'?'Puntos de competencia · V/E/D y partidas compartidas':c.menor?'Menor tiempo válido':'Mayor cantidad de '+c.unidad,16,y+40);
    const valores=c.filas.filter(f=>f.marca!==null).map(f=>f.marca);
    const maximo=valores.reduce((m,v)=>Math.max(m,v),0),minimo=c.menor?(valores.length?valores.reduce((m,v)=>Math.min(m,v),Infinity):0):valores.reduce((m,v)=>Math.min(m,v),0);
    if(!c.filas.length){fill('#b9b5c8');textSize(14);text('Sin resultados todavía.',17,y+79);}
    c.filas.forEach((f,i)=>f.dibujar(y+62+i*55,c,maximo,minimo));
    y+=90+Math.max(1,c.filas.length)*55;
  }
}
