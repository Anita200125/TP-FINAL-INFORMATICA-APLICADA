<?php
require __DIR__.'/comun.php';
function categoria_valida(int $j, $modo): bool {
    return ($j===1 && in_array($modo,['individual','competitivo'],true)) || ($j===2 && $modo==='competitivo') || ($j===3 && $modo==='individual');
}
if ($_SERVER['REQUEST_METHOD']==='GET') {
    $j=entero($_GET['minijuego']??1,1,3); $modo=$_GET['modo']??'individual';
    if (!categoria_valida($j,$modo)) fallo('Categoría inválida.');
    $pdo=obtener_conexion();
    $sql='SELECT r.id_resultado,r.id_partida,r.id_jugador,j.alias,r.personaje,r.puntos,r.tiempo_ms,r.resultado,r.fecha FROM resultados_partidas r JOIN jugadores j ON j.id_jugador=r.id_jugador WHERE r.minijuego=? AND r.modo=?';
    if (($_GET['historial']??'')==='1') $sql.=' ORDER BY r.id_resultado DESC';
    elseif ($j===1 && $modo==='individual') $sql.=" AND r.resultado='victoria' AND r.tiempo_ms IS NOT NULL ORDER BY r.tiempo_ms ASC,r.id_resultado ASC";
    else $sql.=' AND r.puntos IS NOT NULL ORDER BY r.puntos DESC,r.id_resultado ASC';
    respuesta(true,'Resultados consultados',consultar($pdo,$sql.' LIMIT 20',[$j,$modo]));
}
$d=entrada();
$id=$d['id_partida']??null;
if (!is_string($id) || !preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D',$id)) fallo('Identificador de partida inválido.');
$j=entero($d['minijuego']??null,1,3); $modo=$d['modo']??null;
if (!categoria_valida($j,$modo)) fallo('Categoría inválida.');
$cpu=$d['rival_cpu']??false;
if (!is_bool($cpu) || ($cpu && $modo!=='competitivo')) fallo('Rival automático inválido.');
$registros=$d['resultados']??null; $cantidad=$modo==='competitivo'&&!$cpu?2:1;
if (!is_array($registros) || count($registros)!==$cantidad || !array_is_list($registros)) fallo('Cantidad de participantes inválida.');
$filas=[]; $ids=[];
$tipoRival=$modo==='individual'?'ninguno':($cpu?'cpu':'humano');
$puntosCPU=$cpu ? entero($d['puntos_cpu']??null,$j===2?0:-10000,$j===2?5:10000) : null;
foreach ($registros as $r) {
    if (!is_array($r)) fallo('Resultado inválido.');
    $jugador=entero($r['id_jugador']??null,1);
    if (in_array($jugador,$ids,true)) fallo('Los jugadores deben ser distintos.');
    $ids[]=$jugador;
    $personaje=$r['personaje']??null; $resultado=$r['resultado']??null;
    if (!in_array($personaje,$j===3?['perro','gato']:['persona'],true)) fallo('Personaje inválido.');
    if (!in_array($resultado,['victoria','derrota','empate'],true)) fallo('Resultado inválido.');
    $puntos=$r['puntos']??null; $tiempo=$r['tiempo_ms']??null;
    if ($j===1 && $modo==='individual') {
        if ($puntos!==null) fallo('Este modo mide tiempo, no puntos.');
        $tiempo=entero($tiempo,0,86400000);
        if ($resultado==='empate' || ($resultado==='victoria' && $tiempo>90000) || ($resultado==='derrota' && $tiempo<90000)) fallo('Resultado individual incompatible con el tiempo.');
    } elseif ($j===1) {
        // Puede haber puntos negativos por las trampas. Límite amplio de seguridad, no una regla del juego.
        $puntos=entero($puntos,-10000,10000); $tiempo=entero($tiempo,45000,45000);
    } elseif ($j===2) {
        $puntos=entero($puntos,0,5); if ($tiempo!==null) fallo('El pepino no registra tiempo final.');
    } else {
        // Hasta 3 aves pueden coincidir en un frame: el contador puede superar 8.
        $puntos=entero($puntos,0,10); $tiempo=entero($tiempo,0,86400000);
        if ($resultado!==($puntos>=8?'victoria':'derrota')) fallo('Resultado incompatible con las aves capturadas.');
    }
    $filas[]=['id_jugador'=>$jugador,'minijuego'=>$j,'modo'=>$modo,'personaje'=>$personaje,'puntos'=>$puntos,'tiempo_ms'=>$tiempo,'resultado'=>$resultado,'rival_tipo'=>$tipoRival,'puntos_rival'=>$puntosCPU];
}
if ($cantidad===2 || $cpu) {
    $a=$filas[0]['puntos'];
    $b=$cpu ? $puntosCPU : $filas[1]['puntos'];
    if ($j===2 && $a+$b>5) fallo('No puede haber más de cinco rondas ganadas.');
    $esperado=$a===$b?['empate','empate']:($a>$b?['victoria','derrota']:['derrota','victoria']);
    if (array_column($filas,'resultado')!==($cpu?[$esperado[0]]:$esperado)) fallo('El ganador no coincide con los puntajes.');
}
$pdo=obtener_conexion();
try {
    // Una transacción guarda ambos participantes juntos. Bloqueos en orden para serializar reintentos.
    $pdo->beginTransaction(); sort($ids);
    foreach($ids as $jugador) {
        if (!consultar($pdo,'SELECT id_jugador FROM jugadores WHERE id_jugador=? FOR UPDATE',[$jugador])) {
            $pdo->rollBack(); fallo('Un jugador ya no existe.',404);
        }
    }
    $existentes=consultar($pdo,'SELECT id_jugador,minijuego,modo,personaje,puntos,tiempo_ms,resultado,rival_tipo,puntos_rival FROM resultados_partidas WHERE id_partida=? ORDER BY id_jugador',[$id]);
    if ($existentes) {
        usort($filas,fn($a,$b)=>$a['id_jugador']<=>$b['id_jugador']);
        foreach($existentes as &$e) {foreach(['id_jugador','minijuego','puntos','tiempo_ms','puntos_rival'] as $k) if($e[$k]!==null) $e[$k]=(int)$e[$k];} unset($e);
        if ($existentes!==$filas) { $pdo->rollBack(); fallo('Ese identificador ya corresponde a otro resultado.',409); }
        $pdo->commit(); respuesta(true,'Partida ya registrada. No se duplicó.',['id_partida'=>$id]);
    }
    foreach($filas as $f) ejecutar($pdo,'INSERT INTO resultados_partidas(id_partida,id_jugador,minijuego,modo,personaje,puntos,tiempo_ms,resultado,rival_tipo,puntos_rival) VALUES(?,?,?,?,?,?,?,?,?,?)',[$id,...array_values($f)]);
    $pdo->commit(); respuesta(true,'Partida registrada.',['id_partida'=>$id],201);
} catch(Throwable $e) { if($pdo->inTransaction()) $pdo->rollBack(); throw $e; }
