// View-only file viewer (PDF + images drawn on canvas). Students get no link/download button, a watermark and blocked print/save shortcuts. Staff get a Download button.
if (window.pdfjsLib) pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
async function viewFile(path, o = {}) {
    const m = document.createElement('div');
    m.className = 'vwr';
    m.innerHTML = `<div class="vbar"><b>${esc(o.title || 'File')}</b>${o.download ? '<button class="btn sm" id="vdl">Download</button>' : ''}<button class="btn soft sm" id="vx">Close</button></div><div class="vbody" id="vb"><p>Loading...</p></div>`;
    document.body.append(m);
    const guard = e => {
        if ((e.ctrlKey || e.metaKey) && ['s', 'p', 'c', 'u'].includes(e.key.toLowerCase())) e.preventDefault()
    };
    const close = () => {
        m.remove();
        document.removeEventListener('keydown', guard);
        document.body.classList.remove('noprint')
    };
    if (!o.download) {
        document.addEventListener('keydown', guard);
        document.body.classList.add('noprint');
        m.addEventListener('contextmenu', e => e.preventDefault());
        m.addEventListener('dragstart', e => e.preventDefault())
    }
    m.querySelector('#vx').onclick = close;
    const mark = o.mark ? c => {
        const x = c.getContext('2d');
        x.save();
        x.globalAlpha = .13;
        x.fillStyle = '#000';
        x.font = `bold ${Math.max(18, c.width / 22)}px sans-serif`;
        x.rotate(-Math.PI / 6);
        for (let y = 0; y < c.height * 1.6; y += c.height / 4)
            for (let xx = -c.width / 2; xx < c.width; xx += c.width / 1.6) x.fillText(o.mark, xx, y);
        x.restore()
    } : () => {};
    const vb = m.querySelector('#vb');
    try {
        const r = await sb.storage.from('files').download(path);
        if (r.error) throw r.error;
        const blob = r.data;
        if (o.download) m.querySelector('#vdl').onclick = () => {
            const a = document.createElement('a');
            a.href = URL.createObjectURL(blob);
            a.download = path.split('/').pop().replace(/^\d+-/, '');
            a.click()
        };
        vb.innerHTML = '';
        if (/\.pdf$/i.test(path)) {
            const pdf = await pdfjsLib.getDocument({
                data: await blob.arrayBuffer()
            }).promise;
            for (let i = 1; i <= pdf.numPages; i++) {
                const pg = await pdf.getPage(i),
                    vp = pg.getViewport({
                        scale: 1.6
                    }),
                    c = document.createElement('canvas');
                c.width = vp.width;
                c.height = vp.height;
                await pg.render({
                    canvasContext: c.getContext('2d'),
                    viewport: vp
                }).promise;
                mark(c);
                vb.append(c)
            }
        } else {
            const bmp = await createImageBitmap(blob),
                c = document.createElement('canvas');
            c.width = bmp.width;
            c.height = bmp.height;
            c.getContext('2d').drawImage(bmp, 0, 0);
            mark(c);
            vb.append(c)
        }
    } catch (e) {
        vb.innerHTML = `<p>${esc(e.message || 'Could not open the file.')}</p>`
    }
}