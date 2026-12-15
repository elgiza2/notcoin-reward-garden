// App languages: English (default), Arabic (source text), Russian, Persian.
// Arabic/Russian/Persian are used ONLY when the player explicitly picked one
// (saved in localStorage as nrg_lang) — never from the Telegram language.
// Arabic strings are the dictionary keys; the DOM observer translates them.
import DICT from "./i18n-dict";

export type Lang = "ar" | "en" | "ru" | "fa";
const dict = DICT as Record<string, Partial<Record<Exclude<Lang, "ar">, string>>>;
const AR = /[\u0600-\u06FF]/;
const LANGS: Lang[] = ["ar", "en", "ru", "fa"];

/** Validates an explicit language choice; anything else is English. */
export function explicitLang(choice?: string | null): Lang {
  return LANGS.includes(choice as Lang) ? (choice as Lang) : "en";
}

/** The player's explicit saved choice, or English when there is none. */
export function savedLang(): Lang {
  try {
    return explicitLang(typeof localStorage !== "undefined" ? localStorage.getItem("nrg_lang") : null);
  } catch {
    return "en";
  }
}

/** Default language is English; only an explicit saved choice overrides it. */
let lang: Lang = "en";
export const currentLang = () => lang;

/** BCP-47 locale for dates/numbers, following the explicit choice only. */
export function dateLocale(): string {
  return { en: "en-US", ar: "ar-EG", ru: "ru-RU", fa: "fa-IR" }[savedLang()];
}

// One-pass phrase replacement for composite strings the exact/number-split
// paths can't cover: fraud reasons joined with " · ", templates with a
// username/channel inside, server errors with an English tail, etc. Longest
// keys first; a key only matches when it is not glued to another Arabic word,
// so user names / task titles are left alone.
const phraseRe = new Map<Lang, RegExp>();
function phrases(l: Exclude<Lang, "ar">): RegExp {
  let re = phraseRe.get(l);
  if (!re) {
    const keys = Object.keys(dict)
      .filter((k) => AR.test(k) && dict[k]?.[l])
      .sort((a, b) => b.length - a.length)
      .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    re = new RegExp(`(?<![\\u0600-\\u06FF])(${keys.join("|")})(?![\\u0600-\\u06FF])`, "g");
    phraseRe.set(l, re);
  }
  re.lastIndex = 0;
  return re;
}

/** Translates one Arabic string (exact match after trimming); unknown text is returned unchanged. */
export function t(s: string): string {
  if (lang === "ar" || !s || !AR.test(s)) return s;
  let key = s.trim();
  let hit = dict[key]?.[lang];
  if (!hit) {
    // Retry without surrounding punctuation like "=", ":" or "·".
    const core = key.replace(/^[^\p{L}\d]+|[^\p{L}\d.]+$/gu, "");
    if (dict[core]?.[lang]) { key = core; hit = dict[core]![lang as "en"]; }
  }
  if (hit) return s.replace(key, hit);
  // Messages with a number inside, e.g. "محتاج 3 إعلان كمان": translate the pieces around numbers.
  const parts = key.split(/(\s*[\d.,+]+\s*)/);
  if (parts.length > 1) {
    // Persian output is also Arabic script, so track misses instead of re-testing the script.
    let missed = false;
    const out = parts.map((p) => {
      if (!AR.test(p)) return p;
      const hit = dict[p.trim()]?.[lang as "en"];
      if (!hit) missed = true;
      return hit ? p.replace(p.trim(), hit) : p;
    });
    if (!missed) return s.replace(key, out.join(""));
  }
  // Composite/dynamic strings: replace every known Arabic phrase in place.
  return s.replace(phrases(lang as "en"), (m) => dict[m]?.[lang as "en"] ?? m);
}
export const useT = () => t;

const ORIG = new WeakMap<Node, string>();
function translateNode(n: Node) {
  if (n.nodeType === 3) {
    const v = n.nodeValue ?? "";
    if (!AR.test(v)) return;
    const next = t(v);
    if (next !== v) { ORIG.set(n, v); n.nodeValue = next; }
    return;
  }
  if (n.nodeType !== 1) return;
  const el = n as Element;
  if (el.tagName === "SCRIPT" || el.tagName === "STYLE") return;
  for (const a of ["placeholder", "aria-label", "title", "alt"]) {
    const v = el.getAttribute(a);
    if (v && AR.test(v)) { const x = t(v); if (x !== v) el.setAttribute(a, x); }
  }
  el.childNodes.forEach(translateNode);
}

/** Call once in the browser: sets the language and keeps every Arabic text on screen translated. */
export function startI18n() {
  lang = savedLang();
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === "ar" || lang === "fa" ? "rtl" : "ltr";
  if (lang === "ar") return;
  translateNode(document.body);
  // Page titles ("المحفظة — Gram Garden") live in <head>, outside the body observer.
  const fixTitle = () => {
    const v = document.title;
    if (!AR.test(v)) return;
    const whole = t(v);
    const next = whole !== v ? whole : v.split(" — ").map((p) => t(p)).join(" — ");
    if (next !== v) document.title = next;
  };
  fixTitle();
  new MutationObserver(fixTitle).observe(document.head, { subtree: true, childList: true, characterData: true });
  new MutationObserver((ms) => {
    for (const m of ms) {
      if (m.type === "characterData") translateNode(m.target);
      else if (m.type === "attributes") translateNode(m.target);
      else m.addedNodes.forEach(translateNode);
    }
  }).observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ["placeholder", "aria-label", "title", "alt"] });
}
