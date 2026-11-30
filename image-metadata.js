import { unzlibSync } from './vendor/fflate-browser.js';

const encoder = new TextEncoder();
const utf8 = new TextDecoder();
const latin1 = bytes => Array.from(bytes, byte => String.fromCharCode(byte)).join('');
const pngSignature = [137, 80, 78, 71, 13, 10, 26, 10];
const xmpPrefix = 'http://ns.adobe.com/xap/1.0/\0';
const rdf = 'http://www.w3.org/1999/02/22-rdf-syntax-ns#';
const dc = 'http://purl.org/dc/elements/1.1/';
const xmlNamespace = 'http://www.w3.org/XML/1998/namespace';

export function imageKind(data) {
  if (pngSignature.every((byte, i) => data[i] === byte)) return 'png';
  if (data[0] === 255 && data[1] === 216) return 'jpeg';
  return '';
}

function pngChunks(data) {
  const chunks = [];
  const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
  let offset = 8;
  while (offset + 12 <= data.length) {
    const length = view.getUint32(offset);
    const end = offset + length + 12;
    if (end > data.length) break;
    const type = latin1(data.subarray(offset + 4, offset + 8));
    const payload = data.subarray(offset + 8, end - 4);
    chunks.push({ type, payload, raw: data.subarray(offset, end) });
    if (type === 'IEND') return { chunks, tail: data.subarray(end) };
    offset = end;
  }
  throw new Error('This PNG has an incomplete chunk structure.');
}

const textTypes = new Set(['tEXt', 'zTXt', 'iTXt']);
const keyword = payload => latin1(payload.subarray(0, payload.indexOf(0)));
function pngText(chunk) {
  const { type, payload } = chunk;
  const i = payload.indexOf(0);
  if (i < 1 || i > 79) return null;
  const key = keyword(payload);
  const expand = bytes => unzlibSync(bytes, { out: new Uint8Array(1024 * 1024) });
  if (type === 'tEXt') return [key, latin1(payload.subarray(i + 1))];
  if (type === 'zTXt' && payload[i + 1] === 0) return [key, latin1(expand(payload.subarray(i + 2)))];
  if (type !== 'iTXt') return null;
  const languageEnd = payload.indexOf(0, i + 3);
  if (languageEnd === -1) return null;
  const labelEnd = payload.indexOf(0, languageEnd + 1);
  if (labelEnd === -1) return null;
  const bytes = payload.subarray(labelEnd + 1);
  return [key, utf8.decode(payload[i + 1] === 1 ? expand(bytes) : bytes)];
}

function textChunk(key, value) {
  const payload = encoder.encode(key + '\0\0\0\0\0' + value);
  const bytes = new Uint8Array(payload.length + 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(0, payload.length);
  bytes.set(encoder.encode('iTXt'), 4);
  bytes.set(payload, 8);
  let crc = -1;
  for (const byte of bytes.subarray(4, bytes.length - 4)) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  view.setUint32(bytes.length - 4, (crc ^ -1) >>> 0);
  return bytes;
}

function jpegParts(data) {
  const parts = [];
  let offset = 2;
  while (offset < data.length) {
    const start = offset;
    if (data[offset++] !== 255) break;
    while (data[offset] === 255) offset++;
    const marker = data[offset++];
    if (marker === 0xda || marker === 0xd9) return { parts, tail: data.subarray(start) };
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push({ marker, payload: new Uint8Array(), raw: data.subarray(start, offset) });
      continue;
    }
    const size = (data[offset] << 8) | data[offset + 1];
    if (size < 2 || offset + size > data.length) break;
    parts.push({ marker, payload: data.subarray(offset + 2, offset + size), raw: data.subarray(start, offset + size) });
    offset += size;
  }
  throw new Error('This JPEG has an incomplete segment structure.');
}

const isXmp = part => part.marker === 0xe1 && latin1(part.payload.subarray(0, xmpPrefix.length)) === xmpPrefix;
const fields = { Title: 'title', Author: 'creator', Description: 'description', Copyright: 'rights' };

function readXmp(parts) {
  const packet = parts.find(isXmp);
  const source = packet ? utf8.decode(packet.payload.subarray(xmpPrefix.length)) :
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="' + rdf +
      '"><rdf:Description rdf:about="" xmlns:dc="' + dc + '"/></rdf:RDF></x:xmpmeta>';
  const doc = new DOMParser().parseFromString(source, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length || !doc.getElementsByTagNameNS(rdf, 'RDF').length) {
    throw new Error('The JPEG contains malformed XMP metadata.');
  }
  return doc;
}

function segment(marker, payload) {
  if (payload.length > 65533) throw new Error('The JPEG metadata is too large for a single segment.');
  const out = new Uint8Array(payload.length + 4);
  out.set([255, marker, (payload.length + 2) >> 8, (payload.length + 2) & 255]);
  out.set(payload, 4);
  return out;
}

export function inspectImage(data, kind) {
  const values = Object.create(null);
  if (kind === 'png') {
    const { chunks } = pngChunks(data);
    const tags = [];
    for (const chunk of chunks) {
      if (!textTypes.has(chunk.type)) continue;
      try {
        const pair = pngText(chunk);
        if (!pair) continue;
        tags.push(pair);
        values[pair[0]] ??= pair[1];
      } catch { /* Leave unreadable compressed text chunks intact. */ }
    }
    return { values, details: { chunks: chunks.map(chunk => chunk.type), text: tags } };
  }
  const { parts } = jpegParts(data);
  const details = { segments: parts.map(part => part.marker.toString(16).toUpperCase()) };
  const comment = parts.find(part => part.marker === 0xfe);
  if (comment) {
    const decoded = utf8.decode(comment.payload);
    values.Comment = decoded.includes('\uFFFD') ? latin1(comment.payload) : decoded;
  }
  try {
    const doc = readXmp(parts);
    for (const [key, tag] of Object.entries(fields)) {
      const node = doc.getElementsByTagNameNS(dc, tag)[0];
      const list = [...(node?.getElementsByTagNameNS(rdf, 'li') ?? [])];
      const item = list.find(child => child.getAttributeNS(xmlNamespace, 'lang') === 'x-default') || list[0];
      const attribute = [...doc.getElementsByTagNameNS(rdf, 'Description')].find(d => d.hasAttributeNS(dc, tag));
      values[key] = item?.textContent ?? node?.textContent ?? attribute?.getAttributeNS(dc, tag) ?? '';
    }
  } catch (error) { details.xmpWarning = error.message; }
  return { values, details };
}

export function editImage(data, kind, changed, strip) {
  if (kind === 'png') {
    const { chunks, tail } = pngChunks(data);
    const kept = [];
    for (const chunk of chunks) {
      if (chunk.type === 'IEND') {
        for (const [key, value] of Object.entries(changed)) if (value) kept.push(textChunk(key, value));
      }
      if (textTypes.has(chunk.type) && (strip || Object.hasOwn(changed, keyword(chunk.payload)))) continue;
      if (strip && ['eXIf', 'tIME'].includes(chunk.type)) continue;
      kept.push(chunk.raw);
    }
    return new Blob([data.subarray(0, 8), ...kept, ...(strip ? [] : [tail])], { type: 'image/png' });
  }
  const { parts, tail } = jpegParts(data);
  const edits = Object.entries(changed).filter(([key]) => Object.hasOwn(fields, key));
  let xmp;
  if (edits.length) {
    const doc = readXmp(strip ? [] : parts);
    const root = doc.getElementsByTagNameNS(rdf, 'RDF')[0];
    const description = doc.createElementNS(rdf, 'rdf:Description');
    description.setAttributeNS(rdf, 'rdf:about', '');
    root.append(description);
    for (const [key, value] of edits) {
      const tag = fields[key];
      for (const node of [...doc.getElementsByTagNameNS(dc, tag)]) node.remove();
      for (const node of doc.getElementsByTagNameNS(rdf, 'Description')) node.removeAttributeNS(dc, tag);
      if (!value) continue;
      const node = doc.createElementNS(dc, 'dc:' + tag);
      const array = doc.createElementNS(rdf, tag === 'creator' ? 'rdf:Seq' : 'rdf:Alt');
      const item = doc.createElementNS(rdf, 'rdf:li');
      if (tag !== 'creator') item.setAttributeNS(xmlNamespace, 'xml:lang', 'x-default');
      item.textContent = value;
      array.append(item);
      node.append(array);
      description.append(node);
    }
    xmp = segment(0xe1, encoder.encode(xmpPrefix + new XMLSerializer().serializeToString(doc)));
  }
  const kept = parts.filter(part => {
    if (strip && (part.marker === 0xe1 || part.marker === 0xed || part.marker === 0xfe)) return false;
    if (edits.length && isXmp(part)) return false;
    return !(Object.hasOwn(changed, 'Comment') && part.marker === 0xfe);
  }).map(part => part.raw);
  if (xmp) kept.push(xmp);
  if (changed.Comment) kept.push(segment(0xfe, encoder.encode(changed.Comment)));
  return new Blob([data.subarray(0, 2), ...kept, tail], { type: 'image/jpeg' });
}
