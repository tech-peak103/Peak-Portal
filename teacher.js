// TEACHER dashboard: each teacher sees only the classes the admin assigned to them (enforced by Supabase security rules)
const T = { view: 'home', f: null, cal: new Date(), asg: [], sessions: [], pending: 0 }, A = { f: null };
const must = r => { if (r.error) throw r.error; return r.data };
const opts = (arr, sel) => arr.map(([v, t]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
const f = (id, l, type = 'text', x = '') => `<div><label for="${id}">${l}</label><input id="${id}" type="${type}" ${x}></div>`;
const val = id => $('#' + id).value.trim() || null;
const fdt = d => new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const fD = d => new Date(d).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), fT = d => new Date(d).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
const save = async (q, msg) => { const r = await q; if (r.error) return toast(r.error.message); toast(msg); draw() };
const label = a => `${COURSES[a.course].name} · ${[a.board, a.grade].filter(Boolean).join(' ') || 'All'} · ${a.subject}`;
const inA = (s, a) => s.course === a.course && s.subject === a.subject && (!a.board || a.board === s.board) && (!a.grade || a.grade === s.grade);
const matchE = (e, a) => e.course === a.course && e.subjects.includes(a.subject) && (!a.board || a.board === e.board) && (!a.grade || a.grade === e.grade);
const inScope = s => !T.viewAs || T.asg.some(a => inA(s, a));
const stuScope = p => !T.viewAs || p.enrollments.some(e => T.asg.some(a => matchE(e, a)));
const mine = () => T.f === null ? T.sessions : T.sessions.filter(s => inA(s, T.asg[T.f]));
const myCourseOpts = () => opts([...new Set(T.asg.map(a => a.course))].map(c => [c, COURSES[c].name]));
const RAIL = [['home', '🏠', 'Home'], ['classes', '📅', 'Classes'], ['worksheets', '📤', 'Upload'], ['check', '✅', 'Check work'], ['students', '👥', 'Students'], ['attendance', '📝', 'Attendance'], ['reports', '📊', 'Reports'], ['notices', '📢', 'Notices']];

(async () => {
  const { data: { session } } = await sb.auth.getSession(); if (!session) return location.href = 'login.html';
  const me = must(await sb.from('profiles').select('*').eq('id', session.user.id).single()); let p = me;
  if (me.role === 'admin') {   // admin can open any teacher's dashboard: teacher.html?as=<teacher id>
    const as = new URLSearchParams(location.search).get('as'); if (!as) return location.href = 'staff.html';
    p = must(await sb.from('profiles').select('*').eq('id', as).single()); T.viewAs = true;
    $('#crumb').textContent = '/ Teacher view (admin)'; $('#out').textContent = '← Back to admin'; $('#out').onclick = () => location.href = 'staff.html';
  } else if (me.role !== 'teacher') return location.href = 'dashboard.html';
  T.p = p; $('#wn').textContent = p.name; $('#wm').textContent = 'Teacher · ' + p.username;
  T.asg = must(await sb.from('teacher_assignments').select('*').eq('teacher_id', p.id));
  if (!T.asg.length) return $('#main').innerHTML = '<div class="card"><h3>No classes assigned yet</h3><p class="mute">Please ask the admin to assign your courses, grades and subjects. They will appear here.</p></div>';
  $('#rail').innerHTML = RAIL.map(([k, i, t]) => `<button data-v="${k}"><i>${i}</i>${t}<span class="badge" id="b-${k}" hidden></span></button>`).join('');
  $$('#rail button').forEach(b => b.onclick = () => { T.view = b.dataset.v; render() });
  $('#chips').innerHTML = [['', 'All my classes'], ...T.asg.map((a, i) => [String(i), label(a)])].map(([i, t]) => `<button data-i="${i}">${esc(t)}</button>`).join('');
  $$('#chips button').forEach(b => b.onclick = () => { T.f = b.dataset.i === '' ? null : +b.dataset.i; render() });
  await draw();
})().catch(e => $('#main').innerHTML = `<p class="err">${esc(e.message)}</p>`);
$('#out').onclick = async () => { await sb.auth.signOut(); location.href = 'login.html' };
async function load() {
  T.sessions = must(await sb.from('sessions').select('*').order('session_date', { ascending: false })).filter(inScope);
T.pending = must(await sb.from('submissions').select('id, worksheets(course,board,grade,subject)').eq('status', 'submitted')).filter(r => inScope(r.worksheets)).length;}
async function draw() { await load(); render() }
function render() {
  $$('#rail button').forEach(b => b.classList.toggle('on', b.dataset.v === T.view));
  $$('#chips button').forEach(b => b.classList.toggle('on', (b.dataset.i === '' ? null : +b.dataset.i) === T.f));
  const bc = $('#b-check'); bc.textContent = T.pending; bc.hidden = !T.pending;
  Promise.resolve().then(() => VIEWS[T.view]()).catch(e => $('#main').innerHTML = `<p class="err">${esc(e.message)}</p>`);
}
$('#main').onclick = e => {
  const t = e.target.closest('[data-cal],[data-go],[data-sed],[data-sdel]'); if (!t) return;
  if (t.dataset.cal) { T.cal = new Date(T.cal.getFullYear(), T.cal.getMonth() + +t.dataset.cal, 1); render() }
  else if (t.dataset.go) { T.view = t.dataset.go; render() }
  else if (t.dataset.sed) editSession(T.sessions.find(s => s.id === t.dataset.sed));
  else if (t.dataset.sdel && confirm('Delete this class and its worksheets?')) save(sb.from('sessions').delete().eq('id', t.dataset.sdel), 'Deleted');
};
function cal() {
  const m = T.cal, y = m.getFullYear(), mo = m.getMonth(), first = new Date(y, mo, 1).getDay(), days = new Date(y, mo + 1, 0).getDate(), now = new Date(), has = {};
  mine().forEach(s => { if (!s.session_date) return; const d = new Date(s.session_date); if (d.getFullYear() === y && d.getMonth() === mo) (has[d.getDate()] = has[d.getDate()] || []).push(s) });
  let h = `<div class="calh"><button data-cal="-1" aria-label="Previous month">‹</button><b>${m.toLocaleString('en', { month: 'long', year: 'numeric' })}</b><button data-cal="1" aria-label="Next month">›</button></div><div class="cal">` + [...'SMTWTFS'].map(d => `<i class="dow">${d}</i>`).join('') + '<i></i>'.repeat(first);
  for (let d = 1; d <= days; d++) { const x = has[d], t = now.getFullYear() === y && now.getMonth() === mo && now.getDate() === d; h += `<i class="${x ? 'has' : ''} ${t ? 'today' : ''}" ${x ? `title="${esc(x.map(s => s.subject + ': ' + s.title).join(', '))}"` : ''}>${d}</i>` }
  return h + '</div>';
}
function editSession(s) {
  const loc = s.session_date ? new Date(new Date(s.session_date) - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : '';
  const m = modal(`<h3>Edit class</h3>${f('et', 'Title', 'text', `value="${esc(s.title)}"`)}${f('ed', 'Date and time', 'datetime-local', `value="${loc}"`)}${f('el', 'Class link', 'text', `value="${esc(s.class_link || '')}"`)}${f('er', 'Recording link', 'text', `value="${esc(s.recording_url || '')}"`)}<label for="ex">Notes (text)</label><textarea id="ex" rows="3">${esc(s.notes_text || '')}</textarea><div class="two" style="margin-top:12px"><button class="btn soft" id="ec">Cancel</button><button class="btn" id="es">Save</button></div>`);
  m.querySelector('#ec').onclick = () => m.remove();
  m.querySelector('#es').onclick = async () => { const d = val('ed');
    const r = await sb.from('sessions').update({ title: val('et'), session_date: d ? new Date(d).toISOString() : null, class_link: val('el'), recording_url: val('er'), notes_text: val('ex') }).eq('id', s.id);
    if (r.error) return toast(r.error.message); m.remove(); toast('Saved'); draw() };
}

const VIEWS = {
  async home() {
    const n = Date.now(), l = mine(), up = l.filter(s => s.session_date && new Date(s.session_date) >= n - 36e5).sort((a, b) => new Date(a.session_date) - new Date(b.session_date)).slice(0, 5);
    const week = l.filter(s => s.session_date && new Date(s.session_date) >= n && new Date(s.session_date) < n + 7 * 864e5).length;
const sub = must(await sb.from('submissions').select('*, profiles(name), worksheets(title,module,course,board,grade,subject)').eq('status', 'submitted').order('submitted_at').limit(20)).filter(r => inScope(r.worksheets)).slice(0, 5);    const stu = must(await sb.from('profiles').select('id,enrollments(course,board,grade,subjects)').eq('role', 'student').eq('payment_status', 'paid')).filter(stuScope).length;
    $('#main').innerHTML = `<h2>Welcome, ${esc(T.p.name)}</h2><div class="stats">${[[T.asg.length, 'Class groups'], [week, 'Classes this week'], [T.pending, 'Work to check'], [stu, 'Students']].map(x => `<div class="card"><b>${x[0]}</b><span class="mute">${x[1]}</span></div>`).join('')}</div>
    <div class="grid2"><section class="card"><h3>Upcoming classes</h3>${up.map(s => `<div class="item"><div class="date"><b>${new Date(s.session_date).getDate()}</b>${new Date(s.session_date).toLocaleDateString('en-GB', { month: 'short' })}</div><div><b>${esc(s.subject)}</b><p>${esc(s.title)}</p><small>${fD(s.session_date)}, ${fT(s.session_date)}</small></div>${s.class_link ? `<a class="btn sm" target="_blank" rel="noopener" href="${esc(url(s.class_link))}">Start class</a>` : ''}</div>`).join('') || '<p class="empty">No upcoming classes. Add one in Classes.</p>'}</section>
    <section class="card"><h3>Waiting for your check</h3>${sub.map(r => `<div class="item"><div><b>${esc(r.profiles.name)}</b><p>${esc(r.worksheets.title)}</p><small>${fdt(r.submitted_at)}</small></div><button class="btn sm" data-go="check">Review</button></div>`).join('') || '<p class="empty">All caught up.</p>'}</section></div>
    <section class="card"><h3>Quick actions</h3><button class="btn" data-go="classes">+ Add a class</button> <button class="btn soft" data-go="worksheets">Upload worksheet</button> <button class="btn soft" data-go="notices">Post a notice</button></section>`;
  },
  async classes() {
    const l = mine();
    $('#main').innerHTML = `<h2>Classes</h2><div class="grid2"><form class="card" id="sf"><h3>Add a class</h3><label for="sa">For</label><select id="sa">${opts(T.asg.map((a, i) => [String(i), label(a)]), T.f === null ? '0' : String(T.f))}</select>
    <div class="formgrid">${f('sn', 'Session no.', 'number', 'min="1"')}${f('st', 'Title', 'text', 'required')}${f('sd', 'Date and time', 'datetime-local', 'required')}${f('sl', 'Class link')}</div>
    <label for="sx">Notes (text)</label><textarea id="sx" rows="2"></textarea><label for="sfile">Notes PDF (view-only for students)</label><input id="sfile" type="file" accept="application/pdf"><button class="btn" style="margin-top:12px">Add class</button></form>
    <section class="card">${cal()}</section></div>
    <section class="card"><h3>My classes (${l.length})</h3><div class="scroll"><table><tr><th>Date</th><th>For</th><th>Title</th><th></th></tr>${l.map(s => `<tr><td>${s.session_date ? fdt(s.session_date) : '-'}</td><td><small>${esc(s.subject)}<br>${[s.board, s.grade].filter(Boolean).join(' ')}</small></td><td>${s.session_no || ''} ${esc(s.title)}${s.notes_path ? ' 📎' : ''}</td><td><button class="btn soft sm" data-sed="${s.id}">Edit</button> <button class="lnk" data-sdel="${s.id}">Delete</button></td></tr>`).join('') || '<tr><td colspan="4" class="empty">No classes yet.</td></tr>'}</table></div></section>`;
    $('#sf').onsubmit = async e => { e.preventDefault(); const a = T.asg[+$('#sa').value], fl = $('#sfile').files[0]; if (fl && fl.size > 15e6) return toast('File too large (max 15 MB).');
      try { const r = must(await sb.from('sessions').insert({ course: a.course, board: a.board, grade: a.grade, subject: a.subject, session_no: val('sn'), title: val('st'), session_date: new Date($('#sd').value).toISOString(), class_link: val('sl'), notes_text: val('sx') }).select().single());
        if (fl) { const p = `notes/${r.id}/${Date.now()}-${safe(fl.name)}`; await up(p, fl); must(await sb.from('sessions').update({ notes_path: p }).eq('id', r.id)) }
        toast('Class added. Students can see it now.'); draw() } catch (x) { toast(x.message) } };
  },
  async students() {
    let st = must(await sb.from('profiles').select('id,name,username,enrollments(course,board,grade,subjects)').eq('role', 'student').eq('payment_status', 'paid').order('name'));
    const rows = st.flatMap(s => s.enrollments.filter(e => T.asg.some((a, i) => (T.f === null || T.f === i) && e.course === a.course && e.subjects.includes(a.subject) && (!a.board || a.board === e.board) && (!a.grade || a.grade === e.grade)))
      .map(e => ({ s, e })));
    $('#main').innerHTML = `<h2>My students (${rows.length})</h2><section class="card"><div class="scroll"><table><tr><th>Student</th><th>Course</th><th>Board / Grade</th><th>Subjects</th></tr>${rows.map(({ s, e }) => `<tr><td><b>${esc(s.name)}</b><br><small>${esc(s.username)}</small></td><td>${COURSES[e.course].name}</td><td>${esc([e.board, e.grade].filter(Boolean).join(' · '))}</td><td>${esc(e.subjects.join(', '))}</td></tr>`).join('') || '<tr><td colspan="4" class="empty">No students yet.</td></tr>'}</table></div></section>`;
  },
  async check() {
    const st = A.f || 'submitted';
    let q = sb.from('submissions').select('*, profiles(name,username), worksheets(title,kind,module,course,board,grade,subject)').order('submitted_at', { ascending: false }).limit(100);
if (st !== 'all') q = q.eq('status', st); const rows = must(await q).filter(r => inScope(r.worksheets));
    $('#main').innerHTML = `<section class="card"><div class="pad"><h3>Student submissions</h3><select id="cf" style="width:auto"><option value="submitted">To check</option><option value="checked">Checked</option><option value="all">All</option></select></div><div class="scroll"><table><tr><th>Student</th><th>Worksheet</th><th>Submitted</th><th>Status</th><th></th></tr>${rows.map(r => `<tr><td><b>${esc(r.profiles.name)}</b><br><small>${esc(r.profiles.username)}</small></td><td>${esc(r.worksheets.title)}<br><small>${esc(r.worksheets.module || '')} · ${COURSES[r.worksheets.course].name} · ${esc(r.worksheets.subject)}</small></td><td>${fdt(r.submitted_at)}</td><td><span class="tag ${r.status === 'checked' ? 'g' : 'o'}">${r.status === 'checked' ? 'Checked' : 'To check'}</span></td><td><button class="btn sm" data-rv="${r.id}">${r.status === 'checked' ? 'Edit' : 'Review'}</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Nothing here.</td></tr>'}</table></div></section>`;
    $('#cf').value = st; $('#cf').onchange = () => { A.f = $('#cf').value; draw() };
    $$('[data-rv]').forEach(b => b.onclick = () => review(rows.find(r => r.id === b.dataset.rv)));
  }, 
   async worksheets() {
  const [w, u] = [
    must(await sb.from('worksheets').select('*').order('module').order('created_at', { ascending: false })).filter(inScope),
    must(await sb.from('submissions').select('worksheet_id,status'))
  ];
  const mods = [...new Set(w.map(x => x.module).filter(Boolean))];
  $('#main').innerHTML = `<form class="card" id="wf"><h3>Upload worksheet / homework</h3><div class="formgrid">
    <div><label for="ws">Class</label><select id="ws">${opts(T.asg.map((a, i) => [String(i), label(a)]), T.f === null ? '0' : String(T.f))}</select></div>
${f('wmod', 'Module name', 'text', 'required list="modl" placeholder="e.g. Module 1: Demand & Supply"')}    <datalist id="modl">${mods.map(m => `<option value="${esc(m)}">`).join('')}</datalist>
    <div><label for="wk">Type</label><select id="wk"><option value="worksheet">Worksheet</option><option value="homework">Homework</option></select></div>
    ${f('wt', 'Title', 'text', 'required')}${f('wd', 'Due date', 'date')}
    <div><label for="wfile">PDF file</label><input id="wfile" type="file" accept="application/pdf" required></div></div>
    <p class="mute" style="font-size:12px;margin-top:8px">Students can only view this file inside the portal. There is no download button for them.</p><button class="btn" style="margin-top:12px">Upload</button></form>
  <section class="card" style="margin-top:16px"><h3>Uploaded worksheets</h3><div class="scroll"><table><tr><th>Module</th><th>Title</th><th>Class</th><th>Due</th><th>Submitted</th><th></th></tr>${w.map(x => { const mine = u.filter(y => y.worksheet_id === x.id); return `<tr><td><b>${esc(x.module || '-')}</b></td><td>${esc(x.title)} <span class="tag">${x.kind}</span></td><td>${COURSES[x.course].name}<br><small>${esc(x.subject)} · ${esc([x.board, x.grade].filter(Boolean).join(' '))}</small></td><td>${x.due_date || '-'}</td><td>${mine.length} (${mine.filter(y => y.status === 'checked').length} checked)</td><td><button class="btn soft sm" data-vf="${x.id}">View</button> <button class="lnk" data-dl="${x.id}">Delete</button></td></tr>` }).join('') || '<tr><td colspan="6" class="empty">No worksheets yet.</td></tr>'}</table></div></section>`;
  $('#wf').onsubmit = async e => { e.preventDefault(); const fl = $('#wfile').files[0], a = T.asg[+$('#ws').value];
    if (!fl) return toast('Choose a PDF.'); if (fl.size > 15e6) return toast('File too large (max 15 MB).');
    try { const path = `worksheets/${a.course}/${Date.now()}-${safe(fl.name)}`; await up(path, fl);
const r = await sb.from('worksheets').insert({ course: a.course, board: a.board, grade: a.grade, subject: a.subject, module: val('wmod'), kind: $('#wk').value, title: val('wt'), due_date: val('wd'), file_path: path });      if (r.error) { await sb.storage.from('files').remove([path]); throw r.error } toast('Uploaded'); draw() } catch (x) { toast(x.message) } };
  $$('[data-vf]').forEach(b => b.onclick = () => { const x = w.find(y => y.id === b.dataset.vf); viewFile(x.file_path, { title: x.title, download: true }) });
  $$('[data-dl]').forEach(b => b.onclick = async () => { if (!confirm('Delete this worksheet and all its submissions?')) return; const x = w.find(y => y.id === b.dataset.dl); await sb.storage.from('files').remove([x.file_path]); save(sb.from('worksheets').delete().eq('id', x.id), 'Deleted') });
},
   async notices() {
    const n = must(await sb.from('notices').select('*').order('created_at', { ascending: false }).limit(30)).filter(x => !T.viewAs || !x.course || T.asg.some(a => a.course === x.course));
    $('#main').innerHTML = `<div class="grid2"><form class="card" id="nf"><h3>Post a notice</h3><label for="nc">Show to</label><select id="nc">${myCourseOpts()}</select>${f('nt', 'Title', 'text', 'required')}<label for="nb">Message</label><textarea id="nb" rows="4"></textarea><button class="btn" style="margin-top:12px">Post notice</button></form>
    <section class="card"><h3>Recent notices</h3>${n.map(x => `<div class="item"><div><b>${esc(x.title)}</b><p>${esc(x.body || '')}</p><small>${x.course ? COURSES[x.course].name : 'All courses'} · ${fdt(x.created_at)}</small></div><button class="lnk" data-del="${x.id}">Delete</button></div>`).join('') || '<p class="empty">None yet.</p>'}</section></div>`;
    $('#nf').onsubmit = e => { e.preventDefault(); save(sb.from('notices').insert({ course: val('nc'), title: val('nt'), body: val('nb') }), 'Notice posted') };
    $$('[data-del]').forEach(b => b.onclick = () => confirm('Delete this notice?') && save(sb.from('notices').delete().eq('id', b.dataset.del), 'Deleted'));
  },  async attendance() {
    const [s, st] = [must(await sb.from('sessions').select('*').order('session_date', { ascending: false }).limit(60)).filter(inScope), must(await sb.from('profiles').select('id,name,username,enrollments(course,board,grade,subjects)').eq('role', 'student').eq('payment_status', 'paid'))];
    $('#main').innerHTML = `<section class="card"><h3>Mark attendance</h3><label for="as">Session</label><select id="as"><option value="">Select a session</option>${opts(s.map(x => [x.id, `${x.session_date ? new Date(x.session_date).toLocaleDateString('en-GB') : ''} · ${COURSES[x.course].name} · ${x.subject} · ${x.title}`]))}</select><div id="al"></div></section>`;
    $('#as').onchange = async () => {
      const x = s.find(y => y.id === $('#as').value); if (!x) return $('#al').innerHTML = '';
      const list = st.filter(p => p.enrollments.some(e => e.course === x.course && e.subjects.includes(x.subject) && (!x.board || x.board === e.board) && (!x.grade || x.grade === e.grade)));
      const cur = Object.fromEntries(must(await sb.from('attendance').select('*').eq('session_id', x.id)).map(a => [a.student_id, a.status]));
      $('#al').innerHTML = list.length ? `<table style="margin-top:12px">${list.map(p => `<tr><td><b>${esc(p.name)}</b> <small>${esc(p.username)}</small></td><td><select data-p="${p.id}"><option value="">Not marked</option><option value="present" ${cur[p.id] === 'present' ? 'selected' : ''}>Present</option><option value="absent" ${cur[p.id] === 'absent' ? 'selected' : ''}>Absent</option></select></td></tr>`).join('')}</table><button class="btn" id="asv" style="margin-top:12px">Save attendance</button>` : '<p class="empty">No paid students are enrolled for this session.</p>';
      const b = $('#asv'); if (b) b.onclick = async () => {
        const rows = $$('[data-p]').filter(e => e.value).map(e => ({ session_id: x.id, student_id: e.dataset.p, status: e.value }));
        const r = await sb.from('attendance').upsert(rows); toast(r.error ? r.error.message : 'Attendance saved') };
    };
  },  async reports() {
    const st = must(await sb.from('profiles').select('id,name,username,enrollments(course,board,grade,subjects)').eq('role', 'student').order('name')).filter(stuScope);
    $('#main').innerHTML = `<form class="card" id="rf" style="max-width:560px"><h3>Monthly report</h3><label for="rs">Student</label><select id="rs">${opts(st.map(p => [p.id, `${p.name} (${p.username})`]))}</select>
    <label for="rc">Course</label><select id="rc"></select>${f('rm', 'Month', 'month', 'required')}${f('rsc', 'Score (%)', 'number', 'min="0" max="100"')}<label for="rr">Remarks</label><textarea id="rr" rows="3"></textarea><button class="btn" style="margin-top:12px">Save report</button></form>`;
    const fill = () => { const p = st.find(x => x.id === $('#rs').value); $('#rc').innerHTML = p ? opts(p.enrollments.map(e => [e.course, COURSES[e.course].name])) : '' };
    $('#rs').onchange = fill; fill();
    $('#rf').onsubmit = async e => { e.preventDefault(); const r = await sb.from('monthly_reports').upsert({ student_id: $('#rs').value, course: $('#rc').value, month: $('#rm').value, score: val('rsc'), remarks: val('rr') }, { onConflict: 'student_id,course,month' }); toast(r.error ? r.error.message : 'Report saved') };
  },};

function safe(n) { return n.replace(/[^\w.-]/g, '_') }
async function up(p, f) { const r = await sb.storage.from('files').upload(p, f, { contentType: f.type || 'application/octet-stream' }); if (r.error) throw r.error }
function modal(h) { const m = document.createElement('div'); m.className = 'modal'; m.innerHTML = `<div class="card">${h}</div>`; m.onclick = e => e.target === m && m.remove(); document.body.append(m); return m }
function review(r) {
  const m = modal(`<h3>${esc(r.profiles.name)}: ${esc(r.worksheets.title)}</h3><p class="mute" style="margin:4px 0 12px">Submitted ${fdt(r.submitted_at)}</p>
  <button class="btn sm" id="v1">View / download student's work</button> ${r.checked_path ? '<button class="btn soft sm" id="v2">View checked file</button>' : ''}
  <label for="mk">Marks (e.g. 8/10)</label><input id="mk" value="${esc(r.marks || '')}"><label for="fb">Feedback</label><textarea id="fb" rows="3">${esc(r.feedback || '')}</textarea>
  <label>Checked work (PDF or image)</label><label class="drop" id="dz"><span id="dzt">Click to choose a file, or drop it here</span><input id="cfile" type="file" accept="application/pdf,image/*" hidden></label><p class="err" id="me"></p>
  <div class="two" style="margin-top:12px"><button class="btn soft" id="mc">Cancel</button><button class="btn" id="ms">Save as checked</button></div>`);
  m.querySelector('#v1').onclick = () => viewFile(r.file_path, { title: 'Student work', download: true });
  if (r.checked_path) m.querySelector('#v2').onclick = () => viewFile(r.checked_path, { title: 'Checked work', download: true });
  m.querySelector('#mc').onclick = () => m.remove();
  const cf = m.querySelector('#cfile'), dz = m.querySelector('#dz'), dzt = m.querySelector('#dzt'), hint = 'Click to choose a file, or drop it here';
  cf.onchange = () => { dzt.textContent = cf.files[0] ? '📎 ' + cf.files[0].name : hint };
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('over') }; dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); if (e.dataTransfer.files[0]) { cf.files = e.dataTransfer.files; cf.onchange() } };
  m.querySelector('#ms').onclick = async () => {
    const mk = m.querySelector('#mk').value.trim(), fb = m.querySelector('#fb').value.trim(), fl = m.querySelector('#cfile').files[0], er = t => m.querySelector('#me').textContent = t;
    if (!mk && !fl && !r.checked_path) return er('Add marks or upload the checked work.'); if (fl && fl.size > 15e6) return er('File too large (max 15 MB).');
    try { let cp = r.checked_path; if (fl) { cp = `checked/${r.worksheet_id}/${r.student_id}/${Date.now()}-${safe(fl.name)}`; await up(cp, fl) }
      const u = await sb.from('submissions').update({ status: 'checked', checked_path: cp, marks: mk || null, feedback: fb || null, checked_at: new Date().toISOString() }).eq('id', r.id); if (u.error) throw u.error;
      m.remove(); toast('Saved. The student can now see the checked work.'); draw() } catch (x) { er(x.message) }
  };
}