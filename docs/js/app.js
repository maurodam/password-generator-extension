const $ = (selector) => document.querySelector(selector);
const $$ = (selector) => [...document.querySelectorAll(selector)];

const SETS = {
  special: '!@$-&',
  digits: '0123456789',
  uppercase: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  lowercase: 'abcdefghijklmnopqrstuvwxyz',
};
const LIMITS = { custom: [4, 128], phrase: [4, 10], pin: [4, 12] };
const locale = document.documentElement.lang;
const localize = (en, it) => locale === 'it' ? it : en;
const wordCount = localize('2,048', '2.048');
const RATINGS = localize(['Weak', 'Moderate', 'Strong', 'Very strong'], ['Debole', 'Moderata', 'Forte', 'Molto forte']);
const REEL_COLORS = { digit: 'bg-sky', symbol: 'bg-candy', text: 'bg-white' };
const TEXT_COLORS = { digit: 'text-(--digit)', symbol: 'text-(--symbol)', text: '' };

const state = {
  format: 'custom',
  sizes: { custom: 16, phrase: 6, pin: 6 },
  flags: { lowercase: true, uppercase: true, digits: true, special: true, exclude: false, caps: false, number: false },
  symbols: SETS.special,
  language: locale,
  separator: '-',
  masked: false,
  invalidAmount: false,
};
let result = {};
let copyTimer;

/* Generation: same sampling rules and counts as extension/generator.js. */

function randomInt(max) {
  const limit = 65536 - (65536 % max);
  const buffer = new Uint16Array(1);
  do crypto.getRandomValues(buffer); while (buffer[0] >= limit);
  return buffer[0] % max;
}
const pick = (values) => values[randomInt(values.length)];
const isDigits = (text) => /^[0-9]+$/.test(text);
const kindOf = (char) => (/[0-9]/.test(char) ? 'digit' : /[a-z•]/i.test(char) ? 'text' : 'symbol');

// `reels` pairs each drawn character or word with the list it was drawn from.
function generateApple() {
  const chars = Array.from({ length: 18 }, () => pick(SETS.lowercase));
  const upper = randomInt(18);
  const slot = randomInt(17);
  chars[upper] = pick(SETS.uppercase);
  chars[slot < upper ? slot : slot + 1] = pick(SETS.digits);
  return {
    value: chars.join('').match(/.{6}/g).join('-'),
    reels: chars.map((text) => ({ text, from: Object.values(SETS).find((set) => set.includes(text)) })),
    count: 18n * 17n * 26n ** 17n * 10n,
    drawn: localize('The password contains 18 characters in three groups.', 'La password contiene 18 caratteri divisi in tre blocchi.'),
    formula: [['18 × 17 × 26', 17], [' × 10']],
    note: localize('The calculation accounts for the positions of the uppercase letter and the digit as well as the possible characters.', 'Il calcolo considera le posizioni della maiuscola e della cifra, oltre ai caratteri possibili.'),
  };
}

function generatePhrase() {
  const { caps, number } = state.flags;
  const size = state.sizes.phrase;
  const list = WORDS[state.language].map((word) => (caps ? word[0].toUpperCase() + word.slice(1) : word));
  const reels = Array.from({ length: size }, () => ({ text: pick(list), from: list }));
  if (number) reels.push({ text: String(randomInt(100)).padStart(2, '0'), from: Array.from({ length: 100 }, (_, i) => String(i).padStart(2, '0')) });
  return {
    value: reels.map((reel) => reel.text).join(state.separator),
    reels,
    count: 2048n ** BigInt(size) * (number ? 100n : 1n),
    drawn: localize(
      `The passphrase contains ${size} words from a list of ${wordCount}${number ? ', followed by two random digits.' : '.'}`,
      `La frase contiene ${size} parole estratte da un elenco di ${wordCount}${number ? ', seguite da due cifre casuali.' : '.'}`,
    ),
    formula: number ? [[wordCount, size], [' × 100']] : [[wordCount, size]],
    note: localize('The separator and capitalization don’t increase the estimate.', 'Il separatore e le iniziali maiuscole non aumentano la stima.'),
  };
}

function characterSets() {
  if (state.format === 'pin') return [SETS.digits];
  const sets = [];
  for (const [name, chars] of Object.entries(SETS)) {
    if (!state.flags[name]) continue;
    if (name === 'special') {
      if (!/^[!-~]+$/.test(state.symbols) || /[a-z0-9]/i.test(state.symbols)) throw new Error(localize('Enter only ASCII symbols, without spaces.', 'Inserisci solo simboli ASCII, senza spazi.'));
      sets.push([...new Set(state.symbols)].join(''));
    } else sets.push(state.flags.exclude ? chars.replace(/[0O1lI]/g, '') : chars);
  }
  if (!sets.length) throw new Error(localize('Select at least one character type.', 'Seleziona almeno un tipo di carattere.'));
  return sets;
}

function generateCharacters() {
  const pin = state.format === 'pin';
  const size = state.sizes[state.format];
  const sets = characterSets();
  const all = sets.join('');
  let chars;
  do chars = Array.from({ length: size }, () => pick(all)); while (!sets.every((set) => chars.some((char) => set.includes(char))));

  // Inclusion-exclusion: count only the results that contain every selected set.
  let count = 0n;
  for (let mask = 1; mask < 2 ** sets.length; mask++) {
    let alphabet = 0;
    let sign = 1n;
    sets.forEach((set, i) => {
      if (mask & (1 << i)) alphabet += set.length;
      else sign = -sign;
    });
    count += sign * BigInt(alphabet) ** BigInt(size);
  }
  return {
    value: chars.join(''),
    reels: chars.map((text) => ({ text, from: all })),
    count,
    drawn: pin
      ? localize(`The PIN contains ${size} digits and can start with zero.`, `Il PIN contiene ${size} cifre e può iniziare con zero.`)
      : localize(
          `The password contains ${size} characters drawn from a set of ${all.length}.`,
          `La password contiene ${size} caratteri scelti da un insieme di ${all.length}.`,
        ),
    formula: [[String(all.length), size]],
    note: pin
      ? localize('Each position can hold any of ten digits.', 'Ogni posizione può contenere dieci cifre diverse.')
      : sets.length > 1
        ? localize('The calculation excludes combinations that omit any selected character type.', 'Dal calcolo sono escluse le combinazioni in cui manca una delle categorie selezionate.')
        : localize('The calculation uses a single character type.', 'Il calcolo considera una sola categoria di caratteri.'),
  };
}

function generate() {
  state.invalidAmount = false;
  try {
    result = { apple: generateApple, phrase: generatePhrase }[state.format]?.() ?? generateCharacters();
  } catch (error) {
    result = { error: error.message };
  }
  resetCopy();
  render();
  renderReels();
}

/* Rendering */

function element(tag, className, text) {
  const node = document.createElement(tag);
  node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function renderPowers(node, terms) {
  node.replaceChildren(...terms.flatMap(([base, exponent]) => (exponent === undefined ? [base] : [base, element('sup', '', exponent)])));
}

function describeTotal(count) {
  const digits = String(count);
  if (digits.length < 10) return [[count.toLocaleString(locale)]];
  const [mantissa, exponent] = Number(count).toExponential(1).split('e+');
  return [[`${localize(mantissa, mantissa.replace('.', ','))} × 10`, exponent]];
}

function render() {
  const { format, flags, masked } = state;
  const { value, count = 0n, error } = result;
  const has = Boolean(value);
  const locked = !has || state.invalidAmount;
  const exact = has ? Math.log2(Number(count)) : 0;
  const level = exact < 40 ? 0 : exact < 64 ? 1 : exact < 80 ? 2 : 3;
  const tone = level > 1 ? 'var(--green)' : 'var(--warn)';

  // Popup
  const text = masked ? '••••••••••••' : (value ?? '');
  $('#result').replaceChildren(...(has ? text.match(/[0-9]+|[a-z•]+|[^a-z0-9•]+/gi) : []).map((part) => element('span', TEXT_COLORS[kindOf(part)], part)));
  $('#result').toggleAttribute('data-long', text.length > 44);
  const maskLabel = masked ? localize('Show', 'Mostra') : localize('Hide', 'Nascondi');
  $('#mask').disabled = !has;
  $('#mask').title = maskLabel;
  $('#mask').setAttribute('aria-label', maskLabel);
  $('#mask-slash').classList.toggle('hidden', !masked);
  $$('[data-regenerate]').forEach((button) => (button.disabled = locked));
  $('#copy').disabled = locked;
  $('#strength').hidden = !has;
  $('#rating').textContent = RATINGS[level];
  $('#rating').style.color = tone;
  [...$('#meter').children].forEach((bar, i) => (bar.style.backgroundColor = i <= level ? tone : ''));
  $('#status').textContent = error ?? (format === 'pin' ? localize('Use a PIN only when a numeric code is required.', 'Usa il PIN solo dove è richiesto un codice numerico.') : level === 0 ? localize('Easy to guess. Increase the length.', 'Facile da indovinare. Aumenta la lunghezza.') : '');

  // Popup options
  $(`[name=format][value=${format}]`).checked = true;
  $$('[data-options]').forEach((group) => (group.hidden = group.dataset.options !== format));
  $('#symbols').disabled = !flags.special;
  $('#size-field').hidden = format === 'apple';
  if (format !== 'apple') {
    const [min, max] = LIMITS[format];
    const size = state.sizes[format];
    $('#size-label').textContent = format === 'phrase' ? localize('Words', 'Parole') : localize('Length', 'Lunghezza');
    for (const input of [$('#amount'), $('#size')]) {
      input.min = min;
      input.max = max;
      if (!state.invalidAmount) input.value = size;
    }
    $('[data-step="-1"]').disabled = size <= min;
    $('[data-step="1"]').disabled = size >= max;
  }

  // Estimate
  $$('[data-bits]').forEach((node) => (node.textContent = Math.floor(exact)));
  $('#drawn').textContent = result.drawn ?? error;
  renderPowers($('#formula'), result.formula ?? []);
  $('#formula-note').textContent = result.note ?? '';
  const total = describeTotal(count);
  const approximate = total[0].length > 1;
  $('#total-label').textContent = localize(
    `The number of possible results is${approximate ? ' about' : ''}`,
    `Il numero di risultati possibili è${approximate ? ' circa' : ''}`,
  );
  renderPowers($('#total'), total);
  $('#marker').style.left = `${Math.min(exact, 128) / 1.28}%`;
}

function columnsFor(count) {
  if (state.format === 'phrase') return count <= 8 ? 2 : 3;
  if (state.format === 'apple') return 6;
  if (count <= 8) return count;
  if (count <= 20) return Math.ceil(count / 2);
  return count <= 36 ? Math.ceil(count / 3) : 16;
}

// One reel per character, or per word in a phrase. Rebuilding them restarts the spin.
function renderReels() {
  const container = $('#reels');
  if (!result.value) {
    container.style.setProperty('--cols', 1);
    container.replaceChildren(element('div', 'grid place-items-center rounded-[18px] border-3 border-dashed border-sun p-6 text-center font-sans text-2xl font-medium text-sun', result.error));
    return;
  }
  const { reels } = result;
  const words = state.format === 'phrase';
  const dense = reels.length > 36;
  const columns = columnsFor(reels.length);
  const rows = Math.ceil(reels.length / columns);
  const longest = words ? Math.max(...reels.map((reel) => reel.text.length)) : 1;
  const fit = (width, height) => Math.floor(Math.min(((width / columns) * 0.86) / (0.6 * Math.max(longest, 1.75)), height / rows / (dense ? 1.55 : 2.7)));
  const large = fit(840, 470);
  const small = Math.max(fit(320, 280), 11);
  const neighbors = dense ? 0 : 7;

  container.style.setProperty('--cols', columns);
  container.style.setProperty('--gap', dense ? '4px' : 'clamp(5px, .7vw, 10px)');
  container.style.fontSize = `clamp(${small}px, ${(large / 14.4).toFixed(2)}vw, ${large}px)`;
  container.replaceChildren(
    ...reels.map(({ text, from }, index) => {
      const color = state.masked ? 'bg-white' : REEL_COLORS[kindOf(text[0])];
      const reel = element('div', `relative min-h-0 min-w-0 overflow-hidden ${dense ? 'rounded-[7px]' : 'rounded-[clamp(8px,1.2vw,18px)]'} ${color}`);
      const strip = element('div', `absolute inset-0 flex flex-col items-center justify-center ${dense ? '' : 'animate-reel motion-reduce:animate-none'}`);
      strip.style.setProperty('--delay', `${index * 35}ms`);
      const drum = isDigits(text) && !words ? SETS.digits : from;
      const at = drum.indexOf(text);
      for (let offset = -neighbors; offset <= neighbors; offset++) {
        const label = state.masked ? '•'.repeat(words ? 6 : 1) : drum[(at + offset + drum.length * neighbors) % drum.length];
        strip.append(element('span', `h-[1.5em] flex-none leading-[1.5em] whitespace-pre ${offset ? 'opacity-[.22]' : ''}`, label));
      }
      reel.append(strip);
      return reel;
    }),
  );
}

/* Copy */

const copyLabel = () => ({ pin: localize('Copy PIN', 'Copia PIN'), phrase: localize('Copy phrase', 'Copia frase') })[state.format] ?? localize('Copy password', 'Copia password');

function resetCopy() {
  clearTimeout(copyTimer);
  $('#copy').removeAttribute('data-done');
  $('#copy-label').textContent = copyLabel();
}

$('#copy').addEventListener('click', async () => {
  const copied = result;
  try {
    await navigator.clipboard.writeText(copied.value);
  } catch {
    if (copied === result) $('#status').textContent = localize('Copy failed. Reveal and select the text to copy it.', 'Copia non riuscita. Mostra e seleziona il testo per copiarlo.');
    return;
  }
  if (copied !== result) return;
  $('#copy').setAttribute('data-done', '');
  $('#copy-label').textContent = localize('Copied!', 'Copiato!');
  clearTimeout(copyTimer);
  copyTimer = setTimeout(resetCopy, 1800);
});

/* Controls */

function setSize(size) {
  const [min, max] = LIMITS[state.format];
  if (!Number.isInteger(size) || size < min || size > max) return false;
  state.sizes[state.format] = size;
  generate();
  return true;
}

function setFormat(format) {
  state.format = format;
  generate();
}

$$('[data-regenerate]').forEach((button) => button.addEventListener('click', generate));
$$('[name=format]').forEach((radio) => radio.addEventListener('change', () => setFormat(radio.value)));
$$('[data-try]').forEach((link) => link.addEventListener('click', () => setFormat(link.dataset.try)));
$$('[data-flag]').forEach((box) =>
  box.addEventListener('change', () => {
    state.flags[box.dataset.flag] = box.checked;
    generate();
  }),
);
$$('[data-step]').forEach((button) => button.addEventListener('click', () => setSize(state.sizes[state.format] + Number(button.dataset.step))));
$('#size').addEventListener('input', (event) => setSize(event.target.valueAsNumber));
$('#amount').addEventListener('input', (event) => {
  if (setSize(event.target.valueAsNumber)) return;
  state.invalidAmount = true;
  render();
});
$('#amount').addEventListener('blur', () => {
  if (!state.invalidAmount) return;
  state.invalidAmount = false;
  render();
});
$('#symbols').addEventListener('input', (event) => {
  state.symbols = event.target.value;
  generate();
});
$('#language').addEventListener('change', (event) => {
  state.language = event.target.value;
  generate();
});
$('#separator').addEventListener('change', (event) => {
  state.separator = event.target.value;
  generate();
});
$('#mask').addEventListener('click', () => {
  state.masked = !state.masked;
  render();
  renderReels();
});
$('#theme').addEventListener('click', (event) => {
  const dark = $('#popup').dataset.theme !== 'dark';
  $('#popup').dataset.theme = dark ? 'dark' : 'light';
  event.target.textContent = dark ? localize('Switch to light mode', 'Passa al tema chiaro') : localize('Switch to dark mode', 'Passa al tema scuro');
});
$('#popup').addEventListener('keydown', (event) => {
  if (!event.altKey || event.code !== 'KeyR' || event.repeat) return;
  event.preventDefault();
  if (!$('#copy').disabled) generate();
});
$$('[data-method]').forEach((button) =>
  button.addEventListener('click', () => {
    $$('[data-method]').forEach((other) => other.setAttribute('aria-pressed', other === button));
    $$('[data-install]').forEach((step) => (step.hidden = step.dataset.install !== button.dataset.method));
  }),
);

// Browsers can restore form fields after a reload: read them back before the first draw.
$$('[data-flag]').forEach((box) => (state.flags[box.dataset.flag] = box.checked));
state.symbols = $('#symbols').value;
state.language = $('#language').value;
state.separator = $('#separator').value;
state.format = $('[name=format]:checked')?.value ?? 'custom';
generate();
