const {ApiError, checkPassword, definition, fromRow, writeRecord} = require('./records');
const {collections} = require('./collections');

const toNumber = (value) => Number(String(value ?? '').replace(/[^\d.-]/g, '')) || 0;

const toIsoDate = (value) => {
  const text = String(value ?? '');
  const match = text.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
  return match ? `${match[3]}-${match[2]}-${match[1]}` : text.slice(0, 10);
};

class Store {
  constructor(db) {
    this.db = db;
    this.createTransaction = db.transaction((collection, value, key) => {
      if (typeof key === 'string' && key.trim()) {
        const existing = db.prepare('SELECT record_id FROM idempotency_keys WHERE collection = ? AND key = ?').get(collection, key);
        if (existing && this.get(collection, existing.record_id)) return existing.record_id;
      }

      const def = definition(collection);
      const id = writeRecord(db, def, value);

      if (typeof key === 'string' && key.trim()) {
        db.prepare(`
          INSERT INTO idempotency_keys (collection, key, record_id)
          VALUES (?, ?, ?)
          ON CONFLICT(collection, key) DO UPDATE SET record_id = excluded.record_id, created_at = datetime('now')
        `).run(collection, key, id);
      }

      return id;
    });
  }

  list(collection) {
    const def = definition(collection);
    const rows = this.db.prepare(`SELECT * FROM "${def.table}" ORDER BY rowid ASC`).all();
    return rows.map((row) => ({id: row.id, value: fromRow(def, row)}));
  }

  get(collection, id) {
    const def = definition(collection);
    const row = this.db.prepare(`SELECT * FROM "${def.table}" WHERE id = ?`).get(String(id ?? ''));
    return row ? {id: row.id, value: fromRow(def, row)} : null;
  }

  create(collection, value, key) {
    if (!collections.includes(collection)) throw new ApiError(400, `Noma'lum kolleksiya: ${collection}`);
    return this.createTransaction(collection, value, key);
  }

  replace(collection, id, value) {
    const def = definition(collection);
    const recordId = String(id ?? value?.id ?? '').trim();
    if (!recordId) throw new ApiError(400, 'Yozuv id si kerak');
    writeRecord(this.db, def, {...value, id: recordId});
    return recordId;
  }

  remove(collection, id) {
    const def = definition(collection);
    const recordId = String(id ?? '').trim();
    if (!recordId) throw new ApiError(400, 'Yozuv id si kerak');
    this.db.prepare(`DELETE FROM "${def.table}" WHERE id = ?`).run(recordId);
    return true;
  }

  login(name, password) {
    const staff = this.list('novafit_staff');
    const row = this.db.prepare('SELECT password_hash FROM staff WHERE lower(name) = lower(?)').get(String(name ?? ''));
    if (!row || !checkPassword(row.password_hash, String(password ?? ''))) {
      throw new ApiError(401, 'Login yoki parol noto‘g‘ri');
    }

    const member = staff.find((item) => item.value.name?.toLowerCase() === String(name).toLowerCase());
    const {permissions = [], role, branch} = member.value;
    const isAdmin = role === 'Admin' || role === 'Direktor';
    const allPermissions = [
      'Mijozlarni ko‘rish',
      'Mijoz qo‘shish',
      'To‘lov qo‘shish',
      'Davomat belgilash',
      'Hisobot ko‘rish',
    ];
    return {
      id: member.id,
      name: member.value.name,
      role: isAdmin ? 'Admin' : role,
      branch,
      permissions: isAdmin ? allPermissions : permissions,
    };
  }

  summary() {
    const clients = this.list('novafit_clients').map((item) => item.value);
    const payments = this.list('novafit_payments').map((item) => item.value);
    const attendance = this.list('novafit_attendance').map((item) => item.value);
    const inventory = this.list('novafit_inventory').map((item) => item.value);
    const expenses = this.list('novafit_expenses').map((item) => item.value);
    const sales = this.list('novafit_sales').map((item) => item.value);

    const today = new Date().toISOString().slice(0, 10);
    const month = today.slice(0, 7);
    const sumAmount = (rows) => rows.reduce((total, row) => total + toNumber(row.amount ?? row.totalValue ?? row.total), 0);
    const isToday = (row) => toIsoDate(row.date) === today;

    return {
      generatedAt: new Date().toISOString(),
      clients: {
        total: clients.length,
        active: clients.filter((row) => row.status === 'Faol').length,
        debt: sumAmount(clients.filter((row) => toNumber(row.debt) > 0).map((row) => ({amount: row.debt}))),
      },
      payments: {
        total: sumAmount(payments),
        today: sumAmount(payments.filter(isToday)),
        count: payments.length,
      },
      attendance: {
        total: attendance.length,
        today: attendance.filter(isToday).length,
        late: attendance.filter((row) => row.status === 'Kechikdi').length,
      },
      inventory: {
        items: inventory.length,
        units: inventory.reduce((total, row) => total + toNumber(row.qty), 0),
        lowStock: inventory.filter((row) => toNumber(row.qty) < 10).length,
      },
      expenses: {
        total: sumAmount(expenses),
        month: sumAmount(expenses.filter((row) => toIsoDate(row.date).startsWith(month))),
      },
      sales: {
        total: sumAmount(sales),
        today: sumAmount(sales.filter(isToday)),
        count: sales.length,
      },
      staff: {total: this.list('novafit_staff').length},
    };
  }
}

module.exports = {Store, toNumber, toIsoDate};
