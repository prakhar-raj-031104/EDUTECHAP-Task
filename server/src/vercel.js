// The app as Vercel runs it. The database is prepared once per running copy,
// before that copy answers its first request.
import express from 'express';
import app, { handleError } from './app.js';
import { initDb } from './db.js';

let ready;
const server = express();
server.use((req, res, next) => {
  ready ??= initDb().catch((err) => {
    ready = undefined; // try again on the next request
    throw err;
  });
  ready.then(() => next(), next);
});
server.use(app);
server.use(handleError);

export default server;
