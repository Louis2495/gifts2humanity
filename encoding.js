const digits = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const alphabet58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
const b32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const b32hex = '0123456789ABCDEFGHIJKLMNOPQRSTUV';
const b64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const utf8 = new TextEncoder();

export const byteFormats = {
  text: 'UTF-8 text', hex: 'Hexadecimal bytes', binary: 'Binary bytes (base 2)',
  octal: 'Octal bytes (base 8)', decimal: 'Decimal bytes (base 10)',
  base32: 'Base32 (RFC 4648)', base32hex: 'Base32hex', base58: 'Base58 (Bitcoin alphabet)',
  base64: 'Base64', base64url: 'Base64URL', ascii85: 'Ascii85 (Adobe)', percent: 'URL percent encoding',
  form: 'URL form encoding (+ for spaces)',
};

export function convertInteger(input, from, to) {
  if (![from, to].every(base => Number.isInteger(base) && base >= 2 && base <= 62)) {
    throw new Error('Choose bases from 2 to 62.');
  }
  const text = input.trim();
  const negative = text.startsWith('-');
  let valueText = text.replace(/^[+-]/, '');
  const prefix = { 2: /^0b/i, 8: /^0o/i, 16: /^0x/i }[from];
  if (prefix) valueText = valueText.replace(prefix, '');
  if (!valueText || !/^[0-9A-Za-z]+(?:_[0-9A-Za-z]+)*$/.test(valueText)) {
    throw new Error('Enter a whole number. Underscores can separate digit groups.');
  }
  valueText = valueText.replaceAll('_', '');
  if (from <= 36) valueText = valueText.toUpperCase();
  let value = 0n;
  const radix = BigInt(from);
  for (const char of valueText) {
    const digit = digits.indexOf(char);
    if (digit < 0 || digit >= from) throw new Error(`${char} is not a digit in base ${from}.`);
    value = value * radix + BigInt(digit);
  }
  if (!value) return '0';
  const sign = negative ? '-' : '';
  if (to <= 36) return sign + value.toString(to).toUpperCase();
  const output = [];
  const target = BigInt(to);
  while (value) {
    output.push(digits[Number(value % target)]);
    value /= target;
  }
  return sign + output.reverse().join('');
}

function powerEncode(bytes, alphabet, width, padded) {
  let buffer = 0;
  let remaining = 0;
  let output = '';
  for (const value of bytes) {
    buffer = (buffer << 8) | value;
    remaining += 8;
    while (remaining >= width) {
      remaining -= width;
      output += alphabet[(buffer >> remaining) & ((1 << width) - 1)];
    }
  }
  if (remaining) output += alphabet[(buffer << (width - remaining)) & ((1 << width) - 1)];
  const block = width === 5 ? 8 : 4;
  return padded ? output + '='.repeat((block - output.length % block) % block) : output;
}

function powerDecode(input, alphabet, width) {
  let text = input.replace(/\s/g, '');
  if (width === 5) text = text.toUpperCase();
  const match = /^([^=]*)(=*)$/.exec(text);
  if (!match) throw new Error('Padding characters can only appear at the end.');
  const [, symbols, padding] = match;
  const byteCount = Math.floor(symbols.length * width / 8);
  const block = width === 5 ? 8 : 4;
  if (Math.ceil(byteCount * 8 / width) !== symbols.length
      || (padding && padding.length !== (block - symbols.length % block) % block)) {
    throw new Error('The encoding has an invalid length or padding.');
  }
  const bytes = new Uint8Array(byteCount);
  let offset = 0;
  let buffer = 0;
  let remaining = 0;
  for (const char of symbols) {
    const value = alphabet.indexOf(char);
    if (value === -1) throw new Error(`${char} is not in this encoding’s alphabet.`);
    buffer = (buffer << width) | value;
    remaining += width;
    if (remaining >= 8) {
      remaining -= 8;
      bytes[offset++] = (buffer >> remaining) & 255;
    }
  }
  if (buffer & ((1 << remaining) - 1)) throw new Error('The last symbol has nonzero padding bits.');
  return bytes;
}

function encode58(bytes) {
  let prefix = 0;
  while (bytes[prefix] === 0) prefix++;
  let value = 0n;
  for (let i = prefix; i < bytes.length; i++) value = (value << 8n) | BigInt(bytes[i]);
  const output = [];
  while (value) {
    output.push(alphabet58[Number(value % 58n)]);
    value /= 58n;
  }
  return '1'.repeat(prefix) + output.reverse().join('');
}

function decode58(input) {
  const text = input.replace(/\s/g, '');
  let prefix = 0;
  while (text[prefix] === '1') prefix++;
  let value = 0n;
  for (const char of text.slice(prefix)) {
    const symbol = alphabet58.indexOf(char);
    if (symbol < 0) throw new Error(`${char} is not in the Base58 alphabet.`);
    value = value * 58n + BigInt(symbol);
  }
  const reversed = [];
  while (value) {
    reversed.push(Number(value & 255n));
    value >>= 8n;
  }
  const output = new Uint8Array(prefix + reversed.length);
  output.set(reversed.reverse(), prefix);
  return output;
}

function encode85(bytes) {
  let output = '';
  for (let offset = 0; offset < bytes.length; offset += 4) {
    const length = Math.min(4, bytes.length - offset);
    let value = 0;
    for (let i = 0; i < 4; i++) value = value * 256 + (i < length ? bytes[offset + i] : 0);
    if (length === 4 && value === 0) {
      output += 'z';
    } else {
      let group = '';
      for (let i = 0; i < 5; i++) {
        group = String.fromCharCode(value % 85 + 33) + group;
        value = Math.floor(value / 85);
      }
      output += group.slice(0, length + 1);
    }
  }
  return '<~' + output + '~>';
}

function decode85(input) {
  let text = input.replace(/\s/g, '');
  if (text.startsWith('<~') && text.endsWith('~>')) text = text.slice(2, -2);
  const output = [];
  let group = '';
  function flush() {
    if (group.length === 1) throw new Error('The last Ascii85 group needs at least two symbols.');
    const length = group.length - 1;
    let value = 0;
    for (const char of group.padEnd(5, 'u')) value = value * 85 + char.charCodeAt(0) - 33;
    if (value > 0xffffffff) throw new Error('An Ascii85 group exceeds four bytes.');
    for (let i = 0; i < length; i++) output.push((value >>> (24 - i * 8)) & 255);
    group = '';
  }
  for (const char of text) {
    if (char === 'z' && !group) output.push(0, 0, 0, 0);
    else {
      if (char < '!' || char > 'u') throw new Error(`${char} is not valid here in Ascii85.`);
      group += char;
      if (group.length === 5) flush();
    }
  }
  if (group) flush();
  return Uint8Array.from(output);
}

function percentEncode(bytes, form) {
  const output = Array.from(bytes, byte => {
    const char = String.fromCharCode(byte);
    if (form && char === ' ') return '+';
    const unreserved = form ? /^[A-Za-z0-9*._-]$/ : /^[A-Za-z0-9~._-]$/;
    return unreserved.test(char) ? char : '%' + byte.toString(16).padStart(2, '0').toUpperCase();
  });
  return output.join('');
}

function percentDecode(input, form) {
  const source = form ? input.replaceAll('+', ' ') : input;
  const bytes = new Uint8Array(utf8.encode(source).length);
  let length = 0;
  for (const match of source.matchAll(/%[A-Fa-f0-9]{2}|%|[^%]+/g)) {
    const token = match[0];
    if (token === '%') throw new Error('Each % must be followed by two hexadecimal digits.');
    if (token[0] === '%') bytes[length++] = parseInt(token.slice(1), 16);
    else length += utf8.encodeInto(token, bytes.subarray(length)).written;
  }
  return bytes.subarray(0, length);
}

const byteRadix = { hex: [16, 2], binary: [2, 8], octal: [8, 3], decimal: [10, 3] };

export function decodeBytes(input, format) {
  if (format === 'text') return utf8.encode(input);
  if (format === 'base32') return powerDecode(input, b32, 5);
  if (format === 'base32hex') return powerDecode(input, b32hex, 5);
  if (format === 'base64') return powerDecode(input, b64, 6);
  if (format === 'base64url') return powerDecode(input, b64.replace('+/', '-_'), 6);
  if (format === 'base58') return decode58(input);
  if (format === 'ascii85') return decode85(input);
  if (format === 'form' || format === 'percent') return percentDecode(input, format === 'form');
  const [base, width] = byteRadix[format];
  const compact = input.trim();
  if (!compact) return new Uint8Array();
  const valid = { binary: /^[01]+$/, octal: /^[0-7]+$/, decimal: /^\d+$/, hex: /^[\da-f]+$/i }[format];
  const joined = compact.replace(/\s/g, '');
  let parts;
  if (format === 'hex' || format === 'binary') {
    if (!valid.test(joined) || joined.length % width) throw new Error(`Enter complete ${width}-digit bytes.`);
    parts = joined.match(new RegExp(`.{${width}}`, 'g'));
  } else {
    parts = compact.split(/\s+/);
    if (parts.some(part => !valid.test(part) || part.length > width || parseInt(part, base) > 255)) {
      throw new Error('Separate bytes with spaces. Each byte must represent a value from 0 to 255.');
    }
  }
  return Uint8Array.from(parts, part => parseInt(part, base));
}

export function encodeBytes(bytes, format) {
  if (format === 'text') {
    try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); }
    catch { throw new Error('These bytes are not valid UTF-8. Choose a byte encoding or download a file.'); }
  }
  if (format === 'base32') return powerEncode(bytes, b32, 5, true);
  if (format === 'base32hex') return powerEncode(bytes, b32hex, 5, true);
  if (format === 'base64') return powerEncode(bytes, b64, 6, true);
  if (format === 'base64url') return powerEncode(bytes, b64.replace('+/', '-_'), 6, false);
  if (format === 'base58') return encode58(bytes);
  if (format === 'ascii85') return encode85(bytes);
  if (format === 'form' || format === 'percent') return percentEncode(bytes, format === 'form');
  const [base, width] = byteRadix[format];
  return Array.from(bytes, byte => byte.toString(base).toUpperCase().padStart(width, '0')).join(' ');
}
