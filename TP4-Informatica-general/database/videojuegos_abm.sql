-- A Contrarreloj: instalación desde cero o actualización no destructiva.
-- MariaDB de XAMPP (10.11). Se puede ejecutar varias veces.
-- No contiene datos de prueba. Conserva registros y tablas existentes.
CREATE DATABASE IF NOT EXISTS contrareloj_abm CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE contrareloj_abm;

CREATE TABLE IF NOT EXISTS jugadores (
  id_jugador INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre VARCHAR(100) NOT NULL,
  alias VARCHAR(50) NOT NULL,
  edad INT NOT NULL,
  fecha DATE NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
ALTER TABLE jugadores ADD COLUMN IF NOT EXISTS alias VARCHAR(50) NOT NULL DEFAULT '' AFTER nombre;
UPDATE jugadores SET alias=LEFT(nombre,50) WHERE alias='';

-- Se reemplaza la antigua tabla de puntajes manuales por resultados_partidas.
ALTER TABLE IF EXISTS recorridos_arcade
  DROP FOREIGN KEY IF EXISTS arcade_living,
  DROP FOREIGN KEY IF EXISTS arcade_pepino,
  DROP FOREIGN KEY IF EXISTS arcade_pajaros;

CREATE TABLE IF NOT EXISTS resultados_partidas (
  id_resultado INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id_partida CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
  id_jugador INT NOT NULL,
  minijuego TINYINT UNSIGNED NOT NULL,
  modo ENUM('individual','competitivo') NOT NULL,
  personaje ENUM('persona','perro','gato') NULL,
  puntos INT NULL,
  tiempo_ms INT UNSIGNED NULL,
  resultado ENUM('victoria','derrota','empate','finalizado') NOT NULL,
  fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  rival_tipo ENUM('ninguno','humano','cpu') NULL DEFAULT NULL,
  puntos_rival INT NULL DEFAULT NULL,
  UNIQUE KEY partida_minijuego_jugador (id_partida, minijuego, id_jugador),
  KEY ranking (minijuego, modo, puntos, tiempo_ms),
  CONSTRAINT fk_resultados_jugador FOREIGN KEY (id_jugador) REFERENCES jugadores(id_jugador) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Migración desde bases previas donde id_partida era único por jugador y no por minijuego.
ALTER TABLE resultados_partidas
  ADD COLUMN IF NOT EXISTS rival_tipo ENUM('ninguno','humano','cpu') NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS puntos_rival INT NULL DEFAULT NULL,
  ADD UNIQUE KEY IF NOT EXISTS partida_minijuego_jugador (id_partida, minijuego, id_jugador),
  DROP INDEX IF EXISTS partida_jugador;
