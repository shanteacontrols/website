'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');
const bmp = require('bmp-js');
const { PNG } = require('pngjs');
const { repository } = require('./import-sources');

// The touchscreen demo's hotspot coordinates follow this version of the firmware artwork.
const artworkRevision = '4708651d53f77460529ac940f876c2de02a58dc1';
const cache = path.join(__dirname, '../.jekyll-cache/bergamot', artworkRevision);

async function touchscreenImage(page) {
  const cached = path.join(cache, page + '.png');
  try {
    return await fs.readFile(cached);
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  const url = 'https://media.githubusercontent.com/media/shanteacontrols/OpenDeck/' +
    artworkRevision + '/bin/touchscreen/img/bergamot/' + page + '.bmp';
  const response = await fetch(url);
  if (!response.ok) throw new Error('Bergamot artwork: HTTP ' + response.status + ' fetching ' + url);
  const { width, height, data } = bmp.decode(Buffer.from(await response.arrayBuffer()));
  // bmp-js returns ABGR. The original 24-bit artwork is fully opaque.
  for (let i = 0; i < data.length; i += 4) {
    const blue = data[i + 1];
    data[i] = data[i + 3];
    data[i + 1] = data[i + 2];
    data[i + 2] = blue;
    data[i + 3] = 255;
  }
  const png = PNG.sync.write({ width, height, data });
  const temp = cached + '.' + process.pid;
  await fs.writeFile(temp, png);
  await fs.rename(temp, cached);
  return png;
}

module.exports = async function buildImages(siteDir) {
  const wiki = repository('OpenDeck.wiki');
  const catalog = JSON.parse(await fs.readFile(path.join(__dirname, '../_data/boards.json'), 'utf8'));
  const boardsDir = path.join(siteDir, 'images/boards');
  const screensDir = path.join(siteDir, 'images/bergamot');
  await Promise.all([boardsDir, screensDir, cache].map(dir => fs.mkdir(dir, { recursive: true })));
  for (const board of catalog) {
    if (!board.photo) continue;
    const filename = path.basename(board.photo);
    await fs.writeFile(path.join(boardsDir, filename), wiki.read('img/boards/' + filename));
  }
  await fs.writeFile(path.join(screensDir, 'LICENSE.txt'), repository('OpenDeckUI').read('LICENSE'));
  await Promise.all([0, 1, 2, 3, 4].map(async page => {
    await fs.writeFile(path.join(screensDir, 'screen-' + page + '.png'), await touchscreenImage(page));
  }));
};
