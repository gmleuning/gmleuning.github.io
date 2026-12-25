/* Category pages: show one item at a time (chosen by #hash), and a lightbox for each item's images. */
(function () {
  var root = document.documentElement;
  root.classList.add("js");

  // ---- language: the 한국어 / English button (choice shared with the C.V.'s own switch) ----
  var isKo = function () { return root.classList.contains("ko"); };
  function setLang(ko) {
    root.classList.toggle("ko", ko);
    root.lang = ko ? "ko" : "en";
    var t = ko ? root.dataset.titleKo : root.dataset.titleEn;
    if (t) document.title = t;
    try { localStorage.setItem("cv-lang", ko ? "ko" : "en"); } catch (e) {}
  }
  document.addEventListener("click", function (e) {
    if (e.target.closest && e.target.closest("[data-lang-toggle]")) setLang(!isKo());
  });

  // ---- one item at a time ----
  var items = [].slice.call(document.querySelectorAll(".item"));
  var links = [].slice.call(document.querySelectorAll(".list a[data-item]"));
  function show(id) {
    if (!items.length) return;
    var target = items.filter(function (a) { return a.id === id; })[0] || items[0];
    items.forEach(function (a) { a.classList.toggle("on", a === target); });
    links.forEach(function (l) { var on = l.dataset.item === target.id; l.classList.toggle("on", on); if (on) l.setAttribute("aria-current", "true"); else l.removeAttribute("aria-current"); });
  }
  // Phones: on a page with a list of two or more entries (not the syllabus covers), the list shows alone
  // until an entry is picked; then only that entry shows (CSS: html.listed / html.picked).
  // On a page of image covers (mixtapes), the grid of covers takes the list's place.
  var cov = document.querySelector(".item.covers"), pics = !!cov && cov.classList.contains("pics");
  var listed = links.length > 1 && (!cov || pics);
  if (listed) document.documentElement.classList.add("listed");
  if (listed && pics) document.documentElement.classList.add("pics");
  function fromHash() {
    var id = decodeURIComponent(location.hash.slice(1));
    show(id);
    if (listed) document.documentElement.classList.toggle("picked", items.some(function (a) { return a.id === id && a !== cov; }));
  }
  if (items.length) {
    fromHash();
    // Some phone browsers skip "hashchange" (popstate still fires), so listen for both and for taps on the list.
    var shown = location.hash;
    var onHash = function () {
      if (location.hash === shown) return;
      shown = location.hash;
      fromHash();
      if (innerWidth <= 760 && !listed) { var on = document.querySelector(".item.on"); if (on) on.scrollIntoView({ block: "start" }); } else scrollTo(0, 0);
    };
    addEventListener("hashchange", onHash);
    addEventListener("popstate", onHash);
    links.forEach(function (l) { l.addEventListener("click", function () { setTimeout(onHash, 0); }); });
  }

  // Android 17 mutes a browser that is in the background once Chrome stops its media service, and
  // Chrome stops it in the gap between one track ending and the next starting. A near-silent loop
  // that plays alongside the track player keeps something playing through that gap. Android only.
  var keep = null;
  function keepAlive(on) {
    if (!/Android/.test(navigator.userAgent)) return;
    if (!keep) {
      // 10 seconds of 8 kHz WAV at the smallest step above silence (Chrome ignores media under 5 seconds)
      var n = 80000, b = new DataView(new ArrayBuffer(44 + n * 2));
      var w = function (o, t) { for (var k = 0; k < t.length; k++) b.setUint8(o + k, t.charCodeAt(k)); };
      w(0, "RIFF"); b.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
      b.setUint32(16, 16, true); b.setUint16(20, 1, true); b.setUint16(22, 1, true);
      b.setUint32(24, 8000, true); b.setUint32(28, 16000, true); b.setUint16(32, 2, true); b.setUint16(34, 16, true);
      w(36, "data"); b.setUint32(40, n * 2, true);
      for (var k = 0; k < n; k++) b.setInt16(44 + k * 2, k % 2 ? 1 : -1, true);
      keep = new Audio(URL.createObjectURL(new Blob([b], { type: "audio/wav" })));
      keep.loop = true;
    }
    if (on) { var pr = keep.play(); if (pr && pr.catch) pr.catch(function () {}); } else keep.pause();
  }

  // ---- track players: APlayer (assets/vendor/aplayer) built from the list of track links, which stays as is without it ----
  [].forEach.call(document.querySelectorAll("[data-player]"), function (p) {
    if (!window.APlayer) return;
    var box = document.createElement("div");
    p.insertBefore(box, p.firstChild);
    var ap = new APlayer({
      container: box,
      audio: [].map.call(p.querySelectorAll(".tracks a"), function (a) { return { name: a.dataset.name, artist: a.dataset.artist, url: a.href }; }),
      theme: getComputedStyle(root).getPropertyValue("--red").trim() || "#e8141b",
      preload: "none", mutex: true, loop: "none", order: "list", listFolded: false, listMaxHeight: "none"
    });
    p.classList.add("on");
    ap.on("play", function () { keepAlive(true); });
    // a track that ends also reports a pause; only a real pause, or the end of the list, stops the loop
    ap.on("pause", function () { if (!ap.audio.ended) keepAlive(false); });
    ap.on("ended", function () { setTimeout(function () { if (ap.audio.paused) keepAlive(false); }, 2000); });
    // Gapless hand-over: near the end of a track, load the next one in a second <audio>, and when the
    // track ends, play that one instead of starting a fresh download. With the screen off, Android
    // stops a page that falls silent, so a download that only starts once a song ends never finishes.
    var next = null;
    function bind(el) {
      el.preload = "auto";
      ap.events.audioEvents.forEach(function (name) {
        el.addEventListener(name, function (e) { if (el === ap.audio) ap.events.trigger(name, e); });
      });
    }
    ap.on("timeupdate", function () {
      var i = ap.list.index + 1, a = ap.audio;
      if (i >= ap.list.audios.length || !a.duration || a.duration - a.currentTime > 90) return;
      var url = ap.list.audios[i].url;
      if (next && next.url === url) return;
      var el = document.createElement("audio");
      bind(el); el.src = url; el.load();
      next = { url: url, el: el };
    });
    var setAudio = ap.setAudio;
    ap.setAudio = function (t) {
      if (next && next.url === t.url && ap.audio.ended) {
        var old = ap.audio;
        next.el.volume = old.volume; next.el.muted = old.muted;
        ap.audio = next.el; next = null;
        old.removeAttribute("src");
        ap.seek(0);
        if (!ap.paused) ap.audio.play();
        return;
      }
      next = null;
      return setAudio.apply(ap, arguments);
    };
    // Media Session: tells the phone/OS this page is a music player, so it keeps playing with the
    // screen off or the tab in the background, and shows track name and controls on the lock screen
    if (!("mediaSession" in navigator)) return;
    var ms = navigator.mediaSession, album = (p.closest(".item") || p).querySelector("h2");
    function step(d) {
      var n = ap.list.index + d;
      if (n < 0 || n >= ap.list.audios.length) return;
      ap.list.switch(n); ap.play();
    }
    function claim() {
      var t = ap.list.audios[ap.list.index];
      if (window.MediaMetadata) ms.metadata = new MediaMetadata({ title: t.name, artist: t.artist || "", album: album ? album.textContent : "" });
      var h = {
        play: function () { ap.play(); }, pause: function () { ap.pause(); },
        previoustrack: function () { step(-1); }, nexttrack: function () { step(1); },
        seekto: function (e) { if (e.seekTime != null) ap.seek(e.seekTime); }
      };
      Object.keys(h).forEach(function (k) { try { ms.setActionHandler(k, h[k]); } catch (err) {} });
    }
    ap.on("play", function () { claim(); ms.playbackState = "playing"; });
    ap.on("pause", function () { ms.playbackState = "paused"; });
    ap.on("listswitch", function () { setTimeout(function () { if (!ap.audio.paused) claim(); }, 0); });
  });

  // ---- zines: a cover on the shelf opens that one to scroll through ----
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("[data-zine]");
    if (!a) return;
    e.preventDefault();
    var item = a.closest(".item"), z = document.getElementById(a.dataset.zine);
    [].forEach.call(item.querySelectorAll(".zine"), function (s) { s.classList.toggle("on", s === z); });
    [].forEach.call(item.querySelectorAll("[data-zine]"), function (l) { l.classList.toggle("on", l === a); });
    z.scrollIntoView({ block: "start" });
    var r = z.querySelector(".reader"); r.scrollTop = 0; r.focus({ preventScroll: true });
  });

  // ---- lightbox ----
  var box, img, cap, count, list = [], idx = 0, last = null;
  function build() {
    box = document.createElement("div");
    box.className = "lb"; box.hidden = true;
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Images");
    box.innerHTML = '<button class="lb-x" type="button">close</button><button class="lb-p" type="button">prev</button>' +
      '<figure><img alt=""><figcaption><span class="lb-c"></span> <span class="lb-k"></span></figcaption></figure><button class="lb-n" type="button">next</button>';
    document.body.appendChild(box);
    img = box.querySelector("img"); cap = box.querySelector(".lb-c"); count = box.querySelector(".lb-k");
    box.querySelector(".lb-x").onclick = close;
    box.querySelector(".lb-p").onclick = function () { go(-1); };
    box.querySelector(".lb-n").onclick = function () { go(1); };
    box.addEventListener("click", function (e) { if (e.target === box) close(); });
    var x0 = null;
    box.addEventListener("touchstart", function (e) { x0 = e.touches[0].clientX; }, { passive: true });
    box.addEventListener("touchend", function (e) { if (x0 === null) return; var dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 40) go(dx < 0 ? 1 : -1); x0 = null; });
    document.addEventListener("keydown", function (e) {
      if (box.hidden) return;
      if (e.key === "Escape") close(); else if (e.key === "ArrowRight") go(1); else if (e.key === "ArrowLeft") go(-1);
    });
  }
  function render() { img.src = list[idx]; count.textContent = list.length > 1 ? (idx + 1) + " / " + list.length : ""; }
  function go(d) { idx = (idx + d + list.length) % list.length; render(); }
  function open(l, i, title) {
    if (!box) build();
    var ko = isKo(), L = ko ? ["닫기", "이전", "다음", "이미지"] : ["close", "prev", "next", "Images"];
    box.querySelector(".lb-x").textContent = L[0]; box.querySelector(".lb-p").textContent = L[1]; box.querySelector(".lb-n").textContent = L[2];
    box.setAttribute("aria-label", L[3]);
    list = l; idx = i || 0; cap.textContent = title || ""; last = document.activeElement;
    box.querySelector(".lb-p").hidden = box.querySelector(".lb-n").hidden = list.length < 2;
    box.hidden = false; render(); box.querySelector(".lb-x").focus();
  }
  function close() { box.hidden = true; if (last) last.focus(); }
  document.addEventListener("click", function (e) {
    var b = e.target.closest && e.target.closest("[data-gallery]");
    if (!b) return;
    e.preventDefault();
    try { open(JSON.parse(b.dataset.gallery), +b.dataset.index || 0, (isKo() && b.dataset.titleKo) || b.dataset.title); } catch (err) {}
  });
})();
