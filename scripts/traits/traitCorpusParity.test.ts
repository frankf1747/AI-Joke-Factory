/* The trait corpus and the fit fixtures are versioned files kept byte-identical
   in both repos (spec §3). Each repo pins their SHA-256 here (the backend in
   src/infra/llm/trait_corpus_parity_test.go), so a copy that drifts fails in the
   repo where it changed; when the backend repo sits next to this one, the copies
   are also compared directly. After regenerating, update both constants. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const TRAIT_CORPUS_SHA256 = '4c62fd1c9065d7ffc97efc8566d3a1e2150e19eac2aa27fc4f4f2b4353072b74';
const FIT_FIXTURES_SHA256 = 'e6d042e1d6a32142c5166e80deb15919234e1543bc3608b66e61aad8ad7386e9';

const here = (p: string) => new URL(p, import.meta.url);
const sha256 = (u: URL) => createHash('sha256').update(readFileSync(u)).digest('hex');

const FILES = [
  { name: 'trait corpus', mine: here('./trait-corpus.json'), sum: TRAIT_CORPUS_SHA256,
    backend: here('../../../jokefactory_be/src/infra/llm/traitdata/trait-corpus.json') },
  { name: 'fit fixtures', mine: here('../../config/fit-fixtures.json'), sum: FIT_FIXTURES_SHA256,
    backend: here('../../../jokefactory_be/src/core/domain/scoring/testdata/fit-fixtures.json') },
];

describe('shared files', () => {
  for (const f of FILES) {
    it(`the ${f.name} is the versioned copy`, () => {
      expect(sha256(f.mine)).toBe(f.sum);
    });
    it.skipIf(!existsSync(f.backend))(`the backend's ${f.name} matches byte for byte`, () => {
      expect(readFileSync(f.backend).equals(readFileSync(f.mine))).toBe(true);
    });
  }
});
