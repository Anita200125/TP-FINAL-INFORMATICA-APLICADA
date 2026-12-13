<?php
require __DIR__ . '/comun.php';

// Lista jugadores por id, texto de busqueda o listado completo.
function listar_jugadores(PDO $pdo): void
{
    $sql = 'SELECT j.*, (SELECT COUNT(DISTINCT r.id_partida) FROM resultados_partidas r WHERE r.id_jugador = j.id_jugador) AS cantidad_partidas FROM jugadores j';
    $params = [];

    if (isset($_GET['id'])) {
        $sql .= ' WHERE j.id_jugador = ?';
        $params[] = entero($_GET['id'], 1);
    } elseif (isset($_GET['buscar']) && is_string($_GET['buscar']) && trim($_GET['buscar']) !== '') {
        $termino = '%' . texto($_GET['buscar'], 100) . '%';
        $sql .= ' WHERE j.nombre LIKE ? OR j.alias LIKE ?';
        $params = [$termino, $termino];
    }

    $filas = consultar($pdo, $sql . ' ORDER BY j.id_jugador DESC', $params);
    if (isset($_GET['id']) && !$filas) {
        fallo('Jugador inexistente.', 404);
    }

    respuesta(true, 'Jugadores consultados', $filas);
}

// Procesa alta, edicion o eliminacion de jugadores.
function procesar_jugadores(PDO $pdo): void
{
    $datos = entrada();
    $accion = validar_accion_abm($datos);
    $id = 0;

    if ($accion !== 'alta') {
        $id = entero($datos['id'] ?? null, 1);
        existe($pdo, 'jugadores', 'id_jugador', $id);
    }

    if ($accion === 'eliminar') {
        ejecutar($pdo, 'DELETE FROM jugadores WHERE id_jugador = ?', [$id]);
        respuesta(true, 'Jugador eliminado.', ['id' => $id]);
    }

    $campos = [
        texto($datos['nombre'] ?? null, 100),
        texto($datos['alias'] ?? null, 50),
        entero($datos['edad'] ?? null, 1, 120),
        fecha($datos['fecha'] ?? null),
    ];

    if ($accion === 'alta') {
        ejecutar($pdo, 'INSERT INTO jugadores(nombre, alias, edad, fecha) VALUES(?, ?, ?, ?)', $campos);
        respuesta(true, 'Jugador registrado.', ['id' => (int) $pdo->lastInsertId()], 201);
    }

    $campos[] = $id;
    ejecutar($pdo, 'UPDATE jugadores SET nombre = ?, alias = ?, edad = ?, fecha = ? WHERE id_jugador = ?', $campos);
    respuesta(true, 'Jugador actualizado.', ['id' => $id]);
}

$pdo = obtener_conexion();
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    listar_jugadores($pdo);
}
procesar_jugadores($pdo);
