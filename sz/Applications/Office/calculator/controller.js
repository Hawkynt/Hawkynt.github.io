;(function() {
  'use strict';

  const MAX_DIGITS = 16;
  const display = document.getElementById('display');
  const displayExpr = document.getElementById('display-expr');
  const indMemory = document.getElementById('ind-memory');
  const indSto = document.getElementById('ind-sto');
  const indParen = document.getElementById('ind-paren');
  const indAngle = document.getElementById('ind-angle');
  const indBase = document.getElementById('ind-base');
  const indWordSize = document.getElementById('ind-wordsize');
  const indMode = document.getElementById('ind-mode');
  const buttonArea = document.getElementById('button-area');
  const baseDisplay = document.getElementById('base-display');
  const bitDisplayEl = document.getElementById('bit-display');
  const programmerSelectors = document.getElementById('programmer-selectors');
  const angleToggle = document.getElementById('angle-toggle');
  const memorySlotsEl = document.getElementById('memory-slots');
  const stoBtn = document.getElementById('btn-sto');

  // -----------------------------------------------------------------------
  // State
  // -----------------------------------------------------------------------
  let currentMode = 'standard';
  let currentValue = '0';
  let currentResult = null; // Unformatted result, or null while editing an entry.
  let expressionText = '';
  let valStack = [];
  let opStack = [];
  let exprTokens = [];
  let lastOperandExpr = null;
  let hasTypedOperand = false;
  let waitingForOperand = false;
  let resetOnNextDigit = false;
  let memory = 0n;
  const memorySlots = { A: 0n, B: 0n, C: 0n, D: 0n, E: 0n, F: 0n };
  let storeSlotPending = false;
  let hasError = false;

  // Scientific state
  let angleUnit = 'deg'; // 'deg' or 'rad'

  // Programmer state
  let currentBase = 10;
  let wordSize = 32;
  // Expression stack for parentheses (scientific mode)
  const parenStack = [];

  // -----------------------------------------------------------------------
  // Utility: two's complement integer handling
  // -----------------------------------------------------------------------
  const WORD_MASKS = {
    8: 0xFFn,
    16: 0xFFFFn,
    32: 0xFFFFFFFFn,
    64: 0xFFFFFFFFFFFFFFFFn
  };

  function clampToWordSize(val) {
    const mask = WORD_MASKS[wordSize];
    const big = typeof val === 'bigint' ? val : BigInt(Math.trunc(val));
    return big & mask;
  }

  function bigIntToSigned(big) {
    const mask = WORD_MASKS[wordSize];
    big = big & mask;
    const signBit = 1n << BigInt(wordSize - 1);
    if (big & signBit)
      return big - (mask + 1n);
    return big;
  }

  function parseBigIntBase(str, base) {
    const clean = String(str || '').trim().toUpperCase();
    if (!clean) return 0n;
    const neg = clean[0] === '-';
    const digits = neg ? clean.slice(1) : clean;
    if (!digits) return 0n;
    const b = BigInt(base);
    let acc = 0n;
    for (let i = 0; i < digits.length; ++i) {
      const code = digits.charCodeAt(i);
      let d;
      if (code >= 48 && code <= 57) d = code - 48;
      else if (code >= 65 && code <= 70) d = code - 55;
      else return 0n;
      if (d >= base) return 0n;
      acc = acc * b + BigInt(d);
    }
    return neg ? -acc : acc;
  }

  function getCurrentIntValue() {
    if (hasError)
      return 0n;
    return bigIntToSigned(clampToWordSize(parseBigIntBase(currentValue, currentBase)));
  }

  function formatIntForBase(val, base) {
    const mask = WORD_MASKS[wordSize];
    const big = (typeof val === 'bigint' ? val : BigInt(Math.trunc(val))) & mask;
    return big.toString(base).toUpperCase();
  }

  // -----------------------------------------------------------------------
  // Theme luminance detection (keeps keycaps and LCD crisp in light & dark)
  // -----------------------------------------------------------------------
  const BASE_NAMES = { 16: 'HEX', 10: 'DEC', 8: 'OCT', 2: 'BIN' };
  const WORD_NAMES = { 8: 'BYTE', 16: 'WORD', 32: 'DWORD', 64: 'QWORD' };
  const MODE_SHORT = { standard: 'STD', scientific: 'SCI', programmer: 'PRG' };
  const OP_SYMBOLS = {
    '/': '\u00F7',
    '*': '\u00D7',
    '-': '\u2212',
    '+': '+',
    pow: '^',
    yroot: 'y\u221A',
    logbase: 'log_',
    mod: 'mod'
  };
  const OP_PRECEDENCE = {
    OR: 1, NOR: 1,
    XOR: 2, NXOR: 2,
    AND: 3, NAND: 3,
    LSH: 4, RSH: 4, ARSH: 4, ROL: 4, ROR: 4,
    '+': 5, '-': 5,
    '*': 6, '/': 6, mod: 6,
    pow: 7, yroot: 7, logbase: 7
  };

  function getPrecedence(op) {
    return OP_PRECEDENCE[op] || 5;
  }

  function isRightAssociative(op) {
    return op === 'pow';
  }

  function normalizeResult(val) {
    return currentMode === 'programmer' ? bigIntToSigned(clampToWordSize(val)) : val;
  }

  function resetExpressionState() {
    valStack = [];
    opStack = [];
    exprTokens = [];
    lastOperandExpr = null;
    hasTypedOperand = false;
    expressionText = '';
    waitingForOperand = false;
    parenStack.length = 0;
  }

  function buildExpressionText(suffix) {
    const parts = [];
    for (const frame of parenStack) {
      if (frame.exprTokens.length > 0)
        parts.push(frame.exprTokens.join(' '));
      parts.push('(');
    }
    if (exprTokens.length > 0)
      parts.push(exprTokens.join(' '));
    if (suffix)
      parts.push(suffix);
    return parts.join(' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');
  }

  function reduceStacks(rhs, minPrecedence, rightAssoc) {
    let val = rhs;
    while (opStack.length > 0) {
      const topOp = opStack[opStack.length - 1];
      const topPrec = getPrecedence(topOp);
      if (rightAssoc ? topPrec <= minPrecedence : topPrec < minPrecedence)
        break;
      opStack.pop();
      const lhs = valStack.pop();
      const res = performOperation(topOp, lhs, val);
      if (!isValidResult(res))
        return { error: true };
      val = normalizeResult(res);
    }
    return { error: false, value: val };
  }

  function parseCssColor(str) {
    if (!str) return null;
    const s = str.trim();
    const rgb = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i.exec(s);
    if (rgb) return [+rgb[1], +rgb[2], +rgb[3]];
    const hex6 = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s);
    if (hex6) return [parseInt(hex6[1], 16), parseInt(hex6[2], 16), parseInt(hex6[3], 16)];
    const hex3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(s);
    if (hex3) return [parseInt(hex3[1] + hex3[1], 16), parseInt(hex3[2] + hex3[2], 16), parseInt(hex3[3] + hex3[3], 16)];
    return null;
  }

  function relativeLuminance(rgb) {
    const [r, g, b] = rgb.map(v => {
      const c = v / 255;
      return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function detectDarkTheme() {
    if (SZ.Dlls && SZ.Dlls.GDI32 && SZ.Dlls.GDI32.GetSysColor && typeof COLOR_BTNFACE !== 'undefined' && document.getElementById('sz-theme')) {
      const rgb = SZ.Dlls.GDI32.GetSysColor(COLOR_BTNFACE);
      if (Array.isArray(rgb) && rgb.length >= 3)
        return relativeLuminance(rgb) < 0.25;
    }
    if (typeof getComputedStyle === 'function' && document.documentElement) {
      const rootStyle = getComputedStyle(document.documentElement);
      const face = parseCssColor(rootStyle.getPropertyValue('--sz-color-button-face'))
        || parseCssColor(rootStyle.getPropertyValue('--sz-color-window'));
      if (face)
        return relativeLuminance(face) < 0.25;
    }
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function')
      return window.matchMedia('(prefers-color-scheme: dark)').matches;
    return false;
  }

  function updateThemeClass() {
    if (document.body && document.body.classList)
      document.body.classList.toggle('calc-dark', detectDarkTheme());
  }

  function formatDisplayOperand(val) {
    const raw = formatResult(val);
    return currentMode !== 'programmer' && /^-?\d+$/.test(raw) ? formatIntegerDisplay(raw) : raw;
  }

  function updateLcdMeta() {
    if (displayExpr)
      displayExpr.textContent = expressionText;
    if (indMemory)
      indMemory.classList.toggle('hidden', memory === 0 || memory === 0n);
    if (indSto)
      indSto.classList.toggle('hidden', !storeSlotPending || currentMode !== 'scientific');
    if (stoBtn && stoBtn.classList)
      stoBtn.classList.toggle('active', storeSlotPending);
    if (indParen) {
      indParen.classList.toggle('hidden', parenStack.length === 0);
      indParen.textContent = parenStack.length > 0 ? '(' + parenStack.length : '';
    }
    if (indAngle) {
      indAngle.classList.toggle('hidden', currentMode !== 'scientific');
      indAngle.textContent = angleUnit.toUpperCase();
    }
    if (indBase) {
      indBase.classList.toggle('hidden', currentMode !== 'programmer');
      indBase.textContent = BASE_NAMES[currentBase] || String(currentBase);
    }
    if (indWordSize) {
      indWordSize.classList.toggle('hidden', currentMode !== 'programmer');
      indWordSize.textContent = WORD_NAMES[wordSize] || (wordSize + 'b');
    }
    if (indMode)
      indMode.textContent = MODE_SHORT[currentMode] || 'STD';
  }

  // -----------------------------------------------------------------------
  // Display
  // -----------------------------------------------------------------------
  function updateDisplay(text) {
    if (text === undefined || text === null)
      text = currentValue;

    display.textContent = currentMode !== 'programmer' && resetOnNextDigit && /^-?\d+$/.test(text)
      ? formatIntegerDisplay(text) : text;

    const availableWidth = display.clientWidth || (document.getElementById('display-container').clientWidth - 8);
    let fontSize = 34;
    display.style.fontSize = fontSize + 'px';

    while (availableWidth > 0 && display.scrollWidth > availableWidth + 1 && fontSize > 14) {
      --fontSize;
      display.style.fontSize = fontSize + 'px';
    }

    updateLcdMeta();

    if (currentMode === 'programmer')
      updateBaseDisplay();
  }

  function updateBaseDisplay() {
    const val = getCurrentIntValue();
    document.getElementById('base-hex').textContent = formatIntForBase(val, 16);
    document.getElementById('base-dec').textContent = formatIntForBase(val, 10);
    document.getElementById('base-oct').textContent = formatIntForBase(val, 8);
    document.getElementById('base-bin').textContent = formatIntForBase(val, 2);
    for (const row of document.querySelectorAll('.base-row[data-base]'))
      row.classList.toggle('active', parseInt(row.dataset.base, 10) === currentBase);
    updateBitDisplay();
  }

  function updateBitDisplay() {
    const val = getCurrentIntValue();
    const mask = WORD_MASKS[wordSize];
    const big = (typeof val === 'bigint' ? val : BigInt(Math.trunc(val))) & mask;

    bitDisplayEl.innerHTML = '';
    for (let g = wordSize - 4; g >= 0; g -= 4) {
      const group = document.createElement('div');
      group.className = 'bit-group';

      const label = document.createElement('div');
      label.className = 'bit-group-label';
      label.textContent = g + 3;
      group.appendChild(label);

      const bits = document.createElement('div');
      bits.className = 'bit-group-bits';

      for (let b = 3; b >= 0; --b) {
        const bitIndex = g + b;
        const cell = document.createElement('div');
        const isOn = (big >> BigInt(bitIndex)) & 1n;
        cell.className = 'bit-cell' + (isOn ? ' on' : '');
        cell.textContent = isOn ? '1' : '0';
        cell.dataset.bit = bitIndex;
        cell.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          toggleBit(bitIndex);
        });
        bits.appendChild(cell);
      }
      group.appendChild(bits);
      bitDisplayEl.appendChild(group);
    }
  }

  function toggleBit(bitIndex) {
    const val = getCurrentIntValue();
    const mask = WORD_MASKS[wordSize];
    let big = (typeof val === 'bigint' ? val : BigInt(Math.trunc(val))) & mask;
    big ^= (1n << BigInt(bitIndex));
    const signed = bigIntToSigned(big);
    setEntry(formatIntForBase(signed, currentBase));
    lastOperandExpr = null;
    hasTypedOperand = true;
    waitingForOperand = false;
    resetOnNextDigit = true;
    updateDisplay();
  }

  // Format the display without rounding the integer held in currentValue.
  function formatIntegerDisplay(text) {
    const sign = text[0] === '-' ? '-' : '';
    const digits = sign ? text.slice(1) : text;
    if (digits.length <= MAX_DIGITS)
      return text;

    const exponent = digits.length - 1;
    const suffix = 'e+' + exponent;
    const precision = MAX_DIGITS - sign.length - suffix.length - 1;
    const rounded = BigInt(digits.slice(0, precision)) +
      (digits[precision] >= '5' ? 1n : 0n);
    const leading = rounded.toString();
    if (leading.length > precision)
      return sign + '1e+' + (exponent + 1);
    const fraction = leading.slice(1).replace(/0+$/, '');
    return sign + leading[0] + (fraction ? '.' + fraction : '') + suffix;
  }

  function isValidResult(num) {
    return typeof num === 'bigint' || Number.isFinite(num);
  }

  function formatNumber(num) {
    if (typeof num === 'bigint')
      return num.toString();
    if (!isFinite(num))
      return 'Error';

    // whole numbers are exact: show every digit that fits
    if (Number.isSafeInteger(num))
      if (String(num).length <= MAX_DIGITS)
        return String(num);

    // 15 significant digits drop binary noise: 0.1 + 0.2 shows as 0.3
    const clean = Number(num.toPrecision(15));
    const str = String(clean);
    if (str.length <= MAX_DIGITS)
      return str;

    // too many decimals: round them away while the integer part fits
    const mag = Math.abs(clean);
    if (mag >= 1e-6 && mag < 10 ** (MAX_DIGITS - 2)) {
      const intDigits = mag >= 1 ? Math.floor(Math.log10(mag)) + 1 : 1;
      const decimals = Math.max(0, MAX_DIGITS - intDigits - 1 - (clean < 0 ? 1 : 0));
      const fixed = clean.toFixed(Math.min(decimals, 20)).replace(/\.?0+$/, '');
      if (fixed.length <= MAX_DIGITS && Number(fixed) !== 0)
        return fixed;
    }

    for (let digits = MAX_DIGITS - 6; digits >= 0; --digits) {
      const exp = clean.toExponential(digits).replace(/\.?0+e/, 'e');
      if (exp.length <= MAX_DIGITS)
        return exp;
    }
    return clean.toExponential(0);
  }

  function clearError() {
    hasError = false;
  }

  // -----------------------------------------------------------------------
  // Standard operations
  // -----------------------------------------------------------------------
  function performOperation(op, a, b) {
    // Bitwise binary operations (programmer mode) use exact BigInt word semantics
    const bitwiseOps = ['AND', 'OR', 'XOR', 'NXOR', 'NAND', 'NOR', 'LSH', 'RSH', 'ARSH', 'ROL', 'ROR'];
    if (bitwiseOps.includes(op))
      return performBitwiseOp(op, a, b);

    // Only whole-number operations use exact integer arithmetic. Non-integral
    // division and mixed operands use the existing floating-point path.
    if (typeof a === 'bigint' && typeof b === 'bigint') {
      switch (op) {
        case '+': return a + b;
        case '-': return a - b;
        case '*': return a * b;
        case '/':
          if (b === 0n) return NaN;
          if (currentMode === 'programmer' || a % b === 0n) return a / b;
          break;
        case 'mod': return b === 0n ? NaN : a % b;
      }
    }
    a = Number(a);
    b = Number(b);

    switch (op) {
      case '+': return a + b;
      case '-': return a - b;
      case '*': return a * b;
      case '/':
        if (b === 0) return NaN;
        return a / b;
      case 'mod':
        if (b === 0) return NaN;
        return a % b;
      case 'pow': return Math.pow(a, b);
      case 'yroot':
        if (b === 0) return NaN;
        return Math.pow(a, 1 / b);
      case 'logbase':
        if (a <= 0 || b <= 0 || b === 1) return NaN;
        return Math.log(a) / Math.log(b);
      default: return b;
    }
  }

  // -----------------------------------------------------------------------
  // Programmer bitwise operations (exact wordSize BigInt semantics)
  // -----------------------------------------------------------------------
  function performBitwiseOp(op, a, b) {
    const mask = WORD_MASKS[wordSize];
    const ba = (typeof a === 'bigint' ? a : BigInt(Math.trunc(a))) & mask;
    const bb = (b !== undefined) ? ((typeof b === 'bigint' ? b : BigInt(Math.trunc(b))) & mask) : 0n;
    const ws = BigInt(wordSize);
    let result;

    switch (op) {
      case 'AND': result = ba & bb; break;
      case 'OR': result = ba | bb; break;
      case 'XOR': result = ba ^ bb; break;
      case 'NXOR': result = (~(ba ^ bb)) & mask; break;
      case 'NOT': result = (~ba) & mask; break;
      case 'NAND': result = (~(ba & bb)) & mask; break;
      case 'NOR': result = (~(ba | bb)) & mask; break;
      case 'LSH': result = bb >= ws ? 0n : (ba << bb) & mask; break;
      case 'RSH': result = bb >= ws ? 0n : ba >> bb; break;
      case 'ARSH': {
        const signBit = 1n << (ws - 1n);
        const signedBa = (ba & signBit) ? (ba - (mask + 1n)) : ba;
        const shift = bb >= ws ? (ws - 1n) : bb;
        result = (signedBa >> shift) & mask;
        break;
      }
      case 'ROL': {
        const shift = bb % ws;
        result = shift === 0n ? ba : ((ba << shift) | (ba >> (ws - shift))) & mask;
        break;
      }
      case 'ROR': {
        const shift = bb % ws;
        result = shift === 0n ? ba : ((ba >> shift) | (ba << (ws - shift))) & mask;
        break;
      }
      case 'POPCNT': {
        let count = 0n;
        let v = ba;
        while (v > 0n) {
          v &= (v - 1n);
          ++count;
        }
        result = count;
        break;
      }
      case 'ZCNT': {
        let ones = 0n;
        let v = ba;
        while (v > 0n) {
          v &= (v - 1n);
          ++ones;
        }
        result = ws - ones;
        break;
      }
      case 'LZCNT': {
        let count = 0n;
        for (let i = wordSize - 1; i >= 0; --i) {
          if ((ba >> BigInt(i)) & 1n) break;
          ++count;
        }
        result = count;
        break;
      }
      case 'TZCNT': {
        let count = 0n;
        for (let i = 0; i < wordSize; ++i) {
          if ((ba >> BigInt(i)) & 1n) break;
          ++count;
        }
        result = count;
        break;
      }
      case 'LOCNT': {
        let count = 0n;
        for (let i = wordSize - 1; i >= 0; --i) {
          if (!((ba >> BigInt(i)) & 1n)) break;
          ++count;
        }
        result = count;
        break;
      }
      case 'TOCNT': {
        let count = 0n;
        for (let i = 0; i < wordSize; ++i) {
          if (!((ba >> BigInt(i)) & 1n)) break;
          ++count;
        }
        result = count;
        break;
      }
      case 'BITREV': {
        let rev = 0n;
        for (let i = 0; i < wordSize; ++i) {
          if ((ba >> BigInt(i)) & 1n)
            rev |= (1n << BigInt(wordSize - 1 - i));
        }
        result = rev;
        break;
      }
      case 'BSWAP': {
        const bytes = wordSize / 8;
        let swapped = 0n;
        for (let i = 0; i < bytes; ++i) {
          const byteVal = (ba >> BigInt(i * 8)) & 0xFFn;
          swapped |= (byteVal << BigInt((bytes - 1 - i) * 8));
        }
        result = swapped & mask;
        break;
      }
      default: result = ba; break;
    }
    return bigIntToSigned(result);
  }

  // -----------------------------------------------------------------------
  // Handlers
  // -----------------------------------------------------------------------
  function handleDigit(digit) {
    if (hasError) {
      clearError();
      setEntry('0');
      resetExpressionState();
    }

    if (currentMode === 'programmer') {
      const validDigits = getValidDigitsForBase();
      if (!validDigits.includes(digit.toUpperCase()))
        return;
    }

    if (resetOnNextDigit) {
      if (opStack.length === 0 && parenStack.length === 0)
        expressionText = '';
      setEntry('0');
      resetOnNextDigit = false;
    }

    lastOperandExpr = null;
    hasTypedOperand = true;
    waitingForOperand = false;

    if (currentValue === '0' && digit !== '0')
      setEntry(digit.toUpperCase());
    else if (currentValue === '0' && digit === '0')
      setEntry('0');
    else
      setEntry((currentValue + digit).toUpperCase());

    updateDisplay();
  }

  function getValidDigitsForBase() {
    switch (currentBase) {
      case 2: return ['0', '1'];
      case 8: return ['0', '1', '2', '3', '4', '5', '6', '7'];
      case 10: return ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9'];
      case 16: return ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', 'A', 'B', 'C', 'D', 'E', 'F'];
      default: return [];
    }
  }

  function handleDecimal() {
    if (currentMode === 'programmer')
      return;

    if (hasError) {
      clearError();
      setEntry('0.');
      resetExpressionState();
      updateDisplay();
      return;
    }

    if (resetOnNextDigit) {
      if (opStack.length === 0 && parenStack.length === 0)
        expressionText = '';
      setEntry('0.');
      lastOperandExpr = null;
      hasTypedOperand = true;
      waitingForOperand = false;
      resetOnNextDigit = false;
      updateDisplay();
      return;
    }

    lastOperandExpr = null;
    hasTypedOperand = true;
    waitingForOperand = false;

    if (!currentValue.includes('.'))
      setEntry(currentValue + '.');

    updateDisplay();
  }

  function parseCurrentValue() {
    if (currentMode === 'programmer')
      return getCurrentIntValue();
    if (currentResult !== null)
      return currentResult;
    if (/^-?\d+(?:\.0*)?$/.test(currentValue))
      return BigInt(currentValue.split('.')[0]);
    return parseFloat(currentValue);
  }

  function setEntry(text) {
    currentValue = text;
    currentResult = null;
  }

  function setResult(num) {
    setEntry(formatResult(num));
    if (currentMode !== 'programmer' && isValidResult(num))
      currentResult = num;
  }

  function formatResult(num) {
    if (currentMode === 'programmer') {
      const clamped = bigIntToSigned(clampToWordSize(num));
      return formatIntForBase(clamped, currentBase);
    }
    return formatNumber(num);
  }

  function handleOperator(op) {
    if (hasError)
      return;

    const opSymbol = OP_SYMBOLS[op] || op;
    const prec = getPrecedence(op);
    const rightAssoc = isRightAssociative(op);

    if (waitingForOperand && opStack.length > 0) {
      opStack.pop();
      const prevVal = valStack.pop();
      if (exprTokens.length > 0)
        exprTokens.pop();

      const reduced = reduceStacks(prevVal, prec, rightAssoc);
      if (reduced.error) {
        setError();
        return;
      }

      valStack.push(reduced.value);
      opStack.push(op);
      exprTokens.push(opSymbol);
      if (reduced.value !== prevVal)
        setResult(reduced.value);
      expressionText = buildExpressionText();
      hasTypedOperand = false;
      waitingForOperand = true;
      resetOnNextDigit = true;
      updateDisplay();
      return;
    }

    const current = parseCurrentValue();
    exprTokens.push(lastOperandExpr || formatDisplayOperand(current));
    lastOperandExpr = null;

    const reduced = reduceStacks(current, prec, rightAssoc);
    if (reduced.error) {
      setError();
      return;
    }

    valStack.push(reduced.value);
    opStack.push(op);
    exprTokens.push(opSymbol);
    if (reduced.value !== current)
      setResult(reduced.value);
    expressionText = buildExpressionText();
    hasTypedOperand = false;
    waitingForOperand = true;
    resetOnNextDigit = true;
    updateDisplay();
  }

  function handleEquals() {
    if (hasError)
      return;

    if (opStack.length === 0 && parenStack.length === 0) {
      if (lastOperandExpr) {
        expressionText = lastOperandExpr + ' =';
        lastOperandExpr = null;
        hasTypedOperand = false;
        resetOnNextDigit = true;
        updateDisplay();
      }
      return;
    }

    let val = parseCurrentValue();
    const rhsExpr = lastOperandExpr || formatDisplayOperand(val);
    const closingParens = ')'.repeat(parenStack.length);
    const finalExpr = buildExpressionText(rhsExpr + closingParens + ' =');

    for (;;) {
      const reduced = reduceStacks(val, 0, false);
      if (reduced.error) {
        setError();
        return;
      }
      val = reduced.value;
      if (parenStack.length === 0)
        break;
      const frame = parenStack.pop();
      valStack = frame.valStack;
      opStack = frame.opStack;
      exprTokens = frame.exprTokens;
    }

    valStack = [];
    opStack = [];
    exprTokens = [];
    lastOperandExpr = null;
    hasTypedOperand = false;
    waitingForOperand = false;
    expressionText = finalExpr;
    setResult(val);
    resetOnNextDigit = true;
    updateDisplay();
  }

  function handleClear() {
    setEntry('0');
    resetExpressionState();
    resetOnNextDigit = false;
    hasError = false;
    updateDisplay();
  }

  function handleClearEntry() {
    if (hasError) {
      handleClear();
      return;
    }
    setEntry('0');
    lastOperandExpr = null;
    hasTypedOperand = false;
    waitingForOperand = false;
    resetOnNextDigit = false;
    updateDisplay();
  }

  function handleBackspace() {
    if (hasError || resetOnNextDigit)
      return;

    if (currentValue.length <= 1 || (currentValue.length === 2 && currentValue[0] === '-'))
      setEntry('0');
    else
      setEntry(currentValue.slice(0, -1));

    updateDisplay();
  }

  function handleNegate() {
    if (hasError)
      return;

    lastOperandExpr = null;
    hasTypedOperand = true;
    waitingForOperand = false;

    if (currentMode === 'programmer') {
      const val = getCurrentIntValue();
      const negated = bigIntToSigned(clampToWordSize(-val));
      setEntry(formatIntForBase(negated, currentBase));
      resetOnNextDigit = true;
      updateDisplay();
      return;
    }

    if (currentResult !== null) {
      setResult(-currentResult);
      updateDisplay();
      return;
    }

    if (currentValue === '0' || currentValue === '0.')
      return;

    if (currentValue[0] === '-')
      setEntry(currentValue.slice(1));
    else
      setEntry('-' + currentValue);

    updateDisplay();
  }

  function handlePercent() {
    if (hasError || currentMode === 'programmer')
      return;

    const current = Number(parseCurrentValue());
    if (opStack.length > 0) {
      const topOp = opStack[opStack.length - 1];
      const topVal = valStack[valStack.length - 1];
      if (topOp === '+' || topOp === '-')
        setResult(Number(topVal) * current / 100);
      else
        setResult(current / 100);
    } else
      setResult(current / 100);

    lastOperandExpr = null;
    hasTypedOperand = true;
    waitingForOperand = false;
    resetOnNextDigit = true;
    updateDisplay();
  }

  function handleSqrt() {
    if (hasError)
      return;

    const current = Number(parseCurrentValue());
    if (current < 0) {
      setError();
      return;
    }

    setResult(Math.sqrt(current));
    lastOperandExpr = null;
    hasTypedOperand = true;
    waitingForOperand = false;
    resetOnNextDigit = true;
    updateDisplay();
  }

  function handleReciprocal() {
    if (hasError)
      return;

    const current = Number(parseCurrentValue());
    if (current === 0) {
      setError();
      return;
    }

    setResult(1 / current);
    lastOperandExpr = null;
    hasTypedOperand = true;
    waitingForOperand = false;
    resetOnNextDigit = true;
    updateDisplay();
  }

  function updateMemorySlotUI() {
    for (const btn of document.querySelectorAll('.mem-slot-btn[data-slot]')) {
      const slot = btn.dataset.slot;
      const val = memorySlots[slot];
      const hasVal = val !== 0 && val !== 0n;
      btn.classList.toggle('has-value', hasVal);
      btn.title = 'Register ' + slot + ' = ' + formatDisplayOperand(val) + ' (click to recall, or press STO first to store)';
    }
  }

  function handleMemorySlot(slot) {
    if (!(slot in memorySlots)) return;
    if (storeSlotPending) {
      if (!hasError)
        memorySlots[slot] = parseCurrentValue();
      storeSlotPending = false;
      updateMemorySlotUI();
      updateLcdMeta();
      return;
    }
    if (hasError) {
      clearError();
      resetExpressionState();
    }
    setResult(memorySlots[slot]);
    lastOperandExpr = null;
    hasTypedOperand = true;
    waitingForOperand = false;
    resetOnNextDigit = true;
    updateDisplay();
  }

  function handleMemoryClear() {
    memory = 0n;
    if (storeSlotPending) {
      for (const slot of Object.keys(memorySlots))
        memorySlots[slot] = 0n;
      storeSlotPending = false;
      updateMemorySlotUI();
    }
    updateLcdMeta();
  }

  function handleMemoryRecall() {
    if (hasError) {
      clearError();
      resetExpressionState();
    }
    setResult(memory);
    lastOperandExpr = null;
    hasTypedOperand = true;
    waitingForOperand = false;
    resetOnNextDigit = true;
    updateDisplay();
  }

  function handleMemoryStore() {
    if (hasError) return;
    memory = parseCurrentValue();
    updateLcdMeta();
  }

  function handleMemoryAdd() {
    if (hasError) return;
    memory = performOperation('+', memory, parseCurrentValue());
    updateLcdMeta();
  }

  function handleMemorySubtract() {
    if (hasError) return;
    memory = performOperation('-', memory, parseCurrentValue());
    updateLcdMeta();
  }

  // -----------------------------------------------------------------------
  // Scientific handlers
  // -----------------------------------------------------------------------
  function toRadians(val) {
    if (angleUnit === 'deg') return val * Math.PI / 180;
    if (angleUnit === 'grad') return val * Math.PI / 200;
    return val;
  }

  function fromRadians(val) {
    if (angleUnit === 'deg') return val * 180 / Math.PI;
    if (angleUnit === 'grad') return val * 200 / Math.PI;
    return val;
  }

  function handleScientific(action) {
    if (hasError) return;
    const operand = parseCurrentValue();
    const current = Number(operand);
    let result;

    switch (action) {
      case 'sin': result = Math.sin(toRadians(current)); break;
      case 'cos': result = Math.cos(toRadians(current)); break;
      case 'tan': result = Math.tan(toRadians(current)); break;
      case 'csc': {
        const s = Math.sin(toRadians(current));
        if (Math.abs(s) < 1e-15) { setError(); return; }
        result = 1 / s;
        break;
      }
      case 'sec': {
        const c = Math.cos(toRadians(current));
        if (Math.abs(c) < 1e-15) { setError(); return; }
        result = 1 / c;
        break;
      }
      case 'cot': {
        const rad = toRadians(current);
        const s = Math.sin(rad);
        if (Math.abs(s) < 1e-15) { setError(); return; }
        const c = Math.cos(rad);
        result = Math.abs(c) < 1e-15 ? 0 : c / s;
        break;
      }
      case 'asin':
        if (current < -1 || current > 1) { setError(); return; }
        result = fromRadians(Math.asin(current));
        break;
      case 'acos':
        if (current < -1 || current > 1) { setError(); return; }
        result = fromRadians(Math.acos(current));
        break;
      case 'atan': result = fromRadians(Math.atan(current)); break;
      case 'acsc':
        if (Math.abs(current) < 1) { setError(); return; }
        result = fromRadians(Math.asin(1 / current));
        break;
      case 'asec':
        if (Math.abs(current) < 1) { setError(); return; }
        result = fromRadians(Math.acos(1 / current));
        break;
      case 'acot':
        result = current === 0 ? fromRadians(Math.PI / 2) : fromRadians(Math.atan(1 / current));
        break;
      case 'sinh': result = Math.sinh(current); break;
      case 'cosh': result = Math.cosh(current); break;
      case 'tanh': result = Math.tanh(current); break;
      case 'csch':
        if (current === 0) { setError(); return; }
        result = 1 / Math.sinh(current);
        break;
      case 'sech': result = 1 / Math.cosh(current); break;
      case 'coth':
        if (current === 0) { setError(); return; }
        result = Math.cosh(current) / Math.sinh(current);
        break;
      case 'asinh': result = Math.asinh(current); break;
      case 'acosh':
        if (current < 1) { setError(); return; }
        result = Math.acosh(current);
        break;
      case 'atanh':
        if (current <= -1 || current >= 1) { setError(); return; }
        result = Math.atanh(current);
        break;
      case 'acsch':
        if (current === 0) { setError(); return; }
        result = Math.asinh(1 / current);
        break;
      case 'asech':
        if (current <= 0 || current > 1) { setError(); return; }
        result = Math.acosh(1 / current);
        break;
      case 'acoth':
        if (Math.abs(current) <= 1) { setError(); return; }
        result = 0.5 * Math.log((current + 1) / (current - 1));
        break;
      case 'log':
        if (current <= 0) { setError(); return; }
        result = Math.log10(current);
        break;
      case 'log2':
        if (current <= 0) { setError(); return; }
        result = Math.log2(current);
        break;
      case 'ln':
        if (current <= 0) { setError(); return; }
        result = Math.log(current);
        break;
      case 'exp': result = Math.exp(current); break;
      case '10x': result = Math.pow(10, current); break;
      case '2x': result = Math.pow(2, current); break;
      case 'x2': result = operand * operand; break;
      case 'x3': result = operand * operand * operand; break;
      case 'cbrt': result = Math.cbrt(current); break;
      case 'abs': result = operand < 0 ? -operand : operand; break;
      case 'sign': result = Math.sign(current); break;
      case 'floor': result = Math.floor(current); break;
      case 'ceil': result = Math.ceil(current); break;
      case 'round': result = Math.round(current); break;
      case 'trunc': result = Math.trunc(current); break;
      case 'frac': result = current - Math.trunc(current); break;
      case 'rand':
        setResult(Math.random());
        lastOperandExpr = null;
        hasTypedOperand = true;
        waitingForOperand = false;
        resetOnNextDigit = true;
        updateDisplay();
        return;
      case 'tau':
        setResult(2 * Math.PI);
        lastOperandExpr = null;
        hasTypedOperand = true;
        waitingForOperand = false;
        resetOnNextDigit = true;
        updateDisplay();
        return;
      case 'phi':
        setResult((1 + Math.sqrt(5)) / 2);
        lastOperandExpr = null;
        hasTypedOperand = true;
        waitingForOperand = false;
        resetOnNextDigit = true;
        updateDisplay();
        return;
      case 'factorial':
        if (current < 0 || current !== Math.floor(current) || current > 170) { setError(); return; }
        result = factorial(current);
        break;
      case 'pi':
        setResult(Math.PI);
        lastOperandExpr = null;
        hasTypedOperand = true;
        waitingForOperand = false;
        resetOnNextDigit = true;
        updateDisplay();
        return;
      case 'euler':
        setResult(Math.E);
        lastOperandExpr = null;
        hasTypedOperand = true;
        waitingForOperand = false;
        resetOnNextDigit = true;
        updateDisplay();
        return;
      case 'paren-open':
        if (hasTypedOperand)
          handleOperator('*');
        parenStack.push({ valStack, opStack, exprTokens });
        valStack = [];
        opStack = [];
        exprTokens = [];
        lastOperandExpr = null;
        hasTypedOperand = false;
        waitingForOperand = false;
        setEntry('0');
        expressionText = buildExpressionText();
        resetOnNextDigit = true;
        updateDisplay();
        return;
      case 'paren-close': {
        if (parenStack.length === 0) return;
        const innerVal = parseCurrentValue();
        const rhsText = lastOperandExpr || formatDisplayOperand(innerVal);
        const innerExpr = (exprTokens.length > 0 ? exprTokens.join(' ') + ' ' : '') + rhsText;
        const reduced = reduceStacks(innerVal, 0, false);
        if (reduced.error) { setError(); return; }
        const frame = parenStack.pop();
        valStack = frame.valStack;
        opStack = frame.opStack;
        exprTokens = frame.exprTokens;
        lastOperandExpr = '(' + innerExpr + ')';
        setResult(reduced.value);
        hasTypedOperand = true;
        waitingForOperand = false;
        resetOnNextDigit = true;
        expressionText = buildExpressionText(lastOperandExpr);
        updateDisplay();
        return;
      }
      default: return;
    }

    if (result === undefined || !isValidResult(result)) {
      setError();
      return;
    }

    setResult(result);
    lastOperandExpr = null;
    hasTypedOperand = true;
    waitingForOperand = false;
    resetOnNextDigit = true;
    updateDisplay();
  }

  function setError() {
    setEntry('Error');
    hasError = true;
    resetExpressionState();
    resetOnNextDigit = true;
    updateDisplay('Error');
  }

  function factorial(n) {
    if (n <= 1) return 1;
    let result = 1;
    for (let i = 2; i <= n; ++i)
      result *= i;
    return result;
  }

  // -----------------------------------------------------------------------
  // Programmer-specific handlers
  // -----------------------------------------------------------------------
  function handleBitwiseUnary(op) {
    if (hasError) return;
    const current = getCurrentIntValue();
    const result = performBitwiseOp(op, current);
    setEntry(formatIntForBase(result, currentBase));
    lastOperandExpr = null;
    hasTypedOperand = true;
    waitingForOperand = false;
    resetOnNextDigit = true;
    updateDisplay();
  }

  function handleBitwiseBinary(op) {
    if (hasError) return;
    handleOperator(op);
  }

  function handleBaseChange(newBase) {
    const val = getCurrentIntValue();
    currentBase = newBase;
    setEntry(formatIntForBase(val, currentBase));
    updateDisplay();
    updateProgrammerButtons();
  }

  function handleWordSizeChange(newSize) {
    wordSize = newSize;
    const val = getCurrentIntValue();
    setEntry(formatIntForBase(val, currentBase));
    resetOnNextDigit = true;
    updateDisplay();
    rebuildBitDisplay();
  }

  function rebuildBitDisplay() {
    updateBitDisplay();
  }

  // -----------------------------------------------------------------------
  // Menu system
  // -----------------------------------------------------------------------
  new SZ.MenuBar({ onAction: handleMenuAction });

  function handleMenuAction(action) {
    if (action === 'mode-standard')
      switchMode('standard');
    else if (action === 'mode-scientific')
      switchMode('scientific');
    else if (action === 'mode-programmer')
      switchMode('programmer');
    else if (action === 'about')
      SZ.Dialog.show('dlg-about');
  }

  // -----------------------------------------------------------------------
  // Mode switching
  // -----------------------------------------------------------------------
  const MODE_SIZES = {
    standard: { width: 340, height: 470 },
    scientific: { width: 740, height: 540 },
    programmer: { width: 660, height: 660 }
  };

  const MODE_TITLES = {
    standard: 'Calculator',
    scientific: 'Calculator - Scientific',
    programmer: 'Calculator - Programmer'
  };

  function switchMode(mode) {
    if (mode === currentMode) return;

    // Preserve the displayed value when switching
    let preservedValue;
    if (currentMode === 'programmer') {
      preservedValue = getCurrentIntValue();
    } else {
      preservedValue = parseCurrentValue();
      if (!isValidResult(preservedValue)) preservedValue = 0;
    }

    currentMode = mode;

    // Update menu radio checks
    for (const entry of document.querySelectorAll('.menu-entry.radio'))
      entry.classList.toggle('checked', entry.dataset.mode === mode);

    // Set body class
    document.body.className = 'mode-' + mode;
    updateThemeClass();
    expressionText = '';

    // Show/hide mode-specific UI
    baseDisplay.classList.toggle('hidden', mode !== 'programmer');
    bitDisplayEl.classList.toggle('hidden', mode !== 'programmer');
    programmerSelectors.classList.toggle('hidden', mode !== 'programmer');
    angleToggle.classList.toggle('hidden', mode !== 'scientific');

    // Restore value in new mode
    if (mode === 'programmer') {
      currentBase = 10;
      const radio = document.querySelector('input[name="base"][value="10"]');
      if (radio) radio.checked = true;
      const intVal = Math.trunc(Number(preservedValue));
      setEntry(formatIntForBase(bigIntToSigned(clampToWordSize(intVal)), currentBase));
    } else {
      setResult(preservedValue);
    }

    // Reset operator state but keep display value
    storeSlotPending = false;
    resetExpressionState();
    resetOnNextDigit = true;

    // Rebuild buttons for the new mode
    buildButtons();

    // Resize window
    const size = MODE_SIZES[mode];
    SZ.Dlls.User32.MoveWindow(size.width, size.height);
    SZ.Dlls.User32.SetWindowText(MODE_TITLES[mode]);

    updateDisplay();
  }

  // -----------------------------------------------------------------------
  // Button definitions and building
  // -----------------------------------------------------------------------

  // Each grid cell: { spacer: true } or { label, action, value?, cls?, span?, disabled? }
  function getStandardButtons() {
    return [
      // Row 1: Memory
      { label: 'MC', action: 'memory-clear', cls: 'special' },
      { label: 'MR', action: 'memory-recall', cls: 'special' },
      { label: 'MS', action: 'memory-store', cls: 'special' },
      { label: 'M+', action: 'memory-add', cls: 'special' },
      // Row 2: editing
      { label: '\u2190', action: 'backspace', cls: 'op clear-key' },
      { label: 'CE', action: 'clear-entry', cls: 'op clear-key' },
      { label: 'C', action: 'clear', cls: 'op clear-key' },
      { label: '\u00B1', action: 'negate', cls: 'op' },
      // Row 3: brackets + root/reciprocal
      { label: '(', action: 'scientific', value: 'paren-open', cls: 'cat-paren' },
      { label: ')', action: 'scientific', value: 'paren-close', cls: 'cat-paren' },
      { label: '\u221A', action: 'sqrt', cls: 'sci cat-power' },
      { label: '1/x', action: 'reciprocal', cls: 'op' },
      // Row 4: 7 8 9 /
      { label: '7', action: 'digit', value: '7' },
      { label: '8', action: 'digit', value: '8' },
      { label: '9', action: 'digit', value: '9' },
      { label: '\u00F7', action: 'operator', value: '/', cls: 'op' },
      // Row 5: 4 5 6 *
      { label: '4', action: 'digit', value: '4' },
      { label: '5', action: 'digit', value: '5' },
      { label: '6', action: 'digit', value: '6' },
      { label: '\u00D7', action: 'operator', value: '*', cls: 'op' },
      // Row 6: 1 2 3 -
      { label: '1', action: 'digit', value: '1' },
      { label: '2', action: 'digit', value: '2' },
      { label: '3', action: 'digit', value: '3' },
      { label: '\u2212', action: 'operator', value: '-', cls: 'op' },
      // Row 7: 0 . % +
      { label: '0', action: 'digit', value: '0' },
      { label: '.', action: 'decimal' },
      { label: '%', action: 'percent', cls: 'op' },
      { label: '+', action: 'operator', value: '+', cls: 'op' },
      // Row 8: = (full-width hardware enter bar)
      { label: '=', action: 'equals', cls: 'equals', span: 4 },
    ];
  }

  function getScientificButtons() {
    // 12-column grid: 6 trig/arc/hyp/area + 2 power/log + 4 standard columns
    const rows = [];

    // Row 1: memory + constants/reciprocal + editing
    rows.push(
      { label: 'MC', action: 'memory-clear', cls: 'special', title: 'Memory Clear (press STO first to clear A–F)' },
      { label: 'MR', action: 'memory-recall', cls: 'special', title: 'Memory Recall' },
      { label: 'MS', action: 'memory-store', cls: 'special', title: 'Memory Store' },
      { label: 'M+', action: 'memory-add', cls: 'special', title: 'Memory Add' },
      { label: 'M\u2212', action: 'memory-subtract', cls: 'special', title: 'Memory Subtract' },
      { label: '\u03C0', action: 'scientific', value: 'pi', cls: 'sci cat-trig', title: 'Pi' },
      { label: 'e', action: 'scientific', value: 'euler', cls: 'sci cat-power', title: 'Euler number e' },
      { label: '1/x', action: 'reciprocal', cls: 'op', title: 'Reciprocal' },
      { label: '\u2190', action: 'backspace', cls: 'op clear-key', title: 'Backspace' },
      { label: 'CE', action: 'clear-entry', cls: 'op clear-key', title: 'Clear Entry' },
      { label: 'C', action: 'clear', cls: 'op clear-key', title: 'Clear All' },
      { label: '\u00B1', action: 'negate', cls: 'op', title: 'Negate' },
    );

    // Row 2: trig & co-trig + square/sqrt + brackets/mod/div
    rows.push(
      { label: 'sin', action: 'scientific', value: 'sin', cls: 'sci cat-trig', title: 'Sine' },
      { label: 'cos', action: 'scientific', value: 'cos', cls: 'sci cat-trig', title: 'Cosine' },
      { label: 'tan', action: 'scientific', value: 'tan', cls: 'sci cat-trig', title: 'Tangent' },
      { label: 'csc', action: 'scientific', value: 'csc', cls: 'sci cat-trig', title: 'Cosecant (1/sin)' },
      { label: 'sec', action: 'scientific', value: 'sec', cls: 'sci cat-trig', title: 'Secant (1/cos)' },
      { label: 'cot', action: 'scientific', value: 'cot', cls: 'sci cat-trig', title: 'Cotangent (1/tan)' },
      { label: 'x\u00B2', action: 'scientific', value: 'x2', cls: 'sci cat-power', title: 'Square' },
      { label: '\u221Ax', action: 'sqrt', cls: 'sci cat-power', title: 'Square root' },
      { label: '(', action: 'scientific', value: 'paren-open', cls: 'cat-paren', title: 'Open bracket' },
      { label: ')', action: 'scientific', value: 'paren-close', cls: 'cat-paren', title: 'Close bracket' },
      { label: 'mod', action: 'operator', value: 'mod', cls: 'op', title: 'Modulo' },
      { label: '\u00F7', action: 'operator', value: '/', cls: 'op', title: 'Divide' },
    );

    // Row 3: arcus & co-arcus + cube/cbrt + 7 8 9 *
    rows.push(
      { label: 'asin', action: 'scientific', value: 'asin', cls: 'sci cat-arc', title: 'Arcsine' },
      { label: 'acos', action: 'scientific', value: 'acos', cls: 'sci cat-arc', title: 'Arccosine' },
      { label: 'atan', action: 'scientific', value: 'atan', cls: 'sci cat-arc', title: 'Arctangent' },
      { label: 'acsc', action: 'scientific', value: 'acsc', cls: 'sci cat-arc', title: 'Arccosecant' },
      { label: 'asec', action: 'scientific', value: 'asec', cls: 'sci cat-arc', title: 'Arcsecant' },
      { label: 'acot', action: 'scientific', value: 'acot', cls: 'sci cat-arc', title: 'Arccotangent' },
      { label: 'x\u00B3', action: 'scientific', value: 'x3', cls: 'sci cat-power', title: 'Cube' },
      { label: '\u00B3\u221Ax', action: 'scientific', value: 'cbrt', cls: 'sci cat-power', title: 'Cube root' },
      { label: '7', action: 'digit', value: '7' },
      { label: '8', action: 'digit', value: '8' },
      { label: '9', action: 'digit', value: '9' },
      { label: '\u00D7', action: 'operator', value: '*', cls: 'op', title: 'Multiply' },
    );

    // Row 4: hyperbolic & co-hyperbolic + power/yroot + 4 5 6 -
    rows.push(
      { label: 'sinh', action: 'scientific', value: 'sinh', cls: 'sci cat-hyp', title: 'Hyperbolic sine' },
      { label: 'cosh', action: 'scientific', value: 'cosh', cls: 'sci cat-hyp', title: 'Hyperbolic cosine' },
      { label: 'tanh', action: 'scientific', value: 'tanh', cls: 'sci cat-hyp', title: 'Hyperbolic tangent' },
      { label: 'csch', action: 'scientific', value: 'csch', cls: 'sci cat-hyp', title: 'Hyperbolic cosecant' },
      { label: 'sech', action: 'scientific', value: 'sech', cls: 'sci cat-hyp', title: 'Hyperbolic secant' },
      { label: 'coth', action: 'scientific', value: 'coth', cls: 'sci cat-hyp', title: 'Hyperbolic cotangent' },
      { label: 'x\u02B8', action: 'operator', value: 'pow', cls: 'sci cat-power', title: 'x raised to power y' },
      { label: '\u02B8\u221Ax', action: 'operator', value: 'yroot', cls: 'sci cat-power', title: 'y-th root of x' },
      { label: '4', action: 'digit', value: '4' },
      { label: '5', action: 'digit', value: '5' },
      { label: '6', action: 'digit', value: '6' },
      { label: '\u2212', action: 'operator', value: '-', cls: 'op', title: 'Subtract' },
    );

    // Row 5: area hyperbolic & area co-hyperbolic + log10/10^x + 1 2 3 +
    rows.push(
      { label: 'arsinh', action: 'scientific', value: 'asinh', cls: 'sci cat-area', title: 'Area hyperbolic sine' },
      { label: 'arcosh', action: 'scientific', value: 'acosh', cls: 'sci cat-area', title: 'Area hyperbolic cosine' },
      { label: 'artanh', action: 'scientific', value: 'atanh', cls: 'sci cat-area', title: 'Area hyperbolic tangent' },
      { label: 'arcsch', action: 'scientific', value: 'acsch', cls: 'sci cat-area', title: 'Area hyperbolic cosecant' },
      { label: 'arsech', action: 'scientific', value: 'asech', cls: 'sci cat-area', title: 'Area hyperbolic secant' },
      { label: 'arcoth', action: 'scientific', value: 'acoth', cls: 'sci cat-area', title: 'Area hyperbolic cotangent' },
      { label: 'log', action: 'scientific', value: 'log', cls: 'sci cat-power', title: 'Base-10 logarithm' },
      { label: '10\u02E3', action: 'scientific', value: '10x', cls: 'sci cat-power', title: '10 raised to x' },
      { label: '1', action: 'digit', value: '1' },
      { label: '2', action: 'digit', value: '2' },
      { label: '3', action: 'digit', value: '3' },
      { label: '+', action: 'operator', value: '+', cls: 'op', title: 'Add' },
    );

    // Row 6: logs/exp/factorial/abs/sign + 0 (span 2) . %
    rows.push(
      { label: 'ln', action: 'scientific', value: 'ln', cls: 'sci cat-power', title: 'Natural logarithm' },
      { label: 'e\u02E3', action: 'scientific', value: 'exp', cls: 'sci cat-power', title: 'e raised to x' },
      { label: 'log\u2082', action: 'scientific', value: 'log2', cls: 'sci cat-power', title: 'Base-2 logarithm' },
      { label: '2\u02E3', action: 'scientific', value: '2x', cls: 'sci cat-power', title: '2 raised to x' },
      { label: 'log\u1D67x', action: 'operator', value: 'logbase', cls: 'sci cat-power', title: 'Logarithm of x with base y' },
      { label: 'n!', action: 'scientific', value: 'factorial', cls: 'sci cat-power', title: 'Factorial' },
      { label: '|x|', action: 'scientific', value: 'abs', cls: 'sci cat-power', title: 'Absolute value' },
      { label: 'sgn', action: 'scientific', value: 'sign', cls: 'sci cat-power', title: 'Sign (-1, 0, 1)' },
      { label: '0', action: 'digit', value: '0', span: 2 },
      { label: '.', action: 'decimal' },
      { label: '%', action: 'percent', cls: 'op', title: 'Percent' },
    );

    // Row 7: rounding/utility/constants + = (span 4)
    rows.push(
      { label: '\u230Ax\u230B', action: 'scientific', value: 'floor', cls: 'cat-paren', title: 'Floor (round down)' },
      { label: '\u2308x\u2309', action: 'scientific', value: 'ceil', cls: 'cat-paren', title: 'Ceiling (round up)' },
      { label: 'rnd', action: 'scientific', value: 'round', cls: 'cat-paren', title: 'Round to nearest integer' },
      { label: 'int', action: 'scientific', value: 'trunc', cls: 'cat-paren', title: 'Integer part (truncate)' },
      { label: 'frac', action: 'scientific', value: 'frac', cls: 'cat-paren', title: 'Fractional part' },
      { label: 'rand', action: 'scientific', value: 'rand', cls: 'cat-paren', title: 'Random number in [0, 1)' },
      { label: '\u03C4', action: 'scientific', value: 'tau', cls: 'sci cat-trig', title: 'Tau (2\u03C0)' },
      { label: '\u03C6', action: 'scientific', value: 'phi', cls: 'sci cat-power', title: 'Golden ratio \u03C6' },
      { label: '=', action: 'equals', cls: 'equals', span: 4, title: 'Evaluate' },
    );

    return rows;
  }

  function getProgrammerButtons() {
    // 8-column grid: 4 bitwise/bit-op columns on left, 4 standard/hex columns on right
    const rows = [];

    // Row 1: primary logic gates + editing
    rows.push(
      { label: 'AND', action: 'bitwise-binary', value: 'AND', cls: 'prog', title: 'Bitwise AND' },
      { label: 'OR', action: 'bitwise-binary', value: 'OR', cls: 'prog', title: 'Bitwise OR' },
      { label: 'XOR', action: 'bitwise-binary', value: 'XOR', cls: 'prog', title: 'Bitwise XOR' },
      { label: 'NOT', action: 'bitwise-unary', value: 'NOT', cls: 'prog', title: 'Bitwise NOT' },
      { label: '\u2190', action: 'backspace', cls: 'op clear-key', title: 'Backspace' },
      { label: 'CE', action: 'clear-entry', cls: 'op clear-key', title: 'Clear Entry' },
      { label: 'C', action: 'clear', cls: 'op clear-key', title: 'Clear All' },
      { label: '\u00B1', action: 'negate', cls: 'op', title: 'Two\'s complement negate' },
    );

    // Row 2: inverted logic gates + mod + A B C /
    rows.push(
      { label: 'NAND', action: 'bitwise-binary', value: 'NAND', cls: 'prog', title: 'Bitwise NAND' },
      { label: 'NOR', action: 'bitwise-binary', value: 'NOR', cls: 'prog', title: 'Bitwise NOR' },
      { label: 'NXOR', action: 'bitwise-binary', value: 'NXOR', cls: 'prog', title: 'Bitwise NXOR / XNOR' },
      { label: 'mod', action: 'operator', value: 'mod', cls: 'prog', title: 'Modulo' },
      { label: 'A', action: 'digit', value: 'A', cls: 'hex-digit', id: 'hex-a' },
      { label: 'B', action: 'digit', value: 'B', cls: 'hex-digit', id: 'hex-b' },
      { label: 'C', action: 'digit', value: 'C', cls: 'hex-digit', id: 'hex-c' },
      { label: '\u00F7', action: 'operator', value: '/', cls: 'op', title: 'Integer divide' },
    );

    // Row 3: shifts & rotates + D E F *
    rows.push(
      { label: 'LSH', action: 'bitwise-binary', value: 'LSH', cls: 'prog', title: 'Logical left shift' },
      { label: 'RSH', action: 'bitwise-binary', value: 'RSH', cls: 'prog', title: 'Logical right shift' },
      { label: 'ARSH', action: 'bitwise-binary', value: 'ARSH', cls: 'prog', title: 'Arithmetic (sign-extending) right shift' },
      { label: 'ROL', action: 'bitwise-binary', value: 'ROL', cls: 'prog', title: 'Rotate left' },
      { label: 'D', action: 'digit', value: 'D', cls: 'hex-digit', id: 'hex-d' },
      { label: 'E', action: 'digit', value: 'E', cls: 'hex-digit', id: 'hex-e' },
      { label: 'F', action: 'digit', value: 'F', cls: 'hex-digit', id: 'hex-f' },
      { label: '\u00D7', action: 'operator', value: '*', cls: 'op', title: 'Multiply' },
    );

    // Row 4: rotate/swap/bitrev/popcnt + 7 8 9 -
    rows.push(
      { label: 'ROR', action: 'bitwise-binary', value: 'ROR', cls: 'prog', title: 'Rotate right' },
      { label: 'BSWAP', action: 'bitwise-unary', value: 'BSWAP', cls: 'cat-bitcount', title: 'Byte swap (endianness)' },
      { label: 'BITREV', action: 'bitwise-unary', value: 'BITREV', cls: 'cat-bitcount', title: 'Reverse bit order' },
      { label: 'POPCNT', action: 'bitwise-unary', value: 'POPCNT', cls: 'cat-bitcount', title: 'Population count (1-bits)' },
      { label: '7', action: 'digit', value: '7' },
      { label: '8', action: 'digit', value: '8' },
      { label: '9', action: 'digit', value: '9' },
      { label: '\u2212', action: 'operator', value: '-', cls: 'op', title: 'Subtract' },
    );

    // Row 5: leading/trailing zero & one counts + 4 5 6 +
    rows.push(
      { label: 'LZCNT', action: 'bitwise-unary', value: 'LZCNT', cls: 'cat-bitcount', title: 'Leading zero count' },
      { label: 'TZCNT', action: 'bitwise-unary', value: 'TZCNT', cls: 'cat-bitcount', title: 'Trailing zero count' },
      { label: 'LOCNT', action: 'bitwise-unary', value: 'LOCNT', cls: 'cat-bitcount', title: 'Leading one count' },
      { label: 'TOCNT', action: 'bitwise-unary', value: 'TOCNT', cls: 'cat-bitcount', title: 'Trailing one count' },
      { label: '4', action: 'digit', value: '4' },
      { label: '5', action: 'digit', value: '5' },
      { label: '6', action: 'digit', value: '6' },
      { label: '+', action: 'operator', value: '+', cls: 'op', title: 'Add' },
    );

    // Row 6: brackets + memory + 1 2 3 =
    rows.push(
      { label: '(', action: 'scientific', value: 'paren-open', cls: 'cat-paren', title: 'Open bracket' },
      { label: ')', action: 'scientific', value: 'paren-close', cls: 'cat-paren', title: 'Close bracket' },
      { label: 'MC', action: 'memory-clear', cls: 'special', title: 'Memory Clear' },
      { label: 'MR', action: 'memory-recall', cls: 'special', title: 'Memory Recall' },
      { label: '1', action: 'digit', value: '1' },
      { label: '2', action: 'digit', value: '2' },
      { label: '3', action: 'digit', value: '3' },
      { label: '=', action: 'equals', cls: 'equals', title: 'Evaluate' },
    );

    // Row 7: memory + zcnt + 0 (span 2) . %
    rows.push(
      { label: 'MS', action: 'memory-store', cls: 'special', title: 'Memory Store' },
      { label: 'M+', action: 'memory-add', cls: 'special', title: 'Memory Add' },
      { label: 'M\u2212', action: 'memory-subtract', cls: 'special', title: 'Memory Subtract' },
      { label: 'ZCNT', action: 'bitwise-unary', value: 'ZCNT', cls: 'cat-bitcount', title: 'Zero bit count (0-bits)' },
      { label: '0', action: 'digit', value: '0', span: 2 },
      { label: '.', action: 'decimal', disabled: true },
      { label: '%', action: 'percent', cls: 'op', disabled: true },
    );

    return rows;
  }

  function buildButtons() {
    buttonArea.innerHTML = '';
    let buttons;

    switch (currentMode) {
      case 'standard': buttons = getStandardButtons(); break;
      case 'scientific': buttons = getScientificButtons(); break;
      case 'programmer': buttons = getProgrammerButtons(); break;
    }

    for (const def of buttons) {
      if (def.spacer) {
        const spacer = document.createElement('span');
        spacer.className = 'keypad-spacer';
        spacer.setAttribute('aria-hidden', 'true');
        buttonArea.appendChild(spacer);
        continue;
      }

      const btn = document.createElement('button');
      btn.className = 'btn';
      if (def.cls)
        btn.className += ' ' + def.cls;
      if (def.span)
        btn.className += ' span' + def.span;
      if (def.disabled)
        btn.disabled = true;
      if (def.id)
        btn.id = def.id;
      if (def.title)
        btn.title = def.title;

      btn.textContent = def.label;
      btn.dataset.action = def.action;
      if (def.value !== undefined)
        btn.dataset.value = def.value;

      buttonArea.appendChild(btn);
    }

    if (currentMode === 'programmer')
      updateProgrammerButtons();
  }

  function updateProgrammerButtons() {
    const hexDigits = ['A', 'B', 'C', 'D', 'E', 'F'];

    for (const btn of buttonArea.querySelectorAll('.btn[data-action="digit"]')) {
      const val = btn.dataset.value;
      if (!val) continue;
      if (hexDigits.includes(val))
        btn.disabled = currentBase < 16;
      else {
        const n = parseInt(val);
        btn.disabled = n >= currentBase;
      }
    }
  }

  // -----------------------------------------------------------------------
  // Event delegation for dynamically built buttons
  // -----------------------------------------------------------------------
  buttonArea.addEventListener('pointerdown', function(e) {
    const btn = e.target.closest('.btn');
    if (!btn || btn.disabled)
      return;

    e.preventDefault();
    const action = btn.dataset.action;
    const value = btn.dataset.value;

    switch (action) {
      case 'digit': handleDigit(value); break;
      case 'decimal': handleDecimal(); break;
      case 'operator': handleOperator(value); break;
      case 'equals': handleEquals(); break;
      case 'clear': handleClear(); break;
      case 'clear-entry': handleClearEntry(); break;
      case 'backspace': handleBackspace(); break;
      case 'negate': handleNegate(); break;
      case 'percent': handlePercent(); break;
      case 'sqrt': handleSqrt(); break;
      case 'reciprocal': handleReciprocal(); break;
      case 'memory-clear': handleMemoryClear(); break;
      case 'memory-recall': handleMemoryRecall(); break;
      case 'memory-store': handleMemoryStore(); break;
      case 'memory-add': handleMemoryAdd(); break;
      case 'memory-subtract': handleMemorySubtract(); break;
      case 'scientific': handleScientific(value); break;
      case 'bitwise-unary': handleBitwiseUnary(value); break;
      case 'bitwise-binary': handleBitwiseBinary(value); break;
    }
  });

  // -----------------------------------------------------------------------
  // Programmer selectors
  // -----------------------------------------------------------------------
  programmerSelectors.addEventListener('change', (e) => {
    const target = e.target;
    if (target.name === 'base')
      handleBaseChange(parseInt(target.value));
    else if (target.name === 'wordsize')
      handleWordSizeChange(parseInt(target.value));
  });

  // Scientific angle toggle
  angleToggle.addEventListener('change', (e) => {
    if (e.target.name === 'angle') {
      angleUnit = e.target.value;
      updateLcdMeta();
    }
  });

  // Scientific memory register slots A-F
  if (memorySlotsEl && memorySlotsEl.addEventListener) {
    memorySlotsEl.addEventListener('pointerdown', (e) => {
      const btn = e.target && e.target.closest ? e.target.closest('.mem-slot-btn') : null;
      if (!btn) return;
      e.preventDefault();
      if (btn.dataset.slotAction === 'sto') {
        storeSlotPending = !storeSlotPending;
        updateLcdMeta();
      } else if (btn.dataset.slot) {
        handleMemorySlot(btn.dataset.slot);
      }
    });
  }

  // -----------------------------------------------------------------------
  // Keyboard support
  // -----------------------------------------------------------------------
  document.addEventListener('keydown', function(e) {
    const key = e.key;

    if (key >= '0' && key <= '9') {
      e.preventDefault();
      handleDigit(key);
    } else if (currentMode === 'programmer' && currentBase === 16 && /^[a-fA-F]$/.test(key)) {
      e.preventDefault();
      handleDigit(key.toUpperCase());
    } else if (key === '.') {
      e.preventDefault();
      handleDecimal();
    } else if (key === '+') {
      e.preventDefault();
      handleOperator('+');
    } else if (key === '-') {
      e.preventDefault();
      handleOperator('-');
    } else if (key === '*') {
      e.preventDefault();
      handleOperator('*');
    } else if (key === '/') {
      e.preventDefault();
      handleOperator('/');
    } else if (key === 'Enter' || key === '=') {
      e.preventDefault();
      handleEquals();
    } else if (key === 'Escape') {
      e.preventDefault();
      handleClear();
    } else if (key === 'Backspace') {
      e.preventDefault();
      handleBackspace();
    } else if (key === '%') {
      e.preventDefault();
      handlePercent();
    } else if (key === 'Delete') {
      e.preventDefault();
      handleClearEntry();
    } else if (key === 'F9') {
      e.preventDefault();
      handleNegate();
    } else if (key === '(' || key === '[') {
      e.preventDefault();
      handleScientific('paren-open');
    } else if (key === ')' || key === ']') {
      e.preventDefault();
      handleScientific('paren-close');
    }
  });

  // -----------------------------------------------------------------------
  // Initialization
  // -----------------------------------------------------------------------
  function init() {
    SZ.Dlls.User32.EnableVisualStyles();
    document.body.className = 'mode-standard';
    updateThemeClass();
    buildButtons();
    updateDisplay();
  }

  init();

  if (SZ.Dlls && SZ.Dlls.User32 && SZ.Dlls.User32.RegisterWindowProc) {
    SZ.Dlls.User32.RegisterWindowProc(msg => {
      if (typeof WM_THEMECHANGED !== 'undefined' && msg === WM_THEMECHANGED)
        updateThemeClass();
      return false;
    });
  }

  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    if (mq && mq.addEventListener)
      mq.addEventListener('change', updateThemeClass);
  }

  SZ.Dialog.wireAll();

})();
