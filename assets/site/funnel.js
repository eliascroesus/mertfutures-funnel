/* MertFutures funnel: shared by /discord, /apply, /apply-2 and /booked (each page says which one it is in
   <body data-page="…">). Leads go to the Google Sheet and from there to GoHighLevel. The sheet's Version column
   says which page 2 each lead got (V1 = /apply, V2 = /apply-2).
   Needs /assets/lead-form.js (phone rules, tidyName, emailOk) and /assets/vimeo-player.min.js first. */

const CONFIG = {
  // Google Sheets Web app URL (ends in /exec), from google-sheets/lead-capture.gs. Leave "" to send nothing.
  leadSheetUrl: "https://script.google.com/macros/s/AKfycby2dHv03rSMLpA8WG13fVcj6_HzpzYjlzeN__cSKfBxGDqpdJ7jvbCEXPZ04XS7RO63/exec",
  // The sheet's Version column: which page 2 the lead got, so the two can be compared.
  versions: { apply: "V1", apply2: "V2" },
  // A/B test: share of new opt-ins sent to /apply (one question at a time). The rest go to /apply-2 (the form
  // beside the calendar). Each visitor keeps the one they got. ?v=1 or ?v=2 in a link picks one; ?v=reset forgets it.
  abSplitApply: 0.5,
  pages: { discord: "/discord", apply: "/apply", apply2: "/apply-2", booked: "/booked", notqualified: "/not-qualified" },
  // Vimeo links (https://player.vimeo.com/video/123…). Until they're set the pages show a placeholder box.
  videos: {
    vsl: "https://player.vimeo.com/video/1247997962",
    nextSteps: "https://player.vimeo.com/video/1247997916",
  },
  // FAQ videos on /booked: [question, Vimeo link, short name for /admin's video stats].
  faqVideos: [
    ["What's Inside The Order Flow Elite Mentorship?", "https://player.vimeo.com/video/1247997891", "faqInside"],
    ["Will I Work With Mert Or An Assistant?", "https://player.vimeo.com/video/1247997512", "faqWho"],
    ["I'm A Beginner. Can I Still Do This?", "https://player.vimeo.com/video/1247997511", "faqBeginner"],
    ["I've Already Bought A Course. Why Is This Different?", "https://player.vimeo.com/video/1247997510", "faqDifferent"],
    ["Can I Do This With A Full-Time Job?", "https://player.vimeo.com/video/1247997509", "faqTime"],
  ],
  // The booking calendar on /apply and /apply-2: Mert's NeetoCal inline embed (from NeetoCal's embed code).
  // Its script only loads once the page's video is going, so it never slows the page down.
  neetoCal: { id: "fd8a073b-037a-470a-8456-a26504e2532c", organization: "uncapped", slug: "mert-strategy-call" },
  discordUrl: "https://discord.com/invite/mertfutures",
  youtubeUrl: "https://www.youtube.com/@mertfutures",
  // Investment answers that don't qualify for a call: they see the free Discord instead of the calendar.
  // The mentorship is $2,000.
  disqualify: ["Under $1,000", "I want to, but don't have the resources to fund my goals"],
  // "Add it to your calendar" on /booked. The time comes from the calendar when it sends it; the length is a fallback.
  // (The Apple Calendar file's title and text are set in api/ics.js.)
  call: { title: "Strategy Call With Mert", minutes: 30,
    details: "Your strategy call with Mert (MertFutures). The link to join is in your confirmation email and texts." },
};

// The application on /apply, one question at a time: Jean Ivan's questions first, then name, email and Instagram
// at the end (name and email are filled in already for people who came through /discord).
const QUESTIONS = [
  { key: "situation", type: "choice", title: "Which of these best describes your situation right now?",
    options: ["I'm already trading and want to become consistently profitable", "I've been trying to trade and I'm stuck", "I'm completely new to trading"] },
  { key: "goal", type: "choice", title: "Where do you want to be with your trading in the next 6\u201112 months?",
    options: ["💼 Trading full time and out of my 9–5", "💰 Funded and getting consistent payouts", "📈 Consistently profitable every month", "🌍 Free to trade from anywhere in the world", "👨‍👩‍👧 Providing more for my family"] },
  { key: "obstacles", type: "long", title: "What challenges or obstacles do you feel are holding you back from reaching that goal?", placeholder: "Type your answer here..." },
  { key: "investment", type: "choice",
    title: "In a world where this was a PERFECT fit and we knew without a doubt we could help you hit the goals you just mentioned, how much are you willing to invest into your trading? (the software, prop firm challenges and coaching)",
    help: "Full transparency is recommended. We'll help you either way.",
    options: ["$400 – $1,000", "$1,000 – $3,000", "$3,000 – $5,000", "I have a 650+ credit score", "I want to, but don't have the resources to fund my goals"] },
];
const CONTACT_QUESTIONS = [
  { key: "name", type: "text", title: "Almost done. What's your full name?", placeholder: "Full name", autocomplete: "name" },
  { key: "email", type: "email", title: "What's your email?", placeholder: "name@example.com", autocomplete: "email" },
  { key: "instagram", type: "text", title: "What's your Instagram?", help: "No Instagram? Just type N/A.", placeholder: "@handle or N/A" },
  { key: "phone", type: "phone", title: "And last, your phone number?", help: "Pick your country so we have the right country code.", placeholder: "Phone number" },
];

// Results wall: [file in assets/mert/proof/, width, height, description]. NAME.webp shows on the page and
// NAME-full.webp opens when tapped (originals go in assets/mert/testimonials/). While this is empty, the results
// sections stay hidden. Only real results, with the person's OK.
const PROOF = [
];

/* ======================================================================= */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = t => String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const PAGE = document.body.dataset.page;
// Pages in the Andersen funnel design (data-design="v2", now the main /discord, /apply and /booked): no /apply-2
// split, and their rows show "V2 Design" in the sheet's Version column (older rows show V1 / V2).
const IS_V2 = document.body.dataset.design === "v2";
const V2_PAGES = ["discord", "apply", "booked"];
// Analytics for /admin (assets/track.js). If that file didn't load, these do nothing and the page works as usual.
const analytics = window.rt || { start() {}, set() {}, once() {}, hit() {}, flush() {}, label: () => "", video: () => ({ view() {}, time() {}, ended() {} }) };

// Kept in the browser for 30 days (shared with the main funnel), so a reload keeps what they entered.
const store = {
  get(k) {
    try {
      const saved = JSON.parse(localStorage.getItem("mert_" + k));
      return saved && Date.now() - saved.at < 30 * 864e5 ? saved.v : null;
    } catch { return null; }
  },
  set(k, v) { try { localStorage.setItem("mert_" + k, JSON.stringify({ v, at: Date.now() })); } catch {} },
};

let lead = store.get("lead") || {};
const qs = new URLSearchParams(location.search);
["name", "email", "phone"].forEach(k => { const v = qs.get(k); if (v) lead[k] = v; });
// UTMs from the latest link that had them, and the referring site, are remembered for the sheet.
const UTM_KEYS = ["utm_source", "utm_medium", "utm_campaign", "utm_content", "utm_term"];
const tracking = (() => {
  const saved = store.get("tracking") || {};
  const pick = o => Object.fromEntries(UTM_KEYS.map(k => [k, o[k] || ""]).filter(([, v]) => v));
  const fromLink = pick(Object.fromEntries(qs));
  let external = "";
  try { external = document.referrer && new URL(document.referrer).host !== location.host ? document.referrer : ""; } catch {}
  const now = { ...(Object.keys(fromLink).length ? fromLink : pick(saved)), referrer: external || saved.referrer || "" };
  store.set("tracking", now);
  return now;
})();

// Moves to another page, keeping ?utm_… and other link options (but not ?v=reset, so a reset only happens once).
function go(page) {
  const q = new URLSearchParams(location.search);
  if (q.get("v") === "reset") q.delete("v");
  location.href = (location.pathname.startsWith("/v2/") && V2_PAGES.includes(page) ? "/v2" : "") + CONFIG.pages[page] + (q.toString() ? "?" + q : "");
}

// Which page 2 this visitor gets ("apply" or "apply2"): picked once at random, then remembered.
function abPage() {
  if (IS_V2) return "apply";
  const v = qs.get("v");
  try { if (v === "reset") localStorage.removeItem("mert_ab_page"); } catch {}
  let page = v === "1" ? "apply" : v === "2" ? "apply2" : "";
  try { page = page || localStorage.getItem("mert_ab_page") || ""; } catch {}
  if (!CONFIG.versions[page]) page = Math.random() < CONFIG.abSplitApply ? "apply" : "apply2";
  try { localStorage.setItem("mert_ab_page", page); } catch {}
  return page;
}

// The A/B version /admin counts things under: V1 = /apply, V2 = /apply-2. Page 2 is its own; before and after it,
// the one they were given at opt-in (none before the opt-in, since the split happens there).
const TRACK_VER = { apply: "V1", apply2: "V2" };
function trackVersion() {
  if (TRACK_VER[PAGE]) return TRACK_VER[PAGE];
  if (!lead.email) return "";
  try { return TRACK_VER[localStorage.getItem("mert_ab_page")] || ""; } catch { return ""; }
}
analytics.start({ page: PAGE, ver: trackVersion() });

/* ---------- Send to the Google Sheet (and from there to GoHighLevel) ---------- */
// type "optin" adds a row; "application" and "booked" fill in that person's row (matched by email).
function sendLead(data, type = "optin") {
  if (!CONFIG.leadSheetUrl) return;
  const body = new URLSearchParams({
    ...data,
    version: IS_V2 ? "V2 Design" : data.version || CONFIG.versions[PAGE] || CONFIG.versions.apply,
    type,
    funnel: document.title,
    page_url: location.href.split("#")[0],
    ...Object.fromEntries(UTM_KEYS.map(k => [k, tracking[k] || ""])),
    referrer: tracking.referrer || document.referrer,
    source_link: analytics.label(),   // the /go/… link (or app/site) they came from, as on /admin
    device: /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent) ? "Mobile" : "Desktop",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "",
  });
  // Apps Script doesn't send CORS headers, so the answer can't be read; "no-cors" still delivers it.
  fetch(CONFIG.leadSheetUrl, { method: "POST", mode: "no-cors", body, keepalive: true }).catch(() => {});
}

/* ---------- Videos (Vimeo, with our own controls) ---------- */
const VIMEO_CLEAN = { title: 0, byline: 0, portrait: 0, badge: 0, vimeo_logo: 0, pip: 0, playsinline: 1, dnt: 1, autopause: 0, texttrack: "false" };
const ICONS = {
  replay: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1"/><path d="M3.5 3.5v5h5"/></svg>',
  play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4l14 8-14 8z"/></svg>',
  pause: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
  sound: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5c1.5 1.5 1.5 5.5 0 7M19.5 5.5c3.2 3.2 3.2 9.8 0 13"/></svg>',
  muted: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M17 9.5l5 5M22 9.5l-5 5"/></svg>',
  full: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg>',
  listen: '<svg viewBox="0 0 124 124" fill="currentColor" aria-hidden="true"><path d="M15.9 51.4v20.6c0 2.8 2.3 5.1 5.2 5.1h15.4l16.9 16.9c3.2 3.3 8.8.9 8.8-3.6V33c0-4.6-5.6-6.9-8.8-3.7L36.5 46.3H21.1c-2.9 0-5.2 2.3-5.2 5.1z"/><path d="M77.9 44.7c-2.2-2-5.4-.2-5.4 2.8v1.3c0 1 .4 1.9 1 2.7 2.2 2.9 3.5 6.3 3.5 10 0 3.7-1.3 7.2-3.5 10-.6.8-1 1.8-1 2.8v1.7c0 3 3.1 4.8 5.3 2.8 4.6-4.2 7.6-10.3 7.6-17.1 0-6.8-2.9-12.9-7.5-17z"/><path d="M72.5 22.9v1c0 2 1.3 3.7 3.1 4.4 13.3 5.3 22.7 18.3 22.7 33.4s-9.4 28.1-22.7 33.4c-1.8.8-3.1 2.4-3.1 4.4v1c0 3.3 3.3 5.5 6.3 4.4 17.4-6.6 29.8-23.5 29.8-43.2S96.2 25.2 78.8 18.5c-3-1.2-6.3 1.2-6.3 4.4z"/></svg>',
};
const players = [];
function vimeoEmbedUrl(url, custom, autoplay, start) {
  const u = new URL(url);
  const extra = { ...(custom ? { controls: 0 } : {}), ...(autoplay && custom ? { autoplay: 1, muted: 1 } : start ? { autoplay: 1 } : {}) };
  Object.entries({ ...VIMEO_CLEAN, ...extra }).forEach(([k, v]) => u.searchParams.set(k, v));
  return u;
}
// Puts a Vimeo video in a .vslframe box. autoplay = starts muted with "Click to unmute" (the VSL and thank-you video);
// start = plays with sound straight away (a video someone just clicked).
function mountVideo(box, url, { autoplay = false, start = false, title = "Video", name = "" } = {}) {
  if (box && !url) { const t = $(".vtxt", box); if (t) t.textContent = "Video coming soon"; return; }
  if (!box || box.classList.contains("has-embed")) return;
  box.classList.add("has-embed");
  const custom = !!window.Vimeo;   // without the player library Vimeo keeps its own controls
  box.innerHTML = `<iframe src="${esc(vimeoEmbedUrl(url, custom, autoplay, start).href)}" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen title="${esc(title)}"${autoplay || start ? "" : ' loading="lazy"'}></iframe>`;
  if (custom) videoControls(box, autoplay, name);
}
// A video that only loads when it's clicked: Vimeo's still and a play button until then, so a page with several
// videos doesn't start several players at once (the FAQ videos on /booked).
function videoOnClick(box, url, title, name) {
  if (!box || !url) return;
  box.classList.add("vp", "is-paused", "vp--still");
  box.innerHTML = `<button class="vp__hit" type="button" aria-label="Play: ${esc(title)}"></button><span class="vp__big" aria-hidden="true">${ICONS.play}</span>`;
  const id = (url.match(/video\/(\d+)/) || [])[1];
  const still = () => fetch("https://vimeo.com/api/oembed.json?width=960&url=" + encodeURIComponent("https://vimeo.com/" + id))
    .then(r => r.ok ? r.json() : null)
    .then(d => { if (d && d.thumbnail_url && box.classList.contains("vp--still")) box.style.backgroundImage = `url("${d.thumbnail_url.replace(/"/g, "%22")}")`; })
    .catch(() => {});
  if (id) {
    if ("IntersectionObserver" in window) {
      const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); still(); } }, { rootMargin: "300px 0px" });
      io.observe(box);
    } else still();
  }
  $(".vp__hit", box).addEventListener("click", () => {
    box.classList.remove("vp", "is-paused", "vp--still");
    box.style.backgroundImage = "";
    mountVideo(box, url, { start: true, title, name });
  }, { once: true });
}
function videoControls(box, autoplay, name) {
  const player = new Vimeo.Player(box.querySelector("iframe"));
  players.push(player);
  // Analytics: who saw it, who watched with sound, and how far (a muted autoplay doesn't count as watching).
  const watch = name ? analytics.video(name) : { view() {}, time() {}, ended() {} };
  watch.view();
  // No captions (Vimeo switches them on by itself during a muted autoplay).
  const noCaptions = () => player.disableTextTrack().catch(() => {});
  player.ready().then(noCaptions).catch(() => {});
  ["loaded", "play", "volumechange"].forEach(ev => player.on(ev, noCaptions));
  player.on("cuechange", d => { if (d && d.cues && d.cues.length) noCaptions(); });
  fitVideoShape(box, player);
  box.insertAdjacentHTML("beforeend", `
    <button class="vp__hit" type="button" aria-label="Play or pause"></button>
    <span class="vp__big" aria-hidden="true">${ICONS.play}</span>
    <div class="vp__bar">
      <button class="vp__btn vp__toggle" type="button" aria-label="Play or pause">${ICONS.play}${ICONS.pause}</button>
      <div class="vp__track" role="slider" aria-label="Seek" tabindex="0"><span class="vp__rail"><span class="vp__fill"></span></span></div>
      <button class="vp__btn vp__mute" type="button" aria-label="Sound on or off">${ICONS.sound}${ICONS.muted}</button>
      <button class="vp__btn vp__full" type="button" aria-label="Full screen">${ICONS.full}</button>
    </div>
    <button class="vp__replay" type="button" hidden><i>${ICONS.replay}</i><span>Replay</span></button>
    ${autoplay ? `<button class="listen vp__listen" type="button">${ICONS.listen}<strong>Your Video Is Playing<br>Click To Unmute</strong></button>` : ""}`);
  box.classList.add("vp", "is-paused");
  box.classList.toggle("is-muted", autoplay);
  const listen = $(".vp__listen", box), fill = $(".vp__fill", box);
  let paused = true, muted = autoplay, duration = 0, touch = false, uiTimer = null;
  const showUi = () => { box.classList.add("show-ui"); clearTimeout(uiTimer); uiTimer = setTimeout(() => box.classList.remove("show-ui"), 2500); };
  const setMuted = m => { muted = m; box.classList.toggle("is-muted", m); player.setMuted(m).catch(() => {}); if (!m) player.setVolume(1).catch(() => {}); };
  const play = () => player.play().catch(() => {
    if (!muted) { setMuted(true); player.play().catch(() => {}); if (listen) listen.hidden = false; }
  });
  // "Click to unmute" starts the video over from the beginning, with sound.
  const unmute = () => { listen.hidden = true; player.setCurrentTime(0).catch(() => {}); setMuted(false); play(); };
  const toggle = () => {
    if (listen && !listen.hidden) return unmute();
    if (paused) play(); else player.pause().catch(() => {});
  };
  // The end: Vimeo would show its own end screen ("More from …" with other videos). So the video stops just before
  // its last half second, goes back to the start and shows our Replay button instead. If Vimeo ever gets to the
  // real end first, the Replay layer covers its end screen completely.
  const replay = $(".vp__replay", box);
  let ended = false;
  const finish = hard => {
    if (ended) return;
    ended = true; paused = true;
    box.classList.add("is-paused", "is-ended");
    box.classList.toggle("is-hard-end", !!hard);
    replay.hidden = false;
    if (listen) listen.hidden = true;
    fill.style.width = "0%";
    player.pause().catch(() => {});
    player.setCurrentTime(0).catch(() => {});
    watch.ended(!muted);
  };
  replay.addEventListener("click", () => { setMuted(false); player.setCurrentTime(0).catch(() => {}); play(); });
  player.on("play", () => {
    paused = false; box.classList.remove("is-paused");
    if (ended) { ended = false; replay.hidden = true; box.classList.remove("is-ended", "is-hard-end"); }
    player.getMuted().then(m => { muted = m; box.classList.toggle("is-muted", m); }).catch(() => {});
    players.forEach(p => { if (p !== player) p.pause().catch(() => {}); });   // one video at a time
  });
  player.on("pause", () => { paused = true; box.classList.add("is-paused"); });
  player.on("ended", () => finish(true));
  player.on("timeupdate", d => {
    duration = d.duration || duration;
    watch.time(d.seconds, d.percent, d.duration, !muted && !paused && !ended);
    if (!ended && !paused && d.duration > 2 && d.seconds >= d.duration - 0.6) return finish(false);
    if (!ended) fill.style.width = (d.percent || 0) * 100 + "%";
  });
  const hit = $(".vp__hit", box);
  hit.addEventListener("pointerdown", e => { touch = e.pointerType === "touch"; });
  hit.addEventListener("click", () => {
    // On phones the first tap on a playing video just shows the controls.
    if (touch && !paused && !box.classList.contains("show-ui") && !(listen && !listen.hidden)) return showUi();
    toggle(); showUi();
  });
  box.addEventListener("pointermove", e => { if (e.pointerType === "mouse") showUi(); });
  listen?.addEventListener("click", unmute);
  $(".vp__toggle", box).addEventListener("click", () => { toggle(); showUi(); });
  $(".vp__mute", box).addEventListener("click", () => { if (listen && !listen.hidden) return unmute(); setMuted(!muted); showUi(); });
  $(".vp__full", box).addEventListener("click", () => {
    if (document.fullscreenElement || document.webkitFullscreenElement) return (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    const full = box.requestFullscreen || box.webkitRequestFullscreen;
    if (full) full.call(box); else player.requestFullscreen().catch(() => {});
  });
  const track = $(".vp__track", box);
  const seek = pct => { if (duration) player.setCurrentTime(Math.max(0, Math.min(1, pct)) * duration * 0.999).catch(() => {}); };
  track.addEventListener("click", e => { const r = track.getBoundingClientRect(); seek((e.clientX - r.left) / r.width); showUi(); });
  track.addEventListener("keydown", e => {
    const step = { ArrowRight: .05, ArrowLeft: -.05 }[e.key];
    if (step) { e.preventDefault(); seek(parseFloat(fill.style.width || 0) / 100 + step); }
  });
}
// The box takes the video's own shape (e.g. the 4:3 thank-you video), at most 600px tall.
function fitVideoShape(box, player) {
  Promise.all([player.getVideoWidth(), player.getVideoHeight()]).then(([w, h]) => {
    if (!w || !h) return;
    box.style.aspectRatio = w + " / " + h;
    if (h > w * .6) box.style.maxWidth = Math.round(600 * w / h) + "px";
  }).catch(() => {});
}

/* ---------- Results wall (tap an image to see it bigger) ---------- */
const PROOF_DIR = "/assets/mert/proof/";
$$(".results-under-form").forEach(sec => { if (!PROOF.length) sec.hidden = true; });
$$("[data-proof]").forEach(wall => {
  wall.innerHTML = PROOF.map(([name, w, h, alt]) =>
    `<button type="button" class="tshot" data-full="${PROOF_DIR + name}-full.webp"><img loading="lazy" decoding="async" src="${PROOF_DIR + name}.webp" width="${w}" height="${h}" alt="${esc(alt)}"></button>`).join("");
});
const zoom = $("#zoom");
document.addEventListener("click", e => {
  const shot = e.target.closest(".tshot");
  if (!shot || !zoom) return;
  const img = $("img", zoom), small = $("img", shot);
  img.src = small.currentSrc || small.src;   // straight away, then the sharp version
  img.alt = small.alt;
  const full = new Image();
  full.onload = () => { if (img.alt === small.alt) img.src = full.src; };
  full.src = shot.dataset.full;
  zoom.showModal();
});
zoom?.addEventListener("click", () => zoom.close());

/* ---------- Sticky button at the bottom: after the hero, hidden while the form is on screen ---------- */
const sticky = $("#sticky-cta");
if (sticky) {
  document.body.classList.add("has-sticky");
  const hero = $(".hero"), target = $(sticky.dataset.hide);
  const tick = () => {
    const past = window.scrollY > hero.offsetTop + hero.offsetHeight - 80;
    const r = target.getBoundingClientRect();
    sticky.classList.toggle("on", past && !(r.top < innerHeight && r.bottom > 0));
  };
  addEventListener("scroll", tick, { passive: true });
  addEventListener("resize", tick);
  tick();
}

/* ---------- Phone box with a searchable country picker (all countries, US first) ---------- */
// The page keeps its plain <select name="cc"> (so the rest of the code reads form.cc as before); it is hidden and a
// button + searchable list like "🇺🇸 +1 ▾ → 🔎 search → Ukraine +380" sits on top of it.
function phoneField(select, input) {
  if (!select.options.length) select.innerHTML = COUNTRY_OPTIONS;
  const country = () => select.selectedOptions[0]?.dataset.country || "US";
  const wrap = select.parentElement;
  wrap.classList.add("phone--picker");
  const btn = document.createElement("button");
  btn.type = "button"; btn.className = "cc-btn"; btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-label", "Country code");
  const pop = document.createElement("div");
  pop.className = "cc-pop"; pop.hidden = true;
  pop.innerHTML = `<div class="cc-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="search" placeholder="Search country" aria-label="Search country" autocomplete="off"></div><ul class="cc-list" role="listbox"></ul>`;
  select.hidden = true; select.tabIndex = -1;
  wrap.insertBefore(btn, select); wrap.appendChild(pop);
  const search = $("input", pop), list = $(".cc-list", pop);
  const paintBtn = () => { const i = countryInfo(country()); btn.innerHTML = `<span class="cc-flag">${i.flag}</span><span>+${i.code}</span><svg class="cc-caret" viewBox="0 0 24 24" fill="currentColor"><path d="M7 10l5 5 5-5z"/></svg>`; input.placeholder = phoneHint(country()).replace(/^like /, ""); };
  const paintList = q => {
    q = (q || "").trim().toLowerCase().replace(/^\+/, "");
    const rows = COUNTRIES.filter(x => !q || x.name.toLowerCase().includes(q) || x.code.startsWith(q) || x.c.toLowerCase() === q);
    list.innerHTML = rows.map((x, n) => `${n === TOP_COUNTRIES.length && !q ? '<li class="cc-sep" aria-hidden="true"></li>' : ""}<li role="option" data-c="${x.c}" class="${x.c === country() ? "on" : ""}"><span class="cc-flag">${x.flag}</span><span class="cc-name">${esc(x.name)}</span><span class="cc-code">+${x.code}</span></li>`).join("") || `<li class="cc-none">No country found</li>`;
  };
  const pick = c => { const o = [...select.options].find(o => o.dataset.country === c); if (o) { o.selected = true; paintBtn(); } };
  const openPop = () => { paintList(""); pop.hidden = false; btn.setAttribute("aria-expanded", "true"); search.value = ""; if (matchMedia("(hover: hover)").matches) search.focus(); $(".on", list)?.scrollIntoView({ block: "center" }); };
  const closePop = () => { pop.hidden = true; btn.setAttribute("aria-expanded", "false"); };
  btn.addEventListener("click", () => pop.hidden ? openPop() : closePop());
  search.addEventListener("input", () => paintList(search.value));
  search.addEventListener("keydown", e => { if (e.key === "Enter") { e.preventDefault(); const f = $("li[data-c]", list); if (f) f.click(); } if (e.key === "Escape") { e.stopPropagation(); closePop(); btn.focus(); } });
  list.addEventListener("click", e => { const li = e.target.closest("li[data-c]"); if (!li) return; pick(li.dataset.c); closePop(); if (input.value.trim()) check(true); input.focus(); });
  document.addEventListener("click", e => { if (!pop.hidden && !wrap.contains(e.target)) closePop(); });

  // → null when empty, else { ok, e164, national, country }. A typed "+44…" switches the country.
  const check = show => {
    const raw = input.value.trim();
    if (!raw) { input.removeAttribute("aria-invalid"); return null; }
    const p = readPhone(raw, country());
    if (p.country && p.country !== country()) pick(p.country);
    if (show) { input.setAttribute("aria-invalid", !p.ok); if (p.ok) input.value = formatPhone(p.national, p.country); }
    return p;
  };
  // Format as they type, keeping the cursor at the end when they're typing at the end.
  input.addEventListener("input", e => {
    const atEnd = input.selectionStart === input.value.length;
    if (atEnd && e.inputType !== "deleteContentBackward") { const v = formatTyping(input.value, country()); if (v !== input.value) input.value = v; }
    if (input.getAttribute("aria-invalid") === "true" && check(false)?.ok) input.removeAttribute("aria-invalid");
  });
  input.addEventListener("blur", () => { if (input.value.trim()) check(true); });
  select.addEventListener("change", () => { paintBtn(); if (input.value.trim()) check(true); });
  paintBtn();
  const problem = p => !p ? "Please add your phone number."
    : !p.ok ? "Please add a valid " + countryInfo(p.country).name + " phone number (" + phoneHint(p.country) + ")." : "";
  return { check, country, pick, problem };
}
const COUNTRY_OPTIONS = COUNTRIES.map(x => `<option value="+${x.code}" data-country="${x.c}">${x.flag} +${x.code}</option>`).join("");
const phoneBad = p => p ? "a valid " + countryInfo(p.country).name + " phone number (" + phoneHint(p.country) + ")" : "a phone number";

// Which country the visitor is in, for the phone box: Vercel's IP country (/api/geo), else their time zone, else
// their browser language. Remembered for 30 days. calls back with a two-letter code, or "" if unsure.
const TZ_COUNTRY = { "Europe/London": "GB", "Europe/Dublin": "IE", "Europe/Amsterdam": "NL", "Europe/Brussels": "BE", "Europe/Paris": "FR",
  "Europe/Berlin": "DE", "Europe/Madrid": "ES", "Europe/Rome": "IT", "Europe/Lisbon": "PT", "Europe/Zurich": "CH", "Europe/Vienna": "AT",
  "Europe/Stockholm": "SE", "Europe/Oslo": "NO", "Europe/Copenhagen": "DK", "Europe/Helsinki": "FI", "Europe/Warsaw": "PL", "Europe/Prague": "CZ",
  "Europe/Bucharest": "RO", "Europe/Athens": "GR", "Europe/Budapest": "HU", "Europe/Istanbul": "TR", "Asia/Jerusalem": "IL", "Asia/Dubai": "AE",
  "Asia/Riyadh": "SA", "Asia/Qatar": "QA", "Africa/Cairo": "EG", "Africa/Lagos": "NG", "Africa/Johannesburg": "ZA", "Africa/Nairobi": "KE",
  "Asia/Kolkata": "IN", "Asia/Karachi": "PK", "Asia/Singapore": "SG", "Asia/Manila": "PH", "Asia/Tokyo": "JP", "Australia/Sydney": "AU",
  "Australia/Melbourne": "AU", "Pacific/Auckland": "NZ", "America/Toronto": "CA", "America/Vancouver": "CA", "America/Mexico_City": "MX",
  "America/Sao_Paulo": "BR", "America/Argentina/Buenos_Aires": "AR", "America/Bogota": "CO" };
function visitorCountry(done) {
  const ok = c => (c && COUNTRIES.some(x => x.c === c) ? c : "");
  const saved = ok(store.get("country"));
  if (saved) return done(saved);
  const guess = () => {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    const lang = ((navigator.language || "").split("-")[1] || "").toUpperCase();
    return ok(TZ_COUNTRY[tz]) || (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Detroit)/.test(tz) ? "US" : "") || ok(lang);
  };
  let answered = false;
  const finish = c => { if (answered) return; answered = true; if (c) store.set("country", c); done(c); };
  setTimeout(() => finish(guess()), 1500);   // never wait long for it
  fetch("/api/geo", { cache: "no-store" }).then(r => r.ok ? r.json() : {}).then(d => finish(ok(d.country) || guess())).catch(() => finish(guess()));
}

/* ======================================================================= */
/* /discord: the opt-in                                            */
/* ======================================================================= */
if (PAGE === "discord") {
  const form = $("#optin-form"), err = $("#optin-error");
  form.cc.innerHTML = COUNTRY_OPTIONS;
  const phone = phoneField(form.cc, form.phone);
  visitorCountry(c => { if (c && !form.phone.value.trim() && !(store.get("draft") || {}).country) phone.pick(c); });
  // What they type is kept, so a reload doesn't wipe it.
  const saveDraft = () => store.set("draft", { name: form.name.value, email: form.email.value, phone: form.phone.value, country: phone.country() });
  form.addEventListener("input", saveDraft);
  const draft = store.get("draft") || (lead.email ? { name: lead.name, email: lead.email, phone: lead.phoneNational || "", country: lead.country } : null);
  if (draft) {
    if (draft.country) phone.pick(draft.country);
    ["name", "email", "phone"].forEach(k => { if (!form[k].value && draft[k]) form[k].value = draft[k]; });
  }
  form.addEventListener("submit", e => {
    e.preventDefault();
    form.name.value = tidyName(form.name.value);
    const name = form.name.value, email = form.email.value.trim(), p = phone.check(true);
    const bad = [];
    form.name.setAttribute("aria-invalid", !name); if (!name) bad.push("your name");
    form.phone.setAttribute("aria-invalid", !p?.ok); if (!p?.ok) bad.push(phoneBad(p));
    form.email.setAttribute("aria-invalid", !emailOk(email)); if (!emailOk(email)) bad.push("a valid email");
    if (bad.length) { err.textContent = "Please add " + bad.join(", ") + "."; err.hidden = false; analytics.once("s:optin_error"); return; }
    err.hidden = true;
    lead = { name, email, phone: p.e164, phoneNational: form.phone.value.trim(), country: p.country };
    saveDraft();
    store.set("lead", lead);
    const next = abPage();
    analytics.set({ ver: TRACK_VER[next] });
    analytics.once("s:optin", { now: true });
    sendLead({ name, email, phone: p.e164, country: p.country, version: CONFIG.versions[next] });
    try { sessionStorage.setItem("mert_just_joined", "1"); } catch {}
    go(next);
  });
  form.addEventListener("focusin", () => analytics.once("s:optin_start"));
  // Load the next page's video player and calendar in hidden frames once they start the form, so page 2 opens fast.
  form.addEventListener("focusin", () => setTimeout(() => {
    [CONFIG.videos.vsl && vimeoEmbedUrl(CONFIG.videos.vsl, true, false).href].filter(Boolean).forEach(src => {
      const f = document.createElement("iframe");
      f.src = src; f.title = ""; f.tabIndex = -1; f.setAttribute("aria-hidden", "true");
      f.style.cssText = "position:fixed;left:-10000px;top:0;width:640px;height:360px;opacity:0;pointer-events:none;border:0";
      f.addEventListener("load", () => setTimeout(() => f.remove(), 8000));
      document.body.appendChild(f);
    });
  }, 1500), { once: true });
}

/* ======================================================================= */
/* /apply: VSL, then the application, then the calendar            */
/* ======================================================================= */
if (PAGE === "apply" || PAGE === "apply2") {
  // They just joined: a short burst of purple confetti, once.
  try { if (sessionStorage.getItem("mert_just_joined")) { sessionStorage.removeItem("mert_just_joined"); confetti(); } } catch {}
  mountVideo($("#vsl"), CONFIG.videos.vsl, { autoplay: true, title: "Watch this first", name: "vsl" });
  const nqBtn = $("#nq-discord");
  if (nqBtn) { nqBtn.href = CONFIG.discordUrl; nqBtn.addEventListener("click", () => analytics.once("s:nq_discord", { now: true })); }
}
if (PAGE === "apply") {
  const quiz = $("#quiz"), form = $("#quiz-form"), bar = $("#quiz-bar"), back = $("#quiz-back");
  const knewThem = !!lead.email;   // came through /discord: we can save each answer as it's given
  const steps = [...QUESTIONS, ...CONTACT_QUESTIONS];
  const answers = {};
  let index = 0, sent = "", advanceTimer = null;

  form.innerHTML = steps.map((q, i) => {
    const id = "q-" + q.key;
    const ok = `<div class="q__actions"><button type="button" class="q__ok">OK <span aria-hidden="true">→</span></button><span class="q__hint">press Enter ↵</span></div>`;
    const field = q.type === "choice"
      ? `<div class="q__opts" role="radiogroup" aria-labelledby="${id}-t">${q.options.map((o, k) =>
          `<label class="q__opt"><input type="radio" name="${q.key}" value="${esc(o)}"><span class="q__key">${String.fromCharCode(65 + k)}</span><span>${esc(o)}</span></label>`).join("")}</div>`
      : q.type === "long"
        ? `<textarea class="input" id="${id}" name="${q.key}" placeholder="${esc(q.placeholder || "")}"></textarea>${ok}`
        : q.type === "phone"
          ? `<div class="phone"><select class="select" name="cc" aria-label="Country">${COUNTRY_OPTIONS}</select><input class="input" id="${id}" name="phone" type="tel" autocomplete="tel-national" placeholder="${esc(q.placeholder)}"></div>${ok}<p class="q__consent">By continuing, you agree to receive emails, calls and texts (incl. automated) from MertFutures about your application and our programs. Consent is not a condition of purchase. Msg &amp; data rates may apply. Reply STOP to opt out, HELP for help. 18+ only. <a href="/privacy" target="_blank">Privacy</a> · <a href="/terms" target="_blank">Terms</a></p>`
          : `<input class="input" id="${id}" name="${q.key}" type="${q.type === "email" ? "email" : "text"}" placeholder="${esc(q.placeholder || "")}"${q.autocomplete ? ` autocomplete="${q.autocomplete}"` : ' autocomplete="off"'}>${ok}`;
    return `<div class="q" data-i="${i}" hidden><label class="q__title" id="${id}-t" for="${id}">${esc(q.title)}</label>${q.help ? `<p class="q__help">${esc(q.help)}</p>` : ""}${field}<p class="q__err" hidden></p></div>`;
  }).join("");
  const stepEls = $$(".q", form);
  const phone = phoneField(form.cc, form.elements.phone);
  if (lead.country && COUNTRIES.some(x => x.c === lead.country)) phone.pick(lead.country);
  else visitorCountry(c => { if (c && !form.elements.phone.value.trim()) phone.pick(c); });
  if (lead.phoneNational) form.elements.phone.value = lead.phoneNational;
  if (lead.name) form.elements.name.value = lead.name;
  if (lead.email) form.elements.email.value = lead.email;

  const show = i => {
    clearTimeout(advanceTimer);
    index = i;
    stepEls.forEach((el, k) => { el.hidden = k !== i; el.classList.toggle("is-in", k === i); });
    bar.style.width = (i / steps.length) * 100 + "%";
    back.disabled = i === 0;
    const input = $("input:not([type=radio]), textarea", stepEls[i]);
    if (input && matchMedia("(hover: hover)").matches) input.focus({ preventScroll: true });
  };
  const valueOf = q => q.type === "choice" ? form.querySelector(`input[name="${q.key}"]:checked`)?.value || "" : (form.elements[q.key]?.value || "").trim();
  // Saves the answers so far to their row (rows are matched by email, so only once we have one).
  const save = last => {
    if (!lead.email) return;
    const data = { name: lead.name || "", email: lead.email, ...(lead.phone ? { phone: lead.phone, country: lead.country || "" } : {}), ...answers };
    const out = CONFIG.disqualify.includes(answers.investment);
    if (last) data.stage = out ? "not_qualified" : "applied";
    const key = JSON.stringify(data);
    if (key !== sent) { sent = key; sendLead(data, "application"); }
    if (last) analytics.once(out ? "s:not_qualified" : "s:applied", { now: true });
  };
  const next = () => {
    const q = steps[index], el = stepEls[index], err = $(".q__err", el);
    if (q.key === "name") form.elements.name.value = tidyName(form.elements.name.value);
    let value = valueOf(q), problem = "";
    if (q.type === "phone") {
      const p = phone.check(true);
      problem = phone.problem(p);
      if (!problem) { value = p.e164; lead.phone = p.e164; lead.country = p.country; lead.phoneNational = form.elements.phone.value.trim(); store.set("lead", lead); }
    }
    else if (!value) problem = q.type === "choice" ? "Please pick an answer." : "Please fill this in.";
    else if (q.type === "email" && !emailOk(value)) problem = "Please enter a valid email.";
    if (problem) { err.textContent = problem; err.hidden = false; return; }
    err.hidden = true;
    const last = index === steps.length - 1;
    if (q.key === "phone") {
      // The number and its country go on their row (and to GoHighLevel), with the finished application.
      save(last);
    } else if (q.key === "name" || q.key === "email") {
      const changed = lead[q.key] !== value;
      lead[q.key] = value; store.set("lead", lead);
      // Someone who didn't come through /discord: their email makes this their opt-in (a new row in the sheet).
      if (q.key === "email" && (!knewThem || changed)) {
        analytics.once("s:optin", { now: true });
        sendLead({ name: lead.name, email: lead.email, phone: lead.phone || "", country: lead.country || "" });
      }
      if (q.key === "email") { save(false); initCalendar(); }
    } else {
      answers[q.key] = value;
      analytics.once("s:apply_start"); analytics.once("q:a1:" + q.key);
      save(last);
    }
    if (!last) return show(index + 1);
    bar.style.width = "100%";
    quiz.hidden = true;
    if (CONFIG.disqualify.includes(answers.investment)) {
      // Their answers went to the sheet just above; give the send a moment, then the not-qualified page.
      return setTimeout(() => go("notqualified"), 700);
    } else {
      initCalendar();
      $("#cal").classList.add("is-open");
    }
    $(".book-panel").scrollIntoView({ behavior: "smooth", block: "start" });
  };
  form.addEventListener("submit", e => e.preventDefault());
  form.addEventListener("click", e => {
    if (e.target.closest(".q__ok")) return next();
    // A pick (even of the answer already chosen) moves on after a moment, so they can see it.
    if (e.target.matches("input[type=radio]")) { clearTimeout(advanceTimer); advanceTimer = setTimeout(next, 450); }
  });
  form.addEventListener("keydown", e => {
    if (e.key === "Enter" && !e.shiftKey && e.target.matches("input, textarea")) { e.preventDefault(); next(); }
  });
  back.addEventListener("click", () => { if (index > 0) show(index - 1); });
  show(0);
  if (knewThem) calendarSoon(quiz);   // loads hidden in the background, so it's ready the moment the last answer is in
}

/* ---------- Purple confetti (about 2 seconds, skipped for people who turn motion off) ---------- */
function confetti() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const c = document.createElement("canvas"), ctx = c.getContext("2d"), dpr = Math.min(devicePixelRatio || 1, 2);
  c.className = "confetti"; c.setAttribute("aria-hidden", "true");
  document.body.appendChild(c);
  const size = () => { c.width = innerWidth * dpr; c.height = innerHeight * dpr; };
  size();
  const colors = ["#a855f7", "#c084fc", "#e9d5ff", "#7c3aed", "#ffffff"];
  const bits = Array.from({ length: 160 }, (_, i) => {
    const fromLeft = i % 2 === 0, angle = (fromLeft ? -60 : -120) + (Math.random() - .5) * 50;
    const speed = (9 + Math.random() * 10) * dpr;
    return {
      x: (fromLeft ? .08 : .92) * c.width, y: c.height * .75,
      vx: Math.cos(angle * Math.PI / 180) * speed, vy: Math.sin(angle * Math.PI / 180) * speed,
      w: (6 + Math.random() * 6) * dpr, h: (3 + Math.random() * 4) * dpr,
      r: Math.random() * Math.PI, vr: (Math.random() - .5) * .3, color: colors[i % colors.length],
    };
  });
  const start = performance.now();
  const frame = now => {
    const t = now - start;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - 1500) / 700);
    bits.forEach(b => {
      b.vy += .35 * dpr; b.vx *= .99; b.x += b.vx; b.y += b.vy; b.r += b.vr;
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(b.r); ctx.fillStyle = b.color;
      ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h); ctx.restore();
    });
    if (t < 2200) requestAnimationFrame(frame); else c.remove();
  };
  requestAnimationFrame(frame);
}

/* ======================================================================= */
/* /apply-2: VSL, then a short form beside the calendar (iClose style)       */
/* ======================================================================= */
// The calendar sits blurred and locked beside the form and opens once every answer is in. Visitors who didn't
// come through /discord also give name, email and phone at the top; that counts as their opt-in.
const APPLY2_FIELDS = ["reason", "experience", "motivation", "investment", "ready", "instagram"];
if (PAGE === "apply2") {
  const form = $("#apply-form"), cal = $("#booker-cal"), frameBox = $("#cal-frame");
  const knowThem = !!(lead.name && lead.email && lead.phone);
  let phone = null, optinSent = knowThem, sent = "", timer = null, wasOpen = false;
  if (knowThem) $("#contact-fields").remove();
  else {
    form.cc.innerHTML = COUNTRY_OPTIONS;
    phone = phoneField(form.cc, form.phone);
    visitorCountry(c => { if (c && !form.phone.value.trim()) phone.pick(c); });
    if (lead.name) form.elements.name.value = lead.name;
    if (lead.email) form.elements.email.value = lead.email;
    form.elements.name.addEventListener("blur", () => { form.elements.name.value = tidyName(form.elements.name.value); });
  }
  const answers = () => Object.fromEntries(APPLY2_FIELDS.map(k => [k, (form.elements[k].value || "").trim()]));
  // Name, email and phone, once all three are valid (→ the opt-in), or null.
  const contact = () => {
    if (knowThem) return null;
    const name = tidyName(form.elements.name.value), email = form.elements.email.value.trim(), p = phone.check(false);
    return name && emailOk(email) && p && p.ok ? { name, email, phone: p.e164, country: p.country, phoneNational: form.elements.phone.value.trim() } : null;
  };
  const update = () => {
    const c = contact();
    if (c && !optinSent) {
      optinSent = true;
      lead = { ...c };
      store.set("lead", lead);
      analytics.once("s:optin", { now: true });
      sendLead({ name: c.name, email: c.email, phone: c.phone, country: c.country }, "optin");
      initCalendar();
    }
    const a = answers(), done = Object.values(a).every(Boolean) && (knowThem || !!c);
    Object.entries(a).forEach(([k, v]) => { if (v) { analytics.once("s:apply_start"); analytics.once("q:a2:" + k); } });
    const out = done && CONFIG.disqualify.includes(a.investment), open = done && !out;
    cal.classList.toggle("is-locked", !open);
    frameBox.inert = !open;
    $("#cal-lock").hidden = open;
    $("#st-form").classList.toggle("on", !open);
    $("#st-book").classList.toggle("on", open);
    // Phones: the calendar is under the form, so bring it into view when it opens.
    if (open && !wasOpen && matchMedia("(max-width: 860px)").matches) cal.scrollIntoView({ behavior: "smooth", block: "start" });
    wasOpen = open;
    // Saved once the form is complete (and again if they change it), a moment later so typing doesn't send a row per key.
    clearTimeout(timer);
    if (!done) return;
    timer = setTimeout(() => {
      const data = { name: lead.name || "", email: lead.email, ...a, stage: out ? "not_qualified" : "applied" }, key = JSON.stringify(data);
      if (key !== sent) { sent = key; sendLead(data, "application"); }
      analytics.once(out ? "s:not_qualified" : "s:applied", { now: true });
      if (out) setTimeout(() => go("notqualified"), 700);
    }, 1500);
  };
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  form.addEventListener("submit", e => e.preventDefault());
  if (knowThem) calendarSoon(form);   // loads behind the blur in the background, so it's ready the moment the form is done
  update();
}

/* ---------- GoHighLevel calendar ---------- */
// The calendar is the heaviest thing on the page, so the video goes first: it loads once the page has finished
// loading (plus a moment), or as soon as they touch the form, whichever comes first. Only ever once.
function calendarSoon(form) {
  let started = false;
  const start = () => { if (!started) { started = true; initCalendar(); } };
  ["pointerdown", "focusin", "keydown"].forEach(ev => form.addEventListener(ev, start, { once: true, passive: true }));
  const afterLoad = () => setTimeout(start, 2000);
  if (document.readyState === "complete") afterLoad(); else addEventListener("load", afterLoad, { once: true });
  setTimeout(start, 9000);   // even if something on the page is slow to finish loading
}
function initCalendar() {
  const frame = $("#cal-frame");
  if (!frame) return;
  const cal = CONFIG.neetoCal || {};
  if (!cal.id) {
    frame.innerHTML = '<div class="cal-ph"><strong>Calendar goes here</strong><span>Add the NeetoCal embed details to neetoCal in CONFIG (assets/site/funnel.js).</span></div>';
    return;
  }
  // Loaded once per person (again only if their email changes), with their name and email filled in.
  const who = lead.email || "";
  if (frame.dataset.for === who && frame.dataset.loaded) return;
  frame.dataset.for = who; frame.dataset.loaded = "1";
  frame.classList.add("is-neeto");
  frame.innerHTML = '<div id="neeto-cal" style="width:100%"></div>';
  // NeetoCal's own loader (from its embed code): queues the call until its script has loaded.
  window.neetoCal = window.neetoCal || { embed: function () { (neetoCal.q = neetoCal.q || []).push(arguments); } };
  const params = { dynamicHeight: true };
  if (lead.name) params.name = lead.name;
  if (lead.email) params.email = lead.email;
  neetoCal.embed({
    type: "inline", id: cal.id, organization: cal.organization, elementSelector: "#neeto-cal",
    styles: "height: 100%; width: 100%;", queryParams: params, slug: cal.slug,
    isSidebarAndCoverImgHidden: "true", shouldForwardQueryParams: "false",   // "true": only the calendar, no host / duration / location panel
  });
  if (!document.querySelector('script[src*="cdn.neetocal.com"]')) {
    const js = document.createElement("script");
    js.src = "https://cdn.neetocal.com/javascript/embed.js"; js.async = true;
    document.head.appendChild(js);
  }
}
// When the call is booked, move on to /booked. NeetoCal's calendar runs in a frame on *.neetocal.com and tells
// the page through a message; any message from there that talks about a finished booking counts.
// Add ?debug to a page 2 link to see every message the calendar sends in the browser console.
let bookingSent = false;
// The call's time from the calendar's message: { start, end } (ISO), or null when it isn't in there.
function callTime(data) {
  const found = window.callCalendar && callCalendar.fromMessage(data);
  if (found) return found;
  let text = "";
  try { text = typeof data === "string" ? data : JSON.stringify(data); } catch {}
  const now = Date.now();
  const times = (text.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})/g) || [])
    .map(t => new Date(t)).filter(d => !isNaN(d) && d.getTime() > now + 5 * 6e4 && d.getTime() < now + 400 * 864e5).sort((x, y) => x - y);
  return times.length ? { start: times[0].toISOString(), end: times[1] ? times[1].toISOString() : null } : null;
}
// "Mon, Nov 23, 7:00 PM (Europe/Berlin)": the call time in the visitor's own time zone, for the sheet.
function callTimeText(iso) {
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
  try { return new Date(iso).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) + (tz ? " (" + tz + ")" : ""); }
  catch { return iso; }
}
const BOOKED_WORDS = /(booking|meeting|event|appointment)[-_ .]?(confirmed|created|scheduled|completed?|success|booked)|booked|scheduled/i;
addEventListener("message", e => {
  if (/[?&]debug\b/.test(location.search)) console.log("[calendar message]", e.origin, e.data);
  if ((PAGE !== "apply" && PAGE !== "apply2") || bookingSent) return;
  let fromNeeto = false;
  try { fromNeeto = /(^|\.)neetocal\.com$/.test(new URL(e.origin).hostname); } catch {}
  if (!fromNeeto) return;
  let text = "";
  try { text = typeof e.data === "string" ? e.data : JSON.stringify(e.data); } catch {}
  if (!BOOKED_WORDS.test(text) || /height|resize/i.test(text) && !/confirm|booked|scheduled|success/i.test(text)) return;
  bookingSent = true;
  analytics.once("s:booked", { now: true });
  const when = callTime(e.data);
  sendLead({ name: lead.name || "", email: lead.email || "", phone: lead.phone || "", call_time: when ? callTimeText(when.start) : "" }, "booked");
  store.set("booking", { bookedAt: Date.now(), sent: true, ...(when || {}) });
  setTimeout(() => go("booked"), 1500);
});

/* ======================================================================= */
/* /booked                                                          */
/* ======================================================================= */
if (PAGE === "booked") {
  // Reached /booked without the calendar's message (e.g. NeetoCal's "redirect after booking"): still mark the
  // row as booked, once.
  { const b = store.get("booking"); if (lead.email && !(b && b.sent)) { sendLead({ name: lead.name || "", email: lead.email, phone: lead.phone || "" }, "booked"); store.set("booking", { ...(b || {}), bookedAt: Date.now(), sent: true }); } }
  mountVideo($("#next-steps"), CONFIG.videos.nextSteps, { autoplay: true, title: "Next steps", name: "nextSteps" });
  const grid = $("#faq-videos");
  grid.innerHTML = CONFIG.faqVideos.map(([q, url], i) =>
    `<article class="vid-card"><h3>${esc(q)}</h3><div class="vslframe" data-faq="${i}">${url ? "" : '<div class="vph"><span class="play"><svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 4l14 8-14 8z"/></svg></span><span class="vtxt">Video coming soon</span></div>'}</div></article>`).join("");
  $$("[data-faq]", grid).forEach((box, i) => {
    const [q, url, name] = CONFIG.faqVideos[i];
    if (url) videoOnClick(box, url, q, name);
  });
  // Step 3 of "Confirm your call": add-to-calendar links (assets/call-calendar.js). With the call time from the
  // calendar they add the exact event; without it, Google and Outlook open a new event for them to set the time.
  const booking = store.get("booking") || {};
  if (window.callCalendar) {
    const cal = callCalendar.links({ start: booking.start, end: booking.end, minutes: CONFIG.call.minutes, title: CONFIG.call.title, details: CONFIG.call.details, email: lead.email });
    $("#addcal-google").href = cal.google;
    $("#addcal-outlook").href = cal.outlook;
    if (cal.apple) { $("#addcal-apple").href = cal.apple; $("#addcal-apple").hidden = false; }
    if (!booking.start) $("#addcal-hint").textContent = "Tap an icon, then set the time from your confirmation email.";
  }
  ["google", "apple", "outlook"].forEach(k => $("#addcal-" + k)?.addEventListener("click", () => analytics.once("s:addcal_" + k, { now: true })));
}
