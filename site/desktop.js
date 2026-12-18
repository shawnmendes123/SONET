/*
 * The living desktop. Plays three made-up songs with synced lyrics, lets
 * visitors drag windows and open icons, and recolours everything from the
 * playing song's cover — the way SONET itself works.
 */
(() => {
  "use strict";
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const phone = () => matchMedia("(max-width: 860px)").matches;

  /* ---------------- Songs (original demo songs, not real releases) ---------------- */
  const SONGS = [
    {
      title: "Glass Weather",
      artist: "Lumen Coast",
      cover: "/assets/cover-glass.jpg",
      colors: ["#7b4dff", "#e0468a", "#3a3fb4"],
      lines: [
        [0, "I left the window open for the rain"],
        [4300, "It never knocks, it only writes your name"],
        [8800, "Across the glass in letters made of light"],
        [13300, "And I read them every night"],
        [17800, null],
        [20600, "We were weather, we were glass"],
        [24800, "Every storm was built to pass"],
        [29100, "Hold the colour, hold the blue"],
        [33400, "Every forecast leads to you"],
      ],
      length: 38500,
    },
    {
      title: "Paper Satellites",
      artist: "Saint Marlowe",
      cover: "/assets/cover-paper.jpg",
      colors: ["#e4572e", "#f2b84b", "#8a3324"],
      lines: [
        [0, "Paper satellites over the city"],
        [4600, "Folded from the letters that I never sent"],
        [9800, "Every one a little bit brighter"],
        [14200, "Every one a promise that I meant"],
        [18800, null],
        [21400, "So throw them up, throw them up"],
        [25200, "Let the night be the envelope"],
        [29600, "If you catch one, read it slow"],
        [33800, "Some things paper only knows"],
      ],
      length: 38500,
    },
    {
      title: "Roshni",
      artist: "Aasmaan",
      cover: "/assets/cover-roshni.jpg",
      colors: ["#f2953a", "#c2491d", "#7a2e5c"],
      lines: [
        [0, "रात की रोशनी में", "Raat ki roshni mein", "In the light of the night"],
        [4500, "तेरा नाम लिखा है", "Tera naam likha hai", "Your name is written"],
        [9000, "हवा में खुशबू है", "Hava mein khushbu hai", "There's a fragrance in the air"],
        [13500, "दिल ने सब कहा है", "Dil ne sab kaha hai", "My heart has said it all"],
        [18000, null],
        [21000, "चलो आज फिर से", "Chalo aaj phir se", "Come, once again today"],
        [25500, "सपनों में मिलते हैं", "Sapnon mein milte hain", "Let's meet in our dreams"],
      ],
      length: 31000,
    },
  ];

  /* ---------------- Playback ---------------- */
  const state = { i: 0, start: performance.now(), pausedAt: null, roman: true, active: -2 };
  const song = () => SONGS[state.i];
  const pos = () => {
    const t = (state.pausedAt ?? performance.now()) - state.start;
    return Math.max(0, t);
  };
  const fmt = (ms) => `${Math.floor(ms / 60000)}:${String(Math.floor((ms % 60000) / 1000)).padStart(2, "0")}`;
  const lineAt = (s, t) => {
    let idx = -1;
    s.lines.forEach((l, k) => {
      if (t >= l[0]) idx = k;
    });
    return idx;
  };

  const root = document.documentElement;
  const wpTrack = $("#wp-track");
  const fl = $("#floating");
  const flLine = $("#fl-line");
  const flSub = $("#fl-sub");

  function renderSong() {
    const s = song();
    s.colors.forEach((c, k) => root.style.setProperty(`--c${k + 1}`, c));
    $("#pl-art").src = s.cover;
    $("#ub-lid").style.setProperty("--cover", `url(${s.cover})`);
    $("#pl-title").textContent = s.title;
    $("#pl-artist").textContent = s.artist;
    $("#pl-dur").textContent = fmt(s.length);
    $("#pl-roman-wrap").hidden = !s.lines.some((l) => l[2]);
    $("#party-art").src = s.cover;
    $("#party-title").textContent = s.title;
    $("#party-artist").textContent = s.artist;
    $("#menu-now").innerHTML = `Now playing <b></b>`;
    $("#menu-now b").textContent = `${s.title} by ${s.artist}`;
    wpTrack.innerHTML = "";
    s.lines.forEach((l) => {
      const el = document.createElement("div");
      el.className = l[1] ? "wl" : "wl gap";
      if (!l[1]) el.textContent = "• • •";
      else {
        el.append(l[1]);
        if (l[2]) {
          const r = document.createElement("small");
          r.className = "roman";
          r.textContent = l[2];
          const tr = document.createElement("small");
          tr.textContent = l[3];
          el.append(r, tr);
        }
      }
      wpTrack.append(el);
    });
    applyRoman();
    state.active = -2;
  }

  function applyRoman() {
    $$(".wl .roman", wpTrack).forEach((el) => (el.hidden = !state.roman));
    state.active = -2;
  }

  function setActive(idx) {
    const s = song();
    const lines = $$(".wl", wpTrack);
    lines.forEach((el, k) => {
      el.classList.toggle("on", k === idx);
      el.classList.toggle("near", Math.abs(k - idx) === 1);
    });
    const el = lines[Math.max(0, idx)];
    if (el) {
      const box = $(".wp-lyrics").clientHeight;
      wpTrack.style.transform = `translateY(${box * 0.44 - el.offsetTop - el.offsetHeight / 2}px)`;
    }
    const l = s.lines[idx];
    const next = s.lines.slice(idx + 1).find((x) => x[1]);
    const main = !l ? s.lines[0][1] : l[1] ?? "• • •";
    // Under the line: the romanised text (or translation) for Hindi, else what's coming next.
    const sub = l && l[2] ? (state.roman ? l[2] : l[3]) : next ? next[1] : "";
    flLine.textContent = main;
    flSub.textContent = sub;
    if (!reduced) {
      flLine.classList.remove("swap");
      void flLine.offsetWidth;
      flLine.classList.add("swap");
    }
    // Party mode
    $("#party-now").textContent = main;
    $("#party-sub").textContent = l && l[2] ? (state.roman ? l[2] : l[3]) : "";
    $("#party-next").textContent = next ? next[1] : "";
    const pn = $("#party-now");
    if (!reduced) {
      pn.classList.remove("swap");
      void pn.offsetWidth;
      pn.classList.add("swap");
    }
  }

  function tick() {
    const s = song();
    let t = pos();
    if (t >= s.length && state.pausedAt === null) return changeSong(1);
    t = Math.min(t, s.length);
    const idx = lineAt(s, t + 120);
    if (idx !== state.active) {
      state.active = idx;
      setActive(idx);
    }
    $("#pl-pos").textContent = fmt(t);
    $("#pl-fill").style.width = `${(t / s.length) * 100}%`;
    requestAnimationFrame(tick);
  }

  let changing = false;
  function changeSong(dir) {
    if (changing) return;
    changing = true;
    state.i = (state.i + dir + SONGS.length) % SONGS.length;
    const ub = $("#unbox");
    $("#ub-lid").style.setProperty("--cover", `url(${song().cover})`);
    if (!reduced && !phone()) {
      ub.classList.remove("run");
      wpTrack.style.opacity = "0";
      void ub.offsetWidth;
      ub.classList.add("run");
    }
    setTimeout(() => {
      renderSong();
      state.start = performance.now();
      if (state.pausedAt !== null) state.pausedAt = state.start;
      changing = false;
      requestAnimationFrame(tick);
      setTimeout(() => (wpTrack.style.opacity = ""), reduced || phone() ? 0 : 900);
    }, reduced || phone() ? 0 : 650);
  }

  $("#pl-next").addEventListener("click", () => changeSong(1));
  $("#pl-prev").addEventListener("click", () => changeSong(-1));
  $("#pl-play").addEventListener("click", () => {
    const pl = $('[data-win="player"]');
    if (state.pausedAt === null) {
      state.pausedAt = performance.now();
      pl.classList.add("paused");
      $("#pl-play").setAttribute("aria-label", "Play");
    } else {
      state.start += performance.now() - state.pausedAt;
      state.pausedAt = null;
      pl.classList.remove("paused");
      $("#pl-play").setAttribute("aria-label", "Pause");
    }
  });
  $("#pl-roman").addEventListener("change", (e) => {
    state.roman = e.target.checked;
    applyRoman();
  });

  /* ---------------- Clock ---------------- */
  function clock() {
    const d = new Date();
    $("#clock-time").textContent = `${d.toLocaleDateString([], { weekday: "short", day: "numeric", month: "short" })}  ${d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`;
  }
  clock();
  setInterval(clock, 15000);

  /* ---------------- Window manager ---------------- */
  let z = 20;
  const front = (w) => (w.style.zIndex = String(++z));

  function layout() {
    if (phone()) return;
    const W = innerWidth;
    const H = innerHeight;
    const place = (name, x, y) => {
      const w = $(`[data-win="${name}"]`);
      if (!w || w.dataset.moved) return;
      w.style.left = `${Math.max(8, x)}px`;
      w.style.top = `${Math.max(52, y)}px`;
    };
    // Right-hand column: the SONET player on top, the notes underneath.
    const gap = Math.max(20, W * 0.03);
    const pl = $('[data-win="player"]');
    const notes = $('[data-win="notes"]');
    const colRight = W - gap;
    place("player", colRight - pl.offsetWidth, 64);
    const pb = pl.dataset.moved ? 64 + pl.offsetHeight : parseFloat(pl.style.top) + pl.offsetHeight;
    place("notes", colRight - notes.offsetWidth, Math.min(pb + 16, H - notes.offsetHeight - 12));
    place("card", W * 0.28, H * 0.12);
    place("recap", W * 0.2, H * 0.18);
    place("readme", W * 0.34, H * 0.1);
    place("install", W * 0.5 - 210, H * 0.26);
  }

  function makeDraggable(el, handle, onDone) {
    let sx = 0, sy = 0, ox = 0, oy = 0, id = null;
    handle.addEventListener("pointerdown", (e) => {
      if (phone() || e.button !== 0 || e.target.closest("button, a, input, label")) return;
      id = e.pointerId;
      handle.setPointerCapture(id);
      const r = el.getBoundingClientRect();
      const pr = el.offsetParent.getBoundingClientRect();
      sx = e.clientX;
      sy = e.clientY;
      ox = r.left - pr.left;
      oy = r.top - pr.top;
      el.classList.add("dragging");
      if (el.classList.contains("win")) front(el);
      e.preventDefault();
    });
    handle.addEventListener("pointermove", (e) => {
      if (e.pointerId !== id) return;
      const x = Math.min(innerWidth - 80, Math.max(-el.offsetWidth + 80, ox + e.clientX - sx));
      const y = Math.min(innerHeight - 40, Math.max(44, oy + e.clientY - sy));
      el.style.left = `${x}px`;
      el.style.top = `${y}px`;
      el.style.transform = "none";
      el.style.bottom = "auto";
      el.dataset.moved = "1";
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      el.classList.remove("dragging");
      onDone?.();
    };
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  }

  $$(".win").forEach((w) => {
    makeDraggable(w, $(".win-bar", w), () => hideHint());
    w.addEventListener("pointerdown", () => front(w));
    $(".win-x", w)?.addEventListener("click", () => closeWin(w));
  });
  makeDraggable(fl, fl, () => hideHint());

  function openWin(name) {
    const w = $(`[data-win="${name}"]`);
    if (!w) return;
    w.hidden = false;
    w.classList.remove("closing");
    layout();
    front(w);
    $(".win-x", w)?.focus({ preventScroll: true });
  }
  function closeWin(w) {
    if (reduced) return void (w.hidden = true);
    w.classList.add("closing");
    setTimeout(() => {
      w.hidden = true;
      w.classList.remove("closing");
    }, 200);
  }

  /* ---------------- Icons ---------------- */
  const actions = {
    install: () => {
      window.SONET_DL?.start();
      openWin("install");
    },
    card: () => openWin("card"),
    recap: () => openWin("recap"),
    readme: () => openWin("readme"),
    party: () => openParty(),
  };
  $$(".icon").forEach((ic) => {
    ic.addEventListener("click", (e) => {
      $$(".icon").forEach((x) => x.classList.toggle("sel", x === ic));
      // Touch and keyboard open on a single press; mouse uses double-click like a real desktop.
      if (e.detail === 0 || e.pointerType === "touch") actions[ic.dataset.open]?.();
    });
    ic.addEventListener("dblclick", () => {
      hideHint();
      actions[ic.dataset.open]?.();
    });
  });
  $(".desktop").addEventListener("pointerdown", (e) => {
    if (!e.target.closest(".icon")) $$(".icon").forEach((x) => x.classList.remove("sel"));
  });

  // Any "Download" link also opens the installer guide on desktop.
  $$("[data-dl]").forEach((a) =>
    a.addEventListener("click", () => {
      if (!phone()) setTimeout(() => openWin("install"), 150);
      hideToast();
    })
  );

  /* Lyric card viewer */
  $$(".thumbs button").forEach((b) =>
    b.addEventListener("click", () => {
      $("#card-img").src = b.dataset.card;
      $$(".thumbs button").forEach((x) => x.classList.toggle("on", x === b));
    })
  );

  /* ---------------- Party mode ---------------- */
  const party = $("#party");
  function openParty() {
    party.hidden = false;
    state.active = -2;
    document.documentElement.requestFullscreen?.().catch(() => {});
  }
  function closeParty() {
    party.hidden = true;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  party.addEventListener("click", closeParty);
  addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !party.hidden) closeParty();
  });
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && !party.hidden) party.hidden = true;
  });

  /* ---------------- Hint + nudge ---------------- */
  const hint = $("#hint");
  function hideHint() {
    hint.classList.add("gone");
  }
  const toast = $("#toast");
  let toastShown = false;
  try {
    toastShown = sessionStorage.getItem("sonet.toast") === "1";
  } catch {}
  function hideToast() {
    toast.hidden = true;
    try {
      sessionStorage.setItem("sonet.toast", "1");
    } catch {}
  }
  $("#toast-close").addEventListener("click", hideToast);
  if (!toastShown) setTimeout(() => !phone() && (toast.hidden = false), 22000);

  /* ---------------- Phones: share the link to a computer ---------------- */
  const shareBtns = $$("#share-link, #share-link-top");
  shareBtns.forEach((b) =>
    b.addEventListener("click", async () => {
      const url = "https://sonet-site.vercel.app";
      const status = $("#share-status");
      try {
        if (navigator.share) {
          await navigator.share({ title: "SONET", text: "Lyrics on my desktop, in time with the song. Free:", url });
          return;
        }
        await navigator.clipboard.writeText(url);
        status.textContent = "Link copied. Paste it into a message to yourself.";
      } catch {
        status.textContent = `Open ${url} on your computer.`;
      }
    })
  );

  /* ---------------- Start ---------------- */
  renderSong();
  addEventListener("resize", () => {
    layout();
    state.active = -2;
  });
  requestAnimationFrame(() => {
    layout();
    requestAnimationFrame(tick);
  });
})();
