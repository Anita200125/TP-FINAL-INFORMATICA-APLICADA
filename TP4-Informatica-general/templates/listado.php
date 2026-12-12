<?php
require_once __DIR__ . '/../conexion.php';
$es_jugador = $entidad === 'jugadores';
$titulo_pagina = $es_jugador ? 'Jugadores' : 'Listado y Ranking de Puntajes';
$pagina_activa = $entidad;
require __DIR__ . '/header.php';
require __DIR__ . '/nav.php';
?>
<section id="abm" data-entidad="<?= $entidad ?>">
<div class="flex flex-wrap justify-between items-center gap-4 mb-6">
<div><h1 class="font-arcade text-xl text-amber-300"><?= $es_jugador ? 'JUGADORES' : 'PUNTAJES // RANKING' ?></h1>
<p class="text-sm text-zinc-300 mt-2"><?= $es_jugador ? 'Administración de jugadores de la sala arcade.' : 'Registro manual de puntos de los tres juegos. No incluye tiempos ni pájaros de partidas reales.' ?></p></div>
<button id="nuevo" class="abm-btn bg-fuchsia-600 text-white border-fuchsia-300">+ <?= $es_jugador ? 'Nuevo jugador' : 'Nuevo puntaje' ?></button></div>
<form id="filtros" class="flex flex-wrap items-end gap-3 mb-6">
<?php if ($es_jugador): ?>
<label>Nombre o alias<input class="abm-input" name="buscar" maxlength="100" placeholder="Buscar..." /></label>
<?php else: ?>
<label>Jugador<select class="abm-input" name="id_jugador" id="filtro-jugador"><option value="0">Todos</option></select></label>
<label>Orden<select class="abm-input" name="orden"><option value="total">Mayor total</option><option value="fecha">Más reciente</option></select></label>
<?php endif; ?>
<button class="abm-btn">Aplicar</button><button type="button" id="limpiar" class="abm-btn">Limpiar</button></form>
<p id="mensaje" role="status" class="mb-4 text-cyan-300" aria-live="polite"></p>
<div class="overflow-x-auto border-2 border-cyan-400 bg-zinc-900 rounded"><table class="w-full text-sm divide-y divide-zinc-700"><thead class="bg-zinc-950 text-cyan-300 uppercase"><tr>
<?php foreach (($es_jugador ? ['ID','Nombre / alias','Edad','Fecha','Puntajes','Acciones'] : ['Pos. / ID','Jugador','Personaje','Juego 1','Juego 2','Juego 3','Total','Fecha','Acciones']) as $col): ?><th><?= limpiar_texto($col) ?></th><?php endforeach; ?>
</tr></thead><tbody id="registros" class="divide-y divide-zinc-800"></tbody></table></div>
<dialog id="editor" class="abm-dialog"><h2 id="titulo-editor" class="font-arcade text-amber-300 mb-5"></h2><form id="form-editor" class="grid gap-3">
<input type="hidden" name="id" />
<?php if ($es_jugador): ?>
<label>Nombre<input class="abm-input" name="nombre" required maxlength="100" /></label>
<label>Alias<input class="abm-input" name="alias" required maxlength="50" /></label>
<label>Edad<input class="abm-input" name="edad" type="number" min="1" max="120" step="1" required /></label>
<?php else: ?>
<label>Jugador<select name="id_jugador" class="abm-input" required></select></label>
<label>Personaje<select name="personaje" class="abm-input"><option value="persona">Persona</option><option value="perro">Perro</option><option value="gato">Gato</option></select></label>
<?php for ($i=1;$i<=3;$i++): ?><label>Juego <?= $i ?><input class="abm-input" name="puntaje_juego_<?= $i ?>" type="number" min="0" max="2147483647" step="1" value="0" required /></label><?php endfor; ?>
<p>Total: <output id="total-preview">0</output></p>
<?php endif; ?>
<label>Fecha<input class="abm-input" name="fecha" type="date" required /></label>
<p id="error-editor" role="alert" class="text-rose-300"></p><div class="flex gap-3"><button class="abm-btn" id="guardar">Guardar</button><button type="button" class="abm-btn" id="cancelar">Cancelar</button></div>
</form></dialog>
<noscript>Activá JavaScript para utilizar el ABM.</noscript></section>
<?php require __DIR__ . '/footer.php'; ?>
