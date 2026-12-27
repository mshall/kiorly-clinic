import test from 'node:test';
import assert from 'node:assert/strict';
import { judge } from './ah-c2-calibrate.mjs';

const rows = (over = {}) => Array.from({ length: 15 }, (_, i) => ({ id: i + 1, state: over[i + 1] ?? 'NOT_RUN' }));

test('judge: 0 of 14 MET, NO_GO, exit 1 is calibrated', () => {
  assert.equal(judge({ rows: rows(), verdict: 'NO_GO' }, 1).ok, true);
});

test('judge: any MET among 1 to 14 fails the calibration and names it', () => {
  const j = judge({ rows: rows({ 7: 'MET' }), verdict: 'NO_GO' }, 1);
  assert.equal(j.ok, false);
  assert.deepEqual(j.met, [7]);
});

test('judge: criterion 15 MET, wrong verdict, wrong exit code, missing rows, no report all fail', () => {
  assert.equal(judge({ rows: rows({ 15: 'MET' }), verdict: 'NO_GO' }, 1).ok, false);
  assert.equal(judge({ rows: rows(), verdict: 'ELIGIBLE_FOR_FOUNDER_SIGNATURE' }, 0).ok, false);
  assert.equal(judge({ rows: rows(), verdict: 'NO_GO' }, 0).ok, false);
  assert.equal(judge({ rows: rows().slice(0, 10), verdict: 'NO_GO' }, 1).ok, false);
  assert.equal(judge(null, 2).ok, false);
});
