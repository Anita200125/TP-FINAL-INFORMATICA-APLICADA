<?php
require_once __DIR__ . '/../conexion.php';

$esJugador = $entidad === 'jugadores';
$titulo_pagina = $esJugador ? 'Jugadores' : 'Historial y ABM de Partidas';
$pagina_activa = $entidad;
$columnas = $esJugador
    ? ['ID', 'Nombre / alias', 'Edad', 'Fecha', 'Partidas', 'Acciones']
    : ['Partida', 'Jugador', 'Living (J1)', 'Pepino (J2)', 'Pájaros (J3)', 'Puntaje total', 'Tiempo total', 'Fecha', 'Acciones'];

require __DIR__ . '/header.php';
require __DIR__ . '/nav.php';
?>
<section id="abm" data-entidad="<?= limpiar_texto($entidad) ?>">
    <div class="flex flex-wrap justify-between items-center gap-4 mb-6">
        <div>
            <h1 class="font-arcade text-xl text-amber-300">
                <?= $esJugador ? 'JUGADORES' : 'PARTIDAS // RESULTADOS' ?>
            </h1>
            <p class="text-sm text-zinc-300 mt-2">
                <?= $esJugador
                    ? 'Administración de jugadores de la sala arcade.'
                    : 'Partidas completas (Living, Pepino y Pájaros agrupados por id_partida) con puntaje y tiempo total.' ?>
            </p>
        </div>
        <button id="nuevo" class="abm-btn bg-fuchsia-600 text-white border-fuchsia-300">
            + <?= $esJugador ? 'Nuevo jugador' : 'Nueva partida' ?>
        </button>
    </div>

    <form id="filtros" class="flex flex-wrap items-end gap-3 mb-6">
        <?php if ($esJugador): ?>
            <label>
                Nombre o alias
                <input class="abm-input" name="buscar" maxlength="100" placeholder="Buscar...">
            </label>
        <?php else: ?>
            <label>
                Jugador
                <select class="abm-input" name="id_jugador" id="filtro-jugador">
                    <option value="0">Todos</option>
                </select>
            </label>
            <label>
                Orden
                <select class="abm-input" name="orden">
                    <option value="fecha">Más reciente</option>
                    <option value="puntos">Mayor puntaje total</option>
                    <option value="tiempo">Menor tiempo total</option>
                </select>
            </label>
        <?php endif; ?>
        <button class="abm-btn">Aplicar</button>
        <button type="button" id="limpiar" class="abm-btn">Limpiar</button>
    </form>

    <p id="mensaje" role="status" class="mb-4 text-cyan-300" aria-live="polite"></p>

    <div class="overflow-x-auto border-2 border-cyan-400 bg-zinc-900 rounded">
        <table class="w-full text-sm divide-y divide-zinc-700">
            <thead class="bg-zinc-950 text-cyan-300 uppercase">
                <tr>
                    <?php foreach ($columnas as $col): ?>
                        <th><?= limpiar_texto($col) ?></th>
                    <?php endforeach; ?>
                </tr>
            </thead>
            <tbody id="registros" class="divide-y divide-zinc-800"></tbody>
        </table>
    </div>

    <dialog id="editor" class="abm-dialog">
        <h2 id="titulo-editor" class="font-arcade text-amber-300 mb-5"></h2>
        <form id="form-editor" class="grid gap-3">
            <?php if ($esJugador): ?>
                <input type="hidden" name="id">
                <label>Nombre<input class="abm-input" name="nombre" required maxlength="100"></label>
                <label>Alias<input class="abm-input" name="alias" required maxlength="50"></label>
                <label>Edad<input class="abm-input" name="edad" type="number" min="1" max="120" step="1" required></label>
            <?php else: ?>
                <input type="hidden" name="id_partida">
                <label>Jugador<select name="id_jugador" class="abm-input" required></select></label>

                <fieldset class="border border-zinc-700 rounded p-3 grid gap-2">
                    <legend class="text-xs font-bold text-amber-300 px-1">
                        <label class="inline-flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" name="j1_activo" value="1" checked> Nivel 1 · Living
                        </label>
                    </legend>
                    <div class="grid grid-cols-2 gap-2">
                        <label>Modo
                            <select name="j1_modo" class="abm-input">
                                <option value="individual">Individual</option>
                                <option value="competitivo">Competitivo</option>
                            </select>
                        </label>
                        <label>Resultado
                            <select name="j1_resultado" class="abm-input">
                                <option value="victoria">Victoria</option>
                                <option value="derrota">Derrota</option>
                                <option value="empate">Empate</option>
                            </select>
                        </label>
                        <label>Puntos (competitivo)
                            <input class="abm-input" name="j1_puntos" type="number" min="-10000" max="10000" step="1" placeholder="Opcional">
                        </label>
                        <label>Tiempo ms
                            <input class="abm-input" name="j1_tiempo_ms" type="number" min="0" max="86400000" step="1" placeholder="Ej: 15000">
                        </label>
                        <label>Rival
                            <select name="j1_rival_tipo" class="abm-input">
                                <option value="ninguno">Ninguno</option>
                                <option value="cpu">CPU</option>
                                <option value="humano">Humano</option>
                            </select>
                        </label>
                        <label>Puntos rival CPU
                            <input class="abm-input" name="j1_puntos_rival" type="number" min="-10000" max="10000" step="1" placeholder="Opcional">
                        </label>
                    </div>
                </fieldset>

                <fieldset class="border border-zinc-700 rounded p-3 grid gap-2">
                    <legend class="text-xs font-bold text-amber-300 px-1">
                        <label class="inline-flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" name="j2_activo" value="1" checked> Nivel 2 · Pepino
                        </label>
                    </legend>
                    <div class="grid grid-cols-2 gap-2">
                        <label>Rondas ganadas (0-5)
                            <input class="abm-input" name="j2_puntos" type="number" min="0" max="5" step="1" value="0">
                        </label>
                        <label>Resultado
                            <select name="j2_resultado" class="abm-input">
                                <option value="victoria">Victoria</option>
                                <option value="derrota">Derrota</option>
                                <option value="empate">Empate</option>
                            </select>
                        </label>
                        <label>Rival
                            <select name="j2_rival_tipo" class="abm-input">
                                <option value="cpu">CPU</option>
                                <option value="humano">Humano</option>
                            </select>
                        </label>
                        <label>Rondas rival CPU
                            <input class="abm-input" name="j2_puntos_rival" type="number" min="0" max="5" step="1" placeholder="Opcional">
                        </label>
                    </div>
                </fieldset>

                <fieldset class="border border-zinc-700 rounded p-3 grid gap-2">
                    <legend class="text-xs font-bold text-amber-300 px-1">
                        <label class="inline-flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" name="j3_activo" value="1" checked> Nivel 3 · Pájaros
                        </label>
                    </legend>
                    <div class="grid grid-cols-2 gap-2">
                        <label>Personaje
                            <select name="j3_personaje" class="abm-input">
                                <option value="gato">Gato</option>
                                <option value="perro">Perro</option>
                            </select>
                        </label>
                        <label>Aves atrapadas (0-10)
                            <input class="abm-input" name="j3_puntos" type="number" min="0" max="10" step="1" value="0">
                        </label>
                        <label>Tiempo ms
                            <input class="abm-input" name="j3_tiempo_ms" type="number" min="0" max="86400000" step="1" placeholder="Ej: 18500">
                        </label>
                        <label>Resultado
                            <select name="j3_resultado" class="abm-input">
                                <option value="victoria">Victoria</option>
                                <option value="derrota">Derrota</option>
                            </select>
                        </label>
                    </div>
                </fieldset>
            <?php endif; ?>
            <label>Fecha<input class="abm-input" name="fecha" type="date" required></label>
            <p id="error-editor" role="alert" class="text-rose-300"></p>
            <div class="flex gap-3">
                <button class="abm-btn" id="guardar">Guardar</button>
                <button type="button" class="abm-btn" id="cancelar">Cancelar</button>
            </div>
        </form>
    </dialog>

    <noscript>Activá JavaScript para utilizar el ABM.</noscript>
</section>
<?php require __DIR__ . '/footer.php'; ?>
