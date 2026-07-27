// --- AUDIO SYSTEM ---
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
function sound(type) {
    if(audioCtx.state === 'suspended') audioCtx.resume();
    const o = audioCtx.createOscillator(); const g = audioCtx.createGain();
    o.connect(g); g.connect(audioCtx.destination);
    const now = audioCtx.currentTime;
    if(type==='click'){ o.type='square'; o.frequency.setValueAtTime(200,now); g.gain.setValueAtTime(0.05,now); g.gain.linearRampToValueAtTime(0,now+0.1); o.start(); o.stop(now+0.1); }
    else if(type==='hover'){ o.type='sine'; o.frequency.setValueAtTime(400,now); g.gain.setValueAtTime(0.02,now); g.gain.linearRampToValueAtTime(0,now+0.05); o.start(); o.stop(now+0.05); }
    else if(type==='error'){ o.type='sawtooth'; o.frequency.setValueAtTime(100,now); g.gain.setValueAtTime(0.1,now); g.gain.linearRampToValueAtTime(0,now+0.3); o.start(); o.stop(now+0.3); }
}

// --- INIT ---
window.addEventListener('load', () => {
    const tl = gsap.timeline();
    tl.to(".splash-title", { opacity: 1, y: 0, duration: 1 })
      .to(".loading-text", { text: "CLOUD SYNCED", duration: 0.5 })
      .to(".splash-overlay", { opacity: 0, delay: 0.5, onComplete:()=>document.getElementById('splash').style.display='none' })
      .to(".app-container", { opacity: 1, scale: 1, duration: 0.5, ease: "back.out" });
    VanillaTilt.init(document.getElementById('appCard'));
});

// Cursor
document.addEventListener('mousemove', (e) => {
    const glow = document.getElementById('cursor-glow');
    glow.style.left = e.clientX + 'px'; glow.style.top = e.clientY + 'px';
});


// ==========================================
// API SETUP (YAHAN APNI KEY DALEIN)
// ==========================================
// Is 'secret' ki jagah apni ConvertAPI key paste karein
let convertApi = ConvertApi.auth({ secret: 'q8nC0soldskYA9blGtMjvtszzNNe1Db8' }); 


const ui = {
    drop: document.getElementById('dropArea'), input: document.getElementById('fileInput'),
    panel: document.getElementById('controlPanel'), hud: document.getElementById('hudLoader'),
    success: document.getElementById('successView'), name: document.getElementById('fileName'),
    size: document.getElementById('fileSize'), sel: document.getElementById('formatSelect'),
    perc: document.getElementById('percentText'), status: document.getElementById('statusText'),
    convBtn: document.getElementById('convertBtn'), dlBtn: document.getElementById('downloadBtn'),
    error: document.getElementById('errorMsg')
};
let currFile = null, resUrl = null;

ui.drop.addEventListener('click', () => { sound('click'); ui.input.click(); });
ui.input.addEventListener('change', (e) => loadFile(e.target.files[0]));

function loadFile(f) {
    if(!f) return;
    if (!f.type.match(/^(image|video|audio)\//)) {
        sound('error'); ui.error.style.display = 'block';
        gsap.to(".app-container", { x: 10, duration: 0.1, yoyo: true, repeat: 5 });
        setTimeout(() => ui.error.style.display = 'none', 3000); return;
    }
    
    currFile = f; sound('click');
    gsap.to(ui.drop, { height: 0, opacity: 0, padding: 0, overflow:'hidden', duration: 0.3 });
    ui.panel.style.display = 'block'; gsap.from(ui.panel, { y: 20, opacity: 0, duration: 0.3 });

    ui.name.innerText = f.name;
    ui.size.innerText = (f.size/1024/1024).toFixed(2) + " MB";
    
    ui.sel.innerHTML = '<option value="" disabled selected>SELECT FORMAT</option>';
    const ext = f.name.split('.').pop().toLowerCase();
    let ops = [];
    
    if(f.type.startsWith('image')) ops = ['png', 'jpeg', 'webp', 'pdf', 'bmp'].filter(e => e!==ext);
    else if(f.type.startsWith('video')) ops = ['mp4', 'mp3', 'gif', 'wav', 'aac', 'avi'].filter(e => e!==ext);
    else if(f.type.startsWith('audio')) ops = ['mp3', 'wav', 'aac', 'flac', 'ogg'].filter(e => e!==ext);
    
    ops.forEach(x => {
        let o = document.createElement('option'); o.value = x; o.innerText = x.toUpperCase(); ui.sel.appendChild(o);
    });
}

ui.convBtn.addEventListener('click', async () => {
    if(!ui.sel.value) return;
    ui.panel.style.display = 'none'; ui.hud.style.display = 'block';
    
    const tgt = ui.sel.value;

    try {
        // --- HYBRID LOGIC ---
        // Image & PDF: Local (Browser)
        // Video & Audio: Cloud (API)
        
        if (currFile.type.startsWith('image') && tgt !== 'pdf' && tgt !== 'bmp') {
            ui.status.innerText = "LOCAL PROCESSING...";
            await imgConv(tgt);
        } else if (tgt === 'pdf' && currFile.type.startsWith('image')) {
            ui.status.innerText = "GENERATING PDF...";
            await pdfConv();
        } else {
            ui.status.innerText = "UPLOADING TO SERVER...";
            await cloudConv(tgt);
        }
    } catch(e) {
        console.error(e);
        alert("Conversion Failed. Check Internet Connection.");
        resetApp();
    }
});

// Local Image
async function imgConv(fmt) {
    return new Promise(r => {
        const rd = new FileReader();
        rd.onload = e => {
            const i = new Image();
            i.onload = () => {
                const c = document.createElement('canvas'); c.width=i.width; c.height=i.height;
                c.getContext('2d').drawImage(i,0,0);
                resUrl = c.toDataURL('image/'+fmt);
                finish(fmt); r();
            }; i.src = e.target.result;
        }; rd.readAsDataURL(currFile);
    });
}

// Local PDF
async function pdfConv() {
    return new Promise(r => {
        const rd = new FileReader();
        rd.onload = e => {
            const { jsPDF } = window.jspdf; const doc = new jsPDF();
            const p = doc.getImageProperties(e.target.result);
            const w = doc.internal.pageSize.getWidth(); const h = (p.height*w)/p.width;
            doc.addImage(e.target.result,'JPEG',0,0,w,h);
            resUrl = doc.output('bloburl'); finish('pdf'); r();
        }; rd.readAsDataURL(currFile);
    });
}

// Cloud Video/Audio
async function cloudConv(ext) {
    let p = 0;
    const interval = setInterval(() => { if(p<90) p+=1; ui.perc.innerText = p+'%'; }, 300);

    let params = convertApi.createParams();
    params.add('File', currFile);
    
    // Call API
    let result = await convertApi.convert(ext, params);
    
    clearInterval(interval);
    ui.perc.innerText = '100%';
    ui.status.innerText = "DOWNLOADING...";
    
    // Fetch result as blob to allow download
    let fileUrl = result.files[0].Url;
    let response = await fetch(fileUrl);
    let blob = await response.blob();
    resUrl = URL.createObjectURL(blob);
    
    finish(ext);
}

function finish(ext) {
    ui.hud.style.display = 'none'; ui.success.style.display = 'block';
    confetti({ particleCount: 150, spread: 70, colors: ['#00ffd5', '#bd00ff'] });
    ui.dlBtn.onclick = () => {
        const a = document.createElement('a'); a.href = resUrl; a.download = `converted.${ext}`;
        document.body.appendChild(a); a.click(); document.body.removeChild(a);
    };
}

function resetApp() {
    ui.input.value = ''; currFile = null; ui.success.style.display = 'none'; ui.panel.style.display = 'none';
    gsap.to(ui.drop, { height:'auto', opacity:1, padding:'40px 20px', duration:0.3 });
    ui.perc.innerText = '0%'; ui.status.innerText = "PROCESSING...";
}