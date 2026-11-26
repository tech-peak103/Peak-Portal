const S = { view: 'home', cal: new Date(), subject: null, sid: null };
const fD = d => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const fT = d => new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const fDT = d => d ? `${fD(d)}, ${fT(d)}` : 'Date to be announced';
const mon = d => new Date(d).toLocaleDateString('en-GB', { month: 'short' });
const empty = t => `<p class="empty">${t}</p>`;
const must = r => { if (r.error) throw r.error; return r.data };

(async () => {
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return location.href = 'login.html';
  const pr = await sb.from('profiles').select('*').eq('id', session.user.id).single();
  if (pr.error || !pr.data) return out();
  if (pr.data.role !== 'student') return location.href = pr.data.role === 'teacher' ? 'teacher.html' : 'staff.html';
  if (pr.data.payment_status !== 'paid') { await sb.auth.signOut(); return location.href = 'login.html?msg=pending' }
  S.p = pr.data; S.enr = must(await sb.from('enrollments').select('*').eq('student_id', S.p.id));
  if (!S.enr.length) return $('#main').innerHTML = empty('No course is linked to your account yet. Please contact support.');
  const q = new URLSearchParams(location.search).get('course');
  S.c = S.enr.find(e => e.course === q) || S.enr[0];
  await pick(S.c);
})().catch(e => $('#main').innerHTML = `<p class="err">${esc(e.message || 'Could not load your dashboard.')}</p>`);

async function out() { await sb.auth.signOut(); location.href = 'login.html' }
$('#out').onclick = out;
$$('#rail button').forEach(b => b.onclick = () => { S.view = b.dataset.v; S.subject = S.sid = null; draw() });

async function pick(e) {
  S.c = e; S.view = 'home'; S.subject = S.sid = null;
  const c = COURSES[e.course];
  $('#crumb').textContent = '/ ' + c.name; $('#wn').textContent = S.p.name; $('#wm').textContent = [e.board, e.grade].filter(Boolean).join(' · ') || c.name;
  $('#chips').innerHTML = S.enr.length > 1 ? S.enr.map(x => `<button class="${x.id === e.id ? 'on' : ''}" data-e="${x.id}">${COURSES[x.course].name}</button>`).join('') : '';
  $$('#chips button').forEach(b => b.onclick = () => pick(S.enr.find(x => x.id === b.dataset.e)));
  const [s, n, a, r] = [
    await sb.from('sessions').select('*').eq('course', e.course).order('session_date'),
    await sb.from('notices').select('*').or(`course.is.null,course.eq.${e.course}`).order('created_at', { ascending: false }),
    await sb.from('attendance').select('*'),
    await sb.from('monthly_reports').select('*').eq('course', e.course).order('month', { ascending: false })].map(must);
  Object.assign(S, { sessions: s, notices: n, att: a.filter(x => s.some(y => y.id === x.session_id)), reports: r });
  const ids = new Set(s.map(x => x.id));
  S.ws = must(await sb.from('worksheets').select('*').order('created_at')).filter(w => ids.has(w.session_id));
  S.subs = must(await sb.from('submissions').select('*').eq('student_id', S.p.id));
  draw();
}
function draw() {
  $$('#rail button').forEach(b => b.classList.toggle('on', b.dataset.v === S.view));
  $('#main').innerHTML = { home, sessions: sessionsV, resources, worksheets: worksheetsV, reports }[S.view]();
}
$('#main').onclick = e => {
  const t = e.target.closest('[data-cal],[data-subj],[data-sess],[data-back],[data-view],[data-wf]'); if (!t) return;
  if (t.dataset.cal) { S.cal = new Date(S.cal.getFullYear(), S.cal.getMonth() + +t.dataset.cal, 1) }
  else if (t.dataset.subj) S.subject = t.dataset.subj;
  else if (t.dataset.sess) { const s = S.sessions.find(x => x.id === t.dataset.sess); S.view = 'resources'; S.subject = s.subject; S.sid = s.id }
  else if (t.dataset.wf) S.wf = t.dataset.wf;
  else if (t.dataset.view) return viewFile(t.dataset.view, { title: t.dataset.t, mark: S.p.username + ' · ' + S.p.name });
  else if (t.dataset.back) { S.sid ? S.sid = null : S.subject = null }
  draw(); if (!t.dataset.cal) scrollTo(0, 0);
};

function calendar() {
  const m = S.cal, y = m.getFullYear(), mo = m.getMonth(), first = new Date(y, mo, 1).getDay(), days = new Date(y, mo + 1, 0).getDate(), now = new Date(), has = {};
  S.sessions.forEach(s => { if (!s.session_date) return; const d = new Date(s.session_date); if (d.getFullYear() === y && d.getMonth() === mo) (has[d.getDate()] = has[d.getDate()] || []).push(s) });
  let h = `<div class="calh"><button data-cal="-1" aria-label="Previous month">‹</button><b>${m.toLocaleString('en', { month: 'long', year: 'numeric' })}</b><button data-cal="1" aria-label="Next month">›</button></div><div class="cal">` + [...'SMTWTFS'].map(d => `<i class="dow">${d}</i>`).join('') + '<i></i>'.repeat(first);
  for (let d = 1; d <= days; d++) { const x = has[d], t = now.getFullYear() === y && now.getMonth() === mo && now.getDate() === d;
    h += x ? `<i class="has ${t ? 'today' : ''}" data-sess="${x[0].id}" title="${esc(x.map(s => s.subject + ': ' + s.title).join('\n'))}">${d}</i>` : `<i class="${t ? 'today' : ''}">${d}</i>` }
  return h + '</div><p class="mute" style="font-size:12px;margin-top:10px">Highlighted dates have classes. Tap a date to open it.</p>';
}
function attStats() {
  const p = S.att.filter(a => a.status === 'present').length, n = S.att.length;
  return { p, n, pct: n ? Math.round(p / n * 100) : null };
}
function attBlock() {
  const a = attStats(); if (a.pct === null) return empty('Attendance has not been marked yet.');
  return `<div class="big">${a.pct}%</div><p>${a.p} present out of ${a.n} marked classes</p><div class="bar"><i style="width:${a.pct}%"></i></div>`;
}
const monthName = m => new Date(m + '-01').toLocaleDateString('en-GB', { month: 'long', year: 'numeric' });
function repBlock() {
  const r = S.reports[0]; if (!r) return empty('Your monthly report will appear here.');
  return `<p class="mute">${monthName(r.month)}</p>${r.score != null ? `<div class="big">${r.score}%</div>` : ''}<p>${esc(r.remarks || '')}</p>`;
}
function upcoming() {
  const up = S.sessions.filter(s => s.session_date && new Date(s.session_date) >= Date.now() - 36e5).slice(0, 5);
  return up.map(s => `<div class="item"><div class="date"><b>${new Date(s.session_date).getDate()}</b>${mon(s.session_date)}</div><div><b>${esc(s.subject)}</b><p>${esc(s.title)}</p><small>${fD(s.session_date)}, ${fT(s.session_date)}</small></div>${s.class_link ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(url(s.class_link))}">Join</a>` : ''}</div>`).join('') || empty('No upcoming classes right now.');
}
const noticeList = n => n.map(x => `<div class="item"><div><b>${esc(x.title)}</b><p>${esc(x.body || '')}</p><small>${fD(x.created_at)}</small></div></div>`).join('') || empty('No notices yet.');

function home() {
  const syl = S.c.subjects.map(sub => { const all = S.sessions.filter(s => s.subject === sub), done = all.filter(s => s.session_date && new Date(s.session_date) < Date.now()).length;
    return `<div class="sub"><span>${esc(sub)}</span><span>${done} / ${all.length} sessions</span></div><div class="bar"><i style="width:${all.length ? done / all.length * 100 : 0}%"></i></div>` }).join('');
  return `<h2>Welcome, ${esc(S.p.name.split(' ')[0])}</h2>
  <div class="grid2"><section class="card"><h3>Upcoming classes</h3>${upcoming()}</section><section class="card"><h3>New notices</h3>${noticeList(S.notices.slice(0, 4))}</section></div>
  <div class="grid2"><section class="card"><h3>Class calendar</h3>${calendar()}</section><section class="card"><h3>Syllabus</h3>${syl}</section></div>
  <div class="grid2"><section class="card"><h3>Worksheets and homework</h3>${pendingWs()}</section><section class="card"><h3>Monthly report</h3>${repBlock()}</section><section class="card"><h3>Attendance report</h3>${attBlock()}</section></div>`;
}
function sessionsV() {
  const y = S.cal.getFullYear(), mo = S.cal.getMonth(), list = S.sessions.filter(s => s.session_date && new Date(s.session_date).getMonth() === mo && new Date(s.session_date).getFullYear() === y);
  return `<h2>Sessions</h2><div class="grid2"><section class="card">${calendar()}</section><section class="card"><h3>Classes this month</h3>${list.map(s => `<div class="item"><div class="date"><b>${new Date(s.session_date).getDate()}</b>${mon(s.session_date)}</div><div><b>${esc(s.subject)}</b><p>${esc(s.title)}</p><small>${fT(s.session_date)}</small></div><button class="btn soft sm" data-sess="${s.id}">Open</button></div>`).join('') || empty('No classes this month.')}</section></div>`;
}
function resources() {
  if (!S.subject) return `<h2>Resources</h2><div class="tiles">${S.c.subjects.map(s => `<button class="tile" data-subj="${esc(s)}">${esc(s)}<small>${S.sessions.filter(x => x.subject === s).length} sessions</small></button>`).join('')}</div>`;
  if (!S.sid) { const l = S.sessions.filter(s => s.subject === S.subject).sort((a, b) => (a.session_no || 0) - (b.session_no || 0));
    return `<button class="back" data-back>← All subjects</button><h2>${esc(S.subject)}</h2><section class="card">${l.map(s => `<div class="item"><div class="date"><b>${s.session_no ?? '-'}</b>No.</div><div><b>${esc(s.title)}</b><small>${fDT(s.session_date)}</small></div><button class="btn soft sm" data-sess="${s.id}">Open</button></div>`).join('') || empty('Sessions will be added soon.')}</section>` }
  const s = S.sessions.find(x => x.id === S.sid), link = (u, t) => u ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(url(u))}">${t}</a> ` : '', nu = '<p class="empty">Not uploaded yet.</p>';
  const ws = S.ws.filter(w => w.session_id === s.id);
  return `<button class="back" data-back>← ${esc(S.subject)}</button><h2>Session ${s.session_no ?? ''}: ${esc(s.title)}</h2><p class="mute" style="margin:-8px 0 16px">${fDT(s.session_date)}</p>
  <div class="grid2"><section class="card"><h3>Class</h3>${link(s.class_link, 'Join class')}${link(s.recording_url, 'Watch recording')}${s.class_link || s.recording_url ? '' : nu}</section>
  <section class="card"><h3>Notes</h3>${s.notes_text ? `<p style="white-space:pre-wrap;margin-bottom:10px">${esc(s.notes_text)}</p>` : ''}${s.notes_path ? vb(s.notes_path, 'View notes') : ''}${link(s.notes_url, 'Open notes link')}${s.notes_text || s.notes_path || s.notes_url ? '' : nu}</section></div>
  <h3 style="margin:6px 0 12px">Worksheets and homework</h3>${ws.map(wsCard).join('') || `<section class="card">${nu}</section>`}`;
}
const vb = (p, t, c) => `<button class="btn sm ${c || ''}" data-view="${esc(p)}" data-t="${esc(t)}">${t}</button> `;
function wsCard(w) {
  const u = S.subs.find(x => x.worksheet_id === w.id), late = w.due_date && !u && new Date(w.due_date + 'T23:59:59') < new Date();
  const st = !u ? ['Not submitted', late ? 'o' : ''] : u.status === 'checked' ? ['Checked', 'g'] : ['Submitted, waiting for check', 'o'];
  return `<section class="card" style="margin-bottom:14px"><div class="pad"><div><b>${esc(w.title)}</b> <span class="tag">${w.kind}</span><br><small>${w.due_date ? 'Due ' + fD(w.due_date + 'T12:00:00') : 'No due date'}</small></div><span class="tag ${st[1]}">${st[0]}</span></div>
  <p class="mute" style="font-size:12px;margin-bottom:10px">Solve it, then upload your work (PDF or photo, max 10 MB). The worksheet is view-only and cannot be downloaded.</p>
  ${vb(w.file_path, 'View worksheet')}${!u || u.status !== 'checked' ? `<label class="btn sm soft" style="cursor:pointer">${u ? 'Replace my upload' : 'Upload my work'}<input type="file" hidden data-up="${w.id}" accept="application/pdf,image/*"></label> ` : ''}
  ${u ? vb(u.file_path, 'View my submission', 'soft') : ''}${u && u.checked_path ? vb(u.checked_path, 'View checked work', 'dark') : ''}
  ${u && u.status === 'checked' ? `<p style="margin-top:10px"><b>Marks:</b> ${esc(u.marks || '-')}</p><p>${esc(u.feedback || '')}</p>` : ''}</section>`;
}
function pendingWs() {
  const l = S.ws.filter(w => !S.subs.some(u => u.worksheet_id === w.id));
  return l.slice(0, 5).map(w => { const s = S.sessions.find(x => x.id === w.session_id); return `<div class="item"><div><b>${esc(w.title)}</b><p>${esc(s ? s.subject : '')}</p><small>${w.due_date ? 'Due ' + fD(w.due_date + 'T12:00:00') : ''}</small></div><button class="btn soft sm" data-sess="${w.session_id}">Open</button></div>` }).join('') || empty('Nothing pending.');
}
$('#main').onchange = async e => {
  const i = e.target; if (!i.dataset.up || !i.files[0]) return; const f = i.files[0];
  if (f.size > 10 * 1024 * 1024) return toast('File is too large (max 10 MB).');
  if (!/^(application\/pdf|image\/)/.test(f.type)) return toast('Please upload a PDF or an image.');
  try {
    const path = `submissions/${i.dataset.up}/${S.p.id}/${Date.now()}-${f.name.replace(/[^\w.-]/g, '_')}`;
    must(await sb.storage.from('files').upload(path, f, { contentType: f.type }));
    must(await sb.from('submissions').upsert({ worksheet_id: i.dataset.up, student_id: S.p.id, file_path: path, status: 'submitted', submitted_at: new Date().toISOString(), checked_path: null, marks: null, feedback: null, checked_at: null }, { onConflict: 'worksheet_id,student_id' }));
    S.subs = must(await sb.from('submissions').select('*').eq('student_id', S.p.id)); toast('Uploaded. Your teacher will check it.'); draw();
  } catch (err) { toast(err.message || 'Upload failed') }
};
function reports() {
  const subj = id => S.sessions.find(s => s.id === id), rows = S.att.map(a => ({ a, s: subj(a.session_id) })).filter(x => x.s).sort((x, y) => new Date(y.s.session_date) - new Date(x.s.session_date));
  return `<h2>Reports</h2><div class="grid2"><section class="card"><h3>Monthly report</h3>${S.reports.length ? `<div class="scroll"><table><tr><th>Month</th><th>Score</th><th>Remarks</th></tr>${S.reports.map(r => `<tr><td>${monthName(r.month)}</td><td>${r.score ?? '-'}${r.score != null ? '%' : ''}</td><td>${esc(r.remarks || '')}</td></tr>`).join('')}</table></div>` : empty('No monthly report yet.')}</section>
  <section class="card"><h3>Attendance report</h3>${attBlock()}${rows.length ? `<div class="scroll" style="margin-top:12px"><table><tr><th>Date</th><th>Class</th><th>Status</th></tr>${rows.map(({ a, s }) => `<tr><td>${fD(s.session_date)}</td><td>${esc(s.subject)}: ${esc(s.title)}</td><td><span class="tag ${a.status === 'present' ? 'g' : 'o'}">${a.status}</span></td></tr>`).join('')}</table></div>` : ''}</section></div>
  <section class="card"><h3>News and notices</h3>${noticeList(S.notices)}</section>`;
}

function worksheetsV() {
  const f = S.wf || 'all', st = w => { const u = S.subs.find(x => x.worksheet_id === w.id); return !u ? 'todo' : u.status === 'checked' ? 'checked' : 'submitted' };
  const n = k => k === 'all' ? S.ws.length : S.ws.filter(w => st(w) === k).length;
  const list = S.ws.filter(w => f === 'all' || st(w) === f).sort((a, b) => (a.due_date || '9999').localeCompare(b.due_date || '9999'));
  const tabs = [['all', 'All'], ['todo', 'To do'], ['submitted', 'Waiting for check'], ['checked', 'Checked']].map(([k, t]) => `<button class="${k === f ? 'on' : ''}" data-wf="${k}">${t} (${n(k)})</button>`).join('');
  return `<h2>My worksheets</h2><div class="tabs">${tabs}</div>` + (list.map(w => { const s = S.sessions.find(x => x.id === w.session_id);
    return `<div><button class="back" data-sess="${w.session_id}" style="margin-bottom:6px">${esc(s ? s.subject + ' · Session ' + (s.session_no ?? '') + ': ' + s.title : 'Open session')} →</button>${wsCard(w)}</div>` }).join('') || `<section class="card"><p class="empty">${S.ws.length ? 'Nothing in this list.' : 'No worksheets have been uploaded yet.'}</p></section>`);
}