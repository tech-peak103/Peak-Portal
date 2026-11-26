let E = []; // chosen courses: {course, level (board/stream/exam), grade, subjects[]}
$('#courses').innerHTML = Object.entries(COURSES).map(([k, c]) => `<a class="cc" href="#register" data-c="${k}"><span>${c.icon}</span><h3>${c.name}</h3><p>${c.desc}</p></a>`).join('');
// $('#courses').insertAdjacentHTML('beforeend', '<a class="cc" href="crash.html"><span><i class="fa-solid fa-bolt"></i></span><h3>Crash Course</h3><p>Board exam crash course with live classes, topic-wise.</p></a>');
$('#courseSel').innerHTML = '<option value="">Select a course</option>' + Object.entries(COURSES).map(([k, c]) => `<option value="${k}">${c.name}</option>`).join('');
const add = k => {
    if (!k || E.some(e => e.course === k)) return;
    E.push({
        course: k,
        level: '',
        grade: '',
        subjects: []
    });
    render()
};
$('#addC').onclick = () => {
    add($('#courseSel').value);
    $('#courseSel').value = ''
};
$$('[data-c]').forEach(a => a.addEventListener('click', () => add(a.dataset.c)));
const sel = (i, k, l, opts, v) => `<label>${l}</label><select data-i="${i}" data-k="${k}"><option value="">Select</option>${opts.map(o => `<option ${o === v ? 'selected' : ''}>${o}</option>`).join('')}</select>`;

function render() {
    $('#picked').innerHTML = E.map((e, i) => {
        const c = COURSES[e.course],
            gl = c.grades ? c.grades(e.level) : [],
            lvlOk = !c.levels || e.level;
        if (lvlOk && gl.length === 1) e.grade = gl[0];
        const gOk = !c.grades || e.grade,
            subs = lvlOk && gOk ? c.subjects(e.level, e.grade) : [];
        return `<div class="pc"><div class="pch"><b>${c.icon} ${c.name}</b><button type="button" class="lnk" data-rm="${i}">Remove</button></div>
      ${c.levels ? sel(i, 'level', c.levelLabel, c.levels, e.level) : ''}
      ${c.grades && lvlOk && gl.length > 1 ? sel(i, 'grade', 'Class / Grade', gl, e.grade) : ''}
      ${lvlOk && gOk ? `<label>Subjects</label><div class="subs">${subs.map(s => `<label class="chk"><input type="checkbox" data-i="${i}" data-sub="${esc(s)}" ${e.subjects.includes(s) ? 'checked' : ''}>${esc(s)}</label>`).join('')}</div>` : ''}</div>`;
    }).join('') || '<p class="mute" style="margin-top:10px">No course added yet.</p>';
}
$('#picked').onchange = ev => {
    const t = ev.target,
        i = +t.dataset.i;
    if (t.dataset.k) {
        E[i][t.dataset.k] = t.value;
        if (t.dataset.k === 'level') E[i].grade = '';
        E[i].subjects = [];
        render()
    } else if (t.dataset.sub) {
        const s = E[i].subjects;
        t.checked ? s.push(t.dataset.sub) : s.splice(s.indexOf(t.dataset.sub), 1)
    }
};
$('#picked').onclick = ev => {
    if (ev.target.dataset.rm != null) {
        E.splice(+ev.target.dataset.rm, 1);
        render()
    }
};
render();
$('#rf').onsubmit = async ev => {
    ev.preventDefault();
    const err = m => {
        $('#err').textContent = m
    };
    err('');
    const d = {
        name: $('#name').value.trim(),
        phone: $('#phone').value.replace(/[\s-]/g, ''),
        email: $('#email').value.trim(),
        address: $('#addr').value.trim(),
        enrollments: E
    };
    if (d.name.length < 2) return err('Please enter the student name.');
    if (!/^\+?\d{8,15}$/.test(d.phone)) return err('Please enter a valid phone number.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return err('Please enter a valid email.');
    if (d.address.length < 8) return err('Please enter the full address.');
    if (!E.length) return err('Please add at least one course.');
    for (const e of E) {
        const c = COURSES[e.course];
        if ((c.levels && !e.level) || (c.grades && !e.grade) || !e.subjects.length) return err(`Complete the details for ${c.name} (choose ${c.levelLabel ? c.levelLabel.toLowerCase() + ', ' : ''}class and at least one subject).`)
    }
    $('#sub').disabled = true;
    $('#sub').textContent = 'Creating your login...';
    const {
        data,
        error
    } = await sb.functions.invoke('register-student', {
        body: d
    });
    $('#sub').disabled = false;
    $('#sub').textContent = 'Submit';
    if (error || data?.error) {
        let m = data?.error || 'Could not register. Please try again.';
        try {
            m = (await error.context.json()).error || m
        } catch {}
        return err(m)
    }
    $('#ru').textContent = data.username;
    $('#rp').textContent = data.password;
    $('#mailNote').textContent = data.emailSent ? `Login details were emailed to ${d.email}.` : 'Email could not be sent right now, so please save the details above.';
    $('#formBox').hidden = true;
    $('#done').hidden = false;
    scrollTo({
        top: $('#register').offsetTop - 20
    });
};