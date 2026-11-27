const {randomBytes, randomUUID, scryptSync, timingSafeEqual} = require('node:crypto');
const {definitions} = require('./collections');

class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

function definition(collection) {
  const def = definitions[collection];
  if (!def) throw new ApiError(400, `Noma'lum kolleksiya: ${collection}`);
  return def;
}

function assertValue(value) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new ApiError(400, "Yozuv obyekti bo'lishi kerak");
  }
}

function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const hash = scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function checkPassword(stored, password) {
  if (typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const actual = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

function toColumns(def, value) {
  const columns = {};

  for (const item of def.fields) {
    if (item.name === 'id' || item.type === 'secret') continue;
    if (!Object.prototype.hasOwnProperty.call(value, item.name)) continue;

    const raw = value[item.name];
    if (raw === undefined) continue;
    if (raw === null) {
      columns[item.column] = null;
      continue;
    }

    if (item.type === 'int') {
      const number = Number(String(raw).replace(/[^\d.-]/g, ''));
      columns[item.column] = Number.isFinite(number) ? Math.trunc(number) : 0;
    } else if (item.type === 'json') {
      columns[item.column] = JSON.stringify(raw);
    } else {
      columns[item.column] = String(raw).slice(0, 2000);
    }
  }

  if (def.secret && typeof value.password === 'string' && value.password.trim()) {
    columns.password_hash = hashPassword(value.password.trim());
  }

  return columns;
}

function fromRow(def, row) {
  const value = {};

  for (const item of def.fields) {
    if (item.type === 'secret') continue;
    const raw = row[item.column];
    if (raw === null || raw === undefined) continue;

    if (item.type === 'int') {
      value[item.name] = Number(raw);
    } else if (item.type === 'json') {
      try {
        value[item.name] = JSON.parse(raw);
      } catch {
        value[item.name] = [];
      }
    } else {
      value[item.name] = raw;
    }
  }

  return value;
}

function makeId(def, value) {
  if (typeof value.id === 'string' && value.id.trim()) return value.id.trim().slice(0, 120);
  return `${def.prefix}-${randomUUID().slice(0, 8)}`;
}

function writeRecord(db, def, value) {
  assertValue(value);
  const id = makeId(def, value);
  const columns = toColumns(def, value);
  const names = Object.keys(columns);
  const columnList = names.length ? `, ${names.map((name) => `"${name}"`).join(', ')}` : '';
  const valueList = names.length ? `, ${names.map((name) => `@${name}`).join(', ')}` : '';
  const updates = names.map((name) => `"${name}"=excluded."${name}"`);
  updates.push('updated_at=datetime(\'now\')');

  db.prepare(`
    INSERT INTO "${def.table}" ("id"${columnList}, created_at, updated_at)
    VALUES (@id${valueList}, datetime('now'), datetime('now'))
    ON CONFLICT("id") DO UPDATE SET ${updates.join(', ')}
  `).run({id, ...columns});

  return id;
}

module.exports = {
  ApiError,
  definition,
  assertValue,
  fromRow,
  makeId,
  toColumns,
  writeRecord,
  hashPassword,
  checkPassword,
};
