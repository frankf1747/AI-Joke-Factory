/* The trait corpus and the fit fixtures are versioned files kept byte-identical
   in both repos (spec §3). Each repo pins their SHA-256 here (the backend in
   src/infra/llm/trait_corpus_parity_test.go), so a copy that drifts fails in the
   repo where it changed; when the backend repo sits next to this one, the copies
   are also compared directly. After regenerating, update both constants. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const TRAIT_CORPUS_SHA256 = 'a29288ee2c5975805212cc497f50af2227a3723119d4143b537e6bdd04d1f72f';
const FIT_FIXTURES_SHA256 = '097ffdd436475ac5a88e9d599b7cd4cd6483844cf6be3b09e0d0a7b1389e2c18';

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
