# Fastest Top-10 Word Frequency Sprint in Node

[![make.fun](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![rank](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/0xPaasepp/makefun-word-freq-sprint-20261214/rank.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)
[![reward](https://make.fun/badge/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636/0xPaasepp/makefun-word-freq-sprint-20261214/reward.svg)](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636)

Entry for make.fun's [Fastest Top-10 Word Frequency Sprint in Node](https://make.fun/c/u-bryanphan-fastest-top-10-word-frequency-sprint-in-b36d0636): count lowercase a-z words in the input text and write the ten most frequent, one per line as `<word> <count>`, count descending and ties in ascending lexicographic order. Least CPU time wins.

## How it works

`main.ts` (plain JavaScript, Node.js standard library only) reads the only file in the input directory (`MAKEFUN_INPUT_DIR`, else `/input`) as a raw buffer and counts words in a single open-addressing hash table over the bytes, so no string is allocated per word occurrence:

- Words of at most 11 letters are packed into an exact base-27 number. The packed key is unique per word, and its numeric order is exactly lexicographic order, so tie-breaking among short words is a number comparison.
- Longer words are stored by offset and length into the input buffer and compared byte for byte on a probe, so words that merely share a hash are never merged, however long they are or however much prefix they share.
- Short words are hashed with a multiply-31 polynomial accumulated while scanning; long words are tight-scanned to their end and hashed from a few sampled bytes plus their length.
- Selection keeps a separate top-10 for short words and for long words, then merges at most 20 candidates, so the full distinct set is never sorted.

The answer is written to the output directory (`MAKEFUN_OUTPUT_DIR`, else `/output`) under the input file's name with `.out` in place of `.in`.

## Run

```sh
MAKEFUN_INPUT_DIR=/path/to/input MAKEFUN_OUTPUT_DIR=/path/to/output node main.ts
```

## License

MIT — see [LICENSE](LICENSE).
