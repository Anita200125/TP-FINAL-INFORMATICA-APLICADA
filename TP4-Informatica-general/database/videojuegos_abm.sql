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

CREATE TABLE IF NOT EXISTS puntajes (
  id_puntaje INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id_jugador INT NOT NULL,
  personaje ENUM('perro','gato','persona') NOT NULL DEFAULT 'persona',
  puntaje_juego_1 INT NOT NULL DEFAULT 0,
  puntaje_juego_2 INT NOT NULL DEFAULT 0,
  puntaje_juego_3 INT NOT NULL DEFAULT 0,
  total INT NOT NULL,
  fecha DATE NOT NULL,
  KEY fk_puntajes_jugador (id_jugador),
  CONSTRAINT fk_puntajes_jugador FOREIGN KEY (id_jugador) REFERENCES jugadores(id_jugador) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
ALTER TABLE puntajes ADD COLUMN IF NOT EXISTS personaje ENUM('perro','gato','persona') NOT NULL DEFAULT 'persona' AFTER id_jugador;
-- Ampliación: no modifica los puntajes manuales existentes.
USE contrareloj_abm;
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
  UNIQUE KEY partida_jugador (id_partida,id_jugador),
  KEY ranking (minijuego,modo,puntos,tiempo_ms),
  CONSTRAINT fk_resultados_jugador FOREIGN KEY (id_jugador) REFERENCES jugadores(id_jugador) ON DELETE CASCADE ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- MariaDB (XAMPP). No elimina ni reemplaza registros existentes.
USE contrareloj_abm;
ALTER TABLE resultados_partidas
  ADD COLUMN IF NOT EXISTS rival_tipo ENUM('ninguno','humano','cpu') NULL DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS puntos_rival INT NULL DEFAULT NULL;

-- Archivo histórico del antiguo sistema de puntaje acumulado. No se usa en los rankings públicos.
-- Agrega el ranking general sin modificar las tablas ni los datos anteriores.
USE contrareloj_abm;
CREATE TABLE IF NOT EXISTS recorridos_arcade (
  id_living CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
  id_pepino CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  id_pajaros CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
  id_jugador INT NOT NULL,
  total INT UNSIGNED NOT NULL,
  fecha DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ranking_arcade (total, fecha),
  CONSTRAINT arcade_living FOREIGN KEY (id_living,id_jugador) REFERENCES resultados_partidas(id_partida,id_jugador) ON DELETE CASCADE,
  CONSTRAINT arcade_pepino FOREIGN KEY (id_pepino,id_jugador) REFERENCES resultados_partidas(id_partida,id_jugador) ON DELETE CASCADE,
  CONSTRAINT arcade_pajaros FOREIGN KEY (id_pajaros,id_jugador) REFERENCES resultados_partidas(id_partida,id_jugador) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
