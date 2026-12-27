# Clean results from messy marks

A web app for a coaching institute: teachers upload marks in whatever form they have,
the app works out clean results, and each parent sees only their own child.

Stack: React (Vite) frontend, Node.js + Express backend, PostgreSQL.

## Run it locally

Needs Node 22 or newer and a PostgreSQL database. The tables are created on first start.
Copy `server/.env.example` and set the two values in your shell (never commit them).

```bash
cd client && npm install && npm run build
```

```bash
cd server && npm install && DATABASE_URL=... SESSION_SECRET=... npm start
```

Create the logins. The script asks for a password and stores only its hash:

```bash
cd server && DATABASE_URL=... node scripts/add-user.js owner "Owner" owner
```

```bash
cd server && DATABASE_URL=... node scripts/add-user.js physics "Physics sir" teacher physics
```

Open http://localhost:3001, log in as the owner and upload the files in `sample-data/`.

## Tests

```bash
cd server && TEST_DATABASE_URL=postgres://user:pass@localhost:5432/a_test_database npm test
```

The importer tests run on the real files in `sample-data/` and need no database. The storage
tests (no doubling, no lost edits, hand-entered marks survive a re-upload) empty the tables of
`TEST_DATABASE_URL`, so point it at a throwaway database. Without it they are skipped.

## Where things are

| File | What it does |
|---|---|
| `server/src/config.js` | The owner's rules: subjects, maximum marks, Q3 full marks, "out of 40" |
| `server/src/importers.js` | Reads each file as given; for every row decides save, absent, or needs review |
| `server/src/names.js` | Decides whether a teacher's spelling of a name is a student on the list |
| `server/src/save.js` | The only place marks are changed: uploads, on-screen edits, the change log |
| `server/src/rules.js` | Score per subject, total, rank, and the check on typed-in marks |
| `server/src/results.js` | Builds the results from the database; parents get a copy at most 5 seconds old |
| `server/src/auth.js` | Staff sessions and who may change what |
| `server/src/app.js` | The API routes and the one error handler |
| `server/src/index.js` | Starts the app as an ordinary server and serves the built React app |
| `server/src/vercel.js`, `api/index.js`, `vercel.json` | How the same app runs on Vercel |
| `server/src/schema.sql` | The tables |
| `client/src/App.jsx` | Staff screen: results, upload, needs review, change log |
| `client/src/ResultsTable.jsx` | The results table: search, batch filter, click a mark to edit, copy a parent link |
| `client/src/EditScore.jsx` | The form for correcting one student's marks |
| `server/src/register.js` | Reads a register photo with an AI model and checks which entries are safe to suggest |
| `client/src/RegisterEntry.jsx` | Typing in a whole class from a paper register, with the photo alongside |
| `client/src/ParentPage.jsx` | What a parent sees at `/r/<secret>` |
| `client/src/api.js` | The one place the browser talks to the server |
