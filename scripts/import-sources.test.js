const assert = require('node:assert/strict');
const test = require('node:test');
const { parseFields } = require('./import-ui');
const { parseCapacity, parseSensors } = require('./sync-boards');

test('finder capacities follow wiki counts, pin assignments and optional peripherals', () => {
  const overview = '* Digital inputs: 7\n* Analog inputs: 2\n* Basic outputs: 4 (PWM / level control)\n* LED strip: up to 64 pixels';
  const wiring = [
    '### Rotary encoders', '| Encoder | A | B |', '|--|--|--|', '| 0 | IO1 | IO2 |',
    '### DIN MIDI', '| MIDI In | MIDI Out |', '|--|--|', '| GP1 | GP0 |',
    '### Touchscreen', '| Screen | Pin |', '|--|--|', '| Rx | GP0 |', '| Tx | GP1 |',
    '### I2C', '| SDA | GP2 |'
  ].join('\n');
  const board = { name: 'Test board', midi: 'USB, DIN', osc: 'Ethernet' };
  const expected = {ports:['USB','DIN','OSC'],digital:7,analog:2,encoders:1,outputs:4,pwm:true,pixels:64,touch:true,shared:true,dinCircuit:false,i2c:true};
  assert.deepEqual(parseCapacity(board, overview+'\n'+wiring), expected);
  const updated = wiring.replace('GP1 | GP0', 'GP6 | GP7').replace('| SDA | GP2 |', 'Unavailable');
  const result = parseCapacity(board, overview.replace('64 pixels','32 pixels')+'\n'+updated);
  assert.equal(result.shared,false);
  assert.equal(result.i2c,false);
  assert.equal(result.pixels,32);
  assert.throws(()=>parseCapacity(board, wiring), /missing capacity/);
});

test('sensor list imports complete multiline descriptions and stops at the next section', () => {
  const md = '## Sensors\n\n### New Sensor\n\nReads motion\nover I²C.\n\n* Details\n\n## DIN MIDI\n### Other\n\nText.';
  assert.deepEqual(parseSensors(md), {'New Sensor':'Reads motion over I²C.'});
});

test('reads configurator field metadata without executing Vue code or interpreting dynamic limits as constants', () => {
  const source = `const fields = {
    Switch: { key: 'on', component: FormInputComponent.Toggle, label: "Enabled" },
    Color: { key: "color", component: FormInputComponent.Select, options: [
      {value: Mode.Blue, text: "Blue"}, {value: Mode.Red, text: "Red"},
    ], label: "Color" },
    Length: { key: "length", component: FormInputComponent.Input, min: 1,
      get max(): number { return deviceState.length; }, label: "Length" }
  }; throw new Error("never execute");`;
  assert.deepEqual(parseFields('example.ts',source),{
    on:{label:'Enabled',toggle:true},color:{label:'Color',options:['Blue','Red']},length:{label:'Length',min:1}
  });
  assert.throws(()=>parseFields('example.ts',source.replace('"Red"', 'unknownLabel')), /Expected literal text/);
});
