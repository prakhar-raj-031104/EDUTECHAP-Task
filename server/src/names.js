// Decides whether a name written by a teacher is the same person as a name on the student list.

const ALIASES = { md: 'mohammed', mohd: 'mohammed' };

// "Reddy, Pranav" -> ['reddy', 'pranav'];  "Md. Faizan" -> ['mohammed', 'faizan']
function words(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => ALIASES[word] ?? word);
}

// True when a and b are equal or differ by one inserted, removed or changed letter.
function withinOneEdit(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  const rest = (s, skip) => s.slice(i + skip);
  return [[1, 1], [1, 0], [0, 1]].some(([sa, sb]) => rest(a, sa) === rest(b, sb));
}

// Equal, or one is the initial of the other ("I" / "Iyer"), or one typo apart ("Bhatt" / "Bhat").
function sameWord(a, b) {
  if (a === b) return true;
  if (a.length === 1 || b.length === 1) return a[0] === b[0];
  return Math.min(a.length, b.length) >= 4 && withinOneEdit(a, b);
}

// Word order does not matter ("R Vignesh" / "Vignesh R"), but every word must find a partner.
export function namesMatch(a, b) {
  const left = words(b);
  const wanted = words(a);
  if (wanted.length !== left.length) return false;
  return wanted.every((word) => {
    const i = left.findIndex((other) => sameWord(word, other));
    if (i === -1) return false;
    left.splice(i, 1);
    return true;
  });
}
