import * as THREE from "./vendor/three.module.min.js";

/* ---------- i18n ---------- */
const T = {
  en: { langBtn:"العربية", eyebrow:"Audio reactive visuals", title:"Watch sound take shape",
    lead:"Bass pulses the scale, mids drive the motion, highs sparkle. Play your own track or let the built in beat show you.",
    demo:"Play demo beat", file:"Upload a song", mic:"Use microphone", note:"Your audio stays in your browser. Nothing is uploaded or recorded.",
    bass:"Bass", mid:"Mid", high:"High", m0:"Galaxy", m1:"Rings", m2:"Morph", srcDemo:"Demo", srcFile:"Song", srcMic:"Mic", sens:"Sensitivity",
    micTitle:"Allow microphone access", micBody:"The visuals will react to sounds your microphone hears. Audio is analysed live in this tab only. It is never recorded, saved or sent anywhere. Your browser will ask for permission next.",
    cancel:"Not now", allow:"Continue",
    sDemo:"Playing the demo beat", sFile:"Playing: ", sMic:"Listening to your microphone", sPaused:"Paused", sEnded:"Track finished. Press play to replay.",
    eDenied:"Microphone permission was denied. Allow it in your browser settings and try again.", eNoMic:"No microphone is available on this device or connection.", eDecode:"This file could not be played. Try an MP3, WAV, OGG or M4A file." },
  ar: { langBtn:"English", eyebrow:"مرئيات تتفاعل مع الصوت", title:"شاهد الصوت وهو يتشكل",
    lead:"الباص يضرب الحجم، والميد يحرك الشكل، والتريبل يلمع. شغل أغنيتك أو اترك الإيقاع الجاهز يعرض لك.",
    demo:"شغل إيقاع تجريبي", file:"ارفع أغنية", mic:"استخدم الميكروفون", note:"الصوت يبقى داخل متصفحك. لا يتم رفع أو تسجيل أي شيء.",
    bass:"باص", mid:"ميد", high:"تريبل", m0:"مجرة", m1:"حلقات", m2:"تحول", srcDemo:"تجريبي", srcFile:"أغنية", srcMic:"ميكروفون", sens:"الحساسية",
    micTitle:"السماح بالوصول للميكروفون", micBody:"ستتفاعل المرئيات مع الأصوات التي يسمعها الميكروفون. يتم تحليل الصوت مباشرة داخل هذه التبويبة فقط، ولا يتم تسجيله أو حفظه أو إرساله لأي جهة. سيطلب المتصفح الإذن بعد ذلك.",
    cancel:"ليس الآن", allow:"متابعة",
    sDemo:"يتم تشغيل الإيقاع التجريبي", sFile:"قيد التشغيل: ", sMic:"أستمع إلى الميكروفون", sPaused:"متوقف مؤقتا", sEnded:"انتهت الأغنية. اضغط تشغيل للإعادة.",
    eDenied:"تم رفض إذن الميكروفون. اسمح به من إعدادات المتصفح وحاول مرة أخرى.", eNoMic:"لا يوجد ميكروفون متاح على هذا الجهاز أو الاتصال.", eDecode:"تعذر تشغيل هذا الملف. جرب ملف MP3 أو WAV أو OGG أو M4A." }
};
let lang = (localStorage.getItem("res-lang") || (navigator.language||"").startsWith("ar") ? "ar" : "en");
if (localStorage.getItem("res-lang")) lang = localStorage.getItem("res-lang");
const $ = s => document.querySelector(s);
let statusKey = null, statusArg = "";
function applyLang(){
  document.documentElement.lang = lang; document.documentElement.dir = lang==="ar"?"rtl":"ltr";
  document.querySelectorAll("[data-i18n]").forEach(e => { e.textContent = T[lang][e.dataset.i18n]; });
  const words=[T[lang].m0,T[lang].m1,T[lang].m2,T[lang].bass,T[lang].mid,T[lang].high];
  const one=words.map(w=>`<span>${w}<i></i></span>`).join("");
  $("#track").innerHTML=one+one+one+one;
  setStatus(statusKey, statusArg); sizeDock();
}
function setStatus(k, arg=""){ statusKey=k; statusArg=arg; $("#status").textContent = k ? T[lang][k]+arg : ""; }
$("#lang").onclick = () => { lang = lang==="en"?"ar":"en"; localStorage.setItem("res-lang", lang); applyLang(); };

/* ---------- audio engine ---------- */
let ctx, analyser, bus, outGain, freq, wave, elSrc, micStream, micSrc, demo = null;
let source = null, paused = false;
const el = $("#el");
function ensureCtx(){
  if (ctx) { if (ctx.state==="suspended" && !paused) ctx.resume(); return; }
  ctx = new (window.AudioContext||window.webkitAudioContext)();
  analyser = ctx.createAnalyser(); analyser.fftSize = 2048; analyser.smoothingTimeConstant = 0.72; analyser.minDecibels = -90; analyser.maxDecibels = -15;
  bus = ctx.createGain(); outGain = ctx.createGain();
  bus.connect(analyser); analyser.connect(outGain); outGain.connect(ctx.destination);
  freq = new Uint8Array(analyser.frequencyBinCount); wave = new Uint8Array(analyser.fftSize);
}
function stopAll(){
  if (demo){ demo.stop(); demo = null; }
  el.pause();
  if (micStream){ micStream.getTracks().forEach(t=>t.stop()); micStream=null; if (micSrc){ micSrc.disconnect(); micSrc=null; } }
  if (ctx) outGain.gain.value = 1;
}
function markSource(s){
  source = s; paused = false; setPlayIcon(false);
  document.querySelectorAll("#sources button").forEach(b => { const on = b.dataset.src===s; b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
}
function setPlayIcon(isPaused){ $("#icPause").hidden = isPaused; $("#icPlay").hidden = !isPaused; $("#play").setAttribute("aria-label", isPaused?"Play":"Pause"); }
function enter(){ document.body.classList.remove("intro"); requestAnimationFrame(sizeDock); }

async function startDemo(){
  ensureCtx(); await ctx.resume(); stopAll();
  demo = makeDemo(); demo.start(); markSource("demo"); setStatus("sDemo"); enter();
}
function openFile(){ $("#fileIn").click(); }
$("#fileIn").onchange = async e => {
  const f = e.target.files[0]; if (!f) return;
  ensureCtx(); await ctx.resume(); stopAll();
  if (!elSrc){ elSrc = ctx.createMediaElementSource(el); elSrc.connect(bus); }
  if (el.dataset.url) URL.revokeObjectURL(el.dataset.url);
  const u = URL.createObjectURL(f); el.dataset.url = u; el.src = u; el.loop = false;
  try { await el.play(); markSource("file"); setStatus("sFile", f.name); enter(); }
  catch(err){ setStatus("eDecode"); enter(); }
  e.target.value = "";
};
el.addEventListener("error", () => { if (el.src) setStatus("eDecode"); });
el.addEventListener("ended", () => { paused = true; setPlayIcon(true); setStatus("sEnded"); });

const modal = $("#modal");
function askMic(){ modal.hidden = false; $("#micYes").focus(); }
$("#micNo").onclick = () => { modal.hidden = true; };
$("#micYes").onclick = async () => {
  modal.hidden = true;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia){ enter(); setStatus("eNoMic"); return; }
  try {
    ensureCtx(); await ctx.resume();
    const s = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:false, noiseSuppression:false, autoGainControl:false } });
    stopAll(); micStream = s; micSrc = ctx.createMediaStreamSource(s); micSrc.connect(bus);
    outGain.gain.value = 0; markSource("mic"); setStatus("sMic"); enter();
  } catch(err){ enter(); setStatus(err && err.name==="NotFoundError" ? "eNoMic" : "eDenied"); }
};
modal.addEventListener("click", e => { if (e.target===modal) modal.hidden = true; });
addEventListener("keydown", e => { if (e.key==="Escape") modal.hidden = true; });

$("#startDemo").onclick = startDemo; $("#startFile").onclick = openFile; $("#startMic").onclick = askMic;
document.querySelectorAll("#sources button").forEach(b => b.onclick = () => {
  const s = b.dataset.src; if (s==="demo") startDemo(); else if (s==="file") openFile(); else askMic();
});
$("#play").onclick = async () => {
  if (!ctx) return;
  if (!paused){
    paused = true; setPlayIcon(true); setStatus("sPaused");
    if (source==="file") el.pause(); else if (source==="mic" && micStream) micStream.getTracks().forEach(t=>t.enabled=false); else await ctx.suspend();
  } else {
    paused = false; setPlayIcon(false);
    if (source==="file"){ if (el.ended) el.currentTime = 0; await el.play(); setStatus("sFile", (document.querySelector("#fileIn").files[0]||{}).name || ""); }
    else if (source==="mic"){ if (micStream) micStream.getTracks().forEach(t=>t.enabled=true); setStatus("sMic"); }
    else { await ctx.resume(); setStatus("sDemo"); }
  }
};
let sens = 1; $("#sens").oninput = e => { sens = +e.target.value; };

/* synthesized demo track: 124 BPM, kick, clap, hats, bass, arp, pad */
function makeDemo(){
  const bpm = 124, step = 60/bpm/4; let next = 0, n = 0, timer = null;
  const nb = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = nb.getChannelData(0);
  for (let i=0;i<d.length;i++) d[i] = Math.random()*2-1;
  const master = ctx.createGain(); master.gain.value = 0.55; master.connect(bus);
  const hz = m => 440*Math.pow(2,(m-69)/12);
  const bassN = [33,33,0,33,0,0,36,0,33,0,33,0,38,0,36,0], bassN2 = [29,29,0,29,0,0,31,0,29,0,29,0,34,0,31,0];
  const arp = [57,60,64,67,69,67,64,60], arp2 = [53,57,60,65,67,65,60,57];
  const chords = [[57,60,64,67],[53,57,60,65],[55,59,62,67],[52,55,59,64]];
  function kick(t){ const o=ctx.createOscillator(), g=ctx.createGain(); o.frequency.setValueAtTime(150,t); o.frequency.exponentialRampToValueAtTime(42,t+.14);
    g.gain.setValueAtTime(1.1,t); g.gain.exponentialRampToValueAtTime(.001,t+.38); o.connect(g).connect(master); o.start(t); o.stop(t+.4); }
  function noise(t,dur,type,f,vol){ const s=ctx.createBufferSource(); s.buffer=nb; const fl=ctx.createBiquadFilter(); fl.type=type; fl.frequency.value=f; const g=ctx.createGain();
    g.gain.setValueAtTime(vol,t); g.gain.exponentialRampToValueAtTime(.001,t+dur); s.connect(fl).connect(g).connect(master); s.start(t,Math.random()*.5); s.stop(t+dur+.02); }
  function tone(t,m,dur,type,vol,cut){ const o=ctx.createOscillator(); o.type=type; o.frequency.value=hz(m); const f=ctx.createBiquadFilter(); f.type="lowpass"; f.frequency.setValueAtTime(cut*3,t); f.frequency.exponentialRampToValueAtTime(cut,t+dur);
    const g=ctx.createGain(); g.gain.setValueAtTime(0.0001,t); g.gain.linearRampToValueAtTime(vol,t+.01); g.gain.exponentialRampToValueAtTime(.001,t+dur); o.connect(f).connect(g).connect(master); o.start(t); o.stop(t+dur+.05); }
  function sched(){
    while (next < ctx.currentTime + 0.18){
      const s = n%16, bar = Math.floor(n/16), alt = bar%2===1, t = Math.max(next, ctx.currentTime);
      if (s%4===0) kick(t);
      if (s===4||s===12) noise(t,.22,"bandpass",1800,.55);
      if (s%2===0) noise(t,.05,"highpass",7500,s%4===2?.5:.22); else if (n%3===0) noise(t,.03,"highpass",9000,.14);
      const bn = (alt?bassN2:bassN)[s]; if (bn) tone(t,bn,.22,"sawtooth",.4,380);
      if (s%2===0 && bar>=1){ const a=(alt?arp2:arp)[(s/2)%8]; tone(t,a+12,.28,"square",.09,2600); }
      if (s===0){ chords[bar%4].forEach(m => tone(t,m,step*16,"triangle",.07,900)); }
      next += step; n++;
    }
  }
  return { start(){ next = ctx.currentTime+.08; timer = setInterval(sched, 40); sched(); }, stop(){ clearInterval(timer); try{ master.disconnect(); }catch(e){} } };
}

/* ---------- analysis ---------- */
const A = { bass:0, mid:0, high:0, level:0, beat:0 }, raw = { bass:0, mid:0, high:0 };
let prevBass = 0;
function analyse(dt){
  let b=0,m=0,h=0;
  if (ctx && ctx.state==="running" && !(paused && source!=="file")){
    analyser.getByteFrequencyData(freq); analyser.getByteTimeDomainData(wave);
    const avg = (a,z) => { let s=0; for (let i=a;i<z;i++) s+=freq[i]; return s/((z-a)*255); };
    const ab=avg(1,8),am=avg(8,90),ah=avg(90,560); window.__raw={ab,am,ah};
    b = Math.min(1, Math.pow(ab,2.2)*1.5*sens);
    m = Math.min(1, Math.pow(am,1.4)*2.4*sens);
    h = Math.min(1, ah*16*sens);
  } else if (freq) { freq.fill(0); wave.fill(128); }
  const k = (cur,t) => t>cur ? cur+(t-cur)*Math.min(1,dt*28) : cur+(t-cur)*Math.min(1,dt*5);
  A.bass=k(A.bass,b); A.mid=k(A.mid,m); A.high=k(A.high,h);
  A.beat = Math.max(0, A.beat - dt*4); if (b-prevBass>0.12) A.beat = 1; prevBass = b;
  A.level = (A.bass+A.mid+A.high)/3;
  const r = document.documentElement.style;
  $("#mBass").style.setProperty("--v",A.bass.toFixed(3)); $("#mMid").style.setProperty("--v",A.mid.toFixed(3)); $("#mHigh").style.setProperty("--v",A.high.toFixed(3));
  r.setProperty("--bass", A.bass.toFixed(3));
}

/* ---------- three.js scene ---------- */
const canvas = $("#gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias:true, alpha:true, powerPreference:"high-performance" });
renderer.setClearColor(0x000000, 0);
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(55, 1, 0.1, 100);
const U = { uTime:{value:0}, uBass:{value:0}, uMid:{value:0}, uHigh:{value:0}, uRot:{value:0}, uPx:{value:1} };
const root = new THREE.Group(); scene.add(root);
const modes = [new THREE.Group(), new THREE.Group(), new THREE.Group()];
modes.forEach(g => root.add(g));

// 0: galaxy
{
  const N = 42000, aR = new Float32Array(N), aA = new Float32Array(N), aRand = new Float32Array(N), aY = new Float32Array(N), pos = new Float32Array(N*3);
  for (let i=0;i<N;i++){
    const r = Math.pow(Math.random(),0.62); aR[i]=r; aA[i]=(i%4)/4*Math.PI*2 + (Math.random()-.5)*(0.9*(1-r)+0.18);
    aRand[i]=Math.random(); aY[i]=(Math.random()-.5)*2*(1-r*.5);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos,3));
  g.setAttribute("aR", new THREE.BufferAttribute(aR,1)); g.setAttribute("aA", new THREE.BufferAttribute(aA,1));
  g.setAttribute("aRand", new THREE.BufferAttribute(aRand,1)); g.setAttribute("aY", new THREE.BufferAttribute(aY,1));
  const m = new THREE.ShaderMaterial({ uniforms:U, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`
    attribute float aR; attribute float aA; attribute float aRand; attribute float aY;
    uniform float uTime,uBass,uMid,uHigh,uRot,uPx; varying vec3 vC; varying float vA;
    void main(){
      float spin = uRot*(1.6-aR);
      float ang = aA + aR*5.2 + spin;
      float rad = aR*2.7*(1.0 + uBass*0.28*(1.0-aR*0.6)) + sin(aR*24.0 - uTime*2.0)*uMid*0.08;
      float y = aY*(0.22+uMid*0.55)*(1.0-aR*0.5) + sin(ang*3.0+uTime)*uMid*0.18*aR;
      vec3 p = vec3(cos(ang)*rad, y, sin(ang)*rad);
      vec4 mv = modelViewMatrix*vec4(p,1.0);
      float spark = step(0.86, fract(aRand*13.7 + uTime*0.45))*uHigh;
      float s = (1.0+aRand*1.8)*(1.0+uBass*0.5+spark*2.2);
      gl_PointSize = s*uPx*(7.0/-mv.z);
      gl_Position = projectionMatrix*mv;
      vec3 c1=vec3(1.0,0.35,0.62), c2=vec3(0.49,0.36,1.0), c3=vec3(0.13,0.83,0.93);
      vC = mix(mix(c1,c2,smoothstep(0.0,0.45,aR)),c3,smoothstep(0.4,1.0,aR)) + spark*0.5;
      vA = 0.32 + spark*0.5;
    }`,
    fragmentShader:`varying vec3 vC; varying float vA; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; float a=smoothstep(0.5,0.0,d); gl_FragColor=vec4(vC, a*a*vA); }` });
  const p = new THREE.Points(g,m); p.frustumCulled = false; p.rotation.x = 0.35; modes[0].add(p);
}

// 1: rings
const RINGS = 34, SEG = 160, ringObjs = [];
{
  for (let i=0;i<RINGS;i++){
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((SEG+1)*3),3));
    const col = new THREE.Color().setHSL(0.72 - i/RINGS*0.55, 0.9, 0.62);
    const line = new THREE.Line(g, new THREE.LineBasicMaterial({ color:col, transparent:true, opacity:0.9, blending:THREE.AdditiveBlending, depthWrite:false }));
    const pts = new THREE.Points(g, new THREE.PointsMaterial({ color:col, size:0.032, transparent:true, opacity:0.8, blending:THREE.AdditiveBlending, depthWrite:false, sizeAttenuation:true }));
    line.frustumCulled = pts.frustumCulled = false;
    modes[1].add(line, pts); ringObjs.push({ g, pts });
  }
  modes[1].rotation.x = -1.05;
}
const spec = new Float32Array(128);
function updateRings(t){
  for (let k=0;k<128;k++){ const i0 = Math.floor(Math.pow(k/128,1.8)*420)+1, i1 = Math.max(i0+1, Math.floor(Math.pow((k+1)/128,1.8)*420)+1); let s=0; for (let i=i0;i<i1;i++) s+=freq?freq[i]:0; const v = s/((i1-i0)*255); spec[k] += (v-spec[k])*0.45; }
  for (let i=0;i<RINGS;i++){
    const arr = ringObjs[i].g.attributes.position.array, base = 0.5 + i*0.058*(1+A.bass*0.2);
    const bandOff = Math.floor(i*1.3);
    for (let j=0;j<=SEG;j++){
      const th = j/SEG*Math.PI*2, mir = Math.abs(j-SEG/2)/(SEG/2);
      const sv = spec[Math.min(127, Math.floor(mir*70)+ (bandOff%12))] * sens;
      const w = wave ? (wave[(j*6+i*9)%2048]-128)/128 : 0;
      const r = base + sv*0.4*(0.5+i/RINGS) + w*0.05*(1+A.mid*3);
      arr[j*3] = Math.cos(th)*r; arr[j*3+2] = Math.sin(th)*r; arr[j*3+1] = Math.sin(th*3+t*1.5+i*0.4)*A.mid*0.25 + w*0.12 + (RINGS/2-i)*0.02*A.bass;
    }
    ringObjs[i].g.attributes.position.needsUpdate = true;
  }
}

// 2: morph blob + shards
let blobMesh, blobPts; const SH = 70, shards = [];
{
  const g = new THREE.IcosahedronGeometry(1.1, 6);
  const noise = `
    float hash(vec3 p){ p=fract(p*0.3183099+0.1); p*=17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
    float vn(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.0-2.0*f);
      return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),
                 mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z); }
    float disp(vec3 p){ float t=uRot; return (vn(p*1.3+vec3(t*0.7,t*0.4,0.0))*0.65 + vn(p*2.9-vec3(0.0,t,t*0.5))*0.35 - 0.5); }`;
  const mat = new THREE.ShaderMaterial({ uniforms:U,
    vertexShader:`uniform float uTime,uBass,uMid,uHigh,uRot; varying vec3 vN; varying vec3 vV; varying float vD; ${noise}
    void main(){ vec3 n=normalize(position); float d=disp(position); float amp=0.25+uMid*0.8; float disp_=d*amp + uBass*0.22 + uHigh*0.04*sin(position.x*18.0+uTime*20.0);
      vec3 p=position + n*disp_; vD=d; vec4 mv=modelViewMatrix*vec4(p,1.0); vN=normalize(normalMatrix*n); vV=normalize(-mv.xyz); gl_Position=projectionMatrix*mv; }`,
    fragmentShader:`uniform float uTime,uBass,uMid,uHigh; varying vec3 vN; varying vec3 vV; varying float vD;
    void main(){ float f=pow(1.0-max(dot(normalize(vN),normalize(vV)),0.0),3.2)*0.7;
      vec3 a=vec3(0.49,0.36,1.0), b=vec3(0.13,0.83,0.93), c=vec3(1.0,0.31,0.64);
      vec3 base=mix(mix(a,b,smoothstep(-0.25,0.2,vD)),c,smoothstep(0.1,0.35,vD+uBass*0.25));
      vec3 col=base*(0.25+0.55*dot(normalize(vN),vec3(0.3,0.8,0.5))*0.5+0.35) + f*vec3(0.9,0.95,1.0)*(0.7+uHigh);
      gl_FragColor=vec4(col,1.0); }` });
  blobMesh = new THREE.Mesh(g, mat);
  const pm = new THREE.ShaderMaterial({ uniforms:U, transparent:true, depthWrite:false, blending:THREE.AdditiveBlending,
    vertexShader:`uniform float uTime,uBass,uMid,uHigh,uRot,uPx; varying float vS; ${noise}
    void main(){ vec3 n=normalize(position); float d=disp(position); float amp=0.25+uMid*0.8; vec3 p=position+n*(d*amp+uBass*0.22+0.06);
      vec4 mv=modelViewMatrix*vec4(p,1.0); gl_Position=projectionMatrix*mv; vS=step(0.8,fract(hash(position*7.0)+uTime*0.6))*uHigh; gl_PointSize=(1.6+vS*7.0)*uPx*(6.0/-mv.z); }`,
    fragmentShader:`varying float vS; void main(){ float d=length(gl_PointCoord-0.5); if(d>0.5) discard; gl_FragColor=vec4(vec3(0.8,0.9,1.0), (0.18+vS)*smoothstep(0.5,0.0,d)); }` });
  blobPts = new THREE.Points(g, pm); blobPts.frustumCulled=false; blobMesh.frustumCulled=false;
  modes[2].add(blobMesh, blobPts);
  const sg = new THREE.OctahedronGeometry(0.08,0), sm = new THREE.MeshStandardMaterial({ color:0xffffff, roughness:.35, metalness:.3, flatShading:true, emissive:0x2a1a6a });
  scene.add(new THREE.HemisphereLight(0xbfd8ff,0x301060,1.2)); const dl=new THREE.DirectionalLight(0xffffff,2.2); dl.position.set(3,5,4); scene.add(dl);
  const inst = new THREE.InstancedMesh(sg, sm, SH); inst.frustumCulled=false;
  for (let i=0;i<SH;i++){ shards.push({ r:2.0+Math.random()*1.3, th:Math.random()*6.28, ph:Math.acos(2*Math.random()-1), sp:(Math.random()*.6+.25)*(Math.random()<.5?-1:1), s:.6+Math.random()*.9 });
    inst.setColorAt(i, new THREE.Color().setHSL(0.5+Math.random()*0.35, .85, .65)); }
  modes[2].add(inst); modes[2].userData.inst = inst;
}
const dummy = new THREE.Object3D();
function updateShards(t){
  const inst = modes[2].userData.inst;
  shards.forEach((s,i) => {
    const th = s.th + t*s.sp*(0.3+A.mid*1.2), r = s.r*(1+A.bass*0.22);
    dummy.position.set(r*Math.sin(s.ph)*Math.cos(th), r*Math.cos(s.ph)*0.9, r*Math.sin(s.ph)*Math.sin(th));
    dummy.rotation.set(t*s.sp, t*s.sp*.7, 0); dummy.scale.setScalar(s.s*(0.6+A.high*1.3+A.beat*0.3)); dummy.updateMatrix(); inst.setMatrixAt(i, dummy.matrix);
  });
  inst.instanceMatrix.needsUpdate = true;
}

/* ---------- loop ---------- */
let curMode = 0; const vis = [1,0,0];
document.querySelectorAll("#modes button").forEach(b => b.onclick = () => {
  curMode = +b.dataset.mode;
  document.querySelectorAll("#modes button").forEach(x => { const on = x===b; x.classList.toggle("on", on); x.setAttribute("aria-pressed", on); });
});
const pointer = { x:0, y:0, sx:0, sy:0 };
addEventListener("pointermove", e => { pointer.x = e.clientX/innerWidth*2-1; pointer.y = e.clientY/innerHeight*2-1; });
function resize(){
  const w = innerWidth, h = innerHeight, dpr = Math.min(devicePixelRatio||1, 2);
  renderer.setPixelRatio(dpr); renderer.setSize(w,h,false); U.uPx.value = dpr * h/ (h>w?900:760) * 1.0 * 100/ (h>w?100:100);
  camera.aspect = w/h; camera.updateProjectionMatrix(); camZ = Math.max(6.4, 5.6/camera.aspect);
}
let camZ = 7; addEventListener("resize", () => { resize(); sizeDock(); }); resize();
function sizeDock(){ const d = $(".dock"); if (d) document.documentElement.style.setProperty("--dockh", d.offsetHeight+"px"); }
if (document.fonts) document.fonts.ready.then(sizeDock);
const clock = new THREE.Clock(); let t = 0, rot = 0;
function frame(){
  const rawDt = clock.getDelta(), dt = Math.min(rawDt, 0.05); t += dt; analyse(dt);
  rot += dt*(0.18 + A.mid*1.6 + A.beat*0.4);
  U.uTime.value = t; U.uBass.value = A.bass; U.uMid.value = A.mid; U.uHigh.value = A.high; U.uRot.value = rot;
  for (let i=0;i<3;i++){ vis[i] += ((i===curMode?1:0)-vis[i])*Math.min(1,Math.min(rawDt,0.3)*7); const g = modes[i]; g.visible = vis[i]>0.02; const s = (0.55+0.45*vis[i])*(i===1?0.82:1); g.scale.setScalar(s*(1+A.bass*0.12)); }
  modes[0].rotation.y = rot*0.35; modes[1].rotation.y = rot*0.12; modes[2].rotation.y = rot*0.25; modes[2].rotation.x = Math.sin(rot*0.3)*0.25;
  if (modes[1].visible) updateRings(t);
  if (modes[2].visible) updateShards(t);
  pointer.sx += (pointer.x-pointer.sx)*0.05; pointer.sy += (pointer.y-pointer.sy)*0.05;
  camera.position.set(pointer.sx*0.8, 1.3 - pointer.sy*0.6 + (curMode===0?0.6:0), camZ*1*(1 - A.bass*0.04)); camera.lookAt(0,0,0);
  renderer.render(scene, camera); requestAnimationFrame(frame);
}
applyLang(); frame();
window.__res = { get raw(){return window.__raw;}, A, get source(){return source;} };
