// Shared: Supabase client, helpers and the COURSE CATALOGUE (edit this to change boards, grades, subjects)
// Each browser TAB keeps its own login (sessionStorage), so a student in one tab and a teacher in another tab never overwrite each other.
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    auth: {
        storage: window.sessionStorage,
        storageKey: 'peakstudy-auth',
        persistSession: true,
        autoRefreshToken: true
    }
});
const $ = s => document.querySelector(s),
    $$ = s => [...document.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;'
} [c]));
const url = u => (/^https?:\/\//.test(u) ? u : 'https://' + u);
const toast = t => {
    let e = $('#toast');
    if (!e) {
        e = document.createElement('div');
        e.id = 'toast';
        document.body.append(e)
    }
    e.textContent = t;
    e.hidden = false;
    clearTimeout(toast.h);
    toast.h = setTimeout(() => e.hidden = true, 3000)
};
const SEN = ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'Economics', 'Accountancy', 'Business Studies', 'English', 'Computer Science'];
const JUN = ['Mathematics', 'Physics', 'Chemistry', 'Biology', 'English', 'Economics', 'Computer Applications', 'Social Science'];
const COURSES = {
    curriculum: {
        name: 'Curriculum',
        icon: '<i class="fa-solid fa-book"></i>',
        desc: 'ISC, CBSE, IB, ICSE and IGCSE board classes',
        levelLabel: 'Board',
        levels: ['ISC', 'CBSE', 'IB', 'ICSE', 'IGCSE'],
        grades: l => ({
            ISC: ['11th', '12th'],
            IB: ['11th', '12th'],
            ICSE: ['9th', '10th'],
            IGCSE: ['9th', '10th']
        } [l] || ['9th', '10th', '11th', '12th']),
        subjects: (l, g) => l === 'IB' ? ['Math AA', 'Math AI', 'Physics', 'Chemistry', 'Biology', 'Economics', 'English', 'Business Management', 'Computer Science'] : ['11th', '12th'].includes(g) ? SEN : JUN
    },
    ap: {
        name: 'AP',
        icon: '<i class="fa-solid fa-graduation-cap"></i>',
        desc: 'Advanced Placement preparation',
        grades: () => ['9th', '10th', '11th', '12th'],
        subjects: () => ['AP Microeconomics', 'AP Macroeconomics', 'AP Calculus AB', 'AP Calculus BC', 'AP Physics 1', 'AP Physics 2', 'AP Physics C: Mechanics', 'AP Physics C: E&M', 'AP Chemistry', 'AP Biology', 'AP Statistics', 'AP Computer Science A', 'AP English Language']
    },
    jee_neet: {
        name: 'JEE / NEET',
        icon: '<i class="fa-duotone fa-solid fa-vial"></i>',
        desc: 'Engineering and medical entrance coaching',
        grades: () => ['11th', '12th', 'Dropper'],
        subjects: () => ['Physics', 'Chemistry', 'Mathematics', 'Biology']
    },
    amu10: {
        name: 'AMU 10th',
        icon: '<i class="fa-solid fa-building-columns"></i>',
        desc: 'AMU class 10 entrance preparation',
        grades: () => ['10th'],
        subjects: () => ['Mathematics', 'Science', 'English', 'Social Science', 'Hindi', 'Urdu']
    },
    amu12: {
        name: 'AMU 12th',
        icon: '<i class="fa-solid fa-building-columns"></i>',
        desc: 'AMU class 12 entrance preparation',
        levelLabel: 'Stream',
        levels: ['Science', 'Commerce', 'Arts'],
        grades: () => ['12th'],
        subjects: l => l === 'Science' ? ['Physics', 'Chemistry', 'Mathematics', 'Biology', 'English'] : l === 'Commerce' ? ['Accountancy', 'Business Studies', 'Economics', 'Mathematics', 'English'] : ['History', 'Political Science', 'Geography', 'Economics', 'English']
    },
    tmua: {
        name: 'TMUA',
        icon: '📐',
        desc: 'Test of Mathematics for University Admission',
        grades: null,
        subjects: () => ['Paper 1: Mathematical Knowledge', 'Paper 2: Mathematical Reasoning']
    },
};