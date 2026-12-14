import { characterSets, generatePassword, generateAppleStylePassword, appleBits, passwordBits, passphrase } from "./generator.js";
import { wordlist as it } from "./words/italian.js";
import { wordlist as en } from "./words/english.js";

const $ = id => document.getElementById(id);
const msg = key => chrome.i18n.getMessage(key);
const form = document.querySelector("form");
const format = form.elements.namedItem("format");
const amount = $("amount");
const slider = $("slider");
const locale = chrome.i18n.getUILanguage().startsWith("it") ? "it" : "en";
document.documentElement.lang = locale;
document.querySelectorAll("[data-msg]").forEach(el => el.textContent = msg(el.dataset.msg));
$("language").value = locale;
$("formats").ariaLabel = msg("format");
$("password").ariaLabel = msg("result");
$("strength").title = msg("entropy");
$("generate").title = $("generate").ariaLabel = msg("refresh");
const limits = { custom: [4,128], phrase: [4,10], pin: [4,12] };
const sizes = { custom: 16, phrase: 6, pin: 6 };
const toggles = [...form.querySelectorAll('[type="checkbox"]')];
const symbolsValid = () => /^[!-~]+$/.test($("symbols").value) && !/[a-z0-9]/i.test($("symbols").value);
let masked = false;
let current = "";
let revision = 0;
let timer;

async function restore() {
  const { preferences: p } = await chrome.storage.local.get("preferences");
  if (!p) return;
  if (["custom","apple","phrase","pin"].includes(p.format)) format.value = p.format;
  for (const [key, [min,max]] of Object.entries(limits)) {
    const n = p.sizes?.[key];
    if (Number.isInteger(n) && n >= min && n <= max) sizes[key] = n;
  }
  for (const box of toggles) if (typeof p[box.id] === "boolean") box.checked = p[box.id];
  for (const select of form.querySelectorAll("select")) {
    if ([...select.options].some(o => o.value === p[select.id])) select.value = p[select.id];
  }
  if (typeof p.symbols === "string") {
    $("symbols").value = p.symbols;
    if (!symbolsValid()) $("symbols").value = characterSets.special;
  }
  masked = p.masked === true;
}

function save() {
  const preferences = { format: format.value, sizes, masked,
    language: $("language").value, separator: $("separator").value,
    symbols: symbolsValid() ? $("symbols").value : characterSets.special };
  for (const box of toggles) preferences[box.id] = box.checked;
  chrome.storage.local.set({ preferences }).catch(storageError);
}

function storageError() {
  $("storageError").textContent = msg("storageError");
}

function configure() {
  const mode = format.value;
  for (const id of ["custom", "apple", "phrase"]) $(id).hidden = mode !== id;
  $("sizes").hidden = mode === "apple";
  amount.disabled = mode === "apple";
  if (mode === "apple") return;
  $("sizeLabel").textContent = msg(mode === "phrase" ? "count" : "length");
  for (const input of [amount, slider]) {
    [input.min, input.max] = limits[mode];
    input.value = sizes[mode];
  }
}

function generate() {
  const mode = format.value;
  const n = sizes[mode];
  if (mode === "apple") return { value: generateAppleStylePassword(), bits: appleBits };
  if (mode === "phrase") {
    return passphrase($("language").value === "it" ? it : en, n, $("separator").value, $("caps").checked, $("number").checked);
  }
  const sets = [];
  if (mode === "pin") sets.push(characterSets.digits);
  else {
    for (const [key, chars] of Object.entries(characterSets)) {
      if (!$(key).checked) continue;
      if (key === "special") {
        if (!symbolsValid()) return { error: "invalid" };
        sets.push([...new Set($("symbols").value)].join(""));
      } else sets.push($("exclude").checked ? chars.replace(/[0O1lI]/g, "") : chars);
    }
  }
  if (!sets.length) return { error: "empty" };
  return { value: generatePassword(n, sets), bits: passwordBits(n, sets) };
}

function render() {
  $("visibility").title = $("visibility").ariaLabel = msg(masked ? "show" : "hide");
  $("slash").style.display = masked ? "" : "none";
  const output = $("password");
  output.replaceChildren();
  output.classList.toggle("long", !masked && current.length > 44);
  if (masked) output.textContent = current ? "••••••••••••" : "";
  else for (const part of current.match(/[0-9]+|[a-zA-Z]+|[^a-zA-Z0-9]+/g) ?? []) {
    const span = document.createElement("span");
    span.className = /[0-9]/.test(part) ? "digit" : /[a-z]/i.test(part) ? "" : "symbol";
    span.textContent = part;
    output.append(span);
  }
  output.scrollTop = 0;
}

function resetCopy() {
  $("copyText").textContent = msg(({ pin: "copyPin", phrase: "copyPhrase" })[format.value] ?? "copy");
  $("copy").classList.remove("success");
}

function refresh() {
  revision++;
  clearTimeout(timer);
  resetCopy();
  $("minus").disabled = +slider.value <= +slider.min;
  $("plus").disabled = +slider.value >= +slider.max;
  $("symbols").disabled = !$("special").checked;
  let result;
  try {
    result = generate();
  } catch {
    result = { error: "error" };
  }
  current = result.value ?? "";
  render();
  $("copy").disabled = $("generate").disabled = $("visibility").disabled = !current;
  $("strength").hidden = !current;
  if (!current) {
    $("status").textContent = msg(result.error);
    return;
  }
  const bits = result.bits;
  const level = bits < 40 ? 0 : bits < 64 ? 1 : bits < 80 ? 2 : 3;
  $("strength").dataset.level = level;
  $("rating").textContent = msg(["weak","fair","strong","excellent"][level]);
  $("bits").textContent = Math.floor(bits) + " bit";
  updateWarning(level);
}

function updateWarning(level) {
  $("status").textContent = format.value === "pin" ? msg("pinWarning") : level === 0 ? msg("warning") : "";
}

form.addEventListener("submit", event => event.preventDefault());
form.addEventListener("input", ({ target }) => {
  if (target.name === "format") configure();
  if (target === amount || target === slider) {
    if (!target.validity.valid) {
      $("copy").disabled = $("generate").disabled = true;
      return;
    }
    sizes[format.value] = target.valueAsNumber;
    if (target === slider) amount.value = slider.value;
    else slider.value = amount.value;
  }
  refresh();
  save();
});
amount.addEventListener("blur", () => {
  if (!amount.validity.valid) {
    amount.value = slider.value;
    $("copy").disabled = $("generate").disabled = !current;
  }
});
for (const id of ["minus","plus"]) $(id).onclick = () => {
  slider.valueAsNumber += id === "plus" ? 1 : -1;
  slider.dispatchEvent(new Event("input", { bubbles: true }));
};
$("generate").onclick = refresh;
$("visibility").onclick = () => {
  masked = !masked;
  render();
  save();
};
document.addEventListener("keydown", event => {
  if (event.altKey && event.code === "KeyR" && !event.repeat) {
    event.preventDefault();
    $("generate").click();
  }
});
$("copy").onclick = async () => {
  const id = revision;
  try {
    await navigator.clipboard.writeText(current);
  } catch {
    if (id === revision) $("status").textContent = msg("failed");
    return;
  }
  if (id !== revision) return;
  updateWarning(Number($("strength").dataset.level));
  $("copyText").textContent = msg("copied");
  $("copy").classList.add("success");
  clearTimeout(timer);
  timer = setTimeout(resetCopy, 1800);
};

await restore().catch(storageError);
configure();
refresh();
document.querySelector("main").inert = false;
