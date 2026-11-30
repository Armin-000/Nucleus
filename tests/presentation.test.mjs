import {test} from 'node:test';
import assert from 'node:assert/strict';
import {displayLabel,optionLabel} from '../app/src/features/sidebar/labels.ts';
test('format API labels without changing underlying identity or inventing options', () => {
  assert.equal(displayLabel('Battery_Slot'),'Battery Slot');
  assert.equal(optionLabel('Battery_Disposable','Battery'),'Disposable');
  assert.equal(optionLabel('Long','Battery'),'Long');
  assert.equal(optionLabel('BatteryLong','Battery'),'BatteryLong');
});
