# Notes

Live at https://acadpilot-marks.vercel.app

## What works and what doesn't

Works, checked by 17 automated tests and on the live site:
- The given files upload as they are. The app adds up totals itself; the teacher's total is only a cross-check (it caught 5 wrong ones).
- Physics Q3 gives full marks to everyone who wrote; Chemistry is shown out of 40; absent shows "Absent", never zero.
- Rank is across all 36; equal totals share a rank and the next is skipped; a student missing any subject has no rank.
- Uploading a file again doubles nothing, and a file never overwrites a mark entered by hand.
- Teachers correct marks on screen, only in their own subject. If two people edit the same marks, the second save is refused. A change log shows who changed what.
- Each parent has a private link, no password, showing only their child and the current marks.
- The Maths register photo is read by an AI model (Gemini, free tier). Clear marks are filled in for the teacher to check and save; on the given photo all 31 clear marks were read correctly.

Doesn't:
- Logins are added with a script, not on screen.
- No message is sent from the app; the owner copies each parent's link into WhatsApp. Anyone who has a link can open it.

## Where the marks were unclear

The rule: the app never guesses. An unclear row is not saved; it goes to a "Needs review" list, where the teacher enters the right marks or dismisses it.

- Sent to review: a mark above the maximum (14/10, 34/30, 45/40), a roll number listed twice, a blank row, a roll number not on the list, "Ananya I" who could be two students, and a struck-out or smudged mark.
- Read by the app, with a warning: `6+1`, `-` and the letter `O` as 7, 0 and 0, only because the teacher's total agreed. Different spellings of a name are matched to the list.
- Roll 126 is written twice in the register and 127 is missing. The app takes the second row as 127 and says so to the teacher.

The owner's answers were entered through the review screen, so each is in the change log. Still open: Maths for rolls 123 (ink blot) and 132 (45/40). They show "Not received"; 28 of 36 students have a rank.

## Hosting

Vercel (free) serves the React pages and runs the Node API in Mumbai. The data is in a free Neon PostgreSQL database. Reason: no server that sleeps or loses its disk. The free database pauses when idle, so the first request after a quiet spell is about a second slower.

What I expect to break first with 300 parents at 9 PM: database connections, which the free database limits. So a parent's page uses results at most 5 seconds old, and the database is asked once every few seconds, not once per parent. Measured on the live site: 300 parent results requested at the same moment, six times; all 1,800 came back correct, the slowest in under 4 seconds. That was from one computer, not 300 phones.

## Where I used AI

I chose the stack (React, Node, PostgreSQL) and decided what to build and in what order. I used Claude Code first to analyse the brief and the five files, then feature by feature to write the code and tests, including the work on speed. The app itself uses Gemini to read the register photo.

One place it got something wrong: it first kept results in the server's memory "until marks change". On a host that runs several copies, a correction clears only one copy, so parents could see old marks from the others. It was replaced with the 5-second limit.
