<?php
// Plantilla de barra de navegacion con estilo retro arcade
$pagina_actual = $pagina_activa ?? '';
if (($_GET['accion'] ?? '') === 'alta') {
    if ($pagina_actual === 'jugadores') {
        $pagina_actual = 'alta_jugador';
    } elseif ($pagina_actual === 'resultados') {
        $pagina_actual = 'alta_resultado';
    }
}

// Funcion auxiliar para resaltar el enlace activo en la barra de navegacion
function clase_enlace_nav(string $clave, string $actual): string
{
    $base = 'px-3 py-2 rounded border-2 text-xs font-bold uppercase tracking-wider transicion-suave ';
    if ($clave === $actual) {
        return $base . 'bg-cyan-400 text-zinc-950 border-cyan-200 shadow-[3px_3px_0px_#d946ef]';
    }
    return $base . 'bg-zinc-900 text-zinc-100 border-zinc-700 hover:border-cyan-400 hover:text-cyan-300';
}
?>
<header class="bg-zinc-900 border-b-4 border-fuchsia-500 shadow-[0_4px_0_#000]">
    <nav class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div class="flex flex-wrap items-center justify-between gap-4 py-4">
            <a href="index.php" class="font-arcade text-sm sm:text-base tracking-wide text-amber-300 hover:text-cyan-300 transicion-suave">
                ARCADE // ABM
            </a>
            <div class="flex flex-wrap items-center gap-2.5">
                <a href="index.php" class="<?php echo clase_enlace_nav('jugadores', $pagina_actual); ?>">
                    Jugadores
                </a>
                <a href="index.php?accion=alta" class="<?php echo clase_enlace_nav('alta_jugador', $pagina_actual); ?>">
                    Nuevo Jugador
                </a>
                <a href="resultados.php" class="<?php echo clase_enlace_nav('resultados', $pagina_actual); ?>">
                    Partidas
                </a>
                <a href="resultados.php?accion=alta" class="<?php echo clase_enlace_nav('alta_resultado', $pagina_actual); ?>">
                    Nueva Partida
                </a>
                <a href="juego/index.php" class="px-3 py-2 text-amber-300">Jugar</a>
                <a href="ranking/index.html" class="px-3 py-2 text-cyan-300">Ranking p5.js</a>
            </div>
        </div>
    </nav>
</header>

<main class="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-8">
