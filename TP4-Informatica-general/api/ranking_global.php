<?php
require __DIR__.'/comun.php';
if ($_SERVER['REQUEST_METHOD'] !== 'GET') fallo('Método no permitido.',405);
$pdo=obtener_conexion();
// Cada modalidad tiene su propia unidad. No se suman marcas ni intentos.
// Las competencias contra CPU y humanos son categorías distintas.
// El historial antiguo sin tipo de rival solo es inequívoco cuando tiene dos personas.
$categorias = [
    ['id'=>'living_individual','titulo'=>'Living · individual','unidad'=>'s','menor'=>true,'juego'=>1,'modo'=>'individual','personaje'=>null],
    ['id'=>'living_humano','titulo'=>'Living · contra personas','unidad'=>'puntos','menor'=>false,'juego'=>1,'modo'=>'competitivo','personaje'=>null,'rival'=>'humano'],
    ['id'=>'living_cpu','titulo'=>'Living · contra CPU','unidad'=>'puntos','menor'=>false,'juego'=>1,'modo'=>'competitivo','personaje'=>null,'rival'=>'cpu'],
    ['id'=>'pepino_humano','titulo'=>'Pepino · contra personas','unidad'=>'rondas','menor'=>false,'juego'=>2,'modo'=>'competitivo','personaje'=>null,'rival'=>'humano'],
    ['id'=>'pepino_cpu','titulo'=>'Pepino · contra CPU','unidad'=>'rondas','menor'=>false,'juego'=>2,'modo'=>'competitivo','personaje'=>null,'rival'=>'cpu'],
    ['id'=>'pajaros_gato','titulo'=>'Pájaros · gato','unidad'=>'pájaros','menor'=>false,'juego'=>3,'modo'=>'individual','personaje'=>'gato'],
    ['id'=>'pajaros_perro','titulo'=>'Pájaros · perro','unidad'=>'pájaros','menor'=>false,'juego'=>3,'modo'=>'individual','personaje'=>'perro'],
];
// Consultamos registros reales una sola vez, sin alias de agregados en ORDER BY.
$registros = consultar($pdo, 'SELECT r.id_partida, r.id_jugador, j.alias, r.minijuego, r.modo, r.personaje, r.puntos, r.tiempo_ms, r.resultado, r.rival_tipo FROM resultados_partidas r INNER JOIN jugadores j ON j.id_jugador = r.id_jugador');
// Las partidas antiguas con dos participantes reales pueden identificarse.
$participantes = [];
foreach ($registros as $r) {
    if ($r['modo'] !== 'competitivo') continue;
    $clave = $r['id_partida'].'|'.$r['minijuego'].'|'.$r['modo'];
    $participantes[$clave][(int)$r['id_jugador']] = true;
}
foreach ($categorias as &$c) {
    $porJugador = [];
    foreach ($registros as $r) {
        if ((int)$r['minijuego'] !== $c['juego'] || $r['modo'] !== $c['modo']) continue;
        if ($c['personaje'] !== null && $r['personaje'] !== $c['personaje']) continue;
        if (isset($c['rival'])) {
            $rival = $r['rival_tipo'];
            if ($rival === null) {
                $clave = $r['id_partida'].'|'.$r['minijuego'].'|'.$r['modo'];
                if (count($participantes[$clave] ?? []) === 2) $rival = 'humano';
            }
            if ($rival !== $c['rival']) continue;
        }
        $id = (int)$r['id_jugador'];
        if (!isset($porJugador[$id])) {
            $porJugador[$id] = ['id_jugador'=>$id, 'alias'=>$r['alias'], 'partidas'=>0, 'marca'=>null, 'posicion'=>null];
        }
        $fila = &$porJugador[$id];
        $fila['partidas']++;
        $marca = $c['menor'] ? ($r['resultado'] === 'victoria' ? $r['tiempo_ms'] : null) : $r['puntos'];
        if ($marca !== null) {
            $marca = (int)$marca;
            if ($fila['marca'] === null || ($c['menor'] ? $marca < $fila['marca'] : $marca > $fila['marca'])) {
                $fila['marca'] = $marca;
            }
        }
        unset($fila);
    }
    $filas = array_values($porJugador);
    usort($filas, function ($a, $b) use ($c) {
        if ($a['marca'] === null && $b['marca'] !== null) return 1;
        if ($b['marca'] === null && $a['marca'] !== null) return -1;
        if ($a['marca'] === $b['marca']) return $a['id_jugador'] <=> $b['id_jugador'];
        return $c['menor'] ? ($a['marca'] <=> $b['marca']) : ($b['marca'] <=> $a['marca']);
    });
    $anterior = null; $posicion = 0;
    foreach ($filas as $i => &$f) {
        if ($f['marca'] === null) continue;
        if ($i === 0 || $f['marca'] !== $anterior) $posicion = $i + 1;
        $anterior = $f['marca'];
        $f['posicion'] = $posicion;
        if ($c['menor']) $f['marca'] /= 1000;
    }
    unset($f);
    $c['filas'] = $filas;
}
unset($c);
// Clasificación general: proporción de resultados favorables, no suma de unidades.
// Dos unidades por victoria, una por empate: comparar fracciones sin redondear.
$general = [];
foreach ($registros as $r) {
    $id = (int)$r['id_jugador'];
    if (!isset($general[$id])) $general[$id] = ['id_jugador'=>$id,'alias'=>$r['alias'],'partidas'=>0,'evaluadas'=>0,'victorias'=>0,'empates'=>0,'derrotas'=>0,'unidades'=>0,'marca'=>null,'posicion'=>null];
    $f = &$general[$id];
    $f['partidas']++;
    if (in_array($r['resultado'], ['victoria','empate','derrota'], true)) {
        $f['evaluadas']++;
        if ($r['resultado']==='victoria') { $f['victorias']++; $f['unidades']+=2; }
        elseif ($r['resultado']==='empate') { $f['empates']++; $f['unidades']++; }
        else { $f['derrotas']++; }
    }
    unset($f);
}
$filas = array_values($general);
function comparar_exito($a,$b) {
    if (!$a['evaluadas'] || !$b['evaluadas']) return $b['evaluadas']>0 ? 1 : ($a['evaluadas']>0 ? -1 : 0);
    return ($b['unidades']*$a['evaluadas']) <=> ($a['unidades']*$b['evaluadas']);
}
usort($filas,fn($a,$b)=>comparar_exito($a,$b) ?: ($a['id_jugador'] <=> $b['id_jugador']));
$prev=null;$pos=0;
foreach ($filas as $i=>&$f) {
    if (!$f['evaluadas']) continue;
    if ($prev===null || comparar_exito($prev,$f)!==0) $pos=$i+1;
    $prev=$f; $f['posicion']=$pos; $f['marca']=100*$f['unidades']/(2*$f['evaluadas']);
}
unset($f);
$categorias[]=['id'=>'general_historico','titulo'=>'Ranking general histórico','unidad'=>'%','menor'=>false,'filas'=>$filas];
respuesta(true, 'Rankings históricos y por modalidad.', $categorias);
