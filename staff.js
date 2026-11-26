// ADMIN panel: approve payments, create teachers and assign their classes, plus everything a teacher can do.
const TABS = { students: 'Students & payments', teachers: 'Teachers', check: 'Check work', worksheets: 'Worksheets', sessions: 'Sessions', notices: 'Notices', attendance: 'Attendance', reports: 'Monthly reports' };
const A = { tab: 'students', cred: '' }, must = r => { if (r.error) throw r.error; return r.data };
const opts = (arr, sel) => arr.map(([v, t]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
const courseOpts = (all) => (all ? '<option value="">All courses</option>' : '') + opts(Object.entries(COURSES).map(([k, c]) => [k, c.name]));
const f = (id, l, type = 'text', x = '') => `<div><label for="${id}">${l}</label><input id="${id}" type="${type}" ${x}></div>`;
const val = id => $('#' + id).value.trim() || null;
const fdt = d => new Date(d).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' });
const allSubjects = [...new Set(Object.values(COURSES).flatMap(c => [...(c.levels || [null]).flatMap(l => (c.grades ? c.grades(l || '') : ['']).flatMap(g => c.subjects(l || '', g)))]))];

(async () => {
  const { data: { session } } = await sb.auth.getSession(); if (!session) return location.href = 'login.html';
  const p = must(await sb.from('profiles').select('role').eq('id', session.user.id).single());
  if (p.role !== 'admin') return location.href = p.role === 'teacher' ? 'teacher.html' : 'dashboard.html';
  $('#crumb').textContent = p.role === 'admin' ? '/ Admin' : '/ Teacher'; if (p.role === 'admin') A.tab = 'students';
  $('#tabs').innerHTML = Object.entries(TABS).filter(([k]) => k !== 'students' || p.role === 'admin').map(([k, t]) => `<button data-t="${k}">${t}</button>`).join('');
  $('#tabs').onclick = e => { if (e.target.dataset.t) { A.tab = e.target.dataset.t; draw() } };
  draw();
})().catch(e => $('#main').innerHTML = `<p class="err">${esc(e.message)}</p>`);
$('#out').onclick = async () => { await sb.auth.signOut(); location.href = 'login.html' };
async function draw() { $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === A.tab)); try { await VIEWS[A.tab]() } catch (e) { $('#main').innerHTML = `<p class="err">${esc(e.message)}</p>` } }
const save = async (q, msg) => { const r = await q; if (r.error) return toast(r.error.message); toast(msg); draw() };

const VIEWS = {
  async teachers() {
    const t = must(await sb.from('profiles').select('*, teacher_assignments(*)').eq('role', 'teacher').order('created_at', { ascending: false }));
    const cr = pwMap(must(await sb.from('credentials').select('*')));
    $('#main').innerHTML = `<div class="grid2"><form class="card" id="tf"><h3>Create a teacher login</h3>${f('tn', 'Teacher name', 'text', 'required')}${f('te', 'Email', 'email', 'required')}${f('tp', 'Phone', 'tel')}<button class="btn" style="margin-top:12px">Create teacher</button><div id="tcred">${A.cred || ''}</div></form>
    <form class="card" id="af"><h3>Assign classes to a teacher</h3><label for="at">Teacher</label><select id="at">${opts(t.map(x => [x.id, `${x.name} (${x.username})`]))}</select><label for="ac">Course</label><select id="ac">${courseOpts()}</select><div id="ax"></div><button class="btn" style="margin-top:12px">Assign</button></form></div>
    <section class="card" style="margin-top:16px"><h3>Teachers (${t.length})</h3><div class="scroll"><table><tr><th>Teacher</th><th>Classes assigned</th></tr>${t.map(x => `<tr><td><b>${esc(x.name)}</b><br><small>${esc(x.username)} · ${esc(x.email || '')}</small><br>${pwCell(cr, x.id)} <button class="lnk" data-rp="${x.id}">Reset password</button><br><button class="btn soft sm" style="margin-top:6px" data-vt="${x.id}">Open dashboard</button></td><td>${x.teacher_assignments.map(a => `<div>${COURSES[a.course].name} · ${esc([a.board, a.grade].filter(Boolean).join(' ') || 'All')} · ${esc(a.subject)} <button class="lnk" data-ra="${a.id}">Remove</button></div>`).join('') || '<small>None yet</small>'}</td></tr>`).join('') || '<tr><td colspan="2" class="empty">No teachers yet.</td></tr>'}</table></div></section>`;
    A.cred = ''; bindReset(); $$('[data-vt]').forEach(b => b.onclick = () => location.href = 'teacher.html?as=' + b.dataset.vt);
    const fillAx = () => { const c = COURSES[$('#ac').value], b0 = ($('#ab') || {}).value || '', g0 = ($('#ag') || {}).value || '', s0 = ($('#as') || {}).value || '';
      const gl = c.grades ? c.grades(b0 || undefined) : [], gs = b0 ? [b0] : c.levels || [''];
      const subs = [...new Set((g0 ? [g0] : gl.length ? gl : ['']).flatMap(g => gs.flatMap(b => c.subjects(b, g))))];
      $('#ax').innerHTML = (c.levels ? `<label for="ab">${c.levelLabel}</label><select id="ab"><option value="">Any</option>${opts(c.levels.map(x => [x, x]), b0)}</select>` : '') + (gl.length > 1 ? `<label for="ag">Class / Grade</label><select id="ag"><option value="">Any</option>${opts(gl.map(x => [x, x]), g0)}</select>` : '') + `<label for="as">Subject</label><select id="as">${opts(subs.map(x => [x, x]), s0)}</select>`;
      $('#ax').querySelectorAll('select').forEach(e => e.onchange = fillAx) };
    $('#ac').onchange = () => { $('#ax').innerHTML = ''; fillAx() }; fillAx();
    $('#af').onsubmit = e => { e.preventDefault(); if (!$('#at').value) return toast('Create a teacher first.'); save(sb.from('teacher_assignments').insert({ teacher_id: $('#at').value, course: $('#ac').value, board: ($('#ab') || {}).value || null, grade: ($('#ag') || {}).value || null, subject: $('#as').value }), 'Class assigned') };
    $$('[data-ra]').forEach(b => b.onclick = () => save(sb.from('teacher_assignments').delete().eq('id', b.dataset.ra), 'Removed'));
    $('#tf').onsubmit = async e => { e.preventDefault(); const btn = $('#tf button'); btn.disabled = true;
      const { data, error } = await sb.functions.invoke('create-teacher', { body: { name: val('tn'), email: val('te'), phone: val('tp') } }); btn.disabled = false;
      if (error || (data && data.error)) { let m = (data && data.error) || 'Could not create the teacher.'; try { m = (await error.context.json()).error || m } catch (x) {} return toast(m) }
      A.cred = `<div class="cred">Username: <b>${esc(data.username)}</b><br>Password: <b>${esc(data.password)}</b></div><p class="mute" style="font-size:12px">${data.emailSent ? 'Also emailed to the teacher.' : 'Share these details with the teacher.'}</p>`; draw() };
  },
  async check() {
    const st = A.f || 'submitted';
    let q = sb.from('submissions').select('*, profiles(name,username), worksheets(title,kind,sessions(course,subject,title))').order('submitted_at', { ascending: false }).limit(100);
    if (st !== 'all') q = q.eq('status', st); const rows = must(await q);
    $('#main').innerHTML = `<section class="card"><div class="pad"><h3>Student submissions</h3><select id="cf" style="width:auto"><option value="submitted">To check</option><option value="checked">Checked</option><option value="all">All</option></select></div><div class="scroll"><table><tr><th>Student</th><th>Worksheet</th><th>Submitted</th><th>Status</th><th></th></tr>${rows.map(r => `<tr><td><b>${esc(r.profiles.name)}</b><br><small>${esc(r.profiles.username)}</small></td><td>${esc(r.worksheets.title)}<br><small>${COURSES[r.worksheets.sessions.course].name} · ${esc(r.worksheets.sessions.subject)}</small></td><td>${fdt(r.submitted_at)}</td><td><span class="tag ${r.status === 'checked' ? 'g' : 'o'}">${r.status === 'checked' ? 'Checked' : 'To check'}</span></td><td><button class="btn sm" data-rv="${r.id}">${r.status === 'checked' ? 'Edit' : 'Review'}</button></td></tr>`).join('') || '<tr><td colspan="5" class="empty">Nothing here.</td></tr>'}</table></div></section>`;
    $('#cf').value = st; $('#cf').onchange = () => { A.f = $('#cf').value; draw() };
    $$('[data-rv]').forEach(b => b.onclick = () => review(rows.find(r => r.id === b.dataset.rv)));
  },
  async worksheets() {
    const [s, w, u] = [must(await sb.from('sessions').select('id,course,subject,title,session_date').order('session_date', { ascending: false }).limit(80)), must(await sb.from('worksheets').select('*, sessions(course,subject,title)').order('created_at', { ascending: false })), must(await sb.from('submissions').select('worksheet_id,status'))];
    $('#main').innerHTML = `<form class="card" id="wf"><h3>Upload worksheet / homework</h3><div class="formgrid"><div><label for="ws">Session</label><select id="ws">${opts(s.map(x => [x.id, `${COURSES[x.course].name} · ${x.subject} · ${x.title}`]))}</select></div><div><label for="wk">Type</label><select id="wk"><option value="worksheet">Worksheet</option><option value="homework">Homework</option></select></div>${f('wt', 'Title', 'text', 'required')}${f('wd', 'Due date', 'date')}<div><label for="wfile">PDF file</label><input id="wfile" type="file" accept="application/pdf" required></div></div><p class="mute" style="font-size:12px;margin-top:8px">Students can only view this file inside the portal. There is no download button for them.</p><button class="btn" style="margin-top:12px">Upload</button></form>
    <section class="card" style="margin-top:16px"><h3>Uploaded worksheets</h3><div class="scroll"><table><tr><th>Title</th><th>Session</th><th>Due</th><th>Submitted</th><th></th></tr>${w.map(x => { const mine = u.filter(y => y.worksheet_id === x.id); return `<tr><td><b>${esc(x.title)}</b> <span class="tag">${x.kind}</span></td><td>${COURSES[x.sessions.course].name}<br><small>${esc(x.sessions.subject)} · ${esc(x.sessions.title)}</small></td><td>${x.due_date || '-'}</td><td>${mine.length} (${mine.filter(y => y.status === 'checked').length} checked)</td><td><button class="btn soft sm" data-vf="${x.id}">View</button> <button class="lnk" data-dl="${x.id}">Delete</button></td></tr>` }).join('') || '<tr><td colspan="5" class="empty">No worksheets yet.</td></tr>'}</table></div></section>`;
    $('#wf').onsubmit = async e => { e.preventDefault(); const fl = $('#wfile').files[0]; if (!fl) return toast('Choose a PDF.'); if (fl.size > 15e6) return toast('File too large (max 15 MB).'); if (!$('#ws').value) return toast('Create a session first.');
      try { const path = `worksheets/${$('#ws').value}/${Date.now()}-${safe(fl.name)}`; await up(path, fl);
        const r = await sb.from('worksheets').insert({ session_id: $('#ws').value, kind: $('#wk').value, title: val('wt'), due_date: val('wd'), file_path: path });
        if (r.error) { await sb.storage.from('files').remove([path]); throw r.error } toast('Uploaded'); draw() } catch (x) { toast(x.message) } };
    $$('[data-vf]').forEach(b => b.onclick = () => { const x = w.find(y => y.id === b.dataset.vf); viewFile(x.file_path, { title: x.title, download: true }) });
    $$('[data-dl]').forEach(b => b.onclick = async () => { if (!confirm('Delete this worksheet and all its submissions?')) return; const x = w.find(y => y.id === b.dataset.dl); await sb.storage.from('files').remove([x.file_path]); save(sb.from('worksheets').delete().eq('id', x.id), 'Deleted') });
  },
  async students() {
    const st = must(await sb.from('profiles').select('*, enrollments(course,board,grade,subjects)').eq('role', 'student').order('created_at', { ascending: false }));
    const cr = pwMap(must(await sb.from('credentials').select('*')));
    $('#main').innerHTML = `<section class="card"><h3>Students (${st.length})</h3><div class="scroll"><table><tr><th>Student</th><th>Contact</th><th>Courses</th><th>Payment</th><th></th></tr>${st.map(s => `<tr><td><b>${esc(s.name)}</b><br><small>${esc(s.username)}</small><br>${pwCell(cr, s.id)}</td><td>${esc(s.phone)}<br><small>${esc(s.email)}</small></td>
    <td>${s.enrollments.map(e => `<div><b>${COURSES[e.course].name}</b> <small>${[e.board, e.grade].filter(Boolean).join(' · ')}<br>${esc(e.subjects.join(', '))}</small></div>`).join('')}</td>
    <td><span class="tag ${s.payment_status === 'paid' ? 'g' : 'o'}">${s.payment_status}</span></td>
    <td><button class="btn sm ${s.payment_status === 'paid' ? 'soft' : ''}" data-id="${s.id}" data-to="${s.payment_status === 'paid' ? 'pending' : 'paid'}">${s.payment_status === 'paid' ? 'Revoke access' : 'Approve payment'}</button><br><button class="lnk" data-rp="${s.id}">Reset password</button></td></tr>`).join('')}</table></div></section>`;
    bindReset();
    $$('[data-to]').forEach(b => b.onclick = () => save(sb.from('profiles').update({ payment_status: b.dataset.to }).eq('id', b.dataset.id), 'Updated'));
  },
  async notices() {
    const n = must(await sb.from('notices').select('*').order('created_at', { ascending: false }).limit(30));
    $('#main').innerHTML = `<div class="grid2"><form class="card" id="nf"><h3>Post a notice</h3><label for="nc">Show to</label><select id="nc">${courseOpts(true)}</select>${f('nt', 'Title', 'text', 'required')}<label for="nb">Message</label><textarea id="nb" rows="4"></textarea><button class="btn" style="margin-top:12px">Post notice</button></form>
    <section class="card"><h3>Recent notices</h3>${n.map(x => `<div class="item"><div><b>${esc(x.title)}</b><p>${esc(x.body || '')}</p><small>${x.course ? COURSES[x.course].name : 'All courses'} · ${fdt(x.created_at)}</small></div><button class="lnk" data-del="${x.id}">Delete</button></div>`).join('') || '<p class="empty">None yet.</p>'}</section></div>`;
    $('#nf').onsubmit = e => { e.preventDefault(); save(sb.from('notices').insert({ course: val('nc'), title: val('nt'), body: val('nb') }), 'Notice posted') };
    $$('[data-del]').forEach(b => b.onclick = () => confirm('Delete this notice?') && save(sb.from('notices').delete().eq('id', b.dataset.del), 'Deleted'));
  },
  async sessions() {
    const s = must(await sb.from('sessions').select('*').order('session_date', { ascending: false }).limit(25));
    const lv = [...new Set(Object.values(COURSES).flatMap(c => c.levels || []))], gr = ['9th', '10th', '11th', '12th', 'Dropper'];
    $('#main').innerHTML = `<form class="card" id="sf"><h3>Add a session</h3><datalist id="dl-b">${lv.map(x => `<option>${x}`).join('')}</datalist><datalist id="dl-g">${gr.map(x => `<option>${x}`).join('')}</datalist><datalist id="dl-s">${allSubjects.map(x => `<option>${esc(x)}`).join('')}</datalist>
    <div class="formgrid"><div><label for="sc">Course</label><select id="sc">${courseOpts()}</select></div>${f('sb', 'Board / stream (optional)', 'text', 'list="dl-b"')}${f('sg', 'Grade (optional)', 'text', 'list="dl-g"')}${f('ss', 'Subject', 'text', 'list="dl-s" required')}${f('sn', 'Session no.', 'number', 'min="1"')}${f('st', 'Title', 'text', 'required')}${f('sd', 'Date and time', 'datetime-local')}
    ${f('sl', 'Class link')}${f('sr', 'Recording link')}${f('su', 'Notes link (optional)')}<div><label for="sfile">Notes PDF (view-only for students)</label><input id="sfile" type="file" accept="application/pdf"></div></div><label for="sx">Notes (text)</label><textarea id="sx" rows="3"></textarea>
    <p class="mute" style="font-size:12px;margin-top:8px">Board and grade must match what the student chose (e.g. ISC, 12th). Leave them empty to show the session to every student of that subject.</p><button class="btn" style="margin-top:12px">Add session</button></form>
    <section class="card" style="margin-top:16px"><h3>Latest sessions</h3><div class="scroll"><table><tr><th>Date</th><th>Course</th><th>Subject</th><th>Title</th><th></th></tr>${s.map(x => `<tr><td>${x.session_date ? fdt(x.session_date) : '-'}</td><td>${COURSES[x.course].name}<br><small>${[x.board, x.grade].filter(Boolean).join(' · ')}</small></td><td>${esc(x.subject)}</td><td>${x.session_no ?? ''} ${esc(x.title)}</td><td><button class="lnk" data-del="${x.id}">Delete</button></td></tr>`).join('')}</table></div></section>`;
    $('#sf').onsubmit = async e => { e.preventDefault(); const d = val('sd'), id = crypto.randomUUID(), fl = $('#sfile').files[0];
      try { let np = null; if (fl) { if (fl.size > 15e6) return toast('File too large (max 15 MB).'); np = `notes/${id}/${Date.now()}-${safe(fl.name)}`; await up(np, fl) }
        save(sb.from('sessions').insert({ id, course: $('#sc').value, board: val('sb'), grade: val('sg'), subject: val('ss'), session_no: val('sn'), title: val('st'), session_date: d ? new Date(d).toISOString() : null, class_link: val('sl'), recording_url: val('sr'), notes_url: val('su'), notes_text: val('sx'), notes_path: np }), 'Session added') } catch (x) { toast(x.message) } };
    $$('[data-del]').forEach(b => b.onclick = () => confirm('Delete this session?') && save(sb.from('sessions').delete().eq('id', b.dataset.del), 'Deleted'));
  },
  async attendance() {
    const [s, st] = [must(await sb.from('sessions').select('*').order('session_date', { ascending: false }).limit(60)), must(await sb.from('profiles').select('id,name,username,enrollments(course,board,grade,subjects)').eq('role', 'student').eq('payment_status', 'paid'))];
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
  },
  async reports() {
    const st = must(await sb.from('profiles').select('id,name,username,enrollments(course)').eq('role', 'student').order('name'));
    $('#main').innerHTML = `<form class="card" id="rf" style="max-width:560px"><h3>Monthly report</h3><label for="rs">Student</label><select id="rs">${opts(st.map(p => [p.id, `${p.name} (${p.username})`]))}</select>
    <label for="rc">Course</label><select id="rc"></select>${f('rm', 'Month', 'month', 'required')}${f('rsc', 'Score (%)', 'number', 'min="0" max="100"')}<label for="rr">Remarks</label><textarea id="rr" rows="3"></textarea><button class="btn" style="margin-top:12px">Save report</button></form>`;
    const fill = () => { const p = st.find(x => x.id === $('#rs').value); $('#rc').innerHTML = p ? opts(p.enrollments.map(e => [e.course, COURSES[e.course].name])) : '' };
    $('#rs').onchange = fill; fill();
    $('#rf').onsubmit = async e => { e.preventDefault(); const r = await sb.from('monthly_reports').upsert({ student_id: $('#rs').value, course: $('#rc').value, month: $('#rm').value, score: val('rsc'), remarks: val('rr') }, { onConflict: 'student_id,course,month' }); toast(r.error ? r.error.message : 'Report saved') };
  },
};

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

const pwMap = rows => Object.fromEntries(rows.map(c => [c.user_id, c.password]));
const pwCell = (m, id) => `<small>Password: ${m[id] ? `<code>${esc(m[id])}</code>` : '<i>not saved (use Reset password)</i>'}</small>`;
function bindReset() {
  $$('[data-rp]').forEach(b => b.onclick = async () => {
    if (!confirm('Create a NEW password for this user? The old one will stop working.')) return; b.disabled = true;
    const { data, error } = await sb.functions.invoke('reset-password', { body: { user_id: b.dataset.rp } });
    if (error || (data && data.error)) { b.disabled = false; let m = (data && data.error) || 'Could not reset the password.'; try { m = (await error.context.json()).error || m } catch (x) {} return toast(m) }
    toast('New password: ' + data.password); prompt('New password (copy it and share with the user):', data.password); draw();
  });
}