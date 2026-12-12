# Memoria descriptiva y defensa oral — A Contrarreloj

**UNA · Informática Aplicada 1 · 2026**  
Profesores: David Bedoian y Stanko Luburik.  
Videojuego original: Camila Mihalyczo, Ana Robledo y Álvaro Oxley.

## Propuesta
A Contrarreloj es un videojuego arcade desarrollado con p5.js que reúne tres minijuegos: recolectar objetos antes de salir de casa, cortar un pepino lo más cerca posible de una marca memorizada y capturar pájaros con un gato o un perro. La máquina de estados organiza los menús, instrucciones, juego y resultados. El recorrido integrado permite avanzar por los tres niveles, aunque se pierda alguno. El usuario elige a los participantes una sola vez. La modalidad de una persona utiliza un rival automático en las pruebas competitivas; la de dos personas mantiene a ambos participantes en esas pruebas. Pájaros y el contrarreloj individual conservan su carácter original individual (J1).

## Integración del TP3 y TP4
El TP4 implementa un ABM de jugadores y puntajes manuales con PHP, MySQL y PDO. A partir de la corrección docente, se incorporó JavaScript para enviar los datos sin recargar la página, recibir una respuesta JSON y consultar de nuevo los registros. Los formularios no envían a PHP mediante navegación tradicional: interceptan el submit con preventDefault y utilizan fetch. La misma lógica permite guardar los resultados reales del videojuego.

La base `contrareloj_abm` contiene `jugadores` (id, nombre, alias, edad, fecha), `puntajes` (registros administrativos vinculados a jugadores) y `resultados_partidas` (UUID, jugador, minijuego, modo, personaje, puntos, tiempo en milisegundos, resultado, fecha, tipo de rival y puntos del rival automático). La tabla `recorridos_arcade` se conserva únicamente por compatibilidad histórica, sin usar sus totales en las clasificaciones vigentes. La relación entre jugadores y resultados es de uno a muchos. La clave foránea elimina resultados asociados si se elimina un jugador. No se registra a la computadora como una persona real.

## Comunicación y visualización
`registro.js` obtiene jugadores desde `api/jugadores.php`, toma una marca real del sketch al terminar cada nivel y la envía a `api/resultados.php`. PHP valida los campos y guarda los registros mediante consultas preparadas y transacciones; responde en JSON. JavaScript confirma el guardado o permite reintentar con el mismo UUID. `api/ranking_global.php` recupera datos históricos y calcula las clasificaciones; `ranking/sketch.js` convierte las filas en objetos BarraRanking y anima las barras mediante interpolación. La comparación de los dos participantes de una sesión utiliza solo sus competencias compartidas, desde los resultados de la partida actual, e indica si quedan escrituras pendientes.

## Criterio de puntajes
No se suman segundos, puntos de objetos, rondas y aves. Cada juego tiene sus propias unidades y sus categorías. La clasificación general expresa el porcentaje de éxito (victoria = 1, empate = 0,5, derrota = 0); muestra también los intentos evaluados. Es un resumen de resultados históricos y no un indicador de habilidad perfectamente equivalente entre pruebas. En las competencias entre dos personas únicamente se comparan las victorias y empates compartidos en esa sesión; las pruebas de J1 no le otorgan ventaja en el duelo. Los puntajes manuales permanecen en el ABM y no afectan el ranking del videojuego.

## Guion de defensa (aprox. 5–10 minutos)
1. Presentar el concepto del juego y mostrar cómo se registra o selecciona una persona.
2. Explicar los tres minijuegos y la máquina de estados. Mostrar que el desafío de puntos continúa al pepino sin importar el resultado, y luego a pájaros.
3. Mostrar el ABM: crear, editar, buscar y borrar un registro de prueba. En DevTools > Network > Fetch/XHR, mostrar el POST y la respuesta JSON, seguido de un GET que actualiza la tabla sin recargarla.
4. Explicar PDO, las tablas relacionadas, el UUID por partida y la transacción que evita guardar una competencia a medias.
5. Mostrar la pantalla final y las tres opciones del ranking. Explicar por qué no se suman marcas incompatibles y por qué la comparación de dos personas excluye las pruebas individuales.
6. Mostrar phpMyAdmin y comprobar un resultado real guardado. Aclarar que la aplicación es un proyecto local y que no tiene autenticación de administrador ni verificación antitrampas completa.

## Verificación a realizar en XAMPP
- Alta, edición, búsqueda y baja de un usuario de prueba; verificar persistencia y actualización asincrónica.
- Alta/edición/baja manual de un puntaje; verificar que no modifica el ranking público.
- Contrarreloj con victoria y con derrota; ambos deben continuar al pepino.
- Desafío de puntos de una persona; el rival automático juega y el final de Living debe ofrecer Siguiente nivel.
- Desafío de puntos con dos personas; comprobar que se guardan ambas filas y que la comparación final solo considera los duelos.
- Pepino de cinco rondas y pájaros; comprobar que las marcas se guardan una sola vez y el resumen se muestra al final.
- Abrir los rankings por juego y general; comprobar tiempos, puntos negativos, empates y alias.
- Probar desconexión temporal y reintentar sin recargar. Verificar que no haya duplicados en MySQL.
- Verificar imágenes, audio, teclado, ratón y tamaños de pantalla con los recursos originales.
