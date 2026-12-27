// Entry point on Vercel: every /api/... request is handled by the Express app.
// The database is prepared once per running copy, before its first request is answered.
import express from 'express';
import app, { handleError } from '../server/src/app.js';
import { initDb } from '../server/src/db.js';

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
