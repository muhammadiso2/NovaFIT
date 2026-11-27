const express = require('express');
const {ApiError, assertValue} = require('./records');
const {collections} = require('./collections');

const wrap = (handler) => (req, res, next) => {
  try {
    handler(req, res);
  } catch (error) {
    next(error);
  }
};

function ensureCollection(collection) {
  if (!collections.includes(collection)) throw new ApiError(400, `Noma'lum kolleksiya: ${collection}`);
  return collection;
}

function createApiRouter(store) {
  const router = express.Router();

  router.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  router.get('/health', (req, res) => res.json({
    ok: true,
    service: 'novafit-api',
    collections,
    time: new Date().toISOString(),
  }));

  router.get('/summary', (req, res) => res.json(store.summary()));

  router.post('/login', wrap((req, res) => {
    const {name, password} = req.body || {};
    res.json(store.login(name, password));
  }));

  router.post('/actions', wrap((req, res) => {
    const body = req.body || {};
    const action = body.action;
    const args = body.args && typeof body.args === 'object' && !Array.isArray(body.args) ? body.args : {};

    if (typeof action !== 'string') throw new ApiError(400, 'action nomi kerak');

    switch (action) {
      case 'records.list': {
        const records = store.list(ensureCollection(args.collection)).map(({id, value}) => ({id, value}));
        return res.json({data: {records}});
      }
      case 'records.get': {
        const record = store.get(ensureCollection(args.collection), args.id);
        return res.json({data: record});
      }
      case 'records.create': {
        assertValue(args.value);
        const id = store.create(ensureCollection(args.collection), args.value, args.idempotency_key);
        return res.json({data: {id}});
      }
      case 'records.replace':
      case 'records.put': {
        assertValue(args.value);
        const id = store.replace(ensureCollection(args.collection), args.id, args.value);
        return res.json({data: {id}});
      }
      case 'records.delete':
      case 'records.remove': {
        ensureCollection(args.collection);
        return res.json({data: store.remove(args.collection, args.id)});
      }
      default:
        throw new ApiError(400, `Noma'lum action: ${action}`);
    }
  }));

  router.get('/records/:collection', wrap((req, res) => {
    const collection = ensureCollection(req.params.collection);
    let records = store.list(collection);

    for (const [key, value] of Object.entries(req.query)) {
      if (typeof value !== 'string' || !value) continue;
      records = records.filter(({value: record}) => String(record[key] ?? '').toLowerCase().includes(value.toLowerCase()));
    }

    res.json({data: records});
  }));

  router.get('/records/:collection/:id', wrap((req, res) => {
    ensureCollection(req.params.collection);
    const record = store.get(req.params.collection, req.params.id);
    if (!record) throw new ApiError(404, 'Yozuv topilmadi');
    res.json({data: record});
  }));

  router.post('/records/:collection', wrap((req, res) => {
    const collection = ensureCollection(req.params.collection);
    const value = req.body?.value ?? req.body;
    assertValue(value);
    const id = store.create(collection, value, req.body?.idempotency_key);
    res.status(201).json({data: {id}});
  }));

  router.put('/records/:collection/:id', wrap((req, res) => {
    const collection = ensureCollection(req.params.collection);
    const value = req.body?.value ?? req.body;
    assertValue(value);
    const id = store.replace(collection, req.params.id, value);
    res.json({data: {id}});
  }));

  router.delete('/records/:collection/:id', wrap((req, res) => {
    const collection = ensureCollection(req.params.collection);
    res.json({data: store.remove(collection, req.params.id)});
  }));

  return router;
}

module.exports = {createApiRouter};
