// Prueba de transiciones con el sketch real y DOM/p5 simulados. Node 18+.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),path=require('node:path');
const root=path.resolve(__dirname,'..');
const leer=f=>fs.readFileSync(path.join(root,f),'utf8');
const nodes=new Map();
function nodo(id=''){if(!nodes.has(id))nodes.set(id,{hidden:false,style:{},value:'',textContent:'',disabled:false,options:[],selectedOptions:[],addEventListener(){},append(){},replaceChildren(){},blur(){}});return nodes.get(id);}
const context=vm.createContext({console,document:{querySelector:nodo,querySelectorAll:()=>[],createElement:()=>nodo('nuevo'),activeElement:nodo('active')},window:{scrollTo(){},addEventListener(){}},location:{origin:'http://localhost'},sessionStorage:{setItem(){},removeItem(){}},setInterval:()=>1,clearInterval(){},Math,max:Math.max,millis:()=>100000,registroSelects:[{options:[]},{options:[]}],localStorage:{getItem:()=>null,setItem(){}},idsSesion:[1],sesionCPU:true,pendientesRegistro:new Map(),enviandoRegistro:false,resultadosSesion:[],registroEstado:{textContent:'OK'},guardarResultadoIndividual(){},guardarCompetencia(){}});
const run=s=>vm.runInContext(s,context);
run(leer('juego/sketch.js'));run(leer('juego/flujo.js'));
// Avoid drawing; test real game ending functions and real flow wrapper.
run('dibujarFondo=()=>{}; controlarAlarmaDeJuego=()=>{}; faseSesion="juego"; pantallaFin=()=>{}; pantallaMenuPepino=()=>{};');
run('gameMode="2J"; gameState="JUEGO"; jugador1={puntos:-11}; jugador2={puntos:-6}; tiempoInicio=0; pantallaJuego2J();');
assert.equal(run('gameState'),'FIN');run('draw()');assert.equal(run('faseSesion'),'juego');run('volverAlMenu()');assert.equal(run('gameState'),'MENU_PEPINO');
run('gameMode="1J"; gameState="JUEGO"; tiempoInicio=0; pantallaJuego1J()');assert.equal(run('gameState'),'FIN');assert.equal(run('resultado1J.completo'),false);run('volverAlMenu()');assert.equal(run('gameState'),'MENU_PEPINO');
run('gameState="JUEGO"; objetivosRecolectados=new Set(TIPOS_OBJETO); tiempoTranscurrido=15; revisarObjetivoCompleto1J()');assert.equal(run('gameState'),'FIN');assert.equal(run('resultado1J.completo'),true);run('volverAlMenu()');assert.equal(run('gameState'),'MENU_PEPINO');
run('gameState="RESULTADO_RONDA_PEPINO"; rondaPepino=5; puntosPepinoJ1=1; puntosPepinoJ2=4; siguienteRondaPepino()');assert.equal(run('gameState'),'FIN_PEPINO');run('volverAlMenu()');assert.equal(run('gameState'),'ELEGIR_ANIMAL');
run('gameState="FIN_PAJARO"; pantallaFinPajaro=()=>{}; draw()');assert.equal(run('faseSesion'),'final');assert.equal(nodo('#zona-juego').hidden,true);assert.equal(nodo('#fin-sesion').hidden,false);
console.log('OK: desafío de puntos, contrarreloj ganado/perdido, pepino perdido y final de pájaros.');
