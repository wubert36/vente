import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fitSize } from '../js/images.js';

test('fitSize réduit le grand côté à 1600', () => assert.deepEqual(fitSize(4000, 3000), { w: 1600, h: 1200 }));
test('fitSize portrait', () => assert.deepEqual(fitSize(3000, 4000), { w: 1200, h: 1600 }));
test('fitSize laisse les petites images', () => assert.deepEqual(fitSize(800, 600), { w: 800, h: 600 }));
