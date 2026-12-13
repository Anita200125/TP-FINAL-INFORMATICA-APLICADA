<?php
require_once __DIR__ . '/../conexion.php';
header('Cache-Control: no-store');
?>
<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="csrf-token" content="<?= limpiar_texto(token_csrf()) ?>">
<title>A Contrarreloj - TP3</title>

<script src="https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.9.0/p5.min.js"></script>
<script src="https://cdnjs.cloudflare.com/ajax/libs/p5.js/1.9.0/addons/p5.sound.min.js"></script>
<link href="https://fonts.googleapis.com/css2?family=Press+Start+2P&family=Nunito:wght@400;700;900&display=swap" rel="stylesheet">

<style>
:root {
    color-scheme: dark;
    --oro: #ffc857;
    --fondo: #16141f;
    --panel: #242232;
    --lado-juego: min(700px, calc(100vw - 24px), calc(100dvh - 24px));
}

* {
    box-sizing: border-box;
}

body {
    margin: 0;
    min-height: 100vh;
    overflow-x: hidden;
    background: var(--fondo);
    color: #eee;
    font: 16px Nunito, sans-serif;
}

[hidden], #ranking-final[hidden] {
    display: none !important;
}

.precarga {
    position: absolute;
    visibility: hidden;
}

#entrada, #fin-sesion, #zona-juego {
    width: 100%;
    min-height: 100vh;
    margin: 0 auto;
    display: grid;
    justify-items: center;
    align-content: center;
    padding: 20px;
}

#zona-juego {
    padding: 12px;
    transition: opacity 380ms ease;
}

#fin-sesion {
    align-content: start;
    transition: opacity 380ms ease;
}

.pantalla-ocultando,
.pantalla-entrando {
    opacity: 0;
}

#panel-registro, .resultados {
    width: min(100%, 480px);
    padding: 24px;
    border: 1px solid var(--oro);
    border-radius: 12px;
    background: var(--panel);
}

.resultados {
    width: min(100%, 1000px);
    margin-inline: auto;
    min-width: 0;
}

.resultados header {
    text-align: center;
}

h1, h2 {
    color: var(--oro);
    font-family: 'Press Start 2P', monospace;
    line-height: 1.7;
}

h1 {
    font-size: 19px;
    margin: 0 0 15px;
}

.resultados h1 {
    font-size: clamp(15px, 3vw, 22px);
}

h2 {
    font-size: 14px;
}

label {
    display: block;
    margin-top: 12px;
}

input, select, button {
    font: inherit;
}

#panel-registro select, #panel-registro input, #panel-registro button {
    width: 100%;
    padding: 10px;
    margin-top: 6px;
    color: #fff;
    background: #353246;
    border: 1px solid var(--oro);
    border-radius: 5px;
}

button {
    cursor: pointer;
}

button:disabled {
    opacity: 0.5;
    cursor: wait;
}

#panel-registro .nuevo-jugador {
    background: transparent;
    color: var(--oro);
    border: 0;
    text-align: left;
    padding: 7px 0;
}

#panel-registro .principal, .principal {
    background: var(--oro);
    color: #191722;
    font-weight: 900;
    border: 1px solid var(--oro);
    padding: 12px 20px;
    border-radius: 5px;
}

#form-nuevo-jugador {
    padding: 14px;
    margin-top: 10px;
    background: #191722;
    border: 1px solid #635a6b;
    border-radius: 6px;
}

#form-nuevo-jugador h2 {
    margin: 0;
}

#estado-registro, #estado-alta, #aviso-entrada {
    font-size: 14px;
    overflow-wrap: anywhere;
}

#aviso-entrada {
    color: var(--oro);
}

.modo-inicial {
    border: 1px solid #635a6b;
    border-radius: 6px;
    display: flex;
    gap: 16px;
    padding: 10px 12px;
    margin: 12px 0;
}

.modo-inicial legend {
    color: var(--oro);
    font-size: 14px;
}

.modo-inicial label {
    margin: 0;
    display: flex;
    align-items: center;
    gap: 7px;
    cursor: pointer;
}

#panel-registro .modo-inicial input {
    width: auto;
    margin: 0;
    accent-color: var(--oro);
}

#zona-juego canvas {
    display: block;
    width: var(--lado-juego) !important;
    height: var(--lado-juego) !important;
    touch-action: none;
}

body > main:empty {
    display: none;
}

#resumen-final {
    display: grid;
    gap: 8px;
    margin: 20px 0;
}

.dato-final {
    display: flex;
    justify-content: space-between;
    gap: 12px;
    padding: 10px 0;
    border-bottom: 1px solid #4a4658;
}

.dato-final strong {
    color: var(--oro);
    text-align: right;
}

#ranking-final {
    display: block;
    width: 100%;
    max-width: 100%;
    height: 160px;
    border: 0;
    background: var(--fondo);
    border-radius: 6px;
}

.acciones-final {
    display: flex;
    gap: 10px;
    flex-wrap: wrap;
    justify-content: center;
    margin-top: 18px;
}

#estado-final {
    font-size: 14px;
    text-align: center;
    overflow-wrap: anywhere;
}

#reintentar-final,
.secundario {
    background: transparent;
    color: var(--oro);
    border: 1px solid var(--oro);
    padding: 12px 20px;
    border-radius: 5px;
    font-weight: 700;
}

@media (max-width: 480px) {
    #entrada, #fin-sesion {
        padding: 12px;
    }

    #panel-registro, .resultados {
        padding: 16px;
    }

    .dato-final {
        font-size: 14px;
    }
}
</style>
</head>
<body>

<span class="precarga" style="font-family:'Press Start 2P'">.</span>
<span class="precarga" style="font-family:'Nunito';font-weight:900">.</span>

<section id="entrada">
    <aside id="panel-registro">
        <h1 id="titulo-entrada">A CONTRARRELOJ</h1>
        <p id="texto-entrada">Elegí cómo querés jugar y seleccioná o registrá a los participantes.</p>

        <fieldset class="modo-inicial">
            <legend>Modo de juego</legend>
            <label><input type="radio" name="modo-sesion" value="1" checked> 1 jugador</label>
            <label><input type="radio" name="modo-sesion" value="2"> 2 jugadores</label>
        </fieldset>

        <div id="campo-j1">
            <label>Jugador 1
                <select id="jugador-registro-1"><option value="">Seleccioná un jugador</option></select>
            </label>
            <button class="nuevo-jugador" data-slot="0" type="button" aria-controls="form-nuevo-jugador" aria-expanded="false">+ Registrar nuevo jugador</button>
        </div>

        <div id="campo-j2" hidden>
            <label>Jugador 2
                <select id="jugador-registro-2"><option value="">Seleccioná un jugador</option></select>
            </label>
            <button class="nuevo-jugador" data-slot="1" type="button" aria-controls="form-nuevo-jugador" aria-expanded="false">+ Registrar segundo jugador</button>
        </div>

        <form id="form-nuevo-jugador" hidden>
            <h2 id="titulo-alta">Nuevo jugador</h2>
            <label for="alta-nombre">Nombre completo</label>
            <input id="alta-nombre" name="nombre" type="text" maxlength="100" autocomplete="name" required>
            <label for="alta-alias">Alias</label>
            <input id="alta-alias" name="alias" type="text" maxlength="50" required>
            <label for="alta-edad">Edad</label>
            <input id="alta-edad" name="edad" type="number" min="1" max="120" step="1" required>
            <p><small>La fecha de registro se asigna automáticamente.</small></p>
            <button type="submit" id="guardar-nuevo-jugador">Registrar jugador</button>
            <button type="button" id="cancelar-nuevo-jugador">Cancelar</button>
            <p id="estado-alta" role="status" aria-live="polite"></p>
        </form>

        <small id="ayuda-j2">Los participantes se eligen una sola vez, antes de jugar.</small>
        <button id="cargar-jugadores" type="button">Actualizar jugadores</button>
        <p id="estado-registro" role="status" aria-live="polite">Cargando jugadores…</p>
        <p id="aviso-entrada" role="status" aria-live="polite"></p>
        <button id="comenzar-sesion" class="principal" type="button" disabled>COMENZAR A JUGAR</button>
    </aside>
</section>

<section id="zona-juego" hidden aria-label="Videojuego"></section>

<section id="fin-sesion" hidden>
    <div class="resultados">
        <header>
            <h1 id="titulo-final">FIN DE LA PARTIDA</h1>
            <p id="participantes-final"></p>
        </header>
        <div id="resumen-final"></div>
        <p id="estado-final" role="status" aria-live="polite"></p>
        <h2>RANKINGS</h2>
        <p>Elegí qué clasificación querés consultar.</p>
        <iframe id="ranking-final" title="Rankings por juego, general y de la partida" hidden></iframe>
        <div class="acciones-final">
            <button id="reintentar-final" type="button" hidden>Reintentar guardado</button>
            <button id="nueva-sesion" class="principal" type="button">VOLVER A JUGAR</button>
            <button id="menu-principal-final" class="secundario" type="button">REGRESAR AL MENÚ PRINCIPAL</button>
        </div>
    </div>
</section>

<script src="../js/http.js?v=<?= filemtime(__DIR__ . '/../js/http.js') ?>"></script>
<script src="registro.js?v=<?= filemtime(__DIR__ . '/registro.js') ?>"></script>
<script src="sketch.js?v=<?= filemtime(__DIR__ . '/sketch.js') ?>"></script>
<script src="flujo.js?v=<?= filemtime(__DIR__ . '/flujo.js') ?>"></script>
</body>
</html>
