#!/usr/bin/env node
'use strict';

const WIKI = 'https://github.com/shanteacontrols/OpenDeck/wiki/';
const RAW = 'https://raw.githubusercontent.com/wiki/shanteacontrols/OpenDeck/';

function parseIndex(markdown) {
  const boards = new Map();
  for (const match of markdown.matchAll(/^\s*[-*]\s+\[([^\]]+)\]\(([^\s)]+)\)/gm)) {
    let [, name, destination] = match;
    if (destination.startsWith(WIKI)) destination = destination.slice(WIKI.length);
    if (/^(?:#|[a-z]+:|\/)/i.test(destination)) continue;
    const slug = decodeURIComponent(destination.split('#')[0]).replace(/\.md$/, '');
    if (!slug || slug.includes('/') || slug.includes('\\')) continue;
    if (!boards.has(slug)) boards.set(slug, { name, slug });
  }
  if (!boards.size) throw new Error('Supported-boards.md contains no board links.');
  return [...boards.values()];
}

function parseBoard(board, markdown) {
  // Each board page places its board photo before its pinouts and wiring images.
  const imageMatch = markdown.match(/!\[[^\]]*\]\(<?([^\s)>]+)>?(?:\s+"[^"]*")?\)/);
  if (!imageMatch) throw new Error(`${board.slug}: no board photo found.`);
  let image = imageMatch[1];
  if (image.startsWith(WIKI)) image = RAW + image.slice(WIKI.length);
  if (image.startsWith('https://github.com/shanteacontrols/OpenDeck.wiki/blob/')) {
    image = RAW + image.replace(/^https:\/\/github\.com\/shanteacontrols\/OpenDeck\.wiki\/blob\/[^/]+\//, '');
  }
  image = new URL(image, RAW).href;
  if (!image.startsWith('https://')) throw new Error(`${board.slug}: photo must use HTTPS.`);
  function field(name) {
    const match = markdown.match(new RegExp(`^\\s*[-*]\\s+${name}:\\s*(.+)$`, 'mi'));
    return match ? match[1].trim() : 'See board guide';
  }
  return {
    name: board.name.replace(/ boards$/, ' board'),
    image,
    url: WIKI + encodeURIComponent(board.slug),
    midi: field('MIDI'),
    osc: field('OSC')
  };
}

function section(markdown, title) {
  const match = markdown.match(new RegExp('^### ' + title + '[ \\t]*\\r?\\n([\\s\\S]*?)(?=^#{1,3} |(?![\\s\\S]))', 'mi'));
  return match ? match[1] : '';
}

function rows(markdown) {
  return markdown.split(/\r?\n/).filter(line => /^\|.*\|\s*$/.test(line))
    .map(line => line.trim().slice(1, -1).split('|').map(cell => cell.trim()));
}

function parseCapacity(board, markdown) {
  function count(label) {
    const found = markdown.match(new RegExp('^\\s*[-*] (?:' + label + '):\\s*(\\d+)\\b([^\\n]*)', 'mi'));
    if (!found) throw new Error(board.name + ': missing capacity for ' + label);
    return { number: Number(found[1]), detail: found[2] };
  }
  if ([board.midi, board.osc].includes('See board guide')) throw new Error(board.name + ': missing transport overview');
  const ports = board.midi.split(/,\s*/).filter(p => p !== 'No');
  if (board.osc === 'Ethernet') ports.push('OSC');
  if ((!ports.length || ports.some(p => !['USB','DIN','BLE','OSC'].includes(p))) || !['No','Ethernet'].includes(board.osc)) {
    throw new Error(board.name + ': unrecognized transports ' + [board.midi, board.osc].join(' / '));
  }
  const outputs = count('Basic outputs|Outputs');
  const strip = markdown.match(/^\s*[-*] LED strip:\s*(.+)$/mi);
  const pixels = strip && strip[1].match(/(\d+)\s+pixels?\b/i);
  if (strip && !pixels && !/^(?:no|none|not supported)\b/i.test(strip[1])) throw new Error(board.name + ': unknown strip capacity');
  const din = section(markdown, 'DIN MIDI');
  const dinPins = rows(din).slice(2).flat();
  const touchPins = rows(section(markdown, 'Touchscreen')).filter(([label]) => /^(rx|tx)$/i.test(label));
  return {
    ports, digital: count('Digital inputs').number, analog: count('Analog inputs').number,
    encoders: rows(section(markdown, 'Rotary encoders')).filter(([id]) => /^\d+$/.test(id)).length,
    outputs: outputs.number, pwm: /PWM/i.test(outputs.detail), pixels: pixels ? Number(pixels[1]) : 0,
    touch: touchPins.length > 0,
    shared: touchPins.some(([,pin]) => dinPins.includes(pin)),
    dinCircuit: /corresponding circuitry|external (?:MIDI )?circuitry/i.test(din),
    i2c: /\bSDA\b/i.test(section(markdown, 'I2C'))
  };
}

function parseSensors(markdown) {
  const sensorSection = markdown.split(/^## Sensors\s*$/m)[1]?.split(/^## /m)[0] || '';
  const models = {};
  for (const entry of sensorSection.split(/^### /m).slice(1)) {
    const [name, ...lines] = entry.split(/\r?\n/);
    const paragraph = lines.join('\n').trim().split(/\n\s*\n/)[0];
    if (!paragraph) throw new Error('Missing description for sensor ' + name);
    models[name.trim()] = paragraph.replace(/\s+/g, ' ');
  }
  if (!Object.keys(models).length) throw new Error('Supported-components.md contains no sensor models');
  return models;
}

module.exports = { parseIndex, parseBoard, parseCapacity, parseSensors, RAW };

if (require.main === module) require('./import-sources').main(true);
