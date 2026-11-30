// src/features/screen-vision/__tests__/intents.test.js

import { strict as assert } from 'node:assert';
import { matchIntent, normalizeText } from '../intents.ts';

export function runTests() {
  console.log('Running screen-vision intent tests...');

  // Normalization
  assert.equal(normalizeText('Sarra, Regarde mon Écran !'), 'sarra regarde mon ecran');

  // Intents
  assert.equal(matchIntent('Sarra regarde mon écran'), 'screen.watch.start');
  assert.equal(matchIntent('ouvre les yeux'), 'screen.watch.start');
  assert.equal(matchIntent('qu est ce que tu vois sur cet écran ?'), 'screen.look.now');
  assert.equal(matchIntent('arrête de regarder'), 'screen.watch.stop');
  assert.equal(matchIntent('ferme les yeux'), 'screen.watch.stop');
  assert.equal(matchIntent('tu vois mon écran ?'), 'screen.status');
  assert.equal(matchIntent('bonjour sarra'), 'none');

  console.log('All screen-vision intent tests passed successfully.');
}

runTests();