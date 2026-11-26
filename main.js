const $ = s => document.querySelector(s),
    TZ = 'Asia/Singapore';
let T = null,
    U = null,
    role = 'student',
    view = 'plan',
    subj = 'Economics',
    editing = null;
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY),
    ok = r => {
        if (r.error) throw new Error(r.error.message);
        return r.data
    };
const NOW = () => {
        const q = new URLSearchParams(location.search).get('now');
        return q ? new Date(q) : new Date()
    },
    sgtDay = d => Math.floor((new Date(d).getTime() + 8 * 36e5) / 864e5);
let ME = null;
const me = async () => {
    if (ME) return ME;
    const {
        data: {
            user
        }
    } = await sb.auth.getUser();
    if (!user) throw new Error('Please log in again.');
    return ME = ok(await sb.from('profiles').select('*').eq('id', user.id).single())
};
const pubU = p => ({
    id: p.student_id,
    uid: p.id,
    name: p.name,
    role: p.role,
    grade: p.grade,
    title: p.title
});
const cst = (c, a) => {
    const n = NOW(),
        s = new Date(c.start_at);
    return n > new Date(+s + 36e5) ? (a ? 'attended' : 'missed') : n >= new Date(+s - 9e5) ? 'live' : 'upcoming'
};
const tst = c => !c.link && c.mode === 'Online' ? 'Needs link' : NOW() > new Date(+new Date(c.start_at) + 36e5) ? 'Completed' : 'Scheduled';
const mapC = c => ({
    ...c,
    start: c.start_at,
    recordingMin: c.recording_min,
    chapterId: c.chapter_id,
    status: tst(c)
});
const clsRow = b => ({
    chapter_id: b.chapterId,
    title: b.title,
    start_at: `${b.date}T${b.time}:00+08:00`,
    mode: b.mode || 'Online',
    link: b.link || ''
});
const toBlob = async d => (await fetch('data:application/octet-stream;base64,' + d)).blob();
const api = async (p, m = 'GET', b) => {
    let x;
    const u = p !== '/login' && p !== '/logout' ? await me() : null;
    if (p === '/login') {
        const r = await sb.auth.signInWithPassword({
            email: b.id.includes('@') ? b.id : b.id.trim().toLowerCase() + '@peakstudy.app',
            password: b.password
        });
        if (r.error) throw new Error('ID or password is incorrect.');
        ME = null;
        const pr = await me();
        if (pr.role !== b.role) {
            await sb.auth.signOut();
            ME = null;
            throw new Error('ID or password is incorrect.')
        }
        return {
            token: 'sb',
            user: pubU(pr)
        }
    }
    if (p === '/logout') {
        ME = null;
        return sb.auth.signOut()
    }
    if (p === '/me') return {
        user: pubU(u),
        now: NOW().toISOString()
    };
    if (p.startsWith('/student/plan')) {
        const subject = new URLSearchParams(p.split('?')[1]).get('subject'),
            n = NOW();
        const [chs, cls, att, ws, subs] = (await Promise.all([sb.from('chapters').select('*').eq('subject', subject).order('sort'), sb.from('classes').select('*').order('start_at'), sb.from('attendance').select('class_id').eq('student_id', u.id), sb.from('worksheets').select('*').eq('subject', subject).order('id'), sb.from('submissions').select('*').eq('student_id', u.id)])).map(ok);
        const A = new Set(att.map(a => a.class_id));
        const chapters = chs.map(ch => {
            const cl = cls.filter(c => c.chapter_id === ch.id).map(c => ({
                id: c.id,
                title: c.title,
                start: c.start_at,
                link: c.link,
                status: cst(c, A.has(c.id)),
                daysAway: sgtDay(c.start_at) - sgtDay(n),
                recordingMin: c.recording_min
            }));
            return {
                ...ch,
                classes: cl,
                attended: cl.filter(c => c.status === 'attended').length,
                startsInDays: cl.length ? sgtDay(cl[0].start) - sgtDay(n) : 0
            }
        }).filter(c => c.classes.length);
        const all = chapters.flatMap(c => c.classes);
        return {
            subjects: ['Economics', 'Accountancy', 'English', 'Mathematics'],
            chapters,
            next: all.find(c => c.status === 'live' || c.status === 'upcoming'),
            missed: [...all].reverse().find(c => c.status === 'missed' && c.recordingMin),
            totalClasses: all.length,
            worksheetsCount: ws.length,
            worksheets: ws.map(w => {
                const s = subs.find(s => s.ws_id === w.id);
                return {
                    id: w.id,
                    title: w.title,
                    due: w.due,
                    submitted: !!s,
                    checked: !!(s && s.checked)
                }
            })
        }
    }
    if (x = p.match(/^\/classes\/(.+)\/join$/)) {
        const l = ok(await sb.rpc('join_class', {
            p_class: x[1]
        }));
        return {
            link: l.startsWith('http') ? l : 'https://' + l
        }
    }
    if (x = p.match(/^\/classes\/(.+)\/recording$/)) {
        const c = ok(await sb.from('classes').select('*').eq('id', x[1]).single()),
            n = ok(await sb.from('notes').select('text').eq('class_id', x[1]).eq('student_id', u.id).maybeSingle());
        if (!c.recording_min) throw new Error('Recording is not ready yet.');
        return {
            title: c.title,
            minutes: c.recording_min,
            url: c.recording_url,
            note: n ? n.text : ''
        }
    }
    if (p === '/student/recordings') return ok(await sb.from('classes').select('*').not('recording_min', 'is', null).order('start_at')).map(mapC);
    if (p === '/notes') return ok(await sb.from('notes').upsert({
        class_id: b.classId,
        student_id: u.id,
        text: b.text
    }));
    if (x = p.match(/^\/worksheets\/(.+)\/submit$/)) {
        if (!b.fileName || !b.data) throw new Error('Choose a file to upload.');
        const path = `submissions/${x[1]}/${u.id}/${b.fileName}`;
        ok(await sb.storage.from('worksheets').upload(path, await toBlob(b.data), {
            upsert: true
        }));
        return ok(await sb.from('submissions').upsert({
            ws_id: x[1],
            student_id: u.id,
            file_name: b.fileName,
            file_path: path,
            checked: false,
            submitted_at: new Date().toISOString()
        }))
    }
    if (u.role !== 'teacher') throw new Error('Not allowed for your account.');
    if (p === '/teacher/overview') {
        const cnt = async q => (await q).count || 0, past = new Date(Date.now() - 36e5).toISOString();
        const [a, s, c, r] = await Promise.all([cnt(sb.from('classes').select('*', {
            count: 'exact',
            head: true
        })), cnt(sb.from('profiles').select('*', {
            count: 'exact',
            head: true
        }).eq('role', 'student')), cnt(sb.from('submissions').select('*', {
            count: 'exact',
            head: true
        }).eq('checked', false)), cnt(sb.from('classes').select('*', {
            count: 'exact',
            head: true
        }).is('recording_min', null).lt('start_at', past))]);
        return {
            classes: a,
            students: s,
            toCheck: c,
            recordingsPending: r
        }
    }
    if (p === '/teacher/classes' && m === 'GET') {
        const [ch, cl] = await Promise.all([sb.from('chapters').select('*').order('sort'), sb.from('classes').select('*').order('start_at')]);
        return {
            chapters: ok(ch),
            classes: ok(cl).map(mapC)
        }
    }
    if (p === '/teacher/classes') {
        if (!b.title || !b.date || !b.time) throw new Error('Add topic, date and time.');
        const r = ok(await sb.from('classes').insert(clsRow(b)).select().single());
        ok(await sb.from('notifications').insert({
            text: 'New class: ' + b.title,
            class_id: r.id
        }));
        return r
    }
    if (x = p.match(/^\/teacher\/classes\/([^/]+)$/)) {
        if (!b.title || !b.date || !b.time) throw new Error('Add topic, date and time.');
        ok(await sb.from('classes').update(clsRow(b)).eq('id', x[1]));
        return ok(await sb.from('notifications').insert({
            text: 'Class updated: ' + b.title,
            class_id: x[1]
        }))
    }
    if (x = p.match(/^\/teacher\/classes\/(.+)\/recording$/)) return ok(await sb.from('classes').update({
        recording_min: Number(b.minutes) || null,
        recording_url: b.url || ''
    }).eq('id', x[1]));
    if (p === '/teacher/worksheets' && m === 'GET') {
        const [w, s] = (await Promise.all([sb.from('worksheets').select('*').order('id'), sb.from('submissions').select('*, profiles(name)')])).map(ok);
        return w.map(k => ({
            id: k.id,
            title: k.title,
            due: k.due,
            submissions: s.filter(z => z.ws_id === k.id).map(z => ({
                studentId: z.student_id,
                name: z.profiles.name,
                fileName: z.file_name,
                checked: z.checked
            }))
        }))
    }
    if (p === '/teacher/worksheets') {
        if (!b.title || !b.due || !b.fileName) throw new Error('Add a file, topic and due date.');
        const n = (await sb.from('worksheets').select('*', {
                count: 'exact',
                head: true
            })).count + 1,
            id = 'WS-' + String(n).padStart(2, '0'),
            path = `templates/${id}/${b.fileName}`;
        ok(await sb.storage.from('worksheets').upload(path, await toBlob(b.data), {
            upsert: true
        }));
        return ok(await sb.from('worksheets').insert({
            id,
            title: b.title,
            due: b.due,
            file_path: path
        }))
    }
    if (x = p.match(/^\/teacher\/worksheets\/([^/]+)\/check\/(.+)$/)) return ok(await sb.from('submissions').update({
        checked: true
    }).eq('ws_id', x[1]).eq('student_id', x[2]));
    if (p === '/teacher/students') {
        const [st, cl, at] = (await Promise.all([sb.from('profiles').select('*').eq('role', 'student').order('student_id'), sb.from('classes').select('id,start_at'), sb.from('attendance').select('*')])).map(ok);
        const held = cl.filter(c => NOW() > new Date(+new Date(c.start_at) + 36e5)).map(c => c.id);
        return st.map(s => ({
            id: s.student_id,
            name: s.name,
            grade: s.grade,
            held: held.length,
            attended: at.filter(a => a.student_id === s.id && held.includes(a.class_id)).length
        }))
    }
    throw new Error('Unknown request.')
};
const toast = t => {
    const e = $('#toast');
    e.textContent = t;
    e.classList.remove('hide');
    clearTimeout(toast.h);
    toast.h = setTimeout(() => e.classList.add('hide'), 2800)
};
const D = (i, o) => new Date(i).toLocaleDateString('en-GB', {
    timeZone: TZ,
    ...o
}).replace(',', '');
const fd = i => D(i, {
        weekday: 'short',
        day: 'numeric',
        month: 'short'
    }),
    tm = i => new Date(i).toLocaleTimeString('en-US', {
        timeZone: TZ,
        hour: 'numeric',
        minute: '2-digit'
    }) + ' SGT';
const ist = i => new Date(i).toLocaleTimeString('en-US', {
        timeZone: 'Asia/Kolkata',
        hour: 'numeric',
        minute: '2-digit'
    }),
    dd = i => D(i + 'T12:00:00Z', {
        weekday: 'short',
        day: 'numeric',
        month: 'short'
    });
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;'
} [c]));
const file2b64 = f => new Promise((ok, no) => {
    const r = new FileReader();
    r.onload = () => ok(r.result.split(',')[1]);
    r.onerror = no;
    r.readAsDataURL(f)
});
async function download(id) {
    const {
        data: w
    } = await sb.from('worksheets').select('file_path').eq('id', id).single();
    if (!w || !w.file_path) return toast('Teacher has not uploaded a file yet.');
    const r = await sb.storage.from('worksheets').createSignedUrl(w.file_path, 60);
    if (r.error) return toast(r.error.message);
    window.open(r.data.signedUrl, '_blank')
}
/* login */
document.querySelectorAll('.seg button').forEach(b => b.onclick = () => {
    role = b.dataset.r;
    document.querySelectorAll('.seg button').forEach(x => x.classList.toggle('on', x === b));
    $('#lt').textContent = role == 'student' ? 'Student login' : 'Teacher login';
    document.querySelector('label[for=uid]').textContent = role == 'student' ? 'Student ID' : 'Teacher ID';
    $('#uid').value = role == 'student' ? 'PS-SG-2026-0142' : 'T-SHARMA';
    $('#pwd').value = role == 'student' ? 'student123' : 'teacher123'
});
$('#lf').onsubmit = async e => {
    e.preventDefault();
    $('#lerr').textContent = '';
    try {
        const r = await api('/login', 'POST', {
            id: $('#uid').value,
            password: $('#pwd').value,
            role
        });
        T = r.token;
        U = r.user;
        boot()
    } catch (x) {
        $('#lerr').textContent = x.message
    }
};
async function out() {
    await api('/logout');
    location.reload()
}
async function boot() {
    if (!U) {
        try {
            U = (await api('/me')).user
        } catch {
            return
        }
    }
    $('#login').classList.add('hide');
    $('#app').classList.remove('hide');
    view = U.role == 'student' ? 'plan' : 'sched';
    nav();
    go(view)
}

function nav() {
    const s = U.role == 'student',
        items = s ? [
            ['plan', 'Curriculum Teaching'],
            ['ap', 'AP Dashboard'],
            ['res', 'Research & Essay']
        ] : [
            ['sched', 'My Schedule'],
            ['ws', 'Worksheets'],
            ['rec', 'Recordings'],
            ['stu', 'Students']
        ];
    $('#side').innerHTML = '<h1>Peak Study</h1>' + items.map(i => `<a data-v="${i[0]}" tabindex="0">${i[1]}</a>`).join('') + '<div class="foot">' + (s ? '<a data-v="plan">My timetable</a><a data-v="recs">Recordings library</a><a data-v="wss">Worksheets</a>' : '') + '<a id="lo">Log out</a></div>';
    $('#side').querySelectorAll('a[data-v]').forEach(a => {
        a.onclick = () => go(a.dataset.v);
        a.onkeydown = e => e.key == 'Enter' && go(a.dataset.v)
    });
    $('#lo').onclick = out
}

function go(v) {
    view = v;
    document.querySelectorAll('#side>a').forEach(a => a.classList.toggle('on', a.dataset.v == v || (v == 'recs' || v == 'wss') && a.dataset.v == 'plan' && false));
    ({
        plan: sPlan,
        recs: sRecs,
        wss: sWs,
        ap: () => soon('AP Dashboard'),
        res: () => soon('Research & Essay'),
        sched: tSched,
        ws: tWs,
        rec: tRec,
        stu: tStu
    })[v]().catch(e => toast(e.message))
}
const soon = t => {
    $('#main').innerHTML = `<div class="top"><h1>${t}</h1></div><div class="card" style="margin-top:18px">This section is coming soon.</div>`
};
const head = (g, sub, right) => `<div class="top"><div><h1>${g}</h1><p class="mute" style="margin-top:4px">${sub}</p></div><div><span class="pill">${right}</span><button class="who" id="who">${esc(U.name.split(' ')[0])} ▾</button></div></div>`;
/* STUDENT */
const lab = {
    attended: ['Attended', 'g'],
    missed: ['Missed', 'o'],
    live: ['Live now', 'g'],
    upcoming: ['Upcoming', '']
};

function sRow(c) {
    let [t, k] = lab[c.status];
    if (c.status == 'upcoming' && c.daysAway == 1) t = 'Live tomorrow';
    if (c.status == 'upcoming' && c.daysAway == 0) t = 'Live today';
    const b = c.status == 'live' || (c.status == 'upcoming' && c.daysAway <= 1) ? `<button class="btn dark" data-join="${c.id}" ${c.status!='live'?'disabled':''}>Join</button>` : c.status == 'attended' || c.status == 'missed' ? (c.recordingMin ? `<button class="btn ${c.status=='missed'?'dark':'soft'}" data-rec="${c.id}">${c.status=='missed'?'Watch':'Recording'}</button>` : `<span class="mute">Recording soon</span>`) : `<button class="btn soft" data-info="${c.id}">Details</button>`;
    return `<div class="row"><b>${fd(c.start)}</b><span class="mute">${tm(c.start)}</span><b>${esc(c.title)}</b><span class="tag ${k}">${t}</span>${b}</div>`
}
async function sPlan() {
    const p = await api('/student/plan?subject=' + subj),
        n = (await api('/me')).now,
        m = D(n, {
            month: 'long'
        }),
        h = new Date(n).getHours();
    const g = new Date(n).toLocaleString('en-US', {
            timeZone: 'Asia/Kolkata',
            hour: 'numeric',
            hour12: false
        }) * 1,
        greet = g < 12 ? 'Good morning' : g < 17 ? 'Good afternoon' : 'Good evening';
    const ch = p.chapters.map((c, i) => {
        const a = c.classes[0].start,
            z = c.classes.at(-1).start,
            st = c.startsInDays > 0 ? ` | Starts in ${c.startsInDays} day${c.startsInDays>1?'s':''}` : ` | ${c.attended} of ${c.classes.length} classes attended`;
        return `<section class="card"><div class="ch-h"><div><h3>(${['i','ii','iii','iv','v'][i]}) ${esc(c.title)}${c.marks?`<span class="marks">${c.marks} Marks</span>`:''}</h3><p class="mute" style="margin-top:3px">${D(a,{day:'numeric',month:'short'})} - ${D(z,{day:'numeric',month:'short'})}${st}</p></div><div class="bar"><i style="width:${c.attended/c.classes.length*100}%"></i></div></div>${c.classes.map(sRow).join('')}</section>`
    }).join('');
    const nx = p.next,
        ms = p.missed;
    $('#main').innerHTML = head(`${greet}, ${esc(U.name)}`, `${U.grade} | Student ID ${U.id} | Today: ${D(n,{weekday:'short',day:'numeric',month:'short',year:'numeric'})}`, 'Timezone: Singapore (SGT, UTC+8)') +
        `<div class="tabs">${p.subjects.map(s=>`<button class="${s==subj?'on':''}" data-s="${s}">${s}</button>`).join('')}</div><h2 style="font-size:19px">${subj}: ${m} plan</h2><p class="mute" style="margin:3px 0 14px">${p.chapters.length} chapters this month | ${p.totalClasses} live classes | ${p.worksheetsCount} worksheets</p>
<div class="cols"><div>${ch}</div><aside>${nx?`<div class="card next"><span class="mute" style="color:#9fb3c8">Next live class</span><h3>${esc(nx.title)}</h3><p>${fd(nx.start)}, ${tm(nx.start)} (${ist(nx.start)} IST)</p><p style="color:#9fb3c8;margin-top:4px">Teacher: Ms. Sharma</p><div class="link">${esc((nx.link||'Link coming soon').replace(/^https?:\/\//,''))}</div><button class="btn" data-join="${nx.id}" ${nx.status!='live'?'disabled':''}>Join online class</button>${nx.status!='live'?'<p style="color:#9fb3c8;margin-top:8px;font-size:11px">Joining opens 15 minutes before class.</p>':''}</div>`:''}
${ms?`<div class="card miss"><span class="t">You missed a class</span><h3>${esc(ms.title)}</h3><p class="mute">${fd(ms.start)} | ${ms.recordingMin} min recording</p><div class="rec">▶ Recording ready to watch</div><button class="btn" data-rec="${ms.id}">Watch recording and make notes</button></div>`:''}
<div class="card"><h3 style="font-size:15px;margin-bottom:8px">Worksheets</h3>${p.worksheets.map(w=>`<p style="font-weight:700;color:${w.submitted?'var(--green)':'var(--orange)'};margin:4px 0">${w.id} ${esc(w.title)}: ${w.submitted?(w.checked?'Checked':'Submitted'):'due '+dd(w.due)}</p>`).join('')}
<div class="two" style="margin-top:10px"><button class="btn soft sm" id="dl">Download</button><button class="btn sm" id="ul">Upload</button></div></div></aside></div>`;
    $('#who').onclick = out;
    $('#main').querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
        subj = b.dataset.s;
        sPlan()
    });
    $('#main').querySelectorAll('[data-join]').forEach(b => b.onclick = async () => {
        try {
            const r = await api('/classes/' + b.dataset.join + '/join', 'POST');
            window.open(r.link, '_blank');
            sPlan()
        } catch (e) {
            toast(e.message)
        }
    });
    $('#main').querySelectorAll('[data-rec]').forEach(b => b.onclick = () => recModal(b.dataset.rec));
    $('#main').querySelectorAll('[data-info]').forEach(b => b.onclick = () => toast('Class opens 15 minutes before start time.'));
    const open = p.worksheets.find(w => !w.submitted) || p.worksheets.at(-1);
    $('#dl').onclick = () => open && download(open.id);
    $('#ul').onclick = () => open && upModal(open)
}

function modal(h) {
    const m = document.createElement('div');
    m.className = 'modal';
    m.innerHTML = `<div class="card" role="dialog">${h}</div>`;
    m.onclick = e => e.target == m && m.remove();
    document.body.append(m);
    return m
}
async function recModal(id) {
    const r = await api('/classes/' + id + '/recording'),
        m = modal(`<h3 style="font-size:16px">${esc(r.title)}</h3><p class="mute" style="margin:4px 0 12px">${r.minutes} min recording</p>${r.url?`<video src="${esc(r.url)}" controls style="width:100%;border-radius:8px"></video>`:'<div class="rec">Recording file will appear here once the teacher adds the link.</div>'}<label>My notes</label><textarea rows="6" id="nt">${esc(r.note)}</textarea><div class="two" style="margin-top:12px"><button class="btn soft" id="c">Close</button><button class="btn" id="s">Save notes</button></div>`);
    m.querySelector('#c').onclick = () => m.remove();
    m.querySelector('#s').onclick = async () => {
        await api('/notes', 'POST', {
            classId: id,
            text: m.querySelector('#nt').value
        });
        toast('Notes saved');
        m.remove()
    }
}

function upModal(w) {
    const m = modal(`<h3 style="font-size:16px">Upload ${w.id} ${esc(w.title)}</h3><label for="f">PDF or image</label><input type="file" id="f" accept=".pdf,image/*"><p class="err" id="e"></p><div class="two"><button class="btn soft" id="c">Cancel</button><button class="btn" id="s">Submit worksheet</button></div>`);
    m.querySelector('#c').onclick = () => m.remove();
    m.querySelector('#s').onclick = async () => {
        const f = m.querySelector('#f').files[0];
        if (!f) return m.querySelector('#e').textContent = 'Choose a file to upload.';
        try {
            await api('/worksheets/' + w.id + '/submit', 'POST', {
                fileName: f.name,
                data: await file2b64(f)
            });
            toast('Worksheet submitted');
            m.remove();
            sPlan()
        } catch (e) {
            m.querySelector('#e').textContent = e.message
        }
    }
}
async function sRecs() {
    const r = await api('/student/recordings');
    $('#main').innerHTML = head('Recordings library', 'Watch any class again and keep notes', U.grade) + `<div class="card" style="margin-top:18px">${r.map(c=>`<div class="pad"><div><b>${esc(c.title)}</b><p class="mute">${fd(c.start)} | ${c.recordingMin} min</p></div><button class="btn soft sm" data-rec="${c.id}">Watch</button></div>`).join('')||'No recordings yet.'}</div>`;
    $('#who').onclick = out;
    $('#main').querySelectorAll('[data-rec]').forEach(b => b.onclick = () => recModal(b.dataset.rec))
}
async function sWs() {
    const p = await api('/student/plan?subject=Economics');
    $('#main').innerHTML = head('Worksheets', 'Download, solve and upload', U.grade) + `<div class="card" style="margin-top:18px">${p.worksheets.map(w=>`<div class="pad"><div><b>${w.id} ${esc(w.title)}</b><p class="mute">Due ${dd(w.due)} | ${w.submitted?(w.checked?'Checked':'Submitted'):'Not submitted'}</p></div><div><button class="btn soft sm" data-d="${w.id}">Download</button> <button class="btn sm" data-u="${w.id}">Upload</button></div></div>`).join('')}</div>`;
    $('#who').onclick = out;
    $('#main').querySelectorAll('[data-d]').forEach(b => b.onclick = () => download(b.dataset.d));
    $('#main').querySelectorAll('[data-u]').forEach(b => b.onclick = () => upModal(p.worksheets.find(w => w.id == b.dataset.u)))
}
/* TEACHER */
const thead = (s) => head('Welcome, ' + esc(U.name), U.title, D(new Date(), {
    month: 'short',
    year: 'numeric'
}));
async function tSched() {
    const [o, d] = await Promise.all([api('/teacher/overview'), api('/teacher/classes')]);
    const e = editing && d.classes.find(c => c.id == editing),
        ds = e ? new Date(e.start).toLocaleDateString('en-CA', {
            timeZone: TZ
        }) : '',
        ts = e ? new Date(e.start).toLocaleTimeString('en-GB', {
            timeZone: TZ,
            hour: '2-digit',
            minute: '2-digit'
        }) : '20:30',
        sg = {
            Completed: 'g',
            Scheduled: '',
            ['Needs link']: 'o'
        };
    $('#main').innerHTML = thead() + `<div class="stats">${[[o.classes,'Classes this month'],[o.toCheck,'Worksheets to check'],[o.students,'Students in batch'],[o.recordingsPending,'Recordings pending']].map((s,i)=>`<div class="card"><b style="color:${['var(--ink)','var(--orange)','var(--teal)','var(--orange)'][i]}">${s[0]}</b><span class="mute">${s[1]}</span></div>`).join('')}</div>
<div class="cols"><div class="card"><div class="pad"><h3 style="font-size:15px">Class schedule</h3><button class="btn sm" id="add">+ Add class</button></div><div style="overflow:auto"><table><tr><th>Date</th><th>Time</th><th>Topic</th><th>Mode</th><th>Status</th><th></th></tr>${d.classes.map(c=>`<tr><td><b>${fd(c.start)}</b></td><td class="mute">${tm(c.start)}</td><td><b>${esc(c.title)}</b></td><td class="mute">${c.mode}</td><td><span class="tag ${sg[c.status]}">${c.status}</span></td><td><button class="btn soft sm" data-e="${c.id}">Edit</button></td></tr>`).join('')}</table></div></div>
<aside><form class="card" id="cf"><h3 style="font-size:15px">${e?'Edit class':'Add a class'}</h3><label for="cc">Chapter / topic</label><select id="cc">${d.chapters.map((c,i)=>`<option value="${c.id}" ${e&&e.chapterId==c.id?'selected':''}>(${['i','ii','iii'][i]||i+1}) ${esc(c.title)}</option>`).join('')}</select>
<label for="ct">Class title</label><input id="ct" required value="${esc(e?.title)}" placeholder="e.g. Cross Elasticity"><div class="two"><div><label for="cd">Date</label><input type="date" id="cd" required value="${ds}"></div><div><label for="cm">Time (SGT)</label><input type="time" id="cm" required value="${ts}"></div></div>
<label>Mode</label><div class="seg" style="margin:0"><button type="button" class="${!e||e.mode=='Online'?'on':''}" data-m="Online">Online</button><button type="button" class="${e&&e.mode!='Online'?'on':''}" data-m="In person">In person</button></div>
<label for="cl">Meeting link</label><input id="cl" value="${esc(e?e.link:'meet.peakstudy.com/eco-12-isc')}"><p class="err" id="ce"></p><button class="btn dark">${e?'Update class and notify students':'Save class and notify students'}</button></form></aside></div>`;
    $('#who').onclick = out;
    let mode = e ? e.mode : 'Online';
    $('#cf').querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
        mode = b.dataset.m;
        $('#cf').querySelectorAll('[data-m]').forEach(x => x.classList.toggle('on', x == b))
    });
    $('#add').onclick = () => {
        editing = null;
        tSched()
    };
    $('#main').querySelectorAll('[data-e]').forEach(b => b.onclick = () => {
        editing = b.dataset.e;
        tSched();
        scrollTo(0, 0)
    });
    $('#cf').onsubmit = async ev => {
        ev.preventDefault();
        const body = {
            chapterId: $('#cc').value,
            title: $('#ct').value,
            date: $('#cd').value,
            time: $('#cm').value,
            mode,
            link: $('#cl').value
        };
        try {
            await api('/teacher/classes' + (e ? '/' + e.id : ''), e ? 'PUT' : 'POST', body);
            toast(e ? 'Class updated' : 'Class saved, students notified');
            editing = null;
            tSched()
        } catch (x) {
            $('#ce').textContent = x.message
        }
    }
}
async function tWs() {
    const [w, d] = await Promise.all([api('/teacher/worksheets'), api('/teacher/classes')]);
    let f = null;
    $('#main').innerHTML = thead() + `<div class="cols" style="margin-top:18px"><div>${w.map(x=>`<div class="card"><div class="pad"><div><h3 style="font-size:15px">${x.id} ${esc(x.title)}</h3><p class="mute">Due ${dd(x.due)} | ${x.submissions.length} submitted</p></div></div>${x.submissions.map(s=>`<div class="pad"><span>${esc(s.name)} <span class="mute">${esc(s.fileName)}</span></span>${s.checked?'<span class="tag g">Checked</span>':`<button class="btn soft sm" data-c="${x.id}|${s.studentId}">Mark checked</button>`}</div>`).join('')||'<p class="mute">No submissions yet.</p>'}</div>`).join('')}</div>
<aside><form class="card" id="wf"><h3 style="font-size:15px;margin-bottom:10px">Upload worksheet</h3><label class="drop" id="dz">Drop PDF here or browse<input type="file" id="wfile" class="hide" accept=".pdf,.doc,.docx"></label><label for="wt">Topic</label><input id="wt" required placeholder="Elasticity"><label for="wd">Due date</label><input type="date" id="wd" required><p class="err" id="we"></p><button class="btn">Publish worksheet</button></form></aside></div>`;
    $('#who').onclick = out;
    const pick = x => {
        f = x;
        $('#dz').firstChild.textContent = x.name
    };
    $('#wfile').onchange = e => pick(e.target.files[0]);
    const z = $('#dz');
    z.ondragover = e => e.preventDefault();
    z.ondrop = e => {
        e.preventDefault();
        pick(e.dataTransfer.files[0])
    };
    $('#main').querySelectorAll('[data-c]').forEach(b => b.onclick = async () => {
        const [a, s] = b.dataset.c.split('|');
        await api(`/teacher/worksheets/${a}/check/${s}`, 'POST');
        toast('Marked as checked');
        tWs()
    });
    $('#wf').onsubmit = async e => {
        e.preventDefault();
        if (!f) return $('#we').textContent = 'Choose a file to upload.';
        try {
            await api('/teacher/worksheets', 'POST', {
                title: $('#wt').value,
                due: $('#wd').value,
                fileName: f.name,
                data: await file2b64(f)
            });
            toast('Published');
            tWs()
        } catch (x) {
            $('#we').textContent = x.message
        }
    }
}
async function tRec() {
    const d = await api('/teacher/classes');
    const p = d.classes.filter(c => c.status == 'Completed');
    $('#main').innerHTML = thead() + `<div class="card" style="margin-top:18px"><table><tr><th>Class</th><th>Date</th><th>Recording</th><th></th></tr>${p.map(c=>`<tr><td><b>${esc(c.title)}</b></td><td>${fd(c.start)}</td><td>${c.recordingMin?c.recordingMin+' min':'<span class="tag o">Pending</span>'}</td><td><button class="btn soft sm" data-r="${c.id}">${c.recordingMin?'Update':'Add recording'}</button></td></tr>`).join('')||'<tr><td>No completed classes yet.</td></tr>'}</table></div>`;
    $('#who').onclick = out;
    $('#main').querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
        const m = modal(`<h3 style="font-size:16px">Recording</h3><label for="rm">Length (minutes)</label><input type="number" id="rm" min="1"><label for="ru">Video link (optional)</label><input id="ru" placeholder="https://..."><div class="two" style="margin-top:14px"><button class="btn soft" id="c">Cancel</button><button class="btn" id="s">Save recording</button></div>`);
        m.querySelector('#c').onclick = () => m.remove();
        m.querySelector('#s').onclick = async () => {
            await api(`/teacher/classes/${b.dataset.r}/recording`, 'PUT', {
                minutes: m.querySelector('#rm').value,
                url: m.querySelector('#ru').value
            });
            m.remove();
            toast('Recording saved');
            tRec()
        }
    })
}
async function tStu() {
    const s = await api('/teacher/students');
    $('#main').innerHTML = thead() + `<div class="card" style="margin-top:18px"><table><tr><th>Student</th><th>ID</th><th>Grade</th><th>Attendance</th></tr>${s.map(x=>`<tr><td><b>${esc(x.name)}</b></td><td class="mute">${x.id}</td><td>${x.grade}</td><td>${x.attended} / ${x.held} classes</td></tr>`).join('')}</table></div>`;
    $('#who').onclick = out
}
sb.auth.getSession().then(({
    data
}) => {
    if (data.session) {
        T = 1;
        boot()
    }
});