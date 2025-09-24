
// content.js
const IMAGE_EXT_REGEX = /\.(jpg|jpeg|png|webp)$/i;
const VIDEO_EXT_REGEX = /\.(mp4|m4v|webm|mov|mkv|avi|ts|m3u8)$/i;

function toAbsolute(href) {
  try { return new URL(href, location.href).href; } catch { return null; }
}

function scrapeVideoLinks() {
  const anchors = Array.from(document.querySelectorAll('a[href]'));
  const urls = [];
  const seen = new Set();

  for (const a of anchors) {
    const href = a.getAttribute('href');
    if (!href) continue;
    const abs = toAbsolute(href);
    if (!abs) continue;

    const push = (u) => {
      if (!seen.has(u)) {
        seen.add(u);
        const label = (a.textContent || a.title || u).trim();
        urls.push({ url: u, label });
      }
    };

    if (VIDEO_EXT_REGEX.test(abs)) { push(abs); continue; }

    try {
      const u = new URL(abs);
      const last = u.pathname.split('/').pop() || "";
      if (VIDEO_EXT_REGEX.test(last)) push(abs);
    } catch {}
  }

  return urls;
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg && msg.type === "GET_VIDEO_LINKS") {
    const urls = scrapeVideoLinks();
    const imgs = (typeof scrapeImageLinks==='function') ? scrapeImageLinks() : [];
sendResponse({ urls, pageUrl: location.href, sharedThumb: imgs[0] || null });
}
});


function scrapeImageLinks() {
  const anchors = Array.from(document.querySelectorAll('a[href]'));
  const imgs = [];
  const seen = new Set();
  for (const a of anchors) {
    const href = a.getAttribute('href');
    if (!href) continue;
    let abs = null;
    try { abs = new URL(href, location.href).href; } catch { continue; }
    if (IMAGE_EXT_REGEX.test(abs) && !seen.has(abs)) {
      seen.add(abs);
      imgs.push(abs);
    }
  }
  return imgs;
}

