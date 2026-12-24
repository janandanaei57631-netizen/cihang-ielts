import { cleanText, MAX_TEXT } from './reader-engine.js';
export const ACCEPTED_FILES = '.pdf,.docx,.txt,.md,.html,.htm,.rtf,.odt,.epub,.csv,.tsv,.json,.pptx,.xlsx,.png,.jpg,.jpeg,.webp,.bmp';
export const MAX_FILE = 30 * 1024 * 1024;
let libraries;
const libs = () => libraries ??= import('./reader-vendor.js').catch(e => { libraries = null; throw e; });
function xml(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw Error('文档结构损坏，无法读取');
  return doc;
}
const nodes = (doc, tag) => [...doc.getElementsByTagNameNS('*', tag)];
export function htmlText(text) {
  const doc = new DOMParser().parseFromString(text, 'text/html');
  doc.querySelectorAll('script,style,iframe,object,svg,nav,head').forEach(n => n.remove());
  doc.querySelectorAll('p,div,section,article,h1,h2,h3,h4,li,tr,br').forEach(n => n.append('\n'));
  return doc.body.textContent || '';
}
export function rtfText(input) {
  let out = '', skip = false, uc = 1, fallback = 0; const stack = [];
  for (let i = 0; i < input.length;) {
    const c = input[i++];
    if (c === '{') { stack.push({ skip, uc }); continue; }
    if (c === '}') { const state = stack.pop(); if (state) ({ skip, uc } = state); continue; }
    if (c !== '\\') { if (!skip && !fallback && c !== '\r' && c !== '\n') out += c; else if (fallback) fallback--; continue; }
    const symbol = input[i];
    if (/[{}\\]/.test(symbol)) { i++; if (!skip && !fallback) out += symbol; else if (fallback) fallback--; continue; }
    if (symbol === '*') { skip = true; i++; continue; }
    if (symbol === "'") { const hex = input.slice(i + 1, i + 3); i += 3; if (!skip && !fallback) out += new TextDecoder('windows-1252').decode(new Uint8Array([parseInt(hex, 16)])); else if (fallback) fallback--; continue; }
    if (!/[a-z]/i.test(symbol)) { i++; if (!skip && symbol === '~') out += ' '; continue; }
    const m = input.slice(i).match(/^([a-z]+)(-?\d+)? ?/i); if (!m) continue; i += m[0].length;
    const control = m[1], num = Number(m[2]);
    if (/^(fonttbl|colortbl|stylesheet|info|pict|object|header|footer|fldinst)$/.test(control)) skip = true;
    if (control === 'uc') uc = Math.max(0, num);
    if (!skip) {
      if (/^(par|line|row)$/.test(control)) out += '\n';
      if (/^(tab|cell)$/.test(control)) out += '\t';
      if (control === 'u') { out += String.fromCharCode(num < 0 ? num + 65536 : num); fallback = uc; }
      if (control === 'emdash') out += '—'; if (control === 'endash') out += '–';
    }
  }
  return out;
}
async function unzip(buffer) {
  const { JSZip } = await libs(), zip = await JSZip.loadAsync(buffer);
  const entries = Object.values(zip.files); let total = 0;
  if (entries.length > 10000) throw Error('文档结构过大，请拆分后导入');
  for (const entry of entries) { total += entry._data?.uncompressedSize || 0; if (total > 120000000) throw Error('解压后的文档过大，请拆分后导入'); }
  return zip;
}
async function zipText(zip, name) {
  const file = zip.file(name); if (!file) return '';
  if (file._data?.uncompressedSize > 10000000) throw Error('文档文字层过大，请按章节导入');
  return file.async('string');
}
function wordXml(text) {
  const doc = xml(text);
  return nodes(doc, 'p').map(p => [...p.querySelectorAll('*')].map(n => n.localName === 't' ? n.textContent : n.localName === 'tab' ? '\t' : n.localName === 'br' ? '\n' : '').join('')).join('\n\n');
}
async function zipDocument(buffer, extension) {
  const zip = await unzip(buffer);
  if (extension === 'docx') {
    if (!zip.file('word/document.xml')) throw Error('这不是有效的 DOCX 文档');
    const main = wordXml(await zipText(zip, 'word/document.xml'));
    const extra = [];
    for (const name of ['word/footnotes.xml', 'word/endnotes.xml']) if (zip.file(name)) extra.push(wordXml(await zipText(zip, name)));
    return main + (extra.length ? '\n\n' + extra.join('\n\n') : '');
  }
  if (extension === 'odt') return nodes(xml(await zipText(zip, 'content.xml')), 'p').map(n => n.textContent).join('\n\n');
  if (extension === 'pptx') {
    const names = Object.keys(zip.files).filter(n => /^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/slide(\d+)/)[1]) - Number(b.match(/slide(\d+)/)[1]));
    const pages = []; for (const name of names) pages.push(nodes(xml(await zipText(zip, name)), 'p').map(p => nodes(p, 't').map(n => n.textContent).join('')).join('\n'));
    return pages.join('\n\n');
  }
  if (extension === 'xlsx') {
    const strings = zip.file('xl/sharedStrings.xml') ? nodes(xml(await zipText(zip, 'xl/sharedStrings.xml')), 'si').map(n => nodes(n, 't').map(x => x.textContent).join('')) : [];
    const names = Object.keys(zip.files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => Number(a.match(/sheet(\d+)/)[1]) - Number(b.match(/sheet(\d+)/)[1]));
    const sheets = []; for (const name of names) sheets.push(nodes(xml(await zipText(zip, name)), 'row').map(row => nodes(row, 'c').map(c => c.getAttribute('t') === 's' ? strings[Number(nodes(c, 'v')[0]?.textContent)] || '' : c.getAttribute('t') === 'inlineStr' ? nodes(c, 't').map(t => t.textContent).join('') : nodes(c, 'v')[0]?.textContent || '').join('\t')).join('\n'));
    return sheets.join('\n\n');
  }
  if (extension === 'epub') {
    const container = xml(await zipText(zip, 'META-INF/container.xml')), opfName = nodes(container, 'rootfile')[0]?.getAttribute('full-path');
    if (!opfName) throw Error('电子书结构无法读取');
    const opf = xml(await zipText(zip, opfName)), base = opfName.includes('/') ? opfName.slice(0, opfName.lastIndexOf('/') + 1) : '', items = new Map(nodes(opf, 'item').map(n => [n.getAttribute('id'), n.getAttribute('href')])), chapters = [];
    for (const ref of nodes(opf, 'itemref')) { const href = items.get(ref.getAttribute('idref')); if (!href) continue; const name = new URL(href, 'https://epub.local/' + base).pathname.slice(1); chapters.push(htmlText(await zipText(zip, decodeURIComponent(name)))); }
    return chapters.join('\n\n');
  }
  throw Error('该文件格式暂不支持');
}
async function pdfText(buffer, options) {
  const { pdfjs } = await libs(); pdfjs.GlobalWorkerOptions.workerSrc = '/reader-libs/pdf.worker.mjs';
  const task = pdfjs.getDocument({ data: new Uint8Array(buffer), cMapUrl: '/reader-libs/cmaps/', cMapPacked: true, standardFontDataUrl: '/reader-libs/standard_fonts/', wasmUrl: '/reader-libs/wasm/', isEvalSupported: false });
  task.onPassword = (updatePassword, reason) => { const password = prompt(reason === 2 ? '密码不正确，请重新输入 PDF 密码' : '请输入 PDF 打开密码'); if (password === null) { task.destroy(); } else updatePassword(password); };
  let pdf, worker; const pages = [], blank = []; let size = 0;
  try {
    pdf = await task.promise;
    if (pdf.numPages > 400 || (options.ocr && pdf.numPages > 80)) throw Error('文档页数较多，请拆分为不超过 400 页的文字 PDF 或 80 页的扫描 PDF');
    for (let n = 1; n <= pdf.numPages; n++) {
      if (options.signal?.aborted) throw Error('已取消导入');
      options.progress(`正在读取 PDF · ${n} / ${pdf.numPages} 页`);
      const page = await pdf.getPage(n), content = await page.getTextContent();
      let text = content.items.filter(x => 'str' in x).map(x => x.str + (x.hasEOL ? '\n' : ' ')).join('');
      if (text.trim().length < 12) {
        if (options.ocr) {
          worker ??= await ocrWorker(options);
          const scale = Math.min(2, 2400 / Math.max(page.getViewport({ scale: 1 }).width, page.getViewport({ scale: 1 }).height)), viewport = page.getViewport({ scale }), canvas = document.createElement('canvas');
          canvas.width = Math.ceil(viewport.width); canvas.height = Math.ceil(viewport.height);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          options.progress(`正在识别扫描文字 · ${n} / ${pdf.numPages} 页`);
          text = (await worker.recognize(canvas)).data.text; canvas.width = canvas.height = 0;
        } else blank.push(n);
      }
      size += text.length; if (size > MAX_TEXT) throw Error('正文超过 60 万字符，请按章节拆分导入');
      pages.push(text); page.cleanup();
    }
    if (blank.length) {
      const error = Error(`${blank.length} 页没有可提取的文字，可能是扫描页或空白页。可启用英文文字识别后重新导入。`);
      error.needsOCR = true; error.partialText = cleanText(pages.join('\n\n')); throw error;
    }
    return { text: pages.join('\n\n'), note: options.ocr ? '扫描页使用英文文字识别；请核对识别后的拼写。' : '' };
  } finally { await worker?.terminate(); if (pdf) await pdf.destroy(); else await task.destroy(); }
}
async function ocrWorker(options) {
  options.progress('正在加载英文文字识别工具…');
  const { createWorker } = await import('./reader-ocr.js');
  const worker = await createWorker('eng', 1, { workerPath: '/reader-libs/ocr/worker.min.js', corePath: '/reader-libs/ocr', langPath: '/reader-libs/ocr', workerBlobURL: false, logger: m => { if (m.status === 'recognizing text') options.progress('正在识别英文文字 · ' + Math.round((m.progress || 0) * 100) + '%'); } });
  if (options.signal?.aborted) { await worker.terminate(); throw Error('已取消导入'); }
  return worker;
}
export async function extractDocument(file, options = {}) {
  options.progress ??= () => {};
  if (file.size > MAX_FILE) throw Error('单个文件不能超过 30 MB，请拆分后导入');
  const ext = file.name.split('.').pop().toLowerCase(); options.progress('正在读取 ' + file.name + '…');
  let text = '', note = '';
  if (ext === 'pdf') ({ text, note } = await pdfText(await file.arrayBuffer(), options));
  else if (['docx', 'odt', 'pptx', 'xlsx', 'epub'].includes(ext)) text = await zipDocument(await file.arrayBuffer(), ext);
  else if (['png', 'jpg', 'jpeg', 'webp', 'bmp'].includes(ext)) { const worker = await ocrWorker(options); try { text = (await worker.recognize(file)).data.text; note = '图片使用英文文字识别；请核对识别后的拼写。'; } finally { await worker.terminate(); } }
  else if (['txt', 'md', 'html', 'htm', 'rtf', 'csv', 'tsv', 'json'].includes(ext) || ext === 'doc') {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (ext === 'doc' && bytes[0] === 0xd0 && bytes[1] === 0xcf) throw Error('旧版二进制 .doc 请在 Word 中另存为 .docx 或 PDF 后导入');
    let decoded; try { decoded = new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch { decoded = new TextDecoder('gb18030').decode(bytes); }
    text = ['html', 'htm'].includes(ext) ? htmlText(decoded) : ext === 'rtf' || decoded.startsWith('{\\rtf') ? rtfText(decoded) : decoded;
  } else throw Error('暂不支持此格式。可以复制正文，或另存为 PDF、DOCX、TXT 后导入。');
  if (options.signal?.aborted) throw Error('已取消导入');
  text = cleanText(text); if (!text) throw Error('没有识别到正文，请检查文档内容或换用文字识别');
  if (text.length > MAX_TEXT) throw Error('正文超过 60 万字符，请按章节拆分导入');
  return { text, note, format: ext.toUpperCase() };
}
