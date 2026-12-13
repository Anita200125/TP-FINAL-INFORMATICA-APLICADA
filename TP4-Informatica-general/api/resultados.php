<?php
require __DIR__ . '/comun.php';

// Comprueba que la combinacion de minijuego y modo sea valida.
function categoria_valida(int $minijuego, $modo): bool
{
    if ($minijuego === 1) {
        return in_array($modo, ['individual', 'competitivo'], true);
    }
    if ($minijuego === 2) {
        return $modo === 'competitivo';
    }
    return $minijuego === 3 && $modo === 'individual';
}

// Valida formato estricto de UUID v4.
function validar_uuid_v4($valor): string
{
    if (!is_string($valor) || !preg_match('/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/D', $valor)) {
        fallo('Identificador de partida inválido.');
    }
    return $valor;
}

// Genera un UUID v4 compatible con id_partida CHAR(36).
function generar_uuid_v4(): string
{
    $bytes = random_bytes(16);
    $bytes[6] = chr((ord($bytes[6]) & 0x0f) | 0x40);
    $bytes[8] = chr((ord($bytes[8]) & 0x3f) | 0x80);
    return vsprintf('%s%s-%s-%s-%s-%s%s%s', str_split(bin2hex($bytes), 4));
}

// Valida un entero opcional: vacio o null retorna null.
function entero_opcional($valor, int $min, int $max = 2147483647): ?int
{
    if ($valor === null || $valor === '') {
        return null;
    }
    return entero($valor, $min, $max);
}

// Consulta hasta 20 resultados historicos o mejores marcas por minijuego y modo.
function listar_resultados(PDO $pdo): void
{
    $minijuego = entero($_GET['minijuego'] ?? 1, 1, 3);
    $modo = $_GET['modo'] ?? 'individual';
    if (!categoria_valida($minijuego, $modo)) {
        fallo('Categoría inválida.');
    }

    $sql = 'SELECT r.id_resultado, r.id_partida, r.id_jugador, j.alias, r.personaje, r.puntos, r.tiempo_ms, r.resultado, r.fecha'
        . ' FROM resultados_partidas r'
        . ' JOIN jugadores j ON j.id_jugador = r.id_jugador'
        . ' WHERE r.minijuego = ? AND r.modo = ?';

    if (($_GET['historial'] ?? '') === '1') {
        $sql .= ' ORDER BY r.id_resultado DESC';
    } elseif ($minijuego === 1 && $modo === 'individual') {
        $sql .= " AND r.resultado = 'victoria' AND r.tiempo_ms IS NOT NULL ORDER BY r.tiempo_ms ASC, r.id_resultado ASC";
    } else {
        $sql .= ' AND r.puntos IS NOT NULL ORDER BY r.puntos DESC, r.id_resultado ASC';
    }

    respuesta(true, 'Resultados consultados', consultar($pdo, $sql . ' LIMIT 20', [$minijuego, $modo]));
}

// Lista partidas completas para el ABM agrupando los 3 minijuegos por (id_partida, id_jugador).
function listar_resultados_abm(PDO $pdo): void
{
    $sql = 'SELECT r.*, j.nombre AS nombre_jugador, j.alias'
        . ' FROM resultados_partidas r'
        . ' JOIN jugadores j ON j.id_jugador = r.id_jugador';
    $condiciones = [];
    $params = [];

    if (isset($_GET['id_partida'])) {
        $condiciones[] = 'r.id_partida = ?';
        $params[] = validar_uuid_v4($_GET['id_partida']);
    }
    if (isset($_GET['id_jugador']) && entero($_GET['id_jugador'], 0) > 0) {
        $condiciones[] = 'r.id_jugador = ?';
        $params[] = entero($_GET['id_jugador'], 1);
    }

    if ($condiciones) {
        $sql .= ' WHERE ' . implode(' AND ', $condiciones);
    }

    $filas = consultar($pdo, $sql . ' ORDER BY r.fecha DESC, r.minijuego ASC, r.id_resultado ASC', $params);

    $agrupadas = [];
    foreach ($filas as $fila) {
        $clave = $fila['id_partida'] . '|' . $fila['id_jugador'];
        if (!isset($agrupadas[$clave])) {
            $agrupadas[$clave] = [
                'id_partida' => $fila['id_partida'],
                'id_jugador' => (int) $fila['id_jugador'],
                'nombre_jugador' => $fila['nombre_jugador'],
                'alias' => $fila['alias'],
                'fecha' => $fila['fecha'],
                'puntaje_total' => 0,
                'tiempo_total_ms' => 0,
                'cantidad_minijuegos' => 0,
                'juegos' => [],
            ];
        }

        $numJuego = (string) $fila['minijuego'];
        $agrupadas[$clave]['juegos'][$numJuego] = [
            'id_resultado' => (int) $fila['id_resultado'],
            'minijuego' => (int) $fila['minijuego'],
            'modo' => $fila['modo'],
            'personaje' => $fila['personaje'],
            'puntos' => $fila['puntos'] === null ? null : (int) $fila['puntos'],
            'tiempo_ms' => $fila['tiempo_ms'] === null ? null : (int) $fila['tiempo_ms'],
            'resultado' => $fila['resultado'],
            'rival_tipo' => $fila['rival_tipo'],
            'puntos_rival' => $fila['puntos_rival'] === null ? null : (int) $fila['puntos_rival'],
        ];

        $agrupadas[$clave]['cantidad_minijuegos']++;
        if ($fila['puntos'] !== null) {
            $agrupadas[$clave]['puntaje_total'] += (int) $fila['puntos'];
        }
        if ($fila['tiempo_ms'] !== null) {
            $agrupadas[$clave]['tiempo_total_ms'] += (int) $fila['tiempo_ms'];
        }
        if ($fila['fecha'] > $agrupadas[$clave]['fecha']) {
            $agrupadas[$clave]['fecha'] = $fila['fecha'];
        }
    }

    $partidas = array_values($agrupadas);
    if (isset($_GET['id_partida']) && !$partidas) {
        fallo('Partida inexistente.', 404);
    }

    $orden = $_GET['orden'] ?? 'fecha';
    usort($partidas, function (array $a, array $b) use ($orden): int {
        if ($orden === 'puntos') {
            return ($b['puntaje_total'] <=> $a['puntaje_total']) ?: ($b['fecha'] <=> $a['fecha']);
        }
        if ($orden === 'tiempo') {
            $ta = $a['tiempo_total_ms'] > 0 ? $a['tiempo_total_ms'] : PHP_INT_MAX;
            $tb = $b['tiempo_total_ms'] > 0 ? $b['tiempo_total_ms'] : PHP_INT_MAX;
            return ($ta <=> $tb) ?: ($b['fecha'] <=> $a['fecha']);
        }
        return ($b['fecha'] <=> $a['fecha']) ?: strcmp($b['id_partida'], $a['id_partida']);
    });

    respuesta(true, 'Partidas consultadas', $partidas);
}

// Construye la fila validada de un minijuego enviado desde el formulario ABM.
function construir_minijuego_abm(array $datos, int $minijuego): ?array
{
    $prefijo = 'j' . $minijuego . '_';
    if (empty($datos[$prefijo . 'activo'])) {
        return null;
    }

    $resultado = $datos[$prefijo . 'resultado'] ?? 'victoria';
    if (!in_array($resultado, ['victoria', 'derrota', 'empate', 'finalizado'], true)) {
        fallo("Resultado inválido en minijuego $minijuego.");
    }

    if ($minijuego === 1) {
        $modo = $datos['j1_modo'] ?? 'individual';
        if (!categoria_valida(1, $modo)) {
            fallo('Modo inválido en Living.');
        }
        $rival = $modo === 'individual' ? 'ninguno' : ($datos['j1_rival_tipo'] ?? 'cpu');
        if (!in_array($rival, ['ninguno', 'humano', 'cpu'], true)) {
            fallo('Tipo de rival inválido en Living.');
        }
        $puntos = entero_opcional($datos['j1_puntos'] ?? null, -10000, 10000);
        $tiempoMs = entero_opcional($datos['j1_tiempo_ms'] ?? null, 0, 86400000);
        $puntosRival = $rival === 'cpu' ? entero_opcional($datos['j1_puntos_rival'] ?? null, -10000, 10000) : null;
        return [1, $modo, 'persona', $puntos, $tiempoMs, $resultado, $rival, $puntosRival];
    }

    if ($minijuego === 2) {
        $rival = $datos['j2_rival_tipo'] ?? 'cpu';
        if (!in_array($rival, ['humano', 'cpu'], true)) {
            fallo('Tipo de rival inválido en Pepino.');
        }
        $puntos = entero_opcional($datos['j2_puntos'] ?? null, 0, 5);
        $puntosRival = $rival === 'cpu' ? entero_opcional($datos['j2_puntos_rival'] ?? null, 0, 5) : null;
        return [2, 'competitivo', 'persona', $puntos, null, $resultado, $rival, $puntosRival];
    }

    $personaje = $datos['j3_personaje'] ?? 'gato';
    if (!in_array($personaje, ['gato', 'perro'], true)) {
        fallo('Personaje inválido en Pájaros.');
    }
    $puntos = entero_opcional($datos['j3_puntos'] ?? null, 0, 10);
    $tiempoMs = entero_opcional($datos['j3_tiempo_ms'] ?? null, 0, 86400000);
    return [3, 'individual', $personaje, $puntos, $tiempoMs, $resultado, 'ninguno', null];
}

// Procesa alta, edicion o eliminacion de una partida agrupada (hasta 3 minijuegos) desde el ABM.
function procesar_resultados_abm(PDO $pdo, array $datos): void
{
    $accion = validar_accion_abm($datos);

    if ($accion === 'eliminar') {
        $idPartida = validar_uuid_v4($datos['id_partida'] ?? null);
        $idJugador = entero($datos['id_jugador'] ?? null, 1);
        $existentes = consultar(
            $pdo,
            'SELECT id_resultado FROM resultados_partidas WHERE id_partida = ? AND id_jugador = ?',
            [$idPartida, $idJugador]
        );
        if (!$existentes) {
            fallo('Partida inexistente.', 404);
        }
        ejecutar($pdo, 'DELETE FROM resultados_partidas WHERE id_partida = ? AND id_jugador = ?', [$idPartida, $idJugador]);
        respuesta(true, 'Partida eliminada.', ['id_partida' => $idPartida, 'id_jugador' => $idJugador]);
    }

    $idJugador = entero($datos['id_jugador'] ?? null, 1);
    existe($pdo, 'jugadores', 'id_jugador', $idJugador);
    $fechaRegistro = fecha($datos['fecha'] ?? null);

    $idPartida = $accion === 'alta'
        ? generar_uuid_v4()
        : validar_uuid_v4($datos['id_partida'] ?? null);

    if ($accion === 'editar') {
        $existentes = consultar(
            $pdo,
            'SELECT id_resultado FROM resultados_partidas WHERE id_partida = ? AND id_jugador = ?',
            [$idPartida, $idJugador]
        );
        if (!$existentes) {
            fallo('Partida inexistente.', 404);
        }
    }

    $filasMinijuegos = [];
    for ($m = 1; $m <= 3; $m++) {
        $fila = construir_minijuego_abm($datos, $m);
        if ($fila !== null) {
            $filasMinijuegos[] = $fila;
        }
    }
    if (!$filasMinijuegos) {
        fallo('Completá al menos un minijuego de la partida.');
    }

    try {
        $pdo->beginTransaction();
        if ($accion === 'editar') {
            ejecutar($pdo, 'DELETE FROM resultados_partidas WHERE id_partida = ? AND id_jugador = ?', [$idPartida, $idJugador]);
        }

        foreach ($filasMinijuegos as $fila) {
            ejecutar(
                $pdo,
                'INSERT INTO resultados_partidas(id_partida, id_jugador, minijuego, modo, personaje, puntos, tiempo_ms, resultado, rival_tipo, puntos_rival, fecha) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [$idPartida, $idJugador, ...$fila, $fechaRegistro]
            );
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }

    if ($accion === 'alta') {
        respuesta(true, 'Partida registrada.', ['id_partida' => $idPartida, 'id_jugador' => $idJugador], 201);
    }
    respuesta(true, 'Partida actualizada.', ['id_partida' => $idPartida, 'id_jugador' => $idJugador]);
}

// Valida y normaliza un participante de la partida antes de persistirlo desde el juego.
function validar_participante($registro, int $minijuego, string $modo, string $tipoRival, ?int $puntosCPU): array
{
    if (!is_array($registro)) {
        fallo('Resultado inválido.');
    }

    $idJugador = entero($registro['id_jugador'] ?? null, 1);
    $personaje = $registro['personaje'] ?? null;
    $resultado = $registro['resultado'] ?? null;

    $personajesPermitidos = $minijuego === 3 ? ['perro', 'gato'] : ['persona'];
    if (!in_array($personaje, $personajesPermitidos, true)) {
        fallo('Personaje inválido.');
    }
    if (!in_array($resultado, ['victoria', 'derrota', 'empate'], true)) {
        fallo('Resultado inválido.');
    }

    $puntos = $registro['puntos'] ?? null;
    $tiempo = $registro['tiempo_ms'] ?? null;

    if ($minijuego === 1 && $modo === 'individual') {
        if ($puntos !== null) {
            fallo('Este modo mide tiempo, no puntos.');
        }
        $tiempo = entero($tiempo, 0, 86400000);
        $tiempoInvalido = $resultado === 'empate'
            || ($resultado === 'victoria' && $tiempo > 90000)
            || ($resultado === 'derrota' && $tiempo < 90000);
        if ($tiempoInvalido) {
            fallo('Resultado individual incompatible con el tiempo.');
        }
    } elseif ($minijuego === 1) {
        // Puede haber puntos negativos por las trampas; limite amplio de seguridad.
        $puntos = entero($puntos, -10000, 10000);
        $tiempo = entero($tiempo, 45000, 45000);
    } elseif ($minijuego === 2) {
        $puntos = entero($puntos, 0, 5);
        if ($tiempo !== null) {
            fallo('El pepino no registra tiempo final.');
        }
    } else {
        // Hasta 3 aves pueden coincidir en un frame: el contador puede superar 8.
        $puntos = entero($puntos, 0, 10);
        $tiempo = entero($tiempo, 0, 86400000);
        $resultadoEsperado = $puntos >= 8 ? 'victoria' : 'derrota';
        if ($resultado !== $resultadoEsperado) {
            fallo('Resultado incompatible con las aves capturadas.');
        }
    }

    return [
        'id_jugador' => $idJugador,
        'minijuego' => $minijuego,
        'modo' => $modo,
        'personaje' => $personaje,
        'puntos' => $puntos,
        'tiempo_ms' => $tiempo,
        'resultado' => $resultado,
        'rival_tipo' => $tipoRival,
        'puntos_rival' => $puntosCPU,
    ];
}

// Verifica coherencia de puntajes y ganador en partidas competitivas.
function validar_ganador(array $filas, int $minijuego, bool $esCPU, ?int $puntosCPU): void
{
    $puntosA = $filas[0]['puntos'];
    $puntosB = $esCPU ? $puntosCPU : $filas[1]['puntos'];

    if ($minijuego === 2 && ($puntosA + $puntosB) > 5) {
        fallo('No puede haber más de cinco rondas ganadas.');
    }

    if ($puntosA === $puntosB) {
        $esperado = ['empate', 'empate'];
    } elseif ($puntosA > $puntosB) {
        $esperado = ['victoria', 'derrota'];
    } else {
        $esperado = ['derrota', 'victoria'];
    }

    $resultadosEsperados = $esCPU ? [$esperado[0]] : $esperado;
    if (array_column($filas, 'resultado') !== $resultadosEsperados) {
        fallo('El ganador no coincide con los puntajes.');
    }
}

// Valida e inserta un minijuego dentro de la partida de forma idempotente por (id_partida, minijuego).
function guardar_partida(PDO $pdo, array $datos): void
{
    $idPartida = validar_uuid_v4($datos['id_partida'] ?? null);

    $minijuego = entero($datos['minijuego'] ?? null, 1, 3);
    $modo = $datos['modo'] ?? null;
    if (!categoria_valida($minijuego, $modo)) {
        fallo('Categoría inválida.');
    }

    $esCPU = $datos['rival_cpu'] ?? false;
    if (!is_bool($esCPU) || ($esCPU && $modo !== 'competitivo')) {
        fallo('Rival automático inválido.');
    }

    $registros = $datos['resultados'] ?? null;
    $cantidadEsperada = ($modo === 'competitivo' && !$esCPU) ? 2 : 1;
    if (!is_array($registros) || count($registros) !== $cantidadEsperada || !array_is_list($registros)) {
        fallo('Cantidad de participantes inválida.');
    }

    $tipoRival = $modo === 'individual' ? 'ninguno' : ($esCPU ? 'cpu' : 'humano');
    $minCPU = $minijuego === 2 ? 0 : -10000;
    $maxCPU = $minijuego === 2 ? 5 : 10000;
    $puntosCPU = $esCPU ? entero($datos['puntos_cpu'] ?? null, $minCPU, $maxCPU) : null;

    $filas = [];
    $idsJugadores = [];
    foreach ($registros as $registro) {
        $fila = validar_participante($registro, $minijuego, $modo, $tipoRival, $puntosCPU);
        if (in_array($fila['id_jugador'], $idsJugadores, true)) {
            fallo('Los jugadores deben ser distintos.');
        }
        $idsJugadores[] = $fila['id_jugador'];
        $filas[] = $fila;
    }

    if ($cantidadEsperada === 2 || $esCPU) {
        validar_ganador($filas, $minijuego, $esCPU, $puntosCPU);
    }

    try {
        // Una transaccion guarda ambos participantes juntos y serializa reintentos.
        $pdo->beginTransaction();
        sort($idsJugadores);
        foreach ($idsJugadores as $idJugador) {
            if (!consultar($pdo, 'SELECT id_jugador FROM jugadores WHERE id_jugador = ? FOR UPDATE', [$idJugador])) {
                $pdo->rollBack();
                fallo('Un jugador ya no existe.', 404);
            }
        }

        $existentes = consultar(
            $pdo,
            'SELECT id_jugador, minijuego, modo, personaje, puntos, tiempo_ms, resultado, rival_tipo, puntos_rival FROM resultados_partidas WHERE id_partida = ? AND minijuego = ? ORDER BY id_jugador',
            [$idPartida, $minijuego]
        );
        if ($existentes) {
            usort($filas, fn($a, $b) => $a['id_jugador'] <=> $b['id_jugador']);
            foreach ($existentes as $indice => $filaExistente) {
                foreach (['id_jugador', 'minijuego', 'puntos', 'tiempo_ms', 'puntos_rival'] as $clave) {
                    if ($filaExistente[$clave] !== null) {
                        $existentes[$indice][$clave] = (int) $filaExistente[$clave];
                    }
                }
            }
            if ($existentes !== $filas) {
                $pdo->rollBack();
                fallo('Ese identificador ya corresponde a otro resultado.', 409);
            }
            $pdo->commit();
            respuesta(true, 'Partida ya registrada. No se duplicó.', ['id_partida' => $idPartida]);
        }

        foreach ($filas as $fila) {
            ejecutar(
                $pdo,
                'INSERT INTO resultados_partidas(id_partida, id_jugador, minijuego, modo, personaje, puntos, tiempo_ms, resultado, rival_tipo, puntos_rival) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [$idPartida, ...array_values($fila)]
            );
        }

        $pdo->commit();
        respuesta(true, 'Partida registrada.', ['id_partida' => $idPartida], 201);
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) {
            $pdo->rollBack();
        }
        throw $e;
    }
}

$pdo = obtener_conexion();
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    if (isset($_GET['id_partida']) || ($_GET['abm'] ?? '') === '1') {
        listar_resultados_abm($pdo);
    }
    listar_resultados($pdo);
}

$datos = entrada();
if (isset($datos['accion'])) {
    procesar_resultados_abm($pdo, $datos);
}
guardar_partida($pdo, $datos);
