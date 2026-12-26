// The owner's rules for this test. Change them here and nowhere else.

// Every subject is shown to parents out of this many marks.
export const OUT_OF = 40;

// For each subject: its parts and the maximum mark of each part.
// fullMarksFor lists parts where everyone who wrote the paper gets the maximum.
export const SUBJECTS = {
  physics: { parts: { q1: 10, q2: 10, q3: 10, q4: 10 }, fullMarksFor: ['q3'] }, // Q3 had a printing mistake
  chemistry: { parts: { part_a: 20, part_b: 30 } },
  maths: { parts: { marks: 40 } },
};
