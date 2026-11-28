/* CastNET angler onboarding quiz. Shared by fishindy.com/shawn, /onboard and future angler pages.
   One question per screen, big tap cards, smart guesses, "Other" opens a short box.
   Typing only for contact info and handles.

   Usage:
     const q = AnglerQuiz.mount(el, {
       questions: ['contact','reach','boatBrand', ...] or question objects,
       initial: {boatBrand:'Skeeter', ...},   // prefill (answers already known)
       title: 'Tell us about your setup',
       doneLabel: 'Looks right',
       onChange(answers){}, onDone(answers, summaryText){}
     });
     q.answers(), q.summary(), q.open(id)
   Theme with CSS vars on any ancestor: --aq-accent, --aq-ink, --aq-soft, --aq-panel, --aq-line, --aq-bg, --aq-font, --aq-head
*/
(function () {
  'use strict';
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const opt = (v, hint) => ({ v, hint });
  const has = (a, v) => Array.isArray(a) ? a.includes(v) : a === v;
  const brands = a => Array.isArray(a.electronics) ? a.electronics : [];

  // Question library. options may be a function of answers so later screens guess from earlier ones.
  const Q = {
    contact: { label: 'Contact', title: 'First, how do we reach you?', sub: 'This is the only part you type.', type: 'contact',
      fields: [{ k: 'name', l: 'Your name', t: 'text', ac: 'name', req: true }, { k: 'phone', l: 'Phone', t: 'tel', ac: 'tel' }, { k: 'email', l: 'Email', t: 'email', ac: 'email' }] },
    reach: { label: 'Reach by', title: 'Best way to reach you?', type: 'single', options: ['Text', 'Call', 'Email', 'Facebook Messenger'].map(v => opt(v)), guess: () => 'Text' },
    circuit: { label: 'Tournaments', title: 'Where do you fish tournaments?', sub: 'Tap all that fit.', type: 'multi', other: true,
      options: ['Major League Fishing', 'Bassmaster', 'Toyota Series', 'Phoenix Bass Fishing League', 'Local club or team trail', 'Just fun fishing'].map(v => opt(v)) },
    boatBrand: { label: 'Boat', title: 'What are you running?', type: 'single', other: true,
      options: ['Skeeter', 'Ranger', 'Nitro', 'Triton', 'Phoenix', 'Bass Cat', 'Xpress', 'Tracker', 'Lund', 'No boat yet'].map(v => opt(v)) },
    boatLen: { label: 'Length', title: a => 'How long is the ' + (a.boatBrand && !/^Other/.test(a.boatBrand) ? a.boatBrand : 'boat') + '?', type: 'single',
      when: a => a.boatBrand && a.boatBrand !== 'No boat yet',
      options: ['17 ft or less', '18 ft', '19 ft', '20 ft', '21 ft', '22 ft or more'].map(v => opt(v)),
      guess: a => /Tracker|Lund|Xpress/.test(a.boatBrand || '') ? '18 ft' : '20 ft' },
    electronics: { label: 'Electronics', title: 'Whose electronics are on the boat?', sub: 'Tap all that fit.', type: 'multi', other: true,
      options: ['Lowrance', 'Garmin', 'Humminbird', 'Raymarine', 'None'].map(v => opt(v)) },
    console: { label: 'Console screen', title: 'Console screen size?', type: 'single', when: a => brands(a).length && !has(a.electronics, 'None'),
      options: ['9 in or smaller', '10 in', '12 in', '16 in', 'Two at the console'].map(v => opt(v)), guess: () => '12 in' },
    bow: { label: 'Bow screens', title: 'Screens at the bow?', type: 'single', when: a => brands(a).length && !has(a.electronics, 'None'),
      options: ['None', 'One', 'Two'].map(v => opt(v)), guess: () => 'One' },
    ffs: { label: 'Forward facing sonar', title: 'Forward facing sonar?', type: 'single', when: a => brands(a).length && !has(a.electronics, 'None'),
      options: a => {
        const all = [['Lowrance', 'Lowrance ActiveTarget'], ['Garmin', 'Garmin LiveScope'], ['Humminbird', 'Humminbird MEGA Live']];
        const mine = all.filter(([b]) => has(a.electronics, b)), rest = all.filter(([b]) => !has(a.electronics, b));
        return [...mine, ...rest].map(([, l]) => opt(l)).concat([opt('None')]);
      },
      guess: a => { const b = brands(a)[0]; return b === 'Lowrance' ? 'Lowrance ActiveTarget' : b === 'Garmin' ? 'Garmin LiveScope' : b === 'Humminbird' ? 'Humminbird MEGA Live' : null; } },
    camsOwned: { label: 'Cameras', title: 'Cameras you already have?', sub: 'Tap all that fit.', type: 'multi', other: true,
      options: ['GoPro', 'DJI Osmo Action', 'Insta360', 'Just my phone', 'None yet'].map(v => opt(v)) },
    camCount: { label: 'Camera angles', title: 'How many camera angles do you want?', type: 'single',
      options: [['2', 'Basic'], ['3', ''], ['4', 'Most pick this'], ['5', ''], ['6', 'Full coverage'], ['8', 'Max']].map(([v, h]) => opt(v, h)), guess: () => '4' },
    angles: { label: 'Angles', title: 'Which angles?', sub: 'We picked the usual ones. Change anything.', type: 'multi', other: true,
      options: ['Front deck wide', 'Electronics and sonar', 'Rear and trolling motor', 'Face cam', 'Livewell and fish shots', 'Drone'].map(v => opt(v)),
      guess: a => ['Front deck wide', 'Electronics and sonar', 'Rear and trolling motor', 'Face cam', 'Livewell and fish shots', 'Drone'].slice(0, Math.min(+(a.camCount || 4), 6)) },
    net: { label: 'Boat internet', title: 'Internet on the boat?', type: 'single',
      options: ['Starlink Mini', 'Starlink standard dish', 'Phone hotspot', 'Cell router (Pepwave, Cradlepoint)', 'Nothing yet'].map(v => opt(v)), guess: () => 'Starlink Mini' },
    devices: { label: 'Devices', title: 'What do you use day to day?', sub: 'Tap all that fit.', type: 'multi',
      options: ['iPhone', 'Android phone', 'iPad or tablet', 'Mac', 'Windows PC'].map(v => opt(v)) },
    platforms: { label: 'Posts on', title: 'Where do you post?', sub: 'Tap all that fit.', type: 'multi',
      options: ['YouTube', 'Facebook', 'Instagram', 'TikTok', 'Nowhere yet'].map(v => opt(v)) },
    handles: { label: 'Handles', title: 'Your handles', sub: 'Optional. Skip any you want.', type: 'handles', when: a => Array.isArray(a.platforms) && a.platforms.some(p => p !== 'Nowhere yet') },
    sponsors: { label: 'Sponsors', title: 'Current sponsors?', sub: 'We build overlays for them. Tap all that fit.', type: 'multi', other: true,
      options: ['Bass Pro Shops', 'Mercury', 'Yamaha', 'Minn Kota', 'Power-Pole', 'Garmin', 'Lowrance', 'Humminbird', 'None yet'].map(v => opt(v)) },
    notes: { label: 'Notes', title: 'Anything else Brody should know?', sub: 'Optional.', type: 'text', optional: true, placeholder: 'Schedule, special requests, anything' }
  };

  const CSS = `
.aq{--a:var(--aq-accent,#74d62a);--ink:var(--aq-ink,inherit);--soft:var(--aq-soft,#8a959b);--panel:var(--aq-panel,rgba(127,127,127,.08));--line:var(--aq-line,rgba(127,127,127,.3));
  font-family:var(--aq-font,inherit);color:var(--ink);max-width:760px;position:relative}
.aq *{box-sizing:border-box}
.aq-top{display:flex;align-items:center;gap:12px;margin-bottom:18px}
.aq-bar{flex:1;height:8px;border-radius:99px;background:var(--line);overflow:hidden}
.aq-bar i{display:block;height:100%;width:0;background:linear-gradient(90deg,var(--a),color-mix(in srgb,var(--a) 55%,#2fd6ee));border-radius:99px;transition:width .45s cubic-bezier(.2,.8,.2,1);box-shadow:0 0 14px color-mix(in srgb,var(--a) 60%,transparent)}
.aq-n{font:600 13px var(--aq-font,inherit);color:var(--soft);white-space:nowrap}
.aq-back{border:0;background:none;color:var(--soft);font:600 15px var(--aq-font,inherit);cursor:pointer;padding:8px 4px;min-height:40px}
.aq-back[hidden]{visibility:hidden;display:block}
.aq-stage{position:relative}
.aq-card{animation:aqIn .38s cubic-bezier(.2,.8,.2,1) both}
.aq-card.back{animation-name:aqInBack}
@keyframes aqIn{from{opacity:0;transform:translateX(28px) scale(.985)}to{opacity:1;transform:none}}
@keyframes aqInBack{from{opacity:0;transform:translateX(-28px) scale(.985)}to{opacity:1;transform:none}}
.aq h3{font:700 clamp(24px,4vw,32px)/1.1 var(--aq-head,inherit);margin:0 0 6px;text-wrap:balance}
.aq-sub{color:var(--soft);margin:0 0 16px}
.aq-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.aq-o{position:relative;min-height:64px;padding:14px 16px;border-radius:14px;border:1.5px solid var(--line);background:var(--panel);color:var(--ink);font:600 17px/1.2 var(--aq-font,inherit);text-align:left;cursor:pointer;transition:transform .15s,border-color .15s,background .15s,box-shadow .15s}
.aq-o:hover{border-color:color-mix(in srgb,var(--a) 60%,var(--line))}
.aq-o:active{transform:scale(.97)}
.aq-o.on{border-color:var(--a);background:color-mix(in srgb,var(--a) 16%,transparent);box-shadow:0 0 0 3px color-mix(in srgb,var(--a) 22%,transparent),0 0 22px color-mix(in srgb,var(--a) 22%,transparent)}
.aq-o.on::after{content:"\\2713";position:absolute;top:8px;right:10px;font-size:14px;color:var(--a)}
.aq-o small{display:block;font-weight:500;font-size:13px;color:var(--soft);margin-top:4px}
.aq-o .aq-g{display:inline-block;margin-top:6px;font:700 11px var(--aq-font,inherit);letter-spacing:.06em;text-transform:uppercase;color:var(--a)}
.aq-o:focus-visible,.aq-btn:focus-visible,.aq input:focus-visible,.aq textarea:focus-visible{outline:3px solid var(--a);outline-offset:2px}
.aq-other{margin-top:10px;display:none}.aq-other.show{display:block;animation:aqIn .3s both}
.aq input,.aq textarea{width:100%;font:16px var(--aq-font,inherit);color:var(--ink);background:var(--panel);border:1.5px solid var(--line);border-radius:12px;padding:12px 14px;min-height:48px}
.aq textarea{min-height:90px;resize:vertical}
.aq label.aq-f{display:grid;gap:6px;font-weight:600;margin-bottom:12px}
.aq-row{display:flex;gap:10px;align-items:center;margin-top:18px;flex-wrap:wrap}
.aq-btn{min-height:48px;padding:0 22px;border-radius:12px;border:1.5px solid var(--a);background:var(--a);color:#06100a;font:700 16px var(--aq-font,inherit);cursor:pointer}
.aq-btn.ghost{background:none;color:var(--ink);border-color:var(--line)}
.aq-btn[disabled]{opacity:.45;cursor:not-allowed}
.aq-skip{border:0;background:none;color:var(--soft);text-decoration:underline;cursor:pointer;font:500 15px var(--aq-font,inherit);min-height:44px}
.aq-sum{display:grid;gap:8px}
.aq-sum button{display:grid;grid-template-columns:minmax(0,1fr) auto;gap:12px;align-items:center;text-align:left;padding:12px 14px;border-radius:12px;border:1px solid var(--line);background:var(--panel);color:var(--ink);font:15px var(--aq-font,inherit);cursor:pointer}
.aq-sum b{display:block;font-size:12px;text-transform:uppercase;letter-spacing:.05em;color:var(--soft);font-weight:700}
.aq-sum span.e{color:var(--a);font-weight:700;font-size:14px}
.aq-done{text-align:center;padding:24px 8px}
.aq-done .aq-ring{width:72px;height:72px;margin:0 auto 12px;border-radius:50%;border:3px solid var(--a);display:grid;place-items:center;font-size:34px;color:var(--a);box-shadow:0 0 30px color-mix(in srgb,var(--a) 35%,transparent);animation:aqPop .5s cubic-bezier(.2,1.4,.4,1) both}
@keyframes aqPop{from{transform:scale(.4);opacity:0}to{transform:none;opacity:1}}
@media (prefers-reduced-motion:reduce){.aq-card,.aq-other.show,.aq-done .aq-ring{animation:none}.aq-bar i,.aq-o{transition:none}}
`;

  function injectCss() {
    if (document.getElementById('aq-css')) return;
    const s = document.createElement('style'); s.id = 'aq-css'; s.textContent = CSS; document.head.appendChild(s);
  }

  function mount(root, cfg) {
    injectCss();
    cfg = cfg || {};
    const qs = (cfg.questions || Object.keys(Q)).map(q => typeof q === 'string' ? Object.assign({ id: q }, Q[q]) : q).filter(q => q && q.type);
    const A = Object.assign({}, cfg.initial || {});
    const known = new Set(Object.keys(cfg.initial || {}));
    let idx = 0, dir = 1, reviewing = false;
    root.classList.add('aq');
    const val = (q, f) => typeof f === 'function' ? f(A) : f;
    const active = () => qs.filter(q => !q.when || q.when(A));
    const options = q => val(q, q.options) || [];
    const titleOf = q => val(q, q.title);
    const fire = () => { try { cfg.onChange && cfg.onChange(answers()) } catch (e) { } };
    function answers() { return JSON.parse(JSON.stringify(A)); }

    function fmt(q) {
      const v = A[q.id];
      if (q.type === 'contact') return q.fields.map(f => A[f.k]).filter(Boolean).join(', ');
      if (q.type === 'handles') { const h = A.handles || {}; return Object.keys(h).filter(k => h[k]).map(k => k + ' ' + h[k]).join(', '); }
      return Array.isArray(v) ? v.join(', ') : (v || '');
    }
    function summary() {
      return active().map(q => { const t = fmt(q); return t ? (q.label || titleOf(q).replace(/\?$/, '')) + ': ' + t : null; }).filter(Boolean).join('\n');
    }

    function render() {
      const list = active();
      if (reviewing || idx >= list.length) return renderReview(list);
      const q = list[idx];
      const pct = Math.round((idx) / (list.length) * 100);
      let body = '';
      if (q.type === 'single' || q.type === 'multi') {
        const ops = options(q);
        let cur = A[q.id];
        const g = q.guess ? q.guess(A) : null;
        if (cur == null && q.type === 'multi' && Array.isArray(g)) { cur = A[q.id] = g.slice(); }
        const sel = v => q.type === 'multi' ? Array.isArray(cur) && cur.includes(v) : cur === v;
        const otherVal = (Array.isArray(cur) ? cur : [cur]).find(x => typeof x === 'string' && x.startsWith('Other: '));
        body += '<div class="aq-grid" role="group" aria-label="' + esc(titleOf(q)) + '">' + ops.map(o =>
          '<button type="button" class="aq-o' + (sel(o.v) ? ' on' : '') + '" data-v="' + esc(o.v) + '" aria-pressed="' + sel(o.v) + '">' + esc(o.v) +
          (o.hint ? '<small>' + esc(o.hint) + '</small>' : '') +
          (q.type === 'single' && g === o.v && cur == null ? '<span class="aq-g">Best guess</span>' : '') + '</button>').join('') +
          (q.other ? '<button type="button" class="aq-o' + (otherVal ? ' on' : '') + '" data-other="1" aria-pressed="' + !!otherVal + '">Other</button>' : '') + '</div>' +
          (q.other ? '<div class="aq-other' + (otherVal ? ' show' : '') + '"><input maxlength="80" placeholder="Type it in" value="' + esc(otherVal ? otherVal.slice(7) : '') + '" aria-label="Other"></div>' : '');
        body += '<div class="aq-row">' + (q.type === 'multi' || q.other ? '<button type="button" class="aq-btn" data-next>Next</button>' : '') +
          (q.type === 'single' && cur != null && !q.other ? '<button type="button" class="aq-btn" data-next>Next</button>' : '') +
          '<button type="button" class="aq-skip" data-skip>Skip</button></div>';
      } else if (q.type === 'contact') {
        body += q.fields.map(f => '<label class="aq-f">' + esc(f.l) + '<input data-k="' + esc(f.k) + '" type="' + esc(f.t || 'text') + '" autocomplete="' + esc(f.ac || 'off') + '" maxlength="120" value="' + esc(A[f.k] || '') + '"></label>').join('');
        body += '<div class="aq-row"><button type="button" class="aq-btn" data-next>Next</button></div>';
      } else if (q.type === 'handles') {
        const h = A.handles || {};
        body += (A.platforms || []).filter(p => p !== 'Nowhere yet').map(p => '<label class="aq-f">' + esc(p) + '<input data-h="' + esc(p) + '" maxlength="80" placeholder="@handle or page name" value="' + esc(h[p] || '') + '"></label>').join('');
        body += '<div class="aq-row"><button type="button" class="aq-btn" data-next>Next</button><button type="button" class="aq-skip" data-skip>Skip</button></div>';
      } else if (q.type === 'text') {
        body += '<textarea maxlength="1000" placeholder="' + esc(q.placeholder || '') + '" aria-label="' + esc(titleOf(q)) + '">' + esc(A[q.id] || '') + '</textarea>';
        body += '<div class="aq-row"><button type="button" class="aq-btn" data-next>Next</button><button type="button" class="aq-skip" data-skip>Skip</button></div>';
      }
      root.innerHTML = '<div class="aq-top"><button type="button" class="aq-back" data-back ' + (idx === 0 ? 'hidden' : '') + '>&larr; Back</button><div class="aq-bar" aria-hidden="true"><i style="width:' + pct + '%"></i></div><span class="aq-n">' + (idx + 1) + ' of ' + list.length + '</span></div>' +
        '<div class="aq-stage"><div class="aq-card' + (dir < 0 ? ' back' : '') + '"><h3 tabindex="-1">' + esc(titleOf(q)) + '</h3>' + (q.sub ? '<p class="aq-sub">' + esc(q.sub) + '</p>' : '') + body + '</div></div>';
      requestAnimationFrame(() => { const b = root.querySelector('.aq-bar i'); if (b) b.style.width = Math.round((idx + .5) / list.length * 100) + '%'; });
      bind(q);
    }

    function go(n) { dir = n > idx ? 1 : -1; idx = n; render(); const h = root.querySelector('h3'); if (h && cfg.focus !== false) h.focus({ preventScroll: true }); }
    function next() { fire(); reviewing ? (idx = active().length, render()) : go(idx + 1); }

    function bind(q) {
      root.querySelector('[data-back]').onclick = () => { reviewing = false; go(Math.max(0, idx - 1)); };
      const sk = root.querySelector('[data-skip]'); if (sk) sk.onclick = () => { if (q.type !== 'handles' && q.type !== 'text') delete A[q.id]; next(); };
      const nx = root.querySelector('[data-next]');
      const otherBox = root.querySelector('.aq-other'), otherIn = otherBox && otherBox.querySelector('input');
      const otherBtn = root.querySelector('[data-other]');
      const syncOther = () => {
        if (!otherIn) return;
        const t = otherIn.value.trim(), tag = t ? 'Other: ' + t : null;
        if (q.type === 'multi') { let a = (A[q.id] || []).filter(x => !String(x).startsWith('Other: ')); if (tag && otherBtn.classList.contains('on')) a.push(tag); A[q.id] = a; }
        else if (otherBtn.classList.contains('on')) { if (tag) A[q.id] = tag; else delete A[q.id]; }
      };
      root.querySelectorAll('.aq-o[data-v]').forEach(b => b.onclick = () => {
        const v = b.dataset.v;
        if (q.type === 'single') {
          A[q.id] = v; if (otherBtn) { otherBtn.classList.remove('on'); otherBox.classList.remove('show'); }
          root.querySelectorAll('.aq-o').forEach(x => { x.classList.toggle('on', x === b); x.setAttribute('aria-pressed', x === b); });
          setTimeout(next, 260);
        } else {
          let a = Array.isArray(A[q.id]) ? A[q.id].slice() : [];
          const excl = /^(None|None yet|Nowhere yet|No boat yet)$/;
          if (a.includes(v)) a = a.filter(x => x !== v); else { a = excl.test(v) ? [v] : a.filter(x => !excl.test(x)).concat([v]); }
          A[q.id] = a;
          root.querySelectorAll('.aq-o[data-v]').forEach(x => { const on = a.includes(x.dataset.v); x.classList.toggle('on', on); x.setAttribute('aria-pressed', on); });
        }
      });
      if (otherBtn) otherBtn.onclick = () => {
        const on = !otherBtn.classList.contains('on');
        if (q.type === 'single') root.querySelectorAll('.aq-o').forEach(x => { x.classList.remove('on'); x.setAttribute('aria-pressed', false); });
        otherBtn.classList.toggle('on', on); otherBtn.setAttribute('aria-pressed', on);
        otherBox.classList.toggle('show', on); if (on) otherIn.focus(); syncOther();
      };
      if (otherIn) { otherIn.oninput = syncOther; otherIn.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); syncOther(); next(); } }; }
      root.querySelectorAll('input[data-k]').forEach(i => i.oninput = () => { A[i.dataset.k] = i.value.trim(); });
      root.querySelectorAll('input[data-h]').forEach(i => i.oninput = () => { A.handles = Object.assign({}, A.handles, { [i.dataset.h]: i.value.trim() }); });
      const ta = root.querySelector('textarea'); if (ta) ta.oninput = () => { A[q.id] = ta.value.trim(); };
      if (nx) nx.onclick = () => {
        if (q.type === 'contact') { const miss = q.fields.find(f => f.req && !A[f.k]); if (miss) { const i = root.querySelector('[data-k="' + miss.k + '"]'); i.focus(); i.style.borderColor = 'var(--a)'; return; } }
        syncOther(); next();
      };
    }

    function renderReview(list) {
      reviewing = true; idx = list.length;
      const rows = list.map((q, i) => { const t = fmt(q); return '<button type="button" data-i="' + i + '"><div><b>' + esc(q.label || titleOf(q).replace(/\?$/, '')) + '</b>' + esc(t || 'Skipped') + '</div><span class="e">Edit</span></button>'; }).join('');
      root.innerHTML = '<div class="aq-top"><button type="button" class="aq-back" data-back>&larr; Back</button><div class="aq-bar" aria-hidden="true"><i style="width:100%"></i></div><span class="aq-n">Done</span></div>' +
        '<div class="aq-stage"><div class="aq-card' + (dir < 0 ? ' back' : '') + '"><h3 tabindex="-1">' + esc(cfg.reviewTitle || 'Here\'s what we got') + '</h3><p class="aq-sub">Tap anything to change it.</p><div class="aq-sum">' + rows + '</div>' +
        '<div class="aq-row"><button type="button" class="aq-btn" data-done>' + esc(cfg.doneLabel || 'Looks right') + '</button></div></div></div>';
      root.querySelector('[data-back]').onclick = () => { reviewing = false; go(list.length - 1); };
      root.querySelectorAll('[data-i]').forEach(b => b.onclick = () => { go(+b.dataset.i); });
      root.querySelector('[data-done]').onclick = () => { fire(); cfg.onDone && cfg.onDone(answers(), summary()); };
    }

    function success(msg) {
      root.innerHTML = '<div class="aq-done aq-card"><div class="aq-ring">&#10003;</div><h3>' + esc(msg || 'Got it') + '</h3></div>';
    }

    // Start on the first question nobody has answered yet; if all are known, open the review screen.
    const firstOpen = active().findIndex(q => q.type === 'contact' ? !q.fields.every(f => known.has(f.k)) : q.type === 'handles' ? !known.has('handles') : !known.has(q.id));
    if (cfg.start === 'review' || firstOpen < 0) { reviewing = true; idx = active().length; } else idx = cfg.start === 'first' ? 0 : firstOpen;
    render();
    return { answers, summary, success, open: id => { const i = active().findIndex(q => q.id === id); reviewing = false; go(i < 0 ? 0 : i); }, review: () => { reviewing = true; render(); } };
  }

  window.AnglerQuiz = { mount, Q };
})();
