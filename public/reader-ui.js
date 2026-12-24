import { analyzeText, tokenize, cleanText, normalizeWord, resolveWord, sentenceAt, MAX_TEXT } from './reader-engine.js';
import { extractDocument, ACCEPTED_FILES } from './reader-import.js';
import { EXTRA_PHRASES } from './reader-phrases.js';
import {collectReadingWords} from './reader-wordbook.js';
import {localReadingLookup,readingMeaning} from './reader-meanings.js';
import {lookupReadingWord} from './reader-lookup.js';
import {readingDictionary,readingForms} from './reader-resources.js';
const SAMPLE = `Small steps, lasting change\n\nLearning a language is a long-term commitment. Regular reading plays an important role in building vocabulary. Rather than memorising isolated words, pay attention to how they are used in a sentence. This can make a difference to your academic performance.\n\nResearchers carry out experiments to understand how memory works. Their findings suggest that active recall and repeated practice contribute to better learning. In addition, learners who take advantage of everyday opportunities tend to make progress more quickly.\n\nIn terms of reading, a wide range of materials can be useful. For instance, articles about climate change, renewable energy and sustainable development provide access to common academic expressions. Keep in mind that the meaning of a word may change according to its context.\n\nIn the long run, the goal is to use new words with confidence. Learning a few useful expressions every day is more effective than trying to learn everything at once.`;
const PAGE_SIZE = 10000;
export function createReaderUI(ctx) {
  const { main, esc: e, toast } = ctx;
  let current = null, etag = null, analysis = null, forms = {}, phrases = [], bankPromise = null, dictionary = null;
  let lookupController=null, favoriteWords=new Map(), favoriteAccount=null, favoriteLoad=0;
  let view = 'import', tab = 'phrases', revision = 0, lookupRevision = 0, selected = null, page = 0, highlight = null, font = 19, marked = true;
  let pending = false, saving = null, change = 0, saveMessage = '', importController = null, importing = false, importFile = null, importedPartial = '', cache = new Map();
  const active = () => ctx.isActive();
  const button = (label, action, attrs = '', primary = false) => `<button type="button" class="button ${primary ? 'primary' : ''}" data-r-action="${action}" ${attrs}>${label}</button>`;
  const error = message => `<div class="reader-notice" role="alert">${e(message)}</div>`;
  async function request(url, options = {}) {
    const r = await fetch(url, options); let result;
    try { result = await r.json(); } catch { throw Error('服务暂时不可用，请稍后重试'); }
    if (!r.ok) throw Error(result.error || '操作未完成，请重试'); return result;
  }
  async function loadFavorites(){
    const account=ctx.getAccountKey?.()??null, id=++favoriteLoad;
    if(account!==favoriteAccount){favoriteWords=new Map();favoriteAccount=account;}
    try{
      const lists=await Promise.all(['/api/reader/words','/api/reader/vocabulary'].map(async path=>{const docs=[],seen=new Set();let cursor=null;do{const value=await request(path+(cursor?'?cursor='+encodeURIComponent(cursor):''));if(value.accountKey&&account&&value.accountKey!==account)throw Error('账号已变更');docs.push(...value.documents);cursor=value.cursor;if(cursor&&seen.has(cursor))throw Error('分页中断');if(cursor)seen.add(cursor);}while(cursor);return docs;}));
      if(id!==favoriteLoad||account!==(ctx.getAccountKey?.()??null))return;
      favoriteWords=new Map(collectReadingWords(lists.flat()).map(word=>[word.key,word]));
      if(active()&&view==='read'&&current){drawArticle();drawSidebar();}
    }catch{const cached=await ctx.getOffline?.()?.collection().catch(()=>[])??[];if(id!==favoriteLoad||account!==(ctx.getAccountKey?.()??null))return;if(cached.length){favoriteWords=new Map(collectReadingWords(cached).map(word=>[word.key,word]));if(active()&&view==='read'&&current){drawArticle();drawSidebar();}toast('已显示本机收藏快照；联网后会刷新跨文章状态。');}else if(active()&&view==='read')toast('跨文章收藏暂未完整加载，可联网后重新打开文章。');}
  }
  function documentWords(){
    const matches=new Map();for(const token of analysis.tokens){const word=favoriteWords.get(token.key);if(word&&!matches.has(token.key))matches.set(token.key,{...word.sources[0],kind:'word',en:word.en,start:token.start,global:true});}
    for(const entry of current.saved){const key=normalizeWord(entry.en);if(!matches.has(key))matches.set(key,entry);}
    return [...matches.values()];
  }
  async function banks() {
    if (!bankPromise) bankPromise = Promise.all([ctx.data('topics'), readingForms()]).then(([topics, f]) => {
      forms = f;
      const merged = new Map(EXTRA_PHRASES.map(p => [p.en, p]));
      for (const row of topics.collocations) if (!merged.has(row[1])) merged.set(row[1], { en: row[1], zh: row[2], type: '词库搭配', usage: row[5], source: row[6] });
      phrases = [...merged.values()];
      dictionary = readingDictionary(ctx.getWords());
    }).catch(err => { bankPromise = null; throw err; });
    await bankPromise;
  }
  function heading() { return ctx.title('READ · DISCOVER · REMEMBER', '阅读精学', '把你正在读的英文，变成自己的词汇。点击查词、听发音、积累搭配。'); }
  function drawImport() {
    main.innerHTML = heading() + `<div class="reader-import-grid"><section class="panel reader-paste"><div class="panel-heading"><h2>粘贴一段英文</h2><span class="badge">文章 · 邮件 · 笔记</span></div><label class="reader-label" for="reader-title">阅读标题（可选）</label><input id="reader-title" maxlength="160" placeholder="例如：今天读的环境文章"><label class="reader-label" for="reader-paste">英文正文</label><textarea id="reader-paste" maxlength="${MAX_TEXT}" placeholder="把复制的内容粘贴到这里…\n\n导入后，直接点击不认识的单词。"></textarea><div class="reader-import-actions">${button('开始阅读 →', 'paste', '', true)}${button('体验示例', 'sample')}<span class="source-mini" id="reader-paste-count">0 个英文词</span></div></section><div class="reader-import-right"><section class="panel reader-drop" id="reader-drop"><span class="reader-file-icon" aria-hidden="true">↥</span><h2>把文档带进来</h2><p>拖放文件，或点击选择文档。</p><label class="button primary" for="reader-files">选择文档</label><input type="file" id="reader-files" accept="${ACCEPTED_FILES},.doc" multiple hidden><p class="micro-note">PDF、Word（DOCX）、TXT、Markdown、RTF、网页、ODT、EPUB、PPTX、XLSX、CSV、JSON，以及英文图片。单个文件最多 30 MB。</p><details class="reader-format-help"><summary>扫描件与其他格式</summary><p>扫描 PDF 可启用英文文字识别；图片会自动识别英文。旧版 .doc / .ppt / .xls、加密电子书等，请另存为 DOCX、PDF 或复制正文。提取的是文字，不保留原文档排版。</p></details><div id="reader-import-status" role="status" aria-live="polite"></div></section><section class="panel reader-how"><span class="kicker">读懂 · 听清 · 用起来</span><ol><li><span>01</span> 导入你感兴趣的英文</li><li><span>02</span> 点击单词，查中文与发音</li><li><span>03</span> 查看搭配，收藏原句</li></ol></section></div></div><section class="panel section-gap"><div class="panel-heading"><h2>我的阅读库</h2>${button('刷新', 'refresh-library')}</div><div id="reader-library" role="status"><p class="micro-note">正在读取云端阅读库…</p></div></section><section class="panel section-gap reader-wordbook-entry"><div><h2>阅读词本</h2><p class="micro-note">各篇文章里摘录的单词会自动汇总到独立词本。忘记时，随时回来查释义、听发音、回看原文。</p></div><button class="button primary" data-action="nav" data-target="reader-words">打开阅读词本 →</button></section><p class="micro-note reader-privacy">文件在当前设备提取文字；开始阅读后，正文和摘录保存到你的账号阅读库。词库外的单词会发送所点单词到在线翻译服务，不发送整篇文档。</p>`;
    main.querySelector('#reader-paste').addEventListener('input', ev => { main.querySelector('#reader-paste-count').textContent = tokenize(ev.target.value).length.toLocaleString('zh-CN') + ' 个英文词'; });
    const drop = main.querySelector('#reader-drop');
    drop.addEventListener('dragover', ev => { ev.preventDefault(); drop.classList.add('dragging'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('dragging'));
    drop.addEventListener('drop', ev => { ev.preventDefault(); drop.classList.remove('dragging'); importFiles([...ev.dataTransfer.files]); });
    main.querySelector('#reader-files').addEventListener('change', ev => { const files = [...ev.target.files]; ev.target.value = ''; importFiles(files); });
    loadLibrary();
  }
  async function loadLibrary() {
    const token = revision, container = main.querySelector('#reader-library'); if (!container) return;
    container.innerHTML = '<p class="micro-note">正在读取云端阅读库…</p>';
    try {
      const { documents, truncated } = await request('/api/reader'); if (!active() || token !== revision || !container.isConnected) return;
      container.innerHTML = documents.length ? `<div class="reader-library-grid">${documents.map(d => `<article class="reader-library-card"><span class="badge">${e(d.format || 'TEXT')}</span><h3>${e(d.title)}</h3><p>${d.words.toLocaleString('zh-CN')} 词 · ${d.saved} 条摘录</p><small>${new Date(d.updatedAt).toLocaleDateString('zh-CN')}</small><div>${button('继续阅读', 'open', `data-id="${e(d.id)}"`)}${button('删除', 'delete', `data-id="${e(d.id)}" data-title="${e(d.title)}"`)}</div></article>`).join('')}</div>${truncated ? '<p class="micro-note">阅读库目前显示前 200 份文档。</p>' : ''}` : '<div class="reader-library-empty">还没有文档。先粘贴一段英文，或导入你的第一篇文章。</div>';
    } catch (err) { if (active() && token === revision && container.isConnected) container.innerHTML = error(err.message) + button('重试', 'refresh-library'); }
  }
  function progress(message) {
    if (!active()) return;
    const target = main.querySelector('#reader-import-status'); if (target) target.innerHTML = `<p class="micro-note"><span class="spinner reader-spinner"></span> ${e(message)}</p>${button('取消导入', 'cancel-import')}`;
  }
  async function importFiles(files, ocr = false) {
    if (importing || !files.length) return; importing = true; importController = new AbortController();
    try {
      for (let i = 0; i < files.length; i++) {
        if (importController.signal.aborted) break; importFile = files[i];
        const extracted = await extractDocument(files[i], { ocr, progress, signal: importController.signal });
        await openText(extracted.text, files[i].name.replace(/\.[^.]+$/, ''), extracted.format, extracted.note, i === files.length - 1);
      }
    } catch (err) {
      if (active()) {
        const target = main.querySelector('#reader-import-status');
        if (target) { importedPartial = err.partialText || ''; target.innerHTML = error(err.message) + (err.needsOCR ? `<div class="actions">${button('识别扫描页并重新导入', 'ocr', '', true)}${importedPartial ? button('只读已提取的文字', 'partial') : ''}</div>` : ''); }
        else toast(err.message);
      }
    } finally { importing = false; importController = null; }
  }
  async function openText(text, title, format = '粘贴文本', note = '', paint = true) {
    text = cleanText(text); if (!text) throw Error('请先粘贴英文正文'); if (text.length > MAX_TEXT) throw Error('正文超过 60 万字符，请按章节拆分导入');
    await banks();
    if (pending) { await saveCloud(); if (pending) throw Error('当前文档尚未保存，请重试保存或先导出备份，再导入新文章'); }
    current = { id: crypto.randomUUID(), text, title: title?.trim() || text.split('\n')[0].slice(0, 60) || '未命名阅读', saved: [], format, note };
    etag = null; analysis = analyzeText(text, phrases, forms); page = 0; tab = 'phrases'; selected = null; highlight = null; pending = true; change++; view = 'read';
    if (active() && paint) drawRead();
    await saveCloud();
    if(paint)loadFavorites();
    if (!paint && pending) throw Error('文档尚未保存，请重试保存后再继续导入');
  }
  function pageRanges() {
    const ranges = []; let start = 0;
    while (start < current.text.length) { let end = Math.min(start + PAGE_SIZE, current.text.length); if (end < current.text.length) { const boundary = current.text.lastIndexOf('\n', end); if (boundary > start + PAGE_SIZE / 2) end = boundary + 1; else { while (end < current.text.length && /[A-Za-z’'-]/.test(current.text[end])) end++; } } ranges.push({ start, end }); start = end; }
    return ranges;
  }
  function markedWord(token, intervals) { return intervals.some(o => o.start < token.end && o.end > token.start); }
  function drawArticle() {
    const ranges = pageRanges(); page = Math.max(0, Math.min(page, ranges.length - 1)); const range = ranges[page], text = current.text;
    const tokens = analysis.tokens.filter(t => t.start >= range.start && t.start < range.end), intervals = marked ? analysis.fixed.flatMap(p => p.occurrences).filter(o => o.start < range.end && o.end > range.start) : [];
    const saved = new Set([...favoriteWords.keys(),...current.saved.filter(x => x.kind === 'word').map(x => normalizeWord(x.en))]); let at = range.start, html = '';
    for (const token of tokens) {
      html += e(text.slice(at, token.start));
      const classes = ['reader-word', markedWord(token, intervals) ? 'reader-collocation' : '', saved.has(token.key) ? 'reader-saved-word' : '', highlight && token.start < highlight.end && token.end > highlight.start ? 'reader-highlight' : '', selected?.start === token.start ? 'reader-selected' : ''].filter(Boolean).join(' ');
      html += `<button type="button" class="${classes}" data-r-action="word" data-offset="${token.start}" aria-label="${saved.has(token.key)?'已收藏 · ':'查询 '}${e(token.word)}">${e(token.word)}</button>`; at = token.end;
    }
    html += e(text.slice(at, range.end));
    const target = main.querySelector('#reader-article'); if (target) { target.innerHTML = html; target.style.fontSize = font + 'px'; }
    const pagination = main.querySelector('#reader-pagination'); if (pagination) pagination.innerHTML = `${button('← 上一页', 'prev', page === 0 ? 'disabled' : '')}<span>第 ${page + 1} / ${ranges.length} 页</span>${button('下一页 →', 'next', page === ranges.length - 1 ? 'disabled' : '')}`;
    const pageLabel = main.querySelector('#reader-page-label'); if (pageLabel) pageLabel.textContent = `${page + 1} / ${ranges.length}`;
  }
  function drawRead() {
    if (!current) { view = 'import'; drawImport(); return; }
    main.innerHTML = heading() + `<div class="reader-top-actions">${button('← 导入与阅读库', 'back')}<button class="button" data-action="nav" data-target="reader-words">阅读词本 ↗</button>${button('导出阅读笔记', 'export')}${button('保存到云端', 'save')}<span id="reader-save-status" role="status">${e(saveMessage)}</span></div><div class="reader-layout"><section class="panel reader-document"><div class="reader-doc-heading"><div><span class="badge">${e(current.format)}</span><h2>${e(current.title)}</h2><p>${analysis.tokens.length.toLocaleString('zh-CN')} 个英文词 · ${new Set(analysis.tokens.map(t => t.key)).size.toLocaleString('zh-CN')} 个不同词 · ${analysis.fixed.length} 组常见搭配</p></div><span class="reader-page-number" id="reader-page-label"></span></div>${current.note ? `<p class="reader-notice">${e(current.note)}</p>` : ''}<div class="reader-toolbar">${button('A−', 'smaller', 'aria-label="缩小字号"')}${button('A+', 'larger', 'aria-label="放大字号"')}<label><input type="checkbox" id="reader-marked" ${marked ? 'checked' : ''}> 标出搭配</label>${button('♫ 朗读本页', 'speak-page')}${button('停止', 'stop')}${button('查询选中短语', 'selection')}</div><p class="reader-hint">点击任意英文单词查词；“听原句”按逗号分段，句末标点也会结束分段，换行不截断。绿色下划线标出常见搭配。</p><article id="reader-article" class="reader-article" aria-label="可点击查词的英文正文"></article><div id="reader-pagination" class="reader-pagination"></div></section><aside class="reader-study" id="reader-study"><div class="reader-tabs" role="tablist" aria-label="阅读学习面板">${[['word', '查词'], ['phrases', `搭配 ${analysis.fixed.length}`], ['saved', `摘录 ${current.saved.length}`]].map(([id, label]) => `<button role="tab" aria-controls="reader-detail" aria-selected="${tab === id}" data-r-action="tab" data-tab="${id}">${label}</button>`).join('')}</div><div id="reader-detail" class="panel reader-detail" role="tabpanel"></div></aside></div><p class="micro-note">搭配分析匹配 ${phrases.length} 组教学搭配及词形变化，并单独列出重复表达；未命中的搭配可能不会显示。中文词义和在线翻译需结合原句判断。</p>`;
    main.querySelector('#reader-marked').addEventListener('change', ev => { marked = ev.target.checked; drawArticle(); });
    drawArticle(); drawSidebar(); updateSaveStatus();
  }
  function updateSaveStatus() { const el = main.querySelector('#reader-save-status'); if (el) { el.textContent = saving ? '正在保存…' : pending ? saveMessage || '尚未保存 · 可点保存重试' : '已保存到账号云端'; el.classList.toggle('reader-pending', pending && !saving); } }
  async function saveCloud() {
    if (!current || !pending) return true;
    if (saving) { await saving; if (pending) return saveCloud(); return true; }
    const id = current.id, snapshot = structuredClone(current), version = change;
    saving = request('/api/reader', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ document: snapshot, etag }) }).then(result => { if (current?.id === id) { etag = result.etag; if (change === version) pending = false; saveMessage = ''; } }).catch(err => { saveMessage = err.message; return false; });
    updateSaveStatus(); const result = await saving; saving = null; updateSaveStatus(); return result !== false;
  }
  function setTab(value) { tab = value; drawSidebar(); main.querySelectorAll('.reader-tabs [role="tab"]').forEach(b => b.setAttribute('aria-selected', String(b.dataset.tab === tab))); }
  function isSaved(en, kind) { return kind==='word'&&favoriteWords.has(normalizeWord(en))||current.saved.some(x => x.en.toLowerCase() === en.toLowerCase() && x.kind === kind); }
  function drawSidebar() {
    const target = main.querySelector('#reader-detail'); if (!target) return;
    const study = main.querySelector('#reader-study'); study.classList.toggle('reader-open', tab === 'word' && !!selected);
    if (tab === 'word') {
      if (!selected) { target.innerHTML = '<div class="reader-sidebar-empty"><span aria-hidden="true">Aa</span><h3>在原文里点一个单词</h3><p>这里会显示中文释义、音标和所在原句。</p></div>'; return; }
      const s = selected;
      target.innerHTML = `<div class="reader-lookup-head"><span class="kicker">WORD IN CONTEXT</span>${button('关闭', 'close-word')}</div><h2 class="reader-lookup-word">${e(s.en)}</h2>${s.ipa ? `<p class="reader-ipa">${e(s.ipa)}</p>` : ''}<div class="reader-voice-actions">${button('♫ 发音', 'pronounce', '', true)}${button('慢速', 'slow')}</div>${s.loading ? '<p role="status">正在查询中文释义…</p>' : s.error ? error(s.error) + button('重新查询', 'retry-lookup') : `<small class="reading-meaning-label">${e(s.meaningLabel??'参考释义')}</small><p class="reader-definition">${e(s.zh)}</p>${s.otherZh?`<details class="reading-other-meanings"><summary>原词典义项（结合语境参考）</summary><p>${e(s.otherZh)}</p></details>`:''}${s.pos ? `<span class="badge">${e(s.pos)}</span>` : ''}${s.lemma && s.lemma !== normalizeWord(s.en) ? `<p class="micro-note">原形：${e(s.lemma)} · 当前点击的是变化形式</p>` : ''}<p class="micro-note">${e(s.source)}</p>`}${s.savedContext?`<div class="reader-context"><small>收藏时的例句</small><p>${e(s.savedContext)}</p></div>`:''}<div class="reader-context"><small>文中原句</small><p>${e(s.context)}</p>${button('♫ 听原句', 'speak-context')}</div>${s.zh ? button(isSaved(s.en, s.kind) ? '已收藏 ✓' : '＋ 收藏到本篇摘录', isSaved(s.en,s.kind)?'already-saved':'save-selected') : ''}${s.lemma && dictionary.has(s.lemma) ? `<button class="text-link reader-word-detail" data-action="detail" data-id="${e(dictionary.get(s.lemma).id)}">查看完整词条与例句 ↗</button>` : ''}<div class="reader-in-context">${analysis.fixed.filter(p => p.occurrences.some(o => o.start <= s.start && o.end >= s.end)).map(p => `<button class="reader-inline-phrase" data-r-action="phrase" data-en="${e(p.en)}">${e(p.en)} <small>${e(p.zh)}</small></button>`).join('')}</div>`;
    } else if (tab === 'phrases') {
      target.innerHTML = `<div class="reader-section-heading"><h2>文中的常见搭配</h2><span class="badge">${analysis.fixed.length} 组</span></div><p class="micro-note">匹配固定表达、短语动词及常见词语组合。点击「定位」回到原句。</p><div class="reader-phrase-list">${analysis.fixed.length ? analysis.fixed.map(p => `<article class="reader-phrase-card"><span class="badge">${e(p.type)} · ${p.occurrences.length} 次</span><h3>${e(p.en)}</h3><p>${e(p.zh)}</p><small>${e(p.usage)}</small><blockquote>${e(p.occurrences[0].context)}</blockquote><div>${button('♫', 'speak-phrase', `data-en="${e(p.en)}" aria-label="朗读 ${e(p.en)}"`)}${button('定位', 'jump', `data-en="${e(p.en)}" data-occurrence="0"`)}${p.occurrences.length > 1 ? button('下一个位置', 'jump', `data-en="${e(p.en)}" data-occurrence="1"`) : ''}${button(isSaved(p.en, 'phrase') ? '已收藏 ✓' : '＋ 收藏', 'save-phrase', `data-en="${e(p.en)}"`)}</div></article>`).join('') : '<div class="reader-library-empty">这篇文字没有命中当前搭配库。可以选中短语查询中文意思，或继续积累生词。</div>'}</div>${analysis.repeated.length ? `<details class="reader-repeated"><summary>文中重复表达 · ${analysis.repeated.length} 组</summary><p class="micro-note">以下根据重复次数提取，尚未判断为固定搭配。</p>${analysis.repeated.map((p, i) => `<div><strong>${e(p.en)}</strong><span>${p.occurrences.length} 次</span>${button('定位', 'repeat-jump', `data-index="${i}"`)}</div>`).join('')}</details>` : ''}`;
    } else {
      const entries=documentWords();
      target.innerHTML = `<div class="reader-section-heading"><h2>本篇生词与摘录</h2><span class="badge">${entries.length} 条</span></div><p class="micro-note">本篇出现的已收藏词自动列入；释义与原例句沿用首次收藏。</p>${entries.length?`<div class="reader-phrase-list">${entries.map(s=>`<article class="reader-phrase-card"><span class="badge">${s.global?'已收藏 ✓':s.kind==='phrase'?'搭配 / 短语':'已收藏 ✓'}</span><h3>${e(s.en)}</h3><p>${e(s.zh)}</p><blockquote>${e(s.context??'')}</blockquote>${button('♫ 发音','speak-global',`data-en="${e(s.en)}"`)}${s.global?button('查看释义','global-lookup',`data-offset="${s.start}"`):''}</article>`).join('')}</div>`:'<div class="reader-library-empty">这篇文章还没有收藏词。</div>'}`;
    }
    main.querySelectorAll('.reader-tabs [data-tab="saved"]').forEach(b => b.textContent = '摘录 ' + documentWords().length);
  }
  async function lookup(en, start, end, kind = 'word') {
    lookupController?.abort();lookupController=new AbortController();
    const token = ++lookupRevision, documentId = current.id;
    const context = sentenceAt(current.text, start).text;
    selected = { en, start, end, context, kind, loading: true }; setTab('word');
    main.querySelectorAll('.reader-selected').forEach(b => b.classList.remove('reader-selected')); main.querySelector(`[data-offset="${start}"]`)?.classList.add('reader-selected');
    const canonical=kind==='word'?favoriteWords.get(normalizeWord(en))?.sources[0]:null;
    const saved=canonical??current.saved.find(s=>s.kind===kind&&normalizeWord(s.en)===normalizeWord(en));
    const local=kind==='word'?localReadingLookup(en,context,dictionary,forms):null;
    if(saved||local){selected={...selected,...local,...(saved?{zh:saved.zh,meaningLabel:'首次收藏释义',otherZh:'',savedContext:saved.context}:{}),loading:false,source:saved?'已收藏 · 首次保存的释义':local.source};drawSidebar();return;}
    const localPhrase = phrases.find(p => p.en.toLowerCase() === en.toLowerCase());
    if (localPhrase) { selected = { ...selected, zh: localPhrase.zh, source: localPhrase.source, loading: false }; drawSidebar(); return; }
    try {
      const found = await lookupReadingWord(en,{context,dictionary,forms,signal:lookupController.signal});
      if (token !== lookupRevision || current?.id !== documentId) return;
      selected = { ...selected, ...found, ...(found.missing?{error:found.notice+(found.suggestions?.length?' 近似词：'+found.suggestions.map(s=>s.en).join('、'):' 可在阅读词本手动填写已核实的释义。')}:{}), loading: false };
    } catch (err) { if (token !== lookupRevision || current?.id !== documentId) return; selected = { ...selected, error: err.message, loading: false }; }
    if (active() && tab === 'word') drawSidebar();
  }
  function jump(occurrence) {
    const ranges = pageRanges(), index = ranges.findIndex(r => occurrence.start >= r.start && occurrence.start < r.end); if (index >= 0) page = index;
    highlight = occurrence; drawArticle(); requestAnimationFrame(() => main.querySelector('.reader-highlight')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  }
  async function favorite(en, zh, context, kind, start) {
    if(kind==='word'&&favoriteWords.has(normalizeWord(en))){toast('这个词已收藏，本篇已自动纳入复习。');return;}
    const offline=ctx.getOffline?.();if(offline){const documentId=current.id,entry={en,zh,context,kind,savedAt:new Date().toISOString(),...(Number.isInteger(start)?{start}:{})};
     if(current.saved.some(s=>s.en.toLowerCase()===en.toLowerCase()&&s.kind===kind)&&main.ownerDocument.defaultView?.navigator?.onLine===false){toast('离线期间保留原摘录；取消收藏请联网后操作。');return;}
     if(!current.saved.some(s=>s.en.toLowerCase()===en.toLowerCase()&&s.kind===kind)){try{const result=await offline.mutate('bookmark','/api/reader/bookmark',{method:'POST',body:JSON.stringify({id:crypto.randomUUID(),documentId,title:current.title,entry})});if(current?.id!==documentId)return;if(!current.saved.some(s=>s.en.toLowerCase()===en.toLowerCase()&&s.kind===kind))current.saved.push(entry);if(result.etag&&result.fullDocument&&['id','title','text','format','note'].every(k=>current[k]===result.fullDocument[k])&&!pending){current=result.fullDocument;etag=result.etag;}if(kind==='word')favoriteWords.set(normalizeWord(en),{en,zh,sources:[{...entry,documentId,title:current.title,sourceType:'document'}]});saveMessage=result.queued?'摘录已存本机，联网后自动追加到原文档':'摘录已保存到账号';drawSidebar();drawArticle();toast(saveMessage);}catch(error){toast(error.message+'；未确认保存，请重试。');}return;}
    }

    const existing = current.saved.findIndex(s => s.en.toLowerCase() === en.toLowerCase() && s.kind === kind);
    if (existing >= 0) current.saved.splice(existing, 1);
    else { if (current.saved.length >= 1000) { toast('本篇摘录已达 1000 条，请先导出笔记'); return; } current.saved.push({ en, zh, context, kind, ...(Number.isInteger(start)?{start}:{}) }); }
    pending = true; change++; saveMessage = ''; drawSidebar(); drawArticle(); saveCloud();
  }
  function exportDocument() {
    if (!current) return;
    const text = `# ${current.title}\n\n${current.text}\n\n## 我的阅读摘录\n\n` + current.saved.map(s => `### ${s.en}\n${s.zh}\n\n> ${s.context}`).join('\n\n') + '\n\n## 文中常见搭配\n\n' + analysis.fixed.map(p => `### ${p.en}（${p.occurrences.length} 次）\n${p.zh}\n${p.usage}\n\n> ${p.occurrences[0].context}`).join('\n\n');
    const url = URL.createObjectURL(new Blob([text], { type: 'text/markdown;charset=utf-8' })), anchor = document.createElement('a'); anchor.href = url; anchor.download = current.title.replace(/[<>:"/\\|?*]/g, '_') + '_阅读笔记.md'; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  ctx.getOffline?.()?.subscribe(event=>{if(event.type!=='saved'||event.job.kind!=='bookmark'||current?.id!==event.job.body.documentId||pending)return;const incoming=event.result.fullDocument;if(incoming&&['id','title','text','format','note'].every(k=>incoming[k]===current[k])){current=incoming;etag=event.result.etag;if(active()){drawSidebar();drawArticle();}}});
  document.addEventListener('click', async ev => {
    const b = ev.target.closest('[data-r-action]'); if (!b || !active()) return;
    const action = b.dataset.rAction;
    try {
      if (action === 'paste') await openText(main.querySelector('#reader-paste').value, main.querySelector('#reader-title').value);
      else if (action === 'sample') await openText(SAMPLE, 'Small steps, lasting change', '示例文章');
      else if (action === 'refresh-library') await loadLibrary();
      else if (action === 'back') { if (importing) return; await saveCloud(); view = 'import'; revision++; drawImport(); if (pending) main.querySelector('#reader-library').insertAdjacentHTML('beforebegin', error('上篇文章尚未保存。请点击继续当前阅读后重试保存，或导出阅读笔记。') + button('继续当前阅读', 'resume')); }
      else if (action === 'resume') { view = 'read'; revision++; drawRead(); }
      else if (action === 'open') { b.disabled = true; await openDocument(b.dataset.id); }
      else if (action === 'delete') { if (!confirm(`删除「${b.dataset.title}」及其中的阅读摘录？`)) return; await request('/api/reader?id=' + encodeURIComponent(b.dataset.id), { method: 'DELETE' }); if (current?.id === b.dataset.id) { current = null; pending = false; } await loadLibrary(); }
      else if (action === 'save') { const ok = await saveCloud(); toast(ok && !pending ? '阅读文档和摘录已保存到云端' : saveMessage || '尚未保存，请重试'); }
      else if (action === 'export') exportDocument();
      else if (action === 'tab') setTab(b.dataset.tab);
      else if (action === 'word') { const start = Number(b.dataset.offset), t = analysis.tokens.find(x => x.start === start); if (t) await lookup(t.word, t.start, t.end); }
      else if (action === 'retry-lookup') await lookup(selected.en, selected.start, selected.end, selected.kind);
      else if (action === 'close-word') { selected = null; setTab('phrases'); }
      else if (action === 'pronounce') ctx.speak(selected.en);
      else if (action === 'slow') { ctx.speakSlow(selected.en); }
      else if (action === 'speak-context') ctx.speak(selected.context);
      else if (action === 'stop') ctx.stopSpeech();
      else if (action === 'speak-page') { const range = pageRanges()[page]; ctx.speak(current.text.slice(range.start, range.end)); }
      else if (action === 'save-selected') favorite(selected.en, selected.zh, selected.context, selected.kind, selected.start);
      else if (action === 'speak-phrase') ctx.speak(b.dataset.en);
      else if (action === 'phrase') { const p = analysis.fixed.find(x => x.en === b.dataset.en); if (p) await lookup(p.en, p.occurrences[0].start, p.occurrences[0].end, 'phrase'); }
      else if (action === 'jump') { const p = analysis.fixed.find(x => x.en === b.dataset.en); if (p) { const i = Number(b.dataset.occurrence) % p.occurrences.length; jump(p.occurrences[i]); if (b.textContent.includes('下一个')) b.dataset.occurrence = String((i + 1) % p.occurrences.length); } }
      else if (action === 'repeat-jump') jump(analysis.repeated[Number(b.dataset.index)].occurrences[0]);
      else if (action === 'save-phrase') { const p = analysis.fixed.find(x => x.en === b.dataset.en); if (p) favorite(p.en, p.zh, p.occurrences[0].context, 'phrase'); }
      else if (action === 'already-saved') toast('这个词已收藏，本篇已自动纳入复习。');
      else if (action === 'speak-global') ctx.speak(b.dataset.en);
      else if (action === 'global-lookup') {const t=analysis.tokens.find(t=>t.start===Number(b.dataset.offset));if(t)await lookup(t.word,t.start,t.end);}
      else if (action === 'speak-saved') ctx.speak(current.saved[Number(b.dataset.index)].en);
      else if (action === 'remove-saved') { const s = current.saved[Number(b.dataset.index)]; favorite(s.en, s.zh, s.context, s.kind); }
      else if (action === 'prev' || action === 'next') { page += action === 'prev' ? -1 : 1; highlight = null; drawArticle(); main.querySelector('#reader-article').scrollIntoView({ block: 'start' }); }
      else if (action === 'smaller' || action === 'larger') { font = Math.min(28, Math.max(15, font + (action === 'larger' ? 1 : -1))); main.querySelector('#reader-article').style.fontSize = font + 'px'; }
      else if (action === 'selection') {
        const selection = window.getSelection(), article = main.querySelector('#reader-article');
        if (!selection?.rangeCount || !article.contains(selection.anchorNode) || !article.contains(selection.focusNode)) throw Error('请先在原文中选中一小段英文');
        const range = selection.getRangeAt(0), text = selection.toString().trim(); if (!/^[A-Za-z][A-Za-z’' -]{0,119}$/.test(text)) throw Error('请选择不超过 120 个字符的英文单词或短语');
        const before = range.cloneRange(); before.selectNodeContents(article); before.setEnd(range.startContainer, range.startOffset); const offset = pageRanges()[page].start + before.toString().length + selection.toString().indexOf(text);
        await lookup(text, offset, offset + text.length, text.includes(' ') ? 'phrase' : 'word');
      }
      else if (action === 'ocr') await importFiles([importFile], true);
      else if (action === 'partial') await openText(importedPartial, importFile.name.replace(/\.[^.]+$/, ''), 'PDF', '部分扫描页未导入；此处仅保留有文字层的内容。');
      else if (action === 'cancel-import') importController?.abort();
    } catch (err) { toast(err.message || '操作失败，请重试'); } finally { if (b.isConnected) b.disabled = false; }
  });
  window.addEventListener('beforeunload', ev => { if (pending || importing) { ev.preventDefault(); ev.returnValue = ''; } });
  async function openDocument(id,source){
    await banks();if(pending){await saveCloud();if(pending)throw Error('请先保存或导出当前文档，再打开其他文章');}
    const token=revision,result=await request('/api/reader?id='+encodeURIComponent(id));if(!active()||token!==revision)return;
    current=result.document;etag=result.etag;analysis=analyzeText(current.text,phrases,forms);page=0;selected=null;tab='phrases';view='read';highlight=null;pending=false;saveMessage='';drawRead();await loadFavorites();
    if(source){const wanted=normalizeWord(source.en??''),token=analysis.tokens.find(t=>t.start===source.start&&t.key===wanted)??analysis.tokens.find(t=>t.key===wanted);if(token){jump(token);await lookup(token.word,token.start,token.end);}}
  }
  return {
    openDocument,
    savePending:saveCloud,
    async render() { revision++; if (view === 'read' && current) drawRead(); else { view = 'import'; drawImport(); } },
    invalidate() { revision++; lookupRevision++; lookupController?.abort(); },
    beforeNavigate() { if (importing) { toast('正在导入文档，请完成或取消后再切换页面'); return false; } if (pending) saveCloud(); return true; },
  };
}
