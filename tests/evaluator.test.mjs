// Kiểm thử bộ chấm điểm phát âm (evaluator). Chạy: npm run test:evaluator
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dir = await mkdtemp(path.join(os.tmpdir(), 'evaluator-'));
const outfile = path.join(dir, 'evaluator.mjs');
await build({
  entryPoints: [path.join(root, 'src/core/evaluator.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile,
  logLevel: 'silent',
});
const E = await import(pathToFileURL(outfile).href);

const semi = (frame, pool, transcript) =>
  E.evaluateSemi({ frame, blankPool: pool, blanks: pool.length }, transcript);

// Cụm nhiều từ phải khớp nguyên từ, không khớp chuỗi con.
{
  assert.equal(semi('We will ___ there', [['to be']], 'we went to beach').blanksFilled, 0);
  assert.equal(semi('We will ___ there', [['to be']], 'we will to be there').blanksFilled, 1);
  assert.equal(
    E.evaluateFreeform({ requiredKeywords: [['in charge']], minWords: 2 }, 'they are in chargers now').matchedKeywords.length,
    0
  );
  assert.equal(
    E.evaluateFreeform({ requiredKeywords: [['in charge']], minWords: 2 }, 'i am in charge here').matchedKeywords.length,
    1
  );
  assert.equal(E.containsTokenSequence(['a', 'b', 'c'], ['b', 'c']), true);
  assert.equal(E.containsTokenSequence(['a', 'b', 'c'], ['c', 'b']), false);
  assert.equal(E.containsTokenSequence(['a'], []), false);
  console.log('evaluator: khớp cụm từ theo nguyên từ pass');
}

// "ill" (ốm) không còn được coi là đồng âm với "aisle".
{
  const r = E.evaluateScripted('the aisle', 'the ill');
  assert.notEqual(r.tokens[1].status, 'ok');
  console.log('evaluator: không nhầm "ill" với "aisle" pass');
}

// Lỗi làm sai nghĩa trong lượt đọc thẻ (2026-12-06)
{
  const C = 'The bride and groom have just switched rings.';
  const drop = E.evaluateScripted(C, 'The bride and groom have just switch rings');
  const tok = drop.tokens.find((t) => t.clean === 'switched');
  assert.equal(tok.ending, true, 'đánh dấu mất đuôi');
  assert.notEqual(tok.status, 'ok');
  assert.equal(drop.stars, 2, 'mất đuôi -ed tối đa 2 sao');
  assert.ok(drop.score < 90);
  assert.equal(E.evaluateScripted(C, C).stars, 3);
  // Từ dài mất -s: bộ so chữ coi là gần giống nhưng vẫn phải là "chưa đúng"
  const long = E.evaluateScripted('Welcome to the competitions tonight.', 'Welcome to the competition tonight');
  assert.notEqual(long.tokens.find((t) => t.clean === 'competitions').status, 'ok');
  assert.equal(long.stars, 2);
  // Mất phủ định
  const neg = E.evaluateScripted('Please do not leave your seats yet.', 'Please do leave your seats yet');
  assert.equal(neg.stars, 1, 'mất "not" tối đa 1 sao');
  assert.equal(E.evaluateScripted("Please don't leave your seats yet.", 'please do not leave your seats yet').stars, 3);
  assert.equal(E.evaluateScripted("Please don't leave your seats yet.", 'please do leave your seats yet').stars, 1);
  assert.equal(E.meaningCap([{ word: 'x', clean: 'x', sim: 1, status: 'ok', ending: true }]), 3, 'từ đã đọc đúng thì gỡ trần');
  console.log('evaluator: mất đuôi -s/-ed và mất phủ định bị hạ sao pass');
}
