<?php
// La baja ahora se procesa exclusivamente en api/.
http_response_code(405);
header('Content-Type: application/json; charset=utf-8');
echo json_encode(['ok'=>false,'mensaje'=>'Usá el ABM y su servicio JSON.']);
