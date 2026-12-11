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
    say("On Mac, SONET uses the “My Spotify account” mode (Spotify Premium + a five-minute setup). The no-login mode is Windows-only for now.");
  } else if (os === "linux") {
    label.textContent = "Download for Linux";
  }

  const pick = (assets) => {
    const find = (re) => assets.find((a) => re.test(a.name));
    if (os === "mac") return find(/\.dmg$/i);
    if (os === "linux") return find(/\.AppImage$/i) || find(/\.deb$/i);
    if (os === "windows") return find(/x64-setup\.exe$/i) || find(/\.msi$/i);
    return null;
  };

  fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: { Accept: "application/vnd.github+json" } })
    .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
    .then((rel) => {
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
