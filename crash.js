/* =====================================================================
   crash.js — Crash Course (Supabase + Razorpay)
   Sirf neeche ki 2 values apni daaliye (Supabase > Project Settings > API)
   ===================================================================== */
const SB_URL = 'https://uxhltsmddtuiqoadhdfd.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV4aGx0c21kZHR1aXFvYWRoZGZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk0Mjc2NDIsImV4cCI6MjA5NTAwMzY0Mn0.oKwtLMYhOpj_z4W-G9aEe1kmp9_q6sLDl273dQLBfbw';

/* =====================================================================
   crash.js — Crash Course (Supabase + Razorpay)
   Sirf neeche ki 2 values apni daaliye (Supabase > Project Settings > API)
   ===================================================================== */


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
  scrollTo(0, 0);
};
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

/* ============================ 1) REGISTRATION ============================ */

// Board options according to Grade
function updateBoardOptions() {
  const grade = $('#grade').value;
  const board = $('#board');

  sel = {};
  SUBJ = [];

  $('#subjChips').innerHTML = '';
  $('#topicBox').innerHTML = '';
  $('#sum').hidden = true;

  if (grade === '10') {
    board.innerHTML = `
      <option value="">Select Board</option>
      <option value="ICSE">ICSE</option>
      <option value="CBSE">CBSE</option>
    `;
  } else if (grade === '12') {
    board.innerHTML = `
      <option value="">Select Board</option>
      <option value="ISC">ISC</option>
      <option value="CBSE">CBSE</option>
    `;
  } else {
    board.innerHTML = '<option value="">Select Board</option>';
  }
}

// Load subjects according to selected Grade and Board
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

// Grade change
$('#grade').addEventListener('change', () => {
  updateBoardOptions();
});

// Board change
$('#board').addEventListener('change', () => {
  loadSubjects();
});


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
  } // pehle saare topics selected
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

$('#pay').onclick = async () => {
  const err = m => {
    $('#err').textContent = m;
  };
  err('');
  const f = {};
  ['first_name', 'last_name', 'phone', 'email', 'grade', 'board', 'exam'].forEach(k => f[k] = $('#' + k).value.trim());
  f.phone = f.phone.replace(/[\s-]/g, '');
  if (!f.first_name || !f.last_name) return err('Enter the first and last name.');
  if (!/^\+?\d{8,15}$/.test(f.phone)) return err('Enter a valid phone number.');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email)) return err('Enter a valid email.');
  if (!f.grade || !f.board || !f.exam) return err('Select grade, board and exam.');
  const picks = Object.entries(sel).map(([s, set]) => ({
    subject_id: s,
    topic_ids: [...set]
  }));
  if (!picks.length || picks.some(p => !p.topic_ids.length)) return err('Select at least one topic in every chosen subject.');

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
      $('#dmail').textContent = d.emailSent ? `Login details were also emailed to ${f.email}.` : 'Email could not be sent right now. Please save the details above.' + (d.emailError ? ' [Reason: ' + String(d.emailError).slice(0, 250) + ']' : '');      show('vDone');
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

/* ================================ 2) LOGIN =============================== */
$('#loginBtn').onclick = async () => {
  if (me) {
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
  const {
    data: p
    } = await sb.from('cc_profiles').select('id,role,username,first_name,last_name,phone,email,grade,board,exam').eq('id', user.id).maybeSingle();
  if (!p) {
    await sb.auth.signOut();
    show('vReg');
    return;
  }
  me = p;
  $('#loginBtn').textContent = 'Logout';
  p.role === 'student' ? studentView() : teacherView();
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

function block(s, editable) {
  const {
    n,
    d,
    pct,
    pres
  } = stats(s);
  return `<div class="blk"><h3>${esc(s.name)}</h3>
    <div class="bar"><i style="width:${pct}%"></i></div>
    <p class="mute">${d}/${n} topics completed · Attendance ${pres}/${s.att.length} classes</p>
    <ul class="mods">${s.topics.map(t => `<li class="${t.done ? 'ok' : ''}">${editable
      ? `<label class="chk"><input type="checkbox" data-tid="${t.id}" ${t.done ? 'checked' : ''}>${esc(t.name)}</label>`
      : `<span>${t.done ? '✓' : '○'}</span>${esc(t.name)}`}</li>`).join('')}</ul>
    ${editable ? `<div class="att"><input type="date" value="${todayStr()}" id="d-${s.id}">
      <button class="btn sm" data-att="${s.id}" data-p="1" type="button">Mark present</button>
      <button class="btn sm soft" data-att="${s.id}" data-p="0" type="button">Mark absent</button></div>` : ''}
    <div class="days">${s.att.slice(0, 12).map(a => `<span class="d ${a.present ? 'p' : 'a'}">${a.day.slice(5)} ${a.present ? 'P' : 'A'}</span>`).join('')}</div></div>`;
}

/* ---- classes + calendar ---- */
function sessRow(x, del) {
  const sub = x.cc_subjects?.name || '',
    top = x.cc_topics?.name || '',
    link = x.mode === 'online' ? safeLink(x.meeting_link) : '';
  return `<div class="ses"><div class="dt"><b>${x.day.slice(8)}</b><span>${new Date(x.day + 'T00:00').toLocaleDateString('en-IN', { month: 'short' })}</span></div>
    <div class="inf"><b>${esc(x.title || top || sub)}</b><p class="mute">${esc(sub)}${top ? ' · ' + esc(top) : ''} · ${fmtT(x.start_time)}${x.end_time ? ' – ' + fmtT(x.end_time) : ''} · ${x.mode === 'online' ? 'Online' : 'In person'}</p></div>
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
    cells += `<button class="cd ${has[k] ? 'has' : ''} ${k === calSel ? 'on' : ''}" data-day="${k}" type="button">${d}</button>`;
  }
  return `<div class="cal"><div class="calh"><button data-mv="-1" type="button">‹</button><b>${calM.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b><button data-mv="1" type="button">›</button></div>
    <div class="cw">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span>${d}</span>`).join('')}${cells}</div></div>`;
}

function calPage(sess) {
  const list = calSel ? sess.filter(x => x.day === calSel) : sess.filter(x => x.day >= todayStr());
  return `<h2>Class calendar</h2><div class="calwrap">${calHTML(sess)}<div><h3>${calSel ? fmtD(calSel) : 'Upcoming classes'}</h3>
    ${list.map(x => sessRow(x, false)).join('') || '<p class="mute">No classes scheduled.</p>'}</div></div>`;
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

/* ============================ 3) STUDENT VIEW ============================ */
let SUBS = [],
  SES = [],
  sView = 'subjects';

function renderStudent() {
  document.querySelectorAll('#sNav button').forEach(b => b.classList.toggle('on', b.dataset.v === sView));
  $('#sMain').innerHTML = sView === 'calendar' ? calPage(SES) :
    `<h2>My subjects</h2><div class="cards">${SUBS.map(s => { const { d, n, pct, pres } = stats(s);
      return `<button class="scard" data-s="${s.id}" type="button"><h3>${esc(s.name)}</h3><div class="bar"><i style="width:${pct}%"></i></div>
        <p class="mute">${d}/${n} topics done · Attendance ${pres}/${s.att.length}</p></button>`; }).join('') || '<p class="mute">No subjects yet.</p>'}</div><div id="sDetail"></div>`;
}
async function studentView() {
  show('vStudent');
  $('#sName').textContent = me.first_name + ' ' + me.last_name;
  $('#sMeta').textContent = `Grade ${me.grade} · ${me.board} · ${me.exam}`;
  $('#sAv').textContent = (me.first_name || '?')[0].toUpperCase();
  [SUBS, SES] = await Promise.all([studentData(me.id), loadSessions()]);
  sView = 'subjects';
  renderStudent();
}
$('#sNav').onclick = e => {
  const b = e.target.closest('[data-v]');
  if (b) {
    sView = b.dataset.v;
    renderStudent();
  }
};
$('#sMain').onclick = e => {
  if (calClick(e, renderStudent)) return;
  const c = e.target.closest('[data-s]');
  if (!c) return;
  document.querySelectorAll('.scard').forEach(x => x.classList.toggle('on', x === c));
  $('#sDetail').innerHTML = block(SUBS.find(s => s.id === c.dataset.s), false);
  $('#sDetail').scrollIntoView({
    behavior: 'smooth',
    block: 'start'
  });
};

/* ============================ 4) TEACHER VIEW ============================ */
let TSUB = [],
  TSTU = [],
  TSES = [],
  tView = 'students';

function renderTeacher() {
  document.querySelectorAll('#tNav button').forEach(b => b.classList.toggle('on', b.dataset.v === tView));
  if (tView === 'students') {
    $('#tMain').innerHTML = `<h2>Students</h2><div class="card"><div class="fld"><label for="tStu">Student</label><select id="tStu"><option value="">Select a student</option>
      ${TSTU.map(s => `<option value="${s.id}" ${s.id === curStu ? 'selected' : ''}>${esc(s.first_name + ' ' + s.last_name)} (${esc(s.username)}) · Grade ${esc(s.grade)}</option>`).join('')}</select></div></div><div id="tBody"></div>`;
    loadTeacherBody();
  } else {
    $('#tMain').innerHTML = `<h2>Add a class</h2><div class="card"><div class="grid">
      <div class="fld"><label for="xSub">Subject</label><select id="xSub">${TSUB.map(s => `<option value="${s.id}">${esc(s.name)} · Grade ${esc(s.grade || '')} ${esc(s.board || '')}</option>`).join('')}</select></div>
      <div class="fld"><label for="xTop">Topic</label><select id="xTop"></select></div>
      <div class="fld"><label for="xDay">Date</label><input type="date" id="xDay" value="${todayStr()}"></div>
      <div class="fld"><label for="xStart">Start time</label><input type="time" id="xStart"></div>
      <div class="fld"><label for="xEnd">End time</label><input type="time" id="xEnd"></div>
      <div class="fld"><label for="xMode">Mode</label><select id="xMode"><option value="online">Online</option><option value="offline">In person</option></select></div>
      <div class="fld full"><label for="xLink">Meeting link (for online classes)</label><input id="xLink" placeholder="https://meet.google.com/..."></div></div>
      <p class="err" id="xErr" role="alert"></p><button class="btn" id="xAdd" type="button">Add class</button></div>
      <h2 class="sec">Scheduled classes</h2>${TSES.map(x => sessRow(x, true)).join('') || '<p class="mute">No classes added yet.</p>'}`;
    fillTopics();
  }
}

function fillTopics() {
  const s = TSUB.find(x => x.id === $('#xSub').value);
  $('#xTop').innerHTML = '<option value="">Whole subject / revision</option>' +
    (s ? s.cc_topics.sort((a, b) => a.sort - b.sort).map(t => `<option value="${t.id}">${esc(t.name)}</option>`).join('') : '');
}
async function teacherView() {
  show('vTeacher');
  $('#tName').textContent = [me.first_name, me.last_name].filter(Boolean).join(' ') || me.username;
  const [st, sj, ses] = await Promise.all([
    sb.from('cc_profiles').select('id,first_name,last_name,username,grade').eq('role', 'student').order('first_name'),
    sb.from('cc_subjects').select('id,name,grade,board,cc_topics(id,name,sort)').eq('active', true).order('sort'), loadSessions()  ]);
  TSTU = st.data || [];
  TSUB = sj.data || [];
  TSES = ses;
  tView = 'students';
  renderTeacher();
}
async function loadTeacherBody() {
  if (!curStu) {
    $('#tBody').innerHTML = '';
    return;
  }
  const subs = await studentData(curStu);
  $('#tBody').innerHTML = subs.map(s => `<div>${block(s, true)}</div>`).join('') || '<p class="mute">This student has no subjects.</p>';
}
async function addSession() {
  const g = id => $('#' + id).value.trim(),
    err = m => {
      $('#xErr').textContent = m;
    };
  err('');
  const row = {
    subject_id: g('xSub'),
    topic_id: g('xTop') ? +g('xTop') : null,
    day: g('xDay'),
    start_time: g('xStart'),
    end_time: g('xEnd') || null,
    mode: g('xMode'),
    meeting_link: g('xLink') || null
  };
  if (!row.subject_id || !row.day || !row.start_time) return err('Choose subject, date and start time.');
  if (row.mode === 'online' && !safeLink(row.meeting_link)) return err('An online class needs a meeting link that starts with https://');
  if (row.mode === 'offline') row.meeting_link = null;
  const {
    error
  } = await sb.from('cc_sessions').insert(row);
  if (error) return err('Could not save the class. Please try again.');
  TSES = await loadSessions();
  renderTeacher();
}
$('#tNav').onclick = e => {
  const b = e.target.closest('[data-v]');
  if (b) {
    tView = b.dataset.v;
    renderTeacher();
  }
};
$('#tMain').addEventListener('change', async e => {
  const t = e.target;
  if (t.id === 'tStu') {
    curStu = t.value;
    return loadTeacherBody();
  }
  if (t.id === 'xSub') return fillTopics();
  if (!t.dataset.tid) return;
  const {
    error
  } = await sb.from('cc_enrolled_topics')
    .update({
      done: t.checked,
      done_at: t.checked ? new Date().toISOString() : null
    })
    .match({
      student_id: curStu,
      topic_id: +t.dataset.tid
    });
  if (error) {
    alert('Could not save. Please try again.');
    t.checked = !t.checked;
    return;
  }
  loadTeacherBody();
});
$('#tMain').addEventListener('click', async e => {
  const del = e.target.closest('[data-del]');
  if (del) {
    if (confirm('Delete this class?')) {
      await sb.from('cc_sessions').delete().eq('id', +del.dataset.del);
      TSES = await loadSessions();
      renderTeacher();
    }
    return;
  }
  if (e.target.id === 'xAdd') return addSession();
  const b = e.target.closest('[data-att]');
  if (!b) return;
  const sid = b.dataset.att,
    day = $('#d-' + sid).value;
  if (!day) return alert('Choose a date.');
  const {
    error
  } = await sb.from('cc_attendance')
    .upsert({
      student_id: curStu,
      subject_id: sid,
      day,
      present: b.dataset.p === '1'
    }, {
      onConflict: 'student_id,subject_id,day'
    });
  if (error) return alert('Could not save attendance.');
  loadTeacherBody();
});

/* ================================= START ================================= */
(async () => {

  updateBoardOptions();

  const { data: { session } } = await sb.auth.getSession();

  session ? enter() : show('vReg');

})();