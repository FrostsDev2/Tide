// ---- Look and settings (claude-handoff/PLAN-3.4.md, Preston 2026-12-03): a theme (Dark, Light, Match device), Reduce
// animations, shortcuts you can change, Setups (saved copies of the launcher's own settings) and a settings file to save
// or add. Loaded after js/index.js and uses its helpers (storage, say, showDialog, showToast, hud, saveHud, closeGame…).
// Everything stays in this browser: nothing here is sent anywhere. Never read or written here: anything a game keeps
// (worlds, in-game settings, server lists, sign-ins, passwords) and the privacy choices (xl-consent, xl-ga, xl-stats).
// Player profiles (names and skins, xl-profiles) and the skin wardrobe (xl-wardrobe) only go into a settings file when the
// player ticks them.
//
// Testing site only (Preston, 2026-12-07: "dont put any experimental features on the main only testing"): Setups and the
// Shortcuts menu. On the main site their UI stays hidden, saved setups (xl-setups) and shortcuts (xl-keys) stay in storage
// untouched but aren't used: the shortcuts are the defaults (/ and Ctrl/Cmd+K search, Alt+M game menu, Alt+H overlay), and
// games started from there get the defaults too (index.js gameKeysField). The settings file stays on both sites.
//
// The Classic look (picked in Appearance; New Look is the default) has its own colours: it always stays dark, and the theme choice is turned off there.
// Storage: xl-theme ("light" or "system"; none = Dark), xl-motion ("reduce"; none = follow the device), xl-lang (the
// language picked in Settings; none = Automatic, read by js/i18n.js), xl-keys
// (shortcuts), xl-setups (saved setups, only once the player first uses one). The head script in index.html puts the
// theme and motion on <html> before anything is drawn.
//
// Pure parts between look-rules:start and look-rules:end; eagler-clients test/launcher-look.test.mjs runs them (with
// index.js's hud-rules for hudSettings).

// look-rules:start
var LOOK_THEMES = ["dark", "light", "system"];
function themeClean(v) { return LOOK_THEMES.indexOf(v) !== -1 ? v : "dark"; }
function motionClean(v) { return v === "reduce" ? "reduce" : "system"; }
// The language picked in Settings (xl-lang), as js/i18n.js LANGS; null = Automatic
var LOOK_LANGS = ["en", "es", "pt-BR", "fr"];
function langChoiceClean(v) { return LOOK_LANGS.indexOf(v) !== -1 ? v : null; }
// The colours shown: Match device follows the device; the Classic look keeps its own (dark) ones
function themeShown(theme, deviceLight, classic) {
    if (classic) return "dark";
    theme = themeClean(theme);
    return theme === "system" ? (deviceLight ? "light" : "dark") : theme;
}

// Shortcuts. A combination is written "[Mod+][Alt+][Shift+]<event.code>" (Mod: Ctrl, or Cmd on a Mac), matched on the
// key's position (event.code: macOS, where Option+M types µ) or the letter it types (AZERTY moves letters).
var KEY_ACTIONS = ["menu", "search", "search2", "hud", "fullscreen", "edit", "back"];
var KEY_DEFAULTS = { menu: "Alt+KeyM", search: "Slash", search2: "Mod+KeyK", hud: "Alt+KeyH", fullscreen: null, edit: null, back: null };
// The browser's own: Alt+D, Alt+E, Alt+F (address bar and menu in Chrome and Edge on Windows). Alt+F4, Alt+Tab,
// Alt+Space and Alt+arrows can't be written at all. Function keys stay the games'.
var KEY_RESERVED = ["Alt+KeyD", "Alt+KeyE", "Alt+KeyF"];
var KEY_RX = /^(Mod\+)?(Alt\+)?(Shift\+)?(Key[A-Z]|Digit[0-9]|Slash)$/;
function keysParse(combo) {
    var m = typeof combo === "string" ? KEY_RX.exec(combo) : null;
    return m ? { mod: Boolean(m[1]), alt: Boolean(m[2]), shift: Boolean(m[3]), code: m[4] } : null;
}
// Alt or Alt+Shift with a letter or digit (Ctrl and Cmd combinations are the browser's, Ctrl+Alt is AltGr on European
// keyboards, a single key would fight the game). Search may also be "/" or Ctrl/Cmd+K, as before. null: off (not the menu).
function keysAllowed(action, combo) {
    if (KEY_ACTIONS.indexOf(action) === -1) return false;
    if (combo === null) return action !== "menu";
    var k = keysParse(combo);
    if (!k) return false;
    if ((action === "search" || action === "search2") && (combo === "Slash" || combo === "Mod+KeyK")) return true;
    return k.alt && !k.mod && k.code !== "Slash";
}
// Whatever was saved or sent: a complete map. Anything odd keeps its default; when two actions share a combination the
// later one goes back to its default, or off.
function keysClean(raw) {
    var out = {}, used = {};
    var ok = raw && typeof raw === "object" && !Array.isArray(raw);
    KEY_ACTIONS.forEach(function (a) {
        var v = ok && Object.prototype.hasOwnProperty.call(raw, a) ? raw[a] : undefined;
        var pick = v !== undefined && keysAllowed(a, v) && KEY_RESERVED.indexOf(v) === -1 ? v : KEY_DEFAULTS[a];
        if (pick !== null && used[pick]) pick = KEY_DEFAULTS[a] !== null && !used[KEY_DEFAULTS[a]] ? KEY_DEFAULTS[a] : null;
        if (pick === null && a === "menu") pick = KEY_DEFAULTS.menu;
        if (pick !== null) used[pick] = a;
        out[a] = pick;
    });
    return out;
}
function keysIsDefault(map) {
    return KEY_ACTIONS.every(function (a) { return map[a] === KEY_DEFAULTS[a]; });
}
// For each action with a problem: "reserved" (the browser's), "not-allowed", or "used:<other action>"
function keysConflicts(map) {
    var out = {}, seen = {};
    KEY_ACTIONS.forEach(function (a) {
        var v = map ? map[a] : undefined;
        if (v === undefined) v = KEY_DEFAULTS[a];
        if (!keysAllowed(a, v)) { out[a] = "not-allowed"; return; }
        if (v === null) return;
        if (KEY_RESERVED.indexOf(v) !== -1) { out[a] = "reserved"; return; }
        if (seen[v]) { out[a] = "used:" + seen[v]; return; }
        seen[v] = a;
    });
    return out;
}
// What stops one action taking a combination in map: "reserved", "not-allowed", "used:<other action>", or ""
function keysClash(map, action) {
    var c = keysConflicts(map);
    if (c[action]) return c[action];
    for (var i = 0; i < KEY_ACTIONS.length; i++) if (c[KEY_ACTIONS[i]] === "used:" + action) return "used:" + KEY_ACTIONS[i];
    return "";
}
// The combination a key press makes, or null (a lone Shift, Alt…, or a key that can't be used)
function keysFromEvent(e) {
    if (!e) return null;
    var mod = Boolean(e.ctrlKey || e.metaKey);
    if (e.key === "/" && !mod && !e.altKey) return "Slash";
    if (typeof e.code !== "string" || !/^(Key[A-Z]|Digit[0-9]|Slash)$/.test(e.code)) return null;
    return (mod ? "Mod+" : "") + (e.altKey ? "Alt+" : "") + (e.shiftKey ? "Shift+" : "") + e.code;
}
function keysMatch(e, combo) {
    var k = keysParse(combo);
    if (!k || !e) return false;
    if (combo === "Slash") return e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey;
    if (k.mod !== Boolean(e.ctrlKey || e.metaKey) || k.alt !== Boolean(e.altKey) || k.shift !== Boolean(e.shiftKey)) return false;
    if (e.code === k.code) return true;
    var ch = k.code.charAt(k.code.length - 1).toLowerCase();
    return k.code !== "Slash" && typeof e.key === "string" && e.key.toLowerCase() === ch;
}
// As people read it ("Alt+M", "Ctrl+K", "/"); aria: as aria-keyshortcuts wants it ("Alt+M", "Control+K", "Meta+K")
function keysLabel(combo, mac, aria) {
    var k = keysParse(combo);
    if (!k) return "";
    if (combo === "Slash") return "/";
    var parts = [];
    if (k.mod) parts.push(aria ? (mac ? "Meta" : "Control") : (mac ? "Cmd" : "Ctrl"));
    if (k.alt) parts.push("Alt");
    if (k.shift) parts.push("Shift");
    parts.push(k.code === "Slash" ? "/" : k.code.slice(k.code.length - 1));
    return parts.join("+");
}
// The in-game shortcuts as a launch link's "k" (#xl=, for a game on the game site or in its own tab, which can't read
// xl-keys; eagler-clients runtime/xl-runtime.js gameKeysParse reads it): menu, overlay, fullscreen, edit layout, back,
// dot-separated, each a letter or digit (Alt is always there) with "S" before it for Shift, or "-" for off. "Alt+N,
// Alt+H, Alt+Shift+1, off, off" is "N.H.S1.-.-". "" while all five are as they started (the game's own defaults).
var KEY_GAME = ["menu", "hud", "fullscreen", "edit", "back"];
function keysLink(map) {
    var clean = keysClean(map);
    if (KEY_GAME.every(function (a) { return clean[a] === KEY_DEFAULTS[a]; })) return "";
    return KEY_GAME.map(function (a) {
        var k = keysParse(clean[a]);
        return k ? (k.shift ? "S" : "") + k.code.charAt(k.code.length - 1) : "-";
    }).join(".");
}

// Setups: saved copies of the launcher's own settings. xl-setups = {v: 1, active, list: [{id, name, t, data}]}.
var SETUPS_MAX = 5;
var SETUP_ID_RX = /^[a-z0-9]{1,16}$/;
var SETUP_FILE_MAX = 64 * 1024;           // a setup file
var SETTINGS_FILE_MAX = 1024 * 1024;      // a settings file (player skins are about 22 KB each)
var LOOK_SETTINGS_DEFAULTS = { modded: true, featurePorts: true, build: "auto", inLauncher: true, keepAlive: false, mobileOnly: false };
function lookObj(v) { return v && typeof v === "object" && !Array.isArray(v) ? v : null; }
// 1-24 letters, digits, spaces and - _ ' ; "" when nothing is left
function setupName(v) {
    var s = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
    return /^[\p{L}\p{N} _'-]{1,24}$/u.test(s) ? s : "";
}
// The Clients switches (xl-settings): only these keys, booleans and the build choice
function settingsClean(raw) {
    var s = {}, r = lookObj(raw) || {};
    Object.keys(LOOK_SETTINGS_DEFAULTS).forEach(function (k) {
        var d = LOOK_SETTINGS_DEFAULTS[k];
        s[k] = k === "build" ? (["auto", "wasm", "js"].indexOf(r.build) !== -1 ? r.build : d) : typeof r[k] === "boolean" ? r[k] : d;
    });
    return s;
}
function musicClean(raw) {
    var r = lookObj(raw) || {};
    return { on: r.on === true, vol: Number.isInteger(r.vol) && r.vol >= 0 && r.vol <= 100 ? r.vol : 40 };
}
// What a setup holds, every part cleaned (hudSettings: index.js hud-rules)
function setupDataClean(raw) {
    var r = lookObj(raw) || {};
    var hudPart = hudSettings(lookObj(r.hud));
    delete hudPart.t;
    return { settings: settingsClean(r.settings), hud: hudPart, music: musicClean(r.music), theme: themeClean(r.theme),
        motion: motionClean(r.motion), keys: keysClean(r.keys) };
}
// xl-setups as saved, or null when there is none (or nothing usable)
// A setup with no name: "Setup 2" (n 0: just "Setup"), in the page's language when js/index.js's say() is there
function setupDefaultName(n) {
    var word = typeof say === "function" ? say("setups.setup", "Setup") : "Setup";
    if (!n) return word;
    return typeof say === "function" ? say("setups.defaultName", "Setup {i}", { i: n }) : "Setup " + n;
}
function setupsClean(raw) {
    var r = lookObj(raw);
    if (!r || !Array.isArray(r.list)) return null;
    var list = [], ids = {};
    r.list.forEach(function (one) {
        one = lookObj(one);
        if (!one || list.length >= SETUPS_MAX || !SETUP_ID_RX.test(one.id) || ids[one.id]) return;
        ids[one.id] = true;
        list.push({ id: one.id, name: setupName(one.name) || setupDefaultName(list.length + 1),
            t: typeof one.t === "number" && isFinite(one.t) && one.t > 0 && one.t < 1e14 ? Math.floor(one.t) : 0,
            data: setupDataClean(one.data) });
    });
    if (!list.length) return null;
    return { v: 1, active: ids[r.active] ? r.active : list[0].id, list: list };
}
// live: the live keys as parsed from storage {settings, hud, music, theme, motion, keys}
function setupFromLive(live) { return setupDataClean(live); }
// The live keys a setup's data gives: key -> the string to store, or null to remove. hud.t is now, so a game on the play
// host takes these over its own copy (newer wins).
function setupToLive(data, now) {
    var d = setupDataClean(data);
    var h = d.hud;
    h.t = now;
    return {
        "xl-settings": JSON.stringify(d.settings),
        "xl-hud": JSON.stringify(h),
        "xl-music": JSON.stringify(d.music),
        "xl-theme": d.theme === "dark" ? null : d.theme,
        "xl-motion": d.motion === "reduce" ? "reduce" : null,
        "xl-keys": keysIsDefault(d.keys) ? null : JSON.stringify(Object.assign({ v: 1 }, d.keys))
    };
}
// The first time: one setup, "Setup 1", from the live keys
function setupsStart(live, id, now) {
    return { v: 1, active: id, list: [{ id: id, name: setupDefaultName(1), t: now, data: setupFromLive(live) }] };
}
// Switch to another setup: the active one keeps the latest edits (from live), then the other one's become live
function setupSwitch(setups, toId, live, now) {
    var s = setupsClean(setups);
    if (!s || !s.list.some(function (x) { return x.id === toId; })) return null;
    s.list.forEach(function (x) { if (x.id === s.active) { x.data = setupFromLive(live); x.t = now; } });
    s.active = toId;
    var to = s.list.filter(function (x) { return x.id === toId; })[0];
    return { setups: s, writes: setupToLive(to.data, now) };
}
// Add a setup (a copy of data). At SETUPS_MAX: {full: true} unless replaceId names the one to replace.
function setupsAdd(setups, name, data, id, now, replaceId) {
    var s = setupsClean(setups);
    if (!s) return null;
    var one = { id: id, name: setupName(name) || setupDefaultName(s.list.length + 1), t: now, data: setupDataClean(data) };
    if (replaceId) {
        var at = -1;
        s.list.forEach(function (x, i) { if (x.id === replaceId) at = i; });
        if (at === -1 || replaceId === s.active) return null;
        s.list[at] = one;
        return { setups: s };
    }
    if (s.list.length >= SETUPS_MAX) return { full: true };
    s.list.push(one);
    return { setups: s };
}
function setupFile(setup) {
    return { format: "xl-setup", v: 1, name: setupName(setup && setup.name) || setupDefaultName(0), data: setupDataClean(setup && setup.data) };
}
// A setup file's text: {ok: true, name, data} or {ok: false, error: "big" | "json" | "format"}
function setupImport(text) {
    if (typeof text !== "string" || text.length > SETUP_FILE_MAX) return { ok: false, error: "big" };
    var raw;
    try { raw = JSON.parse(text); } catch (e) { return { ok: false, error: "json" }; }
    raw = lookObj(raw);
    if (!raw || raw.format !== "xl-setup" || raw.v !== 1 || !lookObj(raw.data)) return { ok: false, error: "format" };
    return { ok: true, name: setupName(raw.name) || setupDefaultName(0), data: setupDataClean(raw.data) };
}

// The settings file. Parts, in the order shown; "profiles" (player names and skins) and "wardrobe" (saved skins) are off
// unless ticked.
var EXPORT_PARTS = ["settings", "hud", "music", "look", "setups", "lists", "profiles", "wardrobe"];
var EXPORT_OPT_IN = ["profiles", "wardrobe"];     // unticked unless the player ticks them
var EXPORT_FORMAT = "xl-launcher-settings";
var LOOK_ID_RX = /^[a-z0-9][a-z0-9._-]{0,79}$/;                  // a client id (index.js ID_LIST_RX)
var LOOK_ADDR_RX = /^wss:\/\/[a-z0-9.-]{1,253}(:[0-9]{1,5})?(\/[A-Za-z0-9._~\/-]{0,100})?$/;   // index.js SERVER_ADDR_RX, lower-case host
var LOOK_ARGB_RX = /^[A-Za-z0-9+/]{21846}==$/;                    // a 64x64 skin, 4 bytes a pixel, base64
var LOOK_FACE_RX = /^data:image\/png;base64,[A-Za-z0-9+/]{1,4000}={0,2}$/;
function lookIds(v, max) {
    var out = [];
    (Array.isArray(v) ? v : []).forEach(function (id) {
        if (typeof id === "string" && LOOK_ID_RX.test(id) && out.indexOf(id) === -1 && out.length < max) out.push(id);
    });
    return out;
}
function lookPinned(v) {
    var out = [];
    (Array.isArray(v) ? v : []).forEach(function (x) {
        x = lookObj(x);
        if (!x || typeof x.addr !== "string" || typeof x.name !== "string" || !LOOK_ADDR_RX.test(x.addr) || out.length >= 6) return;
        if (out.some(function (y) { return y.addr === x.addr; })) return;
        out.push({ name: x.name.replace(/[\u0000-\u001f]/g, "").slice(0, 40), addr: x.addr });
    });
    return out;
}
function listsClean(raw) {
    var r = lookObj(raw) || {};
    return { favs: lookIds(r.favs, 200), recent: lookIds(r.recent, 6), pinned: lookPinned(r.pinned) };
}
function lookSkin(v) {
    v = lookObj(v);
    return v && typeof v.argb === "string" && LOOK_ARGB_RX.test(v.argb) && typeof v.face === "string" && LOOK_FACE_RX.test(v.face)
        ? { argb: v.argb, face: v.face, model: v.model === 1 ? 1 : 0 } : null;
}
// One player profile: a name (as index.js cleanName) and a skin, nothing else
function profileClean(raw) {
    var r = lookObj(raw);
    if (!r) return null;
    var p = { name: typeof r.name === "string" ? r.name.replace(/[^A-Za-z0-9_]/g, "").slice(0, 16) : "", skin: 0, custom: lookSkin(r.custom),
        javaSkin: r.javaSkin === true, java: null };
    p.skin = r.skin === "custom" && p.custom ? "custom" : Number.isInteger(r.skin) && r.skin >= 0 && r.skin <= 18 ? r.skin : 0;
    var java = lookSkin(r.java);
    if (java && typeof r.java.name === "string" && /^[A-Za-z0-9_]{1,16}$/.test(r.java.name)) p.java = { name: r.java.name, argb: java.argb, face: java.face, model: java.model };
    return p;
}
function profilesClean(raw) {
    var r = lookObj(raw) || {};
    var list = [];
    (Array.isArray(r.list) ? r.list : []).forEach(function (p) { p = profileClean(p); if (p && list.length < 8) list.push(p); });
    return { list: list };
}
// The skin wardrobe (js/wardrobe.js): skins kept in this browser to put on a profile. xl-wardrobe = {v: 1, list: [{id, name,
// png, model, src, saved, t}]}: png is a data: URL of a 64x64 (or 64x32) PNG, model 0 classic / 1 slim, src where it came
// from ("upload", "java" or "profile"), saved false for the recently used ones (kept to the latest few), t last used (ms).
var WARDROBE_SAVED_MAX = 24;
var WARDROBE_RECENT_MAX = 6;
var WARDROBE_PNG_MAX = 20000;            // characters of data: URL; a skin PNG is usually 1-6 KB
var WARDROBE_SRCS = ["upload", "java", "profile"];
var WARDROBE_ID_RX = /^[a-z0-9]{1,16}$/;
// {w, h} of a PNG data: URL from its header (signature and IHDR), or null when it isn't one
function wardrobePngSize(png) {
    if (typeof png !== "string" || png.length > WARDROBE_PNG_MAX || !/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(png)) return null;
    var head;
    try { head = atob(png.slice(22, 22 + 32)); } catch (e) { return null; }
    if (head.length < 24 || head.slice(0, 8) !== "\x89PNG\r\n\x1a\n" || head.slice(12, 16) !== "IHDR") return null;
    var num = function (at) { return ((head.charCodeAt(at) << 24) >>> 0) + (head.charCodeAt(at + 1) << 16) + (head.charCodeAt(at + 2) << 8) + head.charCodeAt(at + 3); };
    return { w: num(16), h: num(20) };
}
function wardrobePngOk(png) {
    var size = wardrobePngSize(png);
    return Boolean(size && size.w === 64 && (size.h === 64 || size.h === 32));
}
// A skin's name: no control characters, spaces squeezed, up to 32; "" when nothing is left
function wardrobeName(v) {
    return typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]/g, "").replace(/\s+/g, " ").trim().slice(0, 32) : "";
}
function wardrobeItemClean(raw) {
    var r = lookObj(raw);
    if (!r || !wardrobePngOk(r.png)) return null;
    return { id: typeof r.id === "string" && WARDROBE_ID_RX.test(r.id) ? r.id : "", name: wardrobeName(r.name), png: r.png, model: r.model === 1 ? 1 : 0,
        src: WARDROBE_SRCS.indexOf(r.src) !== -1 ? r.src : "upload", saved: r.saved !== false, t: Number.isFinite(r.t) && r.t > 0 ? Math.floor(r.t) : 0 };
}
// Every skin cleaned: no PNG twice, ids unique (ids() for a missing one), the saved ones up to 24, the recent ones the
// latest 6
function wardrobeClean(raw, ids) {
    var r = lookObj(raw) || {}, list = [], seen = {};
    (Array.isArray(r.list) ? r.list : []).forEach(function (x) {
        x = wardrobeItemClean(x);
        if (!x || list.some(function (y) { return y.png === x.png; })) return;
        if (!x.id || seen[x.id]) x.id = ids ? ids() : "";
        if (!x.id || seen[x.id]) return;
        seen[x.id] = true;
        list.push(x);
    });
    return { v: 1, list: wardrobeTrim(list) };
}
function wardrobeTrim(list) {
    var saved = list.filter(function (x) { return x.saved; }).slice(0, WARDROBE_SAVED_MAX);
    var recent = list.filter(function (x) { return !x.saved; }).sort(function (a, b) { return b.t - a.t; }).slice(0, WARDROBE_RECENT_MAX);
    return list.filter(function (x) { return saved.indexOf(x) !== -1 || recent.indexOf(x) !== -1; });
}
// Adds a skin (or, when its PNG is already there, marks that one used now and saved if this one is). {ok, wardrobe, item}
// or {ok: false, error: "png" | "full"}: a full wardrobe refuses a new saved skin.
function wardrobeAdd(wardrobe, skin, id, now) {
    var w = wardrobeClean(wardrobe), x = wardrobeItemClean(Object.assign({}, skin, { id: id, t: now }));
    if (!x) return { ok: false, error: "png" };
    var same = w.list.filter(function (y) { return y.png === x.png; })[0];
    var savedCount = w.list.filter(function (y) { return y.saved; }).length;
    if (same) {
        if (x.saved && !same.saved && savedCount >= WARDROBE_SAVED_MAX) return { ok: false, error: "full" };
        same.t = now;
        if (x.saved && !same.saved) { same.saved = true; if (x.name) same.name = x.name; }
        if (!same.name) same.name = x.name;
        return { ok: true, wardrobe: { v: 1, list: wardrobeTrim(w.list) }, item: same };
    }
    if (x.saved && savedCount >= WARDROBE_SAVED_MAX) return { ok: false, error: "full" };
    w.list.push(x);
    return { ok: true, wardrobe: { v: 1, list: wardrobeTrim(w.list) }, item: x };
}
// In a settings file: only the saved skins, each a name, PNG and arm width
function wardrobeFileClean(raw) {
    var list = [];
    (Array.isArray((lookObj(raw) || {}).list) ? raw.list : []).forEach(function (x) {
        x = wardrobeItemClean(x);
        if (!x || !x.saved || list.length >= WARDROBE_SAVED_MAX || list.some(function (y) { return y.png === x.png; })) return;
        list.push({ name: x.name, png: x.png, model: x.model });
    });
    return { list: list };
}
var EXPORT_CLEAN = {
    settings: settingsClean,
    hud: function (raw) { var h = hudSettings(lookObj(raw)); delete h.t; return h; },
    music: musicClean,
    look: function (raw) {
        var r = lookObj(raw) || {};
        var out = { theme: themeClean(r.theme), motion: motionClean(r.motion), keys: keysClean(r.keys) };
        if (langChoiceClean(r.lang)) out.lang = r.lang;     // only a language picked by hand; Automatic isn't written
        return out;
    },
    setups: function (raw) { return setupsClean(raw); },
    lists: listsClean,
    profiles: profilesClean,
    wardrobe: wardrobeFileClean
};
// live: {settings, hud, music, theme, motion, keys, setups, favs, recent, pinned, profiles, wardrobe}, as parsed from storage.
// parts: the names ticked. The file holds only those, each cleaned.
function exportBuild(live, parts) {
    live = lookObj(live) || {};
    var raw = { settings: live.settings, hud: live.hud, music: live.music, look: { theme: live.theme, motion: live.motion, keys: live.keys, lang: live.lang },
        setups: live.setups, lists: { favs: live.favs, recent: live.recent, pinned: live.pinned }, profiles: live.profiles, wardrobe: live.wardrobe };
    var out = { format: EXPORT_FORMAT, v: 1, parts: {} };
    EXPORT_PARTS.forEach(function (p) {
        if (!parts || parts.indexOf(p) === -1) return;
        var v = EXPORT_CLEAN[p](raw[p]);
        if (v) out.parts[p] = v;
    });
    return out;
}
// A settings file's text: {ok: true, parts: {name: cleaned}} with only the parts it holds, or {ok: false, error: "big" |
// "json" | "format" | "version" | "empty"}. Strict: the format and version must match, nothing else may sit at the top.
function exportRead(text) {
    if (typeof text !== "string" || text.length > SETTINGS_FILE_MAX) return { ok: false, error: "big" };
    var raw;
    try { raw = JSON.parse(text); } catch (e) { return { ok: false, error: "json" }; }
    raw = lookObj(raw);
    if (!raw || raw.format !== EXPORT_FORMAT || !lookObj(raw.parts)) return { ok: false, error: "format" };
    if (raw.v !== 1) return { ok: false, error: "version" };
    if (Object.keys(raw).some(function (k) { return ["format", "v", "parts"].indexOf(k) === -1; })) return { ok: false, error: "format" };
    var parts = {};
    EXPORT_PARTS.forEach(function (p) {
        if (!Object.prototype.hasOwnProperty.call(raw.parts, p) || !lookObj(raw.parts[p])) return;
        var v = EXPORT_CLEAN[p](raw.parts[p]);
        if (v && (EXPORT_OPT_IN.indexOf(p) === -1 || v.list.length)) parts[p] = v;
    });
    if (!Object.keys(parts).length) return { ok: false, error: "empty" };
    return { ok: true, parts: parts };
}
// What adding the chosen parts of a read file writes: {writes: {key: string | null}, dropped: {setups, profiles}}.
// Settings, overlay, music, theme and shortcuts replace yours; favourites, recent and pinned servers are added to yours;
// setups and player profiles are added beside yours (never over them), as many as there's room for.
// ids(): a new id for each added setup. now: ms.
function importMerge(live, parts, chosen, ids, now) {
    live = lookObj(live) || {};
    var w = {}, dropped = { setups: 0, profiles: 0, wardrobe: 0 };
    var on = function (p) { return parts && parts[p] && chosen && chosen.indexOf(p) !== -1; };
    if (on("settings")) w["xl-settings"] = JSON.stringify(settingsClean(parts.settings));
    if (on("hud")) { var h = hudSettings(parts.hud); h.t = now; w["xl-hud"] = JSON.stringify(h); }
    if (on("music")) w["xl-music"] = JSON.stringify(musicClean(parts.music));
    if (on("look")) {
        var l = EXPORT_CLEAN.look(parts.look);
        w["xl-theme"] = l.theme === "dark" ? null : l.theme;
        w["xl-motion"] = l.motion === "reduce" ? "reduce" : null;
        w["xl-keys"] = keysIsDefault(l.keys) ? null : JSON.stringify(Object.assign({ v: 1 }, l.keys));
        if (l.lang) w["xl-lang"] = l.lang;                   // a file without one leaves yours as it is
    }
    if (on("lists")) {
        var mine = listsClean({ favs: live.favs, recent: live.recent, pinned: live.pinned }), theirs = listsClean(parts.lists);
        var favs = lookIds(mine.favs.concat(theirs.favs), 200), recent = lookIds(mine.recent.concat(theirs.recent), 6);
        var pinned = lookPinned(mine.pinned.concat(theirs.pinned));
        w["xl-favs"] = favs.length ? JSON.stringify(favs) : null;
        w["xl-recent"] = recent.length ? JSON.stringify(recent) : null;
        w["xl-servers-pinned"] = pinned.length ? JSON.stringify(pinned) : null;
    }
    if (on("setups")) {
        var s = setupsClean(live.setups) || setupsStart(live, ids(), now);
        var incoming = setupsClean(parts.setups);
        (incoming ? incoming.list : []).forEach(function (x) {
            if (s.list.length >= SETUPS_MAX) { dropped.setups++; return; }
            s.list.push({ id: ids(), name: x.name, t: now, data: x.data });
        });
        w["xl-setups"] = JSON.stringify(s);
    }
    if (on("profiles")) {
        // yours stay exactly as they are; the file's are added after them (not twice), up to 8
        var cur = lookObj(live.profiles);
        var list = cur && Array.isArray(cur.list) ? cur.list.slice(0, 8) : [];
        var same = function (a, b) { return a.name === b.name && JSON.stringify(a.skin) === JSON.stringify(b.skin) && (a.custom ? a.custom.argb : "") === (b.custom ? b.custom.argb : ""); };
        var added = 0;
        profilesClean(parts.profiles).list.forEach(function (p) {
            if (list.some(function (q) { return lookObj(q) && same(profileClean(q) || {}, p); })) return;
            if (list.length >= 8) { dropped.profiles++; return; }
            p.id = ids();
            list.push(p);
            added++;
        });
        if (added) {
            var out = { enabled: cur ? cur.enabled !== false : true, active: cur && typeof cur.active === "string" ? cur.active : list[0].id, list: list };
            w["xl-profiles"] = JSON.stringify(out);
        }
    }
    if (on("wardrobe")) {
        // the file's skins are added to yours as saved ones (not twice), up to 24 saved; yours stay as they are
        var wd = wardrobeClean(live.wardrobe, ids), grew = false;
        wardrobeFileClean(parts.wardrobe).list.forEach(function (x) {
            var r = wardrobeAdd(wd, { name: x.name, png: x.png, model: x.model, src: "upload", saved: true }, ids(), now);
            if (!r.ok) { dropped.wardrobe++; return; }
            wd = r.wardrobe;
            grew = true;
        });
        if (grew) w["xl-wardrobe"] = JSON.stringify(wd);
    }
    return { writes: w, dropped: dropped };
}
// look-rules:end

// ---------------------------------------------------------------- in the page
const LOOK_TESTING = SITE_ROLE === 'testing';        // index.js: config.js SITE_ROLE
const LOOK_MAC = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
function lookJson(key) {
    try { return JSON.parse(storage.getItem(key)); } catch (error) { return null; }
}
// Write {key: string | null}; false if the browser wouldn't keep it
function lookWrite(writes) {
    try {
        Object.keys(writes).forEach((key) => {
            if (writes[key] === null) storage.removeItem(key);
            else storage.setItem(key, writes[key]);
        });
        return true;
    } catch (error) {
        showToast(say('look.cantSave', "Couldn't save that in this browser."));
        return false;
    }
}
function lookNewId() {
    return (Date.now().toString(36) + Math.random().toString(36).slice(2, 8)).slice(0, 16);
}
function lookLive() {
    return { settings: lookJson('xl-settings'), hud: lookJson('xl-hud'), music: lookJson('xl-music'), theme: storage.getItem('xl-theme'),
        motion: storage.getItem('xl-motion'), lang: storage.getItem('xl-lang'), keys: lookJson('xl-keys'), setups: lookJson('xl-setups'), favs: lookJson('xl-favs'),
        recent: lookJson('xl-recent'), pinned: lookJson('xl-servers-pinned'), profiles: lookJson('xl-profiles'), wardrobe: lookJson('xl-wardrobe') };
}
function lookDownload(name, data) {
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function lookEl(tag, className, text) {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text) el.textContent = text;
    return el;
}

// ---- Theme and Reduce animations
let lookTheme = themeClean(storage.getItem('xl-theme'));
const lookDeviceLight = window.matchMedia ? window.matchMedia('(prefers-color-scheme: light)') : null;
function lookApplyTheme() {
    document.documentElement.dataset.theme = themeShown(lookTheme, Boolean(lookDeviceLight && lookDeviceLight.matches), lookClassic());
}
lookApplyTheme();
if (lookDeviceLight && lookDeviceLight.addEventListener) lookDeviceLight.addEventListener('change', lookApplyTheme);
const themeSelect = document.getElementById('themeChoice');
themeSelect.value = lookTheme;
if (lookClassic()) {
    themeSelect.disabled = true;
    document.getElementById('themeClassicNote').hidden = false;
}
// After a Look put on without a reload (index.js lookApplyLive): Classic always stays dark, so its Theme is locked
function lookThemeRefresh() {
    const classic = lookClassic();
    lookApplyTheme();
    themeSelect.disabled = classic;
    document.getElementById('themeClassicNote').hidden = !classic;
    const tipTheme = document.getElementById('lookTipTheme');
    if (tipTheme) { tipTheme.value = themeSelect.value; tipTheme.disabled = classic; }
    const tipNote = document.getElementById('lookTipClassicNote');
    if (tipNote) tipNote.hidden = !classic;
    const tipLook = document.getElementById('lookTipLook');
    if (tipLook) tipLook.value = classic ? 'classic' : '';
}
themeSelect.addEventListener('change', () => {
    const pick = themeClean(themeSelect.value);
    if (!lookWrite({ 'xl-theme': pick === 'dark' ? null : pick })) return;
    lookTheme = pick;
    lookApplyTheme();
    gaEvent('setting_change', { setting: 'theme', value: pick });
});
const motionSwitch = document.getElementById('reduceMotion');
motionSwitch.checked = motionClean(storage.getItem('xl-motion')) === 'reduce';
motionSwitch.addEventListener('change', () => {
    if (!lookWrite({ 'xl-motion': motionSwitch.checked ? 'reduce' : null })) return;
    document.documentElement.classList.toggle('reduce-motion', motionSwitch.checked);
});

// ---- Tab disguise (testing site only; js/brand.js has the rules and paints the tab). xl-disguise is written only once the
// player changes something here; turning it off keeps the choice for next time.
if (LOOK_TESTING && window.XL_BRAND && XL_BRAND.cloakSaved) {
    const cloakOn = document.getElementById('cloakOn'), cloakPreset = document.getElementById('cloakPreset');
    const cloakTitle = document.getElementById('cloakTitle'), cloakIconFile = document.getElementById('cloakIconFile');
    const presetTitle = (p) => ({ docs: () => say('cloak.preset.docs', 'Docs'), drive: () => say('cloak.preset.drive', 'Drive'),
        classroom: () => say('cloak.preset.classroom', 'Classroom'), home: () => say('cloak.preset.home', 'Home'),
        newtab: () => say('cloak.preset.newtab', 'New Tab') })[p]();
    const cloakNow = () => XL_BRAND.cloakSaved() || { v: 1, on: false, preset: 'docs', t: presetTitle('docs') };
    const cloakShow = () => {
        const c = cloakNow();
        cloakOn.checked = c.on;
        cloakPreset.value = c.preset;
        const own = c.preset === 'custom';
        document.getElementById('cloakTitleRow').hidden = !own;
        document.getElementById('cloakIconRow').hidden = !own;
        if (document.activeElement !== cloakTitle) cloakTitle.value = own ? c.t : '';
        document.getElementById('cloakIconPreview').src = c.i || XL_BRAND.CLOAK_ICONS.custom;
    };
    const cloakSave = (change) => {
        const c = XL_BRAND.cloakClean(Object.assign(cloakNow(), change));
        if (!c || !lookWrite({ 'xl-disguise': JSON.stringify(c) })) return;
        XL_BRAND.paint();
        cloakShow();
    };
    cloakOn.addEventListener('change', () => cloakSave({ on: cloakOn.checked }));
    cloakPreset.addEventListener('change', () => {
        const p = cloakPreset.value, old = cloakNow();
        // your own keeps the title you typed before (or starts from the preset's); a preset brings its own title
        cloakSave({ preset: p, t: p === 'custom' ? (old.preset === 'custom' ? old.t : old.t || presetTitle('docs')) : presetTitle(p) });
    });
    cloakTitle.addEventListener('input', () => { if (cloakTitle.value.trim()) cloakSave({ t: cloakTitle.value }); });
    cloakTitle.addEventListener('blur', cloakShow);
    document.getElementById('cloakIconPick').addEventListener('click', () => cloakIconFile.click());
    // The picture is drawn into 32x32 and kept as a PNG: nothing of the file itself is kept, and nothing is sent
    cloakIconFile.addEventListener('change', async () => {
        const file = cloakIconFile.files && cloakIconFile.files[0];
        cloakIconFile.value = '';
        if (!file) return;
        let url = '';
        try {
            const bitmap = await createImageBitmap(file);
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 32;
            const scale = Math.min(32 / bitmap.width, 32 / bitmap.height);
            const w = bitmap.width * scale, h = bitmap.height * scale;
            canvas.getContext('2d').drawImage(bitmap, (32 - w) / 2, (32 - h) / 2, w, h);
            url = canvas.toDataURL('image/png');
        } catch (error) { url = ''; }
        if (!url.startsWith('data:image/png;base64,') || url.length > 12000) {
            showToast(say('cloak.icon.bad', "That picture can't be used. Try a PNG or JPEG."));
            return;
        }
        cloakSave({ i: url });
    });
    window.addEventListener('storage', (event) => { if (event.key === 'xl-disguise') { XL_BRAND.paint(); cloakShow(); } });
    cloakShow();
}

// ---- Language (js/i18n.js reads xl-lang before the page draws, so a change reloads the page)
const langSelect = document.getElementById('langChoice');
if (langSelect && window.XL_I18N) {
    const i18n = window.XL_I18N;
    const autoOption = langSelect.querySelector('option[value=""]');
    autoOption.textContent = say('settings.lang.autoIs', 'Automatic ({name})').replace('{name}', i18n.names[i18n.auto] || i18n.auto);
    langSelect.value = langChoiceClean(i18n.choice) || '';
    langSelect.addEventListener('change', () => {
        const pick = langChoiceClean(langSelect.value);
        if (!lookWrite({ 'xl-lang': pick })) { langSelect.value = langChoiceClean(i18n.choice) || ''; return; }
        gaEvent('setting_change', { setting: 'language', value: pick || 'auto' });
        location.reload();
    });
}
// Other languages: the Legal page stays in English and says so first
const legalLangNote = document.getElementById('legalLangNote');
if (legalLangNote) {
    legalLangNote.hidden = !window.XL_I18N || window.XL_I18N.lang === 'en';
    if (!legalLangNote.hidden) legalLangNote.lang = window.XL_I18N.lang;     // the note is in the page's language, the rest English
}

// ---- Shortcuts (testing site only: the main site always uses the defaults, and leaves xl-keys as it is)
let lookKeys = keysClean(LOOK_TESTING ? lookJson('xl-keys') : null);
const KEY_TEXT = {
    menu: ['keys.menu', 'Game menu', 'keys.menu.hint', 'Opens the game menu and frees the mouse in a game. Can\'t be turned off.'],
    search: ['keys.search', 'Search', 'keys.search.hint', 'Goes to the search box at the top. A key on its own, like /, doesn\'t work while you\'re typing in a box.'],
    search2: ['keys.search2', 'Search (second shortcut)', 'keys.search2.hint', 'Another way to the search box.'],
    hud: ['keys.hud', 'Overlay on or off', 'keys.hud.hint', 'Turns the in-game overlay on or off in a game.'],
    fullscreen: ['keys.fullscreen', 'Fullscreen', 'keys.fullscreen.hint', 'Puts the game on the whole screen, or back. Off until you set one.'],
    edit: ['keys.edit', 'Edit layout', 'keys.edit.hint', 'Opens Edit layout to move the overlay\'s readouts. Off until you set one.'],
    back: ['keys.back', 'Back to launcher', 'keys.back.hint', 'Asks to close the game and go back. Off until you set one.']
};
const keyName = (action) => say(KEY_TEXT[action][0], KEY_TEXT[action][1]);
const keyShown = (combo) => combo === null ? say('keys.off', 'Off') : keysLabel(combo, LOOK_MAC);
// Is this key press the action's shortcut? A key on its own never counts while typing in a box.
function lookKeyIs(event, action, typing) {
    const combo = lookKeys[action];
    if (!combo || !keysMatch(event, combo)) return false;
    const k = keysParse(combo);
    return !(typing && !k.alt && !k.mod);
}
// While a game is open on this page (index.js gameMenuKey calls this first): overlay, fullscreen, edit layout, back
function lookKeyAction(event) {
    const action = ['hud', 'fullscreen', 'edit', 'back'].find((a) => lookKeyIs(event, a, false));
    if (!action) return false;
    event.preventDefault();
    event.stopImmediatePropagation();
    if (action === 'hud') saveHud({ on: !hud.on });
    else if (action === 'fullscreen') document.getElementById('gameFullscreen').click();
    else if (action === 'edit') { const b = document.querySelector('#gameMenuItems .hudEditLayout'); if (b) b.click(); }
    else closeGame();
    return true;
}
// The page's own words about the menu key follow the binding
function lookKeysShown() {
    const menu = lookKeys.menu;
    const toggle = document.getElementById('gameMenuToggle');
    if (toggle) toggle.setAttribute('aria-keyshortcuts', keysLabel(menu, LOOK_MAC, true));
    document.querySelectorAll('.gameMenuNote[data-i18n="game.menuKey"]').forEach((note) => {
        note.textContent = say('keys.menuNote', '{key} opens this menu from the game.').replace('{key}', keysLabel(menu, LOOK_MAC));
    });
    const search = document.getElementById('siteSearch');
    const both = [lookKeys.search, lookKeys.search2].filter(Boolean).map((c) => keysLabel(c, LOOK_MAC, true));
    if (search) { if (both.length) search.setAttribute('aria-keyshortcuts', both.join(' ')); else search.removeAttribute('aria-keyshortcuts'); }
}
// focus: the action whose Change button keeps the focus after the list is drawn again
function lookKeysSave(map, focus) {
    const clean = keysClean(map);
    if (!lookWrite({ 'xl-keys': keysIsDefault(clean) ? null : JSON.stringify(Object.assign({ v: 1 }, clean)) })) return false;
    lookKeys = clean;
    lookKeysShown();
    renderKeys();
    const button = focus && document.querySelector('#keysList .keyButton[data-action="' + focus + '"]');
    if (button) button.focus();
    return true;
}
const keysStatus = document.getElementById('keysStatus');
let keysRecording = null;      // {action, button} while waiting for keys
function keysClashText(clash, combo) {
    return clash === 'reserved' ? say('keys.reserved', '{key} is the browser\'s own. Pick another.').replace('{key}', keysLabel(combo, LOOK_MAC))
        : clash.startsWith('used:') ? say('keys.used', '{key} is already used by {other}. Pick another, or change that one first.')
            .replace('{key}', keysLabel(combo, LOOK_MAC)).replace('{other}', keyName(clash.slice(5)))
        : say('keys.notAllowed', 'That can\'t be used. Use Alt or Alt+Shift with a letter or number.');
}
function keysStop(message) {
    if (!keysRecording) return;
    const { button } = keysRecording;
    keysRecording = null;
    window.removeEventListener('keydown', keysRecord, true);
    button.setAttribute('aria-pressed', 'false');
    button.textContent = keyShown(lookKeys[button.dataset.action]);
    if (message !== undefined) keysStatus.textContent = message;
}
function keysRecord(event) {
    if (!keysRecording) return;
    if (document.body.classList.contains('is-playing')) { keysStop(''); return; }   // never while a game is open
    if (['Shift', 'Control', 'Alt', 'Meta', 'AltGraph', 'CapsLock'].includes(event.key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const { action } = keysRecording;
    const name = keyName(action);
    if (event.key === 'Escape') { keysStop(say('keys.cancelled', 'Not changed.')); return; }
    if ((event.key === 'Backspace' || event.key === 'Delete') && !event.altKey && !event.ctrlKey && !event.metaKey) {
        if (action === 'menu') { keysStatus.textContent = say('keys.menuOn', 'The game menu always needs a shortcut, so it can\'t be turned off.'); return; }
        // stop first: saving redraws the list, and the old button's blur would clear the message
        keysStop();
        if (lookKeysSave(Object.assign({}, lookKeys, { [action]: null }), action)) keysStatus.textContent = say('keys.nowOff', '{name} is off.').replace('{name}', name);
        return;
    }
    const combo = keysFromEvent(event);
    if (!combo || !keysAllowed(action, combo)) {
        keysStatus.textContent = say('keys.notAllowed', 'That can\'t be used. Use Alt or Alt+Shift with a letter or number.');
        return;
    }
    const clash = keysClash(Object.assign({}, lookKeys, { [action]: combo }), action);
    if (clash) { keysStatus.textContent = keysClashText(clash, combo); return; }
    keysStop();
    if (lookKeysSave(Object.assign({}, lookKeys, { [action]: combo }), action)) {
        keysStatus.textContent = say('keys.now', '{name} is now {key}.').replace('{name}', name).replace('{key}', keysLabel(combo, LOOK_MAC));
    }
}
function renderKeys() {
    const list = document.getElementById('keysList');
    list.replaceChildren(...KEY_ACTIONS.map((action) => {
        const row = lookEl('div', 'settingRow openRow keyRow');
        const text = lookEl('span');
        const label = lookEl('strong', '', keyName(action));
        label.id = 'keyLabel-' + action;
        text.append(label, lookEl('span', 'settingHint', say(KEY_TEXT[action][2], KEY_TEXT[action][3])));
        const buttons = lookEl('span', 'openButtons');
        const change = lookEl('button', 'smallButton keyButton', keyShown(lookKeys[action]));
        change.type = 'button';
        change.dataset.action = action;
        change.setAttribute('aria-pressed', 'false');
        change.setAttribute('aria-describedby', 'keysStatus');
        change.setAttribute('aria-label', say('keys.change', 'Change the shortcut for {name}, now {key}').replace('{name}', keyName(action)).replace('{key}', keyShown(lookKeys[action])));
        change.addEventListener('click', () => {
            if (keysRecording && keysRecording.button === change) { keysStop(say('keys.cancelled', 'Not changed.')); return; }
            keysStop();
            keysRecording = { action, button: change };
            change.setAttribute('aria-pressed', 'true');
            change.textContent = say('keys.press', 'Press keys…');
            keysStatus.textContent = say('keys.recording', 'Press the new keys for {name}. Esc cancels, Backspace turns it off.').replace('{name}', keyName(action));
            window.addEventListener('keydown', keysRecord, true);
        });
        change.addEventListener('blur', () => { if (keysRecording && keysRecording.button === change) keysStop(''); });
        const reset = lookEl('button', 'textButton', say('keys.reset', 'Reset'));
        reset.type = 'button';
        reset.setAttribute('aria-label', say('keys.resetFor', 'Reset the shortcut for {name}').replace('{name}', keyName(action)));
        reset.hidden = lookKeys[action] === KEY_DEFAULTS[action];
        reset.addEventListener('click', () => {
            const def = KEY_DEFAULTS[action];
            const clash = def && keysClash(Object.assign({}, lookKeys, { [action]: def }), action);
            if (clash) { keysStatus.textContent = keysClashText(clash, def); return; }
            if (lookKeysSave(Object.assign({}, lookKeys, { [action]: def }), action)) keysStatus.textContent = say('keys.now', '{name} is now {key}.').replace('{name}', keyName(action)).replace('{key}', keyShown(def));
        });
        buttons.append(change, reset);
        row.append(text, buttons);
        return row;
    }));
}
renderKeys();
lookKeysShown();
document.getElementById('keysResetAll').addEventListener('click', () => {
    keysStop();
    if (lookKeysSave(KEY_DEFAULTS)) keysStatus.textContent = say('keys.allReset', 'Every shortcut is back to how it started.');
});
// What Settings opens in shows the keys as they are (another tab may have changed them)
window.addEventListener('storage', (event) => {
    if (LOOK_TESTING && event.key === 'xl-keys') { lookKeys = keysClean(lookJson('xl-keys')); lookKeysShown(); renderKeys(); }
});
// The Shortcuts menu (testing only; Preston, 2026-12-07: "shortcuts make a menu for it and move it to testing only"): every
// shortcut with its keys, Change and Reset, in the launcher's popup. Opened from Settings > General > Shortcuts, the
// whole-site search, or ? (Shift+/) anywhere on the page while not typing. #keysPanel goes back to its place when it closes.
const keysPanel = document.getElementById('keysPanel');
const keysHome = keysPanel.parentNode, keysNext = keysPanel.nextSibling;
let keysMenuShown = false;
async function keysMenuOpen() {
    if (!LOOK_TESTING || keysMenuShown) return;
    keysMenuShown = true;
    keysStatus.textContent = '';
    renderKeys();
    keysPanel.hidden = false;
    try {
        await showDialog({ title: say('keys.heading', 'Shortcuts'), body: keysPanel, buttons: [{ label: say('keys.done', 'Done'), value: true, primary: true }] });
    } finally {
        keysStop();
        keysPanel.hidden = true;
        keysHome.insertBefore(keysPanel, keysNext);
        keysMenuShown = false;
    }
}
document.getElementById('keysOpen').addEventListener('click', keysMenuOpen);
document.addEventListener('keydown', (event) => {
    if (!LOOK_TESTING || event.key !== '?' || event.ctrlKey || event.metaKey || event.altKey || event.defaultPrevented) return;
    const target = event.target;
    if (target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))) return;
    if (document.body.classList.contains('is-playing') || !document.getElementById('dialog').hidden || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    keysMenuOpen();
});

// ---- Setups
const setupSelect = document.getElementById('setupChoice');
// Saved setups, or the one there would be ("Setup 1" from the live keys) until the player first uses the feature
function setupsNow() {
    return setupsClean(lookJson('xl-setups')) || setupsStart(lookLive(), 'first', 0);
}
function setupsStore(s) {
    return lookWrite({ 'xl-setups': JSON.stringify(s) });
}
function renderSetups() {
    const s = setupsNow();
    setupSelect.replaceChildren(...s.list.map((x) => {
        const o = lookEl('option', '', x.id === s.active ? say('setups.current', '{name} (in use)').replace('{name}', x.name) : x.name);
        o.value = x.id;
        return o;
    }));
    setupSelect.value = s.active;
    document.getElementById('setupsCount').textContent = sayN('setups.count', '{n} of {max} setups.', '{n} of {max} setups.', { n: s.list.length, max: SETUPS_MAX });
    document.getElementById('setupSwitch').disabled = setupSelect.value === s.active;
    document.getElementById('setupDelete').disabled = s.list.length < 2;
    document.getElementById('setupNew').disabled = s.list.length >= SETUPS_MAX;
}
// The active setup gets the live keys (its latest edits), then is saved
function setupsWithLive() {
    const s = setupsNow();
    if (s.active === 'first') { s.active = s.list[0].id = lookNewId(); }
    s.list.forEach((x) => { if (x.id === s.active) { x.data = setupFromLive(lookLive()); x.t = Date.now(); } });
    return s;
}
function setupSwitchTo(id) {
    const s = setupsWithLive();
    const done = setupSwitch(s, id, lookLive(), Date.now());
    if (!done) return;
    if (!LOOK_TESTING || !lookWrite(Object.assign({ 'xl-setups': JSON.stringify(done.setups) }, done.writes))) return;
    location.reload();
}
// A name box in the launcher's popup; resolves with the name, or null
async function setupAskName(title, start) {
    const box = lookEl('label', 'setupNameRow');
    box.append(lookEl('span', 'settingHint', say('setups.nameHint', 'Up to 24 letters, numbers and spaces.')));
    const input = lookEl('input', 'searchInput setupNameInput');
    input.type = 'text';
    input.maxLength = 24;
    input.value = start || '';
    input.autocomplete = 'off';
    input.spellcheck = false;
    box.append(input);
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); document.querySelector('#dialogButtons .smallPlayButton').click(); }
    });
    const result = showDialog({ title, body: box, buttons: [{ label: say('dialog.cancel', 'Cancel'), value: false }, { label: say('setups.save', 'Save'), value: true, primary: true }] });
    input.focus();
    input.select();
    const choice = await result;
    if (!choice.value) return null;
    const name = setupName(input.value);
    if (!name) { showToast(say('setups.badName', 'Use 1 to 24 letters, numbers, spaces, - _ or \'.')); return null; }
    return name;
}
setupSelect.addEventListener('change', () => {
    const s = setupsNow();
    document.getElementById('setupSwitch').disabled = setupSelect.value === s.active;
});
document.getElementById('setupSwitch').addEventListener('click', () => setupSwitchTo(setupSelect.value));
document.getElementById('setupNew').addEventListener('click', async () => {
    const s = setupsWithLive();
    if (s.list.length >= SETUPS_MAX) return;
    const name = await setupAskName(say('setups.newTitle', 'New setup (a copy of this one)'), 'Setup ' + (s.list.length + 1));
    if (!name) return;
    const added = setupsAdd(s, name, setupFromLive(lookLive()), lookNewId(), Date.now());
    if (added && added.setups && setupsStore(added.setups)) {
        renderSetups();
        showToast(say('setups.added', '{name} is saved. Switch to it to use it.').replace('{name}', name), say('setups.heading', 'Setups'), 'check');
    }
});
document.getElementById('setupRename').addEventListener('click', async () => {
    const s = setupsWithLive();
    const one = s.list.find((x) => x.id === setupSelect.value) || s.list.find((x) => x.id === s.active);
    const name = await setupAskName(say('setups.renameTitle', 'Rename setup'), one.name);
    if (!name) return;
    one.name = name;
    if (setupsStore(s)) renderSetups();
});
document.getElementById('setupDelete').addEventListener('click', async () => {
    const s = setupsWithLive();
    if (s.list.length < 2) return;
    const one = s.list.find((x) => x.id === setupSelect.value) || s.list.find((x) => x.id === s.active);
    const choice = await showDialog({ title: say('setups.deleteTitle', 'Delete {name}?').replace('{name}', one.name),
        text: one.id === s.active ? say('setups.deleteActive', 'It\'s the one in use: the launcher switches to another setup first. This can\'t be undone.') : say('setups.deleteText', 'This can\'t be undone.'),
        buttons: [{ label: say('dialog.cancel', 'Cancel'), value: false }, { label: say('setups.delete', 'Delete'), value: true, primary: true }] });
    if (!choice.value) return;
    if (one.id === s.active) {
        const next = s.list.find((x) => x.id !== one.id);
        const done = setupSwitch(s, next.id, lookLive(), Date.now());
        done.setups.list = done.setups.list.filter((x) => x.id !== one.id);
        if (lookWrite(Object.assign({ 'xl-setups': JSON.stringify(done.setups) }, done.writes))) location.reload();
        return;
    }
    s.list = s.list.filter((x) => x.id !== one.id);
    if (setupsStore(s)) renderSetups();
});
document.getElementById('setupSave').addEventListener('click', () => {
    const s = setupsWithLive();
    const one = s.list.find((x) => x.id === setupSelect.value) || s.list[0];
    lookDownload('xl-setup-' + one.name.replace(/[^\p{L}\p{N}_-]+/gu, '-') + '.json', setupFile(one));
});
const setupFileInput = document.getElementById('setupFile');
document.getElementById('setupAdd').addEventListener('click', () => setupFileInput.click());
setupFileInput.addEventListener('change', async () => {
    const file = setupFileInput.files && setupFileInput.files[0];
    setupFileInput.value = '';
    if (!file) return;
    const read = file.size > SETUP_FILE_MAX ? { ok: false, error: 'big' } : setupImport(await file.text());
    if (!read.ok) { showToast(lookFileError(read.error)); return; }
    const s = setupsWithLive();
    const newId = lookNewId();
    let added = setupsAdd(s, read.name, read.data, newId, Date.now());
    if (added && added.full) {
        // Full: which one to replace (never the one in use)
        const pick = lookEl('select', 'settingSelect');
        pick.setAttribute('aria-label', say('setups.replaceWhich', 'Setup to replace'));
        s.list.filter((x) => x.id !== s.active).forEach((x) => { const o = lookEl('option', '', x.name); o.value = x.id; pick.append(o); });
        const choice = await showDialog({ title: say('setups.fullTitle', 'You have 5 setups'), text: say('setups.fullText', 'Pick one to replace with {name}.').replace('{name}', read.name),
            body: pick, buttons: [{ label: say('dialog.cancel', 'Cancel'), value: false }, { label: say('setups.replace', 'Replace'), value: true, primary: true }] });
        if (!choice.value) return;
        added = setupsAdd(s, read.name, read.data, newId, Date.now(), pick.value);
    }
    if (!added || !added.setups || !setupsStore(added.setups)) return;
    renderSetups();
    const choice = await showDialog({ title: say('setups.addedTitle', '{name} is added').replace('{name}', read.name), text: say('setups.switchNow', 'Switch to it now? The page reloads.'),
        buttons: [{ label: say('setups.later', 'Not now'), value: false }, { label: say('setups.switch', 'Switch'), value: true, primary: true }] });
    if (choice.value) setupSwitchTo(newId);
});
// The setup in use keeps the latest edits when the page goes (only once setups are used, and only on the testing site:
// the main site leaves xl-setups exactly as it is)
window.addEventListener('pagehide', () => {
    if (!LOOK_TESTING) return;
    const s = setupsClean(lookJson('xl-setups'));
    if (!s) return;
    s.list.forEach((x) => { if (x.id === s.active) { x.data = setupFromLive(lookLive()); x.t = Date.now(); } });
    try { storage.setItem('xl-setups', JSON.stringify(s)); } catch (error) { /* kept as it was */ }
});
if (LOOK_TESTING) renderSetups();

// ---- The settings file: save the parts the player ticks, or add a file's parts after showing what it holds. On the main site
// (no Setups, no Shortcuts menu) it offers no Setups part and adding a file never writes setups or shortcuts.
const PART_TEXT = {
    settings: ['file.settings', 'Launcher settings', 'Clients switches and game build'],
    hud: ['file.hud', 'In-game overlay', 'Readouts and their layout'],
    music: ['file.music', 'Music', 'On or off, and the volume'],
    look: LOOK_TESTING ? ['file.look', 'Theme and shortcuts', 'Theme, language, Reduce animations and your shortcuts'] : ['file.lookMain', 'Theme and language', 'Theme, language and Reduce animations'],
    setups: ['file.setups', 'Setups', 'Your saved setups'],
    lists: ['file.lists', 'Favourites, recently played and pinned servers', 'Added to yours'],
    profiles: ['file.profiles', 'Player profiles (names and skins)', 'The file will have your player names and skins in it. Anyone you give it to can see them.'],
    wardrobe: ['file.wardrobe', 'Skin wardrobe', 'The skins you saved in the wardrobe. Anyone you give the file to can see them.']
};
function lookFileError(error) {
    return error === 'big' ? say('file.big', 'That file is too big to be a launcher settings file.')
        : error === 'json' ? say('file.json', 'That file can\'t be read. Pick a .json file saved by this launcher.')
        : error === 'version' ? say('file.version', 'That file was made by a newer launcher. Reload the page and try again.')
        : error === 'empty' ? say('file.empty', 'That file has no settings this launcher can use.')
        : say('file.format', 'That isn\'t a settings file from this launcher.');
}
// A list of tick boxes, one a part
function partChecks(parts, ticked, notes) {
    const list = lookEl('div', 'filePartList');
    parts.forEach((p) => {
        const row = lookEl('label', 'checkRow filePart');
        const box = lookEl('input');
        box.type = 'checkbox';
        box.value = p;
        box.checked = ticked.includes(p);
        const text = lookEl('span');
        text.append(lookEl('strong', '', say(PART_TEXT[p][0], PART_TEXT[p][1])), lookEl('span', 'settingHint', notes && notes[p] ? notes[p] : say(PART_TEXT[p][0] + '.hint', PART_TEXT[p][2])));
        row.append(box, text);
        list.append(row);
    });
    return list;
}
document.getElementById('exportOpen').addEventListener('click', async () => {
    const body = lookEl('div');
    const parts = EXPORT_PARTS.filter((p) => LOOK_TESTING || p !== 'setups');
    const checks = partChecks(parts, parts.filter((p) => !EXPORT_OPT_IN.includes(p)));
    body.append(checks, lookEl('p', 'settingHint fileNever', say('file.never', 'Never in it: your worlds, what games keep, passwords, server logins or privacy choices.')));
    const choice = await showDialog({ title: say('file.saveTitle', 'Save settings to a file'), text: say('file.saveText', 'Pick what goes in the file. It\'s saved on this device only.'),
        body, buttons: [{ label: say('dialog.cancel', 'Cancel'), value: false }, { label: say('file.save', 'Save file'), value: true, primary: true }] });
    if (!choice.value) return;
    const picked = [...checks.querySelectorAll('input:checked')].map((b) => b.value);
    if (!picked.length) { showToast(say('file.nothing', 'Tick at least one thing to save.')); return; }
    // the setup in use gets its latest edits first, so the file has them
    if (LOOK_TESTING && picked.includes('setups') && setupsClean(lookJson('xl-setups'))) setupsStore(setupsWithLive());
    const day = new Date().toISOString().slice(0, 10);
    lookDownload('launcher-settings-' + day + '.json', exportBuild(lookLive(), picked));
});
const importInput = document.getElementById('importFile');
document.getElementById('importOpen').addEventListener('click', () => importInput.click());
importInput.addEventListener('change', async () => {
    const file = importInput.files && importInput.files[0];
    importInput.value = '';
    if (!file) return;
    const read = file.size > SETTINGS_FILE_MAX ? { ok: false, error: 'big' } : exportRead(await file.text());
    if (!read.ok) { showToast(lookFileError(read.error)); return; }
    const found = EXPORT_PARTS.filter((p) => read.parts[p] && (LOOK_TESTING || p !== 'setups'));
    const notes = {
        settings: say('file.replaces', 'Replaces yours'), hud: say('file.replaces', 'Replaces yours'), music: say('file.replaces', 'Replaces yours'),
        look: say('file.replaces', 'Replaces yours'),
        setups: say('file.setupsAdd', 'Added beside yours, up to 5 in all'),
        profiles: say('file.profilesAdd', 'Adds the player names and skins in the file to yours, up to 8 in all. Yours stay as they are.'),
        wardrobe: say('file.wardrobeAdd', 'Adds the skins in the file to your wardrobe, up to 24 saved. Yours stay as they are.')
    };
    const checks = partChecks(found, found.filter((p) => !EXPORT_OPT_IN.includes(p)), notes);
    const choice = await showDialog({ title: say('file.addTitle', 'Add settings from this file?'), text: say('file.addText', 'The file has these. Untick anything you don\'t want. The page reloads after.'),
        body: checks, buttons: [{ label: say('dialog.cancel', 'Cancel'), value: false }, { label: say('file.use', 'Use these'), value: true, primary: true }] });
    if (!choice.value) return;
    const picked = [...checks.querySelectorAll('input:checked')].map((b) => b.value);
    if (!picked.length) return;
    // the setup in use keeps its latest edits before anything changes
    if (LOOK_TESTING && setupsClean(lookJson('xl-setups'))) setupsStore(setupsWithLive());
    const merged = importMerge(lookLive(), read.parts, picked, lookNewId, Date.now());
    if (!LOOK_TESTING) { delete merged.writes['xl-keys']; delete merged.writes['xl-setups']; }      // main: left as they are
    if (!lookWrite(merged.writes)) return;
    location.reload();
});

// ---- The Appearance tip (Preston, 2026-12-08, main and testing: "make a tip pop up telling you to check out appearance…
// dropdown with theme change options"). A card with the Look and Theme right there and a way to the rest of Appearance.
// Shown on a first-ever visit only, once (remembered with the other closed notices, noticesDismissed "tip-appearance"); never over the first-visit welcome window or a game. Its dropdowns only drive the
// Settings ones (lookChoice, themeChoice), so it saves exactly what Settings saves and nothing else.
const LOOK_TIP_ID = 'tip-appearance';
const lookTip = document.getElementById('lookTip');
let lookTipTimer = 0;
function lookTipGone() {
    return noticesGone.has(LOOK_TIP_ID) || Object.prototype.hasOwnProperty.call(dismissedNotices(), LOOK_TIP_ID);
}
// Both sites (Preston, 2026-12-09: "make sure it's on first open only also with look option put recommended and make sure they
// can dismiss the window"; main too the same day: "I want the tip thing on the main site yes"): only a first-ever visit gets the
// tip, and only once (it counts as seen the moment it shows, through the same notices store, so a reload or a later visit never
// brings it back); New Look says "(recommended)" with a small star mark under the Look choice; a No thanks button and Esc close
// it as well as the x.
const LOOK_TIP_FIRST_ONLY = true;
let lookTipFirstOpen = !storage.getItem(WELCOMED_KEY) && !(profile && profile.name);
function lookTipShow() {
    if (!lookTip || document.getElementById('profilePopover').classList.contains('is-welcome')) return;
    if (lookTipGone() || (LOOK_TIP_FIRST_ONLY && !lookTipFirstOpen)) return;
    if (LOOK_TIP_FIRST_ONLY) rememberNotice(LOOK_TIP_ID);
    lookTipPrepare();
    lookTip.hidden = false;
}
// The tip's choices as Settings has them (also js/tips.js, the Development site's tip system)
function lookTipPrepare() {
    if (!lookTip) return;
    const look = document.getElementById('lookChoice');
    document.getElementById('lookTipLookRow').hidden = document.getElementById('lookRow').hidden;
    document.getElementById('lookTipRecommended').hidden = document.getElementById('lookRow').hidden;
    document.getElementById('lookTipLook').value = look.value;
    const theme = document.getElementById('lookTipTheme');
    theme.value = themeSelect.value;
    theme.disabled = themeSelect.disabled;
    document.getElementById('lookTipClassicNote').hidden = !themeSelect.disabled;
}
// After a moment, so it doesn't land on top of the page as it draws (and again once the welcome window is closed)
// Both sites since 2026-12-16 (Development since 2026-12-15): js/tips.js shows it, with the Discord tip, every visit until
// "Don't show again". The first-visit-only code below is what main had before.
const LOOK_TIP_SYSTEM = true;
function lookTipSoon() {
    if (LOOK_TIP_SYSTEM) {
        if (typeof tipsSoon === 'function') tipsSoon();
        return;
    }
    clearTimeout(lookTipTimer);
    lookTipTimer = setTimeout(lookTipShow, 1500);
}
function lookTipClose() {
    if (LOOK_TIP_SYSTEM) return tipClose('x', LOOK_TIP_ID);      // js/tips.js: back on the next visit
    rememberNotice(LOOK_TIP_ID);
    lookTip.hidden = true;
    lookTipFirstOpen = false;
}
// The recommended Look, in the tip and in Settings › Appearance: Classic on both sites (Preston, 2026-12-09: "Make it
// recommended classic look", then "apply to both main and testing asap"). Only the label: New Look stays the default.
function lookRecommended() {
    const rec = 'classic';
    for (const option of document.querySelectorAll('#lookTipLook option, #lookChoice option')) {
        const [key, text] = option.value === 'classic'
            ? (rec === 'classic' ? ['settings.look.classicRecommended', 'Classic Look (recommended)'] : ['settings.look.classic', 'Classic Look'])
            : (rec === '' ? ['settings.look.recommended', 'New Look (recommended)'] : ['settings.look.safer', 'New Look']);
        option.dataset.i18n = key;
        option.textContent = say(key, text);
    }
    {
        for (const mark of document.querySelectorAll('.lookRecommendedMark [data-i18n="settings.look.recommendedMark"]')) {
            mark.dataset.i18n = 'settings.look.recommendedMarkClassic';
            mark.textContent = say('settings.look.recommendedMarkClassic', 'Recommended: Classic Look');
        }
    }
}
if (lookTip) {
    document.getElementById('lookTipClose').appendChild(pixelIcon('close'));
    document.getElementById('lookTipClose').addEventListener('click', lookTipClose);
    document.getElementById('lookTipMore').addEventListener('click', () => {
        lookTipClose();
        showPage('settings');
        settingsTab('appearance');
    });
    lookTip.classList.add('lookTipWide');      // room for "New Look (recommended)"
    const dismiss = document.getElementById('lookTipDismiss');
    dismiss.hidden = false;
    dismiss.addEventListener('click', () => (LOOK_TIP_SYSTEM ? tipClose('never', LOOK_TIP_ID) : lookTipClose()));
    if (!LOOK_TIP_SYSTEM) document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && !lookTip.hidden) lookTipClose(); });
}
lookRecommended();      // Settings too, with or without the tip
if (lookTip) {
    document.getElementById('lookTipLook').addEventListener('change', (event) => {
        const look = document.getElementById('lookChoice');
        look.value = event.target.value;
        look.dispatchEvent(new Event('change'));      // saves as in Settings and goes on at once (the tip stays open)
    });
    document.getElementById('lookTipTheme').addEventListener('change', (event) => {
        themeSelect.value = event.target.value;
        themeSelect.dispatchEvent(new Event('change'));
    });
    lookTipSoon();
}
