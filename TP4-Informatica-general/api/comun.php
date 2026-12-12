<?php
// Los servicios responden siempre en JSON; no emiten plantillas HTML.
ini_set('display_errors', '0');
require_once __DIR__ . '/../conexion.php';
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');
function respuesta(bool $ok, string $mensaje, $datos=null, int $codigo=200): void {
    http_response_code($codigo);
    echo json_encode(['ok'=>$ok,'mensaje'=>$mensaje,'datos'=>$datos], JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function fallo(string $mensaje, int $codigo=422): void { respuesta(false,$mensaje,null,$codigo); }
function entero($v, int $min, int $max=2147483647): int {
    if (!is_int($v) && !is_string($v)) fallo('Número inválido.');
    $n=filter_var($v,FILTER_VALIDATE_INT,['options'=>['min_range'=>$min,'max_range'=>$max]]);
    if ($n===false) fallo('Número fuera del rango permitido.');
    return $n;
}
function texto($v, int $max): string {
    if (!is_string($v)) fallo('Texto inválido.');
    $v=trim($v); if ($v==='' || preg_match_all('/./us',$v)>$max) fallo('Texto obligatorio o demasiado largo.'); return $v;
}
function fecha($v): string { if (!is_string($v) || !validar_fecha($v)) fallo('Fecha inválida.'); return $v; }
function entrada(): array {
    if ($_SERVER['REQUEST_METHOD']!=='POST') fallo('Método no permitido.',405);
    if (!hash_equals(token_csrf(),$_SERVER['HTTP_X_CSRF_TOKEN']??'')) fallo('Sesión o token inválido. Actualizá la página.',403);
    $d=json_decode(file_get_contents('php://input'),true);
    if (!is_array($d)) fallo('JSON inválido.',400); return $d;
}
function consultar(PDO $pdo,string $sql,array $params=[]): array { $s=$pdo->prepare($sql); $s->execute($params); return $s->fetchAll(); }
function existe(PDO $pdo,string $tabla,string $clave,int $id): void {
    // tabla y clave son constantes internas, nunca valores del usuario.
    if (!consultar($pdo,"SELECT $clave FROM $tabla WHERE $clave = ?",[$id])) fallo('Registro inexistente.',404);
}
function ejecutar(PDO $pdo,string $sql,array $p): void { $s=$pdo->prepare($sql); $s->execute($p); }
set_exception_handler(function(Throwable $e){ error_log($e->getMessage()); respuesta(false,'No se pudo completar la operación en el servidor.',null,500); });
