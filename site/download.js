// Points the Download buttons at the right installer from the latest GitHub release.
(() => {
  const REPO = "shawnmendes123/sonet";
  const RELEASES = `https://github.com/${REPO}/releases/latest`;
  const ua = navigator.userAgent;
  const os = /Android/i.test(ua)
    ? "android"
    : /iPhone|iPad|iPod/i.test(ua)
      ? "ios"
      : /Mac/i.test(ua)
        ? "mac"
        : /Linux/i.test(ua)
          ? "linux"
          : "windows";

  const label = document.getElementById("download-label");
  const meta = document.getElementById("download-meta");
  const notice = document.getElementById("platform-notice");
  const buttons = [document.getElementById("download"), document.getElementById("download-2")];

  // "Also for …" row: hide the visitor's own platform, keep the others.
  const alt = document.getElementById("alt-downloads");
    const own = os === "ios" || os === "android" ? "windows" : os;
  if (alt) {
    alt.querySelectorAll(".sep").forEach((el) => el.remove());
    alt.querySelectorAll("a[data-os]").forEach((el) => { if (el.dataset.os === own) el.remove(); });
    [...alt.querySelectorAll("a[data-os]")].slice(1).forEach((a) => {
      const sep = document.createElement("span");
      sep.className = "sep";
      sep.textContent = " · ";
      a.before(sep);
    });
  }

  const say = (text) => {
    notice.textContent = text;
    notice.hidden = false;
  };

  if (os === "ios" || os === "android") {
    label.textContent = "Get SONET on your PC";
    say(
      os === "ios"
        ? "SONET is a desktop app. Open this page on your Windows PC to download it."
        : "SONET is a desktop app for now — an Android version is coming. Open this page on your Windows PC to download it."
    );
  } else if (os === "mac") {
    label.textContent = "Download for Mac";
    say("First launch: if macOS says it “could not verify” SONET, click Done, then go to System Settings → Privacy & Security and click Open Anyway (one time only). On Mac, SONET uses the “My Spotify account” mode (Spotify Premium + a five-minute setup); the no-login mode is Windows-only for now.");
  } else if (os === "linux") {
    label.textContent = "Download for Linux";
  }

  const pickFor = (target, assets) => {
    const find = (re) => assets.find((a) => re.test(a.name));
    if (target === "mac") return find(/\.dmg$/i);
    if (target === "linux") return find(/\.AppImage$/i) || find(/\.deb$/i);
    if (target === "windows") return find(/x64-setup\.exe$/i) || find(/\.msi$/i);
    return null;
  };
  const pick = (assets) => pickFor(os, assets);

  fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((rel) => {
      (alt ? [...alt.querySelectorAll("a[data-os]")] : []).forEach((a) => {
        const x = pickFor(a.dataset.os, rel.assets || []);
        if (x) a.href = x.browser_download_url;
      });
      const asset = pick(rel.assets || []);
      if (asset) {
        buttons.forEach((b) => b && (b.href = asset.browser_download_url));
        const mb = (asset.size / 1048576).toFixed(1);
        if (os === "windows") meta.textContent = `Version ${rel.tag_name.replace(/^v/, "")} · ${mb} MB · Windows 10 & 11 · No account needed`;
        else meta.textContent = `Version ${rel.tag_name.replace(/^v/, "")} · ${mb} MB`;
      } else if (os === "ios" || os === "android") {
        buttons.forEach((b) => b && (b.href = "#how"));
      }
    })
    .catch(() => {
      buttons.forEach((b) => b && (b.href = RELEASES));
    });
})();
