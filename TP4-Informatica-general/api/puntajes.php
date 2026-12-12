<?php
require __DIR__.'/comun.php';
$pdo=obtener_conexion();
if ($_SERVER['REQUEST_METHOD']==='GET') {
    $sql='SELECT p.*,j.nombre AS nombre_jugador,j.alias FROM puntajes p JOIN jugadores j ON j.id_jugador=p.id_jugador'; $p=[];
    if(isset($_GET['id'])) { $sql.=' WHERE p.id_puntaje=?'; $p[]=entero($_GET['id'],1); }
    elseif(isset($_GET['id_jugador']) && entero($_GET['id_jugador'],0)>0) { $sql.=' WHERE p.id_jugador=?'; $p[]=entero($_GET['id_jugador'],1); }
    $sql.=($_GET['orden']??'total')==='fecha' ? ' ORDER BY p.fecha DESC,p.total DESC,p.id_puntaje DESC' : ' ORDER BY p.total DESC,p.fecha DESC,p.id_puntaje DESC';
    $r=consultar($pdo,$sql,$p); if(isset($_GET['id'])&&!$r) fallo('Puntaje inexistente.',404); respuesta(true,'Puntajes consultados',$r);
}
$d=entrada(); $accion=$d['accion']??'';
if (!in_array($accion,['alta','editar','eliminar'],true)) fallo('Acción inválida.');
if ($accion!=='alta') { $id=entero($d['id']??null,1); existe($pdo,'puntajes','id_puntaje',$id); }
if ($accion==='eliminar') { ejecutar($pdo,'DELETE FROM puntajes WHERE id_puntaje=?',[$id]); respuesta(true,'Puntaje eliminado.',['id'=>$id]); }
$j=entero($d['id_jugador']??null,1); existe($pdo,'jugadores','id_jugador',$j);
$personaje=$d['personaje']??''; if(!in_array($personaje,lista_personajes(),true)) fallo('Personaje inválido.');
$a=entero($d['puntaje_juego_1']??null,0); $b=entero($d['puntaje_juego_2']??null,0); $c=entero($d['puntaje_juego_3']??null,0); $total=$a+$b+$c; if($total>2147483647) fallo('Total demasiado alto.');
$p=[$j,$personaje,$a,$b,$c,$total,fecha($d['fecha']??null)];
if($accion==='alta'){ ejecutar($pdo,'INSERT INTO puntajes(id_jugador,personaje,puntaje_juego_1,puntaje_juego_2,puntaje_juego_3,total,fecha) VALUES(?,?,?,?,?,?,?)',$p); respuesta(true,'Puntaje registrado.',['id'=>(int)$pdo->lastInsertId(),'total'=>$total],201); }
$p[]=$id; ejecutar($pdo,'UPDATE puntajes SET id_jugador=?,personaje=?,puntaje_juego_1=?,puntaje_juego_2=?,puntaje_juego_3=?,total=?,fecha=? WHERE id_puntaje=?',$p); respuesta(true,'Puntaje actualizado.',['id'=>$id,'total'=>$total]);
