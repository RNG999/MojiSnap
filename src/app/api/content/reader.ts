const READER_OVERLAY_HOSTS = new Set(["read.amazon.co.jp", "read.amazon.com"]);

interface HiddenRecord {
  readonly el: HTMLElement;
  readonly prevValue: string;
  readonly prevPriority: string;
}

let hiddenOverlayRecords: HiddenRecord[] = [];

function containsMainMedia(el: Element): boolean {
  const media = el.querySelectorAll("canvas, img, iframe");
  for (const m of media) {
    const r = m.getBoundingClientRect();
    if (r.width >= 180 && r.height >= 180) {
      return true;
    }
  }
  return false;
}

function isEdgeControl(r: DOMRect, vw: number, vh: number): boolean {
  const valid = r.width > 0 && r.height > 0;
  const nearEdge = r.top < 84 || r.bottom > vh - 104 || r.left < 96 || r.right > vw - 96;
  return valid && nearEdge && r.width < vw * 0.5 && r.height < vh * 0.3;
}

function isEdgeStripText(el: Element, r: DOMRect, vh: number): boolean {
  const inStrip = (r.top >= -4 && r.bottom <= 64) || (r.top >= vh - 64 && r.bottom <= vh + 4);
  return (
    r.width > 0 &&
    r.height > 0 &&
    r.height <= 64 &&
    inStrip &&
    (el.textContent ?? "").trim().length > 0
  );
}

function collectCandidates(
  root: Document | ShadowRoot,
  chromeSelectors: string,
  vw: number,
  vh: number,
  out: Set<Element>,
): void {
  for (const el of root.querySelectorAll(chromeSelectors)) {
    out.add(el);
  }
  for (const el of root.querySelectorAll(
    "button, [role='button'], [role='slider'], input[type='range']",
  )) {
    if (isEdgeControl(el.getBoundingClientRect(), vw, vh)) {
      out.add(el);
    }
  }
  for (const el of root.querySelectorAll(
    "div, span, p, h1, h2, h3, ion-title, ion-text, ion-label",
  )) {
    if (isEdgeStripText(el, el.getBoundingClientRect(), vh)) {
      out.add(el);
    }
  }
  for (const host of root.querySelectorAll("*")) {
    if (host.shadowRoot) {
      collectCandidates(host.shadowRoot, chromeSelectors, vw, vh, out);
    }
  }
}

export function hideReaderOverlays(): void {
  restoreReaderOverlays();
  if (!READER_OVERLAY_HOSTS.has(location.hostname)) {
    return;
  }

  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const candidates = new Set<Element>();

  const chromeSelectors = [
    "ion-header",
    "ion-footer",
    "header",
    "footer",
    "[role='banner']",
    "[role='contentinfo']",
    "[role='toolbar']",
    "[role='status']",
    "#top-chrome",
    "#bottom-chrome",
    "[class*='chevron']",
    "[class*='scrubber']",
    "[class*='bookmark']",
    "[class*='reader-header']",
    "[class*='reader-footer']",
    "[class*='running-header']",
    "[class*='title-bar']",
    "[class*='page-number']",
    "[class*='location']",
    "[data-testid*='header']",
    "[data-testid*='footer']",
    "[data-testid*='chrome']",
    "[data-testid*='chevron']",
    "[data-testid*='bookmark']",
    "[data-testid*='title']",
    "[data-testid*='page']",
  ].join(", ");

  collectCandidates(document, chromeSelectors, vw, vh, candidates);

  for (const el of candidates) {
    if (
      el === document.documentElement ||
      el === document.body ||
      el.tagName === "ION-APP" ||
      el.tagName === "ION-CONTENT"
    ) {
      continue;
    }
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) {
      continue;
    }
    if (r.height > vh * 0.35 && r.width > vw * 0.35) {
      continue;
    }
    if (containsMainMedia(el) || !(el instanceof HTMLElement)) {
      continue;
    }

    hiddenOverlayRecords.push({
      el,
      prevValue: el.style.getPropertyValue("visibility"),
      prevPriority: el.style.getPropertyPriority("visibility"),
    });
    el.style.setProperty("visibility", "hidden", "important");
  }
}

export function restoreReaderOverlays(): void {
  if (hiddenOverlayRecords.length === 0) {
    return;
  }
  for (const { el, prevValue, prevPriority } of hiddenOverlayRecords) {
    if (prevValue) {
      el.style.setProperty("visibility", prevValue, prevPriority);
    } else {
      el.style.removeProperty("visibility");
    }
  }
  hiddenOverlayRecords = [];
}
