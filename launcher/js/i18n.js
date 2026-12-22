// Launcher strings (assets/lang/<lang>.json, flat keys) and t(). English, Español, Português (Brasil) and Français.
// The language: Settings > Language (localStorage xl-lang: "en", "es", "pt-BR" or "fr"; none = Automatic, the browser's
// language when there's a file for it, else English). index.html is written in English, so for English nothing is
// fetched until something asks. For another language its file is read before the page is drawn (a blocking request
// in <head>, so index.js's first render already has the strings), <html lang> is set, and apply() fills the page.
// A script that wants strings calls XL_I18N.t('key', {n: 3}) (or index.js's say()). Missing keys fall back to English
// per key, then to the key. In index.html, data-i18n="key" names an element's text and data-i18n-attr="aria-label:key;
// title:key2" its attributes. The Legal page and the Mojang disclaimer are never translated (the English is the one
// that counts; other languages show legal.englishCounts above it). es, pt-BR and fr were machine-drafted
// (assets/lang/README.md): have a native speaker check them.
(function () {
    'use strict';
    // i18n-rules:start (eagler-clients test/launcher-lang.test.mjs runs this part)
    var LANGS = ['en', 'es', 'pt-BR', 'fr'];  // languages that have a file
    var LANG_NAMES = { en: 'English', es: 'Español', 'pt-BR': 'Português (Brasil)', fr: 'Français' };   // in their own language
    var FALLBACK = 'en';
    // A stored choice that names a language, else null (Automatic)
    function langClean(v) { return LANGS.indexOf(v) !== -1 ? v : null; }
    // The browser's languages (navigator.languages) to one of LANGS: the exact tag, then its first part (es-MX: es,
    // pt-PT and pt: pt-BR, fr-CA: fr), case ignored. English when none has a file.
    function langAuto(wanted) {
        var low = LANGS.map(function (l) { return l.toLowerCase(); });
        var list = Array.isArray(wanted) ? wanted : [];
        for (var i = 0; i < list.length; i++) {
            var tag = String(list[i] || '').toLowerCase();
            if (!tag) continue;
            if (low.indexOf(tag) >= 0) return LANGS[low.indexOf(tag)];
            var short = tag.split('-')[0];
            for (var j = 0; j < LANGS.length; j++) if (low[j].split('-')[0] === short) return LANGS[j];
        }
        return FALLBACK;
    }
    function langPick(stored, wanted) { return langClean(stored) || langAuto(wanted); }
    // i18n-rules:end
    var script = document.currentScript;
    var base = new URL('../assets/lang/', script && script.src ? script.src : location.href);
    var tables = Object.create(null);        // lang -> {key: text}
    var loading = Object.create(null);       // lang -> Promise
    var plural = null;

    var browserLangs = navigator.languages && navigator.languages.length ? Array.prototype.slice.call(navigator.languages) : [navigator.language || ''];
    var stored = null;
    try { stored = langClean(localStorage.getItem('xl-lang')); } catch (e) { /* storage blocked: Automatic */ }
    // ?lang=es|pt-BR|fr|en (Preston, 2026-12-07: search engines list each language's copy, and the play Worker's client
    // pages link with it): that language for this visit when nothing was picked in Settings, never stored. Taken out of
    // the address at once, so a reload after picking one in Settings gets the pick.
    var asked = null;
    try {
        var query = new URLSearchParams(location.search);
        if (query.has('lang')) {
            var want = String(query.get('lang')).toLowerCase();
            LANGS.forEach(function (l) { if (l.toLowerCase() === want) asked = l; });
            query.delete('lang');
            var rest = query.toString();
            history.replaceState(history.state, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
        }
    } catch (e) { /* an old browser: Automatic */ }
    var lang = stored || asked || langPick(stored, browserLangs);

    function tableOf(data) {
        var table = Object.create(null);
        if (data && typeof data === 'object') Object.keys(data).forEach(function (k) {
            if (typeof data[k] === 'string') table[k] = data[k];
        });
        return table;
    }

    function fetchTable(l) {
        if (!loading[l]) {
            loading[l] = fetch(new URL(l + '.json', base).href, { credentials: 'same-origin' })
                .then(function (r) { if (!r.ok) throw new Error(l + '.json: ' + r.status); return r.json(); })
                .then(function (data) {
                    tables[l] = tableOf(data);
                    return tables[l];
                })
                .catch(function () { tables[l] = tables[l] || Object.create(null); return tables[l]; });
        }
        return loading[l];
    }

    // Resolves once the strings for the page language (and English under them) are in. Never rejects.
    function load() {
        return Promise.all([fetchTable(FALLBACK), lang === FALLBACK ? null : fetchTable(lang)]).then(function () { return lang; });
    }

    function lookup(key) {
        var own = tables[lang], en = tables[FALLBACK];
        if (own && key in own) return own[key];
        if (en && key in en) return en[key];
        return null;
    }

    // t('key') or t('key', {n: 3, name: 'Steve'}): {n} and {name} are replaced. With a number n, 'key.one' /
    // 'key.other' (Intl.PluralRules categories) are tried first. Unknown key: the key itself.
    function t(key, vars) {
        var text = null;
        if (vars && typeof vars.n === 'number') {
            try {
                if (!plural || plural.lang !== lang) plural = { lang: lang, rules: new Intl.PluralRules(lang) };
                text = lookup(key + '.' + plural.rules.select(vars.n));
            } catch (e) { /* no Intl.PluralRules: plain key */ }
        }
        if (text === null) text = lookup(key);
        if (text === null) return String(key);
        if (!vars) return text;
        return text.replace(/\{(\w+)\}/g, function (all, name) {
            if (!Object.prototype.hasOwnProperty.call(vars, name)) return all;
            var value = vars[name];
            if (typeof value === 'number' && typeof Intl !== 'undefined' && Intl.NumberFormat) {
                try { return new Intl.NumberFormat(lang).format(value); } catch (e) { /* plain */ }
            }
            return String(value);
        });
    }

    // Fills data-i18n / data-i18n-attr under root. Only keys that exist change anything, and an element that has
    // child elements keeps them (only a lone text node is replaced), so the HTML's English stays as the fallback.
    function apply(root) {
        root = root || document;
        var els = root.querySelectorAll('[data-i18n], [data-i18n-attr]');
        for (var i = 0; i < els.length; i++) {
            var el = els[i];
            var key = el.getAttribute('data-i18n');
            if (key) {
                var text = lookup(key);
                if (text !== null && !el.firstElementChild && el.textContent !== text) el.textContent = text;
            }
            var attrs = el.getAttribute('data-i18n-attr');
            if (attrs) attrs.split(';').forEach(function (pair) {
                var at = pair.indexOf(':');
                if (at < 1) return;
                var name = pair.slice(0, at).trim(), value = lookup(pair.slice(at + 1).trim());
                if (value !== null && /^(aria-label|title|placeholder|alt|content)$/.test(name)) el.setAttribute(name, value);
            });
        }
    }

    // Another language: its strings now, before anything is drawn (English stays in the HTML and in say()'s fallbacks,
    // and loads in the background for t()). If this fails (offline with nothing cached), the async load below tries again.
    if (lang !== FALLBACK) {
        document.documentElement.lang = lang;
        try {
            var xhr = new XMLHttpRequest();
            xhr.open('GET', new URL(lang + '.json', base).href, false);
            xhr.send(null);
            if (xhr.status === 200) {
                tables[lang] = tableOf(JSON.parse(xhr.responseText));
                loading[lang] = Promise.resolve(tables[lang]);
            }
        } catch (e) { /* the async load tries again */ }
    }

    window.XL_I18N = {
        get lang() { return lang; },
        get choice() { return stored; },                  // the stored choice, or null for Automatic
        get auto() { return langAuto(browserLangs); },    // what Automatic picks in this browser
        langs: LANGS.slice(),
        names: LANG_NAMES,
        load: load,
        t: t,
        apply: apply
    };   // no global t(): index.js and the HUD code use short names freely; call XL_I18N.t

    // The page is English already: only another language needs a pass over it. index.html calls apply() once the page
    // is parsed (before index.js runs); this runs it again once English is in too (and fills the page if the blocking
    // request above failed).
    if (lang !== FALLBACK) {
        var run = function () {
            load().then(function () { apply(document); });
        };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
        else run();
    }
})();
