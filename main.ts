// Fastest Top-10 Word Frequency Sprint in Node
//
// Reads the only file in the input directory (MAKEFUN_INPUT_DIR, else
// /input), counts lowercase a-z words separated by whitespace, and writes
// the ten most frequent words to the output directory
// (MAKEFUN_OUTPUT_DIR, else /output) as "<word> <count>" lines, count
// descending, ties in ascending lexicographic (byte) order.
//
// Counting uses one open-addressing hash table over the raw bytes, so no
// string is allocated per word occurrence:
//   - Words of at most 11 letters are packed into an exact base-27 number
//     K (digits 1..26, normalized by 27^(11-len)). K is unique per word,
//     and numeric order of K is exactly lexicographic order, so tie
//     breaking among short words is a number comparison. K > 0 marks a
//     short-word slot.
//   - Longer words are stored by offset/length into the input buffer
//     (keys[slot] = -offset-1) and compared byte for byte on a probe, so
//     words that merely share a hash are never merged.
// Short words are hashed with a multiply-31 polynomial accumulated while
// scanning; long words are tight-scanned to their end and hashed from a
// few sampled bytes plus their length. If the table ever has to grow, a
// slot's hash is recomputed from its packed key or its sampled bytes.
// Selection keeps a separate top-10 for short words (numeric compare) and
// for long words (byte compare), then merges at most 20 candidates.

const fs = require('fs');

const POW27 = [1, 27, 729, 19683, 531441, 14348907, 387420489, 10460353203,
  282429536481, 7625597484987, 205891132094649, 5559060566555523];

function decodeK(K) {
  const digits = new Array(11);
  let x = K;
  for (let i = 10; i >= 0; i--) {
    const d = x % 27;
    digits[i] = d;
    x = (x - d) / 27;
  }
  let len = 11;
  while (len > 0 && digits[len - 1] === 0) len--;
  let w = '';
  for (let i = 0; i < len; i++) w += String.fromCharCode(96 + digits[i]);
  return w;
}

function sampledHash(buf, st, len) {
  let h = Math.imul(len, 2654435761) ^ buf[st];
  h = Math.imul(h ^ buf[st + 1], 2246822519);
  h = Math.imul(h ^ buf[st + (len >> 2)], 3266489917);
  h = Math.imul(h ^ buf[st + (len >> 1)], 668265263);
  h = Math.imul(h ^ buf[st + ((len * 3) >> 2)], 2246822519);
  h = Math.imul(h ^ buf[st + len - 1], 3266489917);
  return h;
}

function solve(buf) {
  const n = buf.length;
  let cap = 1024;
  while (cap < n / 8 && cap < 131072) cap <<= 1;
  let mask = cap - 1;
  let shift = 32 - Math.log2(cap);
  let growAt = cap * 0.7;
  let keys = new Float64Array(cap);
  let lens = new Int32Array(cap);
  let cnts = new Int32Array(cap);
  let usedIdx = new Int32Array(cap);
  let used = 0;

  function grow() {
    const ok = keys, ol = lens, oc = cnts;
    cap <<= 1;
    mask = cap - 1;
    shift = 32 - Math.log2(cap);
    growAt = cap * 0.7;
    keys = new Float64Array(cap);
    lens = new Int32Array(cap);
    cnts = new Int32Array(cap);
    usedIdx = new Int32Array(cap);
    let u = 0;
    for (let j = 0; j < ok.length; j++) {
      const ek = ok[j];
      if (ek === 0) continue;
      let raw;
      if (ek > 0) {
        const w = decodeK(ek);
        raw = 0;
        for (let t = 0; t < w.length; t++) raw = Math.imul(raw, 31) + w.charCodeAt(t);
      } else {
        raw = sampledHash(buf, -ek - 1, ol[j]);
      }
      let idx = Math.imul(raw, 2654435761) >>> shift;
      while (keys[idx] !== 0) idx = (idx + 1) & mask;
      keys[idx] = ek;
      lens[idx] = ol[j];
      cnts[idx] = oc[j];
      usedIdx[u++] = idx;
    }
  }

  let i = 0;
  while (i < n) {
    let b = buf[i];
    if (b >= 97 && b <= 122) {
      const st = i;
      let k = 0, len = 0, h = 0;
      let isLong = false;
      for (;;) {
        b = buf[i];
        if (b >= 97 && b <= 122) {
          k = k * 27 + (b - 96);
          h = Math.imul(h, 31) + b;
          len++;
          i++;
          if (len === 12) {
            // Long word: tight-scan the rest, hash from sampled bytes.
            for (;;) {
              b = buf[i];
              if (b >= 97 && b <= 122) i++;
              else break;
            }
            len = i - st;
            isLong = true;
            break;
          }
        } else break;
      }
      i++; // skip one separator byte (or step past the end)
      if (!isLong) {
        const K = k * POW27[11 - len];
        let idx = Math.imul(h, 2654435761) >>> shift;
        for (;;) {
          const ek = keys[idx];
          if (ek === K) { cnts[idx]++; break; }
          if (ek === 0) {
            keys[idx] = K;
            cnts[idx] = 1;
            usedIdx[used++] = idx;
            if (used > growAt) grow();
            break;
          }
          idx = (idx + 1) & mask;
        }
      } else {
        const raw = sampledHash(buf, st, len);
        let idx = Math.imul(raw, 2654435761) >>> shift;
        for (;;) {
          const ek = keys[idx];
          if (ek < 0 && lens[idx] === len) {
            const eo = -ek - 1;
            let eq = true;
            for (let t = 0; t < len; t++) {
              if (buf[eo + t] !== buf[st + t]) { eq = false; break; }
            }
            if (eq) { cnts[idx]++; break; }
          }
          if (ek === 0) {
            keys[idx] = -st - 1;
            lens[idx] = len;
            cnts[idx] = 1;
            usedIdx[used++] = idx;
            if (used > growAt) grow();
            break;
          }
          idx = (idx + 1) & mask;
        }
      }
    } else i++;
  }

  // Separate top-10 lists: short words compare by packed key (numeric
  // order is lexicographic order), long words by their bytes.
  const sK = new Float64Array(10), sC = new Int32Array(10);
  let sn = 0;
  const lSlot = new Int32Array(10), lC = new Int32Array(10);
  let ln = 0;
  function cmpLong(a, bIdx) {
    const oa = -keys[a] - 1, ob = -keys[bIdx] - 1;
    const la = lens[a], lb = lens[bIdx];
    const m = la < lb ? la : lb;
    for (let t = 0; t < m; t++) {
      const d = buf[oa + t] - buf[ob + t];
      if (d) return d;
    }
    return la - lb;
  }
  for (let u = 0; u < used; u++) {
    const idx = usedIdx[u];
    const c = cnts[idx];
    if (keys[idx] > 0) {
      const K = keys[idx];
      if (sn === 10) {
        const lc = sC[9];
        if (c < lc || (c === lc && K > sK[9])) continue;
      }
      let j = sn < 10 ? sn++ : 9;
      while (j > 0 && (sC[j - 1] < c || (sC[j - 1] === c && sK[j - 1] > K))) {
        sK[j] = sK[j - 1];
        sC[j] = sC[j - 1];
        j--;
      }
      sK[j] = K;
      sC[j] = c;
    } else {
      if (ln === 10) {
        const lc = lC[9];
        if (c < lc || (c === lc && cmpLong(idx, lSlot[9]) > 0)) continue;
      }
      let j = ln < 10 ? ln++ : 9;
      while (j > 0 && (lC[j - 1] < c || (lC[j - 1] === c && cmpLong(lSlot[j - 1], idx) > 0))) {
        lSlot[j] = lSlot[j - 1];
        lC[j] = lC[j - 1];
        j--;
      }
      lSlot[j] = idx;
      lC[j] = c;
    }
  }

  const cand = [];
  for (let j = 0; j < sn; j++) cand.push([decodeK(sK[j]), sC[j]]);
  for (let j = 0; j < ln; j++) {
    const idx = lSlot[j];
    const off = -keys[idx] - 1;
    cand.push([buf.toString('latin1', off, off + lens[idx]), lC[j]]);
  }
  cand.sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  let out = '';
  const m = cand.length < 10 ? cand.length : 10;
  for (let j = 0; j < m; j++) out += cand[j][0] + ' ' + cand[j][1] + '\n';
  return out;
}

const inDir = process.env.MAKEFUN_INPUT_DIR || '/input';
const outDir = process.env.MAKEFUN_OUTPUT_DIR || '/output';
const names = fs.readdirSync(inDir);
let name = names[0];
for (let j = 0; j < names.length; j++) {
  if (names[j].endsWith('.in')) { name = names[j]; break; }
}
const buf = fs.readFileSync(inDir + '/' + name);
const base = name.endsWith('.in') ? name.slice(0, -3) : name;
fs.writeFileSync(outDir + '/' + base + '.out', solve(buf));
