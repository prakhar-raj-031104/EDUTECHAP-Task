# Notes

Live at https://acadpilot-marks.vercel.app

## What works and what doesn't

Works, checked by 17 automated tests and on the live site:
- The student list, Physics file and both Chemistry files upload exactly as given.
- The app adds up totals itself; the teacher's total is only a cross-check (it caught 5 wrong totals).
- Physics Q3 gives full marks to everyone who wrote; Chemistry is shown out of 40; absent shows "Absent", never zero.
- Rank is across all 36; equal totals share a rank and the next is skipped; a student absent or with marks not received in any subject has no rank.
- Uploading a file again doubles nothing, and a file never overwrites a mark entered by hand.
- Teachers correct marks on screen, only in their own subject. If two people edit the same marks, the second save is refused.
- A change log shows who changed what, with old and new value.
- Each parent has a private link, no password, showing only their child and the current marks.
- The Maths register photo is read by an AI model (Gemini, free tier). Clear marks are filled in for the teacher to check and save; on the given photo it read all 31 clear marks correctly.

Doesn't:
- Logins are added with a script, not on screen.
- No message is sent from the app; the owner copies each parent's link into WhatsApp.
- Anyone who has a parent's link can open it, and a link cannot be replaced on screen yet.

## Where the marks were unclear

The rule: the app never guesses. An unclear row is not saved. It goes to a "Needs review" list, where the teacher enters the right marks or dismisses it.

- Sent to review: a mark above the maximum (Physics Q2 = 14/10, Chemistry Part B = 34/30, Maths 45/40), a roll number listed twice, a blank row, a roll number not on the list, "Ananya I" who could be two students, and a struck-out or smudged mark in the register.
- Read by the app, with a warning: `6+1`, `-` and the letter `O` as 7, 0 and 0, only because the teacher's total agreed. Different spellings of a name are matched to the list.
- In the register, roll 126 is written twice and 127 is missing. The app takes the second row as 127 and says so to the teacher, who checks it before saving.
- Karan Mehta is missing from the corrected Chemistry file. A file never deletes, so he keeps his marks.

The owner's answers to my questions were entered through the review screen, so each is in the change log. Still open: Maths for rolls 123 (ink blot) and 132 (45/40). They show "Not received", and 28 of the 36 students have a rank.

## Hosting

Vercel (free) serves the React pages and runs the Node API in Mumbai. The data is in a free Neon PostgreSQL database. Reason: there is no server that goes to sleep or loses its disk, and the data is in a managed database. The free database pauses when idle, so the first request after a quiet spell is about a second slower.

What I expect to break first with 300 parents at 9 PM: database connections. Each running copy of the API holds a few, and the free database allows a limited number. So a parent's page uses results at most 5 seconds old, and the database is asked once every few seconds, not once per parent. Measured on the live site: 300 parent results requested at the same moment, six times; all 1,800 came back correct, the slowest in under 4 seconds. That was from one computer, not 300 phones on mobile data.

## Where I used AI

Claude Code analysed the brief and the files and wrote the code, the tests and the first draft of this file. The app itself uses Gemini to read the register photo; plain text recognition was tried first and misread three marks without warning.

One place it got something wrong: its first version kept results in the server's memory "until marks change". On a host that runs several copies, a correction would clear only one copy and parents could see old marks from the others. It was replaced with the 5-second limit.
