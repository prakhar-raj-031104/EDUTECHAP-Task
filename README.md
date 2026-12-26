# Clean results from messy marks

A web app for a coaching institute: teachers upload marks in whatever form they have,
the app works out clean results, and each parent sees only their own child.

Stack: React (Vite) frontend, Node.js + Express backend, PostgreSQL.

## Run it locally

```bash
cd client && npm install && npm run build
```

```bash
cd server && npm install && DATABASE_URL=postgres://user:pass@localhost:5432/dbname npm start
```

Open http://localhost:3001, go to "Upload marks", and upload the files in `sample-data/` in order.

## Where things are

| File | What it does |
|---|---|
| `server/src/schema.sql` | The five tables |
| `server/src/importers.js` | Reads each teacher's file; decides import, absent, or needs review |
| `server/src/names.js` | Matches messy names to the student list |
| `server/src/save.js` | Writes to the database without doubling; logs every change |
| `server/src/results.js` | The owner's rules: Q3 full marks, Chemistry out of 40, rank |
| `server/src/index.js` | The API routes |
| `client/src/App.jsx` | Staff screen: results, upload, needs review, change log |
| `client/src/ParentPage.jsx` | What a parent sees at `/r/<secret>` |
