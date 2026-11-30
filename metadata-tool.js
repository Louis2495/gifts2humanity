import { button, element, statusLine } from './ui.js';
import { downloadFile, field, textBox } from './tool-ui.js';
import { editImage, imageKind, inspectImage } from './image-metadata.js';

const imageFields = ['Title', 'Author', 'Description', 'Copyright', 'Comment'];
const pdfFields = ['Title', 'Author', 'Subject', 'Keywords', 'Creator'];
const utf8 = new TextDecoder();

function extensionOf(name) {
  const index = name.lastIndexOf('.');
  return index > 0 ? name.slice(index) : '';
}

export function metadataTool(content) {
  const picker = element('input');
  picker.type = 'file';
  const output = element('section', '', 'metadata-output');
  const status = statusLine();
  let run = 0;
  content.append(field('Open a file', picker), status, output);

  async function open(file) {
    if (!file) return;
    const id = ++run;
    output.replaceChildren();
    status.textContent = 'Reading file…';
    const extension = extensionOf(file.name);
    const base = file.name.slice(0, file.name.length - extension.length) || 'file';
    const info = { Name: file.name, Type: file.type || 'Unknown', Size: file.size.toLocaleString() + ' bytes',
      'Last modified': new Date(file.lastModified).toLocaleString() };
    const infoGrid = element('dl', '', 'sample-values');
    for (const [key, value] of Object.entries(info)) infoGrid.append(element('dt', key), element('dd', value));
    output.append(infoGrid);
    try {
      const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
      const kind = imageKind(head) || (utf8.decode(head).includes('%PDF-') ? 'pdf' : '');
      const image = kind === 'png' || kind === 'jpeg';
      const values = {};
      let embedded = {};
      let data, pdf;
      let warning = '';
      if (kind) data = new Uint8Array(await file.arrayBuffer());
      if (image) {
        const inspected = inspectImage(data, kind);
        embedded = inspected.details;
        Object.assign(values, Object.fromEntries(imageFields.map(key => [key, inspected.values[key] || ''])));
      }
      if (kind === 'pdf') {
        try {
          const { PDFDocument } = await import('./vendor/pdf-lib-browser.js');
          pdf = await PDFDocument.load(data, { updateMetadata: false });
          for (const key of pdfFields) values[key] = pdf['get' + key]() || '';
          embedded = { Pages: pdf.getPageCount(), Producer: pdf.getProducer(), Created: pdf.getCreationDate(),
            Modified: pdf.getModificationDate(), ...values };
        } catch {
          pdf = undefined;
          warning = 'PDF document information is unavailable. Encrypted or damaged PDFs cannot be edited here.';
        }
      } else if (image || /\.(?:webp|heic|heif|avif|tiff?|jpe?g)$/i.test(extension)) {
        try {
          const { parse } = await import('./vendor/exifr.mjs');
          const tags = await parse(data || file, { tiff: true, exif: true, gps: true, iptc: true, xmp: true, icc: true });
          if (tags) embedded = { ...embedded, tags };
        } catch { /* Basic details and editable container fields are still available. */ }
      }
      if (id !== run) return;
      status.textContent = warning || (image || pdf ? 'Metadata loaded.' : 'Basic file details loaded.');
      const json = JSON.stringify({ file: info, embedded }, (key, value) => ArrayBuffer.isView(value) ? `[${value.byteLength} bytes]` : value, 2);
      const details = element('details', '', 'metadata-details');
      const pre = element('pre', json);
      details.append(element('summary', 'View metadata details'), pre);
      const jsonButton = button('Download metadata JSON', () => downloadFile(new Blob([json], { type: 'application/json' }), base + '-metadata.json'));
      const name = element('input');
      name.value = image || pdf ? base + '-edited' + (extension || (kind === 'jpeg' ? '.jpg' : '.' + kind)) : file.name;
      const filename = () => name.value.trim().replace(/[\/\\\u0000-\u001f]/g, '_') || file.name;
      const controls = element('div', '', 'control-row');
      const form = element('form', '', 'tool-form');
      form.append(field('Download filename', name));
      output.append(form, details, jsonButton);

      if (!image && !pdf) {
        form.append(element('p', 'Embedded editing is available for JPEG, PNG, and unencrypted PDF files.', 'description'),
          button('Download file copy', () => downloadFile(file, filename()), 'button primary'));
        return;
      }

      const fields = element('div', '', 'tool-fields');
      const edits = new Map();
      for (const key of image ? imageFields : pdfFields) {
        const control = key === 'Description' || key === 'Comment' ? textBox(2) : element('input');
        control.value = values[key];
        control.maxLength = 6000;
        edits.set(key, control);
        fields.append(field(key, control));
      }
      const explanation = kind === 'jpeg' ? 'Edit JPEG XMP fields and the JPEG comment. EXIF camera and location tags appear in the metadata details.'
        : kind === 'png' ? 'Edit PNG text tags. The image pixels are preserved.'
          : 'Edit PDF document information. Existing XMP metadata is left intact. Separate keywords with commas.';
      form.append(element('p', explanation, 'description'), fields);
      const strip = element('input');
      strip.type = 'checkbox';
      if (image) {
        form.append(field('Remove recognized metadata and keep only fields you edit', strip));
        form.append(element('p', kind === 'jpeg' ? 'Removes EXIF, XMP, IPTC, and comments, including any stored orientation or location. Color profiles are preserved.'
          : 'Removes PNG text, EXIF, and modification time. Color profiles are preserved.', 'description'));
      }
      const download = button('Download edited copy', async () => {
        download.disabled = true;
        try {
          const changed = Object.fromEntries([...edits].filter(([key, control]) => control.value !== values[key])
            .map(([key, control]) => [key, control.value]));
          const outputName = filename();
          let blob = file;
          if (image && (Object.keys(changed).length || strip.checked)) {
            const written = Object.fromEntries(Object.entries(changed).filter(([, value]) => !strip.checked || value));
            blob = editImage(data, kind, written, strip.checked);
          } else if (pdf && Object.keys(changed).length) {
            const { PDFDocument } = await import('./vendor/pdf-lib-browser.js');
            const copy = await PDFDocument.load(data, { updateMetadata: false });
            for (const [key, value] of Object.entries(changed)) {
              copy['set' + key](key === 'Keywords' ? value.split(',').map(word => word.trim()).filter(Boolean) : value);
            }
            blob = new Blob([await copy.save({ updateFieldAppearances: false })], { type: 'application/pdf' });
          }
          if (run !== id) return;
          downloadFile(blob, outputName);
          status.textContent = 'Edited copy ready.';
        } catch (error) {
          if (run === id) status.textContent = error.message || 'The edited copy could not be saved.';
        } finally {
          download.disabled = false;
        }
      }, 'button primary');
      controls.append(download);
      form.append(controls);
      form.addEventListener('submit', event => event.preventDefault());
    } catch (error) {
      if (id === run) status.textContent = error.message || 'This file could not be read.';
    }
  }
  picker.addEventListener('change', () => open(picker.files[0]));
  return () => { run++; };
}
