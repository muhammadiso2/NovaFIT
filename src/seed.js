const {definitions, seedKeys} = require('./collections');
const seedData = require('./seed-data.json');
const {writeRecord} = require('./records');

const today = () => new Date().toISOString().slice(0, 10);
const yesterday = () => new Date(Date.now() - 86400000).toISOString().slice(0, 10);

function resolveDates(value) {
  const record = {...value};
  if (record.date === '@today') record.date = today();
  if (record.date === '@yesterday') record.date = yesterday();
  return record;
}

function seed(db, {force = false} = {}) {
  const run = db.transaction(() => {
    if (force) {
      for (const def of Object.values(definitions)) db.prepare(`DELETE FROM "${def.table}"`).run();
      db.prepare('DELETE FROM idempotency_keys').run();
    }

    for (const [collection, def] of Object.entries(definitions)) {
      const records = seedData[seedKeys[collection]] || [];
      for (const record of records) writeRecord(db, def, resolveDates(record));
    }

    db.prepare(`INSERT INTO meta (key, value) VALUES ('seeded', '1') ON CONFLICT(key) DO UPDATE SET value='1'`).run();
  });
  run();
}

function seedIfEmpty(db) {
  const row = db.prepare(`SELECT value FROM meta WHERE key = 'seeded'`).get();
  if (!row) seed(db);
}

module.exports = {seed, seedIfEmpty};
