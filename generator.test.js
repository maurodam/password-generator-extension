import assert from "node:assert/strict";
import test from "node:test";
import { characterSets, generateAppleStylePassword, generatePassword } from "./extension/generator.js";

test("generates the requested length using every selected set and no other characters", () => {
  const available = Object.values(characterSets);

  for (let mask = 1; mask < 2 ** available.length; mask++) {
    const sets = available.filter((_, index) => mask & (1 << index));
    for (const length of [4, 20, 128]) {
      const password = generatePassword(length, sets);
      assert.equal(password.length, length);
      assert.ok([...password].every((character) => sets.some((set) => set.includes(character))));
      assert.ok(sets.every((set) => [...password].some((character) => set.includes(character))));
    }
  }
});

test("generates three blocks with exactly one uppercase letter and one digit", () => {
  for (let attempt = 0; attempt < 50; attempt++) {
    const password = generateAppleStylePassword();
    assert.match(password, /^[A-Za-z0-9]{6}(?:-[A-Za-z0-9]{6}){2}$/);
    assert.equal(password.match(/[A-Z]/g)?.length, 1);
    assert.equal(password.match(/[0-9]/g)?.length, 1);
  }
});

import { randomInt, passwordBits, passphrase, appleBits } from "./extension/generator.js";
import { wordlist as english } from "./extension/words/english.js";
import { wordlist as italian } from "./extension/words/italian.js";

test("rejects impossible, duplicate and unsupported inputs before sampling", () => {
  for (const [n, sets] of [[2, ["a","b","c"]], [4, []], [4, [""]], [4, ["ab","bc"]],
    [4, ["é"]], [0, ["a"]], [129, ["a"]], [2.5, ["a"]]]) {
    assert.throws(() => generatePassword(n, sets), RangeError);
    assert.throws(() => passwordBits(n, sets), RangeError);
  }
  for (const max of [0, 65537, NaN, 1.5]) assert.throws(() => randomInt(max), RangeError);
  assert.equal(randomInt(1), 0);
});

test("entropy reflects required categories and fixed formatting", () => {
  assert.equal(passwordBits(2, ["a","b"]), 1);
  assert.equal(passwordBits(4, ["a","b","c","d"]), Math.log2(24));
  assert.equal(passwordBits(4, ["0123456789"]), Math.log2(10000));
  assert.ok(Number.isFinite(passwordBits(128, Object.values(characterSets))));
  assert.equal(Math.floor(appleBits), 91);
});

test("local dictionaries have unique words and phrases use only their selected list", () => {
  for (const words of [english, italian]) {
    assert.equal(words.length, 2048);
    assert.equal(new Set(words).size, words.length);
    assert.ok(words.every(word => /^[a-z]+$/.test(word)));
    for (const separator of ["-", "_", ".", " "]) {
      const { value, bits } = passphrase(words, 10, separator, true, true);
      const parts = value.split(separator);
      assert.match(parts.pop(), /^\d{2}$/);
      assert.equal(parts.length, 10);
      assert.ok(parts.every(word => /^[A-Z]/.test(word) && words.includes(word.toLowerCase())));
      assert.equal(bits, 110 + Math.log2(100));
    }
    assert.equal(passphrase(words, 6, "-", false, false).bits, 66);
    assert.throws(() => passphrase(words, 4, "", false, false), RangeError);
  }
});
