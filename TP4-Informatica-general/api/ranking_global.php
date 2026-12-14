
<?php

require __DIR__.'/comun.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    fallo('Método no permitido.', 405);
}

// Identifica cuantos participantes unicos tuvo
// cada partida competitiva.
function mapa_participantes_competitivos(array $registros): array
{
    $participantes = [];

    foreach ($registros as $registro) {
        if ($registro['modo'] !== 'competitivo') {
            continue;
        }

        $clave = $registro['id_partida'] . '|'
            . $registro['minijuego'] . '|'
            . $registro['modo'];

        $participantes[$clave][(int) $registro['id_jugador']] = true;
    }

    return $participantes;
}

// Resuelve si un registro pertenece a la categoria evaluada.
function registro_en_categoria(
    array $registro,
    array $categoria,
    array $participantes
): bool {
    if (
        (int) $registro['minijuego'] !== $categoria['juego']
        || $registro['modo'] !== $categoria['modo']
    ) {
        return false;
    }

    if (
        $categoria['personaje'] !== null
        && $registro['personaje'] !== $categoria['personaje']
    ) {
        return false;
    }

    if (!isset($categoria['rival'])) {
        return true;
    }

    $rival = $registro['rival_tipo'];

    if ($rival === null) {
        $clave = $registro['id_partida'] . '|'
            . $registro['minijuego'] . '|'
            . $registro['modo'];

        if (count($participantes[$clave] ?? []) === 2) {
            $rival = 'humano';
        }
    }

    return $rival === $categoria['rival'];
}

// Calcula el ranking ordenado y con posiciones.
function calcular_ranking_categoria(
    array $categoria,
    array $registros,
    array $participantes
): array {
    $porJugador = [];

    foreach ($registros as $registro) {

        if (!registro_en_categoria(
            $registro,
            $categoria,
            $participantes
        )) {
            continue;
        }

        $id = (int) $registro['id_jugador'];

        if (!isset($porJugador[$id])) {
            $porJugador[$id] = [
                'id_jugador' => $id,
                'alias' => $registro['alias'],
                'partidas' => 0,
                'marca' => null,
                'posicion' => null,
            ];

            if ($categoria['juego'] === 3) {
                $porJugador[$id]['mejor_tiempo'] = null;
            }
        }

        $porJugador[$id]['partidas']++;

        $marca = $categoria['menor']
            ? (
                $registro['resultado'] === 'victoria'
                    ? $registro['tiempo_ms']
                    : null
            )
            : $registro['puntos'];

        if ($marca === null) {
            continue;
        }

        $marca = (int) $marca;

        $marcaActual = $porJugador[$id]['marca'];

        $esMejor = $marcaActual === null
            || (
                $categoria['menor']
                    ? $marca < $marcaActual
                    : $marca > $marcaActual
            );

        if ($esMejor) {
            $porJugador[$id]['marca'] = $marca;

            if ($categoria['juego'] === 3) {
                $porJugador[$id]['mejor_tiempo'] = null;
            }
        }

        // Pajaros: conserva el menor tiempo valido
        // correspondiente a la mejor marca del jugador.
        if (
            $categoria['juego'] === 3
            && $marca === $porJugador[$id]['marca']
            && $registro['resultado'] === 'victoria'
            && $registro['tiempo_ms'] !== null
            && (int) $registro['tiempo_ms'] > 0
        ) {
            $tiempoMs = (int) $registro['tiempo_ms'];
            $tiempoActual = $porJugador[$id]['mejor_tiempo'];

            if (
                $tiempoActual === null
                || $tiempoMs < $tiempoActual
            ) {
                $porJugador[$id]['mejor_tiempo'] = $tiempoMs;
            }
        }
    }

    $filas = array_values($porJugador);

    // Ordena por marca.
    // En Pajaros, desempata por menor tiempo valido.
    usort(
        $filas,
        function (array $a, array $b) use ($categoria): int {

            if ($a['marca'] === null && $b['marca'] !== null) {
                return 1;
            }

            if ($b['marca'] === null && $a['marca'] !== null) {
                return -1;
            }

            if ($a['marca'] === $b['marca']) {

                if ($categoria['juego'] === 3) {

                    $tiempoA = $a['mejor_tiempo'] ?? PHP_INT_MAX;
                    $tiempoB = $b['mejor_tiempo'] ?? PHP_INT_MAX;

                    if ($tiempoA !== $tiempoB) {
                        return $tiempoA <=> $tiempoB;
                    }
                }

                return $a['id_jugador'] <=> $b['id_jugador'];
            }

            return $categoria['menor']
                ? ($a['marca'] <=> $b['marca'])
                : ($b['marca'] <=> $a['marca']);
        }
    );

    $anterior = null;
    $tiempoAnterior = null;
    $posicion = 0;

    // Asigna posiciones.
    // Si coinciden marca y tiempo, comparten puesto.
    foreach ($filas as $indice => $fila) {

        if ($fila['marca'] === null) {
            continue;
        }

        $tiempo = $fila['mejor_tiempo'] ?? null;

        if (
            $indice === 0
            || $fila['marca'] !== $anterior
            || (
                $categoria['juego'] === 3
                && $tiempo !== $tiempoAnterior
            )
        ) {
            $posicion = $indice + 1;
        }

        $anterior = $fila['marca'];
        $tiempoAnterior = $tiempo;

        $filas[$indice]['posicion'] = $posicion;

        // Convierte milisegundos a segundos.
        if ($categoria['menor']) {
            $filas[$indice]['marca'] = $fila['marca'] / 1000;
        }

        if (
            $categoria['juego'] === 3
            && $fila['mejor_tiempo'] !== null
        ) {
            $filas[$indice]['mejor_tiempo'] =
                $fila['mejor_tiempo'] / 1000;
        }
    }

    $categoria['filas'] = $filas;

    return $categoria;
}

// Compara dos jugadores por proporcion exacta de exito.
function comparar_exito(array $a, array $b): int
{
    if (!$a['evaluadas'] || !$b['evaluadas']) {
        return $b['evaluadas'] > 0
            ? 1
            : ($a['evaluadas'] > 0 ? -1 : 0);
    }

    return ($b['unidades'] * $a['evaluadas'])
        <=> ($a['unidades'] * $b['evaluadas']);
}

// Calcula el ranking general historico.
function calcular_ranking_general(array $registros): array
{
    $general = [];

    foreach ($registros as $registro) {

        $id = (int) $registro['id_jugador'];

        if (!isset($general[$id])) {
            $general[$id] = [
                'id_jugador' => $id,
                'alias' => $registro['alias'],
                'partidas' => 0,
                'evaluadas' => 0,
                'victorias' => 0,
                'empates' => 0,
                'derrotas' => 0,
                'unidades' => 0,
                'marca' => null,
                'posicion' => null,
            ];
        }

        $general[$id]['partidas']++;

        if (!in_array(
            $registro['resultado'],
            ['victoria', 'empate', 'derrota'],
            true
        )) {
            continue;
        }

        $general[$id]['evaluadas']++;

        if ($registro['resultado'] === 'victoria') {

            $general[$id]['victorias']++;
            $general[$id]['unidades'] += 2;

        } elseif ($registro['resultado'] === 'empate') {

            $general[$id]['empates']++;
            $general[$id]['unidades']++;

        } else {

            $general[$id]['derrotas']++;
        }
    }

    $filas = array_values($general);

    usort(
        $filas,
        fn($a, $b) => comparar_exito($a, $b)
            ?: ($a['id_jugador'] <=> $b['id_jugador'])
    );

    $previa = null;
    $posicion = 0;

    foreach ($filas as $indice => $fila) {

        if (!$fila['evaluadas']) {
            continue;
        }

        if (
            $previa === null
            || comparar_exito($previa, $fila) !== 0
        ) {
            $posicion = $indice + 1;
        }

        $previa = $fila;

        $filas[$indice]['posicion'] = $posicion;

        $filas[$indice]['marca'] =
            100 * $fila['unidades']
            / (2 * $fila['evaluadas']);
    }

    return [
        'id' => 'general_historico',
        'titulo' => 'Ranking general histórico',
        'unidad' => '%',
        'menor' => false,
        'filas' => $filas,
    ];
}

// Cada modalidad tiene su propia unidad.
// No se mezclan competencias contra CPU y humanos.
$definicionCategorias = [

    [
        'id' => 'living_individual',
        'titulo' => 'Living · individual',
        'unidad' => 's',
        'menor' => true,
        'juego' => 1,
        'modo' => 'individual',
        'personaje' => null
    ],

    [
        'id' => 'living_humano',
        'titulo' => 'Living · contra personas',
        'unidad' => 'puntos',
        'menor' => false,
        'juego' => 1,
        'modo' => 'competitivo',
        'personaje' => null,
        'rival' => 'humano'
    ],

    [
        'id' => 'living_cpu',
        'titulo' => 'Living · contra CPU',
        'unidad' => 'puntos',
        'menor' => false,
        'juego' => 1,
        'modo' => 'competitivo',
        'personaje' => null,
        'rival' => 'cpu'
    ],

    [
        'id' => 'pepino_humano',
        'titulo' => 'Pepino · contra personas',
        'unidad' => 'rondas',
        'menor' => false,
        'juego' => 2,
        'modo' => 'competitivo',
        'personaje' => null,
        'rival' => 'humano'
    ],

    [
        'id' => 'pepino_cpu',
        'titulo' => 'Pepino · contra CPU',
        'unidad' => 'rondas',
        'menor' => false,
        'juego' => 2,
        'modo' => 'competitivo',
        'personaje' => null,
        'rival' => 'cpu'
    ],

    [
        'id' => 'pajaros_gato',
        'titulo' => 'Pájaros · gato',
        'unidad' => 'pájaros',
        'menor' => false,
        'juego' => 3,
        'modo' => 'individual',
        'personaje' => 'gato'
    ],

    [
        'id' => 'pajaros_perro',
        'titulo' => 'Pájaros · perro',
        'unidad' => 'pájaros',
        'menor' => false,
        'juego' => 3,
        'modo' => 'individual',
        'personaje' => 'perro'
    ],
];

// Conexion con la base de datos.
$pdo = obtener_conexion();

// Consulta los resultados reales almacenados en MySQL.
$registros = consultar(
    $pdo,
    'SELECT
        r.id_partida,
        r.id_jugador,
        j.alias,
        r.minijuego,
        r.modo,
        r.personaje,
        r.puntos,
        r.tiempo_ms,
        r.resultado,
        r.rival_tipo
    FROM resultados_partidas r
    INNER JOIN jugadores j
        ON j.id_jugador = r.id_jugador'
);

$participantes = mapa_participantes_competitivos($registros);

$categorias = [];

foreach ($definicionCategorias as $categoria) {

    $categorias[] = calcular_ranking_categoria(
        $categoria,
        $registros,
        $participantes
    );
}

$categorias[] = calcular_ranking_general($registros);

// Devuelve los rankings en formato JSON.
respuesta(
    true,
    'Rankings históricos y por modalidad.',
    $categorias
);
