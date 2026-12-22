// The launcher's default name and icon from the admin panel (site.json "branding"), checked again here. Runs in <head>, so a
// returning player gets this browser's last valid copy (xl-brand) in the tab before the page draws; index.html paints the sidebar
// as soon as it exists, and index.js passes on what site.json says. Nothing set: the name and icon in index.html stay as they are.
// Names and pictures only ever go in as text and as an image address, never as HTML. Game pages don't load this.
(function () {
    'use strict';
    const KEY = 'xl-brand';
    const BAD_RX = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff0-\ufffb]|^\s*[\ufe00-\ufe0f]|\udb40[\udc00-\uddef]/;
    // brand-rules:start (word for word the same in the admin Worker, the panel, the play Worker and the launcher; eagler-clients/test/worker.test.mjs compares them)
    const BRAND_NAME_MAX = 40;
    const BRAND_ICON_MAX = 32768;          // bytes, decoded
    const BRAND_ICON_RX = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+\/]+={0,2})$/;
    // Names that aren't ours to use: the game's owners, and services a school or workplace tab could be mistaken for
    const BRAND_REFUSED = ["minecraft", "mojang", "microsoft", "google", "gmail", "gdrive", "gdocs", "drive", "docs", "classroom", "canvas", "schoology", "clever", "desmos",
      "outlook", "youtube", "powerschool", "blackboard", "kahoot", "quizlet", "newtab", "aboutblank"];
    // Cyrillic and Greek look-alikes, the IPA g, and digits or signs used as letters
    const BRAND_LOOKS_FROM = "аеорсхуіѕјкмтвнαοιντρκɡ03457@$!";
    const BRAND_LOOKS_TO = "aeopcxyisjkmtbhaoivtpkgoeastasi";
    /** True for a name that contains a refused word, also spaced out, with accents or with look-alike letters. */
    function brandNameRefused(name) {
      const plain = name.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
        .replace(/[\s\S]/g, (c) => { const i = BRAND_LOOKS_FROM.indexOf(c); return i < 0 ? c : BRAND_LOOKS_TO[i]; });
      return ["i", "l"].some((one) => {                 // a 1 or | can stand for either
        const letters = plain.replace(/[1|]/g, one).replace(/[^a-z]/g, "");
        return BRAND_REFUSED.some((word) => letters.includes(word));
      });
    }
    /** {type, size} for a base64 data URL whose bytes really start like the PNG, JPEG or WebP it says it is, else null. */
    function brandIconInfo(url) {
      if (typeof url !== "string" || url.length > Math.ceil(BRAND_ICON_MAX / 3) * 4 + 32) return null;
      const m = BRAND_ICON_RX.exec(url);
      if (!m || m[2].length % 4) return null;
      let bin;
      try { bin = atob(m[2]); } catch (e) { return null; }
      if (!bin.length || bin.length > BRAND_ICON_MAX || btoa(bin) !== m[2]) return null;
      const type = bin.startsWith("\x89PNG\r\n\x1a\n") ? "png" : bin.startsWith("\xff\xd8\xff") ? "jpeg" :
        bin.startsWith("RIFF") && bin.startsWith("WEBP", 8) ? "webp" : null;
      return type === m[1] ? { type, size: bin.length } : null;
    }
    // brand-rules:end

    // Each is checked on its own: what fails is left out. Null when nothing is left.
    function clean(doc) {
        if (!doc || typeof doc !== 'object' || Array.isArray(doc)) return null;
        const out = {};
        if (typeof doc.name === 'string' && !BAD_RX.test(doc.name)) {
            const name = doc.name.trim();
            if (name.length >= 1 && name.length <= BRAND_NAME_MAX && !brandNameRefused(name)) out.name = name;
        }
        if (brandIconInfo(doc.icon)) out.icon = doc.icon;
        return out.name || out.icon ? out : null;
    }

    function remember(brand) {
        try {
            if (brand) localStorage.setItem(KEY, JSON.stringify(brand));
            else localStorage.removeItem(KEY);
        } catch (error) { /* storage full or blocked: the built-in name shows until site.json answers */ }
    }

    function saved() {
        try {
            const raw = localStorage.getItem(KEY);
            if (raw === null) return null;
            const brand = clean(JSON.parse(raw));
            if (!brand) localStorage.removeItem(KEY);
            return brand;
        } catch (error) {
            remember(null);
            return null;
        }
    }

    // ---- Tab disguise (testing site only; Preston, 2026-12-07: "tab cloaking with secret favicon and title so people can hide
    // the tab"). Off by default. xl-disguise (not xl-cloak, the removed 2026-11 cloak's key that index.js still clears) =
    // {v: 1, on, preset, t, i}: the preset picked in Settings > Appearance, the title shown
    // (a preset's in the page's language when it was picked, or the player's own) and, for "custom" only, the player's own
    // picture made 32x32 (a PNG data: URL, kept in this browser only). The icons are our own drawings (no one's logo), and
    // nothing is fetched. While it's on, the tab shows its title and icon instead of the launcher's, and games started from
    // here get them in their link (#xl= "cl", index.js profileHash; eagler-clients runtime cloak module). The main site
    // never reads it. eagler-clients test/launcher-look.test.mjs runs cloak-rules.
    // cloak-rules:start
    var CLOAK_PRESETS = ["docs", "drive", "classroom", "home", "newtab", "custom"];
    var CLOAK_TITLE_MAX = 60;
    var CLOAK_ICON_MAX = 12000;            // characters of data: URL; a 32x32 PNG is usually 1-4 KB
    var CLOAK_ICON_RX = /^data:image\/png;base64,[A-Za-z0-9+\/]+={0,2}$/;
    var CLOAK_ICONS = {
        docs: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAzMiAzMic+PHBhdGggZD0nTTcgM2gxMmw2IDZ2MjBIN3onIGZpbGw9JyM1YjhkZWYnLz48cGF0aCBkPSdNMTkgM3Y2aDYnIGZpbGw9JyNiN2NkZjYnLz48cGF0aCBkPSdNMTEgMTVoMTBNMTEgMTloMTBNMTEgMjNoNycgc3Ryb2tlPScjZmZmJyBzdHJva2Utd2lkdGg9JzInLz48L3N2Zz4=',
        drive: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAzMiAzMic+PHBhdGggZD0nTTMgN2gxMGwzIDNoMTN2MTZIM3onIGZpbGw9JyNkOTlhMmInLz48cGF0aCBkPSdNMyAxM2gyNnYxM0gzeicgZmlsbD0nI2VmYjk0YScvPjwvc3ZnPg==',
        classroom: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAzMiAzMic+PHBhdGggZD0nTTMgN2M1LTEgOSAwIDEzIDJ2MTdjLTQtMi04LTMtMTMtMnonIGZpbGw9JyMzZjlhNWEnLz48cGF0aCBkPSdNMjkgN2MtNS0xLTkgMC0xMyAydjE3YzQtMiA4LTMgMTMtMnonIGZpbGw9JyM1Y2JjNzgnLz48L3N2Zz4=',
        home: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAzMiAzMic+PHBhdGggZD0nTTE2IDRMMyAxNWg0djEyaDd2LThoNHY4aDdWMTVoNHonIGZpbGw9JyM3YTg3OTYnLz48L3N2Zz4=',
        newtab: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAzMiAzMic+PGNpcmNsZSBjeD0nMTYnIGN5PScxNicgcj0nMTInIGZpbGw9J25vbmUnIHN0cm9rZT0nIzhhOGY5OCcgc3Ryb2tlLXdpZHRoPScyLjUnLz48cGF0aCBkPSdNNCAxNmgyNE0xNiA0Yy01IDYtNSAxOCAwIDI0TTE2IDRjNSA2IDUgMTggMCAyNCcgZmlsbD0nbm9uZScgc3Ryb2tlPScjOGE4Zjk4JyBzdHJva2Utd2lkdGg9JzInLz48L3N2Zz4=',
        custom: 'data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnIHZpZXdCb3g9JzAgMCAzMiAzMic+PHBhdGggZD0nTTcgM2gxMmw2IDZ2MjBIN3onIGZpbGw9JyM5YWEwYTYnLz48cGF0aCBkPSdNMTkgM3Y2aDYnIGZpbGw9JyNkNGQ3ZGEnLz48L3N2Zz4='
    };
    // A title: no control characters, spaces squeezed, at most 60; "" when nothing is left
    function cloakTitle(v) {
        return typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, "").replace(/\s+/g, " ").trim().slice(0, CLOAK_TITLE_MAX).trim() : "";
    }
    function cloakIconOk(v) { return typeof v === "string" && v.length <= CLOAK_ICON_MAX && CLOAK_ICON_RX.test(v); }
    // xl-disguise as saved, cleaned: {v: 1, on, preset, t, i?}, or null when there's nothing usable
    function cloakClean(raw) {
        if (!raw || typeof raw !== "object" || Array.isArray(raw) || CLOAK_PRESETS.indexOf(raw.preset) === -1) return null;
        var out = { v: 1, on: raw.on === true, preset: raw.preset, t: cloakTitle(raw.t) };
        if (raw.preset === "custom" && cloakIconOk(raw.i)) out.i = raw.i;
        return out;
    }
    // What the tab shows: {t, i}, or null (off, or no title)
    function cloakShown(c) {
        c = cloakClean(c);
        if (!c || !c.on || !c.t) return null;
        return { t: c.t, i: c.preset === "custom" ? (c.i || CLOAK_ICONS.custom) : CLOAK_ICONS[c.preset] };
    }
    // cloak-rules:end
    const CLOAK_ON = !!(window.XL_CONFIG && window.XL_CONFIG.SITE_ROLE === 'testing');
    function cloakSaved() {
        if (!CLOAK_ON) return null;
        try { return cloakClean(JSON.parse(localStorage.getItem('xl-disguise'))); } catch (error) { return null; }
    }

    const setAttr = (el, name, value) => { if (el.getAttribute(name) !== value) el.setAttribute(name, value); };
    const tabIcon = document.getElementById('pageIcon');
    const builtIn = { title: document.title, icon: tabIcon ? tabIcon.getAttribute('href') : null, logo: null, label: null };
    let current = saved();

    // A picture the browser can't open: back to the built-in one, here and next time
    function dropIcon() {
        if (!current || !current.icon) return;
        const { icon, ...rest } = current;
        current = rest.name ? rest : null;
        remember(current);
        paint();
    }

    function paint() {
        const name = current && current.name, icon = current && current.icon;
        const cloak = cloakShown(cloakSaved());       // the tab disguise, testing site only: the tab's title and icon only
        const title = cloak ? cloak.t : name || builtIn.title;
        if (document.title !== title) document.title = title;
        if (tabIcon && builtIn.icon !== null) setAttr(tabIcon, 'href', cloak ? cloak.i : icon || builtIn.icon);
        const logo = document.querySelector('.sidebarBrand img'), label = document.querySelector('.sidebarBrand span');
        if (!logo || !label) return;
        if (builtIn.logo === null) {
            builtIn.logo = logo.getAttribute('src');
            builtIn.label = label.textContent;
            logo.addEventListener('error', () => { if (logo.getAttribute('src') !== builtIn.logo) dropIcon(); });
        }
        setAttr(logo, 'src', icon || builtIn.logo);
        if (label.textContent !== (name || builtIn.label)) label.textContent = name || builtIn.label;
        // A translation must not put the built-in name back over the admin's
        if (name) label.removeAttribute('data-i18n');
        else setAttr(label, 'data-i18n', 'site.title');
    }

    window.XL_BRAND = {
        clean: clean,
        paint: paint,
        name: () => (current && current.name) || null,
        // the tab disguise ({t, i} while it's on, testing site only), for Settings and the links games get
        cloak: () => cloakShown(cloakSaved()),
        cloakSaved: cloakSaved,
        cloakClean: cloakClean,
        CLOAK_ICONS: CLOAK_ICONS,
        // What site.json says now; nothing there means the built-in name and icon again
        apply(doc) {
            current = clean(doc);
            remember(current);
            paint();
        }
    };
    paint();
})();
