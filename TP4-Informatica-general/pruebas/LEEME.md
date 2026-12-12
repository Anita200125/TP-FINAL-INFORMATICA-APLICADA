# Pruebas automatizadas de esta entrega

- `node pruebas/flujo.test.cjs`: ejecuta las funciones reales de transición con un entorno p5/DOM simulado. Comprueba Living competitivo, Contrarreloj con derrota y victoria, continuación tras perder Pepino y llegada a la pantalla final de Pájaros.
- `node pruebas/ranking.test.cjs`: ejecuta el cálculo real de `api/ranking_global.php` con registros simulados en lugar de una conexión a MySQL. Comprueba mejores marcas, puntos negativos, empates, separación de rivales, registros antiguos ambiguos y porcentaje general.
- Se revisó sintaxis de todos los PHP con `php -l` y de todos los JS con `node --check`.

Estas pruebas no insertan registros en la base de datos ni necesitan recursos multimedia. Node y PHP CLI solo se necesitan si se desea repetir las pruebas; no son requisitos adicionales para jugar desde XAMPP. No sustituyen una prueba real con MariaDB/PDO MySQL, navegador y recursos originales. En el entorno de preparación no estaba disponible MariaDB ni el driver PDO MySQL.
