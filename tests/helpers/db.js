// Helper de acceso directo a MariaDB para auditar filas reales y limpiar datos de prueba.
const path = require('node:path');
const mysql = require('mysql2/promise');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

let pool = null;

function obtenerPool() {
    if (!pool) {
        pool = mysql.createPool({
            host: process.env.DB_HOST || '127.0.0.1',
            port: Number(process.env.DB_PORT || 3306),
            database: process.env.DB_NAME || 'contrareloj_abm',
            user: process.env.DB_USER || 'root',
            password: process.env.DB_PASS ?? '',
            waitForConnections: true,
            connectionLimit: 5,
        });
    }
    return pool;
}

async function cerrarPool() {
    if (pool) {
        await pool.end();
        pool = null;
    }
}

// Verifica conectividad, que existan las tablas requeridas y que puntajes haya sido reemplazada.
async function verificarEsquema() {
    const db = obtenerPool();
    const nombreDb = process.env.DB_NAME || 'contrareloj_abm';

    const [tablas] = await db.query(
        'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ? AND TABLE_NAME IN (?, ?, ?)',
        [nombreDb, 'jugadores', 'resultados_partidas', 'puntajes']
    );
    const nombres = tablas.map(t => t.TABLE_NAME);
    if (!nombres.includes('jugadores') || !nombres.includes('resultados_partidas')) {
        throw new Error(`Faltan tablas en ${nombreDb}. Importá database/videojuegos_abm.sql antes de correr las pruebas.`);
    }
    if (nombres.includes('puntajes')) {
        throw new Error('La tabla obsoleta puntajes todavía existe en la base de datos.');
    }

    const [columnas] = await db.query(
        'SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ? AND COLUMN_NAME IN (?, ?)',
        [nombreDb, 'resultados_partidas', 'rival_tipo', 'puntos_rival']
    );
    if (columnas.length !== 2) {
        throw new Error('La tabla resultados_partidas no tiene rival_tipo o puntos_rival. Ejecutá database/videojuegos_abm.sql.');
    }
}

async function obtenerJugadorPorId(idJugador) {
    const [filas] = await obtenerPool().query(
        'SELECT * FROM jugadores WHERE id_jugador = ?',
        [idJugador]
    );
    return filas[0] || null;
}

async function obtenerResultadosPorPartida(idPartida) {
    const [filas] = await obtenerPool().query(
        'SELECT * FROM resultados_partidas WHERE id_partida = ? ORDER BY id_jugador ASC',
        [idPartida]
    );
    return filas;
}

async function obtenerResultadosPorJugador(idJugador) {
    const [filas] = await obtenerPool().query(
        'SELECT * FROM resultados_partidas WHERE id_jugador = ? ORDER BY id_resultado ASC',
        [idJugador]
    );
    return filas;
}

async function contarResultadosPorJugador(idJugador) {
    const [filas] = await obtenerPool().query(
        'SELECT COUNT(*) AS total FROM resultados_partidas WHERE id_jugador = ?',
        [idJugador]
    );
    return Number(filas[0].total);
}

// Elimina los jugadores creados por el test; ON DELETE CASCADE limpia sus puntajes y partidas.
async function limpiarJugadoresDePrueba(ids) {
    const idsValidos = [...new Set(ids)].filter(id => Number.isInteger(id) && id > 0);
    if (!idsValidos.length) {
        return;
    }
    const marcadores = idsValidos.map(() => '?').join(', ');
    await obtenerPool().query(
        `DELETE FROM jugadores WHERE id_jugador IN (${marcadores})`,
        idsValidos
    );
}

module.exports = {
    obtenerPool,
    cerrarPool,
    verificarEsquema,
    obtenerJugadorPorId,
    obtenerResultadosPorPartida,
    obtenerResultadosPorJugador,
    contarResultadosPorJugador,
    limpiarJugadoresDePrueba,
};
