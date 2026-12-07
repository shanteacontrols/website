(() => {
  const root = document.getElementById('od-work');
  const el = (id) => root.querySelector('#od-' + id);
  const boards = JSON.parse(document.getElementById('od-catalog').textContent).map(
    ({ capacity, ...model }) => ({ ...model, ...capacity })
  );

  const wiki = 'https://github.com/shanteacontrols/OpenDeck/wiki/';
  const demos = {
    button: [
      'Buttons',
      'Trigger a drum pad',
      'Press the pad to send a note. Press again to release it.',
      'USB',
      'Note gate'
    ],
    encoder: [
      'Encoders',
      'Turn the pan encoder',
      'Step left or right to move the sound across the stereo field.',
      'DIN',
      'Pan position'
    ],
    pot: [
      'Potentiometers',
      'Turn the potentiometer',
      'Turn the knob and reverse its mapping with the configurator’s Invert direction setting.',
      'USB',
      'Knob position'
    ],
    fsr: [
      'Pressure pads',
      'Play with pressure',
      'Change the pressure to preview the note velocity of the next strike. Release the pad at zero.',
      'USB',
      'Pad pressure'
    ],
    proximity: [
      'Proximity',
      'Open the proximity bloom',
      'Bring a virtual hand closer to the APDS-9960. Its reading opens the flower in the receiving visual.',
      'OSC',
      'Hand proximity'
    ],
    depth: [
      'Distance',
      'Distance heatmap',
      'Move a hand through the VL53L5CX field of view.',
      'OSC',
      'Hand height'
    ],
    tilt: [
      'Orientation',
      'Orientation cube',
      'Rotate the BNO085 to explore its three axes.',
      'OSC',
      'Sensor orientation'
    ],
    touch: [
      'Touchscreen',
      'Play the Bergamot touchscreen',
      'Press a control on the original panel.',
      'USB',
      'Touch pad'
    ],
    led: [
      'PWM outputs',
      'Dim an indicator',
      'Send a level to a PWM-capable output and watch the LED respond.',
      'OSC',
      'Output level'
    ],
    strip: [
      'LED strips',
      'Test an LED strip',
      'Select a pixel, then set its color. Other pixels keep their last color.',
      'OSC',
      'Pixel color'
    ],
    oled: ['OLED display', 'OLED display'],
    relay: [
      'On/off outputs',
      'Switch a stage lamp',
      'Toggle the simulated output. A relay driver switches the lamp between off and on.',
      'OSC',
      'Output state'
    ]
  };
  const terminalSets = [
    ['button', 'encoder', 'pot', 'fsr', 'proximity', 'depth', 'tilt', 'touch'],
    ['led', 'strip', 'relay', 'oled']
  ];
  const portNames = { USB: 'USB MIDI', DIN: 'DIN MIDI', BLE: 'BLE MIDI', OSC: 'Ethernet OSC' };
  const byName = new Intl.Collator('en', { sensitivity: 'base', numeric: true });
  const cycleBoards = boards.slice().sort((a, b) => byName.compare(a.name, b.name));
  let board = cycleBoards.find(b => b.slug === 'Official-OpenDeck-L-boards') || cycleBoards[0];
  let boardCycle;
  // Stacking every card in one grid cell reserves room for the longest board name.
  const boardCards = new Map(boards.map(model => {
    const card = el('board-card').content.firstElementChild.cloneNode(true);
    card.querySelector('strong').textContent = model.name;
    el('board-finder').append(card);
    return [model, card];
  }));
  const channelNames = {
    button: 'Switch',
    encoder: 'Encoder',
    pot: 'Potentiometer',
    fsr: 'Pad'
  };
  const outputNames = { led: 'PWM output', relay: 'On/off output', strip: 'Pixel' };
  const channelUnits = {
    button: 'switch input',
    encoder: 'encoder',
    pot: 'analog input',
    fsr: 'analog input',
    led: 'PWM output',
    relay: 'on/off output'
  };
  function capacity(id) {
    switch (id) {
      case 'button':
        return board.digital + board.analog;
      case 'encoder':
        return board.encoders;
      case 'pot':
      case 'fsr':
        return board.analog;
      case 'led':
        return board.pwm ? board.outputs : 0;
      case 'relay':
        return board.outputs;
      case 'strip':
        return board.pixels;
      case 'touch':
        return Number(board.touch);
      case 'oled':
        return Number(board.i2c);
      default:
        return Number(board.i2c && board.ports.includes('OSC') && Boolean(sensorModels[demoSensors[id]]));
    }
  }
  function selectBoard(nextBoard, animate = false) {
    const previous = boardCards.get(board);
    previous.setAttribute('aria-hidden', 'true');
    previous.querySelector('strong').removeAttribute('id');
    board = nextBoard;
    el('board-finder').setAttribute('aria-label', board.name + ' · Open board finder');
    const current = boardCards.get(board);
    const photo = current.querySelector('img');
    if (board.photo && !photo.hasAttribute('src')) photo.src = board.photo;
    current.removeAttribute('aria-hidden');
    current.querySelector('strong').id = 'od-current-board';
    for (const jack of root.querySelectorAll('.jack')) {
      const id = jack.dataset.terminal,
        count = capacity(id);
      jack.disabled = !count;
      const badge = jack.querySelector('small');
      const nextCount = channelUnits[id] && count ? String(count) : '';
      if (animate && nextCount !== badge.textContent) badge.dataset.previous = badge.textContent;
      badge.firstElementChild.textContent = nextCount;
    }
    for (const node of el('map').querySelectorAll('[data-transport]')) {
      node.setAttribute('aria-disabled', String(!board.ports.includes(node.dataset.transport)));
    }
    for (const { terminal, path } of connections) {
      const unavailable = terminal.disabled || terminal.getAttribute('aria-disabled') === 'true';
      path.classList.toggle('unavailable', unavailable);
      if (unavailable) path.classList.remove('hot');
    }
    if (!animate) drawWires();
  }
  function cycleBoard() {
    // Keep an interaction target stable while it is pressed or has keyboard focus.
    if (document.hidden || el('map').querySelector('button:active, button:focus-visible')) return;
    finishBoardSwap();
    const outgoing = boardCards.get(board);
    const animate = Boolean(outgoing.animate) && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const oldWires = animate ? wireLayer.cloneNode(true) : null;
    selectBoard(cycleBoards[(cycleBoards.indexOf(board) + 1) % cycleBoards.length], animate);
    if (!animate) return;
    wireLayer.after(oldWires);
    connections.forEach(({ path }, i) => {
      const old = oldWires.children[i];
      if (old.classList.contains('unavailable') !== path.classList.contains('unavailable')) {
        (old.classList.contains('unavailable') ? path : old).classList.add('reconnect');
      }
    });
    oldWires.classList.add('departing');
    el('map').classList.add('swapping');
    const timing = { duration: 950, easing: 'cubic-bezier(.35,0,.2,1)' };
    const departure = outgoing.animate([
      { visibility: 'visible', opacity: 1, transform: 'none' },
      { visibility: 'visible', opacity: 0, transform: 'translateY(30%) scale(.94)' }
    ], timing);
    const arrival = boardCards.get(board).animate([
      { opacity: 0, transform: 'translateY(-95%) scale(.96)' },
      { opacity: 1, offset: .35 },
      { opacity: 1, transform: 'none' }
    ], timing);
    wireSwap = { outgoing, oldWires, departure, arrival };
    arrival.onfinish = finishBoardSwap;
    function trackCards() {
      drawWires();
      wireFrame = requestAnimationFrame(trackCards);
    }
    trackCards();
  }
  function finishBoardSwap() {
    if (!wireSwap) return;
    cancelAnimationFrame(wireFrame);
    wireSwap.arrival.onfinish = null;
    wireSwap.arrival.cancel();
    wireSwap.departure.cancel();
    wireSwap.oldWires.remove();
    wireSwap = null;
    wireLayer.style.removeProperty('opacity');
    el('map').classList.remove('swapping');
    for (const { path } of connections) path.classList.remove('reconnect');
    el('map').querySelectorAll('small[data-previous]').forEach(badge => delete badge.dataset.previous);
    drawWires();
  }
  const portHelp = {
    USB: 'A wired connection to a computer',
    DIN: 'A MIDI cable to an instrument',
    BLE: 'Wireless MIDI over Bluetooth',
    OSC: 'OSC for sensors and show control. Includes WebSockets for board configuration.'
  };
  const keys = ['switches', 'encoders', 'analog', 'outputs', 'pwm', 'pixels'];
  const labels = {
    switches: 'Buttons and switches',
    encoders: 'Rotary encoders',
    analog: 'Pots, faders and FSRs',
    outputs: 'On/off outputs',
    pwm: 'PWM outputs',
    pixels: 'WS2812 strip pixels'
  };
  const sensorModels = JSON.parse(document.getElementById('od-sensor-models').textContent);
  const demoSensors = { proximity: 'APDS-9960', depth: 'VL53L5CX', tilt: 'BNO085' };
  // Both distance sensors occupy I²C address 0x29.
  const distancePeer = { VL53L4CX: 'VL53L5CX', VL53L5CX: 'VL53L4CX' };
  const fresh = () => ({
    ports: [],
    sensors: new Set(),
    switches: 0,
    encoders: 0,
    analog: 0,
    outputs: 0,
    pwm: 0,
    pixels: 0,
    touch: false,
    oled: false
  });
  let req = fresh(),
    step = 0,
    visibleCount = 4;
  let kind, port;
  const actions = (host, text, callback, css = 'outline') => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = css;
    b.textContent = text;
    b.addEventListener('click', callback);
    host.append(b);
    return b;
  };
  let reveal;
  let activePane = el('home');
  const navigate = (page, focusTarget, row) => {
    if (page !== 'demo' && oled) oled.stop();
    const destination = el(page);
    const opening = page !== 'home';
    if (opening) {
      clearInterval(boardCycle);
      finishBoardSwap();
    }
    const overlay = opening ? destination : activePane;
    const underlay = row && row.closest('#od-work > section');
    const animate = row && overlay.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
    const interruptedClip = reveal && reveal.effect.target === overlay ? getComputedStyle(overlay).clipPath : null;
    if (reveal) {
      reveal.onfinish = null;
      reveal.cancel();
      reveal = null;
    }
    activePane = destination;
    for (const pane of [el('home'), el('demo'), el('wizard')]) {
      pane.hidden = pane !== destination && !(animate && (pane === overlay || pane === underlay));
      pane.inert = pane !== destination;
    }
    if (!el('home').hidden) drawWires();
    if (page === 'wizard') renderWizard();
    if (focusTarget) focusInFrame(focusTarget, !(row && !opening));
    if (!animate) return;

    const frame = overlay.getBoundingClientRect(), tile = row.getBoundingClientRect();
    const inset = [tile.top - frame.top, frame.right - tile.right,
      frame.bottom - tile.bottom, tile.left - frame.left].map(value => Math.max(0, value) + 'px');
    const collapsed = 'inset(' + inset.join(' ') + ' round 4px)';
    const expanded = 'inset(0px 0px 0px 0px round 0px)';
    reveal = overlay.animate([
      { clipPath: interruptedClip || (opening ? collapsed : expanded) },
      { clipPath: opening ? expanded : collapsed }
    ], { duration: opening ? 300 : 230, easing: 'cubic-bezier(.22,.75,.22,1)' });
    reveal.onfinish = () => {
      (opening ? underlay : overlay).hidden = true;
      reveal = null;
    };
  };
  function focusInFrame(target, resetScroll = true) {
    const pane = target.closest('.demo-content, #od-work > section');
    if (resetScroll) pane.scrollTop = 0;
    target.focus({ preventScroll: true });
    const bounds = target.getBoundingClientRect();
    const bottom = pane.getBoundingClientRect().bottom;
    if (bounds.bottom > bottom) pane.scrollTop += bounds.bottom - bottom + 8;
  }
  let finderOrigin;
  function openFinder(origin) {
    finderOrigin = origin;
    step = 0;
    visibleCount = 4;
    navigate('wizard', el('question'), finderOrigin);
  }
  function returnFromFinder() {
    navigate('home', finderOrigin, finderOrigin);
  }
  document.getElementById('find-board').addEventListener('click', () => {
    openFinder(el('header-finder'));
    const headerBottom = document.querySelector('.masthead').getBoundingClientRect().bottom;
    window.scrollBy({ top: root.getBoundingClientRect().top - headerBottom - 16, behavior: 'instant' });
  });
  for (const trigger of [el('header-finder'), el('board-finder')]) {
    trigger.addEventListener('click', () => openFinder(trigger));
  }
  el('finder-back').addEventListener('click', () => {
    if (step === 0) returnFromFinder();
    else changeStep(step - 1);
  });
  el('demo-back').addEventListener('click', () => {
    const row = root.querySelector('[data-terminal="' + kind + '"]');
    navigate('home', row, row);
  });
  el('question').tabIndex = -1;

  const svgNS = 'http://www.w3.org/2000/svg';
  const wireLayer = document.createElementNS(svgNS, 'g');
  el('map').querySelector('.wires').append(wireLayer);
  const connections = [];
  let wireSwap, wireFrame;
  function connect(terminal, side, index, total) {
    const path = document.createElementNS(svgNS, 'path');
    path.setAttribute('pathLength', '1');
    if (side === 'bottom') path.classList.add('transport-wire');
    else path.dataset.wire = terminal.dataset.terminal;
    wireLayer.append(path);
    connections.push({ terminal, side, fraction: (index + 1) / (total + 1), path });
    return path;
  }
  function wireCurve(node, terminal, side, fraction, base) {
    if (side === 'bottom') {
      const x = node.left - base.left + node.width * fraction, y = node.bottom - base.top;
      const endX = terminal.left - base.left + terminal.width / 2, endY = terminal.top - base.top;
      const fan = Math.min(44, endY - y), bend = endY - fan / 2;
      return `M ${x} ${y} V ${endY - fan} C ${x} ${bend}, ${endX} ${bend}, ${endX} ${endY}`;
    }
    const x = node[side] - base.left, y = node.top - base.top + node.height * fraction;
    const endX = (side === 'left' ? terminal.right : terminal.left) - base.left;
    const endY = terminal.top - base.top + terminal.height / 2, mid = (x + endX) / 2;
    return `M ${x} ${y} C ${mid} ${y}, ${mid} ${endY}, ${endX} ${endY}`;
  }
  function drawWires() {
    if (el('home').hidden) return;
    const base = el('map').getBoundingClientRect();
    const card = boardCards.get(board), node = card.querySelector('.board-frame').getBoundingClientRect();
    const outgoing = wireSwap && wireSwap.outgoing.querySelector('.board-frame').getBoundingClientRect();
    const terminals = connections.map(({ terminal }) => terminal.getBoundingClientRect());
    if (wireSwap) {
      wireLayer.style.opacity = getComputedStyle(card).opacity;
      wireSwap.oldWires.style.opacity = getComputedStyle(wireSwap.outgoing).opacity;
    }
    connections.forEach(({ path, side, fraction }, i) => {
      path.setAttribute('d', wireCurve(node, terminals[i], side, fraction, base));
      if (wireSwap) wireSwap.oldWires.children[i].setAttribute('d', wireCurve(outgoing, terminals[i], side, fraction, base));
    });
  }
  for (const [side, ids] of terminalSets.entries()) {
    for (const [i, id] of ids.entries()) {
      const b = actions(el(side ? 'outputs' : 'inputs'), demos[id][0], () => openDemo(id), 'jack');
      const label = document.createElement('span');
      label.textContent = b.textContent;
      b.replaceChildren(label);
      const badge = document.createElement('small');
      badge.setAttribute('aria-hidden', 'true');
      badge.append(document.createElement('span'));
      b.append(badge);
      const iconName = { fsr: 'pot', proximity: 'near-field', led: 'pwm', oled: 'proximity' }[id] || id;
      const icon = root.querySelector('template[data-icon="' + iconName + '"]');
      if (icon) b.prepend(icon.content.cloneNode(true));
      b.dataset.terminal = id;
      const wire = connect(b, side ? 'right' : 'left', i, ids.length);
      const highlight = (active) => {
        wire.classList.toggle('hot', active && !b.disabled);
      };
      for (const event of ['focus', 'mouseenter']) b.addEventListener(event, () => highlight(true));
      for (const event of ['blur', 'mouseleave']) b.addEventListener(event, () => highlight(false));
    }
  }
  const transports = el('map').querySelectorAll('[data-transport]');
  transports.forEach((terminal, i) => connect(terminal, 'bottom', i, transports.length));
  const wireLayout = new ResizeObserver(drawWires);
  wireLayout.observe(el('map'));
  wireLayout.observe(el('board-finder'));
  for (const { terminal } of connections) wireLayout.observe(terminal);
  const schema = JSON.parse(document.getElementById('od-field-schema').textContent);
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
  const padDefaults = (i) => ({
    type: 'Momentary',
    messageType: 'Note',
    midiId: i % 128,
    value: 127,
    midiChannel: 1,
    buttonChangesScreen: false,
    screenToSwitchTo: 1
  });
  const defaults = {
    button: padDefaults(0),
    touch: {
      enableTouchscreen: true,
      touchscreenBrightness: '100%',
      initialScreen: 1
    },
    pot: {
      enabled: false,
      invert: false,
      lowerAdcOffset: 0,
      upperAdcOffset: 0,
      type: 'Control change 7-bit',
      midiIdLSB: 0,
      lowerLimitLSB: 0,
      upperLimitLSB: 127,
      midiChannel: 1
    },
    encoder: {
      enabled: false,
      invertState: false,
      encodingMode: 'Control change - 7Fh01h',
      midiChannel: 1,
      midiIdLSB: 0,
      lowerLimit: 0,
      upperLimit: 16383,
      acceleration: 'Disabled'
    },
    fsr: {
      enabled: false,
      invert: false,
      type: 'FSR',
      lowerAdcOffset: 0,
      upperAdcOffset: 0,
      midiIdLSB: 0,
      midiChannel: 1
    },
    oled: { displayController: 'SSD1306', displayResolution: '128x64', deviceInfoStartup: false,
      midiEventRetentionTime: '0', alternateMidiNoteDisplay: false, sample: 'Note On' },
    proximity: {
      apds9960ProximityGestureMode: 'Disabled',
      apds9960ProximityGain: '4x',
      apds9960ProximityLowerValue: 0,
      apds9960ProximityUpperValue: 255,
      invertApds9960GestureX: false
    },
    depth: {
      vl53l5cxResolution: '8x8',
      vl53l5cxOutputMode: 'Disabled',
      vl53l5cxDistanceLowerValue: 0,
      vl53l5cxDistanceUpperValue: 0
    },
    tilt: { enableBno085Euler: false, enableBno085Quaternion: false, enableBno085Gravity: false }
  };
  const instrumentHints = {
    touch: 'Press any button on the Bergamot example layout. Use its settings to change the message it sends.',
    button:
      'Press a switch to play it and edit its mapping. Set Type to Latching to toggle it on each press.',
    pot: 'Enable a potentiometer in Mapping, then drag up or down to turn it.',
    encoder:
      'Enable an encoder in Mapping, then scroll or drag up and down. Arrow keys turn it one click at a time.',
    fsr: 'Enable a pad in Mapping, then press and drag right to increase pressure. Release to lift your finger.',
    proximity: 'Choose Proximity and drag right to bring your hand closer. The lower and upper readings map to OSC values 0 and 255. In Gesture mode, swipe left or right.',
    depth: 'Drag across the grid or use the arrow keys to move your hand. Choose Grid or Nearest to see the OSC readings in millimeters.',
    tilt: 'Drag or use the arrow keys to change yaw and pitch. Use Roll to twist the sensor. Enable Quaternion or Euler to see its OSC readings.',
    strip: 'Drag left to dim a pixel or right to brighten it. Choose its color under Output. The monitor shows the incoming message that sets its color and brightness.',
    oled: 'Press the upper row to receive a MIDI event or the lower row to send one. Choose the event in Message.',
    led: 'Drag left to dim an output or right to brighten it. The monitor shows the incoming message that sets the brightness.',
    relay: 'Click an output to toggle it. The monitor shows the incoming message that would turn it on or off.'
  };
  const models = {
    touch: 'HMI touch panel',
    button: 'Switch input',
    pot: 'Rotary potentiometer',
    encoder: 'Rotary encoder',
    fsr: 'Force-sensitive resistor',
    proximity: 'APDS-9960',
    depth: 'VL53L5CX',
    tilt: 'BNO085',
    strip: 'Addressable strip',
    oled: 'SSD1306 · I²C',
    led: 'PWM output',
    relay: 'On/off output'
  };
  const palette = {
    Off: '#393b3b',
    Red: '#ff5151',
    Green: '#65e278',
    Yellow: '#ffe157',
    Blue: '#578bff',
    Magenta: '#ee69dc',
    Cyan: '#64e6e9',
    White: '#f5f4e9'
  };
  const profiles = new Map();
  // Coordinates from the OpenDeck Bergamot HMI. MIDI assignments are editable demo presets.
  const art = Array.from({ length: 5 }, (_, i) => root.dataset.artPath + 'screen-' + i + '.png');
  const mainKeys = [
    ['Low kill A', 17, 30],
    ['Filter kill A', 112, 30],
    ['Mute A', 207, 30],
    ['Browser', 320, 30, 160],
    ['Mute B', 513, 30],
    ['Filter kill B', 608, 30],
    ['Low kill B', 703, 30],
    ['Play A', 17, 150, 80, 180],
    ['Cue A', 112, 150],
    ['Sync A', 207, 150],
    ['Back A', 112, 250],
    ['Forward A', 207, 250],
    ['Load A', 303, 200],
    ['Load B', 417, 200],
    ['Sync B', 513, 150],
    ['Cue B', 608, 150],
    ['Back B', 513, 250],
    ['Forward B', 608, 250],
    ['Play B', 703, 150, 80, 180],
    ['Loop A', 17, 380],
    ['Cue 1 A', 112, 380],
    ['Mod 1', 207, 380],
    ['Main', 310, 380],
    ['FX', 410, 380],
    ['Mod 2', 513, 380],
    ['Cue 1 B', 608, 380],
    ['Loop B', 703, 380]
  ];
  const fxKeys = [
    ['FX 1 A', 17, 30],
    ['FX 2 A', 112, 30],
    ['FX 3 A', 207, 30],
    ['FX 1 B', 513, 30],
    ['FX 2 B', 608, 30],
    ['FX 3 B', 703, 30],
    ['FX pad A', 43, 133, 214, 214],
    ['FX pad B', 543, 133, 214, 214],
    ['Main A', 303, 200],
    ['Main B', 417, 200],
    ['Bank A left', 17, 380],
    ['Bank B left', 112, 380],
    ['Main', 310, 380],
    ['FX', 410, 380],
    ['Bank A right', 608, 380],
    ['Bank B right', 703, 380]
  ];
  const touchKeys = [...mainKeys, ...fxKeys];
  const pageKeys = () =>
    screen === 1 || screen === 2 ? mainKeys : screen === 3 || screen === 4 ? fxKeys : [];
  const firstKey = () => (screen === 3 || screen === 4 ? mainKeys.length : 0);
  function switchScreen(next) {
    screen = next;
    selected = firstKey();
    activePads.clear();
    renderFace();
    renderInspector();
    refresh();
  }
  const oledFirmware = JSON.parse(document.getElementById('od-oled-firmware').textContent);
  const oledExamples = {
    'Note On': [1, 60, 100], 'Note Off': [1, 60, 0], CC: [2, 74, 96],
    PC: [3, 10], NRPN: [1, 512, 8192], 'Pitch Bend': [1, 0, 8192],
    AT: [1, 60, 80], 'CH AT': [1, 80], 'RT Clock': [], 'RT Start': [], 'RT Stop': [],
    'RT Continue': [], 'RT ASens': [], 'RT SysRst': [], 'SysEx Conf': [],
    'MMC Play': [1, 7], 'MMC Stop': [1, 7], 'MMC Pause': [1, 7],
    'MMC Rec On': [1, 7], 'MMC Rec Off': [1, 7]
  };
  let oled;
  let drawSensorSketch;
  let current,
    settings,
    selected = 0,
    screen = 0,
    position = 0.5,
    gesture = 'right',
    editingDetails = new Set();
  const activePads = new Set();
  const compactTouchscreen = matchMedia('(max-width: 480px)');
  compactTouchscreen.addEventListener('change', () => {
    if (kind === 'touch') renderInspector();
  });
  const channelTag = (n) => (n === 17 ? 'All channels' : 'Ch ' + n);
  const relativeModes = {
    'Control change - 7Fh01h': [127, 1],
    'Control change - 3Fh41h': [63, 65],
    'Control change - 41h01h': [65, 1]
  };
  let encoder,
    channelIndex = 0;
  function channel(i) {
    if (!current.channels.has(i)) {
      const config = { ...defaults[kind] };
      // Firmware initializes IDs from the index within each component group.
      if (kind === 'button') config.midiId = (i < board.digital ? i : i - board.digital) % 128;
      if ('midiIdLSB' in config) config.midiIdLSB = i % 128;
      current.channels.set(i, {
        config,
        position: kind === 'fsr' ? 0 : 0.5,
        encoder: { steps: 0, value: 0, lastChange: 0, lastMovement: null, speed: 0 }
      });
    }
    return current.channels.get(i);
  }
  function activateChannel(i, edit = true) {
    if (channelIndex === i) return;
    if (channelIndex !== null) channel(channelIndex).position = position;
    channelIndex = i;
    const item = channel(i);
    settings = item.config;
    position = item.position;
    encoder = item.encoder;
    if (edit) {
      renderInspector();
      refresh();
    }
  }
  function boundedEncoderValue(v) {
    const max = settings.encodingMode === 'Pitch bend' ? 16383 : 127;
    return clamp(
      v,
      Math.min(settings.lowerLimit, settings.upperLimit, max),
      Math.min(Math.max(settings.lowerLimit, settings.upperLimit), max)
    );
  }
  function bindEncoder(c) {
    c.setAttribute('role', 'spinbutton');
    c.setAttribute('aria-label', 'Endless rotary encoder');
    let remainder = 0,
      drag = null;
    function turn(steps) {
      encoder.steps += steps;
      encoder.lastChange = settings.invertState ? -steps : steps;
      if (settings.enabled && !relativeModes[settings.encodingMode]) {
        const [increment, limit] = { Disabled: [0, 0], Slow: [1, 5], Medium: [2, 10], Fast: [3, 100] }[settings.acceleration];
        const now = performance.now();
        for (let i = 0; i < Math.abs(steps); i++) {
          encoder.speed = encoder.lastMovement !== null && now - encoder.lastMovement < 140
            ? Math.min(encoder.speed + increment, limit) : 0;
          let distance = Math.max(1, encoder.speed);
          if (settings.encodingMode === 'Pitch bend' && distance > 1) distance *= 4;
          encoder.value = boundedEncoderValue(encoder.value + Math.sign(encoder.lastChange) * distance);
          encoder.lastMovement = now;
        }
      }
      refresh(true);
    }
    function move(distance) {
      if (!distance) return;
      if (remainder * distance < 0) remainder = 0;
      remainder += distance;
      const steps = Math.trunc(remainder / 6);
      if (steps) {
        remainder -= steps * 6;
        turn(steps);
      }
    }
    c.addEventListener(
      'wheel',
      (e) => {
        if (e.ctrlKey || e.metaKey || drag) return;
        e.preventDefault();
        const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? c.clientHeight : 1;
        move((Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : -e.deltaY) * scale);
      },
      { passive: false }
    );
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || drag) return;
      drag = { id: e.pointerId, x: e.clientX, y: e.clientY, axis: null };
      remainder = 0;
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      const dx = e.clientX - drag.x,
        dy = drag.y - e.clientY;
      if (!drag.axis) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 3) return;
        drag.axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
      }
      move(drag.axis === 'x' ? dx : dy);
      drag.x = e.clientX;
      drag.y = e.clientY;
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
      c.addEventListener(event, (e) => {
        if (drag && drag.id === e.pointerId) {
          drag = null;
          remainder = 0;
        }
      });
    c.addEventListener('keydown', (e) => {
      const delta = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[e.key];
      if (delta) {
        e.preventDefault();
        turn(delta);
      }
    });
  }
  function openDemo(id) {
    if (!capacity(id)) return;
    if (current && channelNames[kind]) channel(channelIndex).position = position;
    kind = id;
    if (oled) oled.stop();
    port = board.ports.includes(demos[id][3]) ? demos[id][3] : board.ports[0];
    if (kind === 'oled') port = board.ports.find(p => p !== 'OSC');
    const key = board.slug + '/' + kind;
    if (!profiles.has(key)) {
      const config = { ...defaults[kind] };
      const profile = { config, channels: new Map(), pads: new Map() };
      if (kind === 'strip') config.chainLength = board.pixels;
      if (outputNames[kind]) profile.outputs = Array.from({ length: capacity(kind) }, (_, i) => ({
        controlType: kind === 'strip' ? 'MIDI in / Note (Multi value)' : 'MIDI in / Note (Single value)',
        activationId: i % 128, activationValue: 127, midiChannel: 1, color: 'Red', level: 0
      }));
      profiles.set(key, profile);
    }
    current = profiles.get(key);
    settings = current.config;
    selected = 0;
    screen = settings.initialScreen || 0;
    activePads.clear();
    position = kind === 'fsr' ? 0 : 0.5;
    editingDetails = new Set(['Mapping', 'Sensor', 'Output', 'Message', 'Display']);
    clearInspector();
    selected = kind === 'touch' ? (screen === 1 ? 8 : firstKey()) : 0;
    channelIndex = null;
    if (channelNames[kind]) activateChannel(0, false);
    el('demo-title').textContent = demos[kind][1];
    el('instruction').textContent = instrumentHints[kind];
    if (outputNames[kind]) el('demo-title').textContent = demos[kind][0];
    if (kind === 'oled' && !port) el('instruction').textContent = 'Switch presets or restart the display to preview its status.';
    if (channelNames[kind]) {
      el('demo-title').textContent = demos[kind][0];
      const shared =
        kind === 'encoder'
          ? ' Each encoder uses two digital inputs.'
          : kind === 'pot' || kind === 'fsr'
            ? ' Potentiometers and pressure pads share the analog inputs.'
            : '';
      el('instruction').textContent = instrumentHints[kind] + shared;
    }
    if (kind === 'touch' && board.slug === 'Official-OpenDeck-M-boards')
      el('instruction').append(' This connector is available on M v2.1 and v2.2.');
    el('previous').textContent = '';
    el('packet').textContent = 'Ready for input';
    renderFace();
    renderInspector();
    refresh();
    navigate('demo', el('demo-title'), root.querySelector('[data-terminal="' + id + '"]'));
  }
  function mapping(i = selected) {
    if (kind === 'button') return channel(i).config;
    if (kind !== 'touch') return settings;
    if (!current.pads.has(i)) {
      const [name, x, y, w = 80, h = 80] = touchKeys[i],
        fx = i >= mainKeys.length;
      current.pads.set(i, {
        ...padDefaults(i),
        xPosition: x,
        yPosition: y,
        width: w,
        height: h,
        screenOff: fx ? 3 : 1,
        screenOn: fx ? 4 : 2,
        buttonChangesScreen: ['Main', 'Main A', 'Main B', 'FX'].includes(name),
        screenToSwitchTo: name === 'FX' ? 3 : 1
      });
    }
    return current.pads.get(i);
  }
  function report(message) {
    if (!message) return;
    const packet = el('packet');
    if (packet.textContent !== message && packet.textContent !== 'Ready for input')
      el('previous').textContent = 'Previous · ' + packet.textContent;
    packet.textContent = message;
  }
  function hasMidi() {
    return board.ports.some(transport => transport !== 'OSC');
  }
  function inputMessages(midi, osc) {
    const midiMessage = hasMidi() ? midi : '';
    const oscMessage = board.ports.includes('OSC') ? osc : '';
    if (midiMessage && oscMessage) return 'MIDI · ' + midiMessage + ' | OSC · ' + oscMessage;
    return midiMessage || oscMessage;
  }
  function padSignal(config, on, press) {
    const chan = channelTag(config.midiChannel) + ' · ',
      type = config.messageType;
    if (type === 'None') return '';
    if (type === 'Note')
      return (
        chan +
        'Note on · ' +
        config.midiId +
        ' · Velocity ' +
        (on ? config.value : 0)
      );
    if (type === 'CC/0 Off' || (type === 'CC' && press))
      return chan + 'CC ' + config.midiId + ' · ' + (on || type === 'CC' ? config.value : 0);
    if (!press) return '';
    if (type === 'Program Change') return chan + 'Program change · ' + config.midiId;
    if (type === 'Note Off Only') return chan + 'Note on · ' + config.midiId + ' · Velocity 0';
    return type.startsWith('Real Time') ? type : '';
  }
  function padEvent(i, down) {
    if (kind === 'touch' && !settings.enableTouchscreen) return;
    const config = mapping(i);
    if (down) {
      selected = i;
      if (kind === 'button') activateChannel(i, false);
      renderInspector();
    }
    const latch =
      config.type === 'Latching' &&
      (board.ports.includes('OSC') || ['Note', 'CC/0 Off', 'None'].includes(config.messageType));
    if (!down && latch) return;
    const on = down && (!latch || !activePads.has(i));
    if (on) activePads.add(i);
    else activePads.delete(i);
    const switchIndex = kind === 'touch' ? board.digital + board.analog + i : i;
    const eventMessage = (state, pressed) => inputMessages(
      padSignal(config, state, pressed),
      '/opendeck/switch/' + switchIndex + '  ' + Number(state)
    );
    report(eventMessage(on, down));
    refresh();
    if (down && kind === 'touch' && config.buttonChangesScreen) {
      // A component may switch pages before the browser delivers its release.
      if (on && !latch) report(eventMessage(false, false));
      activePads.clear();
      screen = config.screenToSwitchTo;
      selected = firstKey();
      renderFace();
      renderInspector();
      refresh();
    }
  }
  function bindPad(button, fn) {
    let held = false;
    function press() {
      if (!held) {
        held = true;
        fn(true);
      }
    }
    function release() {
      if (held) {
        held = false;
        fn(false);
      }
    }
    button.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      button.setPointerCapture(e.pointerId);
      press();
    });
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'])
      button.addEventListener(event, release);
    button.addEventListener('keydown', (e) => {
      if ([' ', 'Enter'].includes(e.key)) {
        e.preventDefault();
        if (!e.repeat) press();
      }
    });
    button.addEventListener('keyup', (e) => {
      if ([' ', 'Enter'].includes(e.key)) {
        e.preventDefault();
        release();
      }
    });
    button.addEventListener('click', (e) => {
      if (e.detail === 0 && !held) {
        press();
        release();
      }
    });
  }
  const stripColors = Object.keys(palette);
  // MIDI palette order uses bit 0 for red, bit 1 for green and bit 2 for blue.
  function testOutput(index, requested) {
    const target = current.outputs[index];
    const isPixel = kind === 'strip';
    const name = (isPixel ? 'Pixel ' : 'Output ') + index;
    const route = portNames[port] + ' → ' + name + ' · ';
    if (port === 'OSC') {
      target.level = requested;
      const color = stripColors.indexOf(target.color);
      const rgb = [1, 2, 4].map(bit => color & bit ? 255 : 0);
      report(route + (isPixel ? '/opendeck/strip/' + index + '  ' + rgb.join(' ') :
        '/opendeck/output/' + index) + '  ' + requested);
    } else {
      const cc = target.controlType.includes('CC');
      const ch = target.midiChannel === 17 ? 1 : target.midiChannel;
      const color = isPixel ? stripColors.indexOf(target.color) : 1;
      const steps = Math.round(requested / 25);
      let value = steps ? color * 16 + 11 + steps : 0; // Steady, 25–100%.
      if (target.controlType.includes('Single value'))
        value = requested ? target.activationValue : Number(target.activationValue === 0);
      const count = isPixel ? settings.chainLength : current.outputs.length;
      for (let i = 0; i < count; i++) {
        const output = current.outputs[i];
        if (output.activationId !== target.activationId || output.controlType.includes('CC') !== cc ||
            (output.midiChannel !== ch && output.midiChannel !== 17)) continue;
        if (output.controlType.includes('Single value')) {
          output.level = value === output.activationValue ? 100 : 0;
          if (isPixel && output.level) output.color = 'White';
        } else {
          output.level = value < 16 ? 0 : (1 + value % 4) * 25;
          if (kind === 'relay' && output.level) output.level = 100;
          if (isPixel && output.level) output.color = stripColors[Math.floor(value / 16)];
        }
      }
      report(route + 'Ch ' + ch + (cc ? ' · CC ' : ' · Note on · ') + target.activationId +
        (cc ? ' · Value ' : ' · Velocity ') + value);
    }
    refresh();
  }
  function outputTile(bank, i) {
    const tile = document.createElement('div');
    tile.className = 'output-tile';
    tile.dataset.output = i;
    const lamp = document.createElement('span');
    lamp.className = 'output-lamp';
    lamp.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'component-index';
    label.textContent = i;
    const toggle = kind === 'relay';
    const control = document.createElement(toggle ? 'button' : 'input');
    control.type = toggle ? 'button' : 'range';
    control.setAttribute('aria-label', outputNames[kind] + ' ' + i);
    control.addEventListener('focus', () => {
      if (selected === i) return;
      selected = i;
      renderInspector();
      refresh();
    });
    function apply() {
      selected = i;
      testOutput(i, toggle ? (current.outputs[i].level ? 0 : 100) : control.valueAsNumber);
      renderInspector();
    }
    if (toggle) control.addEventListener('click', apply);
    else {
      control.min = 0;
      control.max = 100;
      control.addEventListener('input', () => {
        selected = i;
        testOutput(i, control.valueAsNumber);
      });
      control.addEventListener('change', () => renderInspector());
      // Tapping the current level also tests that message.
      control.addEventListener('click', apply);
    }
    tile.append(lamp, label, control);
    bank.append(tile);
  }
  function refreshOutputs(face) {
    for (const tile of face.querySelectorAll('[data-output]')) {
      const i = Number(tile.dataset.output), output = current.outputs[i];
      const control = tile.lastElementChild;
      tile.dataset.selected = String(i === selected);
      tile.style.setProperty('--lamp', kind === 'strip' ? palette[output.color] : '#ffb52e');
      tile.style.setProperty('--level', output.level + '%');
      if (kind === 'relay') control.setAttribute('aria-pressed', String(Boolean(output.level)));
      else {
        control.step = port === 'OSC' ? 1 : output.controlType.includes('Single value') ? 100 : 25;
        control.value = output.level;
        control.setAttribute('aria-valuetext', output.level
          ? (kind === 'strip' ? output.color + ' · ' : '') + output.level + '%' : 'Off');
      }
    }
  }
  function testOled(direction) {
    const sample = settings.sample, values = oledExamples[sample];
    if (sample === 'NRPN' && direction === 'in') {
      const [ch, index, value] = values;
      for (const [cc, v] of [[99, index >> 7], [98, index & 127], [6, value >> 7], [38, value & 127]])
        oled.midi('in', 'CC', ch, cc, v);
    } else if (sample.startsWith('MMC ') && direction === 'in') {
      oled.midi('in', 'SysEx Conf');
    } else {
      oled.midi(direction, sample, ...values);
    }
    const name = sample === 'SysEx Conf' ? 'SysEx' : sample;
    const payload = sample === 'Pitch Bend' ? values.slice(2) : values.slice(1);
    const data = sample.startsWith('MMC ') ? ' · Device ' + values[1] :
      values.length ? ' · Ch ' + values[0] + ' · ' + payload.join(' · ') : '';
    report((direction === 'in' ? portNames[port] + ' → Board' : 'Board → ' + portNames[port]) +
      ' · ' + name + data);
  }
  function renderFace() {
    const face = el('face');
    face.querySelectorAll('.select-host').forEach(OpenDeckUISelect.unmount);
    face.replaceChildren();
    const count = capacity(kind);
    el('model').textContent = channelUnits[kind]
      ? count + ' ' + channelUnits[kind] + (count === 1 ? '' : 's')
      : models[kind];
    if (kind === 'strip') el('model').textContent = settings.chainLength + ' / ' + board.pixels + ' pixels';
    el('model').hidden = Boolean(channelUnits[kind]) || ['strip', 'touch', 'oled'].includes(kind);
    function addBank(label, className = 'channel-bank') {
      const bank = document.createElement('div');
      const heading = document.createElement('h3');
      heading.id = 'od-bank-title-' + face.children.length;
      heading.className = 'bank-title';
      heading.textContent = label;
      bank.className = className;
      bank.setAttribute('role', 'group');
      bank.setAttribute('aria-labelledby', heading.id);
      bank.append(heading);
      face.append(bank);
      return bank;
    }
    if (kind === 'touch') {
      const glass = document.createElement('div');
      glass.className = 'glass';
      const tile = document.createElement('div');
      tile.className = 'touch-tile';
      tile.append(glass);
      face.append(tile);
      glass.style.setProperty('--page-art', art[screen] ? 'url(' + art[screen] + ')' : 'none');
      const bank = pageKeys();
      bank.forEach(([name, x, y, w = 80, h = 80], j) => {
        const i = firstKey() + j,
          indicator = document.createElement('span');
        indicator.className = 'indicator';
        indicator.dataset.indicator = i;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn hotspot';
        b.dataset.pad = i;
        b.textContent = name;
        b.setAttribute('aria-label', name);
        Object.assign(b.style, {
          left: x / 8 + '%',
          top: y / 4.8 + '%',
          width: w / 8 + '%',
          height: h / 4.8 + '%'
        });
        glass.prepend(indicator);
        glass.append(b);
        bindPad(b, (on) => padEvent(i, on));
      });
      if (!bank.length) actions(glass, 'Open main screen', () => switchScreen(1), 'home-screen action');
    } else if (kind === 'oled') {
      const display = document.createElement('canvas');
      display.className = 'oled-screen';
      display.setAttribute('role', 'img');
      const bank = document.createElement('div');
      bank.className = 'channel-bank display-bank';
      bank.setAttribute('role', 'group');
      bank.setAttribute('aria-label', 'OLED display');
      face.append(bank);
      const tile = document.createElement('div');
      tile.className = 'oled-tile';
      tile.append(display);
      bank.append(tile);
      oled = new OpenDeckOLED(display, settings, oledFirmware.hardware[board.slug], oledFirmware.version);
      if (port) {
        for (const [direction, name] of [['in', 'Receive'], ['out', 'Send']]) {
          const key = actions(tile, '', () => testOled(direction), 'oled-row');
          key.setAttribute('aria-label', name + ' event');
          key.dataset.direction = direction;
        }
      }
    } else if (outputNames[kind]) {
      const bank = addBank(el('model').textContent, 'channel-bank instrument-bank');
      const length = kind === 'strip' ? settings.chainLength : count;
      for (let i = 0; i < length; i++) outputTile(bank, i);
    } else if (kind === 'button') {
      let bank;
      for (let i = 0; i < count; i++) {
        if (i === 0 || i === board.digital) {
          const label = i === board.digital
            ? board.analog + (board.analog === 1 ? ' analog input configured as a switch' : ' analog inputs configured as switches')
            : board.digital + (board.digital === 1 ? ' digital input' : ' digital inputs');
          bank = addBank(label, 'channel-bank instrument-bank');
        }
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn instrument-tile switch-tile';
        b.dataset.pad = i;
        b.setAttribute('aria-label', channelNames[kind] + ' ' + i);
        const index = document.createElement('span');
        index.className = 'component-index';
        index.textContent = i;
        const surface = document.createElement('span');
        surface.className = 'switch-surface';
        surface.setAttribute('aria-hidden', 'true');
        b.append(surface, index);
        bank.append(b);
        bindPad(b, (on) => padEvent(i, on));
      }
    } else if (channelNames[kind]) {
      const bank = addBank(el('model').textContent, 'channel-bank instrument-bank');
      for (let i = 0; i < capacity(kind); i++) {
        const tile = document.createElement('div');
        tile.className = 'instrument-tile';
        bank.append(tile);
        const name = channelNames[kind] + ' ' + i,
          c = makeCanvas(tile, name, i);
        const label = document.createElement('span');
        label.className = 'component-index';
        label.setAttribute('aria-hidden', 'true');
        label.textContent = i;
        tile.append(label);
        const select = () => activateChannel(i);
        for (const event of ['focus', 'pointerdown', 'keydown']) c.addEventListener(event, select, true);
        c.addEventListener(
          'pointermove',
          (e) => {
            if (c.hasPointerCapture(e.pointerId)) select();
          },
          true
        );
        if (kind === 'encoder') {
          c.addEventListener(
            'wheel',
            (e) => {
              if (!e.ctrlKey && !e.metaKey) select();
            },
            { capture: true, passive: true }
          );
          bindEncoder(c);
          c.setAttribute('aria-label', name + ' · endless rotary encoder');
        } else bindSurface(c);
        activateChannel(i, false);
        refresh();
      }
      activateChannel(0, false);
    } else if (kind === 'depth' || kind === 'tilt') {
      const canvas = makeCanvas(face, demos[kind][4]);
      drawSensorSketch = OpenDeckSensorSketches.mount(kind, canvas, () => refresh(true));
    } else bindSurface(makeCanvas(face, demos[kind][4]));
  }
  function makeCanvas(host, label, index) {
    const c = document.createElement('canvas');
    c.width = index === undefined ? 720 : 250;
    c.height = 250;
    c.className = demoSensors[kind] ? 'sensor-surface instrument-slider' : 'btn instrument-slider';
    if (kind === 'pot' || kind === 'encoder') c.classList.add('rotary-control');
    if (kind === 'fsr') c.classList.add('pressure-pad');
    c.tabIndex = 0;
    if (index !== undefined) c.dataset.channel = index;
    c.setAttribute('aria-label', label);
    host.append(c);
    return c;
  }
  function bindSurface(c) {
    c.setAttribute('role', 'slider');
    c.setAttribute('aria-valuemin', '0');
    c.setAttribute('aria-valuemax', '100');
    let pointer = null,
      lastX = 0,
      lastY = 0;
    const move = (e) => {
      if (kind === 'pot') {
        position = clamp(position + (lastY - e.clientY) / 150, 0, 1);
        lastY = e.clientY;
        refresh(true);
        return;
      }
      const rect = c.getBoundingClientRect(),
        x = clamp((e.clientX - rect.left) / rect.width, 0, 1);
      gesture = x < lastX ? 'left' : 'right';
      position = x;
      lastX = x;
      refresh(true);
    };
    c.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || pointer !== null) return;
      pointer = e.pointerId;
      c.setPointerCapture(pointer);
      if (kind === 'pot') {
        lastY = e.clientY;
        return;
      }
      lastX = (e.clientX - c.getBoundingClientRect().left) / c.getBoundingClientRect().width;
      move(e);
    });
    c.addEventListener('pointermove', (e) => {
      if (e.pointerId === pointer) move(e);
    });
    const release = (e) => {
      if (pointer !== e.pointerId) return;
      pointer = null;
      if (kind === 'fsr') {
        position = 0;
        refresh(true);
      }
    };
    for (const event of ['pointerup', 'pointercancel', 'lostpointercapture'])
      c.addEventListener(event, release);
    c.addEventListener('keydown', (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      e.preventDefault();
      const d = ['ArrowLeft', 'ArrowDown'].includes(e.key) ? -1 : 1;
      position =
        e.key === 'Home' ? 0 : e.key === 'End' ? 1 : clamp(position + d * (e.shiftKey ? 0.1 : 0.01), 0, 1);
      gesture = d > 0 ? 'right' : 'left';
      refresh(true);
    });
  }
  function group(host, name) {
    const details = document.createElement('details');
    details.open = editingDetails.has(name);
    const summary = document.createElement('summary');
    summary.textContent = name;
    details.append(summary);
    host.append(details);
    details.addEventListener('toggle', () => {
      if (!details.isConnected) return;
      if (details.open) editingDetails.add(name);
      else editingDetails.delete(name);
    });
    return details;
  }
  function selectField(group, label, key, options, value, onChanged) {
    const row = document.createElement('div');
    row.className = 'field-row';
    const name = document.createElement('label');
    name.htmlFor = 'od-setting-' + key;
    name.textContent = label;
    const host = document.createElement('div');
    host.className = 'select-host';
    row.append(name, host);
    group.append(row);
    OpenDeckUISelect.mount(host, { value, options, onChanged }, key);
  }
  function clearInspector() {
    const host = el('controls');
    host.querySelectorAll('.select-host').forEach(OpenDeckUISelect.unmount);
    host.replaceChildren();
  }
  function focusSetting(key) {
    // Vue finishes updating the select's keyed button after the inspector redraw.
    queueMicrotask(() => {
      const control = document.getElementById('od-setting-' + key);
      if (control && !el('demo').inert) control.focus({ preventScroll: true });
    });
  }
  function field(group, block, key, config, choices) {
    const meta = schema[block][key];
    if (!meta) return;
    function update(value) {
      config[key] = value;
      if (kind === 'oled') {
        if (key === 'displayController' || key === 'displayResolution') oled.initialize(false);
        if (key === 'midiEventRetentionTime') {
          oled.applyRetention();
          oled.queueUpdate();
        }
      }
      if (key === 'chainLength') {
        selected = Math.min(selected, settings.chainLength - 1);
        for (const pixel of current.outputs) pixel.level = 0;
        renderFace();
      }
      if (kind === 'encoder' && key === 'encodingMode') {
        encoder.value = settings.encodingMode === 'Pitch bend' ? 8192 : 0;
        encoder.lastMovement = null;
        encoder.speed = 0;
      }
      if (kind === 'fsr' && (key === 'enabled' || key === 'type')) channel(channelIndex).fsrPressed = false;
      if (key === 'controlType') config.level = 0;
      if (key === 'testColor') {
        const pixel = current.outputs[selected];
        pixel.level = value === 'Off' ? 0 : 100;
        if (pixel.level) pixel.color = value;
      }
      if (key === 'outputState') current.outputs[selected].level = value ? 100 : 0;
      if (['type', 'messageType', 'enableTouchscreen'].includes(key)) {
        if (kind === 'button') activePads.delete(selected);
        else activePads.clear();
      }
      const redrawInspector = meta.options || meta.toggle || key === 'chainLength';
      if (redrawInspector) renderInspector();
      refresh(Boolean(demoSensors[kind]));
      if (key === 'outputState') report('Configurator · Set output ' + selected + ' · ' + (value ? 'On' : 'Off'));
      if (key === 'testColor') report('Configurator · Test pixel ' + selected + ' · ' + value);
      if (redrawInspector) focusSetting(key);
    }
    if (meta.options) {
      const options = meta.options.filter(text => !choices || choices.includes(text))
        .map(text => ({ text, value: text }));
      selectField(group, meta.label, key, options, config[key], update);
      return;
    }
    const row = document.createElement('label');
    row.className = 'field-row';
    const name = document.createElement('span');
    name.textContent = meta.label;
    row.append(name);
    const control = document.createElement('input');
    control.id = 'od-setting-' + key;
    control.dataset.setting = key;
    control.type = meta.toggle ? 'checkbox' : 'number';
    if (meta.toggle) control.checked = !!config[key];
    else {
      if (meta.min !== undefined) control.min = meta.min;
      const encoderLimit = kind === 'encoder' && ['lowerLimit', 'upperLimit'].includes(key);
      const max = key === 'chainLength' ? board.pixels :
        encoderLimit && settings.encodingMode !== 'Pitch bend' ? 127 : meta.max;
      if (max !== undefined) control.max = max;
      control.step = 1;
      control.required = true;
      control.value = encoderLimit ? Math.min(config[key], max) : config[key];
      if (demoSensors[kind]) control.addEventListener('input', () => {
        if (control.validity.valid) {
          config[key] = control.valueAsNumber;
          refresh(true);
        }
      });
    }
    control.addEventListener('change', () => {
      if (control.reportValidity()) update(meta.toggle ? control.checked : control.valueAsNumber);
    });
    row.append(control);
    group.append(row);
  }
  const padTypes = [
    'Note',
    'CC',
    'CC/0 Off',
    'Note Off Only',
    'Program Change',
    'Real Time Start',
    'Real Time Stop',
    'None'
  ];
  function renderInspector() {
    const host = el('controls');
    for (const d of host.querySelectorAll('details')) {
      const name = d.querySelector('summary').textContent;
      if (d.open) editingDetails.add(name);
      else editingDetails.delete(name);
    }
    clearInspector();
    const m = mapping(),
      title =
        kind === 'touch'
          ? touchKeys[selected][0]
          : channelNames[kind]
            ? channelNames[kind] + ' ' + channelIndex
            : outputNames[kind] ? outputNames[kind] + ' ' + selected : demos[kind][0];
    el('edit-title').textContent = title + ' settings';
    const fields = (g, block, config, keys) => keys.forEach((k) => field(g, block, k, config));
    if (kind === 'touch' || kind === 'button') {
      if (kind === 'touch') {
        const d = group(host, 'Touchscreen');
        field(d, 'touchscreen', 'enableTouchscreen', settings);
        if (settings.enableTouchscreen) {
          fields(d, 'touchscreen', settings, ['touchscreenBrightness', 'initialScreen']);
          if (pageKeys().length) {
            field(d, 'touchscreen', 'buttonChangesScreen', m);
            if (m.buttonChangesScreen) field(d, 'touchscreen', 'screenToSwitchTo', m);
          }
          actions(d, 'Restart display', () => switchScreen(settings.initialScreen), 'outline restart');
        }
      }
      if (kind === 'touch' && (!settings.enableTouchscreen || !pageKeys().length)) return;
      const g = group(host, 'Mapping');
      if (board.ports.includes('OSC') || ['Note', 'CC/0 Off', 'None'].includes(m.messageType))
        field(g, 'basic-input', 'type', m);
      if (hasMidi()) field(g, 'basic-input', 'messageType', m, padTypes);
      if (hasMidi() && !['None', 'Real Time Start', 'Real Time Stop'].includes(m.messageType)) {
        fields(g, 'basic-input', m, ['midiChannel', 'midiId']);
        if (['Note', 'CC', 'CC/0 Off'].includes(m.messageType)) field(g, 'basic-input', 'value', m);
      }
      if (kind === 'touch' && !compactTouchscreen.matches) {
        const icon = group(host, 'Icon feedback');
        fields(icon, 'touchscreen', m, ['xPosition', 'yPosition', 'width', 'height', 'screenOn', 'screenOff']);
      }
    } else if (kind === 'pot' || kind === 'fsr') {
      const g = group(host, 'Mapping'),
        modes =
          kind === 'fsr' ? ['FSR', 'Control change 7-bit'] : ['Control change 7-bit', 'Pitch bend', 'Note'];
      field(g, 'analog', 'enabled', settings);
      if (settings.enabled) {
        if (hasMidi() || kind === 'pot') field(g, 'analog', 'type', settings, modes);
        if (hasMidi()) fields(g, 'analog', settings, [
          'midiChannel',
          ...(settings.type === 'Pitch bend' ? [] : ['midiIdLSB'])
        ]);
        if (kind === 'pot' && settings.type === 'Control change 7-bit')
          fields(g, 'analog', settings, ['lowerLimitLSB', 'upperLimitLSB']);
        const d = group(host, 'Calibration');
        fields(d, 'analog', settings, ['invert', 'lowerAdcOffset', 'upperAdcOffset']);
      }
    } else if (kind === 'encoder') {
      const g = group(host, 'Mapping');
      field(g, 'encoder', 'enabled', settings);
      if (settings.enabled) {
        field(g, 'encoder', 'encodingMode', settings, [
          ...Object.keys(relativeModes),
          'Control change - Continuous 7-bit',
          'Pitch bend'
        ]);
        if (hasMidi()) {
          field(g, 'encoder', 'midiChannel', settings);
          if (settings.encodingMode !== 'Pitch bend') field(g, 'encoder', 'midiIdLSB', settings);
        }
        field(g, 'encoder', 'invertState', settings);
        if (!relativeModes[settings.encodingMode])
          fields(g, 'encoder', settings, ['acceleration', 'lowerLimit', 'upperLimit']);
      }
    } else if (outputNames[kind] || kind === 'oled') {
      const output = current.outputs && current.outputs[selected];
      if (kind === 'led' || kind === 'strip') {
        const toggleHint = kind === 'strip'
          ? 'Drag left to turn the pixel off or right to light it white.'
          : 'Drag left to turn the output off or right to turn it on.';
        el('instruction').textContent = port !== 'OSC' && output.controlType.includes('Single value')
          ? toggleHint + ' The monitor shows the incoming MIDI message. To adjust brightness, choose a Multi value mapping under Message.'
          : instrumentHints[kind];
      }
      if (kind === 'oled') {
        const g = group(host, 'Display');
        field(g, 'i2c', 'displayController', settings);
        if (settings.displayController === 'None') return;
        field(g, 'i2c', 'displayResolution', settings);
        if (!oled.enabled) return;
        field(g, 'i2c', 'deviceInfoStartup', settings);
        if (port) fields(g, 'i2c', settings, ['alternateMidiNoteDisplay', 'midiEventRetentionTime']);
        const controls = document.createElement('div');
        controls.className = 'oled-actions';
        g.append(controls);
        actions(controls, 'Switch preset', () => {
          oled.changePreset(oled.presetIndex === 0 ? 1 : 0);
          report('Preset changed · P' + (oled.presetIndex + 1));
        });
        actions(controls, 'Restart display', () => oled.restart());
      } else {
        if (kind === 'strip') field(group(host, 'Strip'), 'strips', 'chainLength', settings);
        const g = group(host, 'Output');
        if (kind === 'strip') {
          field(g, 'strips', 'testColor', {testColor: output.level ? output.color : 'Off'}, stripColors);
        } else {
          field(g, 'basic-output', 'outputState', {outputState: Boolean(output.level)});
        }
      }
      if (!port) return;
      if (port === 'OSC' && board.ports.length === 1) return;
      const d = group(host, 'Message');
      const ports = kind === 'oled' ? board.ports.filter(p => p !== 'OSC') : board.ports;
      if (ports.length > 1) selectField(d, 'Transport', 'transport', ports.map(value => ({ value, text: portNames[value] })), port, value => {
        port = value;
        renderInspector();
        refresh();
        focusSetting('transport');
      });
      if (kind === 'oled') {
        const options = Object.keys(oledExamples).map(value => ({ value, text: value === 'SysEx Conf' ? 'SysEx' : value }));
        selectField(d, 'Test event', 'oledSample', options, settings.sample, value => {
          settings.sample = value;
          renderInspector();
          refresh();
          focusSetting('oledSample');
        });
      } else if (port !== 'OSC') {
        field(d, 'output-midi', 'controlType', output,
          schema['output-midi'].controlType.options.filter(type => type.startsWith('MIDI in /')));
        field(d, 'output-midi', 'activationId', output);
        if (output.controlType.includes('Single value')) field(d, 'output-midi', 'activationValue', output);
        field(d, 'output-midi', 'midiChannel', output);
      }
    } else {
      const g = group(host, 'Sensor');
      if (kind === 'proximity') {
        field(g, 'i2c', 'apds9960ProximityGestureMode', settings);
        if (settings.apds9960ProximityGestureMode === 'Proximity')
          fields(g, 'i2c', settings, [
            'apds9960ProximityGain',
            'apds9960ProximityLowerValue',
            'apds9960ProximityUpperValue'
          ]);
        if (settings.apds9960ProximityGestureMode === 'Gesture')
          field(g, 'i2c', 'invertApds9960GestureX', settings);
      } else if (kind === 'tilt')
        fields(g, 'i2c', settings, ['enableBno085Euler', 'enableBno085Quaternion', 'enableBno085Gravity']);
      else {
        field(g, 'i2c', 'vl53l5cxOutputMode', settings, ['Disabled', 'Grid', 'Nearest']);
        if (settings.vl53l5cxOutputMode !== 'Disabled')
          fields(g, 'i2c', settings, [
            'vl53l5cxResolution',
            'vl53l5cxDistanceLowerValue',
            'vl53l5cxDistanceUpperValue'
          ]);
      }
    }
  }
  function refresh(emit = false) {
    const s = settings,
      face = el('face');
    let message = '';
    face.style.filter = kind === 'touch' ? 'brightness(' + parseInt(s.touchscreenBrightness) / 100 + ')' : '';
    if (kind === 'touch' || kind === 'button') {
      const enabled = kind !== 'touch' || s.enableTouchscreen;
      face.querySelectorAll('[data-pad]').forEach((b) => {
        const i = Number(b.dataset.pad),
          m = mapping(i),
          active = activePads.has(i);
        b.disabled = !enabled;
        b.setAttribute('aria-pressed', String(active));
        b.dataset.selected = String(i === selected);
        b.classList.toggle('btn-highlight', i === selected || (kind !== 'button' && active));
        if (kind === 'touch') {
          const ind = face.querySelector('[data-indicator="' + i + '"]');
          const { xPosition: x, yPosition: y, width: w, height: h } = m;
          const page = active ? m.screenOn : m.screenOff;
          ind.style.clipPath =
            'inset(' + y / 4.8 + '% ' + (800 - x - w) / 8 + '% ' + (480 - y - h) / 4.8 + '% ' + x / 8 + '%)';
          ind.style.backgroundImage = art[page] ? 'url(' + art[page] + ')' : 'none';
          ind.hidden = !art[page] || (!active && page === screen);
          return;
        }
      });
    } else if (outputNames[kind]) {
      refreshOutputs(face);
    } else if (kind === 'oled') {
      const receive = face.querySelector('[data-direction=in]');
      const send = face.querySelector('[data-direction=out]');
      if (receive) receive.disabled = !oled.enabled;
      if (send) send.disabled = !oled.enabled || settings.sample === 'SysEx Conf';
    } else if (kind === 'depth' || kind === 'tilt') {
      message = drawSensorSketch(s);
    } else if (kind !== 'oled') {
      let status;
      const c = channelNames[kind]
        ? face.querySelector('[data-channel="' + channelIndex + '"]')
        : face.querySelector('canvas');
      const old = face.querySelector('canvas[data-selected=true]');
      if (old && old !== c) {
        old.dataset.selected = 'false';
        old.classList.remove('btn-highlight');
      }
      c.dataset.selected = 'true';
      c.classList.toggle('btn-highlight', Boolean(channelNames[kind]));
      const ctx = c.getContext('2d'),
        X = c.width / 2,
        Y = c.height / 2;
      ctx.clearRect(0, 0, c.width, c.height);
      function circle(x, y, r, c) {
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fillStyle = c;
        ctx.fill();
      }
      function line(x, y, xx, yy, c, width = 2) {
        ctx.strokeStyle = c;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(xx, yy);
        ctx.stroke();
      }
      let unit = position;
      if (kind === 'encoder' || kind === 'pot') {
        const angle = kind === 'pot'
          ? (0.75 + 1.5 * position) * Math.PI
          : ((encoder.steps % 32) * Math.PI) / 16 - Math.PI / 2;
        const g = ctx.createLinearGradient(X - 70, Y - 70, X + 70, Y + 70);
        g.addColorStop(0, '#93948e');
        g.addColorStop(1, '#2c2d2e');
        circle(X, Y + 3, 72, '#070808');
        circle(X, Y, 69, g);
        line(
          X + 38 * Math.cos(angle),
          Y + 38 * Math.sin(angle),
          X + 62 * Math.cos(angle),
          Y + 62 * Math.sin(angle),
          '#ffca76',
          6
        );
      }
      if (kind === 'encoder') {
        const relative = relativeModes[s.encodingMode];
        const value = relative
          ? relative[Number(encoder.lastChange > 0)]
          : boundedEncoderValue(encoder.value);
        status =
          encoder.steps +
          ' net clicks' +
          (!s.enabled ? ' · Input disabled' : relative ? '' : ' · Value ' + value);
        message = !s.enabled
          ? ''
          : channelTag(s.midiChannel) +
            ' · ' +
            (s.encodingMode === 'Pitch bend' ? 'Pitch bend' : 'CC ' + s.midiIdLSB) +
            ' · ' +
            value;
        if (s.enabled) message = inputMessages(message, '/opendeck/encoder/' + channelIndex + '  ' + value);
        if (s.enabled && relative && Math.abs(encoder.lastChange) > 1)
          message += ' × ' + Math.abs(encoder.lastChange);
      } else if (['pot', 'fsr'].includes(kind)) {
        const low = s.lowerAdcOffset / 100,
          high = 1 - s.upperAdcOffset / 100;
        unit = clamp((position - low) / Math.max(0.0001, high - low), 0, 1);
        if (s.invert) unit = 1 - unit;
        const mode = s.type,
          bend = mode === 'Pitch bend',
          cc = mode.includes('7-bit');
        const max = bend ? 16383 : 127;
        const lo = cc && s.lowerLimitLSB != null ? clamp(s.lowerLimitLSB, 0, max) : 0;
        const hi = cc && s.upperLimitLSB != null ? clamp(s.upperLimitLSB, 0, max) : max;
        const v = Math.round(lo + unit * (hi - lo));
        if (kind === 'fsr') {
          const pitch = (c.width - 32) / 16;
          const fill = getComputedStyle(c).getPropertyValue('--pressure-fill').trim();
          for (let i = 0; i < 16; i++) {
            ctx.fillStyle = i / 16 < position ? fill : '#90908b';
            ctx.fillRect(16 + i * pitch, Y - 42, pitch * 0.72, 84);
          }
        }
        status = s.enabled ? (kind === 'fsr' ? 'Pressure' : 'Value') + ' · ' + v : 'Input disabled';
        message = !s.enabled
          ? ''
          : channelTag(s.midiChannel) +
            ' · ' +
            (bend
              ? 'Pitch bend · ' + v
              : cc
                ? 'CC ' + s.midiIdLSB + ' · ' + v
                : 'Note on · ' + s.midiIdLSB + ' · Velocity ' + v);
        if (emit && s.enabled && mode === 'FSR' && hasMidi()) {
          const input = channel(channelIndex);
          if (Boolean(input.fsrPressed) === (v > 0)) message = '';
          input.fsrPressed = v > 0;
        }
        if (s.enabled) message = inputMessages(message, '/opendeck/analog/' + channelIndex + '  ' + (v / max).toFixed(3));
      } else if (kind === 'proximity') {
        const v = OpenDeckSensorSketches.proximityValue(position, s);
        const disabled = s.apds9960ProximityGestureMode === 'Disabled',
          isGesture = s.apds9960ProximityGestureMode === 'Gesture',
          r = 20 + (disabled ? 0 : isGesture ? position * 255 : v) * 0.34;
        ctx.save();
        ctx.translate(X, Y);
        ctx.globalCompositeOperation = 'screen';
        for (let i = 0; i < 18; i++) {
          ctx.rotate(Math.PI / 9);
          ctx.fillStyle = 'hsla(' + (26 + i * 2) + ',90%,55%,.70)';
          ctx.beginPath();
          ctx.ellipse(r * 0.5, 0, r * 0.5, 6 + r * 0.1, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        circle(0, 0, r * 0.14, '#fff2bd');
        ctx.restore();
        const direction = s.invertApds9960GestureX ? (gesture === 'left' ? 'right' : 'left') : gesture;
        status = disabled ? 'Sensor disabled' : isGesture ? 'Gesture · ' + direction : 'Proximity · ' + v;
        message = disabled
          ? ''
          : '/opendeck/sensors/apds9960/' + (isGesture ? 'gesture  ' + direction : 'proximity  ' + v);
      }
      c.setAttribute('aria-valuenow', kind === 'encoder' ? encoder.steps : Math.round(position * 100));
      c.setAttribute('aria-valuetext', status);
    }
    if (emit && demoSensors[kind] && !message) report('Sensor output disabled');
    else if (emit) report(message);
  }

  function assess(board) {
    const reasons = [];
    for (const p of req.ports) if (!board.ports.includes(p)) reasons.push('Missing ' + portNames[p]);
    if (req.sensors.size && !req.ports.includes('OSC') && !board.ports.includes('OSC'))
      reasons.push('Sensor output requires Ethernet OSC');
    if (req.sensors.size && !board.i2c) reasons.push('Sensor input requires an I²C bus');
    if (req.oled && !board.i2c) reasons.push('OLED display requires an I²C bus');
    if (req.encoders > board.encoders) reasons.push(board.encoders + ' encoder pairs available');
    const spareDigital = Math.max(0, board.digital - req.encoders * 2);
    const extraSwitch = Math.max(0, req.switches - spareDigital);
    if (req.analog > board.analog) reasons.push(board.analog + ' analog inputs available');
    if (extraSwitch > Math.max(0, board.analog - req.analog))
      reasons.push(
        'Room for ' + (spareDigital + Math.max(0, board.analog - req.analog)) + ' switches after other inputs'
      );
    if (req.outputs + req.pwm > board.outputs) reasons.push(board.outputs + ' total basic outputs available');
    if (req.pwm > 0 && !board.pwm) reasons.push('Basic outputs support on/off only');
    if (req.pixels > board.pixels)
      reasons.push(board.pixels ? board.pixels + ' strip pixels maximum' : 'No strip output');
    if (req.touch && !board.touch) reasons.push('Touchscreen unavailable');
    if (req.touch && req.ports.includes('DIN') && board.shared)
      reasons.push('Touchscreen and DIN share a UART');
    return { board, reasons, extraSwitch };
  }
  function finderComponents() {
    const candidates = boards.filter(b => req.ports.every(p => b.ports.includes(p)));
    return {
      switches: candidates.some(b => b.digital || b.analog),
      encoders: candidates.some(b => b.encoders),
      analog: candidates.some(b => b.analog),
      outputs: candidates.some(b => b.outputs),
      pwm: candidates.some(b => b.pwm && b.outputs),
      pixels: candidates.some(b => b.pixels),
      touch: candidates.some(b => b.touch && !(b.shared && req.ports.includes('DIN'))),
      oled: candidates.some(b => b.i2c),
      sensors: (!req.ports.length || req.ports.includes('OSC')) &&
        candidates.some(b => b.i2c && b.ports.includes('OSC'))
    };
  }
  const steps = ['Connections', 'Inputs', 'Outputs', 'Matches'];
  const questions = [
    'How will it connect?',
    'What will you play or sense?',
    'What will it drive?',
    'Boards for your build'
  ];
  const hints = [
    'Select every connection you need, or continue with any connection.',
    'Include an encoder’s push switch in the button count if you use it.',
    'For a WS2812-compatible RGB or RGBW strip, enter the number of pixels in the chain.',
    'Compare the documented capacities and open a board guide for its wiring.'
  ];
  function checkbox(title, help, checked, onChange) {
    const row = document.createElement('label');
    row.className = 'choice';
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = checked;
    const copy = document.createElement('span'),
      strong = document.createElement('strong');
    strong.textContent = title;
    copy.append(strong);
    if (help) {
      const small = document.createElement('small');
      small.textContent = help;
      copy.append(small);
    }
    row.append(input, copy);
    input.addEventListener('change', () => {
      onChange(input.checked);
      updateSummary();
    });
    el('form').append(row);
    return row;
  }
  function numberField(key) {
    const row = document.createElement('label');
    row.className = 'number';
    row.textContent = labels[key];
    const input = document.createElement('input');
    input.type = 'number';
    input.inputMode = 'numeric';
    input.min = 0;
    input.max = Number.MAX_SAFE_INTEGER;
    input.step = 1;
    input.required = true;
    input.name = key;
    input.value = req[key];
    input.addEventListener('input', () => {
      if (input.validity.valid && Number.isSafeInteger(input.valueAsNumber)) req[key] = input.valueAsNumber;
      updateSummary();
    });
    row.append(input);
    el('form').append(row);
  }
  function updateSummary() {
    const valid = el('form').checkValidity();
    const count = boards.filter((b) => assess(b).reasons.length === 0).length;
    el('total').textContent = valid
      ? count + (count === 1 ? ' board fits' : ' boards fit')
      : 'Check quantities';
    const connections = req.ports.map((p) => portNames[p]);
    if (req.sensors.size && !req.ports.includes('OSC')) connections.push('Ethernet OSC for sensors');
    el('requirements').textContent = connections.join(' + ') || 'Any connection';
    const components = keys.filter((k) => req[k] > 0).map((k) => req[k] + ' ' + labels[k]);
    if (req.touch) components.push('Nextion touchscreen');
    if (req.oled) components.push('OLED display');
    el('summary-io').textContent = [...components, ...req.sensors].join(' · ') || 'No minimum I/O specified';
  }
  function renderResults() {
    const list = el('results');
    list.replaceChildren();
    const scanned = boards.map(assess);
    const matches = scanned.filter((x) => !x.reasons.length);
    const exact = matches.length > 0;
    // Keep near misses visibly separate and order them by number of unmet requirements.
    const choices = exact ? matches : scanned.sort((a, b) => a.reasons.length - b.reasons.length).slice(0, 3);
    if (!exact) {
      const title = document.createElement('h3');
      title.textContent = 'Closest alternatives';
      const text = document.createElement('p');
      text.textContent = 'No board meets every requirement. These are the constraints to revisit.';
      list.append(title, text);
    }
    for (const { board: b, reasons, extraSwitch } of choices.slice(0, visibleCount)) {
      const card = document.createElement('article');
      card.className = 'result';
      const image = document.createElement('img');
      image.src = b.photo;
      image.alt = '';
      card.append(image);
      const copy = document.createElement('div'),
        name = document.createElement('a');
      name.href = wiki + b.slug;
      name.target = '_blank';
      name.rel = 'noopener';
      name.textContent = b.name + ' ↗';
      copy.append(name);
      const line = (text) => {
        const s = document.createElement('small');
        s.textContent = text;
        copy.append(s);
      };
      line(b.ports.map((p) => portNames[p]).join(' · '));
      line(
        b.digital +
          ' digital in · ' +
          b.analog +
          ' analog in · ' +
          b.outputs +
          ' ' +
          (b.pwm ? 'PWM-capable' : 'on/off') +
          ' out'
      );
      if (req.sensors.size && b.i2c && b.ports.includes('OSC'))
        line('Supported I²C models · ' + [...req.sensors].join(', '));
      if (req.pixels) line('WS2812 capacity · ' + b.pixels + ' pixels');
      if (exact && extraSwitch)
        line(
          'Uses ' + extraSwitch + ' spare analog input' + (extraSwitch === 1 ? '' : 's') + ' for switches.'
        );
      if (req.ports.includes('DIN') && b.dinCircuit) line('DIN requires external connector circuitry.');
      if (b.slug === 'Official-OpenDeck-M-boards')
        line('Out of production.' + (req.touch ? ' Touchscreen requires v2.1 or v2.2 targets.' : ''));
      if (!exact) line('Unmet · ' + reasons.join(' · '));
      const use = actions(
        copy,
        'Use this board',
        () => {
          selectBoard(b);
          returnFromFinder();
        },
        'outline'
      );
      use.setAttribute('aria-label', 'Use ' + b.name);
      card.append(copy);
      list.append(card);
    }
    if (choices.length > visibleCount)
      actions(list, 'Show ' + Math.min(6, choices.length - visibleCount) + ' more boards', () => {
        const firstNew = visibleCount;
        visibleCount += 6;
        renderResults();
        list.querySelectorAll('article a')[firstNew].focus();
      });
  }
  function renderWizard() {
    const progress = root.querySelector('.finder-steps');
    progress.replaceChildren();
    for (const [i, name] of steps.entries()) {
      const label = document.createElement('span');
      label.textContent = i + 1 + ' · ' + name;
      if (step === i) label.setAttribute('aria-current', 'step');
      progress.append(label);
    }
    el('question').textContent = questions[step];
    el('hint').textContent = hints[step];
    el('form').replaceChildren();
    el('results').replaceChildren();
    if (step === 0) {
      // Show the OSC requirement inferred from sensors chosen under “Any connection”.
      const selectedPorts = new Set(req.sensors.size && !req.ports.length ? ['OSC'] : req.ports);
      for (const p of Object.keys(portNames))
        checkbox(portNames[p], portHelp[p], selectedPorts.has(p), (on) => {
          if (on) selectedPorts.add(p);
          else selectedPorts.delete(p);
          if (p === 'OSC' && !on) req.sensors.clear();
          req.ports = [...selectedPorts];
        });
    }
    if (step === 1 || step === 2) {
      const available = finderComponents();
      const quantities = step === 1 ? ['switches', 'encoders', 'analog'] : ['outputs', 'pwm', 'pixels'];
      quantities.filter(key => available[key]).forEach(numberField);
      if (step === 1 && available.touch)
        checkbox('Nextion touchscreen', '', req.touch, (on) => { req.touch = on; });
      if (step === 1 && available.sensors) {
        for (const [model, description] of Object.entries(sensorModels)) {
          const peer = distancePeer[model];
          const row = checkbox(model, description, req.sensors.has(model), (on) => {
            if (on) req.sensors.add(model);
            else req.sensors.delete(model);
            const other = peer && el('form').querySelector('[data-sensor="' + peer + '"]');
            if (other) other.hidden = on;
          });
          row.dataset.sensor = model;
          row.hidden = req.sensors.has(peer);
        }
      }
      if (step === 2 && available.oled)
        checkbox('OLED display', '', req.oled, (on) => { req.oled = on; });
      if (!el('form').childElementCount)
        el('hint').textContent = 'No compatible components for these connections.';
    }
    if (step === 3) renderResults();
    el('next').textContent = [
      'Continue to inputs →',
      'Continue to outputs →',
      'See my boards →',
      'Start a new build'
    ][step];
    el('finder-back').textContent = '← ' + (step === 0 ? 'Board overview' : steps[step - 1]);
    updateSummary();
  }
  function changeStep(next) {
    step = next;
    visibleCount = 4;
    renderWizard();
    focusInFrame(el('question'));
  }
  function advance() {
    if (!el('form').reportValidity()) return;
    if (step === 0) {
      const available = finderComponents();
      for (const key of keys) if (!available[key]) req[key] = 0;
      if (!available.touch) req.touch = false;
      if (!available.oled) req.oled = false;
      if (!available.sensors) req.sensors.clear();
    }
    if (step === 3) {
      req = fresh();
      changeStep(0);
      return;
    }
    changeStep(step + 1);
  }
  el('form').addEventListener('submit', (e) => {
    e.preventDefault();
    advance();
  });
  el('next').addEventListener('click', advance);
  navigate('home');
  selectBoard(board);
  if (cycleBoards.length > 1) boardCycle = setInterval(cycleBoard, 3000);
})();
