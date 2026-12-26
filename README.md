# Clean results from messy marks

A web app for a coaching institute: teachers upload marks in whatever form they have,
the app works out clean results, and each parent sees only their own child.

Stack: React (Vite) frontend, Node.js + Express backend, PostgreSQL.

## Run it locally

Needs Node 22 or newer and a PostgreSQL database. The tables are created on first start.

```bash
cd client && npm install && npm run build
```

```bash
cd server && npm install && DATABASE_URL=postgres://user:pass@localhost:5432/dbname npm start
```

Open http://localhost:3001, go to "Upload marks", and upload the files in `sample-data/` in order.

```bash
cd server && npm test
```

The tests run the importers on the real files in `sample-data/` and need no database.

## Where things are

| File | What it does |
|---|---|
| `server/src/config.js` | The owner's rules: subjects, maximum marks, Q3 full marks, "out of 40" |
| `server/src/importers.js` | Reads each file as given; for every row decides save, absent, or needs review |
| `server/src/names.js` | Decides whether a teacher's spelling of a name is a student on the list |
| `server/src/save.js` | Writes only real differences to the database and logs each one |
| `server/src/rules.js` | Score per subject, total and rank |
| `server/src/results.js` | Builds the results from the database and keeps them in memory until marks change |
| `server/src/index.js` | The API routes and the one error handler |
| `server/src/schema.sql` | The five tables |
| `client/src/App.jsx` | Staff screen: results, upload, needs review, change log |
| `client/src/ParentPage.jsx` | What a parent sees at `/r/<secret>` |
| `client/src/api.js` | The one place the browser talks to the server |
