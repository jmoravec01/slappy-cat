// Names that look alike share a key, so nobody can register a lookalike of another player:
// case, accents and the usual digit/letter swaps are folded (Tomáš = tomas = T0MAS, Il1 = lll).
export const nameKey = (n) => n.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replace(/[1i|]/g, 'l').replace(/0/g, 'o');

// Latin letters (with accents) only: no lookalike scripts
export const NAME_RE = /^[\p{Script=Latin}0-9_.-]{3,16}$/u;
