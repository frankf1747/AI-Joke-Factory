/* The trait corpus and the fit fixtures are versioned files kept byte-identical
   in both repos (spec §3). Each repo pins their SHA-256 here (the backend in
   src/infra/llm/trait_corpus_parity_test.go), so a copy that drifts fails in the
   repo where it changed; when the backend repo sits next to this one, the copies
   are also compared directly. After regenerating, update both constants. */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const TRAIT_CORPUS_SHA256 = '5283167aa1305bc9b58ce84ebf591b836e28d3ce100cb1de4347e9fe1810c4a3';
const FIT_FIXTURES_SHA256 = 'ba5dc14e0603bf792af2a47f9cb9bd0c9651ac227cb3659098110b2c9b1fa6f9';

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
