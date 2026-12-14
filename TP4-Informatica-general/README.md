A Contrarreloj — TP3 + TP4 integrados
Universidad Nacional de las Artes (UNA) · Informática Aplicada 1 · 2026
Profesores: David Bedoian y Stanko Luburik.
Autoría del videojuego original: Camila Mihalyczo, Ana Robledo y Álvaro Oxley.
1. Descripción
A Contrarreloj es un videojuego arcade desarrollado con p5.js que integra tres minijuegos y un sistema de administración de jugadores y partidas mediante PHP y MySQL/MariaDB. El TP4 amplía el videojuego del TP3 con persistencia de resultados, formularios ABM, comunicación asincrónica mediante Fetch y JSON, y visualización de rankings.

La versión consolidada conserva la organización por recorrido: un mismo UUID identifica los minijuegos de una partida. Cada participante tiene sus propios resultados, y el sistema permite completar los tres niveles aunque se pierda alguno.
2. Requisitos
- XAMPP con Apache, PHP 8.1 o superior, MariaDB y la extensión PDO MySQL.
- Navegador web moderno con JavaScript habilitado.
- Conexión a Internet para las bibliotecas p5.js, p5.sound, Tailwind CSS y las fuentes utilizadas mediante CDN.
- Recursos gráficos y sonoros originales dentro de juego/assets/img/ y juego/assets/audio/.
3. Instalación
Instalación nueva
1. Copiar la carpeta TP4-Informatica-general dentro de C:\xampp\htdocs\.
2. Verificar que se encuentren los archivos del proyecto y los recursos multimedia en juego/assets/.
3. Abrir XAMPP e iniciar Apache y MySQL.
4. Ingresar a http://localhost/phpmyadmin/ y, desde la pantalla del servidor, importar database/videojuegos_abm.sql.
5. El script crea la base contrareloj_abm y las tablas necesarias. En una instalación nueva no incluye jugadores ni partidas de prueba.
6. Abrir el videojuego, registrar un jugador y comenzar a jugar.
La conexión se configura en conexion.php. Los valores locales predeterminados son:
Parámetro	Valor
Servidor	127.0.0.1
Base	contrareloj_abm
Usuario	root
Contraseña	Vacía
Codificación	utf8mb4


Si la instalación local utiliza otras credenciales, modificar ese archivo. No utilizar estas credenciales en un servidor público.
Actualización de una instalación anterior
1. Respaldar la carpeta del proyecto y exportar la base de datos existente desde phpMyAdmin antes de realizar cambios.
2. Copiar los archivos de la versión nueva, conservando los recursos originales del juego.
3. Si la base aún utiliza el índice antiguo partida_jugador, ejecutar el SQL consolidado sobre una base compatible de MariaDB. Este incorpora el índice único (id_partida, minijuego, id_jugador) y las columnas de rival.
4. El SQL no elimina tablas. Si existe la antigua tabla recorridos_arcade, retira sus tres relaciones obsoletas con los resultados para permitir el cambio de índice. Las tablas antiguas y sus datos se conservan como historial, pero ya no participan del sistema activo. El historial arcade desvinculado no se mantiene sincronizado con futuras modificaciones.
5. Si el esquema ya está actualizado, no es necesario volver a importar el archivo. Recargar las páginas con Ctrl + F5.
El SQL consolidado está preparado para MariaDB de XAMPP. No se garantiza su compatibilidad con otros motores o esquemas modificados. Ante cualquier error de migración, detenerse y revisar el respaldo antes de continuar.
4. Accesos locales
Apartado	URL
Videojuego	http://localhost/TP4-Informatica-general/juego/index.php
ABM de jugadores	http://localhost/TP4-Informatica-general/index.php
ABM de partidas	http://localhost/TP4-Informatica-general/resultados.php
Rankings	http://localhost/TP4-Informatica-general/ranking/index.html
API de jugadores	http://localhost/TP4-Informatica-general/api/jugadores.php
API de partidas agrupadas	http://localhost/TP4-Informatica-general/api/resultados.php?abm=1
API de rankings	http://localhost/TP4-Informatica-general/api/ranking_global.php


5. Funcionamiento del videojuego
Al ingresar, se elige la modalidad de uno o dos jugadores y se seleccionan participantes existentes o se registran nuevos indicando nombre, alias y edad. La fecha se asigna automáticamente en el juego. La selección se realiza una sola vez por recorrido.
- Living: se puede elegir Contrarreloj (individual, J1, límite de 90 segundos) o Desafío de puntos (competitivo, 45 segundos). En modalidad individual, los desafíos competitivos incorporan un rival automático; en modalidad de dos personas, participa J2.
- Pepino: competencia de cinco rondas en la que se intenta cortar el pepino cerca de una marca memorizada. Puede jugarse contra el rival automático o contra la segunda persona.
- Pájaros: prueba individual de J1. Se elige gato o perro y se intenta alcanzar el objetivo de ocho aves antes del límite temporal. Las dos variantes conservan sus mecánicas propias.
El resultado de cada nivel se guarda mediante la API. La pantalla final presenta el resumen del recorrido y permite consultar los rankings, volver a jugar o regresar al menú principal. El rival automático no se registra como jugador en la base.
6. ABM administrativo
El ABM de jugadores permite registrar, listar, buscar, modificar y eliminar jugadores. El listado incluye la cantidad de recorridos distintos registrados por participante.

El ABM de partidas permite consultar, filtrar, ordenar, crear, editar y eliminar registros agrupados por UUID y jugador. Se muestran los minijuegos registrados, la suma administrativa de los puntos disponibles y la suma de los tiempos registrados. Estos totales no constituyen una clasificación competitiva global, pues las unidades y modalidades difieren.

La carga administrativa trabaja con un participante por vez y admite recorridos parciales. Las partidas creadas o editadas desde el ABM afectan los rankings públicos, ya que utilizan la misma tabla de resultados. No es un sistema de verificación antitrampas.

Los formularios utilizan JavaScript y Fetch; PHP responde con JSON y realiza operaciones en MySQL mediante PDO. Las escrituras requieren un token CSRF. El borrado de un jugador elimina sus resultados asociados mediante la relación de la base de datos.
7. Criterios de ranking
- Por juego: mejores marcas históricas por jugador, separadas por modalidad y personaje. Living Contrarreloj ordena por menor tiempo válido; Desafío de puntos, por mayor cantidad de puntos (incluidos los negativos); Pepino, por rondas ganadas. Las competencias contra personas y contra el rival automático se clasifican por separado.
- Pájaros: primero se ordena por mayor cantidad de aves; cuando coincide la cantidad, tiene prioridad el menor tiempo válido asociado a esa marca. Gato y perro se clasifican por separado. Si coinciden cantidad y tiempo, comparten posición. Un resultado sin tiempo válido queda detrás de uno con tiempo válido cuando coinciden las aves.
- General: porcentaje de éxito histórico por jugador real: 100 × (victorias + 0,5 × empates) / (victorias + empates + derrotas). No se suman marcas incompatibles. Los resultados no evaluables se excluyen del denominador. La cantidad y dificultad de los intentos pueden variar.
- Dos jugadores: compara únicamente las competencias compartidas del recorrido actual: victoria = 1, empate = 0,5 y derrota = 0. Las pruebas individuales de J1 no suman para este duelo. La opción aparece cuando corresponde a una sesión de dos participantes.
8. Base de datos
La base activa utiliza dos tablas relacionadas:
Tabla	Contenido
jugadores	ID, nombre, alias, edad y fecha de registro.
resultados_partidas	ID del resultado, UUID del recorrido, ID del jugador, minijuego, modo, personaje, puntos, tiempo en milisegundos, resultado, fecha, tipo de rival y puntos del rival automático.


La relación entre jugadores y resultados es de uno a muchos. El índice único partida_minijuego_jugador permite guardar los distintos niveles con el mismo UUID, pero impide duplicar el mismo nivel para un mismo jugador. El guardado automático de competencias utiliza transacciones y contempla reintentos con el mismo identificador.

Las instalaciones anteriores pueden contener puntajes y recorridos_arcade. Son tablas históricas que no necesita la versión activa. Los resultados antiguos con UUID independientes pueden aparecer como recorridos parciales.
9. Organización del código
TP4-Informatica-general/
├── api/
│   ├── comun.php
│   ├── jugadores.php
│   ├── resultados.php
│   └── ranking_global.php
├── css/estilos.css
├── database/videojuegos_abm.sql
├── js/
│   ├── abm.js
│   └── http.js
├── juego/
│   ├── assets/
│   ├── index.php
│   ├── registro.js
│   ├── sketch.js
│   └── flujo.js
├── ranking/
│   ├── index.html
│   └── sketch.js
├── templates/
├── conexion.php
├── index.php
├── resultados.php
├── README.md
└── MEMORIA_Y_DEFENSA.md
También pueden existir rutas auxiliares de compatibilidad (alta.php, editar.php, eliminar.php) y material de pruebas. Los servicios antiguos de puntajes manuales y recorridos arcade no forman parte del flujo vigente.
10. Verificación y límites
Durante el testeo local se comprobaron la conexión con MySQL, las API, el recorrido individual y de dos personas, el guardado de tres y cinco registros respectivamente con UUID compartido, los rankings, el ABM de jugadores, el listado y agrupación de partidas, y la comunicación Fetch/JSON. Se informó además el funcionamiento de las operaciones administrativas de partidas, los filtros y los botones finales. El desempate por tiempo de Pájaros se verificó visualmente y las pantallas principales siguieron funcionando después de retirar archivos obsoletos.

La ejecución del SQL consolidado en una instalación completamente nueva, la recuperación ante desconexiones, los reintentos de escritura y las validaciones administrativas adicionales no quedaron comprobados de manera independiente en el testeo documentado. El formulario de partidas tampoco garantiza la coherencia conjunta de una competencia humana al editar cada participante por separado.

Se trata de un proyecto académico local: no incluye autenticación de administrador ni validación antitrampas completa. No debe publicarse en Internet sin medidas adicionales de seguridad.
