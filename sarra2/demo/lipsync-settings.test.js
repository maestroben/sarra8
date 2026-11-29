import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeWorkshopSettings } from './lipsync-settings.js';

test('lipsync settings only accept known finite numbers and bound them', () => {
  assert.deepEqual(sanitizeWorkshopSettings({ gain: 42, gate: -1, atk: NaN, rate: '1', lat: -50, evil: 8 }),
    { gain: 3, gate: 0, lat: -50 });
  assert.deepEqual(sanitizeWorkshopSettings(null), {});
  assert.deepEqual(sanitizeWorkshopSettings([]), {});
});
