const assert = require('node:assert/strict');
const test = require('node:test');
const { proximityValue } = require('../js/sensor-sketches');

function reading(raw, lower, upper, gain = '4x') {
  return proximityValue(raw / 255, {
    apds9960ProximityGain: gain,
    apds9960ProximityLowerValue: lower,
    apds9960ProximityUpperValue: upper
  });
}

test('changing either calibration endpoint remaps the same hand position', () => {
  assert.equal(reading(128, 0, 255), 128);
  assert.equal(reading(128, 0, 211), 154);
  assert.equal(reading(128, 30, 211), 138);
});

test('APDS-9960 mapping clamps, inverts, and thresholds like the firmware', () => {
  for (const [raw, forward, reverse] of [[29, 0, 255], [115, 127, 128], [201, 255, 0]]) {
    assert.equal(reading(raw, 30, 200), forward);
    assert.equal(reading(raw, 200, 30), reverse);
  }
  assert.equal(reading(29, 30, 30), 0);
  assert.equal(reading(30, 30, 30), 255);
});

test('gain acts on the raw reading before calibration', () => {
  assert.deepEqual(['1x', '2x', '4x', '8x'].map(gain => reading(128, 0, 255, gain)), [32, 64, 128, 255]);
});
