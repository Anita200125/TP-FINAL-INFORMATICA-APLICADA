# Suite de Pruebas — A Contrarreloj (Playwright + MariaDB)

Esta carpeta contiene las pruebas automatizadas para verificar el registro de puntos y resultados del videojuego contra MariaDB (`contrareloj_abm`), tanto a nivel de API/transacciones como en navegador real con Chromium.

## Estructura

- `api/jugadores-api.spec.js`: consultas, filtros `?buscar=`, validaciones `422`, CSRF `403`, CRUD y `cantidad_partidas` en MariaDB.
- `api/resultados-validacion.spec.js`: reglas de validación por minijuego, puntajes negativos, rival CPU vs humano, CSRF y protocolo HTTP, verificando cada fila en MariaDB.
- `api/idempotencia-integridad.spec.js`: reintentos idempotentes por UUID, agrupación de los 3 minijuegos bajo el mismo `id_partida`, conflicto `409`, rollback transaccional, concurrencia con `FOR UPDATE` y `ON DELETE CASCADE`.
- `api/ranking-mariadb.spec.js`: consistencia entre `resultados_partidas`, el listado ABM agrupado (`?abm=1`) y `api/ranking_global.php`, además de CRUD agrupado.
- `e2e/navegacion-y-recursos.spec.js`: verificación de enlaces del navbar (`200 OK`), apertura por `?accion=alta`, errores JS/HTTP y los 13 assets multimedia.
- `e2e/abm-ui.spec.js`: renderizado de tablas, validación de modales, alta, edición, filtros, ordenamiento, enlace `Ver partidas` y baja en `index.php` y `resultados.php`.
- `e2e/juego-ui-y-controles.spec.js`: validaciones de `#entrada`, tamaño/dibujo del `<canvas>`, controles `M`/`P` y transición gradual hacia la tabla de récords.
- `e2e/flujo-juego-mariadb.spec.js`: flujos completos en Chromium (1 jugador con alta inline, 2 jugadores con comparación de pareja, corte de red con reintento y verificación en MariaDB + ABM).
- `e2e/ranking-ui.spec.js`: renderizado de `ranking/index.html` standalone y embebido (`?embed=1`), filtros por minijuego y coincidencia entre datos del `<canvas>` y MariaDB.
- `helpers/db.js` y `helpers/api.js`: acceso directo a MariaDB (`mysql2/promise`) y cliente HTTP con manejo de sesión y CSRF.

## Requisitos previos

1. Node.js 18 o superior.
2. Apache + PHP + MariaDB activos (por ejemplo desde XAMPP).
3. Base de datos `contrareloj_abm` creada e importada con `../database/videojuegos_abm.sql`.

## Instalación

```bash
cd tests
npm install
npx playwright install chromium
cp .env.example .env
```

Editá `tests/.env` si tu URL local o credenciales de MariaDB difieren de los valores por defecto (`http://localhost/TP4-Informatica-general/`, `127.0.0.1`, `contrareloj_abm`, `root`, contraseña vacía).

## Comandos de ejecución

- Ejecutar toda la suite (API + E2E):
  ```bash
  npm test
  ```
- Ejecutar solo las pruebas de API y verificación directa en MariaDB:
  ```bash
  npm run test:api
  ```
- Ejecutar solo las pruebas E2E en navegador:
  ```bash
  npm run test:e2e
  ```
- Ejecutar E2E viendo la ventana del navegador:
  ```bash
  npm run test:headed
  ```
- Ver el reporte HTML tras la ejecución:
  ```bash
  npm run report
  ```

## Limpieza automática de datos

Todos los jugadores creados por esta suite utilizan el prefijo `PW_TEST_` y se eliminan automáticamente al finalizar cada bloque o caso de prueba (`DELETE FROM jugadores WHERE id_jugador IN (...)`), aprovechando `ON DELETE CASCADE` para borrar sus registros asociados sin afectar los datos existentes en la base.
