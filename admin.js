// Admin panel: approve payments, post notices, add sessions, mark attendance, write monthly reports
const TABS = {
    students: 'Students & payments',
    notices: 'Notices',
    sessions: 'Sessions',
    attendance: 'Attendance',
    reports: 'Monthly reports'
};
const A = {
        tab: 'students'
    },
    must = r => {
        if (r.error) throw r.error;
        return r.data
    };
const opts = (arr, sel) => arr.map(([v, t]) => `<option value="${esc(v)}" ${v === sel ? 'selected' : ''}>${esc(t)}</option>`).join('');
const courseOpts = (all) => (all ? '<option value="">All courses</option>' : '') + opts(Object.entries(COURSES).map(([k, c]) => [k, c.name]));
const f = (id, l, type = 'text', x = '') => `<div><label for="${id}">${l}</label><input id="${id}" type="${type}" ${x}></div>`;
const val = id => $('#' + id).value.trim() || null;
const fdt = d => new Date(d).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short'
});
const allSubjects = [...new Set(Object.values(COURSES).flatMap(c => [...(c.levels || [null]).flatMap(l => (c.grades ? c.grades(l || '') : ['']).flatMap(g => c.subjects(l || '', g)))]))];

(async () => {
    const {
        data: {
            session
        }
    } = await sb.auth.getSession();
    if (!session) return location.href = 'login.html';
    const p = must(await sb.from('profiles').select('role').eq('id', session.user.id).single());
    if (p.role !== 'admin') return location.href = 'dashboard.html';
    $('#tabs').innerHTML = Object.entries(TABS).map(([k, t]) => `<button data-t="${k}">${t}</button>`).join('');
    $('#tabs').onclick = e => {
        if (e.target.dataset.t) {
            A.tab = e.target.dataset.t;
            draw()
        }
    };
    draw();
})().catch(e => $('#main').innerHTML = `<p class="err">${esc(e.message)}</p>`);
$('#out').onclick = async () => {
    await sb.auth.signOut();
    location.href = 'login.html'
};
async function draw() {
    $$('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.t === A.tab));
    try {
        await VIEWS[A.tab]()
    } catch (e) {
        $('#main').innerHTML = `<p class="err">${esc(e.message)}</p>`
    }
}
const save = async (q, msg) => {
    const r = await q;
    if (r.error) return toast(r.error.message);
    toast(msg);
    draw()
};

const VIEWS = {
    async students() {
        const st = must(await sb.from('profiles').select('*, enrollments(course,board,grade,subjects)').eq('role', 'student').order('created_at', {
            ascending: false
        }));
        $('#main').innerHTML = `<section class="card"><h3>Students (${st.length})</h3><div class="scroll"><table><tr><th>Student</th><th>Contact</th><th>Courses</th><th>Payment</th><th></th></tr>${st.map(s => `<tr><td><b>${esc(s.name)}</b><br><small>${esc(s.username)}</small></td><td>${esc(s.phone)}<br><small>${esc(s.email)}</small></td>
    <td>${s.enrollments.map(e => `<div><b>${COURSES[e.course].name}</b> <small>${[e.board, e.grade].filter(Boolean).join(' · ')}<br>${esc(e.subjects.join(', '))}</small></div>`).join('')}</td>
    <td><span class="tag ${s.payment_status === 'paid' ? 'g' : 'o'}">${s.payment_status}</span></td>
    <td><button class="btn sm ${s.payment_status === 'paid' ? 'soft' : ''}" data-id="${s.id}" data-to="${s.payment_status === 'paid' ? 'pending' : 'paid'}">${s.payment_status === 'paid' ? 'Revoke access' : 'Approve payment'}</button></td></tr>`).join('')}</table></div></section>`;
        $$('[data-to]').forEach(b => b.onclick = () => save(sb.from('profiles').update({
            payment_status: b.dataset.to
        }).eq('id', b.dataset.id), 'Updated'));
    },
    async notices() {
        const n = must(await sb.from('notices').select('*').order('created_at', {
            ascending: false
        }).limit(30));
        $('#main').innerHTML = `<div class="grid2"><form class="card" id="nf"><h3>Post a notice</h3><label for="nc">Show to</label><select id="nc">${courseOpts(true)}</select>${f('nt', 'Title', 'text', 'required')}<label for="nb">Message</label><textarea id="nb" rows="4"></textarea><button class="btn" style="margin-top:12px">Post notice</button></form>
    <section class="card"><h3>Recent notices</h3>${n.map(x => `<div class="item"><div><b>${esc(x.title)}</b><p>${esc(x.body || '')}</p><small>${x.course ? COURSES[x.course].name : 'All courses'} · ${fdt(x.created_at)}</small></div><button class="lnk" data-del="${x.id}">Delete</button></div>`).join('') || '<p class="empty">None yet.</p>'}</section></div>`;
        $('#nf').onsubmit = e => {
            e.preventDefault();
            save(sb.from('notices').insert({
                course: val('nc'),
                title: val('nt'),
                body: val('nb')
            }), 'Notice posted')
        };
        $$('[data-del]').forEach(b => b.onclick = () => confirm('Delete this notice?') && save(sb.from('notices').delete().eq('id', b.dataset.del), 'Deleted'));
    },
    async sessions() {
        const s = must(await sb.from('sessions').select('*').order('session_date', {
            ascending: false
        }).limit(25));
        const lv = [...new Set(Object.values(COURSES).flatMap(c => c.levels || []))],
            gr = ['9th', '10th', '11th', '12th', 'Dropper'];
        $('#main').innerHTML = `<form class="card" id="sf"><h3>Add a session</h3><datalist id="dl-b">${lv.map(x => `<option>${x}`).join('')}</datalist><datalist id="dl-g">${gr.map(x => `<option>${x}`).join('')}</datalist><datalist id="dl-s">${allSubjects.map(x => `<option>${esc(x)}`).join('')}</datalist>
    <div class="formgrid"><div><label for="sc">Course</label><select id="sc">${courseOpts()}</select></div>${f('sb', 'Board / stream (optional)', 'text', 'list="dl-b"')}${f('sg', 'Grade (optional)', 'text', 'list="dl-g"')}${f('ss', 'Subject', 'text', 'list="dl-s" required')}${f('sn', 'Session no.', 'number', 'min="1"')}${f('st', 'Title', 'text', 'required')}${f('sd', 'Date and time', 'datetime-local')}
    ${f('sl', 'Class link')}${f('sr', 'Recording link')}${f('su', 'Notes link')}${f('sh', 'Homework link')}${f('sw', 'Worksheet link')}</div><label for="sx">Notes (text)</label><textarea id="sx" rows="3"></textarea>
    <p class="mute" style="font-size:12px;margin-top:8px">Board and grade must match what the student chose (e.g. ISC, 12th). Leave them empty to show the session to every student of that subject.</p><button class="btn" style="margin-top:12px">Add session</button></form>
    <section class="card" style="margin-top:16px"><h3>Latest sessions</h3><div class="scroll"><table><tr><th>Date</th><th>Course</th><th>Subject</th><th>Title</th><th></th></tr>${s.map(x => `<tr><td>${x.session_date ? fdt(x.session_date) : '-'}</td><td>${COURSES[x.course].name}<br><small>${[x.board, x.grade].filter(Boolean).join(' · ')}</small></td><td>${esc(x.subject)}</td><td>${x.session_no ?? ''} ${esc(x.title)}</td><td><button class="lnk" data-del="${x.id}">Delete</button></td></tr>`).join('')}</table></div></section>`;
        $('#sf').onsubmit = e => {
            e.preventDefault();
            const d = val('sd');
            save(sb.from('sessions').insert({
                course: $('#sc').value,
                board: val('sb'),
                grade: val('sg'),
                subject: val('ss'),
                session_no: val('sn'),
                title: val('st'),
                session_date: d ? new Date(d).toISOString() : null,
                class_link: val('sl'),
                recording_url: val('sr'),
                notes_url: val('su'),
                homework_url: val('sh'),
                worksheet_url: val('sw'),
                notes_text: val('sx')
            }), 'Session added')
        };
        $$('[data-del]').forEach(b => b.onclick = () => confirm('Delete this session?') && save(sb.from('sessions').delete().eq('id', b.dataset.del), 'Deleted'));
    },
    async attendance() {
        const [s, st] = [must(await sb.from('sessions').select('*').order('session_date', {
            ascending: false
        }).limit(60)), must(await sb.from('profiles').select('id,name,username,enrollments(course,board,grade,subjects)').eq('role', 'student').eq('payment_status', 'paid'))];
        $('#main').innerHTML = `<section class="card"><h3>Mark attendance</h3><label for="as">Session</label><select id="as"><option value="">Select a session</option>${opts(s.map(x => [x.id, `${x.session_date ? new Date(x.session_date).toLocaleDateString('en-GB') : ''} · ${COURSES[x.course].name} · ${x.subject} · ${x.title}`]))}</select><div id="al"></div></section>`;
        $('#as').onchange = async () => {
            const x = s.find(y => y.id === $('#as').value);
            if (!x) return $('#al').innerHTML = '';
            const list = st.filter(p => p.enrollments.some(e => e.course === x.course && e.subjects.includes(x.subject) && (!x.board || x.board === e.board) && (!x.grade || x.grade === e.grade)));
            const cur = Object.fromEntries(must(await sb.from('attendance').select('*').eq('session_id', x.id)).map(a => [a.student_id, a.status]));
            $('#al').innerHTML = list.length ? `<table style="margin-top:12px">${list.map(p => `<tr><td><b>${esc(p.name)}</b> <small>${esc(p.username)}</small></td><td><select data-p="${p.id}"><option value="">Not marked</option><option value="present" ${cur[p.id] === 'present' ? 'selected' : ''}>Present</option><option value="absent" ${cur[p.id] === 'absent' ? 'selected' : ''}>Absent</option></select></td></tr>`).join('')}</table><button class="btn" id="asv" style="margin-top:12px">Save attendance</button>` : '<p class="empty">No paid students are enrolled for this session.</p>';
            const b = $('#asv');
            if (b) b.onclick = async () => {
                const rows = $$('[data-p]').filter(e => e.value).map(e => ({
                    session_id: x.id,
                    student_id: e.dataset.p,
                    status: e.value
                }));
                const r = await sb.from('attendance').upsert(rows);
                toast(r.error ? r.error.message : 'Attendance saved')
            };
        };
    },
    async reports() {
        const st = must(await sb.from('profiles').select('id,name,username,enrollments(course)').eq('role', 'student').order('name'));
        $('#main').innerHTML = `<form class="card" id="rf" style="max-width:560px"><h3>Monthly report</h3><label for="rs">Student</label><select id="rs">${opts(st.map(p => [p.id, `${p.name} (${p.username})`]))}</select>
    <label for="rc">Course</label><select id="rc"></select>${f('rm', 'Month', 'month', 'required')}${f('rsc', 'Score (%)', 'number', 'min="0" max="100"')}<label for="rr">Remarks</label><textarea id="rr" rows="3"></textarea><button class="btn" style="margin-top:12px">Save report</button></form>`;
        const fill = () => {
            const p = st.find(x => x.id === $('#rs').value);
            $('#rc').innerHTML = p ? opts(p.enrollments.map(e => [e.course, COURSES[e.course].name])) : ''
        };
        $('#rs').onchange = fill;
        fill();
        $('#rf').onsubmit = async e => {
            e.preventDefault();
            const r = await sb.from('monthly_reports').upsert({
                student_id: $('#rs').value,
                course: $('#rc').value,
                month: $('#rm').value,
                score: val('rsc'),
                remarks: val('rr')
            }, {
                onConflict: 'student_id,course,month'
            });
            toast(r.error ? r.error.message : 'Report saved')
        };
    },
};