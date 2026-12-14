export const characterSets = {
  special: "!@$-&",
  digits: "0123456789",
  uppercase: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  lowercase: "abcdefghijklmnopqrstuvwxyz",
};

export function randomInt(max) {
  if (!Number.isInteger(max) || max < 1 || max > 65536) throw new RangeError("Invalid range");
  const limit = 65536 - (65536 % max);
  const buffer = new Uint16Array(1);
  do {
    crypto.getRandomValues(buffer);
  } while (buffer[0] >= limit);
  return buffer[0] % max;
}

const pick = values => values[randomInt(values.length)];

function validate(length, sets) {
  if (!Array.isArray(sets) || !sets.length || sets.length > 4 ||
      !Number.isInteger(length) || length < sets.length || length > 128 ||
      sets.some(set => typeof set !== "string" || !/^[!-~]+$/.test(set))) {
    throw new RangeError("Invalid password parameters");
  }
  const alphabet = sets.join("");
  if (new Set(alphabet).size !== alphabet.length) throw new RangeError("Duplicate characters");
  return alphabet;
}

export function generatePassword(length, sets) {
  const alphabet = validate(length, sets);
  // Sample whole strings uniformly, conditioned on all selected sets being present.
  while (true) {
    const chars = Array.from({ length }, () => pick(alphabet));
    if (sets.every(set => chars.some(char => set.includes(char)))) return chars.join("");
  }
}

export function passwordBits(length, sets) {
  validate(length, sets);
  // Inclusion-exclusion counts only strings containing every required category.
  let count = 0n;
  for (let mask = 1; mask < 2 ** sets.length; mask++) {
    let size = 0;
    let sign = 1n;
    sets.forEach((set, i) => {
      if (mask & (1 << i)) size += set.length;
      else sign = -sign;
    });
    count += sign * BigInt(size) ** BigInt(length);
  }
  return Math.log2(Number(count));
}

export function generateAppleStylePassword() {
  const { lowercase, uppercase, digits } = characterSets;
  const chars = Array.from({ length: 18 }, () => pick(lowercase));
  const upper = randomInt(18);
  const slot = randomInt(17);
  chars[upper] = pick(uppercase);
  chars[slot < upper ? slot : slot + 1] = pick(digits);
  return chars.join("").match(/.{6}/g).join("-");
}

export const appleBits = Math.log2(18 * 17 * 26 ** 17 * 10);

export function passphrase(words, count, separator, capitalize, number) {
  if (!Number.isInteger(count) || count < 4 || count > 10 || !["-", ".", " ", "_"].includes(separator)) {
    throw new RangeError("Invalid phrase parameters");
  }
  const parts = Array.from({ length: count }, () => {
    const word = pick(words);
    return capitalize ? word[0].toUpperCase() + word.slice(1) : word;
  });
  if (number) parts.push(String(randomInt(100)).padStart(2, "0"));
  return {
    value: parts.join(separator),
    bits: count * Math.log2(words.length) + (number ? Math.log2(100) : 0),
  };
}
