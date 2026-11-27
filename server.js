const path = require('node:path');
const express = require('express');
const {createDatabase} = require('./src/db');
const {seed, seedIfEmpty} = require('./src/seed');
const {Store} = require('./src/store');
const {createApiRouter} = require('./src/api');
const {ApiError} = require('./src/records');

const root = __dirname;
const databaseFile = process.env.NOVAFIT_DB || path.join(root, 'data', 'novafit.sqlite');
const db = createDatabase(databaseFile);

if (require.main === module && process.argv.includes('--seed')) {
  seed(db, {force: true});
  db.close();
  console.log(`Demo ma'lumotlar bazaga yuklandi: ${databaseFile}`);
  process.exit(0);
}

seedIfEmpty(db);

const store = new Store(db);
const app = express();

app.disable('x-powered-by');
app.use(express.json({limit: '256kb'}));

app.use((req, res, next) => {
  const started = Date.now();
  res.on('finish', () => {
    if (process.env.NODE_ENV !== 'test') {
      console.log(`${req.method} ${req.originalUrl} ${res.statusCode} ${Date.now() - started}ms`);
    }
  });
  next();
});

app.get('/', (req, res) => res.sendFile(path.join(root, 'index.html')));
app.get('/index.html', (req, res) => res.sendFile(path.join(root, 'index.html')));
app.get('/favicon.ico', (req, res) => res.status(204).end());

app.use('/api', createApiRouter(store));

app.use('/api', (req, res) => res.status(404).json({error: 'API topilmadi'}));
app.use((req, res) => res.status(404).send('Sahifa topilmadi'));

app.use((error, req, res, next) => {
  const status = error instanceof ApiError ? error.status : error.status || 500;
  if (status >= 500) console.error(error);
  res.status(status).json({error: status >= 500 ? 'Server xatoligi' : error.message});
});

function start(port = Number(process.env.PORT || 3000)) {
  const server = app.listen(port, () => {
    console.log(`NovaFIT ishga tushdi: http://localhost:${server.address().port}`);
  });

  const shutdown = () => {
    server.close(() => {
      db.close();
      process.exit(0);
    });
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
  return server;
}

if (require.main === module) start();

module.exports = {app, db, store, seed, start};
