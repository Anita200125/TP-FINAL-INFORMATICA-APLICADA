<?php
// Los servicios responden siempre en JSON; no emiten plantillas HTML.
ini_set('display_errors', '0');
require_once __DIR__ . '/../conexion.php';

header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store');

// Emite la respuesta JSON con el codigo HTTP indicado y finaliza la ejecucion.
function respuesta(bool $ok, string $mensaje, $datos = null, int $codigo = 200): void
{
    http_response_code($codigo);
    echo json_encode(
        ['ok' => $ok, 'mensaje' => $mensaje, 'datos' => $datos],
        JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE
    );
    exit;
}

// Emite una respuesta de error controlada.
function fallo(string $mensaje, int $codigo = 422): void
{
    respuesta(false, $mensaje, null, $codigo);
}

// Valida que el valor sea un entero dentro del rango permitido.
function entero($valor, int $min, int $max = 2147483647): int
{
    if (!is_int($valor) && !is_string($valor)) {
        fallo('Número inválido.');
    }

    $numero = filter_var($valor, FILTER_VALIDATE_INT, [
        'options' => ['min_range' => $min, 'max_range' => $max],
    ]);
    if ($numero === false) {
        fallo('Número fuera del rango permitido.');
    }

    return $numero;
}

// Valida que el valor sea una cadena no vacia dentro de la longitud maxima.
function texto($valor, int $max): string
{
    if (!is_string($valor)) {
        fallo('Texto inválido.');
    }

    $limpio = trim($valor);
    if ($limpio === '' || preg_match_all('/./us', $limpio) > $max) {
        fallo('Texto obligatorio o demasiado largo.');
    }

    return $limpio;
}

// Valida una fecha con formato YYYY-MM-DD.
function fecha($valor): string
{
    if (!is_string($valor) || !validar_fecha($valor)) {
        fallo('Fecha inválida.');
    }

    return $valor;
}

// Verifica metodo POST, token CSRF y cuerpo JSON antes de devolver los datos.
function entrada(): array
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
        fallo('Método no permitido.', 405);
    }

    $tokenRecibido = $_SERVER['HTTP_X_CSRF_TOKEN'] ?? '';
    if (!hash_equals(token_csrf(), $tokenRecibido)) {
        fallo('Sesión o token inválido. Actualizá la página.', 403);
    }

    $datos = json_decode(file_get_contents('php://input'), true);
    if (!is_array($datos)) {
        fallo('JSON inválido.', 400);
    }

    return $datos;
}

// Valida que la accion enviada al ABM sea una de las permitidas.
function validar_accion_abm(array $datos): string
{
    $accion = $datos['accion'] ?? '';
    if (!in_array($accion, ['alta', 'editar', 'eliminar'], true)) {
        fallo('Acción inválida.');
    }

    return $accion;
}

// Ejecuta una consulta preparada y devuelve todas las filas.
function consultar(PDO $pdo, string $sql, array $params = []): array
{
    $sentencia = $pdo->prepare($sql);
    $sentencia->execute($params);
    return $sentencia->fetchAll();
}

// Comprueba que exista un registro; tabla y clave deben ser constantes internas.
function existe(PDO $pdo, string $tabla, string $clave, int $id): void
{
    if (!consultar($pdo, "SELECT $clave FROM $tabla WHERE $clave = ?", [$id])) {
        fallo('Registro inexistente.', 404);
    }
}

// Ejecuta una sentencia preparada de escritura.
function ejecutar(PDO $pdo, string $sql, array $params): void
{
    $sentencia = $pdo->prepare($sql);
    $sentencia->execute($params);
}

set_exception_handler(function (Throwable $e): void {
    error_log($e->getMessage());
    respuesta(false, 'No se pudo completar la operación en el servidor.', null, 500);
});
