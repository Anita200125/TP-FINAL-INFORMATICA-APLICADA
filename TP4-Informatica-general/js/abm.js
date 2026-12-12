// ABM: el navegador envía JSON, recibe la respuesta y consulta nuevamente el listado.
const raiz=document.querySelector('#abm');
const entidad=raiz.dataset.entidad, jugadores=entidad==='jugadores';
const filtros=document.querySelector('#filtros'), cuerpo=document.querySelector('#registros');
const editor=document.querySelector('#editor'), form=document.querySelector('#form-editor');
const mensaje=document.querySelector('#mensaje'), errorEditor=document.querySelector('#error-editor');
const guardar=document.querySelector('#guardar');
const token=document.querySelector('meta[name="csrf-token"]').content;
let secuencia=0, ocupado=false;
async function pedir(servicio, consulta={}, datos=null){
  const url='api/'+servicio+'.php?'+new URLSearchParams(consulta);
  const opciones=datos===null?{}:{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':token},body:JSON.stringify(datos)};
  const respuesta=await fetch(url,opciones);
  let json; try{json=await respuesta.json();}catch{throw new Error('El servidor no devolvió JSON válido.');}
  if(!respuesta.ok||!json.ok) throw new Error(json.mensaje||'Error HTTP '+respuesta.status);
  return json;
}
function aviso(t){mensaje.textContent=t;}
function celda(fila,valor){const td=fila.insertCell();td.textContent=String(valor??'');return td;}
function boton(t,clase,fn){const b=document.createElement('button');b.type='button';b.textContent=t;b.className='abm-btn '+clase;b.addEventListener('click',fn);return b;}
function dibujar(datos){
  cuerpo.replaceChildren();
  if(!datos.length){const td=celda(cuerpo.insertRow(),'No hay registros para estos criterios.');td.colSpan=jugadores?6:9;return;}
  datos.forEach((r,i)=>{
    const fila=cuerpo.insertRow();
    const id=jugadores?r.id_jugador:r.id_puntaje;
    const valores=jugadores?[id,r.nombre+' / '+r.alias,r.edad,r.fecha,r.cantidad_puntajes]:[filtros.elements.orden.value==='total'?i+1:id,r.alias+' / '+r.nombre_jugador,r.personaje,r.puntaje_juego_1,r.puntaje_juego_2,r.puntaje_juego_3,r.total,r.fecha];
    valores.forEach(v=>celda(fila,v));
    const acciones=celda(fila,'');acciones.append(boton('Editar','abm-edit',()=>abrir(id)),document.createTextNode(' '),boton('Eliminar','abm-danger',()=>eliminar(id)));
    if(jugadores){const a=document.createElement('a');a.href='puntajes.php?id_jugador='+id;a.textContent=' Ver puntajes';a.className='text-cyan-300';acciones.append(a);}
  });
}
async function cargar(){
  const turno=++secuencia;
  try{const datos=Object.fromEntries(new FormData(filtros));const r=await pedir(entidad,datos);if(turno===secuencia)dibujar(r.datos);}
  catch(e){if(turno===secuencia)aviso(e.message);throw e;}
}
async function cargarJugadores(){
  if(jugadores)return;
  const r=await pedir('jugadores');
  for(const [select,todos] of [[filtros.elements.id_jugador,true],[form.elements.id_jugador,false]]){
    const anterior=select.value;select.replaceChildren();select.add(new Option(todos?'Todos':'Seleccioná un jugador',todos?'0':''));
    r.datos.forEach(j=>select.add(new Option(j.alias+' / '+j.nombre,j.id_jugador)));
    if([...select.options].some(o=>o.value===anterior))select.value=anterior;
  }
}
function fechaHoy(){const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10);}
function total(){if(!jugadores){document.querySelector('#total-preview').textContent=[1,2,3].reduce((s,i)=>s+Number(form.elements['puntaje_juego_'+i].value||0),0);}}
async function abrir(id=0){
  if(ocupado||editor.open)return;ocupado=true;errorEditor.textContent='';
  try{form.reset();if(!jugadores)await cargarJugadores();form.elements.id.value=id||'';form.elements.fecha.value=fechaHoy();
    if(!jugadores&&filtros.elements.id_jugador.value!=='0')form.elements.id_jugador.value=filtros.elements.id_jugador.value;
    if(id){const r=await pedir(entidad,{id});for(const [k,v] of Object.entries(r.datos[0]))if(form.elements.namedItem(k))form.elements.namedItem(k).value=v;}
    document.querySelector('#titulo-editor').textContent=(id?'Editar ':'Nuevo ')+(jugadores?'jugador':'puntaje');total();editor.showModal();
  }catch(e){aviso(e.message);}finally{ocupado=false;}
}
async function eliminar(id){
  if(ocupado||!confirm(jugadores?'¿Eliminar al jugador y sus resultados asociados?':'¿Eliminar este puntaje?'))return;
  ocupado=true;try{const r=await pedir(entidad,{}, {accion:'eliminar',id});aviso(r.mensaje);try{await cargar();}catch{aviso(r.mensaje+' No se pudo actualizar el listado; aplicá el filtro de nuevo.');}}catch(e){aviso(e.message);}finally{ocupado=false;}
}
form.addEventListener('submit',async e=>{
  e.preventDefault();if(ocupado||!form.reportValidity())return;
  ocupado=true;guardar.disabled=true;errorEditor.textContent='';
  const datos=Object.fromEntries(new FormData(form));
  if(jugadores && (!datos.nombre.trim() || !datos.alias.trim())){errorEditor.textContent='Completá nombre y alias.';ocupado=false;guardar.disabled=false;return;}
  datos.accion=datos.id?'editar':'alta';
  try{const r=await pedir(entidad,{},datos);editor.close();aviso(r.mensaje);try{await cargar();}catch{aviso(r.mensaje+' No se pudo refrescar el listado; aplicá el filtro de nuevo.');}}
  catch(e){errorEditor.textContent=e.message;}finally{ocupado=false;guardar.disabled=false;}
});
form.addEventListener('input',total);
document.querySelector('#cancelar').addEventListener('click',()=>{if(!ocupado)editor.close();});
editor.addEventListener('cancel',e=>{if(ocupado)e.preventDefault();});
document.querySelector('#nuevo').addEventListener('click',()=>abrir());
filtros.addEventListener('submit',e=>{e.preventDefault();cargar().catch(()=>{});});
document.querySelector('#limpiar').addEventListener('click',()=>{filtros.reset();cargar().catch(()=>{});});
(async()=>{try{await cargarJugadores();const q=new URLSearchParams(location.search);if(!jugadores&&q.has('id_jugador')){const id=q.get('id_jugador');if([...filtros.elements.id_jugador.options].some(o=>o.value===id))filtros.elements.id_jugador.value=id;}await cargar();if(q.get('accion')==='alta')await abrir();if(q.get('accion')==='editar' && Number(q.get('id'))>0)await abrir(q.get('id'));}catch(e){aviso(e.message);}})();
