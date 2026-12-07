/*! Display behavior adapted from OpenDeck v8.6.0 peripherals/display/instance/impl/{display,elements}.
 * Copyright (c) 2026 Igor Petrovic, Apache-2.0. https://github.com/shanteacontrols/OpenDeck */
/*! PxPlus TandyNew TV by VileR (2015), CC BY-SA 4.0, https://int10h.org/oldschool-pc-fonts/
 * Bitmap from u8g2 u8x8_font_pxplustandynewtv_r, revision 8430f65c9e2bc7ca393bf0e9d8cf58a84ae081d7.
 * The following base64 is the glyph data, repackaged under https://creativecommons.org/licenses/by-sa/4.0/. */
const OpenDeckOLED = (() => {
  const glyphs = atob('AAAAAAAAAAAAAAZfXwYAAAADBwAABwMAFH9/FH9/FAAAJC5razoSAEZmMBgMZmIAMHpPXTd6SAAAAAQHAwAAAAAAHD5jQQAAAABBYz4cAAAIKj4cHD4qCAAICD4+CAgAAACA4GAAAAAACAgICAgIAAAAAGBgAAAAYDAYDAYDAQAcPmNJYz4cAABAQn9/QEAAQmNxWUlvZgAiY0lJSX82ABgcFlN/f1AAL29JSUl5MQA8fktJSXgwAAMDcXkNBwMANn9JSUl/NgAGT0lJaT8eAAAAAGZmAAAAAACA5mYAAAAAAAgcNmNBAAAkJCQkJCQAAABBYzYcCAACAwFZXQcCAD5/QV1dHx4AfH4LCQt+fABBf39JSX82ABw+Y0FBYyIAQX9/QWM+HABBf39JXUFjAEF/f0kdAQMAHD5jQVEzcgB/fwgICH9/AAAAQX9/QQAAMHBAQX8/AQBBf38IHHdjAEF/f0FAYHAAf38OHA5/fwB/fwYMGH9/AD5/QUFBfz4AQX9/SQkPBgA+f0FB4f++AEF/fwkZd2YAACJnTVlzIgAAA0F/f0EDAD9/QEBAfz8AHz9gQGA/HwA/f2A4YH8/AGN3HAgcd2MAAAdPeHhPBwBHY3FZTWdzAAAAf39BQQAAAQMGDBgwYAAAAEFBf38AAAgMBgMGDAgAgICAgICAgIAAAAEDBgQAACB0VFQ8eEAAQX8/RER8OAA4fERERGwoADh8REU/f0AAOHxUVFRcGABIfn9JCQMCAJi8pKT4fAQAQX9/CAR8eAAAAER9fUAAAABg4ICA/X0AQX9/EDhsRAAAAEF/f0AAAHx8DHgMfHgABHx4BAR8eAA4fERERHw4AIT8+KQkPBgAGDwkpPj8hABEfHhMBAwIAEhcVFRUdCQABAQ/f0RkIAA8fEBAPHxAABw8YEBgPBwAPHxgOGB8PABEbDgQOGxEAJy8oKCg/HwAAExkdFxMZAAACAg+d0FBAAAAAO/vAAAAAEFBdz4ICAACAwEDAgMBAHB4TEZMeHA=');
  const tonics = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  const layout = {
    inType: [0, 1, 12], inValue: [1, 0, 12], outType: [2, 1, 12], outValue: [3, 0, 12],
    preset: [0, 13, 3], inMarker: [0, 0, 1], outMarker: [2, 0, 1]
  };
  const transient = ['inType', 'inValue', 'outType', 'outValue'];

  return class {
    constructor(canvas, settings, hardware, version) {
      this.canvas = canvas;
      this.settings = settings;
      this.hardware = hardware;
      this.version = version;
      this.restart();
    }

    get enabled() {
      return this.settings.displayController === 'SSD1306' && this.settings.displayResolution !== 'None';
    }

    restart() {
      this.stop();
      this.elements = {};
      for (const [key, [row, column, length]] of Object.entries(layout)) {
        this.elements[key] = { row, column, length, text: '', dirty: new Set(), updated: 0 };
      }
      this.presetIndex = 0;
      this.write('inMarker', '<');
      this.write('outMarker', '>');
      this.initialize(true);
    }

    initialize(boot) {
      this.stop();
      this.canvas.width = 128;
      this.canvas.height = this.settings.displayResolution === '128x32' ? 32 : 64;
      this.context = this.canvas.getContext('2d');
      this.clearScreen();
      if (!this.enabled) return;
      for (const field of Object.values(this.elements)) {
        for (let i = 0; i < field.text.length; i++) field.dirty.add(i);
      }
      this.write('preset', 'P' + this.presetIndex);
      this.applyRetention();
      if (boot && this.settings.deviceInfoStartup) {
        const tall = this.canvas.height === 64;
        const lines = ['OpenDeck', 'FW: ' + this.version];
        if (tall && this.hardware) lines.push('HW: ' + this.hardware);
        lines.forEach((text, i) => {
          const x = 8 - Math.floor(text.length / 2);
          for (let j = 0; j < text.length; j++) this.glyph(i + Number(tall), x + j, text[j]);
        });
        this.describe();
        this.booting = true;
        this.timer = setTimeout(() => {
          this.booting = false;
          this.clearScreen();
          this.update();
        }, 2000);
      } else {
        this.update();
      }
    }

    stop() {
      clearTimeout(this.timer);
      this.booting = false;
    }

    clearScreen() {
      this.cells = Array.from({ length: this.canvas.height / 8 }, () => Array(16).fill(' '));
      this.context.fillStyle = '#101416';
      this.context.fillRect(0, 0, this.canvas.width, this.canvas.height);
      this.describe();
    }

    describe() {
      this.canvas.textContent = this.cells.map(row => row.join('').trimEnd()).join('\n').trimEnd();
      this.canvas.setAttribute('aria-label', 'OLED preview: ' + (this.canvas.textContent || 'blank'));
    }

    glyph(logicalRow, column, character) {
      // Res128x32 is enum index 2. That entry in v8.6.0's ROW_MAP is zero-initialized.
      const row = this.canvas.height === 32 ? 0 : logicalRow * 2;
      if (column < 0 || column >= 16) return;
      this.cells[row][column] = character;
      const x = column * 8, y = row * 8, offset = (character.charCodeAt(0) - 32) * 8;
      this.context.fillStyle = '#101416';
      this.context.fillRect(x, y, 8, 8);
      this.context.fillStyle = '#daefff';
      for (let dx = 0; dx < 8; dx++) {
        const bits = glyphs.charCodeAt(offset + dx);
        for (let dy = 0; dy < 8; dy++) if (bits & (1 << dy)) this.context.fillRect(x + dx, y + dy, 1, 1);
      }
    }

    write(key, text) {
      const field = this.elements[key];
      const next = text.slice(0, field.length).padEnd(field.length);
      for (let i = 0; i < next.length; i++) if (next[i] !== field.text[i]) field.dirty.add(i);
      field.text = next;
      field.updated = performance.now();
    }

    applyRetention() {
      if (Number(this.settings.midiEventRetentionTime)) {
        for (const key of transient) if (this.elements[key].text) this.write(key, '');
      }
    }

    update() {
      if (!this.enabled || this.booting) return;
      clearTimeout(this.timer);
      const now = performance.now(), retention = Number(this.settings.midiEventRetentionTime) * 1000;
      let next = Infinity;
      for (const key of transient) {
        const field = this.elements[key];
        if (!retention || !field.text.trim()) continue;
        const remaining = field.updated + retention - now;
        if (remaining <= 0) this.write(key, '');
        else next = Math.min(next, remaining);
      }
      // Apply changed characters in firmware element order, including overlapping cells.
      for (const field of Object.values(this.elements)) {
        for (const i of field.dirty) this.glyph(field.row, field.column + i, field.text[i]);
        field.dirty.clear();
      }
      this.describe();
      this.lastRefresh = now;
      if (Number.isFinite(next)) this.timer = setTimeout(() => this.update(), Math.ceil(next / 30) * 30);
    }

    queueUpdate() {
      if (!this.enabled || this.booting) return;
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.update(), Math.max(0, this.lastRefresh + 30 - performance.now()));
    }

    changePreset(index) {
      this.presetIndex = index;
      this.write('preset', 'P' + (index + 1));
      this.queueUpdate();
    }

    midi(direction, type, channel, index, value) {
      if (!this.enabled || this.booting || (direction === 'in' && type === 'SysEx Conf')) return;
      this.write(direction + 'Type', type);
      let detail;
      if (type === 'Note On' || type === 'Note Off') {
        const note = this.settings.alternateMidiNoteDisplay ? tonics[index % 12] + Math.floor(index / 12) : index;
        detail = 'CH' + channel + ' ' + note + ' v' + value;
      } else if (type === 'CC' || type === 'NRPN') {
        detail = 'CH' + channel + ' ' + index + ' ' + value;
      } else if (type === 'PC') {
        detail = 'CH' + channel + ' ' + index;
      } else if (type.startsWith('MMC ')) {
        detail = 'CH' + index;
      }
      if (detail !== undefined) this.write(direction + 'Value', detail);
      this.queueUpdate();
    }
  };
})();
