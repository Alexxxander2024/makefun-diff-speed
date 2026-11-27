// Faster drop-in for makefun-diff 1.0.0: run(input) returns, for every input, exactly the patch string
// makefun-diff 1.0.0 returns, computed with integer line ids, typed-array Myers snapshots and a backtrack,
// instead of the reference's per-step path objects. The search recurrence, the deletion-wins tie-break, the
// prefix/suffix trim, the hunk rule and the patch format are the reference's own, step for step.

const FORMAT = 'makefun-diff/1';
const CONTEXT = 3;

const KEEP = 0;
const DELETE = 1;
const INSERT = 2;

/** Cut a text into its lines (each with its "\n", the last without when the text does not end in one) and
 * intern every line to a small integer id shared by both texts, so equality is an integer compare. */
function scan(text, ids) {
  const lines = [];
  const out = [];
  const len = text.length;
  let start = 0;
  while (start < len) {
    const nl = text.indexOf('\n', start);
    const end = nl === -1 ? len : nl + 1;
    const line = text.slice(start, end);
    lines.push(line);
    let id = ids.get(line);
    if (id === undefined) {
      id = ids.size;
      ids.set(line, id);
    }
    out.push(id);
    start = end;
  }
  return { lines, tokens: Int32Array.from(out) };
}

/** The runs of the edit script of token array a into b: [[kind, count], ...] in order, by the reference's
 * Myers recurrence. Snapshots of the furthest-reach array after each round let a backtrack rebuild the
 * exact path the reference's path objects would have carried (same candidates, same bounds, same tie-break). */
function editRuns(a, b) {
  const A = a.length;
  const B = b.length;
  const maxEdit = A + B;
  const off = maxEdit + 1;
  const v = new Int32Array(2 * maxEdit + 3).fill(-2); // -2: no path on that diagonal (the reference's undefined)
  const snaps = [];
  // Round 0: the initial path and its snake.
  v[off] = -1;
  let x = -1;
  let y = -1;
  while (x + 1 < A && y + 1 < B && a[x + 1] === b[y + 1]) {
    x++;
    y++;
  }
  v[off] = x;
  snaps.push(v.slice(off, off + 1));
  if (x + 1 >= A && y + 1 >= B) return x >= 0 ? [[KEEP, x + 1]] : [];
  let D = -1;
  let kF = 0;
  outer: for (let d = 1; d <= maxEdit; d++) {
    for (let k = -d; k <= d; k += 2) {
      const rem = v[off + k - 1];
      const add = v[off + k + 1];
      const canRemove = rem !== -2 && rem + 1 < A;
      const canAdd = add !== -2 && add - k < B;
      if (!canRemove && !canAdd) {
        v[off + k] = -2;
        continue;
      }
      const byDeletion = canRemove ? rem + 1 : -2;
      const byInsertion = canAdd ? add : -2;
      let xp = byDeletion >= byInsertion ? byDeletion : byInsertion;
      let yp = xp - k;
      while (xp + 1 < A && yp + 1 < B && a[xp + 1] === b[yp + 1]) {
        xp++;
        yp++;
      }
      v[off + k] = xp;
      if (xp + 1 >= A && yp + 1 >= B) {
        D = d;
        kF = k;
        break outer;
      }
    }
    snaps.push(v.slice(off - d, off + d + 1));
  }
  if (D < 0) throw new Error('makefun-diff: the search ended without reaching both ends');
  // Backtrack from (D, kF): at each round, recompute the predecessor the forward pass chose from round
  // d - 1's snapshot (same validity bounds, same tie-break), record the snake and the edit, and step back.
  const kinds = [];
  const counts = [];
  let ck = kF;
  let cx = A - 1;
  for (let d = D; d >= 1; d--) {
    const row = snaps[d - 1];
    const remI = ck - 1 + (d - 1);
    const addI = ck + 1 + (d - 1);
    const rem = remI >= 0 && remI < row.length ? row[remI] : -2;
    const add = addI >= 0 && addI < row.length ? row[addI] : -2;
    const canRemove = rem !== -2 && rem + 1 < A;
    const canAdd = add !== -2 && add - ck < B;
    const byDeletion = canRemove ? rem + 1 : -2;
    const byInsertion = canAdd ? add : -2;
    const isDel = byDeletion >= byInsertion;
    const base = isDel ? byDeletion : byInsertion;
    const snake = cx - base;
    if (snake > 0) {
      kinds.push(KEEP);
      counts.push(snake);
    }
    kinds.push(isDel ? DELETE : INSERT);
    counts.push(1);
    cx = isDel ? rem : add;
    ck = isDel ? ck - 1 : ck + 1;
  }
  if (cx >= 0) {
    kinds.push(KEEP);
    counts.push(cx + 1);
  }
  // Reverse into forward order, merging runs of one kind separated by a zero-length snake.
  const runs = [];
  for (let i = kinds.length - 1; i >= 0; i--) {
    const kind = kinds[i];
    const count = counts[i];
    const last = runs.length > 0 ? runs[runs.length - 1] : undefined;
    if (last !== undefined && last[0] === kind) last[1] += count;
    else runs.push([kind, count]);
  }
  return runs;
}

/** One line as the patch writes it: its op, the line, and "%" on a line of its own when it had no newline. */
function pushWritten(out, op, line) {
  if (line.charCodeAt(line.length - 1) === 10) out.push(op + line);
  else out.push(op + line + '\n%\n');
}

/** makefun-diff 1.0.0's patch of input.old into input.new, faster. */
export function run(input) {
  if (input === null || typeof input !== 'object' || typeof input.old !== 'string' || typeof input.new !== 'string') {
    throw new TypeError('makefun-diff: the input is { old, new }, two strings');
  }
  const ids = new Map();
  const A = scan(input.old, ids);
  const B = scan(input.new, ids);
  const a = A.tokens;
  const b = B.tokens;
  const n = a.length;
  const m = b.length;
  // The common prefix, then the common suffix of what is left.
  let prefix = 0;
  while (prefix < n && prefix < m && a[prefix] === b[prefix]) prefix++;
  let suffix = 0;
  while (suffix < n - prefix && suffix < m - prefix && a[n - 1 - suffix] === b[m - 1 - suffix]) suffix++;
  const runs = [];
  if (prefix > 0) runs.push([KEEP, prefix]);
  const mid = editRuns(a.subarray(prefix, n - suffix), b.subarray(prefix, m - suffix));
  for (let i = 0; i < mid.length; i++) runs.push(mid[i]);
  if (suffix > 0) runs.push([KEEP, suffix]);

  // The change runs: each a stretch of deletions and insertions between two kept lines.
  const changes = [];
  let o = 0;
  let p = 0;
  let deleted = 0;
  let inserted = 0;
  for (let i = 0; i < runs.length; i++) {
    const kind = runs[i][0];
    const count = runs[i][1];
    if (kind === KEEP) {
      o += count;
      p += count;
      continue;
    }
    let c = changes.length > 0 ? changes[changes.length - 1] : undefined;
    if (c === undefined || c.o + c.dels !== o || c.p + c.ins !== p) {
      c = { o, p, dels: 0, ins: 0 };
      changes.push(c);
    }
    if (kind === DELETE) {
      c.dels += count;
      o += count;
      deleted += count;
    } else {
      c.ins += count;
      p += count;
      inserted += count;
    }
  }

  // The hunks: change runs at most 2 * CONTEXT kept lines apart share one.
  const hunks = [];
  for (let i = 0; i < changes.length; i++) {
    const c = changes[i];
    const h = hunks.length > 0 ? hunks[hunks.length - 1] : undefined;
    const prev = h !== undefined && h.length > 0 ? h[h.length - 1] : undefined;
    if (prev !== undefined && c.o - (prev.o + prev.dels) <= 2 * CONTEXT) h.push(c);
    else hunks.push([c]);
  }
  const aLines = A.lines;
  const bLines = B.lines;
  const out = [`${FORMAT} old=${n} new=${m} hunks=${hunks.length} deleted=${deleted} inserted=${inserted}\n`];
  for (let hi = 0; hi < hunks.length; hi++) {
    const h = hunks[hi];
    const first = h[0];
    const last = h[h.length - 1];
    const oldStart = Math.max(0, first.o - CONTEXT);
    const newStart = first.p - (first.o - oldStart);
    const after = Math.min(CONTEXT, n - (last.o + last.dels));
    const oldEnd = last.o + last.dels + after;
    const newEnd = last.p + last.ins + after;
    out.push(`@ ${oldStart + 1} ${oldEnd - oldStart} ${newStart + 1} ${newEnd - newStart}\n`);
    let at = oldStart;
    for (let ci = 0; ci < h.length; ci++) {
      const c = h[ci];
      for (; at < c.o; at++) pushWritten(out, '=', aLines[at]);
      for (let i = 0; i < c.dels; i++) pushWritten(out, '-', aLines[c.o + i]);
      for (let i = 0; i < c.ins; i++) pushWritten(out, '+', bLines[c.p + i]);
      at = c.o + c.dels;
    }
    for (; at < oldEnd; at++) pushWritten(out, '=', aLines[at]);
  }
  return out.join('');
}
