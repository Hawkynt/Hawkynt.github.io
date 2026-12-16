'use strict';

// Run: node --test sz/Applications/Office/notepad/tests/case-conversion.test.js
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

// Exercise the controller's actual conversion command without booting the desktop.
const source = fs.readFileSync(path.join(__dirname, '..', 'controller.js'), 'utf8');
const command = source.match(/^  function convertCase\(type\) \{[\s\S]*?^  \}/m);
assert.ok(command, 'Notepad case conversion command exists');

function convert(value, start = 0, end = start, type = 'title-case') {
  const editor = {
    value, selectionStart: start, selectionEnd: end,
    setRangeText(text, from, to) {
      this.value = this.value.slice(0, from) + text + this.value.slice(to);
      this.setSelectionRange(from + text.length, from + text.length);
    },
    setSelectionRange(from, to) {
      this.selectionStart = from;
      this.selectionEnd = to;
    },
    dispatchEvent() {},
    focus() {},
  };
  const context = { editor, pushUndo() {}, Event: class {} };
  vm.runInNewContext(command[0] + '\nconvertCase(' + JSON.stringify(type) + ');', context);
  return editor.value;
}

test('given a selected contraction and name, Title Case changes only the selection', () => {
  const input = "it's an o'neil test";
  assert.equal(convert('before ' + input + ' after', 7, 7 + input.length),
    "before It's An O'Neil Test after");
});

test('given English contractions and possessives, Title Case leaves suffixes alone', () => {
  assert.equal(convert("i'm you're he's we'd they'll we've don't james's couldn't've"),
    "I'm You're He's We'd They'll We've Don't James's Couldn't've");
  assert.equal(convert("it’s o’neil’s we’re shouldn’t’ve"), "It’s O’Neil’s We’re Shouldn’t’ve");
});

test('given ordinary separators and names, Title Case preserves existing boundaries and interior casing', () => {
  assert.equal(convert("'hello' o'sullivan d'artagnan\td'angelo\nfoo-bar iPhone NASA"),
    "'Hello' O'Sullivan D'Artagnan\tD'Angelo\nFoo-Bar IPhone NASA");
  assert.equal(convert("it'S"), "It'S");
  assert.equal(convert(''), '');
});

test('given no selection, the entire document is converted and other commands are unchanged', () => {
  assert.equal(convert("it's o'neil", 3), "It's O'Neil");
  assert.equal(convert("it's o'neil", 0, 0, 'uppercase'), "IT'S O'NEIL");
  assert.equal(convert("IT'S O'NEIL", 0, 0, 'lowercase'), "it's o'neil");
  assert.equal(convert("IT'S O'NEIL", 0, 0, 'sentence-case'), "It's o'neil");
  assert.equal(convert("It's", 0, 0, 'toggle-case'), "iT'S");
});
