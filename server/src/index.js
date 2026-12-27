// Runs the app as an ordinary server (local use, or any host that runs Node directly).
// On Vercel the app is started by /api/index.js instead and the static files come from the CDN.
import path from 'node:path';
import express from 'express';
import app, { handleError } from './app.js';
import { initDb } from './db.js';

const dist = path.resolve(import.meta.dirname, '../../client/dist');
app.use(express.static(dist));
app.get('*', (req, res) => res.sendFile(path.join(dist, 'index.html')));
app.use(handleError);

const port = process.env.PORT || 3001;
initDb()
  .then(() => app.listen(port, () => console.log(`Listening on port ${port}`)))
  .catch((err) => {
    console.error('Could not start:', err.message);
    process.exit(1);
  });
