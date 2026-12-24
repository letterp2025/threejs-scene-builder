import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { create, build } from '../cli/graph.js';
import { definition, defaults } from '../cli/catalog.js';
import { atFrame } from '../cli/browser/motion.js';
import { playbackPlan } from '../cli/playback.js';
import { prepareMedia, adapters } from '../cli/media/runtime.js';
import { render } from '../cli/render.js';
import { exportProfile } from '../cli/media/export.js';

const ffmpeg = (...args) => execFileSync(process.env.THREEJS_FFMPEG || 'ffmpeg', ['-v','error', ...args]);
function item(id, ref, props) {
  const def = definition(ref);
  return { id, ref, version: def.version, props: { ...defaults(def.properties), ...props } };
}

function fixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'video-render-'));
  const sessions = [];
  t.after(async () => {
    await Promise.all(sessions.map(media => media.close()));
    rmSync(dir, { recursive: true, force: true });
  });
  const file = join(dir, 'scene.graph.json');
  ffmpeg('-f','lavfi','-i','testsrc2=size=96x64:rate=30:duration=1',
    '-f','lavfi','-i','sine=duration=1','-c:v','libx264','-c:a','aac',join(dir,'clip.mp4'));
  const graph = create();
  graph.settings = { width: 96, height: 64, frames: 12, fps: '30000/1001' };
  graph.nodes.push(
    item('a','NODE-video-source',{ file: 'clip.mp4', durationFrames: 8 }),
    item('b','NODE-video-source',{ file: 'clip.mp4', startFrame: 3, durationFrames: 9, sourceInSeconds: .5 }),
    item('move','NODE-transform'), item('edit','NODE-transition'),
    item('title','NODE-text',{ text: 'A', size: 20 }), item('merge','NODE-composite')
  );
  graph.timeline.push({ ...item('fade','ANM-transition',{ start: 3, duration: 5 }), target: 'edit' });
  graph.links = [['a.layer','move.source'],['move.layer','edit.from'],['b.layer','edit.to'],
    ['edit.layer','merge.background'],['title.layer','merge.foreground']].map(([from,to]) => ({from,to}));
  graph.output = 'merge.layer';
  writeFileSync(file, JSON.stringify(graph));
  return { dir, file, graph, sessions };
}

test('binary PNG and prefetched pictures preserve every transition frame and pruned endpoints', async t => {
  const { graph, dir, file } = fixture(t);
  const flags = ['THREEJS_EXPORT_OUTPUT_TRANSPORT', 'THREEJS_EXPORT_PICTURE_TRANSPORT',
    'THREEJS_EXPORT_PREFETCH', 'THREEJS_EXPORT_PRUNE_STILL'];
  for (const key of flags) {
    const saved = process.env[key];
    t.after(() => {
      if (saved === undefined) delete process.env[key];
      else process.env[key] = saved;
    });
    delete process.env[key];
  }
  const pixels = path => ffmpeg('-i',join(dir,path),'-f','rawvideo','-pix_fmt','rgba','pipe:1');
  await render(graph,file,2,8,'reference',false,true);
  process.env.THREEJS_EXPORT_OUTPUT_TRANSPORT = 'loopback-png';
  process.env.THREEJS_EXPORT_PICTURE_TRANSPORT = 'loopback-rgba';
  process.env.THREEJS_EXPORT_PREFETCH = '1';
  process.env.THREEJS_EXPORT_PRUNE_STILL = '1';
  const result = await render(graph,file,2,8,'candidate',false,true);
  assert.equal(result.pngOutputTransport.framesReceived,7);
  assert.equal(result.pictureTransport.selected,'loopback-rgba');
  assert.equal(result.performance.prefetch,true);
  for (let frame = 2; frame <= 8; frame++) {
    const name = String(frame).padStart(6,'0') + '.png';
    const expected = pixels(join('reference',name));
    assert.deepEqual(pixels(join('candidate',name)),expected);
    if ([3,5,7].includes(frame)) {
      const still = await render(graph,file,frame,frame,name,false,false);
      assert.equal(still.performance.pruneStill,true);
      assert.deepEqual(pixels(name),expected);
    }
  }
});

test('presentation timestamps survive reverse seeks, overlap and cuts', async t => {
  const { graph, dir, sessions } = fixture(t);
  const play = playbackPlan(graph, dir);
  const open = () => prepareMedia(build(graph,dir), graph);
  const media = await open();
  sessions.push(media);
  const raw = ffmpeg('-i',join(dir,'clip.mp4'),'-f','rawvideo','-pix_fmt','rgba','pipe:1');
  for (const frame of [0, 3, 5, 7, 9, 2, 7, 7]) {
    const { a, b } = await media.frames(frame);
    for (const [picture, index] of [[a,frame < 8 ? frame : null],[b,frame >= 3 ? frame + 12 : null]]) {
      if (index === null) assert.equal(picture, null);
      else assert.deepEqual(Buffer.from(picture.data,'base64'),raw.subarray(index*24576,(index+1)*24576));
    }
    assert.deepEqual(atFrame(play,frame).operations[0].sample, build(graph,dir,frame).operations[0].sample);
  }
  graph.nodes[0].props.durationFrames = 3;
  await assert.rejects(open(), /fade requires a/);
  graph.timeline[0].props.duration = 1;
  const cut = await open();
  sessions.push(cut);
  assert.equal((await cut.frames(2)).b, null);
  assert.equal((await cut.frames(3)).a, null);
  graph.nodes[1].props.sourceInSeconds = .9;
  await assert.rejects(open(), /b .*last video picture/);
});

test('render and mux an inclusive fractional-rate range with audio omission and replaceable adapters', async t => {
  const { graph, dir, file } = fixture(t);
  const original = adapters();
  const tools = adapters({ decoder: {
    id: 'fixture-decoder',
    open(file, { width, height, timeBase }) {
      const pixels = ffmpeg('-i',file,'-pix_fmt','rgba','-f','rawvideo','pipe:1');
      const size = width * height * 4;
      return {
        read(index, pts) {
          return { width, height, timeBase, pts, stride: width * 4, layout: 'top-down',
            pixelFormat: 'rgba8', colorSpace: 'srgb', data: pixels.subarray(size * index, size * (index+1)) };
        },
        close() {}
      };
    }
  },
    muxer: { ...original.muxer, id: 'fixture-muxer' } });
  const previousTransport = process.env.THREEJS_EXPORT_PICTURE_TRANSPORT;
  process.env.THREEJS_EXPORT_PICTURE_TRANSPORT = 'loopback-rgba';
  let result;
  try { result = await render(graph, file, 2, 10, 'out.mp4', false, false, true, tools); }
  finally {
    if (previousTransport === undefined) delete process.env.THREEJS_EXPORT_PICTURE_TRANSPORT;
    else process.env.THREEJS_EXPORT_PICTURE_TRANSPORT = previousTransport;
  }
  const receipt = JSON.parse(readFileSync(result.receipt));
  const { phaseMilliseconds, webglRenderBreakdownMilliseconds: parts } = receipt.performance;
  assert.deepEqual(parts, result.performance.webglRenderBreakdownMilliseconds);
  let browserTotal = 0;
  for (const key of ['renderPreparation', 'graphDraw', 'pngCapture', 'browserBridgeAndSerialization']) {
    assert.ok(Number.isFinite(parts[key]) && parts[key] >= 0, key);
    browserTotal += parts[key];
  }
  assert.ok(phaseMilliseconds.webglRender > 0);
  assert.ok(Math.abs(browserTotal - phaseMilliseconds.webglRender) < 0.01);
  assert.equal(result.pictureTransport.selected, 'loopback-rgba');
  assert.ok(result.pictureTransport.picturesServed > 0);
  assert.deepEqual(receipt.pictureTransport, result.pictureTransport);
  assert.equal(receipt.media.decoder, 'fixture-decoder');
  assert.equal(receipt.encoding.muxer, 'fixture-muxer');
  assert.deepEqual(result.audioOmitted, ['a','b']);
  assert.equal(result.encoding.video.frameCount, 9);
  assert.deepEqual(result.encoding.video.averageFrameRate, { numerator: 30000, denominator: 1001 });
  const pixels = ffmpeg('-i',join(dir,'out.mp4'),'-f','rawvideo','-pix_fmt','rgb24','pipe:1');
  assert.equal(pixels.length, 9*96*64*3);
  for (let i = 0; i < 9; i++) {
    const frame = pixels.subarray(i*96*64*3,(i+1)*96*64*3);
    assert.ok(frame.some((r,j) => j%3 === 0 && r > 225 && frame[j+1] > 225 && frame[j+2] > 225));
  }
});

test('variable picture intervals, unsupported codecs, source context and export preflight', async t => {
  const { graph, dir, sessions } = fixture(t);
  graph.output = 'a.layer';
  graph.timeline = [];
  graph.settings.fps = 30;
  const path = join(dir,'variable.mp4');
  ffmpeg('-i',join(dir,'clip.mp4'),'-an','-vf','select=eq(n\\,0)+eq(n\\,3)+gte(n\\,5)',
    '-fps_mode','vfr','-c:v','libx264',path);
  graph.nodes[0].props.file = 'variable.mp4';
  const tools = adapters();
  const caps = tools.capabilities();
  const plan = build(graph,dir);
  const media = await prepareMedia(plan, graph, tools, caps);
  sessions.push(media);
  const times = [];
  for (const i of [0,1,2,3,4,5,2]) {
    const { a } = await media.frames(i);
    times.push(a.pts * a.timeBase.numerator / a.timeBase.denominator);
  }
  assert.deepEqual(times, [0,0,0,.1,.1,5/30,0]);
  assert.throws(() => exportProfile(graph.settings, 3, { ...caps, encoders: [] }, tools), /libx264/);
  assert.throws(() => exportProfile(graph.settings, 3, { ...caps, muxers: [] }, tools), /MP4/);
  const failed = await prepareMedia(plan, graph, { ...tools, decoder: {
    id: 'fault', open() { throw new Error('decoder unavailable'); }
  } }, caps);
  await assert.rejects(failed.frames(0), /a .*variable.mp4.*frame 0.*decoder unavailable/);
  ffmpeg('-f','lavfi','-i','color=size=16x16:duration=1','-c:v','mpeg4',join(dir,'other.mp4'));
  graph.nodes[0].props.file = 'other.mp4';
  await assert.rejects(prepareMedia(build(graph,dir), graph, tools, caps), /a .*other.mp4.*H.264/);
});

test('media indexing limits concurrency and deduplicates shared assets', async t => {
  const { graph, dir } = fixture(t);
  const secondFile = join(dir, 'clip-copy.mp4');
  ffmpeg('-i', join(dir, 'clip.mp4'), '-c', 'copy', secondFile);
  graph.nodes.find(node => node.id === 'b').props.file = 'clip-copy.mp4';
  graph.nodes.push(item('c', 'NODE-video-source', { file: 'clip.mp4', durationFrames: 8 }),
    item('edit2', 'NODE-transition'));
  graph.links = graph.links.filter(link => link.to !== 'merge.background');
  graph.links.push({ from: 'c.layer', to: 'edit2.from' }, { from: 'edit.layer', to: 'edit2.to' });
  graph.output = 'edit2.layer';
  const base = adapters();
  let active = 0, maximum = 0, calls = 0;
  const tools = { ...base, probe: {
    inspect() { return { version: 'fixture', metadata: {
      container: 'mov,mp4', video: { streamIndex: 0, codec: 'h264', width: 96, height: 64,
        rotationDegrees: 0, timeBase: { numerator: 1, denominator: 30 }, durationTicks: 30,
        durationSeconds: 1, frameCount: 30 }, audio: []
    } }; },
    async index() {
      calls++;
      maximum = Math.max(maximum, ++active);
      await new Promise(resolve => setTimeout(resolve, 30));
      active--;
      return Array.from({ length: 30 }, (_, i) => ({ pts: i, duration: 1, width: 96, height: 64 }));
    }
  } };
  const media = await prepareMedia(build(graph, dir), graph, tools, { decoders: ['h264'] });
  await media.close();
  assert.equal(calls, 2);
  assert.equal(maximum, 2);
});

test('an encoder failure preserves the existing destination and removes the partial movie', async t => {
  const { file, graph, dir } = fixture(t);
  const tools = adapters();
  const encoder = tools.encoder;
  tools.encoder = {
    ...encoder,
    open(profile) {
      const session = encoder.open(profile);
      return { ...session, async write(frame) {
        await session.write(frame);
        throw new Error('encoder stopped');
      } };
    }
  };
  const output = join(dir, 'existing.mp4');
  writeFileSync(output, 'original');
  const files = readdirSync(dir);
  await assert.rejects(render(graph,file,0,2,output,false,false,true,tools), /existing.mp4.*encoder stopped/);
  assert.equal(readFileSync(output, 'utf8'), 'original');
  assert.deepEqual(readdirSync(dir), files);
});
