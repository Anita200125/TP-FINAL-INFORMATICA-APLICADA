<?php
// Compatibilidad con las rutas originales; la operación se realiza por Fetch.
if ($_SERVER['REQUEST_METHOD'] !== 'GET') { http_response_code(405); exit; }
$q = http_build_query(['accion'=>'editar', 'id'=>filter_input(INPUT_GET,'id',FILTER_VALIDATE_INT) ?: 0, 'id_jugador'=>filter_input(INPUT_GET,'id_jugador',FILTER_VALIDATE_INT) ?: 0]);
header('Location: puntajes.php?' . $q);
exit;
