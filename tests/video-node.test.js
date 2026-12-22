import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, create } from '../cli/graph.js';
import { defaults, definition } from '../cli/catalog.js';
import { inspectMedia } from '../cli/media/inspect.js';
import { normalize } from '../cli/media/adapters/ffprobe.js';

function item(id, ref, props = {}) {
  const def = definition(ref);
  return { id, ref, version: def.version, props: { ...defaults(def.properties), ...props } };
}

test('video source samples node-owned timing as rational project time', t => {
  const dir = mkdtempSync(join(tmpdir(), 'video-source-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'clip.mp4'), 'fixture');
  const graph = create();
  graph.settings = { ...graph.settings, fps: 24, frames: 12 };
  graph.nodes.push(item('footage', 'NODE-video-source', {
    file: 'clip.mp4', startFrame: 3, sourceInSeconds: 1.5, durationFrames: 4
  }));
  graph.output = 'footage.layer';

  const first = build(graph, dir, 3).operations[0];
  assert.deepEqual(first.sample, {
    projectFrame: 3,
    projectFrameRate: { numerator: 24, denominator: 1 },
    active: true,
    sourceTimeSeconds: { numerator: 3, denominator: 2 }
  });
  assert.deepEqual(build(graph, dir, 4).operations[0].sample.sourceTimeSeconds,
    { numerator: 37, denominator: 24 });
  assert.equal(build(graph, dir, 2).operations[0].sample.active, false);
  assert.equal(build(graph, dir, 7).operations[0].sample.sourceTimeSeconds, null);
  graph.nodes[0].props.durationFrames = 10;
  assert.throws(() => build(graph, dir), /fit within the project frame range/);
});

test('CLI adds video timing, uses remaining project frames by default and rejects invalid edits', t => {
  const dir = mkdtempSync(join(tmpdir(), 'video-cli-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'scene.graph.json');
  writeFileSync(join(dir, 'clip.mp4'), 'fixture');
  function run(...args) {
    return spawnSync(process.execPath, ['cli/main.js', ...args], { encoding: 'utf8' });
  }
  function cli(...args) {
    const result = run(...args);
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  }

  cli('new', file, 'frames=12', 'fps=24');
  cli('add', file, 'footage', 'NODE-video-source', 'file=clip.mp4', 'startFrame=3', 'sourceInSeconds=1.5');
  const graph = JSON.parse(readFileSync(file, 'utf8'));
  assert.deepEqual(graph.nodes[0].props, {
    file: 'clip.mp4', startFrame: 3, sourceInSeconds: 1.5, durationFrames: 9
  });
  const original = readFileSync(file);
  const invalid = run('set', file, 'footage', 'startFrame=4');
  assert.equal(invalid.status, 1);
  assert.match(JSON.parse(invalid.stderr).error, /fit within the project frame range/);
  assert.deepEqual(readFileSync(file), original);
});

test('video frame layers connect to visual ports and reject mismatched ports', t => {
  const dir = mkdtempSync(join(tmpdir(), 'video-links-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(join(dir, 'clip.mp4'), 'fixture');
  const graph = create();
  graph.nodes.push(
    item('footage', 'NODE-video-source', { file: 'clip.mp4' }),
    item('background', 'NODE-background'),
    item('edit', 'NODE-transition'),
    item('amount', 'NODE-value-number')
  );
  graph.links.push(
    { from: 'footage.layer', to: 'edit.from' },
    { from: 'background.layer', to: 'edit.to' }
  );
  graph.output = 'edit.layer';
  assert.equal(build(graph, dir).output, 'edit');
  graph.links = [{ from: 'footage.layer', to: 'amount.value' }];
  graph.output = 'footage.layer';
  assert.throws(() => build(graph, dir), /incompatible/);
});

test('media inspection returns normalized video, audio and rational stream timing', t => {
  const dir = mkdtempSync(join(tmpdir(), 'video-inspect-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'clip.mp4');
  writeFileSync(file, 'fixture');
  const result = inspectMedia(file, {
    id: 'fixture-probe',
    inspect: () => ({
      version: 'fixture-1',
      metadata: normalize({
        format: { format_name: 'mov,mp4', duration: '10.0', size: '1234', bit_rate: '9876' },
        streams: [
          {
            index: 0, codec_type: 'video', codec_name: 'h264', profile: 'High',
            width: 640, height: 360, pix_fmt: 'yuv420p', avg_frame_rate: '30000/1001',
            r_frame_rate: '30/1', time_base: '1/30000', start_time: '0', duration: '10',
            nb_frames: '300', side_data_list: [{ rotation: -90 }], color_range: 'tv',
            color_space: 'bt709', color_primaries: 'bt709', color_transfer: 'bt709'
          },
          {
            index: 1, codec_type: 'audio', codec_name: 'aac', sample_rate: '48000',
            channels: 2, channel_layout: 'stereo', start_time: '0', duration: '10'
          }
        ]
      })
    })
  });
  assert.equal(result.adapter.id, 'fixture-probe');
  assert.equal(result.adapter.version, 'fixture-1');
  assert.equal(result.metadata.container, 'mov,mp4');
  assert.deepEqual(result.metadata.video.averageFrameRate, { numerator: 30000, denominator: 1001 });
  assert.equal(result.metadata.video.rotationDegrees, -90);
  assert.equal(result.metadata.audio[0].sampleRate, 48000);
});
