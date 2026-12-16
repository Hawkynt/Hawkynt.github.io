;(function () {
'use strict';

const frame = document.getElementById('plotter');
const result = document.getElementById('result');
const failures = [];
let count = 0;

function check(condition, message) {
  ++count;
  if (!condition)
    failures.push(message);
}

function edit(input, expression) {
  input.scrollIntoView({ block: 'nearest' });
  input.focus();
  input.value = expression;
  input.setSelectionRange(expression.length, expression.length);
  input.dispatchEvent(new frame.contentWindow.Event('input', { bubbles: true }));
}

function checkError(input, reason, position, label) {
  const card = input.closest('.function-card');
  const error = card.querySelector('.error-text');
  check(error.textContent.includes(reason), label + ': readable reason');
  if (position !== null)
    check(error.textContent.includes('character ' + position), label + ': original character position');
  check(input.classList.contains('invalid'), label + ': invalid outline');
  check(input.getAttribute('aria-invalid') === 'true', label + ': accessible invalid state');
  check(!!error.id && input.getAttribute('aria-describedby') === error.id, label + ': associated diagnostic');
  const bounds = error.getBoundingClientRect();
  const list = card.closest('.function-list').getBoundingClientRect();
  const sidebar = card.closest('.sidebar').getBoundingClientRect();
  check(bounds.height > 0 && !error.hidden && frame.contentWindow.getComputedStyle(error).visibility === 'visible', label + ': visible message');
  check(bounds.top >= Math.max(list.top, sidebar.top) - 1 &&
    bounds.bottom <= Math.min(list.bottom, sidebar.bottom) + 1, label + ': message not vertically clipped');
  check(error.scrollWidth <= error.clientWidth + 1, label + ': message wraps without horizontal scrolling');
}

function checkValid(input, label) {
  const error = input.closest('.function-card').querySelector('.error-text');
  check(error.textContent === '', label + ': diagnostic cleared');
  check(!input.classList.contains('invalid'), label + ': outline cleared');
  check(input.getAttribute('aria-invalid') !== 'true', label + ': accessible invalid state cleared');
}

frame.addEventListener('load', () => {
  try {
    const doc = frame.contentDocument;
    let inputs = doc.querySelectorAll('.expr-input');
    check(inputs.length === 2, 'default functions loaded');

    edit(inputs[0], 'x(');
    checkError(inputs[0], 'Missing closing parenthesis', 2, 'unclosed parenthesis at default size');
    checkValid(inputs[1], 'unrelated second function');

    edit(inputs[1], '  foo(x)');
    checkError(inputs[1], 'Unknown symbol "foo"', 3, 'unknown symbol in second card');
    check(inputs[0].classList.contains('invalid'), 'first function remains invalid');

    edit(inputs[1], 'x @');
    checkError(inputs[1], 'Unexpected "@"', 3, 'unexpected character');
    edit(inputs[1], 'x^2');
    checkValid(inputs[1], 'corrected second function');

    doc.getElementById('btnAddFunction').click();
    inputs = doc.querySelectorAll('.expr-input');
    check(inputs[0].closest('.function-card').querySelector('.error-text').textContent.includes('Missing closing parenthesis'),
      'recreated card preserves diagnostic');
    check(inputs[0].getAttribute('aria-invalid') === 'true', 'recreated card preserves invalid state');
    checkError(inputs[2], 'Expression is empty', null, 'new empty expression');
    edit(inputs[2], 't*x');
    checkValid(inputs[2], 'corrected parametric function');

    frame.width = 420;
    frame.height = 400;
    const unknown = 'unknown'.repeat(12);
    edit(inputs[1], unknown + '(x)');
    checkError(inputs[1], 'Unknown symbol', 1, 'long diagnostic in small window');
    edit(inputs[1], 'sqrt(x)');
    checkValid(inputs[1], 'domain gaps are not parse errors');
  } catch (error) {
    failures.push(error.stack || String(error));
  }

  result.textContent = failures.length ? 'FAIL\n' + failures.join('\n') : 'PASS (' + count + ' checks)';
  result.dataset.status = failures.length ? 'fail' : 'pass';
});
frame.src = '../index.html';

})();
