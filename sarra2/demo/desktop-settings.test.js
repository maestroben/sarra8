import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// Exercise the actual browser module with minimal DOM and BroadcastChannel.
test('desktop slider broadcasts and saves only changed keys, keeping external settings and mappings', async () => {
  const saved = new Map([['lipcfg', JSON.stringify({ gain: 2.5, jawG: 1.2, sharp: 3.4, map: { A: { aa: 0.8 } } })]]);
  const messages = [], nodes = new Map(), listeners = new Map();
  class Element {
    constructor(tag) { this.tag = tag; this.children = []; this.dataset = {}; this.events = {}; }
    append(...children) { for (const child of children) { child.parentElement = this; this.children.push(child); } }
    setAttribute() {}
    addEventListener(name, fn) { this.events[name] = fn; }
    querySelector(tag) { for (const child of this.children) { if (child.tag === tag) return child; const found = child.querySelector(tag); if (found) return found; } return null; }
    find(predicate) { if (predicate(this)) return this; for (const child of this.children) { const found = child.find(predicate); if (found) return found; } return null; }
  }
  for (const id of ['natural-status', 'natural-lipsync-groups', 'natural-reset', 'natural-save', 'natural-test']) nodes.set(id, new Element('div'));
  const old = { document: globalThis.document, window: globalThis.window, localStorage: globalThis.localStorage, BroadcastChannel: globalThis.BroadcastChannel };
  try {
    globalThis.document = { getElementById: id => nodes.get(id), createElement: tag => new Element(tag) };
    globalThis.window = { addEventListener: (name, fn) => listeners.set(name, fn) };
    globalThis.localStorage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
    globalThis.BroadcastChannel = class { postMessage(msg) { messages.push(msg); } };
    let code = await readFile(new URL('../desktop/settings-lipsync.js', import.meta.url), 'utf8');
    code = code.replace("'../audio/profile.js'", JSON.stringify(new URL('../audio/profile.js', import.meta.url).href));
    await import(`data:text/javascript;base64,${Buffer.from(code).toString('base64')}`);
    const group = nodes.get('natural-lipsync-groups');
    const row = group.find(el => el.dataset.naturalKey === 'atk');
    const input = row.querySelector('input'); input.value = '22'; input.events.input();
    assert.deepEqual(messages.at(-1), { type: 'lipcfg', cfg: { atk: 22 } });
    // A concurrent settings window updates an unrelated gain before the debounce.
    saved.set('lipcfg', JSON.stringify({ ...JSON.parse(saved.get('lipcfg')), gain: 2.7 }));
    await new Promise(resolve => setTimeout(resolve, 160));
    const result = JSON.parse(saved.get('lipcfg'));
    assert.equal(result.atk, 22);
    assert.equal(result.gain, 2.7);
    assert.equal(result.jawG, 1.2);
    assert.equal(result.sharp, 3.4);
    assert.deepEqual(result.map, { A: { aa: 0.8 } });
    assert.equal(result.articulationBoost, undefined);
  } finally {
    for (const [key, value] of Object.entries(old)) {
      if (value === undefined) delete globalThis[key]; else globalThis[key] = value;
    }
  }
});
