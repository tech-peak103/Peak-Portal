/* =====================================================================
   test.js — Test Series (Supabase + Razorpay)
   ===================================================================== */
const SB_URL = 'https://uxhltsmddtuiqoadhdfd.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV4aGx0c21kZHR1aXFvYWRoZGZkIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzk0Mjc2NDIsImV4cCI6MjA5NTAwMzY0Mn0.oKwtLMYhOpj_z4W-G9aEe1kmp9_q6sLDl273dQLBfbw';
const DOMAIN = '@ts.peakpotentia.com'; // ts-pay function mein bhi yahi hai
const PRICE = 15000; // ek subject (5 tests)

// alag storageKey: crash course ka login aur test series ka login ek doosre ko logout nahi karte
const sb = supabase.createClient(SB_URL, SB_KEY, {
    auth: {
        storageKey: 'sb-ts-auth'
    }
});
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
const toast = m => {
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = m;
    document.body.append(t);
    setTimeout(() => t.remove(), 2400);
};
const today = () => new Date().toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kolkata'
});
const fmtD = d => new Date(d + 'T00:00').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric'
});
const hello = () => {
    const h = new Date().getHours();
    return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
};
const callPay = body => sb.functions.invoke('ts-pay', {
    body
});

let SUBJ = [],
    sel = new Set(),
    ME = null,
    TC = null;

/* ============================ 1) REGISTRATION ============================ */
function updateBoardOptions() {
    const grade = $('#grade').value;
    sel = new Set();
    SUBJ = [];
    $('#subjChips').textContent = 'Select grade and board to see subjects.';
    $('#sum').hidden = true;
    $('#board').innerHTML = grade === '10' ? '<option value="">Select Board</option><option value="ICSE">ICSE</option><option value="CBSE">CBSE</option>' :
        grade === '12' ? '<option value="">Select Board</option><option value="ISC">ISC</option><option value="CBSE">CBSE</option>' : '<option value="">Select Board</option>';
}
async function loadSubjects() {
    const grade = $('#grade').value,
        board = $('#board').value;
    sel = new Set();
    SUBJ = [];
    $('#sum').hidden = true;
    if (!grade || !board) return;
    $('#subjChips').textContent = 'Loading subjects...';
    const {
        data,
        error
    } = await sb.from('ts_subjects').select('id,name').eq('grade', grade).eq('board', board).eq('active', true).order('sort');
    if (error) {
        $('#subjChips').textContent = 'Could not load subjects. Please refresh.';
        return;
    }
    SUBJ = data || [];
    $('#subjChips').innerHTML = SUBJ.length ? SUBJ.map(s => `<button type="button" class="chip" data-s="${esc(s.id)}">${esc(s.name)}</button>`).join('') : 'No subjects available for this selection.';
}
$('#grade').addEventListener('change', updateBoardOptions);
$('#board').addEventListener('change', loadSubjects);

function renderSum() {
    const chosen = SUBJ.filter(s => sel.has(s.id));
    $('#sumLines').innerHTML = chosen.map(s => `<div class="line"><span>${esc(s.name)} (5 tests)</span><span>${inr(PRICE)}</span></div>`).join('');
    $('#sumTotal').textContent = inr(chosen.length * PRICE);
    $('#sum').hidden = !chosen.length;
}
$('#subjChips').addEventListener('click', e => {
    const b = e.target.closest('[data-s]');
    if (!b) return;
    const id = b.dataset.s;
    if (sel.has(id)) {
        sel.delete(id);
        b.classList.remove('on');
    } else {
        sel.add(id);
        b.classList.add('on');
    }
    renderSum();
});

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
    if (!sel.size) return fail('Choose at least one subject.');
    return {
        f,
        picks: [...sel].map(id => ({
            subject_id: id
        }))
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
    } = await callPay({
        action: 'order',
        form: f,
        picks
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
        description: 'Test Series',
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
            } = await callPay({
                action: 'verify',
                razorpay_order_id: r.razorpay_order_id,
                razorpay_payment_id: r.razorpay_payment_id,
                razorpay_signature: r.razorpay_signature
            });
            if (e || d?.error) {
                $('#pay').disabled = false;
                $('#pay').textContent = 'Pay with Razorpay';
                return err((await fnErr(e, d, 'Payment received but login could not be created.')) + ' Payment id: ' + r.razorpay_payment_id);
            }
            $('#du').textContent = d.username;
            $('#dp').textContent = d.password;
            $('#dmail').textContent = d.emailSent ? `Login details were also emailed to ${f.email}.` : 'Email could not be sent right now. Please save the details above.';
            show('vDone');
        },
        modal: {
            ondismiss: () => {
                $('#pay').disabled = false;
            }
        }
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

function cashOpen(id, amt) {
    localStorage.setItem('tsCash', JSON.stringify({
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
            } = await callPay({
                action: 'cash-status',
                cash_id: id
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
    } = await callPay({
        action: 'cash-order',
        form: c.f,
        picks: c.picks
    });
    $('#cashPay').disabled = false;
    if (error || data?.error || !data?.cash_id) return err(await fnErr(error, data, 'Cash payment is not available right now. Please try online payment or contact us.'));
    cashOpen(data.cash_id, c.picks.length * PRICE);
};
$('#cmClose').onclick = () => {
    clearInterval(cashTimer);
    $('#cashModal').hidden = true;
};
$('#cmGo').onclick = () => {
    localStorage.removeItem('tsCash');
    $('#cashModal').hidden = true;
    show('vLogin');
};
const resumeCash = () => {
    try {
        const c = JSON.parse(localStorage.getItem('tsCash') || 'null');
        if (c?.id) cashOpen(c.id, c.amt);
    } catch {}
};

/* ================================ 2) LOGIN =============================== */
$('#loginBtn').onclick = async () => {
    if (ME) {
        if (ME.role === 'teacher' && TC) {
            try {
                await sb.rpc('cc_t_logout', {
                    u: TC.u,
                    p: TC.p
                });
            } catch {}
        }
        localStorage.removeItem('tsT');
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
    const tr = await sb.rpc('ts_t_data', {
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
            localStorage.setItem('tsT', lt.data.token);
        }
        ME = {
            role: 'teacher'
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
    } = await sb.from('ts_profiles').select('id,username,first_name,last_name,grade,board,exam,mode').eq('id', user.id).maybeSingle();
    if (pe) return show('vLogin');
    if (!p) {
        await sb.auth.signOut();
        return show('vReg');
    }
    ME = {
        ...p,
        role: 'student'
    };
    $('#loginBtn').textContent = 'Logout';
    studentView();
}

/* ---- shared UI helpers ---- */
const IC = {
    home: '<path d="M3 11l9-8 9 8M5 10v10h14V10"/>',
    book: '<path d="M4 4h12a4 4 0 014 4v12H8a4 4 0 01-4-4zM4 16a4 4 0 014-4h12"/>',
    cal: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-4 3-6 7-6s7 2 7 6M17 5a3.5 3.5 0 010 7M22 20c0-3-2-5-4-5.5"/>',
    file: '<path d="M6 3h8l5 5v13H6zM14 3v5h5M9 13h6M9 17h6"/>'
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
let calM = new Date(new Date().getFullYear(), new Date().getMonth(), 1),
    calSel = '';

function calHTML(has) {
    const y = calM.getFullYear(),
        m = calM.getMonth(),
        first = new Date(y, m, 1).getDay(),
        days = new Date(y, m + 1, 0).getDate();
    let cells = '';
    for (let i = 0; i < first; i++) cells += '<i></i>';
    for (let d = 1; d <= days; d++) {
        const k = `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        cells += `<button class="d-cd ${has[k] ? 'has' : ''} ${k === today() ? 'today' : ''} ${k === calSel ? 'on' : ''}" data-day="${k}" type="button">${d}</button>`;
    }
    return `<div class="d-cal"><div class="d-calh"><button data-mv="-1" type="button" aria-label="Previous month">‹</button><b>${calM.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</b><button data-mv="1" type="button" aria-label="Next month">›</button></div>
    <div class="d-cw">${['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => `<span>${d}</span>`).join('')}${cells}</div></div>`;
}
const calMove = mv => {
    calM = new Date(calM.getFullYear(), calM.getMonth() + +mv, 1);
};

/* ============================ 3) STUDENT VIEW ============================ */
let SUBS = [],
    sView = 'home',
    CURID = null,
    sAt = '';
const NO = [1, 2, 3, 4, 5];

async function loadStudent() {
    const [en, te, sm] = await Promise.all([
        sb.from('ts_enrollments').select('subject_id,ts_subjects(name,grade,board)').eq('student_id', ME.id),
        sb.from('ts_tests').select('*'),
        sb.from('ts_submissions').select('*').eq('student_id', ME.id)
    ]);
    const T = te.data || [],
        S = sm.data || [];
    SUBS = (en.data || []).map(e => ({
        id: e.subject_id,
        name: e.ts_subjects.name,
        items: NO.map(n => {
            const t = T.find(x => x.subject_id === e.subject_id && x.test_no === n) || null;
            return {
                n,
                t,
                s: t ? S.find(x => x.test_id === t.id) || null : null,
                sub: e.ts_subjects.name
            };
        })
    }));
    sAt = new Date().toLocaleTimeString('en-IN', {
        hour: 'numeric',
        minute: '2-digit'
    });
}

function tStatus(x) {
    const t = x.t,
        s = x.s;
    if (!t || !t.test_date) return {
        k: 'tba',
        label: 'Date to be announced'
    };
    if (s?.status === 'checked') return {
        k: 'checked',
        label: 'Checked: ' + s.marks + (t.max_marks ? '/' + t.max_marks : '')
    };
    if (s) return {
        k: 'sub',
        label: 'Submitted, awaiting check'
    };
    if (t.test_date > today()) return {
        k: 'up',
        label: 'Opens ' + fmtD(t.test_date)
    };
    return {
        k: 'open',
        label: 'Open now'
    };
}

function testRow(x) {
    const st = tStatus(x),
        t = x.t;
    return `<div class="ts-row"><div class="ts-no">T${x.n}</div>
    <div class="ts-inf"><b>${esc(x.sub)}, Test ${x.n}</b><p class="mute">${t?.test_date ? fmtD(t.test_date) : 'Date to be announced'}${t?.title ? ' · ' + esc(t.title) : ''}</p></div>
    <span class="ts-pill ${st.k}">${esc(st.label)}</span>
    ${t?.test_date ? `<button class="btn sm ${st.k === 'open' ? '' : 'soft'}" data-open="${t.id}" type="button">${st.k === 'checked' ? 'View result' : st.k === 'open' ? 'Open test' : 'Details'}</button>` : ''}</div>`;
}

function renderStudent() {
    setNav('#vStudent', sView);
    const all = SUBS.flatMap(s => s.items),
        up = all.filter(x => x.t?.test_date && !x.s && x.t.test_date >= today()).sort((a, b) => a.t.test_date.localeCompare(b.t.test_date));
    if (sView === 'tests') {
        $('#sMain').innerHTML = `<h2>My tests</h2><div class="d-subs">${SUBS.map(s => {
      const c = s.items.filter(x => x.s?.status === 'checked').length;
      return `<div class="d-sub"><header>${ring(c * 20)}<div><h3>${esc(s.name)}</h3><p class="mute">${c} of 5 tests checked</p></div></header>${s.items.map(testRow).join('')}</div>`;
    }).join('') || '<div class="d-empty">No subjects yet.</div>'}</div>`;
        return;
    }
    if (sView === 'calendar') {
        const has = {};
        all.forEach(x => {
            if (x.t?.test_date) has[x.t.test_date] = 1;
        });
        const list = calSel ? all.filter(x => x.t?.test_date === calSel) : up;
        $('#sMain').innerHTML = `<h2>Test calendar</h2><div class="d-calwrap">${calHTML(has)}<div><h3 style="margin-bottom:.8rem">${calSel ? fmtD(calSel) : 'Upcoming tests'}</h3>
      ${list.map(testRow).join('') || '<div class="d-empty">No tests on this date.</div>'}</div></div>`;
        return;
    }
    const checked = all.filter(x => x.s?.status === 'checked'),
        scored = checked.filter(x => +x.t.max_marks > 0),
        avg = scored.length ? Math.round(scored.reduce((a, x) => a + x.s.marks / x.t.max_marks * 100, 0) / scored.length) : null,
        nx = up[0];
    $('#sMain').innerHTML = `<div class="d-hero"><div><h1>${hello()}, ${esc(ME.first_name)}</h1><p>Your tests, dates and results show up here. Last checked ${sAt}.</p></div>
    <button class="btn sm soft" data-refresh type="button">Refresh</button></div>
    <div class="d-stats">
      <div class="d-stat"><b>${SUBS.length}</b><span>Subjects enrolled</span></div>
      <div class="d-stat"><b>${checked.length}/${SUBS.length * 5}</b><span>Tests checked</span></div>
      <div class="d-stat"><b>${avg === null ? '-' : avg + '%'}</b><span>Average score</span></div>
      <div class="d-stat"><b>${nx ? fmtD(nx.t.test_date) : 'None'}</b><span>${nx ? 'Next test: ' + esc(nx.sub) + ' T' + nx.n : 'No test scheduled'}</span></div></div>
    <div class="d-cols"><div><h2>Upcoming tests</h2>${up.slice(0, 4).map(testRow).join('') || '<div class="d-empty">No upcoming tests yet.</div>'}</div>
    <div><h2>Subject progress</h2>${SUBS.map(s => {
      const c = s.items.filter(x => x.s?.status === 'checked').length;
      return `<button class="d-mini" data-go="tests" type="button">${ring(c * 20)}<span><b class="n">${esc(s.name)}</b><p class="mute">${c} of 5 tests checked</p></span></button>`;
    }).join('') || '<div class="d-empty">No subjects yet.</div>'}</div></div>`;
}
async function studentView() {
    show('vStudent');
    $('#vStudent').innerHTML = shell('s', ME.first_name + ' ' + ME.last_name, `Grade ${ME.grade}, ${ME.board}`,
        [
            ['home', 'Overview', 'home'],
            ['tests', 'My tests', 'file'],
            ['calendar', 'Test calendar', 'cal']
        ],
        'Any query? <button type="button" class="d-link" data-contact>Contact us</button> for phone and email.');
    await loadStudent();
    sView = 'home';
    renderStudent();
}
setInterval(async () => {
    if (ME?.role === 'student' && !document.hidden && $('#tview').hidden) {
        await loadStudent();
        renderStudent();
    }
}, 60000);

/* ---- test view: protected paper + upload + result ---- */
const findItem = id => SUBS.flatMap(s => s.items).find(i => i.t?.id === id);
const closeTest = () => {
    $('#tview').hidden = true;
    $('#tvBody').innerHTML = '';
    document.body.classList.remove('no-scroll');
    CURID = null;
};

async function openTest(tid) {
    const x = findItem(tid);
    if (!x) return;
    CURID = tid;
    const t = x.t,
        s = x.s,
        isOpen = t.test_date <= today();
    let h = `<h2>${esc(x.sub)}, Test ${x.n}</h2><p class="mute">${fmtD(t.test_date)}${t.title ? ' · ' + esc(t.title) : ''}${t.max_marks ? ' · Maximum marks ' + t.max_marks : ''}</p>`;
    if (isOpen) h += `<h3>Question paper</h3><div class="tv-wrap" id="tvWrap"><p class="mute">Loading the paper...</p></div>
    <p class="mute tv-note">This paper is only for you. Screenshots, downloads and printing are not allowed, and your name is marked on every page.</p>`;
    else h += `<div class="d-empty" style="margin-top:1rem">This test opens on <b>${fmtD(t.test_date)}</b>. The question paper will appear here that day.</div>`;
    if (s?.status === 'checked') {
        h += `<h3>Your result</h3><div class="tv-res"><b class="m">${s.marks}${t.max_marks ? ' / ' + t.max_marks : ''} marks</b>
      ${s.feedback ? `<pre>${esc(s.feedback)}</pre>` : ''}
      ${s.checked_path ? `<p style="margin:.8rem 0 0"><button class="btn sm" data-checked="${s.id}" type="button">View checked copy</button></p>` : ''}</div>`;
    } else if (isOpen) {
        h += `<h3>Upload your answer</h3><div class="ts-up">
      <p class="mute">${s ? 'Submitted: ' + esc(s.file_name || 'file') + '. Uploading again replaces it until it is checked.' : 'Write your answers on paper, then upload a PDF or clear photos (JPG or PNG, up to 15 MB).'}</p>
      <div class="row2"><input type="file" id="upFile" accept=".pdf,.jpg,.jpeg,.png,image/*"><button class="btn sm" id="upGo" type="button">${s ? 'Upload again' : 'Upload answer'}</button></div>
      <p class="err" id="upErr" role="alert"></p></div>`;
    }
    $('#tvBody').innerHTML = h;
    $('#tview').hidden = false;
    document.body.classList.add('no-scroll');
    if (isOpen) loadPaper(t);
}

async function loadPaper(t) {
    const w = $('#tvWrap');
    try {
        if (!t.paper_path) throw new Error('The question paper has not been uploaded yet.');
        const {
            data,
            error
        } = await sb.storage.from('ts-papers').createSignedUrl(t.paper_path, 120);
        if (error) throw error;
        const buf = await (await fetch(data.signedUrl)).arrayBuffer();
        pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
        const pdf = await pdfjsLib.getDocument({
            data: buf
        }).promise;
        if (!$('#tvWrap')) return;
        w.textContent = '';
        const mark = `${ME.first_name} ${ME.last_name} · ${ME.username} · ${today()}`,
            dpr = Math.min(window.devicePixelRatio || 1, 2),
            width = Math.min(w.clientWidth - 16 || 800, 900);
        for (let i = 1; i <= pdf.numPages; i++) {
            const page = await pdf.getPage(i),
                base = page.getViewport({
                    scale: 1
                }),
                vp = page.getViewport({
                    scale: width / base.width * dpr
                }),
                c = document.createElement('canvas');
            c.width = vp.width;
            c.height = vp.height;
            c.style.width = vp.width / dpr + 'px';
            const ctx = c.getContext('2d');
            await page.render({
                canvasContext: ctx,
                viewport: vp
            }).promise;
            // naam ka watermark canvas par hi chhapa jata hai
            ctx.save();
            ctx.globalAlpha = .13;
            ctx.fillStyle = '#0f2a44';
            ctx.font = `bold ${20 * dpr}px sans-serif`;
            ctx.rotate(-.5);
            for (let y = -vp.width; y < vp.height + vp.width; y += 130 * dpr)
                for (let xx = -vp.width; xx < vp.width * 1.5; xx += 420 * dpr) ctx.fillText(mark, xx, y);
            ctx.restore();
            w.appendChild(c);
        }
    } catch (e) {
        if ($('#tvWrap')) w.innerHTML = `<div class="d-empty">Could not load the paper. ${esc(e.message || '')}</div>`;
    }
}

// Screenshot/copy/print rokne ki koshish (browser mein poori tarah roka nahi ja sakta)
const tvOpen = () => !$('#tview').hidden;
const hideNow = () => {
    const w = $('#tvWrap');
    if (!w) return;
    w.classList.add('tv-hide');
    setTimeout(() => w.classList.remove('tv-hide'), 1500);
};
document.addEventListener('keydown', e => {
    if (!tvOpen()) return;
    const k = (e.key || '').toLowerCase();
    if (e.key === 'PrintScreen' || ((e.ctrlKey || e.metaKey) && ['p', 's', 'c', 'u'].includes(k)) || (e.metaKey && e.shiftKey && ['3', '4', '5'].includes(k))) {
        e.preventDefault();
        hideNow();
        try {
            navigator.clipboard.writeText('Not allowed');
        } catch {}
    }
}, true);
document.addEventListener('keyup', e => {
    if (tvOpen() && e.key === 'PrintScreen') {
        hideNow();
        try {
            navigator.clipboard.writeText('Not allowed');
        } catch {}
    }
}, true);
document.addEventListener('contextmenu', e => {
    if (tvOpen()) e.preventDefault();
});
document.addEventListener('dragstart', e => {
    if (tvOpen()) e.preventDefault();
});
document.addEventListener('copy', e => {
    if (tvOpen()) e.preventDefault();
});
window.addEventListener('blur', () => {
    if (tvOpen()) $('#tvWrap')?.classList.add('tv-hide');
});
window.addEventListener('focus', () => $('#tvWrap')?.classList.remove('tv-hide'));
document.addEventListener('visibilitychange', () => {
    if (tvOpen()) document.hidden ? $('#tvWrap')?.classList.add('tv-hide') : $('#tvWrap')?.classList.remove('tv-hide');
});

async function doUpload() {
    const f = $('#upFile').files[0],
        err = m => {
            $('#upErr').textContent = m;
        };
    err('');
    if (!f) return err('Choose your answer file first.');
    if (f.size > 15 * 1024 * 1024) return err('The file must be under 15 MB.');
    const ext = (f.name.split('.').pop() || '').toLowerCase().replace(/[^a-z0-9]/g, '');
    if (!['pdf', 'jpg', 'jpeg', 'png'].includes(ext)) return err('Upload a PDF, JPG or PNG file.');
    $('#upGo').disabled = true;
    const path = `${ME.id}/${CURID}_${Date.now()}.${ext}`;
    const up = await sb.storage.from('ts-answers').upload(path, f, {
        contentType: f.type || undefined
    });
    if (up.error) {
        $('#upGo').disabled = false;
        return err('Upload failed. Please try again.');
    }
    const r = await sb.rpc('ts_submit', {
        p_test: CURID,
        p_path: path,
        p_name: f.name
    });
    if (r.error) {
        $('#upGo').disabled = false;
        return err(r.error.message);
    }
    toast('Answer uploaded. Your teacher will check it.');
    const id = CURID;
    await loadStudent();
    renderStudent();
    openTest(id);
}

$('#tview').addEventListener('click', async e => {
    if (e.target.closest('#tvClose') || e.target === $('#tview')) return closeTest();
    if (e.target.closest('#upGo')) return doUpload();
    const c = e.target.closest('[data-checked]');
    if (c) {
        const s = SUBS.flatMap(x => x.items).find(i => i.s?.id === +c.dataset.checked)?.s,
            w = window.open('', '_blank');
        const {
            data,
            error
        } = await sb.storage.from('ts-checked').createSignedUrl(s.checked_path, 120);
        if (error) {
            w?.close();
            return toast('Could not open the checked copy.');
        }
        if (w) w.location = data.signedUrl;
        else location.href = data.signedUrl;
    }
});
document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && tvOpen()) closeTest();
});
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
    const op = e.target.closest('[data-open]');
    if (op) return openTest(+op.dataset.open);
    if (e.target.closest('[data-refresh]')) {
        await loadStudent();
        renderStudent();
        return toast('Updated');
    }
    const mv = e.target.closest('[data-mv]'),
        dy = e.target.closest('[data-day]');
    if (mv) {
        calMove(mv.dataset.mv);
        renderStudent();
    } else if (dy) {
        calSel = calSel === dy.dataset.day ? '' : dy.dataset.day;
        renderStudent();
    }
});

/* ============================ 4) TEACHER VIEW ============================ */
let TD = null,
    tView = 'cal',
    tDay = today(),
    tF = {
        status: 'submitted',
        sub: ''
    };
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
    TD = await rpcT('ts_t_data');
};
const signT = async (kind, ref, filename) => {
    const {
        data,
        error
    } = await sb.functions.invoke('ts-teacher-sign', {
        body: {
            u: TC.u,
            p: TC.p,
            kind,
            ref,
            filename
        }
    });
    if (error || data?.error) throw new Error(await fnErr(error, data, 'Could not prepare the file.'));
    return data;
};
const tRun = async fn => {
    try {
        await fn();
    } catch (e) {
        alert(e.message || 'Something went wrong.');
    }
};
const subName = id => TD.subjects.find(s => s.id === id)?.name || '';
const stuName = id => TD.students.find(s => s.id === id)?.name || 'Student';
const testOf = id => TD.tests.find(t => t.id === id);
const subInfo = id => TD.subjects.find(s => s.id === id) || {};
const gbTag = id => {
  const s = subInfo(id);
  return s.grade ? `<span class="gb">Class ${esc(s.grade)} · ${esc(s.board)}</span>` : '';
};
const subText = id => {
  const s = subInfo(id);
  return (s.name || '') + (s.grade ? ` (Class ${s.grade} ${s.board})` : '');
};

function dayPanel() {
  const list = TD.tests.filter(t => t.test_date === tDay);
  return `<h3 style="margin-bottom:.8rem">${fmtD(tDay)}</h3>
    ${list.map(t => `<div class="ts-row"><div class="ts-no">T${t.test_no}</div><div class="ts-inf"><b>${esc(subName(t.subject_id))}, Test ${t.test_no}</b>${gbTag(t.subject_id)}<p class="mute">${esc(t.title || '')}${t.max_marks ? ' Max marks ' + t.max_marks : ''}</p></div>
      <span class="ts-pill ${t.published ? 'checked' : 'tba'}">${t.published ? 'Visible to students' : 'Hidden'}</span></div>`).join('') || '<div class="d-empty">No test on this date.</div>'}
    <h2 class="sec">Schedule a test on ${fmtD(tDay)}</h2><div class="d-card"><div class="d-form">
      <div class="fld full"><label for="qsTest">Which test?</label><select id="qsTest">${TD.tests.map(t => `<option value="${t.id}">${esc(subText(t.subject_id))}, Test ${t.test_no}${t.test_date ? ' (now ' + fmtD(t.test_date) + ')' : ''}</option>`).join('')}</select></div></div>
      <p class="mute">Students can see the test only after you upload its paper and tick "Visible to students" on the Tests page.</p>
      <button class="btn" id="qsGo" type="button">Schedule test</button></div>`;
}
const stuChips = sid => TD.subjects.filter(s => (TD.students.find(x => x.id === sid)?.subject_ids || []).includes(s.id)).map(s =>
    `<div style="margin-top:.5rem"><b style="color:var(--navy)">${esc(s.name)}</b>${gbTag(s.id)}<div class="ts-chips">${TD.tests.filter(t => t.subject_id === s.id).map(t => {
    const sb2 = TD.submissions.find(x => x.student_id === sid && x.test_id === t.id);
    return `<span class="d ${sb2?.status === 'checked' ? 'c' : sb2 ? 's' : ''}">T${t.test_no}: ${sb2?.status === 'checked' ? sb2.marks : sb2 ? 'submitted' : '-'}</span>`;
  }).join('')}</div></div>`).join('');

function renderTeacher() {
    setNav('#vTeacher', tView); 
    const toCheck = TD.submissions.filter(s => s.status === 'submitted').length;
    if (tView === 'cal') {
        const has = {};
        TD.tests.forEach(t => {
            if (t.test_date) has[t.test_date] = 1;
        });
        calSel = tDay;
        $('#tMain').innerHTML = `<div class="d-hero"><div><h1>${hello()}, ${esc(TD.teacher.name)}</h1><p>Set test dates, upload papers and check answers here. Students see a test only after you tick "Visible to students".</p></div>
      <button class="btn sm soft" data-refresh type="button">Refresh</button></div>
      <div class="d-stats"><div class="d-stat"><b>${TD.students.length}</b><span>Students</span></div><div class="d-stat"><b>${TD.subjects.length}</b><span>Subjects you teach</span></div>
      <div class="d-stat"><b>${TD.tests.filter(t => t.test_date).length}</b><span>Tests with a date</span></div><div class="d-stat"><b>${toCheck}</b><span>Answers to check</span></div></div>
      <div class="d-calwrap">${calHTML(has)}<div>${TD.subjects.length ? dayPanel() : '<div class="d-empty">No test series subject is assigned to you yet.</div>'}</div></div>`;
     } else if (tView === 'tests') {
    $('#tMain').innerHTML = `<h2>Tests</h2>` + (TD.subjects.map(s => `<div class="d-card"><h3 style="margin-bottom:.4rem">${esc(s.name)} <span class="gb">Class ${esc(s.grade)} · ${esc(s.board)}</span></h3>
      ${TD.tests.filter(t => t.subject_id === s.id).map(t => `<div class="tt-row" data-t="${t.id}">
        <div class="tt-head"><b class="tt-n">Test ${t.test_no}</b><span class="ts-pill ${t.has_paper ? 'checked' : 'tba'}">${t.has_paper ? 'Paper uploaded' : 'No paper yet'}</span>${t.published ? '<span class="ts-pill sub">Visible to students</span>' : ''}</div>
        <div class="tt-fields">
          <label class="tf">Title (optional)<input class="tt-title" value="${esc(t.title || '')}"></label>
          <label class="tf">Test date<input type="date" class="tt-date" value="${esc(t.test_date || '')}"></label>
          <label class="tf">Max marks<input type="number" class="tt-max" min="0" step="0.5" value="${t.max_marks ?? ''}"></label>
        </div>
        <div class="tt-acts">
          <label class="btn sm soft">${t.has_paper ? 'Replace paper (PDF)' : 'Upload paper (PDF)'}<input type="file" class="tt-paper" accept="application/pdf"></label>
          ${t.has_paper ? '<button class="btn sm soft" data-delpaper type="button">Delete paper</button>' : ''}
          <label class="chk"><input type="checkbox" class="tt-pub" ${t.published ? 'checked' : ''}> Visible to students</label>
          <button class="btn sm" data-savet type="button">Save</button>
        </div></div>`).join('')}</div>`).join('') || '<div class="d-empty">No test series subject is assigned to you yet.</div>');
  } else if (tView === 'subs') {
        const list = TD.submissions.filter(s => (tF.status === 'all' || s.status === tF.status) && (!tF.sub || testOf(s.test_id)?.subject_id === tF.sub));
        $('#tMain').innerHTML = `<h2>Answers to check</h2><div class="d-card"><div class="d-form">
      <div class="fld"><label for="fStatus">Show</label><select id="fStatus"><option value="submitted" ${tF.status === 'submitted' ? 'selected' : ''}>Waiting to be checked</option><option value="checked" ${tF.status === 'checked' ? 'selected' : ''}>Already checked</option><option value="all" ${tF.status === 'all' ? 'selected' : ''}>All</option></select></div>
      <div class="fld"><label for="fSub">Subject</label><select id="fSub"><option value="">All my subjects</option>${TD.subjects.map(s => `<option value="${esc(s.id)}" ${tF.sub === s.id ? 'selected' : ''}>${esc(s.name)} (${esc(s.grade)} ${esc(s.board)})</option>`).join('')}</select></div></div></div>
      ${list.map(s => {
        const t = testOf(s.test_id);
        return `<div class="d-card ts-sub" data-sid="${s.id}"><div class="top"><div><b>${esc(stuName(s.student_id))}</b>${gbTag(t?.subject_id)}<p class="mute" style="margin:0">${esc(subName(t?.subject_id))}, Test ${t?.test_no} · uploaded ${new Date(s.submitted_at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</p></div>
          <div><span class="ts-pill ${s.status === 'checked' ? 'checked' : 'sub'}">${s.status === 'checked' ? 'Checked' : 'Waiting'}</span> <button class="btn sm soft" data-dl="answer-down" type="button">Open student's answer</button></div></div>
          <div class="f3"><div class="fld"><label>Marks${t?.max_marks ? ' (max ' + t.max_marks + ')' : ''}</label><input type="number" class="sb-marks" min="0" step="0.5" value="${s.marks ?? ''}"></div>
          <div class="fld"><label>Feedback for the student</label><textarea class="sb-fb" placeholder="What went well, and where the mistakes are">${esc(s.feedback || '')}</textarea></div>
          <div class="fld"><label>Checked copy (PDF or image)${s.checked_name ? ': ' + esc(s.checked_name) : ''}</label><input type="file" class="sb-file" accept=".pdf,.jpg,.jpeg,.png"></div></div>
          <button class="btn" data-savesub type="button">${s.status === 'checked' ? 'Update result' : 'Save result'}</button>
          ${s.checked_name ? ' <button class="btn soft" data-dl="checked-down" type="button">Open checked copy</button>' : ''}</div>`;
      }).join('') || '<div class="d-empty">Nothing here right now.</div>'}`;
    } else {
        $('#tMain').innerHTML = `<h2>Students</h2>${TD.students.map(s => `<div class="d-card"><div class="d-me" style="border:0;padding:0;margin:0"><div class="d-av">${esc((s.name || '?')[0].toUpperCase())}</div><div><b>${esc(s.name)}</b><small>Grade ${esc(s.grade)}, ${esc(s.username)}</small></div></div>${stuChips(s.id)}</div>`).join('') || '<div class="d-empty">No students yet.</div>'}`;
    }
}
async function teacherView(data) {
    show('vTeacher');
    TD = data;
    tView = 'cal';
    tDay = today();
    calSel = tDay;
    $('#vTeacher').innerHTML = shell('t', TD.teacher.name, 'Teaches ' + (TD.subjects.map(s => `${s.name} (${s.grade} ${s.board})`).join(', ') || 'no subject yet'),
        [
            ['cal', 'Calendar', 'cal'],
            ['tests', 'Tests', 'file'],
            ['subs', 'Check answers', 'book'],
            ['students', 'Students', 'users']
        ], 'Marks, feedback and checked copies you save are shown to the student.');
    renderTeacher();
}
const openUrl = async (kind, id) => {
    const w = window.open('', '_blank');
    try {
        const r = await signT(kind, id);
        if (w) w.location = r.url;
        else location.href = r.url;
    } catch (e) {
        w?.close();
        alert(e.message);
    }
};
$('#vTeacher').addEventListener('change', async e => {
    const t = e.target;
    if (t.id === 'fStatus') {
        tF.status = t.value;
        return renderTeacher();
    }
    if (t.id === 'fSub') {
        tF.sub = t.value;
        return renderTeacher();
    }
      if (t.classList.contains('tt-paper')) {
    const row = t.closest('.tt-row'),
      tid = +row.dataset.t,
      f = t.files[0];
    if (!f) return;
    if (f.type !== 'application/pdf' && !/\.pdf$/i.test(f.name)) return alert('Upload the question paper as a PDF.');
    const q = c => row.querySelector(c),
      vals = {
        tid,
        ttl: q('.tt-title').value.trim(),
        d: q('.tt-date').value || null,
        mx: q('.tt-max').value === '' ? null : +q('.tt-max').value,
        pub: q('.tt-pub').checked
      };
    toast('Uploading the paper...');
    await tRun(async () => {
      const sg = await signT('paper-up', tid, f.name);
      const up = await sb.storage.from('ts-papers').uploadToSignedUrl(sg.path, sg.token, f, {
        contentType: 'application/pdf'
      });
      if (up.error) throw up.error;
      await rpcT('ts_t_set_paper', {
        tid,
        path: sg.path
      });
      await rpcT('ts_t_set_test', vals); // row ki date/title/visible bhi saath save
      await tReload();
      renderTeacher();
      toast('Paper uploaded and saved');
    });
  }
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
        calMove(mv.dataset.mv);
        return renderTeacher();
    }
    const dy = e.target.closest('[data-day]');
    if (dy) {
        tDay = dy.dataset.day;
        return renderTeacher();
    }
    if (e.target.id === 'qsGo') {
        const t = testOf(+$('#qsTest').value);
        return tRun(async () => {
            await rpcT('ts_t_set_test', {
                tid: t.id,
                ttl: t.title,
                d: tDay,
                mx: t.max_marks,
                pub: t.published
            });
            await tReload();
            renderTeacher();
            toast('Date set');
        });
    }
      const dp = e.target.closest('[data-delpaper]');
  if (dp) {
    const tid = +dp.closest('.tt-row').dataset.t;
    if (!confirm('Is test ka question paper delete karna hai? Student ko ye test dikhna band ho jayega.')) return;
    return tRun(async () => {
      await rpcT('ts_t_delete_paper', {
        tid
      });
      await tReload();
      renderTeacher();
      toast('Paper deleted');
    });
  }
    const sv = e.target.closest('[data-savet]');
    if (sv) {
        const row = sv.closest('.tt-row'),
            q = c => row.querySelector(c);
        return tRun(async () => {
            await rpcT('ts_t_set_test', {
                tid: +row.dataset.t,
                ttl: q('.tt-title').value.trim(),
                d: q('.tt-date').value || null,
                mx: q('.tt-max').value === '' ? null : +q('.tt-max').value,
                pub: q('.tt-pub').checked
            });
            await tReload();
            renderTeacher();
            toast('Saved');
        });
    }
    const dl = e.target.closest('[data-dl]');
    if (dl) return openUrl(dl.dataset.dl, +dl.closest('.ts-sub').dataset.sid);
    const ss = e.target.closest('[data-savesub]');
    if (ss) {
        const card = ss.closest('.ts-sub'),
            sid = +card.dataset.sid,
            q = c => card.querySelector(c),
            f = q('.sb-file').files[0];
        const mk = q('.sb-marks').value;
        if (mk === '') return alert('Enter the marks.');
        return tRun(async () => {
            let cpath = null,
                cname = null;
            if (f) {
                toast('Uploading the checked copy...');
                const sg = await signT('checked-up', sid, f.name);
                const up = await sb.storage.from('ts-checked').uploadToSignedUrl(sg.path, sg.token, f, {
                    contentType: f.type || undefined
                });
                if (up.error) throw up.error;
                cpath = sg.path;
                cname = f.name;
            }
            await rpcT('ts_t_mark', {
                sid,
                mk: +mk,
                fb: q('.sb-fb').value.trim(),
                cpath,
                cname
            });
            await tReload();
            renderTeacher();
            toast('Result saved. The student can see it now.');
        });
    }
});

/* ---- Contact button ---- */
document.addEventListener('click', e => {
    if (e.target.closest('#contactBtn, [data-contact]')) $('#contact').scrollIntoView({
        behavior: 'smooth'
    });
});

/* ================================= START ================================= */
(async () => {
    updateBoardOptions();
    const tk = localStorage.getItem('tsT');
    if (tk) {
        const r = await sb.rpc('ts_t_data', {
            u: '__t',
            p: tk
        });
        if (r.data && !r.data.error) {
            TC = {
                u: '__t',
                p: tk
            };
            ME = {
                role: 'teacher'
            };
            $('#loginBtn').textContent = 'Logout';
            return teacherView(r.data);
        }
        if (!r.error) localStorage.removeItem('tsT');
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