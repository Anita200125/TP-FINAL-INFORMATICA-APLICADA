# A Contrarreloj — TP3 + TP4 integrados

UNA · Informática Aplicada 1 · 2026. Profesores: David Bedoian y Stanko Luburik.
Autoría del videojuego original: Camila Mihalyczo, Ana Robledo y Álvaro Oxley.

Versión consolidada: ABM asincrónico, videojuego de tres niveles, registro automático y tres opciones de ranking en p5.js. No se mezclan las marcas reales con los puntajes manuales del ABM.

## Instalación en Windows / XAMPP

### Si ya está funcionando (caso de Ana)
1. Hacer una copia de seguridad de `C:\xampp\htdocs\TP4-Informatica-general` y exportar `contrareloj_abm` desde phpMyAdmin.
2. Descomprimir el ZIP y copiar el contenido de `TP4-Informatica-general` dentro de la carpeta existente, aceptando reemplazar los archivos. **No borrar** la carpeta `juego/assets` ni la base de datos. No hace falta importar nada si ya se ejecutaron las migraciones anteriores y `resultados_partidas` contiene `rival_tipo` y `puntos_rival`.
3. Si faltan esas columnas, importar `database/videojuegos_abm.sql`, el script consolidado no destructivo para MariaDB de XAMPP. No usar una exportación antigua sobre la base actual.
4. Iniciar Apache y MySQL. Abrir el juego y pulsar Ctrl+F5. Si sigue apareciendo la versión anterior, verificar la ruta real de la carpeta y actualizar también la pestaña del ranking.

### Instalación nueva
1. Copiar `TP4-Informatica-general` a `C:\xampp\htdocs\`.
2. Copiar los recursos originales del TP3 a `TP4-Informatica-general/juego/assets/` (ver LEEME en esa carpeta). Los recursos no están incluidos: no se recibieron sus binarios. Las formas de respaldo permiten jugar sin ellos, sin reproducir exactamente el aspecto original.
3. Abrir XAMPP, iniciar Apache y MySQL y entrar a `http://localhost/phpmyadmin/`. Importar desde la pantalla del servidor `database/videojuegos_abm.sql`. Crea la base y las tablas vacías, sin usuarios ni resultados ficticios. También puede ejecutarse en una base existente sin borrar sus registros; los alias vacíos se completan con el nombre.
4. Si MySQL tiene credenciales distintas, editar `conexion.php`. Configuración por defecto: host `127.0.0.1`, usuario `root`, contraseña vacía, base `contrareloj_abm`. Se requiere PHP 8.1+ (se utiliza array_is_list), PDO MySQL, MariaDB de XAMPP y conexión a Internet para las bibliotecas y fuentes CDN.
5. Registrar un jugador desde la pantalla inicial y probar los tres minijuegos.

## Accesos
- Juego: http://localhost/TP4-Informatica-general/juego/index.php
- ABM: http://localhost/TP4-Informatica-general/index.php
- Ranking histórico: http://localhost/TP4-Informatica-general/ranking/index.html
- API de lectura: http://localhost/TP4-Informatica-general/api/ranking_global.php

## Recorrido de juego
1. Elegir una o dos personas, ya registradas o nuevas (nombre, alias, edad; fecha automática). El formulario se oculta cuando se inicia.
2. Elegir Contrarreloj o Desafío de puntos. En Contrarreloj juega J1 con tiempo máximo de 90 segundos; en Desafío de puntos se compite durante 45 segundos. Si se eligió una persona, el rival automático está asignado y no se vuelve a preguntar. Con dos personas, el rival es J2. Las flechas no desplazan la página durante el juego.
3. Tanto en victoria como en derrota, Living muestra su resultado y un botón **SIGUIENTE NIVEL** (o R). Continúa a Pepino.
4. Pepino: cinco rondas. El rival automático juega su turno sin intervención si hay una sola persona; puede ganar. El resultado intermedio permite continuar a Pájaros.
5. Pájaros conserva su mecánica original individual (J1, incluso si hay dos personas). Elegir gato o perro; atrapar aves antes del límite de tiempo. Al terminar se muestra el resumen completo y los rankings, tanto en victoria como en derrota. En modo dos personas las pruebas individuales no cuentan para el duelo entre ambos.
6. Volver a jugar inicia una sesión nueva. Si el servidor no confirma un guardado, se indica el error y se ofrece reintentar sin cerrar la pestaña. Los identificadores de partida evitan registros repetidos. No se debe recargar mientras haya guardados pendientes.

## Rankings públicos
- **Por juego:** Living individual (menor tiempo válido), Living de puntos (mayor puntaje, incluidos negativos), Pepino (más rondas ganadas), Pájaros (mayor cantidad de aves; gato y perro por separado). Las competencias de una y dos personas se muestran en categorías distintas; la interfaz no utiliza el término CPU.
- **General:** incluye los jugadores reales con resultados históricos guardados. Porcentaje de éxito = 100 × (victorias + 0,5 × empates) / (victorias + empates + derrotas). Cada jugador aparece una vez; se informa la cantidad de resultados evaluados. No se suman segundos, aves y puntos. Un jugador con pocas partidas puede tener un porcentaje alto; la dificultad y el tipo de pruebas no son equivalentes, por lo que este indicador es descriptivo, no una medición absoluta de habilidad.
- **Dos jugadores:** aparece solo si dos personas jugaron competencias compartidas en la sesión actual de la pestaña. Una victoria vale 1, un empate 0,5, una derrota 0. Las pruebas individuales no suman. No es una tabla histórica de parejas. Se construye con los resultados de la sesión (si hay guardados pendientes, se indica). En partidas individuales se oculta esa opción.

Los rankings específicos usan una mejor marca por jugador y categoría; los empates comparten posición. Los registros competitivos antiguos sin tipo de rival se asignan a la categoría de dos personas solo si hay dos participantes registrados en la misma partida. Los casos ambiguos se conservan y no entran en las categorías competitivas específicas; el ranking general incluye sus resultados históricos si son evaluables. El rival automático no se registra como jugador. Los puntajes manuales y los antiguos acumulados de `recorridos_arcade` no forman parte del ranking público.

## Estructura técnica
- `index.php`, `alta.php`, `editar.php`, `eliminar.php`, `puntajes*.php`: accesos al ABM con templates y formularios.
- `templates/`, `css/`, `js/abm.js`: interfaz arcade, validación, Fetch, tablas dinámicas.
- `conexion.php`: PDO, sesión y token CSRF.
- `api/comun.php`: respuestas JSON, validaciones y manejo de errores.
- `api/jugadores.php`, `api/puntajes.php`: GET para consulta, POST para alta, modificación y baja.
- `api/resultados.php`: validación de resultados por modalidad, transacciones y deduplicación por UUID y jugador.
- `api/ranking_global.php`: consulta de los resultados reales y cálculo de las clasificaciones en PHP; devuelve JSON.
- `juego/index.php`, `registro.js`, `sketch.js`, `flujo.js`: entrada, altas de jugadores, mecánicas p5.js, navegación entre estados y resumen final.
- `ranking/index.html`, `ranking/sketch.js`: menú de tres vistas y objetos BarraRanking con animación p5.js.
- `database/videojuegos_abm.sql`: instalación y actualización consolidada para MariaDB.

## Seguridad y límites
Las consultas usan PDO preparado, el servidor comprueba rangos, identificadores y coherencia de ganadores, y las escrituras requieren token CSRF. El UUID y la transacción evitan duplicados. El ABM está separado visualmente del juego, pero no tiene autenticación de administrador; está previsto para uso local académico. Los resultados se originan en el cliente p5.js: el servidor valida su coherencia, no verifica cada movimiento ni impide que un cliente modificado haga trampas. No publicar en Internet sin autenticación, permisos y protección adicional. La base de datos actual de la computadora no está incluida; debe conservarse o exportarse desde allí.

## Pruebas
Consultar `pruebas/` y la memoria. La revisión local cubre sintaxis y lógica simulada; las pruebas con Apache, MariaDB, recursos originales y partida real se deben completar en XAMPP.
