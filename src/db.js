const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const {definitions} = require('./collections');

function createDatabase(filename) {
  if (filename !== ':memory:') fs.mkdirSync(path.dirname(filename), {recursive: true});

  const db = new Database(filename);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');

  for (const def of Object.values(definitions)) {
    const columns = def.fields
      .filter((item) => item.name !== 'id' && item.type !== 'secret')
      .map((item) => {
        const type = item.type === 'int' ? 'INTEGER' : 'TEXT';
        return `"${item.column}" ${type}`;
      });

    if (def.secret) columns.push('"password_hash" TEXT');

    db.exec(`
      CREATE TABLE IF NOT EXISTS "${def.table}" (
        "id" TEXT PRIMARY KEY,
        ${columns.join(',\n        ')},
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      )
    `);
  }

  db.exec(`
    CREATE TABLE IF NOT EXISTS idempotency_keys (
      collection TEXT NOT NULL,
      key TEXT NOT NULL,
      record_id TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (collection, key)
    )
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS meta (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    )
  `);

  return db;
}

module.exports = {createDatabase};
