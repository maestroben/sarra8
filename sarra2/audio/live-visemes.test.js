import test from 'node:test';
import assert from 'node:assert/strict';
import { createLiveAudioDetector, mapLiveVisemes, preserveLiveCursor } from './live-visemes.js';

test('audio visemes map to the actual Sarra channels; silence and invalid data remain safe', () => {
  const frame = mapLiveVisemes({ viseme_aa: 0.65, viseme_PP: 0.75, viseme_FF: NaN, viseme_CH: 0.65 }, 0.5);
  assert.deepEqual(frame.targets, [0.5, 0, 0, 0, 0, 0.5, 0]);
  assert.equal(frame.extra.CH, 0.5);
  assert.deepEqual(mapLiveVisemes({viseme_aa: 4}, 0).targets, Array(7).fill(0));
  assert.equal(mapLiveVisemes({viseme_aa: 4}, 1).targets[0], 1);
});

test('expanding a transcript cannot artificially advance playback', () => {
  assert.equal(preserveLiveCursor(5.2, 20), 5.2);
  assert.equal(preserveLiveCursor(5.2, 0), 0);
  assert.ok(preserveLiveCursor(8, 5) < 5);
});

function fixture() {
  const log = [], instance = {};
  const context = { audioWorklet: { addModule: async url => log.push(['worklet', url]) } };
  const input = { connect: node => log.push(['connect', node]), disconnect: node => log.push(['disconnect', node]) };
  class HeadAudio {
    constructor() { Object.assign(instance, { node: this }); this.visemeAlphas = [0, 0]; this.port = { close: () => log.push('close port') }; }
    async loadModel(url) { log.push(['model', url]); }
    update(dt) { this.onvalue('viseme_aa', 0.65); log.push(['update', dt]); }
    stop() { log.push('stop'); }
    start() { log.push('start'); }
    disconnect() { log.push('disconnect node'); }
  }
  return { context, input, log, instance, loadClass: async () => HeadAudio };
}

test('detector connects only output analyser, handles silence, interruption and close', async () => {
  const f = fixture();
  const detector = await createLiveAudioDetector(f);
  assert.equal(detector.sample(1 / 60, 1), null);
  f.instance.node.onstarted();
  assert.equal(detector.sample(1 / 60, 0.5).targets[0], 0.5);
  detector.clear();
  assert.equal(detector.sample(1 / 60, 1), null);
  detector.close(); detector.close();
  assert.equal(f.log.filter(x => x === 'close port').length, 1);
  assert.ok(f.log.some(x => Array.isArray(x) && x[0] === 'disconnect'));
});

test('a cancelled session during model load never connects the detector', async () => {
  const f = fixture();
  let finish, current = true;
  class SlowHeadAudio {
    constructor() { this.port = { close() {} }; }
    loadModel() { return new Promise(resolve => { finish = resolve; }); }
    stop() {} disconnect() {}
  }
  const promise = createLiveAudioDetector({ ...f, isCurrent: () => current, loadClass: async () => SlowHeadAudio });
  await new Promise(resolve => setImmediate(resolve));
  current = false; finish();
  assert.equal(await promise, null);
  assert.equal(f.log.some(x => Array.isArray(x) && x[0] === 'connect'), false);
});

test('processor error closes detector and makes historical fallback available', async () => {
  const f = fixture(); let failure;
  const detector = await createLiveAudioDetector({ ...f, onFailure: error => { failure = error; } });
  f.instance.node.onprocessorerror();
  assert.match(failure.message, /historique/);
  assert.equal(detector.sample(0.016, 1), null);
});

test('no AudioWorklet or failed model loading is reported without connecting audio', async () => {
  await assert.rejects(createLiveAudioDetector({ context: {}, input: {} }), /AudioWorklet/);
  const f = fixture();
  class BadModel {
    constructor() { this.port = { close() {} }; }
    async loadModel() { throw new Error('missing model'); }
    stop() {} disconnect() {}
  }
  await assert.rejects(createLiveAudioDetector({ ...f, loadClass: async () => BadModel }), /missing model/);
  assert.equal(f.log.some(x => Array.isArray(x) && x[0] === 'connect'), false);
});
