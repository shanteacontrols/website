#!/usr/bin/env node
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { parseIndex, parseBoard, parseCapacity, parseSensors, RAW } = require('./sync-boards');
const { importUI } = require('./import-ui');

const root = path.resolve(__dirname, '..');
const sources = ['OpenDeck.wiki', 'OpenDeckUI'];

function git(args, options) {
  return execFileSync('git', args, { cwd: root, maxBuffer: 32 * 1024 * 1024, ...options });
}

function repository(dir) {
  const revision = git(['-C', dir, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const read = file => git(['-C', dir, 'show', revision + ':' + file]);
  return { revision, read, text: file => read(file).toString('utf8') };
}

function importWiki(wiki, output) {
  const boards = [];
  const capacities = {};
  const firmwareAvailable = fs.existsSync(path.join(root, 'OpenDeck/.git'));
  const hardware = {};
  for (const entry of parseIndex(wiki.text('Supported-boards.md'))) {
    const md = wiki.text(entry.slug + '.md');
    const board = parseBoard(entry, md);
    if (firmwareAvailable) {
      // Some wiki pages cover several hardware revisions. Preview the last listed revision.
      const targets = md.match(/^[*-] OpenDeck target names?: (.+)$/mi)?.[1].match(/`([\w-]+)`/g);
      if (targets?.length) {
        const target = targets.at(-1).slice(1, -1);
        const overlay = fs.readFileSync(path.join(root, 'OpenDeck/app/boards/opendeck', target, 'firmware.overlay'), 'utf8');
        hardware[entry.slug] = overlay.match(/zephyr-board\s*=\s*"([^"/]+)/)[1];
      }
    }
    capacities[entry.slug] = parseCapacity(board, md);
    if (board.image.startsWith(RAW + 'img/boards/')) {
      const file = decodeURIComponent(new URL(board.image).pathname.split('/').pop());
      if (!/^[\w.-]+\.(?:webp|png|jpe?g)$/i.test(file)) throw new Error('Invalid board photo: ' + board.image);
      board.photo = '/images/boards/' + file;
    }
    boards.push(board);
  }
  const rank = name => /^Official OpenDeck/.test(name) ? 0 : 1;
  boards.sort((a,b) => rank(a.name) - rank(b.name) || a.name.localeCompare(b.name, 'en'));
  output.json('_data/boards.json', boards);
  output.json('_data/signal_capacity.json', capacities);
  output.json('_data/signal_sensors.json', parseSensors(wiki.text('Supported-components.md')));
  if (firmwareAvailable) {
    const version = git(['-C', 'OpenDeck', 'describe', '--tags', '--abbrev=0'], { encoding: 'utf8' }).trim();
    output.json('_data/oled_firmware.json', { version, hardware });
  }
  return boards.length;
}

async function main(update) {
  if (update) {
    git(['submodule', 'update', '--init', '--remote', '--checkout', '--', ...sources], { stdio: 'inherit' });
  }
  const [wiki, ui] = sources.map(repository);
  // Parse both complete revisions before replacing any outputs. Preserve mtimes on identical imports.
  const files = new Map();
  const output = {
    set: (file, value) => files.set(file, Buffer.from(value)),
    json: (file, value) => files.set(file, Buffer.from(JSON.stringify(value, null, 2) + '\n'))
  };
  const count = importWiki(wiki, output);
  await importUI(ui, output);
  let changed = 0;
  for (const [file, bytes] of files) {
    const dest = path.join(root, file);
    if (fs.existsSync(dest) && fs.readFileSync(dest).equals(bytes)) continue;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    const temp = dest + '.tmp-' + process.pid;
    try {
      fs.writeFileSync(temp, bytes);
      fs.renameSync(temp, dest);
    } finally {
      fs.rmSync(temp, { force: true });
    }
    changed++;
  }
  console.log('Imported ' + count + ' boards from wiki ' + wiki.revision.slice(0, 8) +
    ' and configurator ' + ui.revision.slice(0, 8) + ' (' + changed + ' files updated).');
}

if (require.main === module) {
  main(process.argv.includes('--update')).catch(error => {
    console.error('OpenDeck source import failed: ' + error.message);
    process.exitCode = 1;
  });
}
module.exports = { main, repository };
