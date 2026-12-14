# A Contrarreloj — Memoria descriptiva y defensa oral

**Universidad Nacional de las Artes (UNA)**  
**Informática Aplicada 1 · TP3 + TP4 · 2026**  
**Profesores:** David Bedoian y Stanko Luburik.  
**Autoría del videojuego original:** Camila Mihalyczo, Ana Robledo y Álvaro Oxley.

## 1. Propuesta

A Contrarreloj es un videojuego arcade realizado en p5.js que reúne tres minijuegos vinculados con el tiempo, la precisión y la rapidez de reacción. El proyecto parte del videojuego desarrollado en el TP3 y lo amplía en el TP4 mediante un sistema de registro de jugadores, almacenamiento de partidas y clasificación de resultados con PHP y MySQL.

La intención fue integrar ambos trabajos en una misma aplicación. En lugar de cargar todos los puntajes manualmente, el videojuego genera sus propios resultados y los envía al servidor. A la vez, el apartado administrativo permite consultar y gestionar la información almacenada mediante un ABM.

## 2. Experiencia de juego

Al comenzar, el usuario selecciona si jugará solo o acompañado y elige jugadores registrados o crea nuevos perfiles. La selección se mantiene durante todo el recorrido. Si participa una sola persona, el sistema incorpora un rival automático en los desafíos competitivos sin registrarlo como un jugador real.

El recorrido está compuesto por tres niveles:

- **Living:** recolectar objetos antes de que termine el tiempo. Tiene una modalidad individual Contrarreloj y otra competitiva, Desafío de puntos.
- **Pepino:** prueba de memoria y precisión en la que se realizan cortes durante cinco rondas, comparando los resultados de los participantes.
- **Pájaros:** prueba individual en la que se elige gato o perro para capturar aves. Las dos variantes mantienen sus mecánicas originales.

Se puede continuar al siguiente nivel aunque se pierda el anterior. Los minijuegos individuales son realizados por el primer jugador, incluso cuando el recorrido se inicia con dos participantes. Una vez finalizado, se muestra el resumen de resultados y las opciones de ranking. También es posible volver a jugar o regresar al menú principal.

## 3. Integración del TP3 y el TP4

El TP4 desarrolla un ABM de dos entidades relacionadas con el videojuego: jugadores y resultados de partidas. Las operaciones de alta, baja, modificación y listado se realizan mediante formularios y una interfaz administrativa.

La integración utiliza JavaScript para interceptar los formularios y enviar solicitudes Fetch a servicios PHP, sin necesidad de recargar toda la página después de cada operación. PHP se conecta a la base de datos mediante PDO, valida los datos y utiliza consultas preparadas. Luego devuelve una respuesta en formato JSON, que JavaScript interpreta para actualizar la interfaz o informar un error.

El videojuego también utiliza esta comunicación: cuando finaliza un minijuego, se envía el resultado a la API y se informa si el servidor confirmó el guardado. La organización mediante módulos y templates permite reutilizar funciones, estilos, cabecera, navegación y pie de página.

## 4. Organización de la base de datos

La base de datos `contrareloj_abm` contiene dos tablas activas: `jugadores` y `resultados_partidas`. La primera almacena el nombre, alias, edad y fecha de registro de cada participante; la segunda almacena los datos de cada resultado: UUID del recorrido, jugador, minijuego, modalidad, personaje, puntos, tiempo, resultado, fecha y datos del rival.

Existe una relación de uno a muchos: un jugador puede participar en múltiples recorridos. En la versión consolidada se utiliza un UUID compartido por los tres minijuegos. La combinación única de `id_partida`, `minijuego` e `id_jugador` permite guardar varias etapas de un mismo recorrido sin duplicar el resultado de una misma etapa para ese jugador.

En una partida individual completa se registran tres resultados. En un recorrido de dos participantes que compiten en Living y Pepino se registran cinco: dos de Living, dos de Pepino y uno de Pájaros. El ABM agrupa estos resultados por UUID y participante.

Los totales de puntos y tiempos que aparecen en el ABM sirven para consultar los registros administrativos. No son el criterio utilizado para el ranking general del videojuego.

## 5. Rankings y visualización

Los datos de los rankings se obtienen desde PHP y se representan mediante barras animadas en p5.js. Se ofrecen tres formas de consulta:

- **Ranking por juego:** muestra la mejor marca de cada jugador según las reglas de cada minijuego. En Contrarreloj se prioriza el menor tiempo válido; en las competencias de Living, el mayor puntaje; y en Pepino, la mayor cantidad de rondas ganadas. Se separan las competencias contra personas de las realizadas contra un rival automático. En Pájaros se mantiene la separación entre gato y perro y se ordena primero por cantidad de aves; cuando hay igualdad, se desempata por el menor tiempo válido de esa marca.
- **Ranking general:** se calcula un porcentaje histórico de éxito considerando victorias, empates y derrotas. Una victoria vale un punto, un empate medio punto y una derrota cero. Se divide el resultado por la cantidad de intentos evaluables y se multiplica por cien. No se suman segundos, puntos, rondas y aves como si fueran una misma unidad.
- **Ranking de los dos jugadores:** compara exclusivamente las competencias compartidas por los participantes del recorrido actual. No incluye las pruebas individuales para evitar una ventaja adicional del primer jugador.

Las posiciones empatadas se comparten cuando coinciden los criterios de clasificación. El porcentaje histórico es un indicador descriptivo: no garantiza que todos hayan participado en la misma cantidad de pruebas o con la misma dificultad.

## 6. Consolidación y mejoras finales

Se conservó la integración desarrollada en conjunto, incluyendo las modificaciones de Álvaro: agrupación de resultados por recorrido, ABM de partidas, módulo compartido para solicitudes HTTP y transiciones entre los tres niveles.

Durante la revisión se adaptó el índice de la base local a la nueva estructura, se retiraron las solicitudes de imágenes inexistentes para los personajes dibujados mediante p5.js y se corrigió el criterio de desempate de Pájaros. También se modificó el archivo SQL de instalación para evitar el borrado de tablas históricas y se retiraron del proyecto activo archivos del antiguo sistema de puntajes y recorridos arcade, conservando los datos previos en la base local.

El sistema dispone de validaciones de campos y resultados en PHP. Como mejora adicional se planteó reutilizar las validaciones del guardado automático en el ABM manual, especialmente para resultados individuales y competencias contra el rival automático. La verificación de esta última modificación no quedó documentada como completada.

## 7. Verificación del funcionamiento

Se realizaron pruebas locales en XAMPP y se revisaron las solicitudes mediante las herramientas de desarrollo del navegador y los registros almacenados en phpMyAdmin.

| Prueba | Resultado observado |
|---|---|
| Conexión PHP/MySQL y API | Respuestas JSON y solicitudes exitosas. |
| Registro, modificación y eliminación de jugadores | Operaciones verificadas en la interfaz y en MySQL. |
| Partida individual | Tres resultados guardados con el mismo UUID. |
| Partida de dos jugadores | Cinco resultados guardados con el mismo UUID. |
| Rankings | Clasificaciones visibles y cálculos coherentes con los resultados probados. |
| Desempate de Pájaros | Orden por menor tiempo confirmado visualmente cuando coinciden las aves. |
| ABM de partidas | Listado y agrupación verificados; operaciones manuales y filtros informados como funcionales. |
| Recursos y navegación | Carga de recursos y botones finales funcionales en las pruebas realizadas. |

La instalación nueva con el SQL consolidado, las pruebas ante desconexiones y reintentos de guardado y las validaciones administrativas adicionales no se verificaron de manera independiente en el registro del testeo. El ABM permite intervenir sobre resultados que alimentan los rankings; no cuenta con autenticación administrativa ni con un mecanismo antitrampas completo. El proyecto está destinado a un entorno académico local.

---

## Guion breve para la defensa oral

### 1. Presentación del proyecto

Nuestro proyecto se llama A Contrarreloj. Es un videojuego que hicimos en p5.js para el TP3 y que después integramos con el TP4. El juego tiene tres niveles y la idea del último trabajo fue que los resultados no quedaran solamente en JavaScript, sino que se guardaran en una base de datos y pudieran consultarse y administrarse.

### 2. Mostrar el juego

Al comenzar elegimos uno o dos jugadores. Podemos seleccionar uno que ya esté registrado o crear uno nuevo. Si jugamos solos, el sistema incorpora un rival automático cuando el minijuego es competitivo. Los tres niveles se recorren de forma consecutiva y podemos avanzar aunque perdamos alguno. Al finalizar se muestra el resumen de la partida y los rankings.

### 3. Explicar PHP, Fetch y MySQL

Cuando termina un nivel, JavaScript envía los resultados mediante Fetch a un archivo PHP. PHP valida la información, utiliza PDO para conectarse a MySQL y guarda los registros. Después responde en JSON. De esa manera podemos confirmar si los datos se guardaron y mostrar los resultados sin depender de recargar toda la página.

Podemos mostrar la pestaña Network del navegador: una solicitud de guardado exitosa devuelve HTTP 201 y una consulta exitosa devuelve HTTP 200.

### 4. Mostrar la base de datos y el ABM

Tenemos una tabla de jugadores y otra de resultados, relacionadas por el ID del jugador. Una de las modificaciones importantes fue usar un mismo UUID durante los tres niveles. Así podemos identificar qué resultados pertenecen a un mismo recorrido. El índice único incluye también el minijuego y el jugador para evitar duplicar una etapa.

Desde el ABM podemos crear, consultar, editar y eliminar jugadores y partidas. Los formularios utilizan el mismo esquema de comunicación con PHP y las tablas se actualizan a partir de las respuestas JSON. Para la demostración conviene usar un registro de prueba sin afectar los resultados de otros participantes.

### 5. Mostrar los rankings

Hay un ranking por juego, uno general y una comparación de los dos participantes del recorrido. Como cada minijuego mide cosas diferentes, no sumamos todas las unidades para decidir quién es mejor. El ranking general utiliza el porcentaje de resultados favorables; los rankings por juego utilizan la marca correspondiente y, en Pájaros, se desempata por tiempo. La comparación entre dos personas solo cuenta las competencias que jugaron ambos.

### 6. Cierre

Lo principal del TP fue conectar el videojuego con una base relacional y lograr que los datos se puedan guardar, consultar y administrar de forma dinámica. La versión final mantiene las mecánicas del TP3 y las integra con el ABM, el guardado por recorrido y las visualizaciones de p5.js.
