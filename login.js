const err = m => {
    $('#err').textContent = m
};
if (new URLSearchParams(location.search).get('msg') === 'pending') err('Your payment is not verified yet. You can log in once the admin approves it.');
$('#lf').onsubmit = async e => {
    e.preventDefault();
    err('');
    $('#b').disabled = true;
    const r = await sb.auth.signInWithPassword({
        email: (u => u.includes('@') ? u : u + '@peakstudy.app')($('#u').value.trim().toLowerCase()),
        password: $('#p').value
    });
    if (r.error) {
        $('#b').disabled = false;
        return err('Username or password is incorrect.')
    }
    const p = await sb.from('profiles').select('role,payment_status').eq('id', r.data.user.id).single();
    if (p.error || !p.data) {
        await sb.auth.signOut();
        $('#b').disabled = false;
        return err('Account not found. Please contact support.')
    }
    if (p.data.role === 'admin') return location.href = 'staff.html';
    if (p.data.role === 'teacher') return location.href = 'teacher.html';
    if (p.data.payment_status !== 'paid') {
        await sb.auth.signOut();
        $('#b').disabled = false;
        return err('Your payment is not verified yet. You can log in once the admin approves it.')
    }
    location.href = 'dashboard.html';
};