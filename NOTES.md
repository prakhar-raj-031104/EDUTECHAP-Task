# Notes

## What works and what doesn't

Works (checked by automated tests and by using the app locally):
- `students.csv`, `physics_marks.xlsx` and both Chemistry files upload exactly as given.
- Totals are calculated by the app; the teacher's total is only a cross-check (it caught 3 wrong totals in Physics, 2 in Chemistry).
- Physics Q3 gives full marks to everyone who wrote; Chemistry is shown out of 40; absent shows "Absent", never zero.
- Uploading a file again doubles nothing. The corrected Chemistry file changes only the marks that differ and removes nobody.
- Owner and teacher logins; a teacher can change only their own subject.
- Marks can be corrected on screen. If two people edit the same marks, the second save is refused and nothing is overwritten.
- A mark entered by hand is never overwritten by a file uploaded later.
- A change log shows who changed what, with old and new value.
- Each parent has a private link (no password) that shows only their child and the current marks.

Doesn't:
- The Maths register photo: on the "Maths register" page the teacher chooses the photo and the app can read the marks from it with an AI vision model (Google Gemini, free tier). It only fills in entries that are clear, on the student list, written once and within 0 to 40; the rest stay empty with the reason shown and are listed under "Needs review" for the teacher, and nothing is saved until the teacher has checked the boxes against the photo. This needs a `GEMINI_API_KEY` on the host. On the live site it read the given register photo in about 10 seconds: all 31 clear marks correctly, and it left the struck-out mark, the ink blot, the roll number written twice and the 45 out of 40 for the teacher. Without the key the teacher types the marks beside the photo, which is how the marks on the live site were entered. (Plain text recognition was tried first and read 37 as 27, 35 as 25 and 34 as 24 without warning.)
- Rank stays blank until a student has marks in all three subjects.
- Logins are added with a script (`server/scripts/add-user.js`), not on screen.
- Not load-tested with 300 users.

## What I did where the marks were unclear

The rule: the app never guesses. An unclear row is not saved; it goes to a "Needs review" list where the teacher enters the right marks or dismisses it.

The Maths register has four entries the teacher must settle while typing: 21 struck out with 27 beside it (roll 107), an ink blot over the mark (roll 123), roll 126 written twice with 127 missing, and 45 out of 40 (roll 132, which the app refuses).

Sent to review from the files: Physics Q2 = 14 out of 10 (roll 108); roll 112 listed twice with different marks; a blank row (roll 120); roll 141, who is not on the student list; Chemistry "Ananya I", who could be either of two students; Chemistry Part B = 34 out of 30.

Decided by the app, and shown to the uploader as a warning:
- `6+1`, `-` and the letter `O` in Physics were read as 7, 0 and 0, only because the teacher's total agreed.
- Kavya Bhat had no roll number and was matched by name. Different spellings of a name ("Md. Faizan", "Reddy, Pranav", "Kavya Bhatt") are matched to the list.
- The Aarav Sharma row with no section was matched to roll 121, because roll 104 already had its own row.
- Karan Mehta is missing from the corrected Chemistry file. A file never deletes, so he keeps his 50/50.

Confirmed by the owner: rank is across all 36 students; equal totals share a rank and the next rank is skipped (3, 3, 5); a student absent in any subject gets no rank but still sees the other marks and their total; marks are shown to one decimal place. The owner also settled the review rows: Tanvi's Q2 is 4; Rohan's second row is right; Karthik (141) is a new joiner and is left out; "Ananya I" is Ananya Iyengar (130); Neha Singh's Physics and Ananya Iyer's Chemistry have not come yet and show as "Not received". I entered these on the live site through the Needs review screen, so each one is in the change log.

## Hosting

Live at https://acadpilot-marks.vercel.app. Vercel (free Hobby plan) serves the React build as static files and runs the Express API as a function in Mumbai. The data is in a free Neon PostgreSQL database connected through Vercel. Reason: neither needs a server that sleeps after a few idle minutes the way free always-on hosts do, and the data is in a managed database, not on the server's disk, which is how the previous app lost its marks. One cost of the free database: after a few idle minutes it pauses, so the first request after a quiet spell takes about a second longer.

Checked on the live site: all four logins, uploading the given files, a second upload changing nothing, the corrected Chemistry file, a teacher being refused another subject, a refused save from an old version, the change log, and a parent link on a phone.

What I expect to break first with 300 parents at 9 PM: database connections. Each running copy of the API keeps its own small pool of connections, and a free database allows only a limited number. To keep this low, a parent's page uses results that are at most 5 seconds old, so each copy asks the database once every few seconds instead of once per parent. If the host starts many copies at the same moment, some requests would still fail with a "try again" message. This is reasoning, not a measurement.

## Where I used AI

Claude (Claude Code) analysed the brief and the files, and wrote the code, the tests and the first draft of this file. The owner's rules are kept in one file (`server/src/config.js`) so they are easy to find and change.

One place it got something wrong: its first version kept the results in the server's memory "until marks change". That is fine on one server, but on a host that runs several copies, a teacher's correction would clear the memory of only one copy, and parents could keep seeing old marks from the others. It was caught while preparing the hosting and replaced with the 5-second age limit; staff screens always read fresh from the database.
