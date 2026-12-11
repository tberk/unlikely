// Stub of chrome.i18n for the test pages, reading the real _locales files.
// Pick a language with ?lang=tr (default en); missing keys fall back to en, as in Chrome.
// Usage: <script src="i18n.js" data-locales="/_locales"></script>, after window.chrome exists.
(() => {
  const base = document.currentScript.dataset.locales;
  const lang = new URLSearchParams(location.search).get('lang') || 'en';
  const RTL = ['ar', 'fa', 'he', 'ur'];

  // Chrome loads messages synchronously too, so getMessage can stay synchronous.
  function load(locale) {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', `${base}/${locale}/messages.json`, false);
    xhr.send();
    if (xhr.status !== 200) return {};
    const lower = {};
    for (const [k, v] of Object.entries(JSON.parse(xhr.responseText))) lower[k.toLowerCase()] = v;
    return lower;
  }
  const tables = [load(lang), ...(lang === 'en' ? [] : [load('en')])];

  function getMessage(name, subs = []) {
    if (name === '@@ui_locale') return lang.replace('-', '_');
    if (name === '@@bidi_dir') return RTL.includes(lang.split(/[-_]/)[0]) ? 'rtl' : 'ltr';
    const entry = tables.map((t) => t[name.toLowerCase()]).find(Boolean);
    if (!entry) return '';
    subs = [].concat(subs ?? []).map(String);
    const placeholders = {};
    for (const [k, v] of Object.entries(entry.placeholders || {})) placeholders[k.toLowerCase()] = v.content;
    return entry.message
      .replace(/\$([a-z0-9_@]+)\$/gi, (m, p) => placeholders[p.toLowerCase()] ?? m)
      .replace(/\$(\d)/g, (_, n) => subs[n - 1] ?? '')
      .replace(/\$\$/g, '$');
  }

  window.chrome.i18n = { getMessage, getUILanguage: () => lang };
})();
