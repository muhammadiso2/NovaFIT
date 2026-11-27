const {test, before, after} = require('node:test');
const assert = require('node:assert/strict');

process.env.NODE_ENV = 'test';
process.env.NOVAFIT_DB = ':memory:';

const {app, db} = require('../server');

let server;
let base;

const request = async (path, options = {}) => {
  const response = await fetch(`${base}${path}`, {
    ...options,
    headers: {'content-type': 'application/json', ...(options.headers || {})},
  });
  const text = await response.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = text;
  }
  return {status: response.status, body};
};

const action = (name, args) => request('/api/actions', {
  method: 'POST',
  body: JSON.stringify({action: name, args}),
});

before(async () => {
  server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });
  base = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  db.close();
});

test('health va asosiy sahifa ishlaydi', async () => {
  const health = await request('/api/health');
  assert.equal(health.status, 200);
  assert.equal(health.body.ok, true);
  assert.equal(health.body.collections.length, 7);

  const page = await request('/');
  assert.equal(page.status, 200);
  assert.match(page.body, /NovaFIT/);
});

test('seed ma lumotlari bazadan o qiladi', async () => {
  const response = await action('records.list', {collection: 'novafit_clients'});
  assert.equal(response.status, 200);
  assert.equal(response.body.data.records.length, 6);
  assert.equal(response.body.data.records[0].value.name, 'Azizbek Karimov');
});

test('yaratish, yangilash va ochirish', async () => {
  const created = await action('records.create', {
    collection: 'novafit_clients',
    value: {name: 'Test Mijoz', phone: '+998 90 000-00-00', status: 'Faol', qty: 3},
    idempotency_key: 'test-client-1',
  });
  assert.equal(created.status, 200);
  const id = created.body.data.id;
  assert.ok(id);

  const repeated = await action('records.create', {
    collection: 'novafit_clients',
    value: {name: 'Test Mijoz'},
    idempotency_key: 'test-client-1',
  });
  assert.equal(repeated.body.data.id, id);

  const updated = await action('records.replace', {
    collection: 'novafit_clients',
    id,
    value: {id, name: 'Yangilangan Mijoz', status: 'Qarz', debt: '100 000 so‘m'},
  });
  assert.equal(updated.body.data.id, id);

  const record = await request(`/api/records/novafit_clients/${id}`);
  assert.equal(record.body.data.value.name, 'Yangilangan Mijoz');
  assert.equal(record.body.data.value.debt, '100 000 so‘m');

  const removed = await action('records.delete', {collection: 'novafit_clients', id});
  assert.equal(removed.body.data, true);

  const missing = await request(`/api/records/novafit_clients/${id}`);
  assert.equal(missing.status, 404);
});

test('REST endpointlari ishlaydi', async () => {
  const created = await request('/api/records/novafit_expenses', {
    method: 'POST',
    body: JSON.stringify({cat: 'Test', desc: 'Tozalash', amount: '50 000 so‘m', date: '01.12.2025'}),
  });
  assert.equal(created.status, 201);
  const id = created.body.data.id;

  const filtered = await request('/api/records/novafit_expenses?desc=Tozalash');
  assert.ok(filtered.body.data.some((item) => item.id === id));

  const changed = await request(`/api/records/novafit_expenses/${id}`, {
    method: 'PUT',
    body: JSON.stringify({id, cat: 'Test', desc: 'Yangilandi', amount: '60 000 so‘m', date: '01.12.2025'}),
  });
  assert.equal(changed.status, 200);

  const deleted = await request(`/api/records/novafit_expenses/${id}`, {method: 'DELETE'});
  assert.equal(deleted.body.data, true);
});

test('xulosalar hisoblanadi', async () => {
  const summary = await request('/api/summary');
  assert.equal(summary.status, 200);
  assert.equal(summary.body.clients.total, 6);
  assert.equal(summary.body.inventory.units, 98);
  assert.ok(summary.body.payments.total > 0);
});

test('xodim paroli bilan login qiladi', async () => {
  const created = await action('records.create', {
    collection: 'novafit_staff',
    value: {name: 'Test Admin', role: 'Admin', branch: 'Chilonzor', password: 'secret123', permissions: ['Mijozlarni ko‘rish']},
  });
  const id = created.body.data.id;

  const success = await request('/api/login', {
    method: 'POST',
    body: JSON.stringify({name: 'Test Admin', password: 'secret123'}),
  });
  assert.equal(success.status, 200);
  assert.equal(success.body.role, 'Admin');
  assert.equal(success.body.id, id);
  assert.equal(success.body.permissions.length, 5);

  const failed = await request('/api/login', {
    method: 'POST',
    body: JSON.stringify({name: 'Test Admin', password: 'wrong'}),
  });
  assert.equal(failed.status, 401);
});

test('notog ri so rovlar rad etiladi', async () => {
  const unknownCollection = await action('records.list', {collection: 'unknown'});
  assert.equal(unknownCollection.status, 400);

  const unknownAction = await action('records.drop', {collection: 'novafit_clients'});
  assert.equal(unknownAction.status, 400);

  const invalidBody = await request('/api/actions', {
    method: 'POST',
    body: JSON.stringify({action: 'records.create', args: {collection: 'novafit_clients', value: 'x'}}),
  });
  assert.equal(invalidBody.status, 400);
});
