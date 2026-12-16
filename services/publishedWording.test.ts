/* One action, one name: students and instructors read "publish", never "release"
   (the instructors' notes of 16 Dec 2026). Reads every string and every piece of
   JSX text in the screens' source, so text only one rare state shows is covered
   too. Internal ids ('mk-release', 'not-released') are not words on a screen. */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const ROOT = join(__dirname, '..');
const DIRS = ['components', 'views', 'services'];
/** Never rendered to a student or the instructor: the bot engine and the CSV/JSON field names. */
const SKIP = /services\/bots\/|services\/runRecord\/(csv|types)\.ts$|services\/mockApi\.ts$/;
const ID = /^[a-z0-9_-]*$/i;

function files(dir: string): string[] {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) && !/\.test\.|testdata/.test(name) ? [path] : [];
  });
}

/** Every piece of text. A whole string that is one lower-case word is an id, not text;
    a lower-case word between two `${}` or two tags is text ("3 released jokes"). */
function visibleText(path: string): string[] {
  const src = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true);
  const out: string[] = [];
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isStringLiteralLike(node)) {
      const t = node.text.trim();
      if (!(ID.test(t) && t[0] === t[0]?.toLowerCase()) && t !== 'RELEASED') out.push(t);
    } else if (ts.isJsxText(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) out.push(node.text.trim());
    ts.forEachChild(node, visit);
  };
  visit(src);
  return out;
}

describe('the word on screen is "publish"', () => {
  it('appears in no visible text as "release"', () => {
    const found = DIRS.flatMap(d => files(join(ROOT, d)))
      .filter(f => !SKIP.test(f))
      .flatMap(f => visibleText(f)
        .filter(t => /releas/i.test(t))
        .map(t => `${f.slice(ROOT.length + 1)}: ${t}`));
    expect(found).toEqual([]);
  });
});
