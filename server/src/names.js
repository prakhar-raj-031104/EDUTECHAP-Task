// Matching a messy name from a teacher's file to the official student list.

const ALIASES = { md: 'mohammed', mohd: 'mohammed' };

export function tokens(name) {
  return String(name)
    .toLowerCase()
    .replace(/[^a-z\s]/g, ' ') // drops commas and dots: "Reddy, Pranav" / "Md."
    .split(/\s+/)
    .filter(Boolean)
    .map((t) => ALIASES[t] || t);
}

function editDistance(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++)
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)
      );
  return d[a.length][b.length];
}

// Two words are "the same word" if equal, or one is an initial of the other
// ("I" ~ "Iyer"), or they differ by one letter ("Bhatt" ~ "Bhat").
function sameWord(a, b) {
  if (a === b) return true;
  if (a.length === 1) return b.startsWith(a);
  if (b.length === 1) return a.startsWith(b);
  return Math.min(a.length, b.length) >= 4 && editDistance(a, b) <= 1;
}

// Word order is ignored ("R Vignesh" ~ "Vignesh R").
export function namesMatch(a, b) {
  const ta = tokens(a);
  const left = tokens(b);
  if (ta.length !== left.length) return false;
  for (const word of ta) {
    const i = left.findIndex((w) => sameWord(word, w));
    if (i === -1) return false;
    left.splice(i, 1);
  }
  return true;
}
