'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { test } = require('node:test');

function node() {
  const classes = new Set();
  return {
    style: {}, dataset: {}, children: [], innerHTML: '',
    classList: {
      add: name => classes.add(name),
      contains: name => classes.has(name),
      remove: name => classes.delete(name)
    },
    appendChild(child) { this.children.push(child); },
    addEventListener() {}
  };
}

// Load the actual slide creation and layout-change paths, without booting the desktop UI.
function load() {
  const context = vm.createContext({
    window: {}, SZ: {},
    document: { createElement: node, addEventListener() {} }
  });
  const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
  vm.runInContext(read('slide-renderer.js'), context);
  const controller = read('controller.js');
  const end = controller.lastIndexOf('})();');
  assert.ok(end >= 0);
  vm.runInContext(controller.slice(0, end) + `
    window.testSlides = {
      createNewPresentation, createNewSlide,
      changeLayout(slide, layout) {
        presentation = { slides: [slide] };
        currentSlideIndex = 0;
        pushUndo = renderMainCanvas = refreshSlidePanel = markDirty = () => {};
        changeSlideLayout(layout);
        return slide;
      }
    };
  ` + controller.slice(end), context);
  return {
    ...context.window.testSlides,
    renderer: context.window.PresentationsApp.SlideRenderer
  };
}

function checkTitleSlide(slide, renderer) {
  assert.equal(slide.elements.length, 2);
  const [title, subtitle] = slide.elements;
  assert.equal(title.placeholder, 'Click to add title');
  assert.equal(subtitle.placeholder, 'Click to add subtitle');
  for (const [element, size] of [[title, 44], [subtitle, 22]]) {
    assert.equal(element.type, 'textbox');
    assert.equal(element.content, '');
    assert.equal(element.x + element.w / 2, 480);
    assert.equal(element.fontSize, size);
    assert.equal(element.textAlign, 'center');
  }

  const checkRendered = (editable, scale, placeholder) => {
    const container = node();
    renderer.renderSlide(slide, container, { editable, scale });
    const boxes = container.children[0].children;
    for (const [i, size] of [[0, 44], [1, 22]]) {
      const inner = boxes[i].children[0];
      assert.equal(boxes[i].classList.contains('placeholder-empty'), placeholder);
      assert.equal(inner.style.fontSize, size + 'px');
      assert.equal(inner.style.textAlign, 'center');
      assert.equal(inner.innerHTML, placeholder ? slide.elements[i].placeholder : slide.elements[i].content);
    }
  };

  checkRendered(true, 0.5, true);
  title.content = 'A presentation';
  subtitle.content = 'Its subtitle';
  checkRendered(true, 1, false);
  checkRendered(false, 1, false);
}

test('given a new presentation, its title slide displays centred title-sized placeholders', () => {
  const app = load();
  checkTitleSlide(app.createNewPresentation().slides[0], app.renderer);
});

test('given an inserted title slide, it receives the same placeholder formatting', () => {
  const app = load();
  checkTitleSlide(app.createNewSlide('title', 1), app.renderer);
});

test('given an existing slide, changing its layout to Title Slide applies the same formatting', () => {
  const app = load();
  checkTitleSlide(app.changeLayout(app.createNewSlide('blank', 0), 'title'), app.renderer);
});

test('other layouts, existing textboxes and manual textboxes retain their own formatting', () => {
  const app = load();
  const existing = app.createNewPresentation().slides[0].elements[0];
  existing.fontSize = 31;
  existing.textAlign = 'right';
  app.createNewSlide('title', 1);
  assert.equal(existing.fontSize, 31);
  assert.equal(existing.textAlign, 'right');

  for (const layout of ['title-content', 'section', 'two-content', 'comparison', 'blank']) {
    for (const element of app.createNewSlide(layout, 1).elements) {
      assert.equal(element.fontSize, 18);
      assert.equal(element.textAlign, 'left');
    }
  }
  assert.equal(app.createNewSlide('blank', 1).elements.length, 0);
  const manual = app.renderer.createTextbox(0, 0, 100, 50, 'Text');
  assert.equal(manual.fontSize, 18);
  assert.equal(manual.textAlign, 'left');
});
