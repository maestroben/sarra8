// patch-sarra.mjs — à lancer : node patch-sarra.mjs AIza...
import fs from 'node:fs';

const FILE = 'index.mjs';
const KEY = process.argv[2] || '';
let src = fs.readFileSync(FILE, 'utf8');
const bak = FILE + '.bak-' + Date.now();
fs.writeFileSync(bak, src);
const done = [], skipped = [];

/* 1 — Modèles TTS réellement disponibles pour cette clé */
if (KEY) {
  try {
    const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models?key=' + encodeURIComponent(KEY) + '&pageSize=200');
    const d = await r.json();
    if (!r.ok) throw new Error(d?.error?.message || ('HTTP ' + r.status));
    const tts = (d.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes('generateContent'))
      .map(m => m.name.replace(/^models\//, ''))
      .filter(n => /tts/i.test(n))
      .sort((a, b) => (/lite/i.test(a) ? 0 : /flash/i.test(a) ? 1 : 2) - (/lite/i.test(b) ? 0 : /flash/i.test(b) ? 1 : 2));
    if (!tts.length) {
      skipped.push('Aucun modèle TTS visible pour cette clé — liste laissée intacte');
    } else {
      const re = /const\s+GEMINI_TTS_MODELS\s*=\s*\[[\s\S]*?\];/;
      if (re.test(src)) {
        const old = src.match(re)[0];
        src = src.replace(re, 'const GEMINI_TTS_MODELS = [\n' + tts.map(n => "    '" + n + "'").join(',\n') + '\n];');
        done.push('GEMINI_TTS_MODELS ← ' + tts.join(', '));
        console.log('\nAncienne liste :\n' + old + '\n');
      } else skipped.push('GEMINI_TTS_MODELS introuvable');
    }
  } catch (e) { skipped.push('Découverte modèles : ' + e.message); }
} else skipped.push('Pas de clé fournie — modèles non vérifiés');

/* 2 — Double en-tête WAV : on déshabille au lieu de ré-emballer.
      Même signature, même type de retour : aucun risque sur playRemoteTtsAudio. */
const HELPER = `
/* Injecté : retire l'en-tête RIFF si l'audio est déjà du WAV. */
function __unwrapWav(b64, fallbackRate) {
  try {
    const bin = atob(b64);
    if (bin.length < 44 || bin.slice(0, 4) !== 'RIFF' || bin.slice(8, 12) !== 'WAVE') {
      return [b64, fallbackRate];
    }
    const u = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
    const dv = new DataView(u.buffer);
    let rate = dv.getUint32(24, true) || fallbackRate;
    let off = 12, pcm = null;
    while (off + 8 <= u.length) {
      const id = String.fromCharCode(u[off], u[off+1], u[off+2], u[off+3]);
      const size = dv.getUint32(off + 4, true);
      if (id === 'fmt ') rate = dv.getUint32(off + 12, true) || rate;
      if (id === 'data') { pcm = u.subarray(off + 8, off + 8 + size); break; }
      off += 8 + size + (size % 2);
    }
    if (!pcm) return [b64, fallbackRate];
    let s = ''; const C = 0x8000;
    for (let i = 0; i < pcm.length; i += C) s += String.fromCharCode.apply(null, pcm.subarray(i, i + C));
    console.log('[Sarra] WAV reçu → en-tête retiré, ' + rate + ' Hz');
    return [btoa(s), rate];
  } catch (e) { return [b64, fallbackRate]; }
}

`;
if (src.includes('__unwrapWav')) skipped.push('Helper déjà présent');
else if (/function\s+pcm16ToWav\s*\(/.test(src)) {
  src = src.replace(/function\s+pcm16ToWav\s*\(/, HELPER + 'function pcm16ToWav(');
  done.push('Helper __unwrapWav injecté');
} else skipped.push('pcm16ToWav introuvable — helper non injecté');

const CALL = /pcm16ToWav\(\s*inline\.data\s*,\s*sampleRate\s*\)/g;
const n = (src.match(CALL) || []).length;
if (n) {
  src = src.replace(CALL, 'pcm16ToWav(...__unwrapWav(inline.data, sampleRate))');
  done.push(n + ' appel(s) pcm16ToWav corrigé(s)');
} else skipped.push('Appel pcm16ToWav(inline.data, sampleRate) introuvable');

/* 3 — Coupe-circuit micro + entrée Gemini + clavier */
if (src.includes('__SARRA_INPUT_PATCH__')) skipped.push('Bloc entrée déjà présent');
else {
  src += `

/* __SARRA_INPUT_PATCH__ */
(function(){
  const Native = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (Native) {
    let fatal = false, starts = [];
    const FATAL = ['network','not-allowed','service-not-allowed','audio-capture','language-not-supported'];
    function Wrapped(){
      const inst = new Native();
      const start = inst.start.bind(inst);
      inst.start = function(){
        if (fatal) return;
        const now = Date.now();
        starts = starts.filter(t => now - t < 10000);
        if (starts.length >= 4) { fatal = true; console.error('[Sarra] Reconnaissance coupée : boucle détectée.'); return; }
        starts.push(now);
        try { start(); } catch(e){}
      };
      inst.addEventListener('error', e => {
        if (FATAL.indexOf(e.error) >= 0) { fatal = true; console.error('[Sarra] Reconnaissance indisponible (' + e.error + ') — arrêt définitif.'); }
      });
      return inst;
    }
    window.SpeechRecognition = Wrapped;
    window.webkitSpeechRecognition = Wrapped;
  }

  const getKey = () => localStorage.getItem('geminiTTSKey') || localStorage.getItem('geminiKey') || localStorage.getItem('apiKey') || '';
  const chatModel = () => (window.__sarra && window.__sarra.chatModel) || 'gemini-2.5-flash';

  function wav16k(chunks, inRate){
    let n = 0; chunks.forEach(c => n += c.length);
    const src = new Float32Array(n); let o = 0;
    chunks.forEach(c => { src.set(c, o); o += c.length; });
    const ratio = inRate / 16000, len = Math.floor(src.length / ratio);
    const buf = new ArrayBuffer(44 + len * 2), dv = new DataView(buf);
    const w = (p,s) => { for (let i=0;i<s.length;i++) dv.setUint8(p+i, s.charCodeAt(i)); };
    w(0,'RIFF'); dv.setUint32(4, 36+len*2, true); w(8,'WAVE'); w(12,'fmt ');
    dv.setUint32(16,16,true); dv.setUint16(20,1,true); dv.setUint16(22,1,true);
    dv.setUint32(24,16000,true); dv.setUint32(28,32000,true); dv.setUint16(32,2,true); dv.setUint16(34,16,true);
    w(36,'data'); dv.setUint32(40,len*2,true);
    for (let i=0;i<len;i++){ const v = Math.max(-1, Math.min(1, src[Math.floor(i*ratio)])); dv.setInt16(44+i*2, v<0?v*32768:v*32767, true); }
    return new Uint8Array(buf);
  }
  function toB64(u){ let s=''; const C=0x8000; for(let i=0;i<u.length;i+=C) s+=String.fromCharCode.apply(null,u.subarray(i,i+C)); return btoa(s); }

  let ac=null, proc=null, gain=null, stream=null, chunks=[], rec=false, t0=0, heard=false, silent=0;
  const btn = (() => {
    const old = document.querySelector('#mic-btn');
    if (!old) return null;
    const c = old.cloneNode(true);
    old.parentNode.replaceChild(c, old);
    return c;
  })();

  async function stop(){
    if (!rec) return; rec = false;
    if (btn) btn.textContent = '…';
    try { proc.disconnect(); gain.disconnect(); } catch(e){}
    try { stream.getTracks().forEach(t => t.stop()); } catch(e){}
    const rate = ac.sampleRate;
    try { await ac.close(); } catch(e){}
    if (!chunks.length) { if (btn) btn.textContent = '🎙'; return; }
    try {
      const r = await fetch('https://generativelanguage.googleapis.com/v1beta/models/' + chatModel() + ':generateContent?key=' + encodeURIComponent(getKey()), {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ contents:[{ parts:[
          { inlineData:{ mimeType:'audio/wav', data: toB64(wav16k(chunks, rate)) } },
          { text:"Transcris exactement la parole en français. Renvoie uniquement la transcription, sans commentaire. Si rien n'est audible, renvoie une chaîne vide." }
        ]}], generationConfig:{ temperature:0, maxOutputTokens:200 } })
      });
      const txt = await r.text(); let d = null; try { d = JSON.parse(txt); } catch(e){}
      if (!r.ok) throw new Error('STT HTTP ' + r.status + ' — ' + ((d && d.error && d.error.message) || txt.slice(0,160)));
      const said = ((d.candidates?.[0]?.content?.parts) || []).map(p => p.text || '').join('').trim();
      console.log('[Sarra] Transcrit :', said);
      if (said && typeof window.askSarraDirect === 'function') window.askSarraDirect(said);
    } catch(err) { console.error('[Sarra] Dictée —', err.message); }
    finally { if (btn) btn.textContent = '🎙'; chunks = []; }
  }

  async function start(){
    if (rec) return;
    if (!getKey()) { console.error('[Sarra] Clé Gemini absente.'); return; }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio:{ channelCount:1, echoCancellation:true, noiseSuppression:true } });
    } catch(e){ console.error('[Sarra] Micro refusé —', e.message); return; }
    ac = new (window.AudioContext || window.webkitAudioContext)();
    const s = ac.createMediaStreamSource(stream);
    proc = ac.createScriptProcessor(4096,1,1);
    gain = ac.createGain(); gain.gain.value = 0;
    chunks = []; t0 = performance.now(); heard = false; silent = 0;
    proc.onaudioprocess = e => {
      const c = new Float32Array(e.inputBuffer.getChannelData(0)); chunks.push(c);
      let sum = 0; for (let i=0;i<c.length;i++) sum += c[i]*c[i];
      const rms = Math.sqrt(sum / c.length);
      if (rms > 0.015) { heard = true; silent = 0; } else if (heard) { silent += c.length / ac.sampleRate * 1000; }
      const el = performance.now() - t0;
      if ((heard && silent > 1400) || el > 20000 || (!heard && el > 9000)) stop();
    };
    s.connect(proc); proc.connect(gain); gain.connect(ac.destination);
    rec = true; if (btn) btn.textContent = '⏹';
    console.log('[Sarra] Enregistrement — audio envoyé à Gemini.');
  }
  if (btn) btn.addEventListener('click', () => { rec ? stop() : start(); });

  if (!document.querySelector('#sarra-text')) {
    const wrap = document.createElement('div');
    wrap.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);display:flex;gap:8px;z-index:9998;';
    const inp = document.createElement('input');
    inp.id = 'sarra-text'; inp.type = 'text'; inp.placeholder = 'Écris à Sarra…';
    inp.style.cssText = 'width:min(60vw,420px);padding:11px 14px;border-radius:12px;border:1px solid rgba(246,239,231,.22);background:rgba(20,12,28,.92);color:#f6efe7;font:14px system-ui;outline:none;';
    const go = document.createElement('button');
    go.textContent = 'Envoyer';
    go.style.cssText = 'padding:11px 18px;border-radius:12px;border:none;background:linear-gradient(135deg,#f72585,#f5a524);color:#180a12;font:600 14px system-ui;cursor:pointer;';
    const send = () => { const v = inp.value.trim(); if (!v) return; inp.value = ''; if (window.askSarraDirect) window.askSarraDirect(v); };
    go.addEventListener('click', send);
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') send(); });
    wrap.appendChild(inp); wrap.appendChild(go);
    document.body.appendChild(wrap);
  }
  console.log('[Sarra] Entrée Gemini active : micro WAV→Gemini + clavier.');
})();
`;
  done.push('Bloc entrée (coupe-circuit + micro Gemini + clavier) ajouté');
}

fs.writeFileSync(FILE, src);
console.log('\n=== APPLIQUÉ ===');
done.forEach(d => console.log('  ✔ ' + d));
if (skipped.length) { console.log('\n=== NON APPLIQUÉ ==='); skipped.forEach(s => console.log('  ⚠ ' + s)); }
console.log('\nSauvegarde : ' + bak);
console.log('Ensuite : npm run build');