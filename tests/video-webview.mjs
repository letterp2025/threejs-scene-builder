// Windows smoke check for the built Tauri debug app. Use an isolated WebView2 profile.
import { execFileSync, spawn } from 'node:child_process';
import { chromium } from 'playwright-core';
import { once } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';

const dir = mkdtempSync(join(tmpdir(), 'scene-webview-'));
const file = join(dir, 'scene.graph.json');
const cli = (cmd,...args) => JSON.parse(execFileSync(process.execPath,['cli/main.js',cmd,file,...args], {maxBuffer: 8 << 20}));
const profile = join(dir,'profile');
const ffmpeg = (...args) => execFileSync(process.env.THREEJS_FFMPEG || 'ffmpeg',['-v','error',...args]);
let app, browser;
try {
  ffmpeg('-f','lavfi','-i','testsrc2=size=320x180:rate=30:duration=2','-c:v','libx264',join(dir,'sample.mp4'));
  cli('new','width=320','height=180','fps=30','frames=30');
  cli('add','a','NODE-video-source','file=sample.mp4');
  cli('add','b','NODE-video-source','file=sample.mp4','sourceInSeconds=0.5');
  cli('add','edit','NODE-transition');
  cli('connect','a.layer','edit.from');
  cli('connect','b.layer','edit.to');
  cli('animate','fade','ANM-transition','edit','start=10','duration=11');
  cli('output','edit.layer');
  const socket = createServer().listen(0, '127.0.0.1');
  await once(socket, 'listening');
  const { port } = socket.address();
  await new Promise(resolve => socket.close(resolve));
  app = spawn('gui/src-tauri/target/debug/threejs-scene-builder.exe',[file], {
    windowsHide: true, stdio: 'inherit', env: { ...process.env, WEBVIEW2_USER_DATA_FOLDER: profile,
      WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: '--remote-debugging-port=' + port }
  });
  const endpoint = 'http://127.0.0.1:' + port;
  for (let i=0; i<100; i++) {
    await delay(150);
    try { if ((await fetch(endpoint + '/json/version')).ok) break; } catch {}
  }
  browser = await chromium.connectOverCDP(endpoint);
  const context = browser.contexts()[0];
  const page = context.pages()[0] ?? await context.waitForEvent('page');
  page.setDefaultTimeout(15000);
  page.on('pageerror', error => console.error(error.message));
  await page.waitForSelector('#frame:enabled').catch(async e => { throw new Error(await page.textContent('#status') + ' ' + e); });
  console.log(browser.version(), await page.textContent('#status'));
  await page.evaluate(() => {
    const proto = WebGL2RenderingContext.prototype;
    const draw = proto.drawElements;
    proto.drawElements = function(...args) {
      draw.apply(this,args);
      if (!this.getParameter(this.FRAMEBUFFER_BINDING)) window.snapshot = this.canvas.toDataURL().split(',')[1];
    };
  });
  const rgb = data => execFileSync(process.env.THREEJS_FFMPEG || 'ffmpeg',
    ['-v','error','-i','pipe:0','-pix_fmt','rgb24','-f','rawvideo','pipe:1'], {input:Buffer.from(data,'base64')});
  for (const [width,height,fps] of [[320,180,'30'],[180,320,'24000/1001']]) {
    if (width === 180) {
      cli('settings','width=180','height=320','fps=' + fps);
      await page.click('#file');
      await page.click('#reload');
      await page.waitForSelector('body:not([aria-busy])');
    }
    for (const frame of [10,15,20,3,15]) {
      const start = performance.now();
      await page.evaluate(frame => {
        window.snapshot = null;
        const slider = document.getElementById('frame');
        slider.value = frame;
        slider.dispatchEvent(new Event('input'));
      }, frame);
      await page.waitForFunction(() => window.snapshot);
      const elapsed = Math.round(performance.now()-start);
      const actual = rgb(await page.evaluate(() => window.snapshot));
      const expected = rgb(cli('snapshot',String(frame)).png);
      assert.equal(actual.length,width*height*3);
      let max = 0;
      actual.forEach((c,i) => { max = Math.max(max,Math.abs(c-expected[i])); });
      console.log({width,height,fps,frame,elapsed,max});
      assert.ok(max <= 2);
    }
    const output = join(dir,width+'.mp4');
    const result = await page.evaluate(args => window.__TAURI__.core.invoke('scene',{args}),
      ['export',file,'0','29',output]);
    assert.equal(result.encoding.video.frameCount,30);
    console.log(result.encoding.video.averageFrameRate,result.encoding.video.durationSeconds);
  }
  await page.click('#play');
  await page.waitForFunction(() => document.getElementById('frame').value === '29');
  assert.equal(await page.getAttribute('#play','aria-label'),'Play');
  await page.click('#libraryTab');
  await page.fill('#search','video source');
  page.once('dialog', dialog => dialog.accept('sample.mp4'));
  await page.locator('#catalog .node').first().click();
  await page.waitForSelector('#inspector [name=durationFrames]');
  await page.fill('#inspector [name=durationFrames]', '12');
  await page.fill('#inspector [name=startFrame]', '4');
  await page.fill('#inspector [name=sourceInSeconds]', '0.125');
  await page.click('#inspector .primary');
  await page.waitForSelector('body:not([aria-busy])');
  assert.deepEqual(cli('read').graph.nodes.at(-1).props,
    { file: 'sample.mp4', durationFrames: 12, startFrame: 4, sourceInSeconds: .125 });
  for (const name of ['Detach Preview', 'Dock Preview']) {
    await page.click('#view');
    await page.getByRole('menuitem', { name, exact: true }).click();
    await page.waitForSelector('body:not([aria-busy])');
    assert.equal(await page.textContent('#status'),'Ready');
  }
} finally {
  await browser?.close();
  if (app && app.exitCode === null) {
    const end = once(app,'exit');
    app.kill();
    await end;
  }
  await delay(800);
  rmSync(dir,{recursive:true,force:true,maxRetries:6,retryDelay:300});
}
