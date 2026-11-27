/* =====================================================================
   crash.js — Crash Course (Supabase + Razorpay)
   ===================================================================== */
const SB_URL = 'https://uxhltsmddtuiqoadhdfd.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV4aGx0c21kZHR1aXFvYWRoZGZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk0Mjc2NDIsImV4cCI6MjA5NTAwMzY0Mn0.oKwtLMYhOpj_z4W-G9aEe1kmp9_q6sLDl273dQLBfbw';

const DOMAIN = '@cc.peakpotentia.com'; // cc-verify function mein bhi yahi hai
const FULL = 20000,
  HALF = 10000; // ek subject ka price (INR) — cc-order mein bhi yahi rule
const priceFor = (n, k) => k === n ? FULL : k <= Math.ceil(n / 2) ? HALF : FULL;

const sb = supabase.createClient(SB_URL, SB_KEY);
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
} [c]));
const inr = n => '₹' + n.toLocaleString('en-IN');
const VIEWS = ['vReg', 'vLogin', 'vDone', 'vStudent', 'vTeacher'];
const show = id => {
  VIEWS.forEach(v => $('#' + v).hidden = v !== id);
  $('#boot')?.remove();
  scrollTo(0, 0);
};
VIEWS.forEach(v => $('#' + v).hidden = true);
$('main.wrap').insertAdjacentHTML('beforeend', '<p class="mute" id="boot" style="text-align:center;padding:3rem 0">Loading...</p>');
const fnErr = async (error, data, fallback) => {
  if (data?.error) return data.error;
  try {
    return (await error.context.json()).error || fallback;
  } catch {
    return fallback;
  }
};

let SUBJ = [],
  sel = {},
  me = null,
  curStu = null;

/* ============================ 1) REGISTRATION ============================ */

function updateBoardOptions() {
  const grade = $('#grade').value;
  const board = $('#board');
  sel = {};
  SUBJ = [];
  $('#subjChips').innerHTML = '';
  $('#topicBox').innerHTML = '';
  $('#sum').hidden = true;
  if (grade === '10') {
    board.innerHTML = `<option value="">Select Board</option><option value="ICSE">ICSE</option><option value="CBSE">CBSE</option>`;
  } else if (grade === '12') {
    board.innerHTML = `<option value="">Select Board</option><option value="ISC">ISC</option><option value="CBSE">CBSE</option>`;
  } else {
    board.innerHTML = '<option value="">Select Board</option>';
  }
}

async function loadSubjects() {
  const grade = $('#grade').value;
  const board = $('#board').value;
  sel = {};
  SUBJ = [];
  $('#subjChips').innerHTML = '';
  $('#topicBox').innerHTML = '';
  $('#sum').hidden = true;
  if (!grade || !board) return;
  $('#subjChips').textContent = 'Loading subjects...';
  const {
    data,
    error
  } = await sb
    .from('cc_subjects')
    .select('id,name,cc_topics(id,name,sort)')
    .eq('grade', grade)
    .eq('board', board)
    .eq('active', true)
    .order('sort');
  if (error) {
    $('#subjChips').textContent = 'Could not load subjects. Please refresh.';
    console.error(error);
    return;
  }
  SUBJ = data.map(s => ({
    ...s,
    topics: (s.cc_topics || []).sort((a, b) => a.sort - b.sort)
  }));
  if (!SUBJ.length) {
    $('#subjChips').textContent = 'No subjects available for this selection.';
    return;
  }
  $('#subjChips').innerHTML = SUBJ.map(s =>
    `<button type="button" class="chip" data-s="${s.id}">${esc(s.name)}</button>`
  ).join('');
}

$('#grade').addEventListener('change', updateBoardOptions);
$('#board').addEventListener('change', loadSubjects);

function renderTopics() {
  const chosen = SUBJ.filter(s => sel[s.id]);
  $('#topicBox').innerHTML = chosen.map(s => {
    const k = sel[s.id].size,
      n = s.topics.length;
    return `<div class="tcard"><div class="thd"><b>${esc(s.name)}</b>
      <label class="chk"><input type="checkbox" data-all="${s.id}" ${k === n ? 'checked' : ''}>All topics</label></div>
      <div class="tgrid">${s.topics.map(t => `<label class="chk"><input type="checkbox" data-s="${s.id}" data-t="${t.id}" ${sel[s.id].has(t.id) ? 'checked' : ''}>${esc(t.name)}</label>`).join('')}</div>
      <p class="mute">${k ? `${k} of ${n} topics · <b>${inr(priceFor(n, k))}</b>` : 'Select at least one topic'}</p></div>`;
  }).join('');
  let total = 0;
  $('#sumLines').innerHTML = chosen.map(s => {
    const k = sel[s.id].size,
      n = s.topics.length,
      p = k ? priceFor(n, k) : 0;
    total += p;
    return `<div class="line"><span>${esc(s.name)} (${k}/${n} topics)</span><span>${inr(p)}</span></div>`;
  }).join('');
  $('#sumTotal').textContent = inr(total);
  $('#sum').hidden = !chosen.length;
}

$('#subjChips').addEventListener('click', e => {
  const b = e.target.closest('[data-s]');
  if (!b) return;
  const id = b.dataset.s,
    s = SUBJ.find(x => x.id === id);
  if (sel[id]) {
    delete sel[id];
    b.classList.remove('on');
  } else {
    sel[id] = new Set(s.topics.map(t => t.id));
    b.classList.add('on');
  }
  renderTopics();
});
$('#topicBox').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.all) {
    const s = SUBJ.find(x => x.id === t.dataset.all);
    sel[s.id] = t.checked ? new Set(s.topics.map(x => x.id)) : new Set();
  } else if (t.dataset.t) {
    const set = sel[t.dataset.s],
      id = +t.dataset.t;
    t.checked ? set.add(id) : set.delete(id);
  }
  renderTopics();
});

/* form validate + picks (online aur cash dono ke liye) */
function collectForm(err) {
  const fail = m => {
    err(m);
    return null;
  };
  const f = {};
  ['first_name', 'last_name', 'phone', 'email', 'grade', 'board', 'exam', 'mode'].forEach(k => f[k] = $('#' + k).value.trim());
  f.phone = f.phone.replace(/[\s-]/g, '');
  if (!f.first_name || !f.last_name) return fail('Enter the first and last name.');
  if (!/^\+?\d{8,15}$/.test(f.phone)) return fail('Enter a valid phone number.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) return fail('Enter a valid email.');
  if (!f.grade || !f.board || !f.exam) return fail('Select grade, board and exam.');
  if (!f.mode) return fail('Select whether you will attend online or offline.');
  const picks = Object.entries(sel).map(([s, set]) => ({
    subject_id: s,
    topic_ids: [...set]
  }));
  if (!picks.length || picks.some(p => !p.topic_ids.length)) return fail('Select at least one topic in every chosen subject.');

  return {
    f,
    picks
  };
}

$('#pay').onclick = async () => {
  const err = m => {
    $('#err').textContent = m;
  };
  err('');
  const c = collectForm(err);
  if (!c) return;
  const {
    f,
    picks
  } = c;

  $('#pay').disabled = true;
  const {
    data,
    error
  } = await sb.functions.invoke('cc-order', {
    body: {
      form: f,
      picks
    }
  });
  if (error || data?.error) {
    $('#pay').disabled = false;
    return err(await fnErr(error, data, 'Could not start the payment.'));
  }

  const rz = new Razorpay({
    key: data.key_id,
    amount: data.amount,
    currency: 'INR',
    order_id: data.order_id,
    name: 'Peak Potentia',
    description: 'Crash Course',
    prefill: {
      name: f.first_name + ' ' + f.last_name,
      email: f.email,
      contact: f.phone
    },
    theme: {
      color: '#0f2a44'
    },
    handler: async r => {
      $('#pay').textContent = 'Creating your login...';
      const {
        data: d,
        error: e
      } = await sb.functions.invoke('cc-verify', {
        body: {
          razorpay_order_id: r.razorpay_order_id,
          razorpay_payment_id: r.razorpay_payment_id,
          razorpay_signature: r.razorpay_signature
        }
      });
      if (e || d?.error) {
        $('#pay').disabled = false;
        $('#pay').textContent = 'Pay with Razorpay';
        return err((await fnErr(e, d, 'Payment received but login could not be created.')) + ' Payment id: ' + r.razorpay_payment_id);
      }
      $('#du').textContent = d.username;
      $('#dp').textContent = d.password;
      $('#dmail').textContent = d.emailSent ? `Login details were also emailed to ${f.email}.` : 'Email could not be sent right now. Please save the details above.' + (d.emailError ? ' [Reason: ' + String(d.emailError).slice(0, 250) + ']' : '');
      show('vDone');
    },
    modal: {
      ondismiss: () => {
        $('#pay').disabled = false;
      }
    },
  });
  rz.on('payment.failed', () => {
    err('Payment failed. Please try again.');
    $('#pay').disabled = false;
  });
  rz.open();
};


/* ============================ CASH PAYMENT ============================ */
// Backend jab tak paid:true na bheje, username/password kabhi nahi dikhte.
let cashTimer = null;
const cashTotal = () => SUBJ.filter(s => sel[s.id]).reduce((a, s) => a + (sel[s.id].size ? priceFor(s.topics.length, sel[s.id].size) : 0), 0);
function cashOpen(id, amt) {
  localStorage.setItem('ccCash', JSON.stringify({
    id,
    amt
  }));
  $('#cmAmt').textContent = amt ? inr(amt) : '';
  $('#cmWait').hidden = false;
  $('#cmOk').hidden = true;
  $('#cashModal').hidden = false;
  clearInterval(cashTimer);
  const check = async () => {
    try {
      const {
        data
      } = await sb.functions.invoke('cc-cash-status', {
        body: {
          cash_id: id
        }
      });
      if (data?.paid === true && data.username && data.password) {
        clearInterval(cashTimer);
        $('#cmU').textContent = data.username;
        $('#cmP').textContent = data.password;
        $('#cmMail').textContent = data.emailSent ? 'Login details were also emailed to you.' : '';
        $('#cmWait').hidden = true;
        $('#cmOk').hidden = false;
      }
    } catch {}
  };
  check();
  cashTimer = setInterval(check, 5000);
}
$('#cashPay').onclick = async () => {
  const err = m => {
    $('#err').textContent = m;
  };
  err('');
  const c = collectForm(err);
  if (!c) return;
  $('#cashPay').disabled = true;
  const {
    data,
    error
  } = await sb.functions.invoke('cc-cash-order', {
    body: {
      form: c.f,
      picks: c.picks
    }
  });
  $('#cashPay').disabled = false;
  if (error || data?.error || !data?.cash_id) return err(await fnErr(error, data, 'Cash payment is not available right now. Please try online payment or contact us.'));
  cashOpen(data.cash_id, cashTotal());
};
$('#cmClose').onclick = () => {
  clearInterval(cashTimer);
  $('#cashModal').hidden = true;
};
$('#cmGo').onclick = () => {
  localStorage.removeItem('ccCash');
  $('#cashModal').hidden = true;
  show('vLogin');
};
function resumeCash() {
  try {
    const c = JSON.parse(localStorage.getItem('ccCash') || 'null');
    if (c?.id) cashOpen(c.id, c.amt);
  } catch {}
}

/* ================================ 2) LOGIN =============================== */
$('#loginBtn').onclick = async () => {
  if (me) {
    if (me.role === 'teacher' && TC) {
      try {
        await sb.rpc('cc_t_logout', {
          u: TC.u,
          p: TC.p
        });
      } catch {}
    }
    localStorage.removeItem('ccT');
    await sb.auth.signOut();
    location.reload();
  } else show('vLogin');
};
$('#doneLogin').onclick = () => show('vLogin');
$('#lgo').onclick = async () => {
  $('#lerr').textContent = '';
  const u = $('#lu').value.trim().toLowerCase(),
    p = $('#lp').value;
  if (!u || !p) {
    $('#lerr').textContent = 'Enter username and password.';
    return;
  }
  $('#lgo').disabled = true;
  const tr = await sb.rpc('cc_t_data', {
    u,
    p
  });
  if (tr.data && !tr.data.error) {
    $('#lgo').disabled = false;
    TC = {
      u,
      p
    };
    const lt = await sb.rpc('cc_t_login', {
      u,
      p
    });
    if (lt.data?.token) {
      TC = {
        u: '__t',
        p: lt.data.token
      };
      localStorage.setItem('ccT', lt.data.token);
    }
    me = {
      role: 'teacher',
      username: u,
      first_name: tr.data.teacher.name
    };
    $('#loginBtn').textContent = 'Logout';
    return teacherView(tr.data);
  }
  const {
    error
  } = await sb.auth.signInWithPassword({
    email: u + DOMAIN,
    password: p
  });
  $('#lgo').disabled = false;
  if (error) {
    $('#lerr').textContent = 'Wrong username or password.';
    return;
  }
  enter();
};

async function enter() {
  const {
    data: {
      user
    }
  } = await sb.auth.getUser();
  if (!user) return show('vLogin');
  const {
    data: p,
    error: pe
  } = await sb.from('cc_profiles').select('id,role,username,first_name,last_name,phone,email,grade,board,exam').eq('id', user.id).maybeSingle();
  if (pe) return show('vLogin');
  if (!p) {
    await sb.auth.signOut();
    show('vReg');
    return;
  }
  me = p;
  $('#loginBtn').textContent = 'Logout';
  if (p.role === 'student') studentView();
  else {
    await sb.auth.signOut();
    show('vLogin');
  }
}

/* ======================= shared: data + helpers ======================= */
async function studentData(id) {
  const [en, tp, at] = await Promise.all([
    sb.from('cc_enrollments').select('subject_id,cc_subjects(name)').eq('student_id', id),
    sb.from('cc_enrolled_topics').select('done,cc_topics(id,name,subject_id,sort)').eq('student_id', id),
    sb.from('cc_attendance').select('subject_id,day,present').eq('student_id', id).order('day', {
      ascending: false
    }),
  ]);
  return (en.data || []).map(e => ({
    id: e.subject_id,
    name: e.cc_subjects.name,
    topics: (tp.data || []).filter(t => t.cc_topics.subject_id === e.subject_id)
      .sort((a, b) => a.cc_topics.sort - b.cc_topics.sort).map(t => ({
        id: t.cc_topics.id,
        name: t.cc_topics.name,
        done: t.done
      })),
    att: (at.data || []).filter(a => a.subject_id === e.subject_id),
  }));
}
const stats = s => {
  const n = s.topics.length,
    d = s.topics.filter(t => t.done).length;
  return {
    n,
    d,
    pct: n ? Math.round(d / n * 100) : 0,
    pres: s.att.filter(a => a.present).length
  };
};
const fmtT = t => {
  const [h, m] = t.split(':');
  return `${(+h) % 12 || 12}:${m} ${+h < 12 ? 'AM' : 'PM'}`;
};
const fmtD = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', {
  day: 'numeric',
  month: 'short',
  year: 'numeric'
});
const todayStr = () => new Date().toLocaleDateString('en-CA');
const safeLink = u => /^https?:\/\//i.test(u || '') ? u : '';
const toast = m => {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = m;
  document.body.append(t);
  setTimeout(() => t.remove(), 2200);
};

/* ---- icons + shell ---- */
const IC = {
  home: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
  book: '<path d="M4 4h12a4 4 0 014 4v12H8a4 4 0 01-4-4zM4 16a4 4 0 014-4h12"/>',
  cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M17 5a3.5 3.5 0 010 7M22 20c0-3-2-5-4-5.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>'
};
const ico = n => `<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${IC[n]}</svg>`;

function shell(role, name, meta, items, tip) {
  return `<div class="d-shell"><aside class="d-side">
    <div class="d-me"><div class="d-av">${esc((name || '?')[0].toUpperCase())}</div><div><b>${esc(name)}</b><small>${esc(meta)}</small></div></div>
    <nav class="d-nav">${items.map(([v, l, i]) => `<button type="button" data-v="${v}">${ico(i)}<span>${l}</span></button>`).join('')}</nav>
    ${tip ? `<p class="d-tip">${tip}</p>` : ''}</aside><main class="d-main" id="${role}Main"></main></div>`;
}
const setNav = (sec, v) => document.querySelectorAll(`${sec} .d-nav button`).forEach(b => b.classList.toggle('on', b.dataset.v === v));
const ring = pct => `<div class="d-ring" style="--p:${pct}"><b>${pct}%</b></div>`;

/* subject card — editable=true teacher ke liye */
function block(s, editable) {
  const {
    n,
    d,
    pct,
    pres
  } = stats(s);
  return `<div class="d-sub"><header>${ring(pct)}<div><h3>${esc(s.name)}</h3>
    <p class="mute">${d} of ${n} topics done</p><p class="mute">Attendance: ${pres} of ${s.att.length} classes</p></div></header>
    <ul class="d-topics">${s.topics.map(t => `<li class="${t.done ? 'ok' : ''}">${editable
      ? `<label class="chk"><input type="checkbox" data-tid="${t.id}" ${t.done ? 'checked' : ''}>${esc(t.name)}</label>`
      : `<i>${t.done ? '✓' : ''}</i>${esc(t.name)}`}</li>`).join('')}</ul>
    ${s.att.length ? `<div class="d-days">${s.att.slice(0, 12).map(a => `<span class="d ${a.present ? 'p' : 'a'}">${a.day.slice(5)} ${a.present ? 'Present' : 'Absent'}</span>`).join('')}</div>` : ''}</div>`;
}

/* ---- classes + calendar ---- */
function sessRow(x, del) {
  const sub = x.cc_subjects?.name || '',
    top = x.cc_topics?.name || '',
    link = x.mode === 'online' ? safeLink(x.meeting_link) : '';
  return `<div class="d-ses"><div class="dt"><b>${x.day.slice(8)}</b><span>${new Date(x.day + 'T00:00').toLocaleDateString('en-IN', { month: 'short' })}</span></div>
    <div class="inf"><b>${esc(x.title || top || sub)}</b><p class="mute">${esc(sub)}${top ? ' – ' + esc(top) : ''}</p>
    <p class="mute">${fmtT(x.start_time)}${x.end_time ? ' to ' + fmtT(x.end_time) : ''} <span class="d-tag ${x.mode === 'online' ? '' : 'off'}">${x.mode === 'online' ? 'Online' : 'In person'}</span></p></div>
    ${link ? `<a class="btn sm" href="${esc(link)}" target="_blank" rel="noopener">Join class</a>` : ''}
    ${del ? `<button class="btn sm soft" data-del="${x.id}" type="button">Delete</button>` : ''}</div>`;
}
let calM = new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  calSel = '';

function calHTML(sess) {
  const y = calM.getFullYear(),
    m = calM.getMonth(),
    first = new Date(y, m, 1).getDay(),
    days = new Date(y, m + 1, 0).getDate(),
    has = {};
  sess.forEach(x => {
    has[x.day] = 1;
  });
  let cells = '';
  for (let i = 0; i < first; i++) cells += '<i></i>';
  for (let d = 1; d <= days; d++) {
    const k = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells += `<button class="d-cd ${has[k] ? 'has' : ''} ${k === todayStr() ? 'today' : ''} ${k === calSel ? 'on' : ''}" data-day="${k}" type="button">${d}</button>`;
  }
  return `<div class="d-cal"><div class="d-calh"><button data-mv="-1" type="button" aria-label="Previous month">‹</button><b>${calM.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b><button data-mv="1" type="button" aria-label="Next month">›</button></div>
    <div class="d-cw">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span>${d}</span>`).join('')}${cells}</div></div>`;
}

function calPage(sess) {
  const list = calSel ? sess.filter(x => x.day === calSel) : sess.filter(x => x.day >= todayStr());
  return `<h2>Class calendar</h2><div class="d-calwrap">${calHTML(sess)}<div><h3 style="margin-bottom:.8rem">${calSel ? fmtD(calSel) : 'Upcoming classes'}</h3>
    ${list.map(x => sessRow(x, false)).join('') || '<div class="d-empty">No classes scheduled. Pick a highlighted date to see its classes.</div>'}</div></div>`;
}

function calClick(e, rerender) {
  const mv = e.target.closest('[data-mv]'),
    dy = e.target.closest('[data-day]');
  if (mv) {
    calM = new Date(calM.getFullYear(), calM.getMonth() + +mv.dataset.mv, 1);
    rerender();
    return true;
  }
  if (dy) {
    calSel = calSel === dy.dataset.day ? '' : dy.dataset.day;
    rerender();
    return true;
  }
  return false;
}
const loadSessions = async () => (await sb.from('cc_sessions').select('*,cc_subjects(name),cc_topics(name)').order('day').order('start_time')).data || [];
const hello = () => {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const stamp = () => new Date().toLocaleTimeString('en-IN', {
  hour: 'numeric',
  minute: '2-digit'
});

/* ============================ 3) STUDENT VIEW ============================ */
let SUBS = [],
  SES = [],
  sView = 'home',
  sAt = '';

function renderStudent() {
  setNav('#vStudent', sView);
  const up = SES.filter(x => x.day >= todayStr());
  if (sView === 'calendar') {
    $('#sMain').innerHTML = calPage(SES);
    return;
  }
  if (sView === 'subjects') {
    $('#sMain').innerHTML = `<h2>My subjects</h2><div class="d-subs">${SUBS.map(s => block(s, false)).join('') || '<div class="d-empty">No subjects yet.</div>'}</div>`;
    return;
  }
  const tn = SUBS.reduce((a, s) => a + stats(s).n, 0),
    td = SUBS.reduce((a, s) => a + stats(s).d, 0),
    ta = SUBS.reduce((a, s) => a + s.att.length, 0),
    tp = SUBS.reduce((a, s) => a + stats(s).pres, 0),
    nx = up[0];
  $('#sMain').innerHTML = `<div class="d-hero"><div><h1>${hello()}, ${esc(me.first_name)}</h1><p>Your teacher’s updates show up here automatically. Last checked ${sAt}.</p></div>
    <button class="btn sm soft" data-refresh type="button">Refresh</button></div>
    <div class="d-stats">
      <div class="d-stat"><b>${SUBS.length}</b><span>Subjects enrolled</span></div>
      <div class="d-stat"><b>${tn ? Math.round(td / tn * 100) : 0}%</b><span>Topics completed (${td} of ${tn})</span></div>
      <div class="d-stat"><b>${ta ? Math.round(tp / ta * 100) : 0}%</b><span>Attendance (${tp} of ${ta})</span></div>
      <div class="d-stat"><b>${nx ? fmtD(nx.day) : 'None'}</b><span>${nx ? 'Next class, ' + fmtT(nx.start_time) : 'No class scheduled'}</span></div></div>
    <div class="d-cols"><div><h2>Upcoming classes</h2>${up.slice(0, 4).map(x => sessRow(x, false)).join('') || '<div class="d-empty">No upcoming classes yet.</div>'}</div>
    <div><h2>Subject progress</h2>${SUBS.map(s => {
      const {
        d,
        n,
        pct
      } = stats(s);
      return `<button class="d-mini" data-go="subjects" type="button">${ring(pct)}<span><b class="n">${esc(s.name)}</b><p class="mute">${d} of ${n} topics done</p></span></button>`;
    }).join('') || '<div class="d-empty">No subjects yet.</div>'}</div></div>`;
}
async function loadStudentData() {
  const [subs, all] = await Promise.all([studentData(me.id), loadSessions()]);
  const ids = new Set(subs.map(s => s.id));
  SUBS = subs;
  SES = all.filter(x => ids.has(x.subject_id));
  sAt = stamp();
}
async function studentView() {
  show('vStudent');
  $('#vStudent').innerHTML = shell('s', me.first_name + ' ' + me.last_name, `Grade ${me.grade}, ${me.board}`,
    [['home', 'Overview', 'home'], ['subjects', 'My subjects', 'book'], ['calendar', 'Class calendar', 'cal']],
    'Any query? <button type="button" class="d-link" data-contact>Contact us</button> for phone and email.');
  await loadStudentData();
  sView = 'home';
  renderStudent();
}
$('#vStudent').addEventListener('click', async e => {
  const nav = e.target.closest('.d-nav [data-v]');
  if (nav) {
    sView = nav.dataset.v;
    return renderStudent();
  }
  const go = e.target.closest('[data-go]');
  if (go) {
    sView = go.dataset.go;
    return renderStudent();
  }
  if (e.target.closest('[data-refresh]')) {
    await loadStudentData();
    renderStudent();
    return toast('Updated');
  }
  calClick(e, renderStudent);
});
// teacher ke changes student ko apne aap dikhein (har 30 sec)
setInterval(async () => {
  if (me?.role === 'student' && !document.hidden) {
    await loadStudentData();
    renderStudent();
  }
}, 30000);

/* ============================ 4) TEACHER VIEW ============================ */
// Teacher ke liye Supabase Auth nahi: username+password cc_teachers table se check hota hai (SQL functions ke zariye)
let TC = null,
  TD = null,
  tView = 'cal',
  tQ = '',
  tDay = todayStr();

const rpcT = async (fn, args = {}) => {
  const {
    data,
    error
  } = await sb.rpc(fn, {
    u: TC.u,
    p: TC.p,
    ...args
  });
  if (error || data?.error) throw new Error(data?.error || error.message);
  return data;
};
const tReload = async () => {
  TD = await rpcT('cc_t_data');
};
const subName = id => TD.subjects.find(s => s.id === id)?.name || '';
const topName = id => {
  for (const s of TD.subjects) {
    const t = s.topics.find(t => t.id === id);
    if (t) return t.name;
  }
  return '';
};
const tSes = () => TD.sessions.map(x => ({
  ...x,
  cc_subjects: {
    name: subName(x.subject_id)
  },
  cc_topics: x.topic_id ? {
    name: topName(x.topic_id)
  } : null
}));
const stuOf = sid => TD.students.filter(s => (s.subject_ids || []).includes(sid));
const attOf = (stu, sid, day) => TD.attendance.find(a => a.student_id === stu && a.subject_id === sid && a.day === day);
const stuSubs = id => {
  const st = TD.students.find(s => s.id === id);
  return TD.subjects.filter(s => (st.subject_ids || []).includes(s.id)).map(s => ({
    id: s.id,
    name: s.name,
    topics: s.topics.map(t => ({
      id: t.id,
      name: t.name,
      done: !!TD.topics.find(x => x.student_id === id && x.topic_id === t.id && x.done)
    })),
    att: TD.attendance.filter(a => a.student_id === id && a.subject_id === s.id).sort((a, b) => b.day.localeCompare(a.day))
  }));
};
const stuRows = () => TD.students.filter(s => (s.name + ' ' + s.username).toLowerCase().includes(tQ.toLowerCase()))
  .map(s => `<button class="d-row ${s.id === curStu ? 'on' : ''}" data-stu="${s.id}" type="button"><span class="d-av">${esc((s.name || '?')[0].toUpperCase())}</span>
  <span><b>${esc(s.name)}</b><small>Grade ${esc(s.grade)}, ${esc(s.username)}</small></span></button>`).join('') || '<p class="mute">No student found.</p>';

function dayPanel() {
  const list = tSes().filter(x => x.day === tDay);
  const cls = list.map(x => {
    const stus = stuOf(x.subject_id),
      st = s => attOf(s.id, x.subject_id, x.day)?.present;
    const pr = stus.filter(s => st(s) === true).length,
      ab = stus.filter(s => st(s) === false).length;
    return sessRow(x, true) + `<div class="d-card d-attl"><p class="mute"><b>${stus.length}</b> students: <b>${pr}</b> present, <b>${ab}</b> absent, ${stus.length - pr - ab} not marked</p>
      ${stus.map(s => `<div class="d-arow"><span>${esc(s.name)}</span><span class="d-btns">
        <button type="button" class="d-pill ${st(s) === true ? 'on p' : ''}" data-att="${s.id}" data-asub="${x.subject_id}" data-aday="${x.day}" data-p="1">Present</button>
        <button type="button" class="d-pill ${st(s) === false ? 'on a' : ''}" data-att="${s.id}" data-asub="${x.subject_id}" data-aday="${x.day}" data-p="0">Absent</button></span></div>`).join('') || '<p class="mute">No students enrolled.</p>'}</div>`;
  }).join('');
  return `<h3 style="margin-bottom:.8rem">${fmtD(tDay)}</h3>${cls || '<div class="d-empty">No class on this date.</div>'}
    <h2 class="sec">Schedule a class on ${fmtD(tDay)}</h2><div class="d-card"><div class="d-form">
      <div class="fld full"><label for="xSub">Subject</label><select id="xSub">${TD.subjects.map(s => `<option value="${s.id}">${esc(s.name)} (Grade ${esc(s.grade || '')} ${esc(s.board || '')})</option>`).join('')}</select></div>
      <div class="fld"><label for="xTop">Topic</label><select id="xTop"></select></div>
      <div class="fld"><label for="xMode">Mode</label><select id="xMode"><option value="online">Online</option><option value="offline">In person</option></select></div>
      <div class="fld"><label for="xStart">Start time</label><input type="time" id="xStart"></div>
      <div class="fld"><label for="xEnd">End time</label><input type="time" id="xEnd"></div>
      <div class="fld full"><label for="xLink">Meeting link (for online classes)</label><input id="xLink" placeholder="https://meet.google.com/..."></div></div>
      <p class="err" id="xErr" role="alert"></p><button class="btn" id="xAdd" type="button">Add class</button></div>`;
}

function renderTeacher() {
  setNav('#vTeacher', tView);
  if (tView === 'cal') {
    calSel = tDay;
    const ym = `${calM.getFullYear()}-${String(calM.getMonth() + 1).padStart(2, '0')}`;
    $('#tMain').innerHTML = `<div class="d-hero"><div><h1>${hello()}, ${esc(TD.teacher.name)}</h1><p>Pick a date to see classes, mark attendance, or schedule a new class. Students see it on their dashboard.</p></div>
      <button class="btn sm soft" data-refresh type="button">Refresh</button></div>
      <div class="d-stats"><div class="d-stat"><b>${TD.students.length}</b><span>Students in your subjects</span></div><div class="d-stat"><b>${TD.subjects.length}</b><span>Subjects you teach</span></div>
      <div class="d-stat"><b>${TD.sessions.filter(x => x.day.startsWith(ym)).length}</b><span>Classes this month</span></div></div>
      <div class="d-calwrap">${calHTML(tSes())}<div>${dayPanel()}</div></div>`;
    fillTopics();
  } else {
    $('#tMain').innerHTML = `<h2>Students</h2><div class="d-split"><div class="d-card d-list"><input id="tSearch" placeholder="Search by name or username" value="${esc(tQ)}"><div class="d-rows" id="tList">${stuRows()}</div></div><div id="tBody"></div></div>`;
    renderTeacherBody();
  }
}
function fillTopics() {
  const s = TD.subjects.find(x => x.id === $('#xSub')?.value);
  if ($('#xTop')) $('#xTop').innerHTML = '<option value="">Whole subject / revision</option>' + (s ? s.topics.map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('') : '');
}
function renderTeacherBody() {
  const box = $('#tBody');
  if (!box) return;
  const st = TD.students.find(s => s.id === curStu);
  if (!st) {
    box.innerHTML = '<div class="d-empty">Select a student to update their topics and see attendance.</div>';
    return;
  }
  const subs = stuSubs(st.id);
  box.innerHTML = `<div class="d-sthead"><span class="d-av">${esc((st.name || '?')[0].toUpperCase())}</span><div><h2>${esc(st.name)}</h2><p class="mute">Grade ${esc(st.grade)}, ${esc(st.board || '')} ${esc(st.exam || '')}</p></div></div>
    <div class="d-subs">${subs.map(s => block(s, true)).join('')}</div>`;
}
async function teacherView(data) {
  show('vTeacher');
  TD = data;
  tView = 'cal';
  tDay = todayStr();
  calSel = tDay;
  calM = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
  $('#vTeacher').innerHTML = shell('t', TD.teacher.name, 'Teaches ' + (TD.subjects.map(s => `${s.name} (${s.grade} ${s.board})`).join(', ') || 'no subject yet'),
    [['cal', 'Calendar', 'cal'], ['students', 'Students', 'users']], 'Whatever you save here is shown to the students automatically.');
  renderTeacher();
}
const tRun = async fn => {
  try {
    await fn();
  } catch (e) {
    alert(e.message || 'Something went wrong.');
  }
};
async function addSession() {
  const g = id => $('#' + id).value.trim(),
    err = m => {
      $('#xErr').textContent = m;
    };
  err('');
  const mode = g('xMode');
  if (!g('xStart')) return err('Choose a start time.');
  if (mode === 'online' && !safeLink(g('xLink'))) return err('An online class needs a meeting link that starts with https://');
  await tRun(async () => {
    await rpcT('cc_t_add_session', {
      subj: g('xSub'),
      topic: g('xTop') ? +g('xTop') : null,
      d: tDay,
      st: g('xStart'),
      en: g('xEnd') || null,
      m: mode,
      link: mode === 'online' ? g('xLink') : null
    });
    await tReload();
    renderTeacher();
    toast('Class added. Students can see it now.');
  });
}
$('#vTeacher').addEventListener('input', e => {
  if (e.target.id === 'tSearch') {
    tQ = e.target.value;
    $('#tList').innerHTML = stuRows();
  }
});
$('#vTeacher').addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'xSub') return fillTopics();
  if (!t.dataset.tid) return;
  await tRun(async () => {
    try {
      await rpcT('cc_t_topic', {
        stu: curStu,
        tid: +t.dataset.tid,
        dn: t.checked
      });
    } catch (er) {
      t.checked = !t.checked;
      throw er;
    }
    await tReload();
    renderTeacherBody();
    toast('Saved');
  });
});
$('#vTeacher').addEventListener('click', async e => {
  const nav = e.target.closest('.d-nav [data-v]');
  if (nav) {
    tView = nav.dataset.v;
    return renderTeacher();
  }
  if (e.target.closest('[data-refresh]')) return tRun(async () => {
    await tReload();
    renderTeacher();
    toast('Updated');
  });
  const mv = e.target.closest('[data-mv]');
  if (mv) {
    calM = new Date(calM.getFullYear(), calM.getMonth() + +mv.dataset.mv, 1);
    return renderTeacher();
  }
  const dy = e.target.closest('[data-day]');
  if (dy) {
    tDay = dy.dataset.day;
    return renderTeacher();
  }
  const row = e.target.closest('[data-stu]');
  if (row) {
    curStu = row.dataset.stu;
    $('#tList').innerHTML = stuRows();
    return renderTeacherBody();
  }
  const del = e.target.closest('[data-del]');
  if (del) {
    if (confirm('Delete this class?')) await tRun(async () => {
      await rpcT('cc_t_del', {
        sid: +del.dataset.del
      });
      await tReload();
      renderTeacher();
    });
    return;
  }
  if (e.target.id === 'xAdd') return addSession();
  const b = e.target.closest('[data-att]');
  if (b) await tRun(async () => {
    await rpcT('cc_t_att', {
      stu: b.dataset.att,
      subj: b.dataset.asub,
      d: b.dataset.aday,
      pres: b.dataset.p === '1'
    });
    await tReload();
    renderTeacher();
    toast('Attendance saved');
  });
});

/* ---- Contact button: neeche footer tak scroll ---- */
document.addEventListener('click', e => {
  if (e.target.closest('#contactBtn, [data-contact]')) $('#contact').scrollIntoView({
    behavior: 'smooth'
  });
});

/* ================================= START ================================= */
(async () => {
  updateBoardOptions();
  const tk = localStorage.getItem('ccT');
  if (tk) {
    const r = await sb.rpc('cc_t_data', {
      u: '__t',
      p: tk
    });
    if (r.data && !r.data.error) {
      TC = {
        u: '__t',
        p: tk
      };
      me = {
        role: 'teacher',
        username: '',
        first_name: r.data.teacher.name
      };
      $('#loginBtn').textContent = 'Logout';
      return teacherView(r.data);
    }
    if (!r.error) localStorage.removeItem('ccT');
  }
  const {
    data: {
      session
    }
  } = await sb.auth.getSession();
  if (session) enter();
  else {
    show('vReg');
    resumeCash();
  }
})();