// script.js — Updated: show one page at a time in #page-view-img during simulation
// Replace your existing script.js with this file (keeps same IDs as index.html).

/* ================= Firebase (keep or replace) ================= */
const firebaseConfig = {
  apiKey: "AIzaSyCEirAjgQV6vZ-j3QaOtT7dxjF7mpOX8RQ",
  authDomain: "comic-faef2.firebaseapp.com",
  projectId: "comic-faef2",
  storageBucket: "comic-faef2.appspot.com",
  messagingSenderId: "1035775006048",
  appId: "1:1035775006048:web:b7d3a30303eada3addfa05"
};
try { if (typeof firebase !== 'undefined' && firebase.initializeApp) firebase.initializeApp(firebaseConfig); } catch(e){/* already inited */ }
const auth = (typeof firebase !== 'undefined' && firebase.auth) ? firebase.auth() : null;

/* ================= Helpers & DOM ================= */
const $ = sel => document.querySelector(sel);
const $all = sel => Array.from(document.querySelectorAll(sel));
const show = sel => { const el = typeof sel === 'string' ? $(sel) : sel; if (!el) return; el.classList.remove('hidden'); el.style.display = ''; };
const hide = sel => { const el = typeof sel === 'string' ? $(sel) : sel; if (!el) return; el.classList.add('hidden'); el.style.display = 'none'; };

const logEl = $('#log');
function log(msg){
  const t = new Date().toLocaleTimeString();
  const line = `[${t}] ${msg}\n`;
  if (logEl) {
    logEl.value = (logEl.value || '') + line;
    logEl.scrollTop = logEl.scrollHeight;
  } else {
    console.log(line);
  }
}

/* ================= Small account generator ================= */
const firstNames = ["Rizal","Dewi","Bayu","Ayu","Fajar","Lina","Andi","Rani","Budi","Sinta"];
const lastNames  = ["Putra","Sari","Wijaya","Utami","Rahman","Ningsih","Pratama","Saputra"];
function generateAccount(){
  const f = firstNames[Math.floor(Math.random()*firstNames.length)];
  const l = lastNames[Math.floor(Math.random()*lastNames.length)];
  const y = 1990 + Math.floor(Math.random()*25);
  const n = Math.floor(100 + Math.random()*8900);
  return { email:`${f}.${l}${y}${n}@example.com`.toLowerCase(), password:`${f}${y}${n}`, name:`${f} ${l}` };
}

/* ================= State ================= */
let idToken = null;
let daftarKomik = [];
let daftarChapter = [];
let currentIndex = 0;
let isRunning = false;

/* ================= Network helpers ================= */
async function safeFetch(url, opts={}, retries=2){
  for (let i=0;i<=retries;i++){
    try {
      return await fetch(url, opts);
    } catch(e){
      if (i === retries) throw e;
      await new Promise(r=>setTimeout(r, 300 + Math.random()*300));
    }
  }
}
async function fetchJson(url, opts={}, token=null){
  const headers = Object.assign({}, opts.headers || {});
  const useToken = token || idToken;
  if (useToken) headers.Authorization = `Bearer ${useToken}`;
  const res = await safeFetch(url, Object.assign({}, opts, { headers }), 2);
  const text = await res.text().catch(()=>null);
  try { return text ? JSON.parse(text) : null; } catch(e) { return null; }
}

/* ================= UI helpers ================= */
function hideAllAfterLoad(){
  hide('#stack-container');
  hide('.nav-controls');
  hide('#comic-list');
  hide('#btn-load-chapters');
  hide('#chapter-list');
  hide('#input-jumlah');
  hide('#chk-auto-comment');
  hide('#input-comment-template');
  hide('#btn-simulate');
  hide('#btn-simulate-many');
  hide('#btn-preview-account');
  hide('#preview-account');
  hide('#progress');
  hide('#sim-wrap');
}
function showControlsAfterComics(){
  show('#stack-container');
  show('.nav-controls');
  show('#comic-list');
  show('#btn-load-chapters');
}
function showControlsAfterComicSelected(){
  show('#chapter-list');
  show('#input-jumlah');
  show('#chk-auto-comment');
  show('#input-comment-template');
  show('#btn-simulate');
  show('#btn-simulate-many');
  show('#btn-preview-account');
  show('#preview-account');
  show('#progress');
  show('#sim-wrap');
}
hideAllAfterLoad();

/* ================= Carousel rendering ================= */
function updateCarousel(){
  const cards = $all('.stack-card');
  cards.forEach((card,i)=>{
    const offset = (i - currentIndex) * 30;
    card.style.transform = `translate(-50%,-53%) translateX(${offset}px)`;
    card.classList.toggle('selected', i===currentIndex);
  });
  const sel = daftarKomik[currentIndex];
  if (sel) {
    $('#selected-title').textContent = sel.title || '';
    $('#selected-id').textContent = sel.comic_id ?? sel.id ?? '';
    if ($('#comic-list')) $('#comic-list').value = sel.comic_id ?? sel.id ?? '';
  }
}

/* ================= Fetch all comics (paging) ================= */
async function fetchAllComics(base='https://api.24comic.com/r/comics', limit=100){
  const all = [];
  let skip = 0;
  while(true){
    const url = `${base}?skip=${skip}&limit=${limit}`;
    log(`Fetching comics skip=${skip}`);
    let res;
    try { res = await safeFetch(url, { headers: idToken ? { Authorization:`Bearer ${idToken}` } : {} }, 2); }
    catch(e){ log(`Network error: ${e.message||e}`); break; }
    if (!res.ok) {
      log(`Comics endpoint returned ${res.status}. Trying fallback once.`);
      if (skip === 0) {
        try {
          const fb = await safeFetch(base, { headers: idToken ? { Authorization:`Bearer ${idToken}` } : {} }, 1);
          if (fb.ok) {
            const j = await fb.json().catch(()=>null);
            if (Array.isArray(j)) { all.push(...j); break; }
            if (j?.data && Array.isArray(j.data)) { all.push(...j.data); break; }
          }
        } catch(_) {}
      }
      break;
    }
    const text = await res.text().catch(()=>null);
    let j=null;
    try{ j = text ? JSON.parse(text) : null; }catch(e){ j=null; }
    let page = [];
    if (Array.isArray(j)) page = j;
    else if (j && Array.isArray(j.data)) page = j.data;
    else if (j && Array.isArray(j.data?.results)) page = j.data.results;
    else page = j?.data?.items || j?.items || [];
    if (!Array.isArray(page) || page.length===0) break;
    all.push(...page);
    log(`Got ${page.length} comics (total ${all.length})`);
    if (page.length < limit) break;
    skip += limit;
    await new Promise(r=>setTimeout(r, 200 + Math.random()*300));
  }
  return all;
}

/* ================= Load comics into UI ================= */
async function loadComics(){
  try{
    log('Starting temporary auth (if available) to fetch content...');
    if (auth){
      try {
        const acc = generateAccount();
        const cred = await auth.createUserWithEmailAndPassword(acc.email, acc.password);
        idToken = await cred.user.getIdToken();
        log(`Got token via temp account (${acc.email})`);
      } catch(e){
        log('Temp auth failed — proceeding without token (some endpoints may 401).');
      }
    }

    const fetched = await fetchAllComics('https://api.24comic.com/r/comics', 100);
    if (!fetched || fetched.length===0){ log('No comics fetched'); return; }

    // dedupe
    const seen = new Set();
    daftarKomik = [];
    for (const it of fetched){
      const id = it?.comic_id ?? it?.id ?? it?._id ?? JSON.stringify(it);
      if (!seen.has(String(id))){
        seen.add(String(id));
        daftarKomik.push(it);
      }
    }
    log(`Loaded comics: ${daftarKomik.length}`);

    // render
    const cont = $('#stack-container'); cont.innerHTML = '';
    const sel = $('#comic-list'); if (sel) sel.innerHTML = '<option value="">— pilih komik —</option>';
    daftarKomik.forEach((c,i)=>{
      const card = document.createElement('div'); card.className='stack-card'; card.dataset.index=i;
      const img = document.createElement('img');
      const cover = c.cover || c.thumbnail || c.image || '';
      if (cover && (cover.startsWith('http') || cover.startsWith('/'))) img.src = cover;
      else if (cover) img.src = `https://cdn.24comic.com/${encodeURIComponent(cover)}?wrap=0`;
      else img.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="160" height="220"><rect width="100%" height="100%" fill="%23ddd"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%23666">no+cover</text></svg>';
      img.alt = c.title || 'cover'; img.loading='lazy'; img.decoding='async';
      card.appendChild(img);
      const cap = document.createElement('div'); cap.className='caption';
      cap.innerHTML = `<strong>${c.title||'Untitled'}</strong><br>ID: ${c.comic_id ?? c.id ?? ''}`;
      card.appendChild(cap);
      card.addEventListener('click', ()=>{ currentIndex = i; updateCarousel(); });
      cont.appendChild(card);

      if (sel){
        const opt = document.createElement('option'); opt.value = c.comic_id ?? c.id ?? ''; opt.textContent = c.title ?? `Comic ${i+1}`; sel.appendChild(opt);
      }
    });

    currentIndex = 0; updateCarousel();
    showControlsAfterComics();
  }catch(e){
    log(`loadComics error: ${e.message||e}`);
  }
}

/* ================= Fetch chapters for comic (paging + fallbacks) ================= */
async function fetchAllChaptersForComic(comicId, limit=100){
  const out = [];
  let skip=0;
  while(true){
    const candidates = [
      `https://api.24comic.com/r/comics/${encodeURIComponent(comicId)}/chapters-with-access?skip=${skip}&limit=${limit}`,
      `https://api.24comic.com/r/comics/${encodeURIComponent(comicId)}/chapters?skip=${skip}&limit=${limit}`,
      `https://api.24comic.com/r/chapters?comic_id=${encodeURIComponent(comicId)}&skip=${skip}&limit=${limit}`,
      `https://api.24comic.com/r/comics/${encodeURIComponent(comicId)}/chapters-with-access`,
      `https://api.24comic.com/r/comics/${encodeURIComponent(comicId)}/chapters`
    ];
    let page = null;
    for (const url of candidates){
      try {
        log(`Request chapters: ${url}`);
        const res = await safeFetch(url, { headers: idToken ? { Authorization:`Bearer ${idToken}` } : {} }, 2);
        if (!res.ok) { log(` -> returned ${res.status}`); continue; }
        const text = await res.text().catch(()=>null);
        let j=null; try{ j = text ? JSON.parse(text) : null; }catch(e){ j=null; }
        if (Array.isArray(j)) page = j;
        else if (j && Array.isArray(j.data)) page = j.data;
        else if (j && Array.isArray(j.data?.results)) page = j.data.results;
        else if (j && Array.isArray(j.items)) page = j.items;
        else if (j && Array.isArray(j.chapters)) page = j.chapters;
        else page = j?.data?.chapters || j?.data?.items || null;
        break;
      } catch(e){
        log(`Candidate error: ${e.message||e}`);
      }
    }
    if (!page) { log('No chapter page returned, stop'); break; }
    if (!Array.isArray(page)) { console.log('RAW chapters:', page); break; }
    // merge unique
    for (const ch of page){
      const id = ch?.chapter_id ?? ch?.id ?? ch?._id ?? ch?.slug ?? JSON.stringify(ch);
      if (!out.some(x => (x.chapter_id ?? x.id ?? x._id ?? x.slug) == id)) out.push(ch);
    }
    log(`Got ${page.length} chapters (total ${out.length})`);
    if (page.length < limit) break;
    skip += limit;
    await new Promise(r=>setTimeout(r, 200 + Math.random()*200));
  }
  return out;
}

/* ================= Load chapters UI ================= */
async function loadChapters(){
  try{
    const comic = daftarKomik[currentIndex];
    if (!comic) { alert('Pilih komik terlebih dahulu'); return; }
    const comicId = comic.comic_id ?? comic.id ?? comic._id ?? comic.slug;
    log(`Loading chapters for ${comicId}`);
    const chapters = await fetchAllChaptersForComic(comicId, 100);
    if (!chapters || chapters.length===0){ log('No chapters'); alert('Gagal mendapatkan chapter. Cek log.'); return; }
    // sort defensively
    chapters.sort((a,b)=>{
      const va = a?.chapter_no ?? a?.number ?? a?.order ?? a?.chapter ?? a?.title ?? '';
      const vb = b?.chapter_no ?? b?.number ?? b?.order ?? b?.chapter ?? b?.title ?? '';
      if (typeof va === 'number' && typeof vb === 'number') return va - vb;
      return String(va).localeCompare(String(vb), undefined, {numeric:true});
    });
    daftarChapter = chapters;
    const sel = $('#chapter-list');
    if (!sel) return;
    sel.innerHTML = '<option value="">— pilih chapter —</option>';
    chapters.forEach(ch => {
      const val = ch.chapter_id ?? ch.id ?? ch._id ?? ch.slug ?? ch.chapter ?? '';
      const title = ch.title ?? ch.name ?? (ch.chapter ? `Chapter ${ch.chapter}` : `Chapter ${val}`);
      const opt = document.createElement('option'); opt.value = val; opt.textContent = title;
      sel.appendChild(opt);
    });
    log(`Chapters loaded: ${chapters.length}`);
    showControlsAfterComicSelected();
  }catch(e){ log(`loadChapters error: ${e.message||e}`); }
}

/* ================= Chapter stats ================= */
async function fetchChapterStats(chapterId, token=null){
  try {
    const j = await fetchJson(`https://api.24comic.com/r/chapters/${chapterId}`, {}, token).catch(()=>null);
    const d = j?.data ?? {};
    return { likes: d.likes ?? 0, views: d.views ?? 0, comments: d.comments ?? 0 };
  } catch(e){ return null; }
}

/* ================= Extract image URL helper ================= */
function extractImageUrlFromPageObj(pageObj){
  if (!pageObj) return null;
  const keys = ['file','image','url','src','path','thumbnail','thumb','cover','img','file_name','filename'];
  for (const k of keys){
    const v = pageObj[k];
    if (!v) continue;
    if (typeof v === 'string' && v.trim()){
      if (v.startsWith('http')) return v;
      const cleaned = v.replace(/^\//,'');
      if (cleaned) return `https://cdn.24comic.com/${encodeURIComponent(cleaned)}?wrap=0`;
    }
    if (typeof v === 'object' && v !== null){
      const nested = v.url || v.src || v.path || v.file;
      if (typeof nested === 'string' && nested.trim()){
        if (nested.startsWith('http')) return nested;
        const cleaned2 = nested.replace(/^\//,'');
        if (cleaned2) return `https://cdn.24comic.com/${encodeURIComponent(cleaned2)}?wrap=0`;
      }
    }
  }
  for (const k of Object.keys(pageObj)){
    const val = pageObj[k];
    if (val && typeof val === 'object'){
      const found = extractImageUrlFromPageObj(val);
      if (found) return found;
    }
  }
  return null;
}

/* ================= simulateViewOneAccount (single large viewer) ================= */
async function simulateViewOneAccount(token, comicId, chapterId){
  try{
    // fetch pages list best-effort
    let pages = [];
    try {
      const res = await safeFetch(`https://api.24comic.com/r/pages/${chapterId}`, { headers: token ? { Authorization:`Bearer ${token}` } : (idToken ? { Authorization:`Bearer ${idToken}` } : {}) }, 2);
      if (res && res.ok){
        const txt = await res.text().catch(()=>null);
        const j = txt ? (()=>{try{return JSON.parse(txt);}catch(e){return null;}})() : null;
        if (Array.isArray(j)) pages = j;
        else if (j && Array.isArray(j.data)) pages = j.data;
        else if (j && Array.isArray(j.data?.results)) pages = j.data.results;
        else if (j && Array.isArray(j.pages)) pages = j.pages;
        else pages = j?.data || [];
      }
    } catch(e){
      pages = [];
    }

    const total = pages.length || 12;
    const imgEl = $('#page-view-img');
    const captionEl = $('#page-view-caption');
    const pageView = $('#page-view');

    for (let i=0;i<total;i++){
      const pObj = pages[i] || {};
      const url = extractImageUrlFromPageObj(pObj) || pObj?.url || pObj?.image || null;

      if (imgEl) {
        if (url) {
          // set src — let browser load; we don't await image load (avoid blocking)
          imgEl.src = url;
          imgEl.alt = `Comic Page ${i+1}`;
        } else {
          imgEl.src = 'data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="800" height="1000"><rect width="100%" height="100%" fill="%23f3f4f6"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="%23999">chapter page</text></svg>';
          imgEl.alt = 'chapter page';
        }
      }
      if (captionEl) captionEl.textContent = `Page ${i+1} / ${total}`;
      if (pageView) pageView.scrollTop = 0;

      // call navigation endpoint (best-effort)
      try { await safeFetch(`https://api.24comic.com/r/navigation/${i+1}/${chapterId}`, { headers: token ? { Authorization:`Bearer ${token}` } : (idToken ? { Authorization:`Bearer ${idToken}` } : {}) }, 1); } catch(_) {}

      log(`📖 membaca halaman ${i+1}/${total}`);
      // short delay so user sees changes
      await new Promise(r => setTimeout(r, 300 + Math.random()*300));
    }

    // record read-history & favorites (best-effort)
    try {
      await safeFetch(`https://api.24comic.com/r/read-history`, {
        method:'POST',
        headers: token ? { Authorization:`Bearer ${token}`, 'Content-Type':'application/json' } : idToken ? { Authorization:`Bearer ${idToken}`, 'Content-Type':'application/json' } : {'Content-Type':'application/json'},
        body: JSON.stringify({ chapter_id: chapterId, comic_id: comicId })
      }, 1);
    } catch(_) {}
    try { await safeFetch(`https://api.24comic.com/r/favorites/${chapterId}`, { method:'POST', headers: token ? { Authorization:`Bearer ${token}` } : idToken ? { Authorization:`Bearer ${idToken}` } : {} }, 1); } catch(_) {}

    return true;
  } catch(e){
    log(`simulateViewOneAccount error: ${e.message||e}`);
    return false;
  }
}

/* ================= simulateAll (create + view + comment) ================= */
async function simulateAll(count=1){
  if (isRunning) { alert('Proses sedang berjalan'); return; }
  const chapterId = $('#chapter-list')?.value;
  if (!chapterId) { alert('Pilih chapter terlebih dahulu'); return; }
  const comicId = $('#comic-list')?.value || daftarKomik[currentIndex]?.comic_id;
  if (!comicId) { alert('ID komik tidak ditemukan'); return; }

  isRunning = true;
  $('#progress') && ($('#progress').textContent = `0 / ${count}`);
  log(`▶️ Memulai simulasi ${count} akun pada chapter ${chapterId}`);

  // show sim-wrap and reset viewer/log
  show('#sim-wrap');
  const imgEl = $('#page-view-img'); if (imgEl) { imgEl.src=''; imgEl.alt='chapter page'; }
  const captionEl = $('#page-view-caption'); if (captionEl) captionEl.textContent='chapter page';
  if (logEl) { logEl.value=''; }

  // stats before (try temp account token if firebase available)
  let tempToken = idToken;
  if (auth) {
    try {
      const acc = generateAccount();
      const cred = await auth.createUserWithEmailAndPassword(acc.email, acc.password);
      tempToken = await cred.user.getIdToken();
    } catch(e){
      log('Could not create temp account for stats; using existing token (if any).');
    }
  }
  const before = await fetchChapterStats(chapterId, tempToken);
  if (before) { $('#stat-before').textContent = `❤️ ${before.likes}  |  👁️ ${before.views}  |  💬 ${before.comments}`; log(`Stats before: ${JSON.stringify(before)}`); }
  else { $('#stat-before').textContent = '—'; log('Failed to fetch stats before'); }

  for (let i=0;i<count;i++){
    const acc = generateAccount();
    try {
      log(`— [${i+1}/${count}] Membuat akun ${acc.email}`);
      let token = null;
      if (auth) {
        try {
          const cred = await auth.createUserWithEmailAndPassword(acc.email, acc.password);
          token = await cred.user.getIdToken();
        } catch(e){
          log(`   ⚠️ gagal buat akun firebase: ${e.message||e}`);
          token = null;
        }
      }

      // optional profile create (best-effort)
      try {
        const phone = `08${Math.floor(100000000 + Math.random()*900000000)}`;
        await safeFetch(`https://api.24comic.com/users`, {
          method:'POST',
          headers: token ? { Authorization:`Bearer ${token}`, 'Content-Type':'application/json' } : idToken ? { Authorization:`Bearer ${idToken}`, 'Content-Type':'application/json' } : {'Content-Type':'application/json'},
          body: JSON.stringify({ fullname: acc.name, phone })
        }, 1).catch(()=>{});
        log('   👤 Profil dibuat (best-effort)');
      } catch(_) {}

      // simulate reading (this updates single viewer)
      await simulateViewOneAccount(token || idToken, comicId, chapterId);
      log('   👁️ Simulasi baca selesai');

      // comment logic: send if text present OR checkbox checked (but avoid empty comment)
      const commentText = ($('#input-comment-template')?.value || '').trim();
      const commentChecked = $('#chk-auto-comment') ? $('#chk-auto-comment').checked : false;
      if ((commentChecked || commentText.length>0) && commentText.length>0){
        try {
          await safeFetch(`https://api.24comic.com/r/comments/${chapterId}`, {
            method:'POST',
            headers: token ? { Authorization:`Bearer ${token}`, 'Content-Type':'application/json' } : idToken ? { Authorization:`Bearer ${idToken}`, 'Content-Type':'application/json' } : {'Content-Type':'application/json'},
            body: JSON.stringify({ comment: commentText })
          }, 1);
          log(`   💬 Komentar: "${commentText}"`);
        } catch(e){ log(`   ❌ Gagal post komentar: ${e.message||e}`); }
      } else {
        log('   ⏭️ Komentar dilewati');
      }
    } catch(e){
      log(`   ❌ Error akun/simulasi: ${e.message || e}`);
    }
    $('#progress') && ($('#progress').textContent = `${i+1} / ${count}`);
    await new Promise(r=>setTimeout(r, 250 + Math.random()*300));
  }

  // wait then fetch stats after
  await new Promise(r=>setTimeout(r, 2000));
  const after = await fetchChapterStats(chapterId, tempToken);
  if (after) { $('#stat-after').textContent = `❤️ ${after.likes}  |  👁️ ${after.views}  |  💬 ${after.comments}`; log(`Stats after: ${JSON.stringify(after)}`); }
  else { $('#stat-after').textContent = '—'; log('Failed to fetch stats after'); }

  log('✅ Simulasi selesai');
  isRunning = false;
}

/* ================= Preview account ================= */
$('#btn-preview-account')?.addEventListener('click', ()=>{
  const acc = generateAccount();
  $('#preview-account').textContent = `${acc.email} / ${acc.password} — ${acc.name}`;
});

/* ================= Wire events ================= */
$('#btn-load-comics')?.addEventListener('click', loadComics);
$('#btn-load-chapters')?.addEventListener('click', loadChapters);
$('#nav-left')?.addEventListener('click', ()=>{ if (currentIndex>0) currentIndex--; updateCarousel(); });
$('#nav-right')?.addEventListener('click', ()=>{ if (currentIndex < daftarKomik.length-1) currentIndex++; updateCarousel(); });
$('#comic-list')?.addEventListener('change', ()=>{
  const val = $('#comic-list').value;
  const idx = daftarKomik.findIndex(c => String(c.comic_id ?? c.id ?? '') === String(val));
  if (idx>=0){ currentIndex = idx; updateCarousel(); }
});
$('#btn-simulate')?.addEventListener('click', ()=>simulateAll(1));
$('#btn-simulate-many')?.addEventListener('click', ()=>{
  const n = parseInt($('#input-jumlah')?.value || '0', 10);
  if (isNaN(n) || n<=0) return alert('Masukkan jumlah akun yang valid');
  simulateAll(n);
});

/* ================= End ================= */
if (!logEl) console.warn('No #log found (will log to console)');
