import { convertInteger, decodeBytes, encodeBytes } from './encoding.js';

self.addEventListener('message', ({ data }) => {
  try {
    if (data.mode === 'integer') {
      self.postMessage({ text: convertInteger(data.text, data.from, data.to) });
      return;
    }
    const bytes = data.file ? new Uint8Array(data.file) : decodeBytes(data.text, data.from);
    if (data.to === 'file') self.postMessage({ file: bytes, size: bytes.length });
    else self.postMessage({ text: encodeBytes(bytes, data.to), size: bytes.length });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
});
