/*
 * Points every download control at the right installer from the latest
 * GitHub release, and explains what happens after the file arrives.
 */
(() => {
  const REPO = "shawnmendes123/SONET";
  const RELEASES = `https://github.com/${REPO}/releases/latest`;
  const ua = navigator.userAgent;
  const os = /Android|iPhone|iPad|iPod/i.test(ua) ? "phone" : /Mac/i.test(ua) ? "mac" : /Linux/i.test(ua) ? "linux" : "windows";
  const NAME = { windows: "Windows", mac: "Mac", linux: "Linux" };

  const STEPS = {
    windows: [
      "Open <b>SONET_x64-setup.exe</b> from your downloads.",
      "If Windows says it protected your PC, click <b>More info</b>, then <b>Run anyway</b>. It only asks once.",
      "Play a song in Spotify, Apple Music or YouTube Music and choose <b>This computer</b>.",
    ],
    mac: [
      "Open the <b>.dmg</b> and drag SONET into Applications.",
      "Open SONET. If macOS says it couldn't verify it, click <b>Done</b>, then go to <b>System Settings</b>, then <b>Privacy &amp; Security</b>, and click <b>Open Anyway</b>.",
      "Choose <b>This computer</b> and click <b>OK</b> when macOS asks to let SONET see Spotify or Music.",
    ],
    linux: [
      "Make the <b>.AppImage</b> executable (right-click, Properties, Allow executing) and open it.",
      "Choose <b>My Spotify account</b> and follow the five-minute setup.",
      "Play a song. The lyrics take it from there.",
    ],
  };

  const links = { windows: null, mac: null, linux: null };
  let mine = null;
  let meta = "";

  const showSteps = (which) => {
    const steps = document.getElementById("install-steps");
    if (steps) steps.innerHTML = STEPS[which].map((s) => `<li><span>${s}</span></li>`).join("");
  };

  const setLabels = () => {
    const target = os === "phone" ? null : os;
    document.querySelectorAll("[data-dl-label]").forEach((el) => (el.textContent = target ? `Download for ${NAME[target]}` : "Download SONET"));
    document.querySelectorAll("[data-dl]").forEach((a) => {
      a.href = mine ?? RELEASES;
      // A direct file downloads in place; the releases page opens in a new tab.
      if (mine) a.removeAttribute("target");
      else {
        a.target = "_blank";
        a.rel = "noopener";
      }
    });
    document.querySelectorAll("[data-dl-meta]").forEach((el) => (el.textContent = meta || "Free. Windows, Mac and Linux."));
    document.querySelectorAll("[data-dl-alt]").forEach((a) => (a.href = links[a.dataset.dlAlt] ?? RELEASES));
    showSteps(target ?? "windows");
    const lead = document.getElementById("install-lead");
    if (lead && target) lead.textContent = `Your ${NAME[target]} download is starting. Then:`;
  };

  setLabels();

  // Newest published release that already has the installer. Right after a
  // release is published its files take ~15 minutes to build, so "latest"
  // can briefly have none; the previous version is offered until then.
  let pending = true;
  const ready = fetch(`https://api.github.com/repos/${REPO}/releases?per_page=10`, { headers: { Accept: "application/vnd.github+json" } })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((list) => {
      const releases = (Array.isArray(list) ? list : []).filter((r) => !r.draft && !r.prerelease);
      const pick = (re, alt) => {
        for (const rel of releases) {
          const a = (rel.assets ?? []).find((x) => re.test(x.name)) ?? (alt && (rel.assets ?? []).find((x) => alt.test(x.name)));
          if (a) return { a, tag: rel.tag_name };
        }
        return null;
      };
      const w = pick(/x64-setup\.exe$/i, /\.msi$/i);
      const m = pick(/\.dmg$/i);
      const l = pick(/\.AppImage$/i, /\.deb$/i);
      links.windows = w?.a.browser_download_url ?? null;
      links.mac = m?.a.browser_download_url ?? null;
      links.linux = l?.a.browser_download_url ?? null;
      const hit = os === "phone" ? null : { windows: w, mac: m, linux: l }[os];
      if (hit) {
        mine = hit.a.browser_download_url;
        meta = `Free. Version ${hit.tag.replace(/^v/, "")}, ${(hit.a.size / 1048576).toFixed(1)} MB.`;
      }
      setLabels();
    })
    .catch(() => {})
    .finally(() => (pending = false));

  // A click that lands before GitHub has answered waits for it, rather than
  // falling through to the releases page.
  document.addEventListener("click", (e) => {
    const a = e.target instanceof Element ? e.target.closest("[data-dl]") : null;
    if (!a || mine || !pending || os === "phone") return;
    e.preventDefault();
    ready.then(() => (location.href = mine ?? RELEASES));
  });

  // Used by the desktop's "Install SONET" icon.
  window.SONET_DL = {
    os,
    showSteps,
    start() {
      if (mine) location.href = mine;
      else if (pending) ready.then(() => (location.href = mine ?? RELEASES));
      else window.open(RELEASES, "_blank", "noopener");
    },
  };
})();
