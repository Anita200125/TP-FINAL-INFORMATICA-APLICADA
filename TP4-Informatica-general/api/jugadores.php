<?php
require __DIR__.'/comun.php';
$pdo=obtener_conexion();
if ($_SERVER['REQUEST_METHOD']==='GET') {
    $sql='SELECT j.*, (SELECT COUNT(*) FROM puntajes p WHERE p.id_jugador=j.id_jugador) AS cantidad_puntajes FROM jugadores j'; $p=[];
    if (isset($_GET['id'])) { $sql.=' WHERE j.id_jugador=?'; $p[] = entero($_GET['id'],1); }
    elseif (isset($_GET['buscar']) && is_string($_GET['buscar']) && trim($_GET['buscar'])!=='') { $b='%'.texto($_GET['buscar'],100).'%'; $sql.=' WHERE j.nombre LIKE ? OR j.alias LIKE ?'; $p=[$b,$b]; }
    $r=consultar($pdo,$sql.' ORDER BY j.id_jugador DESC',$p);
    if (isset($_GET['id']) && !$r) fallo('Jugador inexistente.',404);
    respuesta(true,'Jugadores consultados',$r);
}
$d=entrada(); $accion=$d['accion']??'';
if (!in_array($accion,['alta','editar','eliminar'],true)) fallo('Acción inválida.');
if ($accion!=='alta') { $id=entero($d['id']??null,1); existe($pdo,'jugadores','id_jugador',$id); }
if ($accion==='eliminar') { ejecutar($pdo,'DELETE FROM jugadores WHERE id_jugador=?',[$id]); respuesta(true,'Jugador eliminado.',['id'=>$id]); }
$p=[texto($d['nombre']??null,100),texto($d['alias']??null,50),entero($d['edad']??null,1,120),fecha($d['fecha']??null)];
if ($accion==='alta') { ejecutar($pdo,'INSERT INTO jugadores(nombre,alias,edad,fecha) VALUES(?,?,?,?)',$p); respuesta(true,'Jugador registrado.',['id'=>(int)$pdo->lastInsertId()],201); }
$p[]=$id; ejecutar($pdo,'UPDATE jugadores SET nombre=?,alias=?,edad=?,fecha=? WHERE id_jugador=?',$p); respuesta(true,'Jugador actualizado.',['id'=>$id]);
