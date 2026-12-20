import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('CLI discovers and edits 2D motion and rejects invalid writes before saving', t => {
  const dir = mkdtempSync(join(tmpdir(), 'transform-test-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'scene.graph.json');
  function run(...args) {
    return spawnSync(process.execPath, ['cli/main.js', ...args], { encoding: 'utf8' });
  }
  function cli(...args) {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }
  function reject(pattern, command, ...args) {
    const original = readFileSync(file);
    const result = run(command, file, ...args);
    assert.equal(result.status, 1, args.join(' '));
    assert.match(JSON.parse(result.stderr).error, pattern);
    assert.deepEqual(readFileSync(file), original);
  }

  const ref = 'ANM-transform-2d';
  assert.ok(cli('search', 'transform 2d').entries.some(e => e.id === ref));
  assert.equal(cli('inspect', ref).entry.tracks.length, 4);
  cli('new', file, 'frames=10');
  cli('add', file, 'crop', 'NODE-transform');
  // Graph edits check asset paths without decoding the file.
  writeFileSync(join(dir, 'image.png'), '');
  cli('add', file, 'photo', 'NODE-image-file');
  cli('add', file, 'value', 'NODE-value-number');
  reject(/NODE-image-file.*NODE-transform/, 'animate', 'move', ref, 'photo');
  reject(/missing target/, 'animate', 'move', ref, 'absent');
  for (const id of ['crop', '2bad']) reject(/duplicate ID/, 'animate', id, ref, 'crop');
  cli('animate', file, 'move', ref, 'crop', 'start=2');
  assert.deepEqual(cli('read', file).graph.timeline[0].props,
    { start: 2, duration: 8, dx: 0, dy: 0, dScale: 0, dAngle: 0 });
  reject(/Overlapping clips/, 'animate', 'other', ref, 'crop', 'start=9', 'dy=30');
  for (const key of ['x', 'y', 'scale', 'angle']) {
    reject(/already connected/, 'connect', 'value.value', 'crop.' + key);
  }
  reject(/crop.scale/, 'set', 'crop', 'scale=0');
  reject(/crop.scale/, 'set', 'move', 'dScale=-1');
  reject(/crop.scale/, 'set', 'move', 'dScale=99.5');
  reject(/crop.angle/, 'set', 'move', 'dAngle=361');
  reject(/crop.x/, 'set', 'move', 'dx=16385');
  reject(/crop.y/, 'set', 'move', 'dy=-16385');
  reject(/move.start/, 'set', 'move', 'start=10');
  reject(/move.duration/, 'set', 'move', 'duration=0');
  reject(/fit within/, 'set', 'move', 'duration=9');
  cli('set', file, 'move', 'dScale=-0.5');
  reject(/crop.scale/, 'set', 'crop', 'scale=0.5');
  assert.equal(cli('read', file).graph.timeline[0].props.dScale, -0.5);
  cli('remove', file, 'move');
  assert.deepEqual(cli('read', file).graph.timeline, []);
  cli('connect', file, 'value.value', 'crop.angle');
  reject(/already connected/, 'animate', 'move', ref, 'crop');
});
