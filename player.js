
// player.js – v9 (stable behavior + visual fixes)
const qs = (s, el=document)=>el.querySelector(s);
const qsa = (s, el=document)=>Array.from(el.querySelectorAll(s));

const listEl = qs("#list");
const searchEl = qs("#search");
const videoEl = qs("#video");
const downloadEl = qs("#btnDownload");
const currentTitleEl = qs("#currentTitle");
const continueWrap = qs("#continueWrap");
const btnContinue = qs("#btnContinue");

const playBtn = qs("#ctlPlay");
const iconPlay = qs("#iconPlay");
const iconPause = qs("#iconPause");
const progressEl = qs("#progress");
const curEl = qs("#cur");
const durEl = qs("#dur");
const muteBtn = qs("#ctlMute");
const volEl = qs("#volume");
const rateBtn = qs("#rateBtn");
const pipBtn = qs("#btnPiP");
const fullBtn = qs("#btnFull");
const bigPrev = qs("#bigPrev");
const bigNext = qs("#bigNext");

const controlsEl = qs("#controls");
const previewWrap = qs("#preview");
const previewCanvas = qs("#previewCanvas");
const previewTime = qs("#previewTime");
const osdEl = qs("#osd");
const splash = qs("#splash");

let playlist = [];
let index = 0;
let pageUrl = null;
let isDraggingProgress = false;
let sharedThumbURL = null;

const LS_LAST_STATE = "kflix_last_state";
const LS_WATCHED = "kflix_watched_v1";
const ACCENT = "#e50914";

/* ---------- Utils ---------- */
function normalizeEpisodeCodes(s){ if(!s) return ""; s=s.toLowerCase(); return s.replace(/([a-z])0+(\d)/g,"$1$2"); }
function matchesFilter(label,url,q){ if(!q) return true; const L=normalizeEpisodeCodes(label),U=normalizeEpisodeCodes(url),Q=normalizeEpisodeCodes(q); return L.includes(Q)||U.includes(Q); }
function truncateWords(s,limit=7){ if(!s) return s; const p=s.trim().split(/\s+/); return p.length<=limit?s.trim():p.slice(0,limit).join(' ')+' …'; }
function timeStr(t){ t=Math.max(0,t|0); const h=(t/3600)|0; t%=3600; const m=(t/60)|0, s=t%60; return h?`${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`:`${m}:${String(s).padStart(2,'0')}`; }
function saveJSON(k,v){ try{ localStorage.setItem(k, JSON.stringify(v)); }catch{} }
function loadJSON(k,def){ try{ return JSON.parse(localStorage.getItem(k)) ?? def; }catch{ return def; } }
function showOSD(text){ osdEl.textContent=text; osdEl.classList.remove("hidden"); clearTimeout(showOSD._t); showOSD._t=setTimeout(()=>osdEl.classList.add("hidden"),1000); }

function setRangeFill(el, fraction, color){
  fraction = Math.max(0, Math.min(1, fraction || 0));
  const pct = (fraction*100).toFixed(3)+'%';
  el.style.background = `linear-gradient(to right, ${color} 0%, ${color} ${pct}, rgba(255,255,255,.25) ${pct}, rgba(255,255,255,.25) 100%)`;
}

/* ---------- State ---------- */
function saveTime(url, t){
  try{ localStorage.setItem("t_"+url, String(t)); }catch{}
  if (Number.isFinite(videoEl.duration) && videoEl.duration > 0) {
    const frac = Math.min(1, Math.max(0, (t || 0) / videoEl.duration));
    const watched = loadJSON(LS_WATCHED, {});
    watched[url] = Math.max(watched[url] || 0, frac);
    saveJSON(LS_WATCHED, watched);
  }
}
function loadTime(url){ try{ return parseFloat(localStorage.getItem("t_"+url))||0; }catch{ return 0; } }

async function loadPayload(){
  const id = (location.hash||"").slice(1);
  if(!id || id === "empty") return { urls: [], pageUrl: null };
  try{
    const data = await chrome.storage.session.get(id);
    return data?.[id] || { urls: [], pageUrl: null };
  }catch(e){ console.error(e); return { urls: [], pageUrl: null }; }
}

function parentDir(u){ try{ const x=new URL(u); const parts=x.pathname.split("/"); if(parts.at(-1)==="") parts.pop(); parts.pop(); x.pathname=parts.join("/")+"/"; x.search=""; x.hash=""; return x.href; }catch{ return null; } }
function tryLoadImage(url){ return new Promise(res=>{ const img=new Image(); img.onload=()=>res(url); img.onerror=()=>res(null); img.referrerPolicy="no-referrer"; img.src=url; }); }
async function findSharedThumb(page){
  if(!page) return null;
  const parent = parentDir(page); if(!parent) return null;
  const names = ["a_AL_.jpg","a_AL_.png","cover.jpg","cover.png","poster.jpg","poster.png","folder.jpg","folder.png","thumb.jpg","thumb.png","thumbnail.jpg","thumbnail.png","season.jpg","season.png","image.jpg","image.png"];
  for(const n of names){ const ok = await tryLoadImage(parent+n); if(ok) return ok; }
  return null;
}

/* ---------- Rendering ---------- */
function renderList(){
  const watched = loadJSON(LS_WATCHED, {});
  listEl.innerHTML = "";
  const tpl = qs("#tplItem");
  const filter = (searchEl.value||"").trim();

  (playlist||[]).forEach((item,i)=>{
    const {url,label} = item;
    const cleanLabel = (label?.trim() || url.split("/").pop() || url).replace(/\s+/g,' ').trim();
    if(!matchesFilter(cleanLabel, url, filter)) return;

    const li = tpl.content.firstElementChild.cloneNode(true);
    li.dataset.index = String(i);
    li.classList.toggle("active", i===index);

    li.querySelector(".title").textContent = truncateWords(cleanLabel, 12);
    const tEl = li.querySelector(".thumb");
    if(sharedThumbURL){
      const img = new Image(); img.src = sharedThumbURL; tEl.innerHTML=""; tEl.appendChild(img);
      const badge = document.createElement("div"); badge.className="watched"; badge.textContent="✔"; tEl.appendChild(badge);
    }
    const frac = watched[url] || 0;
    if (frac >= 0.8) li.classList.add("watched");
    li.addEventListener("click", ()=>play(i));
    listEl.appendChild(li);
  });

  const active = listEl.querySelector(".item.active"); if(active) active.scrollIntoView({ block: "nearest" });
}

function setPlayingUI(){ const playing = !videoEl.paused; iconPlay.style.display = playing ? "none" : ""; iconPause.style.display = playing ? "" : "none"; }
function updateDur(){ if (Number.isFinite(videoEl.duration)) durEl.textContent = timeStr(videoEl.duration); else durEl.textContent = "—:—"; }
function updateCur(){
  const t = videoEl.currentTime||0;
  curEl.textContent = timeStr(t);
  if(Number.isFinite(videoEl.duration) && videoEl.duration>0){
    const f = t / videoEl.duration;
    setRangeFill(progressEl, f, ACCENT);
    if(!isDraggingProgress){
      progressEl.value = String(Math.floor(f*1000)||0);
    }
  }
}
function applyVolumeUI(){
  const v = videoEl.muted ? 0 : (videoEl.volume||0);
  setRangeFill(volEl, v, ACCENT);
  volEl.value = String(v);
}

/* ---------- Persist last ---------- */
function persistLastState(){
  const state = { pageUrl, urls:(playlist||[]).map(x=>x.url), index, time: videoEl.currentTime||0 };
  saveJSON(LS_LAST_STATE, state);
}
function maybeShowContinue(){
  const state = loadJSON(LS_LAST_STATE, null);
  if (!state || !state.urls || !state.pageUrl) return;
  const currentUrls = (playlist||[]).map(x=>x.url);
  const overlap = currentUrls.filter(u => state.urls.includes(u));
  if (state.pageUrl === pageUrl || overlap.length >= Math.min(3, currentUrls.length)) {
    continueWrap.classList.remove("hidden");
    btnContinue.onclick = ()=>{
      const idx = Math.min(state.index ?? 0, currentUrls.length-1);
      play(idx, { restoreTime: state.time||0 });
      continueWrap.classList.add("hidden");
    };
  }
}

/* ---------- Playback helpers ---------- */
async function ensureAutoplay(){
  try{ await videoEl.play(); }
  catch{ try{ videoEl.muted = true; await videoEl.play(); }catch{} }
}

/* ---------- Player ---------- */
function play(i, opts={}){
  if(i<0 || i>=playlist.length) return;
  index = i;
  const {url,label} = playlist[index];
  const cleanLabel = (label || new URL(url).pathname.split("/").pop());
  const displayLabel = cleanLabel.trim().replace(/\s+/g,' ');

  currentTitleEl.textContent = displayLabel;
  downloadEl.href = url; downloadEl.setAttribute("download", displayLabel || "");

  if ("mediaSession" in navigator) {
    navigator.mediaSession.metadata = new MediaMetadata({
      title: displayLabel, artist: "KFlix", album: "",
      artwork: sharedThumbURL ? [{ src: sharedThumbURL, sizes: "640x360", type: "image/jpeg" }] : []
    });
    navigator.mediaSession.setActionHandler("previoustrack", prev);
    navigator.mediaSession.setActionHandler("nexttrack", next);
    navigator.mediaSession.setActionHandler("play", ()=>videoEl.play());
    navigator.mediaSession.setActionHandler("pause", ()=>videoEl.pause());
    navigator.mediaSession.setActionHandler("seekforward", ()=>{ videoEl.currentTime += 10; });
    navigator.mediaSession.setActionHandler("seekbackward", ()=>{ videoEl.currentTime -= 10; });
  }

  videoEl.src = url;
  const t = opts.restoreTime ?? loadTime(url);
  if(t>1) videoEl.currentTime = t;

  renderList();
  ensureAutoplay();
  bumpControlsVisibility();
  persistLastState();
}
function next(){ play(Math.min(index+1, playlist.length-1)); }
function prev(){ play(Math.max(index-1, 0)); }

/* ---------- Controls visibility ---------- */
let hideTimer=null;
function bumpControlsVisibility(){
  controlsEl.classList.remove("hidden");
  bigPrev.classList.remove("hidden");
  bigNext.classList.remove("hidden");
  hidePreview();
  if (document.fullscreenElement) {
    if (hideTimer) clearTimeout(hideTimer);
    hideTimer = setTimeout(()=>{
      controlsEl.classList.add("hidden");
      bigPrev.classList.add("hidden");
      bigNext.classList.add("hidden");
      hidePreview();
    }, 1600);
  }
}
document.addEventListener("mousemove", bumpControlsVisibility, { passive: true });
document.addEventListener("keydown", bumpControlsVisibility, { passive: true });

/* ---------- Keyboard & Clicks ---------- */
document.addEventListener("keydown", (e)=>{
  if (e.target && /input|textarea|select/i.test(e.target.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === " " || k === "k") { e.preventDefault(); videoEl.paused ? videoEl.play() : videoEl.pause(); }
  else if (k === "arrowright") { videoEl.currentTime += 5; }
  else if (k === "arrowleft") { videoEl.currentTime -= 5; }
  else if (k === "arrowup") { videoEl.volume = Math.min(1, videoEl.volume + 0.05); showOSD(`VOL ${(videoEl.volume*100)|0}%`); }
  else if (k === "arrowdown") { videoEl.volume = Math.max(0, videoEl.volume - 0.05); showOSD(`VOL ${(videoEl.volume*100)|0}%`); }
  else if (k === "f") { toggleFullscreen(); }
  else if (k === "p") { if (document.pictureInPictureElement) document.exitPictureInPicture(); else if (document.pictureInPictureEnabled) videoEl.requestPictureInPicture().catch(()=>{}); }
  else if (k === "j") { prev(); }
  else if (k === "l") { next(); }
  else if (k === "m") { videoEl.muted = !videoEl.muted; showOSD(videoEl.muted?"MUTED":"UNMUTED"); }
  bumpControlsVisibility();
});
const videoLayer = qs("#videoLayer");
videoLayer.addEventListener("click", (e)=>{
  if (e.target.closest("#controls") || e.target.closest("#sidebar") || e.target.closest("#kf-header") || e.target.closest("#titleWrap")) return;
  videoEl.paused ? videoEl.play() : videoEl.pause();
  bumpControlsVisibility();
});
videoLayer.addEventListener("dblclick", (e)=>{
  if (e.target.closest("#controls") || e.target.closest("#sidebar") || e.target.closest("#kf-header") || e.target.closest("#titleWrap")) return;
  toggleFullscreen();
});

/* ---------- Buttons ---------- */
playBtn.addEventListener("click", ()=>{ videoEl.paused ? videoEl.play() : videoEl.pause(); bumpControlsVisibility(); });
muteBtn.addEventListener("click", ()=>{ videoEl.muted = !videoEl.muted; showOSD(videoEl.muted?"MUTED":"UNMUTED"); bumpControlsVisibility(); });
volEl.addEventListener("input", ()=>{
  videoEl.muted = Number(volEl.value)===0; videoEl.volume = Number(volEl.value);
  setRangeFill(volEl, videoEl.volume, ACCENT);
  showOSD(`VOL ${(videoEl.volume*100)|0}%`);
  bumpControlsVisibility();
});
const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
rateBtn.addEventListener("click", ()=>{
  const cur = videoEl.playbackRate || 1;
  const idx = (SPEEDS.indexOf(cur)+1) % SPEEDS.length;
  const next = SPEEDS[idx];
  videoEl.playbackRate = next;
  rateBtn.textContent = `${next}x`;
  showOSD(`${next}x`);
  bumpControlsVisibility();
});
pipBtn.addEventListener("click", ()=>{
  if (document.pictureInPictureElement) document.exitPictureInPicture();
  else if (document.pictureInPictureEnabled) videoEl.requestPictureInPicture().catch(()=>{});
  bumpControlsVisibility();
});
function toggleFullscreen(){
  const el = document.documentElement;
  if (!document.fullscreenElement) el.requestFullscreen?.(); else document.exitFullscreen?.();
  bumpControlsVisibility();
}
fullBtn.addEventListener("click", toggleFullscreen);
bigPrev.addEventListener("click", ()=>{ prev(); });
bigNext.addEventListener("click", ()=>{ next(); });

/* ---------- Progress & Preview ---------- */
let previewVideo = null;
let previewBusy = false;
function ensurePreviewVideo(){ if (previewVideo) return previewVideo; const v=document.createElement("video"); v.muted=true; v.playsInline=true; v.crossOrigin="anonymous"; previewVideo=v; return v; }
function hidePreview(){ previewWrap.classList.add("hidden"); }
function showPreviewAt(clientX){
  if (!Number.isFinite(videoEl.duration) || videoEl.duration <= 0) return hidePreview();
  const rect = progressEl.getBoundingClientRect();
  const frac = Math.min(1, Math.max(0, (clientX - rect.left)/rect.width ));
  const t = frac * videoEl.duration;
  previewWrap.style.left = (rect.left + frac*rect.width) + "px";
  previewTime.textContent = timeStr(t);

  const pv = ensurePreviewVideo();
  if (!pv.src || pv.src !== (videoEl.currentSrc || videoEl.src)) { pv.src = (videoEl.currentSrc || videoEl.src); }
  if (previewBusy) return;
  previewBusy = true;
  const target = Math.min(Math.max(0, t), (videoEl.duration||1)-0.01);
  const onSeeked = ()=>{
    try{ const ctx=previewCanvas.getContext("2d"); const {width,height}=previewCanvas; ctx.drawImage(pv,0,0,width,height); previewWrap.classList.remove("hidden"); }
    catch{ hidePreview(); }
    pv.removeEventListener("seeked", onSeeked); previewBusy = false;
  };
  pv.addEventListener("seeked", onSeeked);
  try{ pv.currentTime = target; }catch{ previewBusy = false; hidePreview(); }
}
progressEl.addEventListener("mousemove", (e)=> showPreviewAt(e.clientX));
progressEl.addEventListener("mouseleave", hidePreview);
document.addEventListener("mousemove", (e)=>{
  const over = e.target === progressEl || (e.target.closest && e.target.closest("#progressWrap"));
  if (!over) hidePreview();
});

progressEl.addEventListener("input", ()=>{
  isDraggingProgress = true;
  if(Number.isFinite(videoEl.duration)){
    const f = Number(progressEl.value)/1000;
    const t = f * videoEl.duration;
    curEl.textContent = timeStr(t);
    setRangeFill(progressEl, f, ACCENT);
  }
  hidePreview();
  bumpControlsVisibility();
});
progressEl.addEventListener("change", ()=>{
  isDraggingProgress = false;
  if(Number.isFinite(videoEl.duration)){
    const f = Number(progressEl.value)/1000;
    const t = f * videoEl.duration;
    videoEl.currentTime = t;
  }
  hidePreview();
  bumpControlsVisibility();
});

/* ---------- Video events ---------- */
videoEl.addEventListener("play", ()=>{ setPlayingUI(); bumpControlsVisibility(); });
videoEl.addEventListener("pause", ()=>{ setPlayingUI(); bumpControlsVisibility(); });
videoEl.addEventListener("loadedmetadata", ()=>{ updateDur(); updateCur(); applyVolumeUI(); });
videoEl.addEventListener("timeupdate", ()=>{
  updateCur();
  saveTime(videoEl.currentSrc || videoEl.src, videoEl.currentTime||0);
  persistLastState();
});
videoEl.addEventListener("ended", ()=> next());
videoEl.addEventListener("volumechange", ()=>{ applyVolumeUI(); });

/* ---------- Search ---------- */
searchEl.addEventListener("input", renderList);

/* ---------- Boot ---------- */
(async function init(){
  setTimeout(()=>{ splash.style.display = "none"; }, 1300);

  const payload = await loadPayload();
  pageUrl = payload.pageUrl;
  playlist = payload.urls || [];
  if (payload.sharedThumb) { sharedThumbURL = payload.sharedThumb; }
  else { sharedThumbURL = await findSharedThumb(pageUrl); }
  renderList();
  if(playlist.length) play(0);
  setPlayingUI();
  applyVolumeUI();

  maybeShowContinue();
  rateBtn.textContent = (videoEl.playbackRate || 1) + "x";
})();
