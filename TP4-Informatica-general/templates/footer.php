<?php
// Plantilla de pie de pagina y scripts JavaScript compartidos
?>
</main>

<footer class="bg-zinc-900 border-t-4 border-cyan-500 mt-auto">
    <div class="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-zinc-300">
        <span class="font-bold text-cyan-300 uppercase tracking-wider">Sistema ABM Jugadores y Partidas // PHP + MySQL</span>
        <span class="text-amber-300 font-bold uppercase tracking-wider">Contrareloj - TP4</span>
    </div>
</footer>

<script src="js/http.js?v=<?= filemtime(__DIR__ . '/../js/http.js') ?>" defer></script>
<script src="js/abm.js?v=<?= filemtime(__DIR__ . '/../js/abm.js') ?>" defer></script>
</body>
</html>
