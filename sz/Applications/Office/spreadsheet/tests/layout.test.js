'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

const desktop = path.resolve(__dirname, '../../../..');

test('given a fresh desktop, launching Spreadsheet requests the documented default window size', async () => {
  const context = vm.createContext({ window: {}, URLSearchParams });
  for (const file of ['Applications/manifest.js', 'js/app-launcher.js'])
    vm.runInContext(fs.readFileSync(path.join(desktop, file), 'utf8'), context, { filename: file });

  const requests = [];
  const windowManager = {
    createWindow(config) {
      requests.push(config);
      return { id: 'win-1' };
    }
  };

  const SZ = context.window.SZ;
  const launcher = new SZ.AppLauncher(windowManager, null, null);
  await launcher.loadManifest(SZ.manifest);
  await launcher.launch('spreadsheet');

  assert.equal(requests.length, 1);
  const config = requests[0];
  assert.equal(config.appId, 'spreadsheet');
  assert.equal(config.datasource, 'Applications/Office/spreadsheet/index.html');
  assert.equal(config.width, 800);
  assert.equal(config.height, 680, 'the 500px default leaves too little room for worksheet rows');
  assert.equal(config.resizable, true);
  assert.equal(config.maximizable, true);
});
