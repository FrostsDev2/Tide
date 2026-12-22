/* XLauncher runtime: launcher features inside every client build.
 *
 * Copyright (c) 2026 Brickwright_Dev and contributors. MIT License: see LICENSE in the eagler-clients repository.
 * This licence covers this file only, not the games it is added to: they keep their own authors and terms.
 *
 * The pipeline adds two tags to the end of every build's <body>, JS and WASM alike:
 *   <script>window.__xlBuild = {client, variant, opts, profile?}</script>   (this build's settings)
 *   <script src="../../../_runtime/xl-runtime.js"></script>                 (this file, shared)
 * so updating this file updates every client without rebuilding them.
 *
 * The launcher opens a client as  <client>/<variant>/<version>/index.html#xl=<base64url JSON>
 *   {v: 1, name: "Steve_1",
 *    skin: {preset: 0..18} | {argb: "<base64 of 64x64 A,R,G,B pixels>", model: 0|1},
 *    alt: "<path of the JavaScript build>" (WASM builds: where to go if the browser can't run it),
 *    ga: 0, st: 0 (optional: Google Analytics / usage stats off; only 0 means anything, a link never turns them on),
 *    and for a game on a play host (Phase 2): s (the launcher tab's stats session), hud (overlay settings), join (a launch
 *    banner's id, looked up in site.json) and nt: 1 (opened in a new tab)}
 * with ?xl=1 before the #, so a link whose #xl= got lost (an Access login) can go back to the launcher.
 * Without #xl= (client opened directly) only the build's own options apply; the player's saves
 * and profile are left alone.
 *
 * Modules (see MODULES at the bottom) each add one feature. Ways into the game:
 *   EaglercraftX 1.8 family (1.8, 1.12, most PvP/modded clients), through window.eaglercraftXOpts:
 *     - window.main(), which JS builds and folder WASM builds call to boot, and
 *     - window.__eaglercraftXLoaderContext.getEaglercraftXOpts(), the only way into single-file
 *       WASM builds (their options are private). Both lead to the same options object (marked so
 *       it's never set up twice). Newer WASM runtimes crash unless all four hooks exist.
 *   Eaglercraft 1.5.2 family, through window.eaglercraftOpts and localStorage before main().
 * Strict validation, no eval, no HTML from outside.
 * The in-game overlay (hud module) reads "xl-hud" and talks to the launcher with {xl: "hud"} / {xl: "hud-state"} messages.
 * Mod loaders (EaglerForge or EaglerReborn's EaglerPL, __xlBuild.mods): window.noLoadMods and noLoadPlugins stay true unless site.json says mods are allowed
 * (mods module), on every build, so mods the player saved don't load while the admin panel has mods off.
 */
(function () {
    "use strict";
    if (window.__xlRuntime) return;
    var build = window.__xlBuild && typeof window.__xlBuild === "object" ? window.__xlBuild : {};
    // screens/clicks: a short trail for debugging in the browser console (window.__xlRuntime)
    var XL = window.__xlRuntime = { version: 1, build: build, launch: null, screens: [], clicks: [] };
    // One of the play Worker's own small pages (data-xl-page on <html>, no game on it): "worlds" and "import" on a play
    // host, "export" on the launcher's address. Only the worlds module (its backup code) and the pages module run there.
    var PAGE = null;
    try {
        var pageAttr = !window.__xlBuild && document.documentElement && typeof document.documentElement.getAttribute === "function"
            ? document.documentElement.getAttribute("data-xl-page") : null;
        if (pageAttr === "worlds" || pageAttr === "import" || pageAttr === "export" || pageAttr === "packs" || pageAttr === "mods" || pageAttr === "domain") PAGE = pageAttr;
    } catch (e) { /* a game page */ }

    // ---------------------------------------------------------------- play host rules (Phase 2)
    // play-rules:start (pure; test/runtime-play.test.mjs runs these)
    // site.json "launcher": an https address with no user, query or fragment, else null
    function playLauncher(v) {
        if (typeof v !== "string" || v.length > 300) return null;
        var u;
        try { u = new URL(v); } catch (e) { return null; }
        return u.protocol === "https:" && !u.username && !u.password && !u.search && !u.hash ? u.href : null;
    }
    // Before anything else goes to Google Analytics (research round 3, C3): no ad storage, ad user data or ad personalisation,
    // and no Google signals, in every region. GA4 only loads here when the launcher said "xl-ga" = "on" (after consent where
    // it's asked), so analytics storage itself is granted.
    function gaPrivate(gtag) {
        gtag("consent", "default", { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied", analytics_storage: "granted" });
        gtag("set", "allow_google_signals", false);
        gtag("set", "allow_ad_personalization_signals", false);
    }
    // The launcher's privacy cookie "xl-priv" (ga0, st0, dot-separated): off switches only. Anything else in it means nothing.
    function playPrivOff(cookie) {
        var off = {};
        String(cookie || "").split(";").forEach(function (c) {
            var i = c.indexOf("=");
            if (i < 0 || c.slice(0, i).trim() !== "xl-priv") return;
            c.slice(i + 1).trim().split(".").forEach(function (p) {
                if (p === "ga0") off.ga = true;
                else if (p === "ga1") off.gaOn = true;     // the launcher's "GA4 allowed" (ga0 wins when both are there)
                else if (p === "st0") off.st = true;
            });
        });
        return off;
    }
    // Which browser engine, for the things that differ (persist(), how worlds move): "ios" (every iOS/iPadOS browser is
    // WebKit), "safari" (macOS), "chromium", "gecko" or "other"
    function playEngine(nav) {
        var ua = String((nav && nav.userAgent) || "");
        if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && nav && nav.maxTouchPoints > 1)) return "ios";
        if (/Firefox\//.test(ua)) return "gecko";
        var brands = nav && nav.userAgentData && nav.userAgentData.brands;
        if ((Array.isArray(brands) && brands.some(function (b) { return b && /Chromium/.test(b.brand); })) || /Chrome\/|Chromium\/|Edg\//.test(ua)) return "chromium";
        if (/AppleWebKit\//.test(ua) && /Safari\//.test(ua)) return "safari";
        return "other";
    }
    // The menu button's corner: the first thing under it (elementsFromPoint order) that is the game's own button or bar,
    // as { left } of its widest top-band ancestor, or null. Skipped: the menu itself, html/body, canvases, full-page layers
    // (taller than half the window) and anything see-through to clicks.
    function clearHit(list, own, winH) {
        for (var i = 0; i < (list || []).length; i++) {
            var e = list[i];
            if (!e || e === own || (own && own.contains && own.contains(e))) continue;
            var tag = String(e.tagName || "").toUpperCase();
            if (tag === "HTML" || tag === "BODY" || tag === "CANVAS") continue;
            var r = e.getBoundingClientRect && e.getBoundingClientRect();
            if (!r || r.height > winH / 2 || r.width < 1) continue;
            var cs = typeof getComputedStyle === "function" ? getComputedStyle(e) : null;
            if (cs && (cs.pointerEvents === "none" || cs.visibility === "hidden" || Number(cs.opacity) === 0)) continue;
            var left = r.left, p = e.parentElement;
            while (p && p.tagName && !/^(BODY|HTML)$/i.test(p.tagName)) {
                var pr = p.getBoundingClientRect();
                if (pr.height > winH / 4 || pr.top > 80) break;
                left = Math.min(left, pr.left);
                p = p.parentElement;
            }
            return { left: left };
        }
        return null;
    }
    // A launch link's extra fields, checked: s (the launcher tab's stats session), hud (overlay settings, at most 2 KB; the
    // hud module checks every field), join (a launch banner's id, looked up in site.json: never an address), nt (opened in
    // a new tab)
    var JOIN_ADDR = /^wss:\/\/[a-z0-9.-]{1,253}(:[0-9]{1,5})?(\/[A-Za-z0-9._~\/-]{0,100})?$/i;
    function playLinkFields(data) {
        var out = {};
        if (typeof data.s === "string" && /^[0-9a-f]{32}$/.test(data.s)) out.s = data.s;
        if (data.hud && typeof data.hud === "object" && !Array.isArray(data.hud)) {
            try { if (JSON.stringify(data.hud).length <= 2048) out.hud = data.hud; } catch (e) { /* not one */ }
        }
        if (typeof data.join === "string" && /^[a-z0-9-]{1,40}$/.test(data.join)) out.join = data.join;
        // ja: a server address the player typed in the launcher's "Join a server" (2026-11-25). Only a wss:// address; the
        // join-address module uses it only when the launcher sent the player here, never on a reload
        if (typeof data.ja === "string" && JOIN_ADDR.test(data.ja)) out.ja = data.ja;
        if (data.nt === 1) out.nt = true;
        // ka: Settings, "Keep games running in other tabs" (opt-in). It turns on a quiet audio track and a Web Lock, nothing
        // that records or sends anything, so a link may switch it on.
        if (data.ka === 1) out.ka = true;
        // k: the player's game shortcuts from the launcher's Settings (gameKeysParse checks it again when it's used)
        if (typeof data.k === "string" && GAME_KEYS_RX.test(data.k)) out.k = data.k;
        // w: Settings, "Java servers (Wispcraft)": the Wisp server picked there (a wss:// address, checked again by the
        // wispcraft module, which uses it only when the launcher sent the player here)
        if (typeof data.w === "string" && data.w.length <= 200 && /^wss:\/\//i.test(data.w)) out.w = data.w;
        // cl: the testing site's tab disguise (XLauncher js/brand.js cloak-rules): a plain title and a small picture (the
        // launcher's own drawings as SVG, or the player's picture as a 32x32 PNG), shown on this page's tab (cloak module)
        var cl = playCloak(data.cl);
        if (cl) out.cl = cl;
        return out;
    }
    var CLOAK_ICON_RX = /^data:image\/(png|svg\+xml);base64,[A-Za-z0-9+\/]+={0,2}$/;
    function playCloak(c) {
        if (!c || typeof c !== "object" || Array.isArray(c) || typeof c.t !== "string" || typeof c.i !== "string") return null;
        var t = c.t.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/g, "").replace(/\s+/g, " ").trim();
        if (!t || t.length > 60 || c.i.length > 12000 || !CLOAK_ICON_RX.test(c.i)) return null;
        return { t: t, i: c.i };
    }
    // The game shortcuts (Preston, 2026-12-03): the launcher's Settings > Shortcuts (XLauncher js/look.js keysLink, the same
    // rules as its keysClean) send the in-game ones as "k": menu, overlay, fullscreen, edit layout, back, dot-separated,
    // each a letter or digit pressed with Alt ("S" before it: Alt+Shift) or "-" for off, e.g. "N.H.S1.-.-". Anything odd
    // (the menu off, the browser's own Alt+D/E/F, one combination twice) means the defaults: Alt+M and Alt+H.
    var GAME_KEY_ACTIONS = ["menu", "hud", "fullscreen", "edit", "back"];
    var GAME_KEYS_RX = /^(S?[A-Z0-9]|-)(\.(S?[A-Z0-9]|-)){4}$/;
    function gameKeysDefault() { return { menu: "Alt+KeyM", hud: "Alt+KeyH", fullscreen: null, edit: null, back: null }; }
    function gameKeysParse(k) {
        if (typeof k !== "string" || !GAME_KEYS_RX.test(k)) return gameKeysDefault();
        var out = {}, seen = {}, odd = false;
        k.split(".").forEach(function (t, i) {
            var c = null;
            if (t !== "-") {
                var ch = t.charAt(t.length - 1);
                c = "Alt+" + (t.length === 2 ? "Shift+" : "") + (/[0-9]/.test(ch) ? "Digit" : "Key") + ch;
                if (c === "Alt+KeyD" || c === "Alt+KeyE" || c === "Alt+KeyF" || seen[c]) odd = true;
                seen[c] = true;
            }
            out[GAME_KEY_ACTIONS[i]] = c;
        });
        return odd || !out.menu ? gameKeysDefault() : out;
    }
    // Is this key press the combination? Its position (event.code: macOS, where Option+M types µ) or the letter it types
    // (AZERTY moves letters); never with Ctrl or Cmd (Ctrl+Alt is AltGr)
    function gameKeyMatch(e, combo) {
        var m = /^Alt\+(Shift\+)?(Key[A-Z]|Digit[0-9])$/.exec(combo || "");
        if (!m || !e || !e.altKey || e.ctrlKey || e.metaKey || Boolean(m[1]) !== Boolean(e.shiftKey)) return false;
        return e.code === m[2] || (typeof e.key === "string" && e.key.toLowerCase() === m[2].charAt(m[2].length - 1).toLowerCase());
    }
    // "Alt+M", "Alt+Shift+1"; "" for off
    function gameKeyLabel(combo) {
        var m = /^Alt\+(Shift\+)?(Key[A-Z]|Digit[0-9])$/.exec(combo || "");
        return m ? "Alt+" + (m[1] ? "Shift+" : "") + m[2].charAt(m[2].length - 1) : "";
    }
    // play-rules:end

    // ls-split:start (test/runtime-play.test.mjs runs this with a fake storage and fake Web Locks)
    // Fill localStorage namespace "to" from "from" once (J5 option 1 and 2): only when "to" has no settings yet (.g) and
    // "from" has some. Copies .p .g .s .r, never .c (a game's server cookies), keeps a backup of each first
    // ("xl-bak-<yyyymmdd>.<from>.<name>", once) and never changes "from". Under the Web Lock "xl-ls-<to>", so two tabs never
    // copy at once. Resolves true when "to" can be used now, false when not (no Web Locks, another tab busy, storage full).
    function lsSplit(env, from, to) {
        var NAMES = ["p", "g", "s", "r"];
        if (!env.locks) return Promise.resolve(false);
        var get = function (k) { try { return env.storage.getItem(k); } catch (e) { return null; } };
        return Promise.resolve(env.locks.request("xl-ls-" + to, { mode: "exclusive", ifAvailable: true }, function (lock) {
            if (!lock) return false;
            if (get(to + ".g") !== null) return true;
            if (get(from + ".g") === null) return false;
            var day = new Date(env.now()).toISOString().slice(0, 10).replace(/-/g, "");
            try {
                NAMES.forEach(function (n) {
                    var v = get(from + "." + n), bak = "xl-bak-" + day + "." + from + "." + n;
                    if (v !== null && get(bak) === null) env.storage.setItem(bak, v);
                });
                NAMES.forEach(function (n) {
                    var v = get(from + "." + n);
                    if (v !== null && get(to + "." + n) === null) env.storage.setItem(to + "." + n, v);
                });
            } catch (e) { return false; }
            return get(to + ".g") !== null;
        })).catch(function () { return false; });
    }
    // ls-split:end

    // migrate:start (test/runtime-play.test.mjs runs this with a fake IndexedDB, fake Web Locks and a fake postMessage pair)
    // Moving what the games keep on the launcher's address to a play host (PHASE-1-3-PLAN 2b, RESEARCH-REPORT-2 J6): every
    // IndexedDB database (worlds, resource packs, xl-world-backups) and the games' localStorage keys. The sender runs on the
    // launcher's address (PLAY_PATH "export"), the receiver on the play host ("import"). The receiver asks and the sender
    // answers; each answer is the ack for that batch, a lost one is asked again, and asking again is always safe (rows go in
    // by key). Batches are at most 4 MB (2 MB on iOS) or 500 rows, one transaction each. The sender holds the exclusive
    // Web Lock "xl-db:<database>" while it reads one (every game tab holds it shared, so nothing writes during the move).
    // Never moved: a game's server cookies (<ns>.c) and 1.14.4's saved login (<ns>.socials_remember_me, its password in
    // plain text). Nothing is ever deleted on the launcher's address. A world already here is kept and reported; Replace
    // takes a backup of it first, then puts the other in place the way a restore does.
    var MIGRATE_ROWS = 500;
    function migrateMax(engine) { return engine === "ios" ? 2097152 : 4194304; }
    // The games' keys, and the runtime's own that go with them (GAME-HOST-PLAN gap B): the graphics preset already applied
    // (xl-gfx-, so it isn't applied again over the moved settings) and the backups "reset" restores (xl-bak-), the default
    // servers already given (xl-servers-given:), which client saved which setting (xl-ls-owner) and the hidden-worlds notice.
    // Never the move's own marks (xl-migrated, xl-moving) or the tester notice. Like the games' keys, only where missing.
    var MIGRATE_OWN = /^(xl-gfx-|xl-bak-|xl-servers-given:|xl-ls-owner$|xl-worlds-hidden$)/;
    function migrateLsKey(k) {
        return typeof k === "string" && k.length <= 200 &&
            ((/^_eaglercraft/.test(k) && !/\.(c|socials_remember_me)$/.test(k)) || MIGRATE_OWN.test(k));
    }
    function migrateFail(code) { var e = new Error(code); e.code = code; return e; }
    function migrateReq(r) { return new Promise(function (resolve, reject) { r.onsuccess = function () { resolve(r.result); }; r.onerror = function () { reject(r.error); }; }); }
    function migrateDone(tx) {
        return new Promise(function (resolve, reject) {
            tx.oncomplete = function () { resolve(); };
            tx.onerror = tx.onabort = function () { reject(tx.error && tx.error.name === "QuotaExceededError" ? migrateFail("space") : migrateFail("aborted")); };
        });
    }
    // About how many bytes a record takes
    function migrateSize(v, depth) {
        depth = depth || 0;
        if (v === null || v === undefined || depth > 8) return 8;
        if (typeof v === "string") return v.length * 2;
        if (typeof v !== "object") return 8;
        if (v instanceof ArrayBuffer || ArrayBuffer.isView(v)) return v.byteLength;
        var n = 16;
        for (var k in v) if (Object.prototype.hasOwnProperty.call(v, k)) n += k.length * 2 + migrateSize(v[k], depth + 1);
        return n;
    }
    function migratePath(key) { return Array.isArray(key) ? key[0] : key; }
    // The world folder of a row ("worlds/<folder>/..."), or null; ".xl-..." folders are the runtime's own, never a world
    function migrateFolder(key) {
        var path = migratePath(key), m = typeof path === "string" ? /^worlds\/([^\/]+)\//.exec(path) : null;
        return m && m[1].indexOf(".xl-") !== 0 ? m[1] : null;
    }
    function migrateLevelFolders(keys) {
        var out = [];
        keys.forEach(function (k) {
            var p = migratePath(k), m = typeof p === "string" ? /^worlds\/([^\/]+)\/level\.dat$/.exec(p) : null;
            if (m && m[1].indexOf(".xl-") !== 0) out.push(m[1]);
        });
        return out;
    }
    function migratePathStore(keyPath) { return keyPath === "path" || (Array.isArray(keyPath) && keyPath.length === 1 && keyPath[0] === "path"); }
    function migrateLines(data) {
        var seen = {}, out = [];
        var text = data ? new TextDecoder().decode(data instanceof ArrayBuffer ? new Uint8Array(data) : data) : "";
        text.split("\n").forEach(function (l) { l = l.replace(/\r$/, ""); if (l && !seen[l]) { seen[l] = true; out.push(l); } });
        return out;
    }
    function migrateRange(env, arrayKeys, prefix) {
        return arrayKeys ? env.IDBKeyRange.bound([prefix], [prefix + "￿"]) : env.IDBKeyRange.bound(prefix, prefix + "￿");
    }
    // A database as it is (null when it doesn't exist); with meta {name, version, stores}, made first exactly as the sender
    // has it (same version, so the game's own open never runs an upgrade over it)
    function migrateOpen(idb, name, meta) {
        return new Promise(function (resolve, reject) {
            var r = meta ? idb.open(name, meta.version) : idb.open(name), missing = false;
            r.onupgradeneeded = function () {
                if (!meta) { missing = true; r.transaction.abort(); return; }
                var d = r.result;
                meta.stores.forEach(function (st) {
                    if (d.objectStoreNames.contains(st.name)) return;
                    var o = d.createObjectStore(st.name, st.keyPath === null ? { autoIncrement: st.auto } : { keyPath: st.keyPath, autoIncrement: st.auto });
                    (st.indexes || []).forEach(function (ix) {
                        try { o.createIndex(ix.name, ix.keyPath, { unique: ix.unique, multiEntry: ix.multiEntry }); } catch (e) { /* the rows still move */ }
                    });
                });
            };
            r.onsuccess = function () { var d = r.result; d.onversionchange = function () { d.close(); }; resolve(d); };
            r.onerror = function (e) { if (missing) { if (e && e.preventDefault) e.preventDefault(); resolve(null); } else reject(r.error); };
            r.onblocked = function () { reject(migrateFail("blocked")); };
        });
    }
    function migrateTarget(idb, meta) {
        return migrateOpen(idb, meta.name, null).then(function (d) { return d || migrateOpen(idb, meta.name, meta); });
    }
    // call(msg) with a number on it; the answer with the same number settles it. No answer in `wait` ms: asked again, up
    // to `tries` times. Late and doubled answers are dropped.
    function migrateLink(post, wait, tries, timer) {
        var n = 0, waiting = {};
        function heard(m) {
            if (!m || typeof m !== "object" || typeof m.n !== "number" || !waiting[m.n]) return;
            var w = waiting[m.n];
            delete waiting[m.n];
            w(m);
        }
        function call(msg) {
            var id = ++n;
            return new Promise(function (resolve, reject) {
                var left = tries, t = null;
                waiting[id] = function (m) { timer.clear(t); resolve(m); };
                (function send() {
                    if (!waiting[id]) return;
                    if (left-- <= 0) { delete waiting[id]; reject(migrateFail("timeout")); return; }
                    var copy = {};
                    for (var k in msg) copy[k] = msg[k];
                    copy.n = id;
                    try { post(copy); } catch (e) { /* asked again below */ }
                    t = timer.set(send, wait);
                })();
            });
        }
        return { call: call, heard: heard };
    }
    // env: {indexedDB, locks, storage, now}
    function migrateSender(env) {
        var held = {}, keys = {};
        // A database that can't be listed or opened is reported (failed, listed: false), never left out quietly: the
        // receiver then doesn't call the move done.
        function inventory() {
            var listed = typeof env.indexedDB.databases === "function";
            var list = listed ? env.indexedDB.databases() : [];
            return Promise.resolve(list).then(function (dbs) {
                return Promise.all((dbs || []).filter(function (x) { return x && typeof x.name === "string" && x.name && x.name.length <= 200; }).map(function (info) {
                    return migrateOpen(env.indexedDB, info.name, null).then(function (d) {
                        if (!d) return null;
                        var names = Array.prototype.slice.call(d.objectStoreNames || []);
                        var meta = { name: info.name, version: d.version || info.version || 1, stores: [] };
                        if (!names.length) { d.close(); return meta; }
                        var tx = d.transaction(names, "readonly");
                        meta.stores = names.map(function (s) {
                            var o = tx.objectStore(s);
                            return { name: s, keyPath: o.keyPath === undefined ? null : o.keyPath, auto: o.autoIncrement === true,
                                indexes: Array.prototype.slice.call(o.indexNames || []).map(function (i) {
                                    var ix = o.index(i);
                                    return { name: i, keyPath: ix.keyPath, unique: ix.unique === true, multiEntry: ix.multiEntry === true };
                                }) };
                        });
                        return Promise.all(meta.stores.map(function (st) {
                            return migrateReq(tx.objectStore(st.name).getAllKeys()).then(function (ks) {
                                st.rows = ks.length;
                                if (migratePathStore(st.keyPath)) st.worlds = migrateLevelFolders(ks);
                            });
                        })).then(function () { d.close(); return meta; }, function (e) { d.close(); throw e; });
                    }).catch(function () { return { failed: info.name }; });
                }));
            }).then(function (metas) {
                var ls = {};
                try {
                    for (var i = 0; i < env.storage.length; i++) {
                        var k = env.storage.key(i);
                        if (migrateLsKey(k)) ls[k] = env.storage.getItem(k);
                    }
                } catch (e) { /* no localStorage: databases only */ }
                return { t: "inventory", dbs: metas.filter(function (m) { return m && !m.failed; }), ls: ls, listed: listed,
                    failed: metas.filter(function (m) { return m && m.failed; }).map(function (m) { return m.failed; }) };
            });
        }
        function open(db) {
            if (held[db]) return Promise.resolve({ t: "opened", db: db });
            if (!env.locks) return Promise.resolve({ t: "busy", db: db, why: "locks" });
            return new Promise(function (resolve) {
                Promise.resolve(env.locks.request("xl-db:" + db, { mode: "exclusive", ifAvailable: true }, function (lock) {
                    if (!lock) { resolve({ t: "busy", db: db }); return null; }
                    return new Promise(function (release) { held[db] = release; resolve({ t: "opened", db: db }); });
                })).catch(function () { resolve({ t: "busy", db: db }); });
            });
        }
        function close(db) {
            if (held[db]) { held[db](); delete held[db]; }
            Object.keys(keys).forEach(function (k) { if (k.indexOf(db + "\n") === 0) delete keys[k]; });
            return { t: "closed", db: db };
        }
        function batch(m) {
            if (!held[m.db]) return Promise.resolve({ t: "busy", db: m.db, why: "closed" });
            var id = m.db + "\n" + m.store + "\n" + (m.prefix || "");
            return migrateOpen(env.indexedDB, m.db, null).then(function (d) {
                if (!d) throw migrateFail("missing");
                var store = function () { return d.transaction(m.store, "readonly").objectStore(m.store); };
                var got = keys[id] ? Promise.resolve(keys[id]) : migrateReq(store().getAllKeys()).then(function (ks) {
                    if (typeof m.prefix === "string") ks = ks.filter(function (k) { var p = migratePath(k); return typeof p === "string" && p.indexOf(m.prefix) === 0; });
                    keys[id] = ks;
                    return ks;
                });
                return got.then(function (ks) {
                    var i = Math.max(0, Math.floor(Number(m.at) || 0)), max = Math.min(Math.max(65536, Number(m.max) || 0), 8388608), rows = [], bytes = 0, o = store();
                    function next() {
                        if (i >= ks.length || rows.length >= MIGRATE_ROWS || (rows.length && bytes >= max)) return Promise.resolve();
                        var k = ks[i];
                        return migrateReq(o.get(k)).then(function (v) {
                            i++;
                            if (v !== undefined) {
                                var size = migrateSize(v);
                                if (rows.length && bytes + size > max) { i--; bytes = max; return; }     // next batch
                                rows.push({ k: k, v: v });
                                bytes += size;
                            }
                            return next();
                        });
                    }
                    return next().then(function () {
                        d.close();
                        return { t: "batch", db: m.db, store: m.store, rows: rows, next: i, total: ks.length };
                    });
                }).catch(function (e) { d.close(); throw e; });
            });
        }
        function done() {
            try { env.storage.setItem("xl-migrated", String(env.now())); } catch (e) { /* the notice may show again */ }
            Object.keys(held).forEach(close);
            return Promise.resolve({ t: "ok" });
        }
        function handle(m) {
            if (!m || typeof m !== "object" || typeof m.t !== "string" || typeof m.n !== "number") return Promise.resolve(null);
            if (m.t !== "inventory" && m.t !== "done" && (typeof m.db !== "string" || !m.db)) return Promise.resolve({ t: "error", code: "bad", n: m.n });
            var out = m.t === "inventory" ? inventory() : m.t === "open" ? open(m.db) : m.t === "close" ? Promise.resolve(close(m.db))
                : m.t === "batch" && typeof m.store === "string" ? batch(m) : m.t === "done" ? done() : Promise.resolve({ t: "error", code: "bad" });
            return out.then(function (r) { r.n = m.n; return r; }, function (e) { return { t: "error", code: (e && e.code) || "failed", n: m.n }; });
        }
        return { handle: handle, release: function () { Object.keys(held).forEach(close); } };
    }
    // Put one world in place (the Phase 0 restore rule): its files go to worlds/.xl-import-<id>/ first, batch by batch, then
    // ONE transaction checks the copy, deletes the world of that name, moves the copy into its place and lists it. A crash
    // leaves the old world or the new one, never half; a failure clears the copy. feed(at) -> {rows: [{path (inside the
    // world), data}], next, total}. The caller holds the Web Lock "xl-db:<database>".
    function migratePlace(env, d, store, arrayKeys, folder, feed) {
        var temp = "worlds/.xl-import-" + env.now().toString(36) + Math.random().toString(36).slice(2, 8) + "/", live = "worlds/" + folder + "/", count = 0;
        function loop(at) {
            return feed(at).then(function (b) {
                var tx = d.transaction(store, "readwrite"), o = tx.objectStore(store), finished = migrateDone(tx);
                b.rows.forEach(function (r) { o.put({ path: temp + r.path, data: r.data }); count++; });
                return finished.then(function () { return b.next < b.total ? loop(b.next) : null; });
            });
        }
        return loop(0).then(function () {
            var tx = d.transaction(store, "readwrite"), o = tx.objectStore(store), finished = migrateDone(tx);
            migrateReq(o.getAll(migrateRange(env, arrayKeys, temp))).then(function (rows) {
                if (rows.length !== count || !rows.some(function (r) { return r.path === temp + "level.dat"; })) throw migrateFail("damaged");
                o.delete(migrateRange(env, arrayKeys, live));
                rows.forEach(function (r) {
                    var v = {};
                    for (var k in r) v[k] = r[k];
                    v.path = live + r.path.slice(temp.length);
                    o.put(v);
                });
                o.delete(migrateRange(env, arrayKeys, temp));
                return migrateReq(o.get(arrayKeys ? ["worlds_list.txt"] : "worlds_list.txt")).then(function (rec) {
                    var names = migrateLines(rec && rec.data);
                    if (names.indexOf(folder) < 0) {
                        names.push(folder);
                        o.put({ path: "worlds_list.txt", data: new TextEncoder().encode(names.join("\n")).buffer });
                    }
                });
            }).catch(function () { try { tx.abort(); } catch (e) { /* over already */ } });
            return finished;
        }).catch(function (e) {
            var tx = d.transaction(store, "readwrite");
            tx.objectStore(store).delete(migrateRange(env, arrayKeys, temp));
            return migrateDone(tx).catch(function () { /* the next try clears it */ }).then(function () { throw e; });
        });
    }
    // env: {indexedDB, IDBKeyRange, locks, storage, now, call, engine, progress(db, done, total)?, backup(db, folder)?}
    function migrateReceiver(env) {
        var max = migrateMax(env.engine);
        var out = { worlds: [], skipped: [], busy: [], here: [], failed: [], rows: 0, ls: 0, done: false };
        function ask(m) {
            return env.call(m).then(function (r) {
                if (!r || r.t === "error") throw migrateFail((r && r.code) || "failed");
                return r;
            });
        }
        function lockHere(db, work) {
            if (!env.locks) return Promise.reject(migrateFail("locks"));
            return Promise.resolve(env.locks.request("xl-db:" + db, { mode: "exclusive", ifAvailable: true }, function (lock) {
                if (!lock) throw migrateFail("open");
                return work();
            }));
        }
        function copyStore(d, meta, st, skip) {
            if (!d.objectStoreNames.contains(st.name)) { out.failed.push(meta.name + "/" + st.name); return Promise.resolve(); }
            var have = null, outOfLine = st.keyPath === null;
            function loop(at) {
                return ask({ t: "batch", db: meta.name, store: st.name, at: at, max: max }).then(function (b) {
                    if (b.t !== "batch" || !Array.isArray(b.rows)) throw migrateFail(b.t === "busy" ? "busy" : "failed");
                    var ready = have ? Promise.resolve() : migrateReq(d.transaction(st.name, "readonly").objectStore(st.name).getAllKeys()).then(function (ks) {
                        have = {};
                        ks.forEach(function (k) { have[JSON.stringify(k)] = true; });
                    });
                    return ready.then(function () {
                        var tx = d.transaction(st.name, "readwrite"), o = tx.objectStore(st.name), finished = migrateDone(tx);
                        b.rows.forEach(function (row) {
                            var f = migrateFolder(row.k), id = JSON.stringify(row.k);
                            if (f !== null && skip[f]) return;
                            if (have[id]) {
                                // both sites' world lists, in order, no doubles; anything else already here stays as it is
                                if (migratePath(row.k) === "worlds_list.txt" && row.v && row.v.data) {
                                    migrateReq(o.get(row.k)).then(function (cur) {
                                        var mine = migrateLines(cur && cur.data), theirs = migrateLines(row.v.data);
                                        var all = mine.concat(theirs.filter(function (x) { return mine.indexOf(x) < 0; }));
                                        if (all.length !== mine.length) o.put({ path: row.v.path, data: new TextEncoder().encode(all.join("\n")).buffer });
                                    });
                                }
                                return;
                            }
                            have[id] = true;
                            if (outOfLine) o.put(row.v, row.k);
                            else o.put(row.v);
                            out.rows++;
                        });
                        return finished;
                    }).then(function () {
                        if (env.progress) env.progress(meta.name, b.next, b.total);
                        return b.next < b.total ? loop(b.next) : null;
                    });
                });
            }
            return loop(0);
        }
        // Worlds being moved, kept here ("xl-moving": {db: [folders]}) until their database is copied in full: a move cut
        // off part way (a closed tab, a timeout, a full disk) leaves a world with its level.dat but not all its files,
        // and the next run finishes it instead of taking it for a world that was already here.
        function movingNow() {
            try { var m = JSON.parse(env.storage.getItem("xl-moving")); if (m && typeof m === "object" && !Array.isArray(m)) return m; } catch (e) { /* none */ }
            return {};
        }
        function movingSet(db, folders) {
            var m = movingNow();
            if (folders.length) m[db] = folders; else delete m[db];
            try {
                if (Object.keys(m).length) env.storage.setItem("xl-moving", JSON.stringify(m));
                else env.storage.removeItem("xl-moving");
            } catch (e) { /* no localStorage here: moved as before, without the resume marker */ }
        }
        function copyDb(meta) {
            return migrateTarget(env.indexedDB, meta).then(function (d) {
                if (!d) { out.failed.push(meta.name); return; }
                var skip = {}, moving = [], unfinished = movingNow()[meta.name] || [];
                return Promise.all(meta.stores.map(function (st) {
                    if (!st.worlds || !st.worlds.length || !d.objectStoreNames.contains(st.name)) return null;
                    return migrateReq(d.transaction(st.name, "readonly").objectStore(st.name).getAllKeys()).then(function (ks) {
                        var here = migrateLevelFolders(ks);
                        st.worlds.forEach(function (f) {
                            if (here.indexOf(f) >= 0 && unfinished.indexOf(f) < 0) { skip[f] = true; out.skipped.push({ db: meta.name, store: st.name, folder: f }); }
                            else if (!moving.some(function (w) { return w.folder === f; })) moving.push({ db: meta.name, folder: f });
                        });
                    });
                })).then(function () {
                    return lockHere(meta.name, function () {
                        return ask({ t: "open", db: meta.name }).then(function (r) {
                            if (r.t !== "opened") { out.busy.push(meta.name); return; }
                            movingSet(meta.name, moving.map(function (w) { return w.folder; }));
                            var stores = meta.stores.reduce(function (p, st) { return p.then(function () { return copyStore(d, meta, st, skip); }); }, Promise.resolve());
                            return stores.then(function () {
                                movingSet(meta.name, []);
                                out.worlds = out.worlds.concat(moving);
                                return ask({ t: "close", db: meta.name });
                            }, function (e) {
                                return ask({ t: "close", db: meta.name }).catch(function () { /* it lets go when the page goes */ }).then(function () { throw e; });
                            });
                        });
                    }).catch(function (e) {
                        if (e && e.code === "open") out.here.push(meta.name);
                        else if (e && e.code === "busy") out.busy.push(meta.name);
                        else throw e;
                    });
                }).then(function () { d.close(); }, function (e) { d.close(); throw e; });
            });
        }
        function okMeta(m) {
            return m && typeof m.name === "string" && m.name && m.name.length <= 200 && Number.isInteger(m.version) && m.version >= 1 &&
                Array.isArray(m.stores) && m.stores.every(function (s) {
                    return s && typeof s.name === "string" && s.name && (s.keyPath === null || typeof s.keyPath === "string" ||
                        (Array.isArray(s.keyPath) && s.keyPath.every(function (p) { return typeof p === "string"; })));
                });
        }
        function run() {
            return ask({ t: "inventory" }).then(function (inv) {
                if (inv.t !== "inventory" || !Array.isArray(inv.dbs)) throw migrateFail("failed");
                // the games' localStorage keys, only where this site has none yet (what was set here already wins)
                var ls = inv.ls && typeof inv.ls === "object" ? inv.ls : {};
                Object.keys(ls).forEach(function (k) {
                    if (!migrateLsKey(k) || typeof ls[k] !== "string") return;
                    try {
                        if (env.storage.getItem(k) === null) { env.storage.setItem(k, ls[k]); out.ls++; }
                    } catch (e) { out.failed.push("localStorage"); }
                });
                if (inv.listed === false) out.failed.push("the list of saved data");
                (Array.isArray(inv.failed) ? inv.failed : []).forEach(function (n) {
                    if (typeof n === "string" && n && n.length <= 200) out.failed.push(n);
                });
                return inv.dbs.filter(okMeta).reduce(function (p, meta) { return p.then(function () { return copyDb(meta); }); }, Promise.resolve());
            }).then(function () {
                if (out.busy.length || out.here.length || out.failed.length) return out;
                try { env.storage.setItem("xl-migrated", String(env.now())); } catch (e) { /* asked again next time */ }
                return ask({ t: "done" }).catch(function () { /* the launcher's notice may show again */ }).then(function () { out.done = true; return out; });
            });
        }
        // A world that was here already, replaced by the launcher's copy (a backup of this one first)
        function replace(w) {
            var live = "worlds/" + w.folder + "/";
            return lockHere(w.db, function () {
                return Promise.resolve(env.backup ? env.backup(w.db, w.folder) : null).catch(function (e) {
                    if (!e || e.code !== "missing") throw e;
                }).then(function () { return migrateOpen(env.indexedDB, w.db, null); }).then(function (d) {
                    if (!d) throw migrateFail("missing");
                    return ask({ t: "open", db: w.db }).then(function (r) {
                        if (r.t !== "opened") throw migrateFail("busy");
                        var arrayKeys = true;
                        return migratePlace(env, d, w.store, arrayKeys, w.folder, function (at) {
                            return ask({ t: "batch", db: w.db, store: w.store, at: at, max: max, prefix: live }).then(function (b) {
                                if (b.t !== "batch") throw migrateFail("failed");
                                if (b.rows.length) arrayKeys = Array.isArray(b.rows[0].k);
                                return { next: b.next, total: b.total, rows: b.rows.filter(function (x) {
                                    return x.v && typeof migratePath(x.k) === "string" && migratePath(x.k).indexOf(live) === 0;
                                }).map(function (x) { return { path: migratePath(x.k).slice(live.length), data: x.v.data }; }) };
                            });
                        }).then(function () {
                            d.close();
                            return ask({ t: "close", db: w.db }).catch(function () { /* see copyDb */ });
                        }, function (e) {
                            d.close();
                            return ask({ t: "close", db: w.db }).catch(function () { /* see copyDb */ }).then(function () { throw e; });
                        });
                    });
                });
            });
        }
        return { run: run, replace: replace, result: out };
    }
    // A world as one file (".xlworld", K7 option 1): "XLWORLD1", the manifest's length (4 bytes, big-endian), the manifest
    // (JSON {v: 1, db, folder, name, mc, stamp, files: [[path, bytes], ...]}), then each file's bytes in that order.
    var WORLD_MAGIC = "XLWORLD1", WORLD_MAX = 536870912;
    function worldFilePack(meta, rows) {
        var head = new TextEncoder().encode(JSON.stringify({ v: 1, db: String(meta.db), folder: String(meta.folder),
            name: String(meta.name || meta.folder).slice(0, 100), mc: String(meta.mc || "").slice(0, 20), stamp: Number(meta.stamp) || 0,
            files: rows.map(function (r) { return [r.path, r.data.byteLength]; }) }));
        var total = 12 + head.length;
        rows.forEach(function (r) { total += r.data.byteLength; });
        var out = new Uint8Array(total), at = 12 + head.length;
        for (var i = 0; i < 8; i++) out[i] = WORLD_MAGIC.charCodeAt(i);
        new DataView(out.buffer).setUint32(8, head.length);
        out.set(head, 12);
        rows.forEach(function (r) {
            out.set(r.data instanceof ArrayBuffer ? new Uint8Array(r.data) : new Uint8Array(r.data.buffer, r.data.byteOffset, r.data.byteLength), at);
            at += r.data.byteLength;
        });
        return out;
    }
    // A world file read back and checked, or null: x18 is the start every game database name has (WORLDS_X18)
    function worldFileRead(bytes, x18) {
        if (!(bytes instanceof Uint8Array) || bytes.length < 12 || bytes.length > WORLD_MAX) return null;
        for (var i = 0; i < 8; i++) if (bytes[i] !== WORLD_MAGIC.charCodeAt(i)) return null;
        var len = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(8);
        if (len < 2 || len > 8388608 || 12 + len > bytes.length) return null;
        var meta;
        try { meta = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(12, 12 + len))); } catch (e) { return null; }
        if (!meta || meta.v !== 1 || typeof meta.db !== "string" || meta.db.indexOf(x18) !== 0 || !/^[A-Za-z0-9_.-]{1,64}$/.test(meta.db.slice(x18.length))) return null;
        if (typeof meta.folder !== "string" || !/^[^\/\\\u0000-\u001f]{1,200}$/.test(meta.folder) || meta.folder.indexOf(".xl-") === 0 || meta.folder === "." || meta.folder === "..") return null;
        if (!Array.isArray(meta.files) || !meta.files.length || meta.files.length > 200000) return null;
        var at = 12 + len, seen = {}, rows = [], level = false;
        for (var j = 0; j < meta.files.length; j++) {
            var f = meta.files[j];
            if (!Array.isArray(f) || f.length !== 2 || typeof f[0] !== "string" || !Number.isInteger(f[1]) || f[1] < 0) return null;
            var p = f[0];
            if (!p || p.length > 500 || p.charAt(0) === "/" || p.indexOf("\\") >= 0 || /[\u0000-\u001f]/.test(p) || seen[p] ||
                p.split("/").some(function (s) { return s === "" || s === "." || s === ".."; })) return null;
            seen[p] = true;
            if (p === "level.dat") level = true;
            if (at + f[1] > bytes.length) return null;
            rows.push({ path: p, data: bytes.slice(at, at + f[1]).buffer });
            at += f[1];
        }
        if (at !== bytes.length || !level) return null;
        return { meta: { db: meta.db, folder: meta.folder, name: typeof meta.name === "string" ? meta.name.slice(0, 100) : meta.folder,
            mc: typeof meta.mc === "string" ? meta.mc.slice(0, 20) : "", stamp: Number.isInteger(meta.stamp) ? meta.stamp : 0 }, rows: rows };
    }
    // migrate:end

    // epk:start (test/runtime-epk.test.mjs runs these)
    // EaglercraftX's own world file (".epk": what Singleplayer › Export World writes in its 1.8 builds and Import World reads),
    // checked against lax1dude's EPKCompiler / EPKDecompiler / WorldConverterEPK and the real 1.8 build (2026-12-06):
    // "EAGPKG$$", the version ("ver2.0", one length byte first), the file name (one length byte), a comment (two length
    // bytes), the time (8 bytes), how many records follow (4 bytes, big-endian) and the compression ('0' none, which the
    // game writes, 'G' gzip, 'Z' zlib). Then the records: HEAD <name> <length> <data> ">" (file-type "epk/world188",
    // world-name, world-owner), FILE <name> <length = data + 5> <CRC-32> <data> ":>" (a path inside the world folder), and
    // "END$"; ":::YEE:>" closes the file. Only 1.8-era worlds ("epk/world188"): a 1.5.2 world (epk/world152) needs the
    // game's own conversion, so it's refused. Record names are read byte by byte as the game reads them.
    // Eaglercraft 1.12 (PeytonPlayz585) writes the same file with "epk/world1122", and its Import World takes world188 and
    // world1122 (checked in its classes.js, 2026-12-07); 1.8's takes only world188 (and converts world152). The testing site's
    // worlds page passes its own list of types (EPK_TYPES_ALL) and gets the type back; everything else stays 1.8 only.
    var EPK_MAGIC = "EAGPKG$$", EPK_EOF = ":::YEE:>", EPK_TYPE = "epk/world188", EPK_FILES = 200000;
    var EPK_TYPE_112 = "epk/world1122", EPK_TYPE_152 = "epk/world152", EPK_TYPES_ALL = [EPK_TYPE, EPK_TYPE_112, EPK_TYPE_152];
    var epkTable = null;
    function epkCrc(b) {
        if (!epkTable) {
            epkTable = new Int32Array(256);
            for (var n = 0; n < 256; n++) {
                var c = n;
                for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1;
                epkTable[n] = c;
            }
        }
        var crc = -1;
        for (var i = 0; i < b.length; i++) crc = epkTable[(crc ^ b[i]) & 255] ^ (crc >>> 8);
        return (crc ^ -1) | 0;
    }
    // A path inside a world folder that the game (and every other site) reads the same: printable ASCII, no drive, no
    // backslash, no empty, "." or ".." part, not the runtime's own ".xl-" folders
    function epkPathOk(p) {
        return typeof p === "string" && p.length > 0 && p.length <= 255 && /^[\x20-\x7e]+$/.test(p) && !/[\\:*?"<>|]/.test(p) &&
            p.charAt(0) !== "/" && !p.split("/").some(function (s) { return s === "" || s === "." || s === ".." || s.trim() !== s; });
    }
    // The folder an imported world gets, from its name (the game's own rule: \ . / and " become _), never empty
    function epkFolder(name) {
        var f = String(name || "").replace(/[\\.\/"]/g, "_").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 100);
        return f || "World";
    }
    // A world as an .epk, the way the game's Export World writes it. name: the world's folder; rows: [{path, data}];
    // now: ms; type: the file-type (EPK_TYPE unless given). Throws (code "epkname") when a path can't go in an .epk.
    function epkPack(name, rows, now, type) {
        var enc = new TextEncoder(), parts = [], count = 0, total = 0;
        function put(b) { parts.push(b); total += b.length; }
        function ascii(s) { var o = new Uint8Array(s.length); for (var i = 0; i < s.length; i++) o[i] = s.charCodeAt(i) & 255; return o; }
        function u32(v) { return Uint8Array.of((v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255); }
        function head(key, data) { put(ascii("HEAD")); put(Uint8Array.of(key.length)); put(ascii(key)); put(u32(data.length)); put(data); put(ascii(">")); count++; }
        name = String(name || "World");
        var file = enc.encode(name + ".epk");
        if (file.length > 255) file = ascii("world.epk");
        var comment = enc.encode("\n\n #  Eagler EPK v2.0 UNKNOWN\n #  export: on " + new Date(now).toISOString().slice(0, 10) + "\n\n #  world name: " + name + "\n\n");
        put(ascii(EPK_MAGIC));
        put(Uint8Array.of(6)); put(ascii("ver2.0"));
        put(Uint8Array.of(file.length)); put(file);
        put(Uint8Array.of((comment.length >>> 8) & 255, comment.length & 255)); put(comment);
        put(u32(Math.floor(now / 4294967296))); put(u32(now >>> 0));
        var countAt = parts.length;
        put(u32(0));
        put(ascii("0"));
        head("file-type", ascii(type || EPK_TYPE));
        head("world-name", enc.encode(name));
        head("world-owner", ascii("UNKNOWN"));
        rows.forEach(function (r) {
            if (!epkPathOk(r.path)) { var e = new Error("epkname"); e.code = "epkname"; throw e; }
            var data = r.data instanceof Uint8Array ? r.data : new Uint8Array(r.data);
            put(ascii("FILE")); put(Uint8Array.of(r.path.length)); put(ascii(r.path));
            put(u32(data.length + 5)); put(u32(epkCrc(data))); put(data); put(ascii(":>"));
            count++;
        });
        put(ascii("END$"));
        put(ascii(EPK_EOF));
        parts[countAt] = u32(count);
        var out = new Uint8Array(total), at = 0;
        parts.forEach(function (b) { out.set(b, at); at += b.length; });
        return out;
    }
    // gzip or zlib data unpacked, or null (damaged, more than max, or trailing bytes; no DecompressionStream here)
    function epkInflate(body, format, max) {
        if (typeof DecompressionStream === "undefined") return Promise.resolve(null);
        try {
            var reader = new Blob([body]).stream().pipeThrough(new DecompressionStream(format)).getReader(), chunks = [], size = 0;
            var next = function () {
                return reader.read().then(function (r) {
                    if (r.done) {
                        var out = new Uint8Array(size), at = 0;
                        chunks.forEach(function (c) { out.set(c, at); at += c.length; });
                        return out;
                    }
                    size += r.value.length;
                    if (size > max) { reader.cancel().catch(function () { /* stopped */ }); return null; }
                    chunks.push(r.value);
                    return next();
                });
            };
            return next().catch(function () { return null; });
        } catch (e) { return Promise.resolve(null); }
    }
    // The records of an .epk: {type (its file-type), heads: {name: bytes}, files: [{path, data}]}, or null. Strict: every
    // length inside the file, each FILE's CRC-32, the record count, END$ last and nothing after it.
    function epkRecords(b, num) {
        var p = 0, first = true, out = { type: null, heads: {}, files: [] };
        function take(n) { if (n < 0 || p + n > b.length) throw new Error("short"); var s = b.subarray(p, p + n); p += n; return s; }
        function latin(s) { var o = ""; for (var i = 0; i < s.length; i++) o += String.fromCharCode(s[i]); return o; }
        function u32() { var s = take(4); return ((s[0] << 24) | (s[1] << 16) | (s[2] << 8) | s[3]) >>> 0; }
        try {
            for (;;) {
                var type = latin(take(4));
                if (num === 0) return type === "END$" && p === b.length ? out : null;
                if (type !== "HEAD" && type !== "FILE") return null;
                var name = latin(take(take(1)[0])), len = u32(), data;
                if (type === "FILE") {
                    if (len < 5) return null;
                    var crc = u32() | 0;
                    data = take(len - 5);
                    if (epkCrc(data) !== crc || take(1)[0] !== 0x3a) return null;
                } else data = take(len);
                if (take(1)[0] !== 0x3e) return null;
                num--;
                if (first) {
                    if (type !== "HEAD" || name !== "file-type") return null;
                    out.type = latin(data);
                    first = false;
                } else if (type === "HEAD") out.heads[name] = data;
                else out.files.push({ path: name, data: data });
            }
        } catch (e) { return null; }
    }
    // A whole .epk file read and checked as a 1.8 world: {name, rows: [{path, data (ArrayBuffer)}], type}, or null.
    // types: the file-types taken (default: 1.8's only)
    function epkRead(bytes, max, types) {
        var b = bytes, p = 8, end;
        function byte() { if (p >= end) throw new Error("short"); return b[p++]; }
        try {
            if (!(b instanceof Uint8Array) || b.length < 32 || b.length > max) return Promise.resolve(null);
            end = b.length - 8;
            for (var i = 0; i < 8; i++) if (b[i] !== EPK_MAGIC.charCodeAt(i) || b[end + i] !== EPK_EOF.charCodeAt(i)) return Promise.resolve(null);
            var vl = byte(), ver = "";
            for (var j = 0; j < vl; j++) ver += String.fromCharCode(byte());
            if (ver.indexOf("ver2.") !== 0) return Promise.resolve(null);
            var fl = byte();      // (not p += byte(): that adds to p as it was before byte() moved it)
            p += fl;
            var cl = byte() << 8; cl |= byte();
            p += cl + 8;
            if (p + 5 > end) return Promise.resolve(null);
            var num = ((b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]) >>> 0, comp = b[p + 4];
            p += 5;
            if (num < 2 || num > EPK_FILES + 3) return Promise.resolve(null);
            var body = b.subarray(p, end);
            var plain = comp === 0x30 ? Promise.resolve(body) : comp === 0x47 ? epkInflate(body, "gzip", max) : comp === 0x5a ? epkInflate(body, "deflate", max) : null;
            if (!plain) return Promise.resolve(null);
            return plain.then(function (raw) {
                var r = raw ? epkRecords(raw, num) : null;
                if (!r || (types || [EPK_TYPE]).indexOf(r.type) < 0 || !r.files.length) return null;
                var seen = {}, level = false, rows = [];
                for (var k = 0; k < r.files.length; k++) {
                    var f = r.files[k];
                    if (!epkPathOk(f.path) || seen[f.path]) return null;
                    seen[f.path] = true;
                    if (f.path === "level.dat") level = true;
                    rows.push({ path: f.path, data: f.data.slice().buffer });
                }
                if (!level) return null;
                var name = r.heads["world-name"] ? new TextDecoder().decode(r.heads["world-name"]).replace(/[\u0000-\u001f\u007f]/g, "").slice(0, 100) : "";
                return { name: name, rows: rows, type: r.type };
            }, function () { return null; });
        } catch (e) { return Promise.resolve(null); }
    }
    // epk:end

    // ---------------------------------------------------------------- helpers
    function b64ToBytes(b64) {
        var bin = atob(b64), out = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }
    function bytesToB64(bytes) {
        var s = "";
        for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
        return btoa(s);
    }
    function deepMerge(target, extra) {
        for (var k in extra) {
            if (!Object.prototype.hasOwnProperty.call(extra, k)) continue;
            var v = extra[k];
            if (v && typeof v === "object" && !Array.isArray(v) && target[k] && typeof target[k] === "object") deepMerge(target[k], v);
            else target[k] = v;
        }
        return target;
    }
    function store(key, value) {
        try { localStorage.setItem(key, value); } catch (e) { /* storage blocked: hooks still work */ }
    }
    function stored(key) {
        try { return localStorage.getItem(key); } catch (e) { return null; }
    }

    // ---------------------------------------------------------------- a launch link that lost its #xl=
    // The launcher marks the links it gives a #xl= with ?xl=1 (the query survives a Cloudflare Access login; the
    // fragment doesn't). Marker but no #xl=: go back to the launcher once (?play=<path>), which opens the game in its frame
    // with a fresh #xl= (the player's name and skin, as a normal Play) made by its playFromAddress.
    // Only in a tab of its own (in the launcher's frame nothing gets lost), and once per tab and page, so never a loop.
    // The launcher is site.json's "launcher" (a play host, Phase 2), else the folder above PLAY_PATH (the play Worker serves
    // the clients at /play/ on the launcher's address). A tab that already has this page's launch (savedLaunch) stays.
    function runtimeSrc() {
        var script = document.currentScript, all = document.getElementsByTagName("script");
        if (script && script.src && /\/_runtime\/xl-runtime\.js$/.test(new URL(script.src).pathname)) return script.src;
        for (var i = 0; i < all.length; i++) {
            if (all[i].src && /\/_runtime\/xl-runtime\.js$/.test(new URL(all[i].src).pathname)) return all[i].src;
        }
        return null;
    }
    // The last launch this tab had on this page (J6): a reload, or back and then forward, has no #xl= any more (it's taken
    // out of the address), so the name and skin come from here instead of a trip to the launcher. Never a join.
    var SAVED_LAUNCH = "xl-launch";
    function savedLaunch() {
        try {
            var saved = JSON.parse(sessionStorage.getItem(SAVED_LAUNCH) || "null");
            return saved && saved.p === location.pathname && typeof saved.t === "string" && /^[A-Za-z0-9_-]{1,60000}$/.test(saved.t) ? saved.t : null;
        } catch (e) { return null; }
    }
    function lostLink() {
        if (PAGE || /[#&]xl=/.test(location.hash) || !/[?&]xl=1(&|$)/.test(location.search) || window.top !== window || savedLaunch()) return null;
        var src = runtimeSrc();
        if (!src) return null;
        var play = new URL("../../", src), launcher = new URL("../../../", src);
        if (play.origin !== location.origin || location.pathname.indexOf(play.pathname) !== 0) return null;
        var path = location.pathname.slice(play.pathname.length);
        if (!/^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*\.html$/.test(path) || path.split("/").indexOf("..") !== -1) return null;
        try {
            if (sessionStorage.getItem("xl-bounced") === path) return null;
            sessionStorage.setItem("xl-bounced", path);
        } catch (e) { return null; }     // no way to remember it: never risk a loop
        return { path: path, fallback: launcher.href, site: play.href + "site.json" };
    }
    try {
        var back = lostLink();
        if (back) {
            // The launcher's address: site.json "launcher" (a play host, Phase 2), else the folder above PLAY_PATH as before
            var bounced = false, bounce = function (base) {
                if (bounced) return;
                bounced = true;
                location.replace(base + "?play=" + encodeURIComponent(back.path));
            };
            setTimeout(function () { bounce(back.fallback); }, 3000);
            fetch(back.site, { credentials: "same-origin" }).then(function (res) { return res.ok ? res.json() : null; })
                .then(function (doc) { bounce((doc && playLauncher(doc.launcher)) || back.fallback); }, function () { bounce(back.fallback); });
            return;
        }
    } catch (e) { /* play on without the profile */ }

    // ---------------------------------------------------------------- what the launcher sent
    // Flags in #xl= can only turn things OFF: ga: 0 (no Google Analytics) and st: 0 (no usage stats) for this tab,
    // kept in sessionStorage so a reload stays off. Any other value is ignored, so a crafted link can never turn GA4
    // or stats on, or undo an "off" the player chose.
    var OFF_KEY = "xl-link-off", offNow = {};
    // The launcher's "xl-priv" cookie (Phase 2: written for the parent domain, so the play host sees it) works the same way:
    // off switches only, read each time, so turning stats off in the launcher reaches a game that is already open.
    function linkOff(what) {
        if (offNow[what]) return true;
        try { if (playPrivOff(document.cookie)[what]) return true; } catch (e) { /* no cookies here */ }
        try { return (sessionStorage.getItem(OFF_KEY) || "").split(",").indexOf(what) !== -1; } catch (e) { return false; }
    }
    // GA4 allowed here: the launcher said so in this address's storage ("xl-ga" = "on": the launcher's own address and own
    // domains) or, on the play host, in its "xl-priv" cookie (ga1); never when anything says off
    function gaAllowed() {
        if (linkOff("ga")) return false;
        try { if (localStorage.getItem("xl-ga") === "on") return true; } catch (e) { /* no storage */ }
        try { var c = playPrivOff(document.cookie); return Boolean(c.gaOn && !c.ga); } catch (e) { return false; }
    }
    var rawToken = null;
    XL.launch = PAGE ? null : (function () {
        var match = /[#&]xl=([A-Za-z0-9_-]{1,60000})/.exec(location.hash);
        var again = !match && window.top === window ? savedLaunch() : null;     // a reload or back/forward in this tab
        if (!match && !again) return null;
        rawToken = match ? match[1] : again;
        if (match) {
            // Hide it from the address bar (and from anything the page reads later)
            try { history.replaceState(history.state, "", location.pathname + location.search); } catch (e) { /* ignore */ }
            try { sessionStorage.setItem(SAVED_LAUNCH, JSON.stringify({ p: location.pathname, t: rawToken })); } catch (e) { /* this load only */ }
        }
        try {
            var data = JSON.parse(new TextDecoder().decode(b64ToBytes(rawToken.replace(/-/g, "+").replace(/_/g, "/"))));
            if (!data || data.v !== 1) return null;
            var off = ["ga", "st"].filter(function (k) { return data[k] === 0; });
            if (off.length) {
                off.forEach(function (k) { offNow[k] = true; });
                try {
                    var kept = (sessionStorage.getItem(OFF_KEY) || "").split(",").filter(function (k) { return k === "ga" || k === "st"; });
                    sessionStorage.setItem(OFF_KEY, kept.concat(off.filter(function (k) { return kept.indexOf(k) === -1; })).join(","));
                } catch (e) { /* off for this page only */ }
            }
            var launch = { profile: null, alt: null };
            var name = typeof data.name === "string" ? data.name.replace(/[^A-Za-z0-9_]/g, "").slice(0, 16) : "";
            if (name) {
                var skin = data.skin || {}, profile = { name: name, preset: 0, argb: null, model: 0 };
                if (typeof skin.argb === "string") {
                    var argb = b64ToBytes(skin.argb);
                    if (argb.length === 16384) {
                        profile.argb = argb;
                        profile.model = skin.model === 1 ? 1 : 0;
                    }
                } else if (Number.isInteger(skin.preset) && skin.preset >= 0 && skin.preset <= 18) {
                    profile.preset = skin.preset;    // presets 0-18 are numbered the same in 1.8 and 1.5.2
                }
                launch.profile = profile;
            }
            // only a relative path to another build of this client; never another site
            if (typeof data.alt === "string" && /^[A-Za-z0-9_.\/-]{1,200}$/.test(data.alt) && data.alt.indexOf("//") === -1) {
                launch.alt = data.alt;
            }
            // a graphics preset the player picked in the launcher (graphics module): applied once per id
            if (data.gfx && typeof data.gfx === "object" && /^(low|medium|high|reset)$/.test(data.gfx.p) &&
                typeof data.gfx.id === "string" && /^[A-Za-z0-9]{6,24}$/.test(data.gfx.id)) {
                launch.gfx = { p: data.gfx.p, id: data.gfx.id };
            }
            var extra = playLinkFields(data);
            if (again) { delete extra.join; delete extra.ja; }      // a reload never joins a server by itself
            for (var k in extra) launch[k] = extra[k];
            return launch;
        } catch (e) {
            return null;
        }
    })();
    // The game shortcuts: from the launch link (kept here as "xl-keys-game", the default ones as none), or for a game
    // opened directly, as last kept
    var GAME_KEYS = (function () {
        var raw = null;
        try {
            if (XL.launch) {
                raw = XL.launch.k || null;
                if (raw) localStorage.setItem("xl-keys-game", raw);
                else localStorage.removeItem("xl-keys-game");
            } else if (!PAGE) raw = localStorage.getItem("xl-keys-game");
        } catch (e) { /* no storage: this load only */ }
        return gameKeysParse(raw);
    })();
    XL.keys = GAME_KEYS;

    // ---------------------------------------------------------------- texture packs (Preston, 2026-11-21)
    // The packs page (/play/packs, on the host the games run on) keeps packs in this origin's IndexedDB "xl-packs" and, per
    // version family, the chosen ones in order (top first) in localStorage "xl-packs-on:<family>". The packs module puts
    // the chosen packs of this build's family into the game's own storage before it boots.
    // packs-kit:start (test/runtime-packs.test.mjs runs these)
    var PACK_FAMILIES = [
        { id: "1.8", label: "1.8", versions: ["1.8.9", "1.8.8", "1.8"] },
        { id: "1.12", label: "1.12", versions: ["1.12.2", "1.12.1", "1.12"] },
        { id: "1.5", label: "1.5.2", versions: ["1.5.2"] },
        { id: "1.21", label: "1.21", versions: ["1.21.11", "1.21.10", "1.21.8", "1.21.5", "1.21.4", "1.21.1", "1.21"] },
        { id: "26", label: "26", versions: ["26.3", "26.2", "26.1"] }
    ];
    var PACK_MAX_BYTES = 104857600;     // 100 MB a pack
    // The family a pack is made for, from its pack.mcmeta pack_format (or a 1.5-era pack.txt), else null (unknown)
    function packFamilyOf(format, hasPackTxt) {
        if (format === undefined || format === null) return hasPackTxt ? "1.5" : null;
        if (!Number.isInteger(format)) return null;
        if (format === 1) return "1.8";
        if (format === 2 || format === 3) return "1.12";
        if (format >= 32 && format <= 80) return "1.21";     // 1.20.5 (32) to 1.21.11 (75)
        if (format > 80) return "26";                          // 26.x (88 in 26.2)
        return null;
    }
    // The family of a game build, from its Minecraft version (__xlBuild.mc), else null
    function packFamilyOfMc(mc) {
        var m = /^(\d+)\.(\d+)/.exec(String(mc || ""));
        if (!m) return null;
        if (m[1] !== "1") return Number(m[1]) >= 26 ? "26" : null;
        var minor = Number(m[2]);
        return minor === 8 ? "1.8" : minor === 12 ? "1.12" : minor === 5 ? "1.5" : minor === 21 ? "1.21" : null;
    }
    // A zip's entries from its central directory (no zip64): [{name, method, csize, usize, loc}]
    function zipEntries(u8) {
        var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength), n = u8.length, eocd = -1;
        for (var i = n - 22; i >= Math.max(0, n - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
        if (eocd < 0) throw packFail("zip");
        var count = dv.getUint16(eocd + 10, true), off = dv.getUint32(eocd + 16, true), out = [];
        if (count === 0xffff || off === 0xffffffff || count > 65000) throw packFail("zip");
        var dec = new TextDecoder();
        for (var k = 0; k < count; k++) {
            if (off + 46 > n || dv.getUint32(off, true) !== 0x02014b50) throw packFail("zip");
            var nlen = dv.getUint16(off + 28, true), xlen = dv.getUint16(off + 30, true), clen = dv.getUint16(off + 32, true);
            out.push({ name: dec.decode(u8.subarray(off + 46, off + 46 + nlen)), method: dv.getUint16(off + 10, true),
                csize: dv.getUint32(off + 20, true), usize: dv.getUint32(off + 24, true), loc: dv.getUint32(off + 42, true) });
            off += 46 + nlen + xlen + clen;
        }
        return out;
    }
    function zipRead(u8, e) {
        var dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
        if (e.loc + 30 > u8.length || dv.getUint32(e.loc, true) !== 0x04034b50) return Promise.reject(packFail("zip"));
        var start = e.loc + 30 + dv.getUint16(e.loc + 26, true) + dv.getUint16(e.loc + 28, true), data = u8.subarray(start, start + e.csize);
        if (e.method === 0) return Promise.resolve(data.slice());
        if (e.method !== 8 || typeof DecompressionStream !== "function") return Promise.reject(packFail("zip"));
        return new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()
            .then(function (b) { return new Uint8Array(b); });
    }
    function packFail(code) { var e = new Error(code); e.code = code; return e; }
    // A pack zipped with a folder around it: the folder that holds pack.mcmeta (or pack.txt) is its root
    function packRoot(entries) {
        var best = null;
        entries.forEach(function (e) {
            var m = /^(.*?)(pack\.mcmeta|pack\.txt)$/.exec(e.name);
            if (m && m[1].split("/").length <= 2 && (best === null || m[1].length < best.length)) best = m[1];
        });
        return best;
    }
    // Text of a pack.mcmeta description: a string, or a text component (object or list)
    function packText(d) {
        if (typeof d === "string") return d;
        if (Array.isArray(d)) return d.map(packText).join("");
        if (d && typeof d === "object") return (typeof d.text === "string" ? d.text : "") + (Array.isArray(d.extra) ? d.extra.map(packText).join("") : "");
        return "";
    }
    // {root, format, family, description, icon (data: URL or "")} of a pack zip; throws {code} when it isn't one
    function packInfo(u8) {
        var entries, root;
        try { entries = zipEntries(u8); root = packRoot(entries); } catch (e) { return Promise.reject(e); }
        if (root === null) return Promise.reject(packFail("notpack"));
        var by = {};
        entries.forEach(function (e) { by[e.name] = e; });
        var meta = by[root + "pack.mcmeta"], txt = by[root + "pack.txt"], png = by[root + "pack.png"];
        return Promise.all([meta ? zipRead(u8, meta) : null, txt ? zipRead(u8, txt) : null, png && png.usize <= 262144 ? zipRead(u8, png) : null]).then(function (r) {
            var format = null, description = "";
            if (r[0]) {
                var j = null;
                try { j = JSON.parse(new TextDecoder().decode(r[0]).replace(/^\ufeff/, "")); } catch (e) { /* unreadable: unknown format */ }
                if (j && j.pack) { format = Number.isInteger(j.pack.pack_format) ? j.pack.pack_format : null; description = packText(j.pack.description); }
            } else if (r[1]) description = new TextDecoder().decode(r[1]).split("\n")[0];
            var icon = "";
            if (r[2]) {
                var s = "";
                for (var i = 0; i < r[2].length; i++) s += String.fromCharCode(r[2][i]);
                if (r[2][0] === 0x89 && r[2][1] === 0x50) icon = "data:image/png;base64," + btoa(s);
            }
            return { root: root, format: format, family: packFamilyOf(format, !!txt && !meta), description: description.replace(/\u00a7./g, "").slice(0, 200), icon: icon };
        });
    }
    // A top-level string tag in a root NBT compound (1.5.2's settings, "skin"), set to value: {bytes, old} (old: its previous
    // string or null). Only that tag changes; every other tag is copied byte for byte. null bytes start a new compound.
    function nbtSetString(b, key, value) {
        var enc = new TextEncoder();
        function str16(s) { var u = enc.encode(s); return [u.length >> 8, u.length & 255].concat(Array.prototype.slice.call(u)); }
        var head, entries = [], old = null;
        if (!b || !b.length) head = [10, 0, 0];
        else {
            var p = 0;
            var need = function (n) { if (p + n > b.length) throw packFail("nbt"); };
            var u16 = function () { need(2); var v = (b[p] << 8) | b[p + 1]; p += 2; return v; };
            var i32 = function () { need(4); var v = (b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]; p += 4; if (v < 0) throw packFail("nbt"); return v; };
            var skip = function (type, depth) {
                if (depth > 32) throw packFail("nbt");
                var n;
                if (type === 1) { need(1); p += 1; } else if (type === 2) { need(2); p += 2; } else if (type === 3 || type === 5) { need(4); p += 4; }
                else if (type === 4 || type === 6) { need(8); p += 8; } else if (type === 7) { n = i32(); need(n); p += n; }
                else if (type === 8) { n = u16(); need(n); p += n; } else if (type === 11) { n = i32(); need(n * 4); p += n * 4; }
                else if (type === 12) { n = i32(); need(n * 8); p += n * 8; }
                else if (type === 9) { need(1); var tt = b[p++]; n = i32(); for (var i = 0; i < n; i++) skip(tt, depth + 1); }
                else if (type === 10) { for (;;) { need(1); var k = b[p++]; if (k === 0) break; var kl = u16(); need(kl); p += kl; skip(k, depth + 1); } }
                else throw packFail("nbt");
            };
            need(1);
            if (b[p++] !== 10) throw packFail("nbt");
            var rl = u16();
            need(rl);
            p += rl;
            head = Array.prototype.slice.call(b.subarray(0, p));
            for (;;) {
                need(1);
                var start = p, type = b[p++];
                if (type === 0) break;
                var nl = u16(); need(nl);
                var name = new TextDecoder().decode(b.subarray(p, p + nl)); p += nl;
                var valAt = p;
                skip(type, 0);
                if (name === key && type === 8) { old = new TextDecoder().decode(b.subarray(valAt + 2, p)); continue; }
                if (name === key) continue;
                entries.push(Array.prototype.slice.call(b.subarray(start, p)));
            }
        }
        var out = head.slice();
        entries.forEach(function (e) { out = out.concat(e); });
        out = out.concat([8], str16(key), str16(value), [0]);
        return { bytes: new Uint8Array(out), old: old };
    }
    // Does a pack.mcmeta (text) say it works with resource format `game`? pack_format, or min_format/max_format, or
    // supported_formats (a number, [min, max] or {min_inclusive, max_inclusive}). Unreadable: false.
    function packFits(metaText, game) {
        var j = null;
        try { j = JSON.parse(String(metaText || "").replace(/^\ufeff/, "")); } catch (e) { return false; }
        var p = j && j.pack;
        if (!p || typeof p !== "object") return false;
        var num = function (v) { return Array.isArray(v) ? v[0] : v; };
        var lo = num(p.min_format), hi = num(p.max_format), sf = p.supported_formats;
        if (Number.isInteger(lo) && Number.isInteger(hi)) return game >= lo && game <= hi;
        if (Number.isInteger(sf)) return sf === game;
        if (Array.isArray(sf) && sf.length === 2) return game >= sf[0] && game <= sf[1];
        if (sf && typeof sf === "object" && Number.isInteger(sf.min_inclusive) && Number.isInteger(sf.max_inclusive)) return game >= sf.min_inclusive && game <= sf.max_inclusive;
        // formats above 64 must say min_format and max_format, or the game reads the pack as unknown (and won't take it)
        return p.pack_format === game && game <= 64;
    }
    // packs-kit:end
    // The packs database and the chosen lists (same on the packs page and the game pages of one origin)
    // A page may wrap indexedDB.open to rename every database (26.3-JM adds "joey-forest-v1/"). The packs database is
    // shared with the packs page, so it's opened with the browser's own open, taken from a blank frame when it's wrapped.
    var idbOpen = null;
    function nativeOpen() {
        if (idbOpen) return idbOpen;
        var f = IDBFactory.prototype.open;
        idbOpen = f;
        if (/\{\s*\[native code\]\s*\}\s*$/.test(Function.prototype.toString.call(f))) return f;
        try {
            var fr = document.createElement("iframe");
            fr.style.display = "none";
            document.documentElement.appendChild(fr);
            idbOpen = fr.contentWindow.IDBFactory.prototype.open;
            fr.remove();
        } catch (e) { idbOpen = f; }
        return idbOpen;
    }
    function packsDb() {
        return new Promise(function (resolve, reject) {
            var r = nativeOpen().call(indexedDB, "xl-packs", 1);
            r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains("packs")) r.result.createObjectStore("packs", { keyPath: "id" }); };
            r.onsuccess = function () { resolve(r.result); };
            r.onerror = function () { reject(r.error); };
        });
    }
    function packsTx(mode, fn) {
        return packsDb().then(function (db) {
            return new Promise(function (resolve, reject) {
                var tx = db.transaction("packs", mode), out;
                out = fn(tx.objectStore("packs"));
                tx.oncomplete = function () { db.close(); resolve(out && out.result !== undefined ? out.result : out); };
                tx.onerror = tx.onabort = function () { db.close(); reject(tx.error && tx.error.name === "QuotaExceededError" ? packFail("space") : packFail("db")); };
            });
        });
    }
    // One read-modify-write of a game's settings key at a time (the graphics preset and the packs both edit "<ns>.g" with
    // waits in between): a Web Lock per key, so neither can undo the other. Without Web Locks: straight through.
    function gLocked(key, fn) {
        if (!navigator.locks || typeof navigator.locks.request !== "function") return Promise.resolve().then(fn);
        return Promise.resolve(navigator.locks.request("xl-g:" + key, function () { return fn(); }));
    }
    function packsChosen(family) {
        try { var v = JSON.parse(localStorage.getItem("xl-packs-on:" + family)); return Array.isArray(v) ? v.filter(function (x) { return typeof x === "string"; }).slice(0, 30) : []; }
        catch (e) { return []; }
    }

    // ---------------------------------------------------------------- hooks (1.8 family)
    // A module adds a hook with addHook(name, fn). For localStorageLoaded, fn returns a value or
    // undefined to let the next one answer. Hooks already in the options object keep working.
    var HOOK_NAMES = ["localStorageLoaded", "localStorageSaved", "screenChanged", "crashReportShow"];
    var hookFns = { localStorageLoaded: [], localStorageSaved: [], screenChanged: [], crashReportShow: [] };
    function addHook(name, fn) { hookFns[name].push(fn); }

    // The hooks go on as a NON-enumerable property: the game reads opts.hooks directly, but WASM
    // builds copy the options (Object.entries) and later clone them for the singleplayer worker,
    // and a function there fails with DataCloneError (seen on u53 WASM). Copies made by the game
    // are set up again when they reach the game (loader context), from the same hook lists.
    function installHooks(opts) {
        var used = HOOK_NAMES.some(function (n) { return hookFns[n].length; });
        if (!used) return;
        var existing = opts.hooks && typeof opts.hooks === "object" ? opts.hooks : {};
        var hooks = {};
        for (var key in existing) hooks[key] = existing[key];
        try {
            Object.defineProperty(opts, "hooks", { value: hooks, enumerable: false, configurable: true, writable: true });
        } catch (e) { opts.hooks = hooks; }
        HOOK_NAMES.forEach(function (name) {
            var previous = typeof hooks[name] === "function" ? hooks[name] : null;
            var mine = hookFns[name];
            hooks[name] = function () {
                var args = arguments, result;
                for (var i = 0; i < mine.length; i++) {
                    try {
                        var r = mine[i].apply(this, args);
                        if (name === "localStorageLoaded" && r != null) return r;
                    } catch (e) { /* a module failing never breaks the game */ }
                }
                if (previous) {
                    try { result = previous.apply(this, args); } catch (e) { /* keep going */ }
                }
                return name === "localStorageLoaded" ? (result == null ? null : result) : result;
            };
        });
    }

    // ---------------------------------------------------------------- module wiring
    var x18Setup = [], legacySetup = [], beforeBoot = [];
    var ctx = {
        build: build, launch: XL.launch, rawToken: function () { return rawToken; }, linkOff: linkOff, page: PAGE,
        addHook: addHook, store: store, stored: stored, b64ToBytes: b64ToBytes, bytesToB64: bytesToB64, deepMerge: deepMerge,
        onX18: function (fn) { x18Setup.push(fn); },          // fn(opts) for each 1.8-family options object (may run more than once)
        onLegacy: function (fn) { legacySetup.push(fn); },    // fn(opts) right before a 1.5.2-family boot
        waitFor: function (promise) { beforeBoot.push(promise.catch(function () {})); }   // keep it short: the boot waits
    };

    function setupX18(opts) {
        if (!opts || typeof opts !== "object" || opts.__xlHooked) return opts;
        try { Object.defineProperty(opts, "__xlHooked", { value: true }); } catch (e) { opts.__xlHooked = true; }
        x18Setup.forEach(function (fn) { try { fn(opts); } catch (e) { /* skip that module */ } });
        installHooks(opts);
        return opts;
    }

    function boot(original) {
        return function () {
            var self = this, args = arguments;
            var go = function () { return original.apply(self, args); };
            var ready = Promise.all(beforeBoot);
            if (window.eaglercraftXOpts && typeof window.eaglercraftXOpts === "object") {
                ready.then(function () { setupX18(window.eaglercraftXOpts); }).then(go);
                return;
            }
            if (window.eaglercraftOpts && typeof window.eaglercraftOpts === "object") {
                ready.then(function () {
                    legacySetup.forEach(function (fn) { try { fn(window.eaglercraftOpts); } catch (e) { /* skip */ } });
                }).then(go);
                return;
            }
            return go();
        };
    }

    function hookIn() {
        // (a) main(): JS builds and folder WASM builds
        if (typeof window.main === "function") {
            window.main = boot(window.main);
        } else {
            var mainFn;
            try {
                Object.defineProperty(window, "main", {
                    configurable: true,
                    get: function () { return mainFn; },
                    set: function (f) { mainFn = typeof f === "function" ? boot(f) : f; }
                });
            } catch (e) { /* main can't be wrapped */ }
        }
        // (b) the WASM loader context: single-file WASM builds and newer bootstraps
        var wrapCtx = function (loaderCtx) {
            if (!loaderCtx || typeof loaderCtx.getEaglercraftXOpts !== "function" || loaderCtx.__xlWrapped) return loaderCtx;
            var original = loaderCtx.getEaglercraftXOpts;
            loaderCtx.getEaglercraftXOpts = function () { return setupX18(original.apply(loaderCtx, arguments)); };
            loaderCtx.__xlWrapped = true;
            return loaderCtx;
        };
        var current = window.__eaglercraftXLoaderContext;
        try {
            Object.defineProperty(window, "__eaglercraftXLoaderContext", {
                configurable: true,
                get: function () { return current; },
                set: function (c) { current = wrapCtx(c); }
            });
        } catch (e) { /* not wrappable */ }
        if (current) wrapCtx(current);
    }

    // ---------------------------------------------------------------- modules
    var MODULES = [

        // Game options set by the clients repo for this build (servers, VSync for WASM, ...)
        { name: "opts", setup: function (ctx) {
            var extra = ctx.build.opts;
            if (!extra || typeof extra !== "object") return;
            ctx.onX18(function (opts) { ctx.deepMerge(opts, JSON.parse(JSON.stringify(extra))); });
            ctx.onLegacy(function (opts) {
                var copy = JSON.parse(JSON.stringify(extra));
                delete copy.enforceVSync;               // a 1.8 WASM option; 1.5.2 doesn't know it
                ctx.deepMerge(opts, copy);
            });
        } },

        // Build files from the files host (the play Worker's FILES_ORIGIN): on a game page of the site's own hosts the Worker sets
        // window.__xlFiles to this build's folder there, and the game's own data files (assetsURI, localesURI) load from it, so
        // they cost no Worker request. Only this build's own folder, only relative paths; anything else is left as it was.
        { name: "files", setup: function (ctx) {
            // files-rules:start (test/files-host.test.mjs runs these)
            // window.__xlFiles when it's an https folder ending with this page's own folder path, else null
            function filesFolder(v, pagePath) {
                if (typeof v !== "string" || v.length > 300 || typeof pagePath !== "string") return null;
                var u;
                try { u = new URL(v); } catch (e) { return null; }
                if (u.protocol !== "https:" || u.username || u.password || u.search || u.hash || !/\/$/.test(u.pathname) || u.pathname.length < 2) return null;
                var folder = pagePath.slice(0, pagePath.lastIndexOf("/") + 1);
                return folder.length >= u.pathname.length && folder.slice(folder.length - u.pathname.length) === u.pathname ? u.href : null;
            }
            // A path relative to the build's folder, on the files host; absolute, data:, root-relative or ".." paths stay as they are
            function filesUrl(v, folder) {
                if (typeof v !== "string" || !v || /^[a-z][a-z0-9+.-]*:/i.test(v) || /^[\/\\#?]/.test(v) || /(^|\/)\.\.?(\/|$)/.test(v) || /%/.test(v)) return v;
                var out;
                try { out = new URL(v, folder).href; } catch (e) { return v; }
                return out.indexOf(folder) === 0 ? out : v;
            }
            function filesOpts(opts, folder) {
                if (!opts || typeof opts !== "object") return opts;
                ["assetsURI", "localesURI"].forEach(function (k) {
                    var v = opts[k];
                    if (typeof v === "string") opts[k] = filesUrl(v, folder);
                    else if (Array.isArray(v)) v.forEach(function (e) { if (e && typeof e === "object" && typeof e.url === "string") e.url = filesUrl(e.url, folder); });
                });
                return opts;
            }
            // files-rules:end
            var folder = filesFolder(window.__xlFiles, location.pathname);
            if (!folder) return;
            ctx.onX18(function (opts) { filesOpts(opts, folder); });
            ctx.onLegacy(function (opts) { filesOpts(opts, folder); });
        } },

        // Graphics presets (research K5): only when the player picked Low, Medium or High (or "Reset to my previous
        // settings") in the launcher's Settings, which sends #xl= gfx: {p, id}. Each id is applied once per client: a
        // reload, or a later Play with the same id, changes nothing, so the player's own changes in the game stay. The
        // game's settings (<ns>.g, __xlBuild.graphics says the format) are edited before it boots and reads them; only
        // the preset keys change and every other line stays as it was. The settings from before the first preset are
        // kept once, in xl-bak-g-<client>, and "reset" puts them back. A file that can't be read is left alone.
        { name: "graphics", setup: function (ctx) {
            // graphics-rules:start (test/runtime-graphics.test.mjs runs these)
            var GFX_OF = function (on) { return { betterGrassOF: on, connectedTexturesOF: on, customSkyOF: on, customItemsOF: on, smartLeavesOF: !on }; };
            var GFX_PRESETS = {
                // u53 GameSettings keys and ranges (K5 table). shaders: never turned on by a preset.
                u53g: {
                    low: Object.assign({ renderDistance: 2, fancyGraphics: false, ao: 0, renderClouds: "false", particles: 2, mipmapLevels: 0,
                        fxaa: 2, maxFps: 60, enableVsyncEag: true, entityShadows: false, enableDynamicLights: false, shaders: false }, GFX_OF(false)),
                    medium: Object.assign({ renderDistance: 4, fancyGraphics: false, ao: 1, renderClouds: "fast", particles: 1, mipmapLevels: 2,
                        fxaa: 0, maxFps: 260, enableVsyncEag: true, entityShadows: true, enableDynamicLights: false, shaders: false }, GFX_OF(false)),
                    high: Object.assign({ renderDistance: 8, fancyGraphics: true, ao: 2, renderClouds: "true", particles: 0, mipmapLevels: 4,
                        fxaa: 0, maxFps: 260, enableVsyncEag: true, entityShadows: true, enableDynamicLights: true, shaders: false }, GFX_OF(true))
                },
                // 1.12 (PeytonPlayz585): the same core keys, enableVsync, customItemsOF; no fxaa, shaders or dynamic lights
                "112g": {
                    low: { renderDistance: 2, fancyGraphics: false, ao: 0, renderClouds: "false", particles: 2, mipmapLevels: 0, maxFps: 60,
                        enableVsync: true, entityShadows: false, customItemsOF: false },
                    medium: { renderDistance: 4, fancyGraphics: false, ao: 1, renderClouds: "fast", particles: 1, mipmapLevels: 2, maxFps: 260,
                        enableVsync: true, entityShadows: true, customItemsOF: false },
                    high: { renderDistance: 8, fancyGraphics: true, ao: 2, renderClouds: "true", particles: 0, mipmapLevels: 4, maxFps: 260,
                        enableVsync: true, entityShadows: true, customItemsOF: true }
                }
            };
            // The settings text with the preset's keys set; every other line as it was. "" = no file yet (a 1.12 file
            // starts with version:1343). null when the text isn't that format's settings.
            function gfxApply(format, text, preset) {
                var keys = GFX_PRESETS[format] && GFX_PRESETS[format][preset];
                if (!keys || typeof text !== "string") return null;
                if (text === "") text = format === "112g" ? "version:1343\n" : "";
                else if (format === "112g" ? !/^version:\d+\r?\n/.test(text) : !/^[A-Za-z0-9_]+:[^\n]*(\r?\n|$)/.test(text)) return null;
                var lines = text.split("\n"), done = {};
                for (var i = 0; i < lines.length; i++) {
                    var m = /^([A-Za-z0-9_]+):/.exec(lines[i]);
                    if (m && Object.prototype.hasOwnProperty.call(keys, m[1])) {
                        lines[i] = m[1] + ":" + String(keys[m[1]]) + (/\r$/.test(lines[i]) ? "\r" : "");
                        done[m[1]] = true;
                    }
                }
                if (lines.length && lines[lines.length - 1] === "") lines.pop();
                for (var k in keys) if (!done[k]) lines.push(k + ":" + String(keys[k]));
                return lines.join("\n") + "\n";
            }
            // graphics-rules:end
            var format = ctx.build.graphics, pick = ctx.launch && ctx.launch.gfx, client = ctx.build.client;
            if (!pick || !GFX_PRESETS[format] || typeof client !== "string" || !/^[A-Za-z0-9_.-]{1,80}$/.test(client)) return;
            var DONE = "xl-gfx-" + client, BACKUP = "xl-bak-g-" + client;
            if (ctx.stored(DONE) === pick.id) return;               // already applied: a reload changes nothing
            var x = window.eaglercraftXOpts && typeof window.eaglercraftXOpts === "object" ? window.eaglercraftXOpts : {};
            var ns = (ctx.build.profile && ctx.build.profile.ns) || x.localStorageNamespace ||
                (format === "112g" ? "_eaglercraft_1.12" : "_eaglercraftX");
            if (typeof ns !== "string" || !/^[A-Za-z0-9_.-]{1,64}$/.test(ns)) return;
            var key = ns + ".g", old = ctx.stored(key);
            var gz = format === "u53g";
            if (gz && (typeof DecompressionStream === "undefined" || typeof CompressionStream === "undefined")) return;
            var through = function (bytes, Stream) {
                return new Response(new Blob([bytes]).stream().pipeThrough(new Stream("gzip"))).arrayBuffer().then(function (b) { return new Uint8Array(b); });
            };
            ctx.waitFor(gLocked(ns + ".g", function () {
                old = ctx.stored(key);                              // read again under the lock: another module may have just written it
                if (pick.p === "reset") {
                    var bak = null;
                    try { bak = JSON.parse(ctx.stored(BACKUP)); } catch (e) { bak = null; }
                    if (bak && bak.v === 1 && bak.key === key) {
                        if (typeof bak.g === "string") ctx.store(key, bak.g);
                        else { try { localStorage.removeItem(key); } catch (e) { /* storage blocked */ } }
                    }
                    ctx.store(DONE, pick.id);
                    return;
                }
                var read = old === null ? Promise.resolve("") : Promise.resolve().then(function () {
                    var bytes = ctx.b64ToBytes(old);
                    return gz ? through(bytes, DecompressionStream) : bytes;
                }).then(function (bytes) { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); });
                return read.then(function (text) {
                    var next = gfxApply(format, text, pick.p);
                    if (next === null) return;                       // not settings of this format: left alone
                    var bytes = new TextEncoder().encode(next);
                    return (gz ? through(bytes, CompressionStream) : Promise.resolve(bytes)).then(function (out) {
                        if (ctx.stored(BACKUP) === null) ctx.store(BACKUP, JSON.stringify({ v: 1, key: key, g: old, at: Date.now() }));
                        if (ctx.stored(BACKUP) === null) return;     // no backup, no change
                        ctx.store(key, ctx.bytesToB64(out));
                    });
                }).catch(function () { /* unreadable: left alone */ }).then(function () { ctx.store(DONE, pick.id); });
            }));
        } },

        // Shared worlds: the pipeline picks the world list for this build (__xlBuild.worlds) so clients
        // that can safely share worlds do, and the rest don't (see worlds_name in the pipeline).
        // The list "worlds" is the EaglercraftX storage (IndexedDB WORLDS_X18 + name: worlds_list.txt and
        // worlds/<folder>/...), the same layout in 1.8, the 1.8 PvP clients, 1.21 and 26.x (checked in the
        // real builds), so all of those share one disk. On top of that, for those clients:
        //  - a client that used its own list before (__xlBuild.worlds_from) has its worlds copied into the
        //    shared one once (renamed "<folder> (<version>)" if the name is taken); the old list is kept;
        //  - each version sees only worlds no newer than itself (worlds_list.txt rewritten as its view before the
        //    game starts; the version comes from level.dat), so an older version can never open a newer world;
        //  - before a newer version can open (and so upgrade) an older world, the world is backed up to
        //    "xl-world-backups" with a manifest; the launcher's Settings restore them (worlds-backups below).
        // Worlds are never deleted here. Older backups made by earlier runtimes ("<name>_xl_backups") are left as
        // they are. Never blocks the boot for long: the backups are read in one transaction each, started before
        // the game can open the world, so a slow copy still sees the world as it was.
        { name: "worlds", setup: function (ctx) {
            var name = ctx.build.worlds;
            if (!ctx.page) {
                if (typeof name !== "string" || !/^[A-Za-z0-9_.-]{1,64}$/.test(name)) return;
                ctx.onX18(function (opts) { opts.worldsDB = name; });
                ctx.onLegacy(function (opts) { opts.worldsFolder = name; });
            }

            // worlds-rules:start (pure functions; test/worker.test.mjs runs them)
            var WORLDS_X18 = "_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_8_8_";
            // The level.dat DataVersion each version writes, as seen in the real builds (1.8 writes none).
            // A version not listed: no backups (it can't be told what's newer).
            var WORLDS_DATA_VERSION = [["26.3", 5023], ["26.2", 4903], ["1.21.11", 4671], ["1.8", 0]];
            function worldsCap(mc) {
                mc = String(mc || "");
                for (var i = 0; i < WORLDS_DATA_VERSION.length; i++) {
                    var v = WORLDS_DATA_VERSION[i][0];
                    if (mc === v || mc.indexOf(v + ".") === 0) return WORLDS_DATA_VERSION[i][1];
                }
                return null;
            }
            // A few fields of an NBT level.dat (uncompressed): {dataVersion, lastPlayed, levelName}, or null
            function worldsLevelInfo(b) {
                var p = 0, depth = 0, info = { dataVersion: 0, lastPlayed: 0, levelName: "" };
                function need(n) { if (p + n > b.length) throw new Error("short"); }
                function u16() { need(2); var v = (b[p] << 8) | b[p + 1]; p += 2; return v; }
                function i32() { need(4); var v = (b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]; p += 4; return v; }
                function str() { var n = u16(); need(n); var s = new TextDecoder().decode(b.subarray(p, p + n)); p += n; return s; }
                function skip(type) {
                    var n;
                    switch (type) {
                        case 1: need(1); p += 1; return;
                        case 2: need(2); p += 2; return;
                        case 3: case 5: need(4); p += 4; return;
                        case 4: case 6: need(8); p += 8; return;
                        case 7: n = i32(); if (n < 0) throw new Error("len"); need(n); p += n; return;
                        case 8: n = u16(); need(n); p += n; return;
                        case 9: { need(1); var t = b[p++]; n = i32(); if (n < 0) throw new Error("len"); for (var i = 0; i < n; i++) skip(t); return; }
                        case 10: compound(null); return;
                        case 11: n = i32(); if (n < 0) throw new Error("len"); need(n * 4); p += n * 4; return;
                        case 12: n = i32(); if (n < 0) throw new Error("len"); need(n * 8); p += n * 8; return;
                        default: throw new Error("tag " + type);
                    }
                }
                function compound(path) {
                    if (++depth > 64) throw new Error("deep");
                    for (;;) {
                        need(1);
                        var type = b[p++];
                        if (type === 0) break;
                        var key = str();
                        if (path === "Data" && type === 3 && key === "DataVersion") info.dataVersion = i32();
                        else if (path === "Data" && type === 4 && key === "LastPlayed") { var hi = i32(), lo = i32(); info.lastPlayed = hi * 4294967296 + (lo >>> 0); }
                        else if (path === "Data" && type === 8 && key === "LevelName") info.levelName = str();
                        else if (path === "" && type === 10 && key === "Data") compound("Data");
                        else skip(type);
                    }
                    depth--;
                }
                try {
                    need(3);
                    if (b[p++] !== 10) return null;
                    str();
                    compound("");
                    return info;
                } catch (e) { return null; }
            }
            function worldsListRead(text) {
                var seen = {}, out = [];
                String(text || "").split("\n").forEach(function (l) {
                    l = l.replace(/\r$/, "");
                    if (l && !seen[l]) { seen[l] = true; out.push(l); }
                });
                return out;
            }
            // A free folder name for a copied world: "<folder> (<tag>)", then "(<tag> 2)", ...
            function worldsFreeName(folder, taken, tag) {
                if (!taken[folder]) return folder;
                for (var i = 1; i < 1000; i++) {
                    var f = folder + " (" + tag + (i > 1 ? " " + i : "") + ")";
                    if (!taken[f]) return f;
                }
                return null;
            }
            // Folders in a list of file paths that hold a world ("worlds/<folder>/level.dat"); ".xl-..." folders are the
            // runtime's own (a restore in progress), never a world
            function worldsFolders(paths) {
                var out = [];
                paths.forEach(function (path) {
                    var m = /^worlds\/([^\/]+)\/level\.dat$/.exec(path);
                    if (m && m[1].indexOf(".xl-") !== 0) out.push(m[1]);
                });
                return out;
            }
            // Which version last saved a world: level.dat's DataVersion (1.9 and later write one); without one that can be
            // read, 1 for a world in the newer layout (region/, entities/ or poi/ folders: chunks 1.8 can't read, so it would
            // generate new ones over them), else 0 (1.8 or older).
            function worldsStamp(info, paths, folder) {
                if (info && info.dataVersion > 0) return info.dataVersion;
                var pre = "worlds/" + folder + "/";
                for (var i = 0; i < paths.length; i++) {
                    if (paths[i].indexOf(pre) === 0 && /^(DIM-?1\/)?(region|entities|poi)\//.test(paths[i].slice(pre.length))) return 1;
                }
                return 0;
            }
            // The version a list is shown for: the oldest one open on it in any tab (Web Locks "xl-cap:<db>:<cap>", see the
            // module), since every tab on a list reads the same worlds_list.txt. null: no version known, nothing hidden.
            function worldsCapNow(cap, lockNames, db) {
                var pre = "xl-cap:" + db + ":", out = cap;
                (lockNames || []).forEach(function (n) {
                    if (typeof n !== "string" || n.indexOf(pre) !== 0 || !/^[0-9]{1,9}$/.test(n.slice(pre.length))) return;
                    var c = Number(n.slice(pre.length));
                    if (out === null || c < out) out = c;
                });
                return out;
            }
            // The list this version may show: worlds no newer than it (cap), in the list's order, then worlds found on disk
            // that the list lost; a line with no world on disk stays (the game skips it). entries: {folder: stamp}.
            // allow (the testing site only, see worldsCross): {folder: true} lists a world whatever version saved it, {folder: false}
            // leaves it out; without it, as before.
            function worldsView(listed, entries, cap, allow) {
                var out = [], seen = {};
                listed.concat(Object.keys(entries).sort()).forEach(function (f) {
                    if (seen[f]) return;
                    seen[f] = true;
                    var has = Object.prototype.hasOwnProperty.call(entries, f);
                    var pick = has && allow && Object.prototype.hasOwnProperty.call(allow, f) ? allow[f] : null;
                    if (pick === false) return;
                    if (!has || pick === true || cap === null || entries[f] <= cap) out.push(f);
                });
                return out;
            }
            // Worlds from another version (the testing site only; Preston, 2026-12-07: "allow it but maybe warn and backup"): the
            // worlds on a list (entries: {folder: stamp}) saved by a version other than this one (cap), older or newer. decisions:
            // what the player chose after the warning, {"<db>|<folder>": {s: "<stamp>|<cap>", ok}}, which holds only while the world
            // and this version are what they were then. Returns allow (for worldsView) and ask: [{folder, stamp, newer}], the rest.
            function worldsCross(entries, cap, decisions, db) {
                var out = { allow: {}, ask: [] };
                if (cap === null) return out;
                Object.keys(entries).sort().forEach(function (f) {
                    var s = entries[f];
                    if (s === cap) return;
                    var d = decisions && Object.prototype.hasOwnProperty.call(decisions, db + "|" + f) ? decisions[db + "|" + f] : null;
                    if (d && d.s === s + "|" + cap) out.allow[f] = d.ok === true;
                    else out.ask.push({ folder: f, stamp: s, newer: s > cap });
                });
                return out;
            }
            // A version a world needs, for messages: the first listed version that can open it, or null
            function worldsNeeds(stamp) {
                var best = null;
                WORLDS_DATA_VERSION.forEach(function (v) { if (v[1] >= stamp && (best === null || v[1] < best[1])) best = v; });
                return best ? best[0] : null;
            }
            // worlds-rules:end

            // worlds-backups:start (XLauncher's js/world-backups.js has this block and worlds-rules too, for its Settings
            // page; test/runtime-worlds.test.mjs checks they match)
            // World backups, in their own database "xl-world-backups" on the games' origin:
            //   store "backups": one manifest per backup {id, db, folder, name, client, mc, stamp, lastPlayed, reason,
            //     createdAt, files, bytes, sum (SHA-256 of the sorted "path<TAB>size" lines; "" where the browser can't hash)}
            //   store "files": {id, path (inside the world folder), data}
            // A backup is written in one transaction, manifest and files together (all of it or nothing), only with twice its
            // size free (navigator.storage.estimate); the newest KEEP per world are kept.
            // A restore needs the Web Lock "xl-db:<game database>" for itself. Every game tab holds it (shared) while it's open,
            // so a restore is refused while any game on that list runs. It keeps the world as it is now as one more backup,
            // copies the backup to worlds/.xl-restore-<id>/ in the game's database, then in ONE transaction checks the copy,
            // deletes the world, moves the copy into its place and lists it: a crash leaves the old world or the new, never half.
            function worldsBackups(env) {
                var BDB = "xl-world-backups", KEEP = 3, LIST = "worlds_list.txt";
                function fail(code) { var e = new Error(code); e.code = code; return e; }
                function req(r) { return new Promise(function (resolve, reject) { r.onsuccess = function () { resolve(r.result); }; r.onerror = function () { reject(r.error); }; }); }
                function done(tx) {
                    return new Promise(function (resolve, reject) {
                        tx.oncomplete = function () { resolve(); };
                        tx.onerror = tx.onabort = function () { reject(tx.error && tx.error.name === "QuotaExceededError" ? fail("space") : fail("aborted")); };
                    });
                }
                // upgrade: make the database if it's missing (upgrade(db) adds its stores); without it, null if missing
                function open(dbName, upgrade, stores) {
                    return new Promise(function (resolve, reject) {
                        var r = env.indexedDB.open(dbName), aborted = false;
                        r.onupgradeneeded = function () {
                            if (!upgrade) { aborted = true; r.transaction.abort(); return; }
                            upgrade(r.result);
                        };
                        r.onsuccess = function () {
                            var d = r.result;
                            if (!stores.every(function (s) { return d.objectStoreNames.contains(s); })) { d.close(); return resolve(null); }
                            d.onversionchange = function () { d.close(); };
                            resolve(d);
                        };
                        r.onerror = function (e) { if (aborted) { if (e && e.preventDefault) e.preventDefault(); resolve(null); } else reject(r.error); };
                        r.onblocked = function () { reject(fail("blocked")); };
                    });
                }
                function game(dbName, create) {      // a game's database, made the way the game makes it
                    return open(dbName, create ? function (d) { d.createObjectStore("filesystem", { keyPath: ["path"] }); } : null, ["filesystem"]);
                }
                function backupsDB(create) {
                    return open(BDB, create ? function (d) {
                        d.createObjectStore("backups", { keyPath: "id" });
                        d.createObjectStore("files", { keyPath: ["id", "path"] });
                    } : null, ["backups", "files"]);
                }
                function under(prefix) { return env.IDBKeyRange.bound([prefix], [prefix + "￿"]); }
                function filesOf(id) { return env.IDBKeyRange.bound([id, ""], [id, "￿"]); }
                function unpack(b) {
                    if (!b || b[0] !== 0x1f || b[1] !== 0x8b) return Promise.resolve(b);
                    if (typeof DecompressionStream === "undefined") return Promise.resolve(null);
                    return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()
                        .then(function (buf) { return new Uint8Array(buf); }, function () { return null; });
                }
                function sum(rows) {
                    if (!env.subtle) return Promise.resolve("");
                    var lines = rows.map(function (r) { return r.path + "\t" + r.data.byteLength; }).sort().join("\n");
                    return Promise.resolve(env.subtle.digest("SHA-256", new TextEncoder().encode(lines))).then(function (h) {
                        return Array.prototype.map.call(new Uint8Array(h), function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join("");
                    }, function () { return ""; });
                }
                function room() {        // bytes free, or null if the browser can't say
                    if (!env.storage || typeof env.storage.estimate !== "function") return Promise.resolve(null);
                    return Promise.resolve(env.storage.estimate()).then(function (e) {
                        return e && typeof e.quota === "number" && typeof e.usage === "number" ? e.quota - e.usage : null;
                    }, function () { return null; });
                }
                function list() {
                    return backupsDB(false).then(function (d) {
                        if (!d) return [];
                        return req(d.transaction("backups", "readonly").objectStore("backups").getAll()).then(function (all) {
                            d.close();
                            return all.sort(function (a, b) { return b.createdAt - a.createdAt; });
                        }, function (e) { d.close(); throw e; });
                    });
                }
                // meta: {client, mc, reason, keep (a backup id never pruned now)}
                function create(dbName, folder, meta) {
                    meta = meta || {};
                    var pre = "worlds/" + folder + "/";
                    return game(dbName, false).then(function (d) {
                        if (!d) throw fail("missing");
                        return req(d.transaction("filesystem", "readonly").objectStore("filesystem").getAll(under(pre))).then(function (recs) {
                            d.close();
                            return recs;
                        }, function (e) { d.close(); throw e; });
                    }).then(function (recs) {
                        var rows = [], bytes = 0, level = null;
                        recs.forEach(function (r) {
                            if (!r || typeof r.path !== "string" || r.path.indexOf(pre) !== 0 || !r.data) return;
                            rows.push({ path: r.path.slice(pre.length), data: r.data });
                            bytes += r.data.byteLength;
                            if (r.path === pre + "level.dat") level = new Uint8Array(r.data);
                        });
                        if (!level) throw fail("missing");
                        return Promise.all([unpack(level), sum(rows), room()]).then(function (got) {
                            var info = got[0] ? worldsLevelInfo(got[0]) : null;
                            if (got[2] !== null && got[2] < bytes * 2) throw fail("space");
                            var m = { id: env.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10), db: dbName, folder: folder,
                                name: (info && info.levelName) || folder, client: String(meta.client || ""), mc: String(meta.mc || ""),
                                stamp: worldsStamp(info, rows.map(function (r) { return pre + r.path; }), folder), lastPlayed: info ? info.lastPlayed : 0,
                                reason: String(meta.reason || "manual"), createdAt: env.now(), files: rows.length, bytes: bytes, sum: got[1] };
                            return backupsDB(true).then(function (bd) {
                                if (!bd) throw fail("aborted");
                                var tx = bd.transaction(["backups", "files"], "readwrite"), bs = tx.objectStore("backups"), fs = tx.objectStore("files"), finished = done(tx);
                                req(bs.getAll()).then(function (all) {
                                    // this world's oldest backups go, beyond KEEP; in the same transaction, so only if this one is written
                                    all.filter(function (o) { return o.db === dbName && o.folder === folder && o.id !== meta.keep; })
                                        .sort(function (a, b) { return b.createdAt - a.createdAt; })
                                        .slice(KEEP - 1).forEach(function (o) { bs.delete(o.id); fs.delete(filesOf(o.id)); });
                                    bs.put(m);
                                    rows.forEach(function (r) { fs.put({ id: m.id, path: r.path, data: r.data }); });
                                }).catch(function () { try { tx.abort(); } catch (e) { /* over already */ } });
                                return finished.then(function () { bd.close(); return m; }, function (e) { bd.close(); throw e; });
                            });
                        });
                    });
                }
                function read(id) {
                    return backupsDB(false).then(function (bd) {
                        if (!bd) throw fail("gone");
                        var tx = bd.transaction(["backups", "files"], "readonly");
                        return Promise.all([req(tx.objectStore("backups").get(id)), req(tx.objectStore("files").getAll(filesOf(id)))]).then(function (got) {
                            bd.close();
                            if (!got[0]) throw fail("gone");
                            return { m: got[0], rows: got[1] };
                        }, function (e) { bd.close(); throw e; });
                    });
                }
                function check(b) {
                    var bytes = 0;
                    b.rows.forEach(function (r) { bytes += r.data.byteLength; });
                    if (b.rows.length !== b.m.files || bytes !== b.m.bytes || !b.rows.some(function (r) { return r.path === "level.dat"; })) return Promise.reject(fail("damaged"));
                    return sum(b.rows).then(function (s) { if (b.m.sum && s && s !== b.m.sum) throw fail("damaged"); });
                }
                function remove(id) {
                    return backupsDB(false).then(function (bd) {
                        if (!bd) return false;
                        var tx = bd.transaction(["backups", "files"], "readwrite");
                        tx.objectStore("backups").delete(id);
                        tx.objectStore("files").delete(filesOf(id));
                        return done(tx).then(function () { bd.close(); return true; }, function (e) { bd.close(); throw e; });
                    });
                }
                function restore(id) {
                    if (!env.locks || typeof env.locks.request !== "function") return Promise.reject(fail("locks"));
                    return read(id).then(function (b) {
                        var m = b.m, folder = m.folder;
                        if (typeof folder !== "string" || !/^[^\/]{1,200}$/.test(folder) || folder.indexOf(".xl-") === 0 || folder === "." || folder === "..") throw fail("damaged");
                        var live = "worlds/" + folder + "/", temp = "worlds/.xl-restore-" + m.id + "/";
                        return env.locks.request("xl-db:" + m.db, { mode: "exclusive", ifAvailable: true }, function (lock) {
                            if (!lock) throw fail("open");
                            return check(b).then(function () {
                                // the world as it is now: one more backup first (no room: refused, nothing changed)
                                return create(m.db, folder, { reason: "restore", client: m.client, mc: m.mc, keep: m.id }).catch(function (e) {
                                    if (!e || e.code !== "missing") throw e;
                                });
                            }).then(function () { return game(m.db, true); }).then(function (d) {
                                if (!d) throw fail("missing");
                                var tx = d.transaction("filesystem", "readwrite"), st = tx.objectStore("filesystem");
                                st.delete(under(temp));
                                b.rows.forEach(function (r) { st.put({ path: temp + r.path, data: r.data }); });
                                return done(tx).then(function () {
                                    var tx2 = d.transaction("filesystem", "readwrite"), st2 = tx2.objectStore("filesystem"), finished = done(tx2);
                                    req(st2.getAll(under(temp))).then(function (rows) {
                                        if (rows.length !== b.rows.length) throw fail("damaged");
                                        st2.delete(under(live));
                                        rows.forEach(function (r) { st2.put({ path: live + r.path.slice(temp.length), data: r.data }); });
                                        st2.delete(under(temp));
                                        return req(st2.get([LIST])).then(function (rec) {
                                            var names = worldsListRead(rec && rec.data ? new TextDecoder().decode(rec.data) : "");
                                            if (names.indexOf(folder) < 0) {
                                                names.push(folder);
                                                st2.put({ path: LIST, data: new TextEncoder().encode(names.join("\n")).buffer });
                                            }
                                        });
                                    }).catch(function () { try { tx2.abort(); } catch (e) { /* over already */ } });
                                    return finished;
                                }).then(function () { d.close(); return m; }, function (e) {
                                    // the world is as it was; the copy goes
                                    var tx3 = d.transaction("filesystem", "readwrite");
                                    tx3.objectStore("filesystem").delete(under(temp));
                                    return done(tx3).catch(function () { /* left for the next restore to clear */ }).then(function () { d.close(); throw e; });
                                });
                            });
                        });
                    });
                }
                return { list: list, create: create, read: read, restore: restore, remove: remove };
            }
            // worlds-backups:end

            // The play Worker's pages (pages module) use the same rules and backups
            if (ctx.page) {
                ctx.worldsKit = { backups: worldsBackups, levelInfo: worldsLevelInfo, listRead: worldsListRead, freeName: worldsFreeName,
                    stamp: worldsStamp, needs: worldsNeeds, cap: worldsCap, X18: WORLDS_X18, versions: WORLDS_DATA_VERSION };
                return;
            }

            // this layout: the shared list, a build the pipeline marks, and 26.x (its own boot, same storage)
            var x18 = ctx.build.worlds_fs === "x18" || name === "worlds" || typeof window.__eaglerBoot === "function";
            if (!x18 || typeof indexedDB === "undefined" || !indexedDB) return;
            var DB = WORLDS_X18 + name, LIST = "worlds_list.txt";
            function req(r) { return new Promise(function (resolve, reject) { r.onsuccess = function () { resolve(r.result); }; r.onerror = function () { reject(r.error); }; }); }
            function done(tx) { return new Promise(function (resolve, reject) { tx.oncomplete = resolve; tx.onerror = tx.onabort = function () { reject(tx.error); }; }); }
            // create: make it the way the game does (version 1, store "filesystem", key ["path"]); otherwise null if missing
            function open(db, create) {
                return new Promise(function (resolve, reject) {
                    var r = indexedDB.open(db), made = false;
                    r.onupgradeneeded = function () {
                        if (!create) { made = true; r.transaction.abort(); return; }
                        r.result.createObjectStore("filesystem", { keyPath: ["path"] });
                    };
                    r.onsuccess = function () {
                        var d = r.result;
                        if (!d.objectStoreNames.contains("filesystem")) { d.close(); return resolve(null); }
                        d.onversionchange = function () { d.close(); };
                        resolve(d);
                    };
                    r.onerror = function (e) { if (made) { if (e && e.preventDefault) e.preventDefault(); resolve(null); } else reject(r.error); };
                    r.onblocked = function () { reject(new Error("blocked")); };
                });
            }
            // the servers module keeps 26.x's servers.dat in here
            ctx.worldsStore = { db: DB, open: open, req: req, done: done };
            function bytes(rec) { return rec && rec.data ? new Uint8Array(rec.data) : null; }
            function text(rec) { var b = bytes(rec); return b ? new TextDecoder().decode(b) : ""; }
            function gunzip(b) {
                if (!b || b[0] !== 0x1f || b[1] !== 0x8b) return Promise.resolve(b);
                if (typeof DecompressionStream === "undefined") return Promise.resolve(null);
                return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()
                    .then(function (buf) { return new Uint8Array(buf); });
            }
            function range(folder) { return IDBKeyRange.bound(["worlds/" + folder + "/"], ["worlds/" + folder + "/￿"]); }
            function json(key) { try { var v = JSON.parse(ctx.stored(key)); return v && typeof v === "object" ? v : null; } catch (e) { return null; } }
            var mc = String(ctx.build.mc || "");
            var tag = mc.replace(/[^A-Za-z0-9._-]/g, "").slice(0, 20) || "old";

            // ---- copy a world list this client used before into the shared one (once; the old one stays)
            function moveIn(from) {
                var MOVED = "xl-worlds-moved", moved = json(MOVED) || {}, mark = from + ">" + name;
                if (moved[mark]) return Promise.resolve();
                var finish = function () { moved = json(MOVED) || {}; moved[mark] = Date.now(); ctx.store(MOVED, JSON.stringify(moved)); };
                return open(WORLDS_X18 + from, false).then(function (src) {
                    if (!src) return finish();
                    var all = src.transaction("filesystem", "readonly").objectStore("filesystem").getAll();
                    return req(all).then(function (recs) {
                        src.close();
                        var byPath = {};
                        recs.forEach(function (r) { if (r && typeof r.path === "string") byPath[r.path] = r; });
                        var listed = worldsListRead(text(byPath[LIST]));
                        var folders = listed.filter(function (f) { return byPath["worlds/" + f + "/level.dat"]; });
                        worldsFolders(Object.keys(byPath)).forEach(function (f) { if (folders.indexOf(f) < 0) folders.push(f); });
                        return open(DB, true).then(function (dst) {
                            var tx = dst.transaction("filesystem", "readwrite"), st = tx.objectStore("filesystem");
                            return req(st.getAllKeys()).then(function (keys) {
                                var have = {}, taken = {};
                                keys.forEach(function (k) { have[Array.isArray(k) ? k[0] : k] = true; });
                                worldsFolders(Object.keys(have)).forEach(function (f) { taken[f] = true; });
                                return req(st.get([LIST])).then(function (listRec) {
                                    var list = worldsListRead(text(listRec));
                                    list.forEach(function (f) { taken[f] = true; });
                                    var plan = [];
                                    folders.forEach(function (f) {
                                        var to = worldsFreeName(f, taken, tag);
                                        if (!to) return;
                                        taken[to] = true;
                                        plan.push([f, to]);
                                    });
                                    return Promise.all(plan.map(function (pair) {
                                        // the same world copied before (identical level.dat): not again
                                        if (pair[0] === pair[1]) return false;
                                        return req(st.get(["worlds/" + pair[0] + "/level.dat"])).then(function (r) {
                                            var a = bytes(r), b = bytes(byPath["worlds/" + pair[0] + "/level.dat"]);
                                            if (!a || !b || a.length !== b.length) return false;
                                            for (var i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
                                            return true;
                                        });
                                    })).then(function (same) {
                                        plan.forEach(function (pair, i) {
                                            if (same[i]) return;
                                            var pre = "worlds/" + pair[0] + "/";
                                            Object.keys(byPath).forEach(function (path) {
                                                if (path.indexOf(pre) === 0) st.put({ path: "worlds/" + pair[1] + "/" + path.slice(pre.length), data: byPath[path].data });
                                            });
                                            if (list.indexOf(pair[1]) < 0) list.push(pair[1]);
                                        });
                                        // the client's other files (26.x options) only where the shared list has none; its saved
                                        // servers (26.x servers.dat) join the ones already there
                                        Object.keys(byPath).forEach(function (path) {
                                            if (path !== LIST && path.indexOf("worlds/") !== 0 && !have[path]) st.put({ path: path, data: byPath[path].data });
                                        });
                                        st.put({ path: LIST, data: new TextEncoder().encode(list.join("\n")).buffer });
                                        var sd = ctx.serversDat, theirs = byPath["servers.dat"];
                                        if (!sd || !theirs || !have["servers.dat"]) return done(tx);
                                        return req(st.get(["servers.dat"])).then(function (mine) {
                                            var a = mine && mine.data ? sd.read(new Uint8Array(mine.data)) : null, b = sd.read(new Uint8Array(theirs.data));
                                            if (a && b) {
                                                var ips = {};
                                                a.entries.forEach(function (e) { ips[e.ip.toLowerCase()] = true; });
                                                b.entries.forEach(function (e) { if (!ips[e.ip.toLowerCase()]) { ips[e.ip.toLowerCase()] = true; a.entries.push(e); } });
                                                st.put({ path: "servers.dat", data: sd.write(a).buffer });
                                            }
                                            return done(tx);
                                        });
                                    });
                                });
                            }).then(function () { dst.close(); finish(); }, function (e) { dst.close(); throw e; });
                        });
                    });
                });
            }

            // ---- what each version may see, and backups before a newer version opens an older world
            // EaglercraftX 1.8 lists a world saved by 1.21 or 26.x (its level.dat still says version 19133), finds no
            // chunks it can read, generates new ones over them and saves level.dat without DataVersion. So every version
            // gets its own view of the shared worlds_list.txt: only worlds no newer than itself. The others stay on disk,
            // untouched, and come back in the list as soon as a version that can open them starts. (The game's world list
            // can't show a world greyed out, so it's left out; the launcher's Settings list every backup with its version.)
            var cap = worldsCap(mc);
            var locks = typeof navigator !== "undefined" && navigator && navigator.locks && typeof navigator.locks.request === "function" ? navigator.locks : null;
            var backups = worldsBackups({ indexedDB: indexedDB, IDBKeyRange: IDBKeyRange, locks: locks, now: function () { return Date.now(); },
                storage: typeof navigator !== "undefined" && navigator && navigator.storage ? navigator.storage : null,
                subtle: typeof crypto !== "undefined" && crypto && crypto.subtle ? crypto.subtle : null });
            ctx.worldBackups = backups;
            // Held for as long as this page is open (the browser lets go when it closes): "xl-db:<db>" shared, so the launcher
            // can't restore a world under a running game (and this waits while a restore runs), and "xl-cap:<db>:<cap>", so
            // other tabs on this list see which version runs here.
            function hold(lockName) {
                if (!locks) return Promise.resolve();
                return new Promise(function (granted) {
                    Promise.resolve(locks.request(lockName, { mode: "shared" }, function () { granted(); return new Promise(function () {}); }))
                        .catch(function () { granted(); });
                });
            }
            function capNow() {
                if (!locks || typeof locks.query !== "function") return Promise.resolve(cap);
                return Promise.resolve(locks.query()).then(function (s) {
                    return worldsCapNow(cap, ((s && s.held) || []).map(function (l) { return l && l.name; }), DB);
                }, function () { return cap; });
            }
            // A world whose land is in region/ files (1.21 and 26.x store it so; 1.8 and 1.12 keep chunks in level0/ and can't
            // read region/ at all)
            function regionLand(paths, folder) {
                var pre = "worlds/" + folder + "/";
                return paths.some(function (p) { return p.indexOf(pre) === 0 && /^(DIM-?1\/)?region\//.test(p.slice(pre.length)); });
            }
            // The testing site's choices for worlds from another version (worldsCross; see "worlds from another version" below):
            // {folder: true|false}, or null (the main site, or no choice yet)
            var crossAllow = null;
            // worlds_list.txt rewritten as this version's view, in ONE read-write transaction kept open while the level.dat
            // files are unpacked, so a game can't read the list half way (its reads wait for this transaction).
            function filter() {
                return capNow().then(function (now) {
                    return open(DB, false).then(function (d) {
                        if (!d) return null;
                        return new Promise(function (resolve, reject) {
                            var tx = d.transaction("filesystem", "readwrite"), st = tx.objectStore("filesystem");
                            var paths = [], listText = "", result = null, failed = null;
                            tx.oncomplete = function () { d.close(); resolve(result); };
                            tx.onerror = tx.onabort = function () { d.close(); reject(failed || tx.error || new Error("aborted")); };
                            function wait() {       // called from request callbacks only, so the transaction stays open
                                if (failed) { try { tx.abort(); } catch (e) { /* over already */ } return; }
                                if (!result) { st.get([LIST]).onsuccess = wait; return; }
                                var view = result.view.join("\n");
                                if (view !== worldsListRead(listText).join("\n")) st.put({ path: LIST, data: new TextEncoder().encode(view).buffer });
                            }
                            var keys = st.getAllKeys();
                            keys.onsuccess = function () {
                                keys.result.forEach(function (k) { k = Array.isArray(k) ? k[0] : k; if (typeof k === "string") paths.push(k); });
                                var folders = worldsFolders(paths), levels = [], left = folders.length + 1;
                                function got() {
                                    if (--left) return;
                                    Promise.all(levels.map(function (b) { return gunzip(b).catch(function () { return null; }); })).then(function (raw) {
                                        var entries = {}, infos = {}, land = {};
                                        folders.forEach(function (f, i) {
                                            infos[f] = raw[i] ? worldsLevelInfo(raw[i]) : null;
                                            entries[f] = worldsStamp(infos[f], paths, f);
                                            land[f] = regionLand(paths, f);
                                        });
                                        result = { now: now, view: worldsView(worldsListRead(listText), entries, now, now === cap ? crossAllow : null),
                                            entries: entries, infos: infos, land: land };
                                    }).catch(function (e) { failed = e || new Error("failed"); });
                                    wait();
                                }
                                var l = st.get([LIST]);
                                l.onsuccess = function () { listText = text(l.result); got(); };
                                folders.forEach(function (f, i) {
                                    var r = st.get(["worlds/" + f + "/level.dat"]);
                                    r.onsuccess = function () { levels[i] = bytes(r.result); got(); };
                                });
                            };
                        });
                    });
                });
            }
            // A newer version upgrades an older world when it opens it, and the older version can't open it after that:
            // a backup of each older world in this version's view first (again only once it has been played since).
            function backUpOlder(seen) {
                var out = { made: [], skipped: [] };
                if (!seen || cap === null || cap <= 0) return Promise.resolve(out);
                var older = seen.view.filter(function (f) { return Object.prototype.hasOwnProperty.call(seen.entries, f) && seen.entries[f] < cap; });
                if (!older.length) return Promise.resolve(out);
                return backups.list().then(function (all) {
                    return older.reduce(function (p, f) {
                        var info = seen.infos[f], lp = info ? info.lastPlayed : 0;
                        if (all.some(function (m) { return m.db === DB && m.folder === f && m.stamp === seen.entries[f] && m.lastPlayed === lp; })) return p;
                        return p.then(function () {
                            return backups.create(DB, f, { reason: "upgrade", client: ctx.build.client, mc: mc }).then(function (m) { out.made.push(m); }, function (e) {
                                out.skipped.push({ name: (info && info.levelName) || f, folder: f, code: e && e.code });
                            });
                        });
                    }, Promise.resolve());
                }).then(function () { return out; }, function () { return out; });
            }
            function title(seen, f) {
                var info = seen.infos[f], t = (info && info.levelName) || f;
                return "“" + t + "”" + (t !== f ? " (" + f + ")" : "");
            }
            function tell(seen, saved) {
                var lines = [];
                if (seen && seen.now !== null) {
                    // (testing site: only newer worlds the player chose to keep out; one with no room for its backup is told below)
                    var hidden = Object.keys(seen.entries).filter(function (f) {
                        return seen.view.indexOf(f) < 0 && (!testing || (seen.entries[f] > seen.now && !saved.skipped.some(function (k) { return k.folder === f; })));
                    }).sort();
                    var HID = "xl-worlds-hidden", told = json(HID) || {}, who = String(ctx.build.client || mc), sig = hidden.join("/") + "|" + seen.now;
                    if (hidden.length && told[who] !== sig) {
                        var need = worldsNeeds(Math.min.apply(null, hidden.map(function (f) { return seen.entries[f]; })));
                        lines.push((hidden.length === 1 ? "The world " + title(seen, hidden[0]) + " was" : hidden.length + " worlds (" + hidden.map(function (f) { return title(seen, f); }).join(", ") + ") were") +
                            " saved by a newer version, so " + (hidden.length === 1 ? "it's" : "they're") + " hidden here and " + (mc || "this version") + " can't damage " +
                            (hidden.length === 1 ? "it" : "them") + "." + (seen.now < cap ? " An older version is open in another tab, so this list follows it until that tab is closed." :
                            testing ? " You chose to keep " + (hidden.length === 1 ? "it" : "them") + " out of this version. Ask again, on the Your worlds page, brings the question back." :
                            need ? " Open " + (hidden.length === 1 ? "it" : "them") + " in " + need + " or newer." : ""));
                    }
                    if (told[who] !== sig) {
                        if (hidden.length) told[who] = sig; else delete told[who];
                        ctx.store(HID, JSON.stringify(told));
                    }
                }
                if (saved.made.length && testing) {
                    lines.push("Backed up before " + (mc || "this version") + " opens " + (saved.made.length === 1 ? "it" : "them") + ": " +
                        saved.made.map(function (m) { return "“" + m.name + "”"; }).join(", ") + ". If something goes wrong, World backups on the Your worlds page puts a world back as it was.");
                } else if (saved.made.length) {
                    lines.push("Backed up before " + (mc || "this version") + " opens " + (saved.made.length === 1 ? "it" : "them") + ": " +
                        saved.made.map(function (m) { return "“" + m.name + "”"; }).join(", ") + ". A newer version upgrades a world, and older versions can't open it after that. Restore it in the launcher's Settings, under World backups.");
                }
                if (saved.skipped.length && testing) {
                    lines.push("There wasn't room in this browser to back up " + saved.skipped.map(function (k) { return "“" + k.name + "”"; }).join(", ") +
                        " first, so " + (saved.skipped.length === 1 ? "it stays" : "they stay") + " out of " + (mc || "this version") + "'s world list. Delete an older backup, then start the game again.");
                } else if (saved.skipped.length) {
                    lines.push("There wasn't room in this browser to back up " + saved.skipped.map(function (s) { return "“" + s.name + "”"; }).join(", ") +
                        " before " + (mc || "this version") + " opens " + (saved.skipped.length === 1 ? "it" : "them") + ". Opening an older world here upgrades it for good.");
                }
                if (lines.length) note(lines.join(" "));
            }

            // A small note at the top of the game, once, for a few seconds (text only)
            // (on <html>, not <body>: some games empty the body when they start; put back if it's taken out anyway)
            function note(message) {
                var box = document.createElement("div");
                box.setAttribute("style", "position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:2147483646;max-width:min(36rem,90vw);" +
                    "padding:.6rem .9rem;background:rgba(0,0,0,.82);color:#fff;font:14px/1.4 system-ui,sans-serif;border:1px solid #555;pointer-events:none");
                box.textContent = message;
                var keep = setInterval(function () { if (!box.isConnected) document.documentElement.appendChild(box); }, 500);
                document.documentElement.appendChild(box);
                setTimeout(function () { clearInterval(keep); box.remove(); }, 20000);
            }

            // A box over the whole page (on <html>, see note): text, and optionally a Retry button and a way back
            function cover(message, retry) {
                var box = document.createElement("div");
                box.setAttribute("style", "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;" +
                    "background:rgba(0,0,0,.88);font:16px/1.4 system-ui,sans-serif;color:#fff");
                var panel = document.createElement("div");
                panel.setAttribute("style", "max-width:30rem;padding:1.5rem;background:#262626;text-align:center");
                var p = document.createElement("p");
                p.setAttribute("style", "margin:0 0 1rem");
                p.textContent = message;
                panel.appendChild(p);
                if (retry) {
                    var button = document.createElement("button");
                    button.setAttribute("type", "button");
                    button.setAttribute("style", "display:inline-block;margin:0 .5rem;padding:.7rem 1.4rem;background:#3c8527;color:#fff;border:0;font:inherit;cursor:pointer");
                    button.textContent = "Retry";
                    button.addEventListener("click", retry);
                    panel.appendChild(button);
                    var back = document.createElement("a");
                    back.setAttribute("href", launcherHref);
                    back.setAttribute("target", "_top");
                    back.setAttribute("style", "display:inline-block;margin:0 .5rem;padding:.7rem 0;color:#ddd");
                    back.textContent = "Back to the launcher";
                    panel.appendChild(back);
                }
                box.appendChild(panel);
                var keep = setInterval(function () { if (!box.isConnected) document.documentElement.appendChild(box); }, 500);
                document.documentElement.appendChild(box);
                return { box: box, close: function () { clearInterval(keep); box.remove(); } };
            }
            // the launcher: the folder above PLAY_PATH (as in lostLink), else this site's front page
            var launcherHref = "/";
            try {
                var rs = runtimeSrc(), lh = rs ? new URL("../../../", rs) : null;
                if (lh && lh.origin === location.origin) launcherHref = lh.pathname;
            } catch (e) { /* the front page */ }

            // ---- worlds from another version: the testing site only (site.json "role", which the play Worker sets from SITE_ROLE)
            // Preston, 2026-12-07: "for worlds it doesnt let you do new version world on older or old on new, allow it but maybe
            // warn and backup", and new things go on the testing site first. The main site keeps the rules above as they are.
            // Here, before the game starts, every world on this list saved by another version (older or newer) that the player
            // hasn't answered for yet is shown with what can go wrong, and Continue or Cancel. Continue: a backup of each first
            // ("xl-world-backups", reason "cross", restored from the Your worlds page), then they're in this version's list; one
            // that can't be backed up (no room) stays out. Cancel: they stay out of this version's list. The answer is kept per
            // world in "xl-worlds-cross" until the world or the version changes; Ask again on the worlds page forgets it. Only
            // while no older version is open in another tab (the list then follows that one, as on the main site).
            var CROSS = "xl-worlds-cross", testing = false, crossSaved = { made: [], skipped: [] };
            // (the same site.json answer the servers module waits for, at most 1.5 s as there, so the main site starts no later)
            function testingSite() {
                if (!ctx.site) return Promise.resolve(false);
                var t = null;
                return Promise.race([Promise.resolve(ctx.site.doc).then(function (d) { return Boolean(d) && d.role === "testing"; }, function () { return false; }),
                    new Promise(function (resolve) { t = setTimeout(function () { resolve(false); }, 1500); })]).then(function (yes) { clearTimeout(t); return yes; });
            }
            // Which version saved a world, for the warning
            function savedBy(stamp) {
                for (var i = 0; i < WORLDS_DATA_VERSION.length; i++) if (WORLDS_DATA_VERSION[i][1] === stamp) return WORLDS_DATA_VERSION[i][0];
                if (stamp === 1343) return "1.12";
                var needs = stamp > 1 ? worldsNeeds(stamp) : null;
                return needs ? "a version up to " + needs : "a newer version";
            }
            // What can go wrong, honestly: 1.8 can't read land kept in region/ files at all; worlds from 1.11 on name mobs and
            // chests another way, which 1.8 doesn't know (DataVersion 819 is 1.11)
            function crossLine(s, w) {
                var t = title(s, w.folder) + ", saved by " + savedBy(w.stamp), here = mc || "this version";
                if (w.newer && cap === 0 && s.land[w.folder]) return t + ": 1.8 can't read its land at all (newer versions store it another way), so it makes new land " +
                    "in its place. Your buildings, chests and items won't be there, and once 1.8 saves it the world can be damaged for good.";
                if (w.newer) return t + ", newer than " + here + ": blocks, items and mobs " + here + " doesn't have will be lost" +
                    (cap < 819 && w.stamp >= 819 ? ", and so may mobs and what's in chests (1.11 and later store them another way)" : "") +
                    ". Chunks may be lost or reset, and the world may not load at all.";
                return t + ": " + here + " upgrades it when it opens it, and the older version can't open it properly after that. Some blocks or chunks may come out wrong.";
            }
            // A box over the page (see cover) with the worlds and Continue / Cancel; resolves true or false
            function askCross(s, list) {
                return new Promise(function (resolve) {
                    var box = document.createElement("div");
                    box.setAttribute("style", "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;overflow:auto;" +
                        "background:rgba(0,0,0,.88);font:15px/1.45 system-ui,sans-serif;color:#fff");
                    var panel = document.createElement("div");
                    panel.setAttribute("style", "max-width:36rem;max-height:90vh;overflow:auto;padding:1.5rem;background:#262626");
                    box.setAttribute("role", "dialog");
                    function para(text, style) {
                        var p = document.createElement("p");
                        p.setAttribute("style", style || "margin:0 0 .8rem");
                        p.textContent = text;
                        panel.appendChild(p);
                        return p;
                    }
                    para((list.length === 1 ? "A world" : list.length + " worlds") + " on this list " + (list.length === 1 ? "was" : "were") + " saved by another version than " +
                        (mc || "this one") + ". You can open " + (list.length === 1 ? "it" : "them") + " here, but:", "margin:0 0 .8rem;font-weight:600");
                    list.forEach(function (w) { para("• " + crossLine(s, w), "margin:0 0 .6rem"); });
                    para("Continue keeps a backup of " + (list.length === 1 ? "it" : "each") + " first (World backups, on the Your worlds page, puts it back), then " +
                        "lists " + (list.length === 1 ? "it" : "them") + " here. Cancel keeps " + (list.length === 1 ? "it" : "them") + " out of this game's world list. " +
                        "You're asked again only if a world changes.", "margin:.8rem 0 1rem");
                    var row = document.createElement("div");
                    row.setAttribute("style", "text-align:center");
                    function choice(label, value, style) {
                        var b = document.createElement("button");
                        b.setAttribute("type", "button");
                        b.setAttribute("style", "display:inline-block;margin:0 .5rem;padding:.7rem 1.4rem;border:0;font:inherit;cursor:pointer;" + style);
                        b.textContent = label;
                        b.addEventListener("click", function () { clearInterval(keep); box.remove(); resolve(value); });
                        row.appendChild(b);
                    }
                    choice("Continue", true, "background:#3c8527;color:#fff");
                    choice("Cancel", false, "background:#555;color:#fff");
                    panel.appendChild(row);
                    box.appendChild(panel);
                    var keep = setInterval(function () { if (!box.isConnected) document.documentElement.appendChild(box); }, 500);
                    document.documentElement.appendChild(box);
                });
            }
            // A backup of each world from another version that will be listed (once per state: the same stamp and LastPlayed
            // already backed up is enough); one that can't be backed up is kept out for this start
            function backUpCross(s) {
                var out = { made: [], skipped: [] };
                var todo = Object.keys(s.entries).filter(function (f) { return s.entries[f] !== cap && crossAllow[f] === true; }).sort();
                if (!todo.length) return Promise.resolve(out);
                var shown = null, t = setTimeout(function () { shown = cover("Backing up worlds from another version before " + (mc || "this version") + " starts…", null); }, 800);
                return backups.list().then(function (all) {
                    return todo.reduce(function (p, f) {
                        var info = s.infos[f], lp = info ? info.lastPlayed : 0;
                        if (all.some(function (m) { return m.db === DB && m.folder === f && m.stamp === s.entries[f] && m.lastPlayed === lp; })) return p;
                        return p.then(function () {
                            return backups.create(DB, f, { reason: "cross", client: ctx.build.client, mc: mc }).then(function (m) { out.made.push(m); }, function (e) {
                                crossAllow[f] = false;
                                out.skipped.push({ name: (info && info.levelName) || f, folder: f, code: e && e.code });
                            });
                        });
                    }, Promise.resolve());
                }, function () {
                    todo.forEach(function (f) { crossAllow[f] = false; out.skipped.push({ name: (s.infos[f] && s.infos[f].levelName) || f, folder: f, code: "unreadable" }); });
                }).then(function () { clearTimeout(t); if (shown) shown.close(); return out; });
            }
            // After this version's safe view is written (s): on the testing site, ask, back up, and write the view again
            function cross(s) {
                if (!s || cap === null || s.now !== cap) return Promise.resolve(s);
                if (!worldsCross(s.entries, cap, {}, DB).ask.length) return Promise.resolve(s);     // every world is this version's
                return testingSite().then(function (yes) {
                    if (!yes) return s;
                    testing = true;
                    var decisions = json(CROSS) || {}, c = worldsCross(s.entries, cap, decisions, DB);
                    crossAllow = c.allow;
                    return (c.ask.length ? askCross(s, c.ask) : Promise.resolve(null)).then(function (ok) {
                        if (ok !== null) {
                            c.ask.forEach(function (w) { decisions[DB + "|" + w.folder] = { s: w.stamp + "|" + cap, ok: ok }; crossAllow[w.folder] = ok; });
                            ctx.store(CROSS, JSON.stringify(decisions));
                        }
                        return backUpCross(s);
                    }).then(function (saved) {
                        crossSaved = saved;
                        return apply();
                    }).catch(function () {
                        // something failed: the main site's view again (newer worlds out, nothing else changed)
                        crossAllow = null;
                        return apply();
                    });
                });
            }

            var from = (Array.isArray(ctx.build.worlds_from) ? ctx.build.worlds_from : []).filter(function (f) {
                return typeof f === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(f) && f !== name;
            }).slice(0, 4);
            var seen = null, shown = null;      // shown: {list, now} as last written here
            function apply() {
                return filter().then(function (s) { shown = s ? { list: s.view.join("\n"), now: s.now } : { list: null, now: cap }; return s; });
            }
            // Fail closed: the game starts only once this version's view is in place. While a restore holds "xl-db:<db>"
            // the boot waits (with a note saying why), however long it takes; if the view can't be written (storage full,
            // IndexedDB failing) the game doesn't start: starting it could let this version open, and damage, a newer world.
            var held = from.reduce(function (p, f) { return p.then(function () { return moveIn(f).catch(function () {}); }); }, Promise.resolve())
                .then(function () {
                    var granted = false, waiting = null;
                    var t = setTimeout(function () { if (!granted) waiting = cover("Waiting for a world restore to finish…", null); }, 800);
                    return hold("xl-db:" + DB).then(function () { granted = true; clearTimeout(t); if (waiting) waiting.close(); });
                })
                .then(function () { return hold("xl-cap:" + DB + ":" + (cap === null ? "x" : cap)); });
            var filtered = new Promise(function (resolve) {
                var problem = null;
                function attempt() {
                    if (problem) { problem.close(); problem = null; }
                    held.then(apply).then(cross).then(function (s) { seen = s; resolve(); }, function () {
                        problem = cover("The world list couldn't be checked, so " + (mc || "this version") + " hasn't started: it could open a world " +
                            "saved by a newer version and damage it. Your worlds haven't been changed. Retry, or go back to the launcher.", attempt);
                    });
                }
                attempt();
            });
            var work = ctx.worldsReady = filtered.then(function () { return testing ? crossSaved : backUpOlder(seen); })
                .then(function (saved) { tell(seen, saved); }).catch(function () { /* worlds stay as they are */ });
            // the boot waits for the view (no time limit, see above) and, for a few seconds, for the backups
            ctx.waitFor(filtered.then(function () {
                return Promise.race([work, new Promise(function (resolve) { setTimeout(resolve, 4000); })]);
            }));

            // Other tabs on this list: every tab reads the same worlds_list.txt, so while a tab of another version is open the
            // list is kept as the oldest open version's view. A newer game writing the list after an older tab started (a new
            // world) would otherwise put newer worlds in front of the older game. So every tab checks again: every 1.5 s while
            // another version is open on this list, and right away when this tab is shown or focused (before its world list
            // can be opened). It writes only if the list isn't the view it last wrote or the oldest open version changed.
            if (locks && typeof locks.query === "function") {
                var busy = false;
                var check = function () {
                    if (busy || !shown) return;
                    busy = true;
                    Promise.resolve(locks.query()).then(function (s) {
                        var pre = "xl-cap:" + DB + ":", mine = pre + (cap === null ? "x" : cap);
                        var names = ((s && s.held) || []).map(function (l) { return l && l.name; });
                        var other = names.some(function (n) { return typeof n === "string" && n.indexOf(pre) === 0 && n !== mine; });
                        var now = worldsCapNow(cap, names, DB);
                        if (now !== shown.now) return apply();
                        if (!other) return;
                        return open(DB, false).then(function (d) {
                            if (!d) return;
                            var g = d.transaction("filesystem", "readonly").objectStore("filesystem").get([LIST]);
                            return req(g).then(function (rec) {
                                d.close();
                                if (worldsListRead(text(rec)).join("\n") !== shown.list) return apply();
                            }, function (e) { d.close(); throw e; });
                        });
                    }).catch(function () { /* the next check tries again */ }).then(function () { busy = false; });
                };
                filtered.then(function () {
                    setInterval(check, 1500);
                    try {
                        window.addEventListener("focus", check);
                        document.addEventListener("visibilitychange", function () { if (document.visibilityState !== "hidden") check(); });
                    } catch (e) { /* the interval still runs */ }
                });
            }
        } },

        // A "launch" banner: the launcher leaves the address in this tab's sessionStorage just before it opens
        // the game, and it's used once. Not in the URL, so a crafted link can't drop a player onto a server.
        { name: "join", setup: function (ctx) {
            var addr = null;
            try {
                addr = sessionStorage.getItem("xl-join");
                sessionStorage.removeItem("xl-join");
            } catch (e) { /* storage blocked: no join */ }
            if (!addr || !/^wss:\/\/[a-z0-9.-]{1,253}(:[0-9]{1,5})?(\/[A-Za-z0-9._~\/-]{0,100})?$/i.test(addr)) return;
            ctx.onX18(function (opts) { opts.joinServer = addr; });
        } },

        // Default servers from the admin panel (<PLAY_PATH>site.json, next to the clients sites), added
        // after the build's own servers in the 1.8 family (not 1.5.2, see below; Resent shows only its own
        // list, so it ignores them). The boot waits at most 1.5 s for the list;
        // if it's slow or missing the game starts with its own servers only.
        { name: "servers", setup: function (ctx) {
            var script = document.currentScript, src = script && script.src;
            if (!src || !/\/_runtime\/xl-runtime\.js$/.test(new URL(src).pathname)) {
                src = null;
                var all = document.getElementsByTagName("script");
                for (var i = 0; i < all.length; i++) {
                    if (all[i].src && /\/_runtime\/xl-runtime\.js$/.test(new URL(all[i].src).pathname)) { src = all[i].src; break; }
                }
            }
            if (!src) return;
            var siteUrl = new URL("../../site.json", src);      // <PLAY_PATH><site>/_runtime/ -> <PLAY_PATH>
            if (siteUrl.origin !== location.origin) return;

            // site-rules:start (same rules as the play Worker and the admin panel; test/worker.test.mjs runs these)
            var WSS = /^wss:\/\/[a-z0-9.-]{1,253}(:[0-9]{1,5})?(\/[A-Za-z0-9._~\/-]{0,100})?$/i;
            var BAD = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff0-\ufffb]|^\s*[\ufe00-\ufe0f]|\udb40[\udc00-\uddef]/;
            var PRIVATE = /(^|\.)(localhost|local|lan|internal|intranet|home\.arpa)$/;
            function publicHost(hostname) {
                var host = hostname.toLowerCase().replace(/\.$/, "");
                if (host.indexOf(".") < 0 || host.indexOf(":") >= 0 || host.indexOf("[") >= 0 || PRIVATE.test(host)) return false;
                if (!/^(\d+|0x[0-9a-f]*)$/.test(host.slice(host.lastIndexOf(".") + 1))) return true;
                var ip = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);
                if (!ip) return false;
                var a = Number(ip[1]), b = Number(ip[2]);
                return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
                         (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)));
            }
            function goodAddr(addr) {
                if (typeof addr !== "string" || addr.length > 400 || BAD.test(addr)) return false;
                var m = WSS.exec(addr);
                if (!m || (m[1] && !(Number(m[1].slice(1)) >= 1 && Number(m[1].slice(1)) <= 65535))) return false;
                var host = addr.slice(6).split(/[:\/]/)[0].toLowerCase();
                if (host.charAt(0) === "." || host.charAt(0) === "-" || host.charAt(host.length - 1) === "-" || host.indexOf("..") >= 0) return false;
                try { return new URL(addr).hostname === host && publicHost(host); } catch (e) { return false; }
            }
            // site-rules:end
            var key = function (addr) { return String(addr || "").trim().toLowerCase().replace(/\/+$/, ""); };
            // list: the defaults for this client. keep: every default whatever its versions/exclude (only the end date
            // applies), so a client sharing its save with another (1.5.2 and 1.6.4, 26.2 and 26.3) never takes out a
            // default that is only the other's.
            var list = null, keep = null;
            // A paid server says so in its name when the panel turns the tag on. Names stay within 40 characters,
            // the limit everywhere else (the game's edit box keeps 32, so the tag at the front always survives an edit).
            var AD_TAG = "\u00a77[Ad]\u00a7r ", NAME_MAX = 40;
            function clean(doc, everyClient) {
                var out = [];
                if (!doc || doc.v !== 1 || !Array.isArray(doc.servers)) return out;
                var tagAds = doc.servers_ad_tag === true;
                doc.servers.slice(0, 40).forEach(function (s) {
                    if (!s || typeof s !== "object") return;
                    var name = typeof s.name === "string" ? s.name : "";
                    if (BAD.test(name)) return;
                    name = name.trim();
                    if (!name || name.length > NAME_MAX || !goodAddr(s.addr)) return;
                    if (!forThisClient(s, everyClient)) return;
                    if (tagAds && s.paid === true) name = AD_TAG + name.slice(0, NAME_MAX - AD_TAG.length).trim();
                    out.push({ name: name, addr: s.addr, hide: s.hide_addr === true });
                });
                return out;
            }
            // "Only these versions", "not in these clients" and the end date from the panel (the Worker has checked the
            // dates too, but a stored copy can be older)
            function forThisClient(s, everyClient) {
                var mc = String(ctx.build.mc || "");
                if (!everyClient && Array.isArray(s.exclude) && s.exclude.indexOf(ctx.build.client) >= 0) return false;
                if (!everyClient && Array.isArray(s.versions) && s.versions.length && !s.versions.some(function (v) { return mc === v || mc.indexOf(v + ".") === 0; })) return false;
                return !(typeof s.until === "string" && Date.now() > Date.parse(s.until));
            }
            // The last list that arrived: a failed fetch doesn't take a paying server off the list
            var STORED = "xl-servers";
            function storedDoc() {
                try {
                    var doc = JSON.parse(localStorage.getItem(STORED));
                    return doc && doc.v === 1 && Array.isArray(doc.servers) ? doc : null;
                } catch (e) { return null; }
            }
            // 1.8 family: {addr, name, hideAddr}; 1.5.2 family: {serverName, serverAddress, hideAddress}
            // (the names 1.5.2 reads from eaglercraftOpts.servers, checked in a built 1.5.2 client)
            // g: {opts, legacy, added: [keys this module put in]}. Called again when a newer list comes: what an
            // older list added and the newer one doesn't have comes out again (in place: the game may hold the array)
            function add(g) {
                var opts = g.opts, legacy = g.legacy, addrOf = function (s) { return key(legacy ? s.serverAddress : s.addr); };
                var now = {};
                (list || []).forEach(function (s) { now[key(s.addr)] = true; });
                if (Array.isArray(opts.servers) && g.added.length) {
                    for (var i = opts.servers.length - 1; i >= 0; i--) {
                        var o = opts.servers[i], k = o && typeof o === "object" ? addrOf(o) : null;
                        if (k && g.added.indexOf(k) >= 0 && !now[k]) opts.servers.splice(i, 1);
                    }
                    g.added = g.added.filter(function (k) { return now[k]; });
                }
                if (!list || !list.length) return;
                if (!Array.isArray(opts.servers)) opts.servers = [];
                var have = {};
                opts.servers.forEach(function (s) { if (s && typeof s === "object") have[addrOf(s)] = true; });
                list.forEach(function (s) {
                    if (have[key(s.addr)]) return;
                    have[key(s.addr)] = true;
                    g.added.push(key(s.addr));
                    opts.servers.push(legacy ? { serverName: s.name, serverAddress: s.addr, hideAddress: s.hide }
                        : { addr: s.addr, name: s.name, hideAddr: s.hide });
                });
            }
            // Every options object set up so far
            var given = [];
            function arrived(doc) {
                list = clean(doc);
                keep = clean(doc, true);
                given.forEach(function (g) { try { add(g); } catch (e) { /* ignore */ } });
            }
            // The copy from the last visit, right away: games that read their options before the answer comes
            // (single-file WASM, 26.x) still get the defaults; the answer then updates them while it can
            var cached = storedDoc();
            if (cached) { list = clean(cached); keep = clean(cached, true); }
            var siteDoc = fetch(siteUrl.href, { credentials: "same-origin" }).then(function (res) {
                return res.ok ? res.json() : null;
            });
            ctx.site = { src: src, doc: siteDoc };              // the same answer for the beat module
            var loaded = siteDoc.then(function (doc) {
                // "degraded": the Worker couldn't read its store, so the empty list says nothing
                if (!doc || doc.degraded === true) doc = storedDoc() || doc;
                else if (doc.v === 1 && Array.isArray(doc.servers)) store(STORED, JSON.stringify({ v: 1, servers: doc.servers, servers_ad_tag: doc.servers_ad_tag === true }));
                arrived(doc);
            }).catch(function () {
                arrived(storedDoc());
            });
            ctx.waitFor(Promise.race([loaded, new Promise(function (resolve) { setTimeout(resolve, 1500); })]));
            function setup(legacy) {
                return function (opts) {
                    var g = { opts: opts, legacy: legacy, added: [] };
                    given.push(g);
                    add(g);
                };
            }
            // A client whose own saved list gets the defaults (clients.yaml server_list, below) doesn't get them in its
            // options too: it ignores them (1.7.10) or would show them twice (1.14.4 reads the option).
            var serverList = ctx.build.server_list && typeof ctx.build.server_list === "object" ? ctx.build.server_list : {};
            if (serverList.format !== "servers.dat") ctx.onX18(setup(false));
            // Never in the 1.5.2 family's options: deleting a default from its list makes the game drop one of the
            // player's own saved servers on the next save (reproduced on the real 1.5.2 build; the 1.5.2 and 1.6.4
            // builds save from index <number of option servers> on). They go into its saved list instead (below).

            // Eaglercraft 26.x never reads the options' servers: like the real game it keeps servers.dat (NBT
            // {servers: [{name, ip}]}) in its world storage, read each time Multiplayer opens. The defaults go
            // in there, each one once (a player who deletes one doesn't get it back); one the panel drops comes
            // out again unless the player renamed it. Without a servers.dat the game shows its own built-in
            // server; once this writes one, the list is what's in it.
            // serversdat-rules:start (pure functions; test/runtime-worlds.test.mjs and test/runtime-servers.test.mjs run them)
            // The same reader and writer serve 26.x's servers.dat, 1.7.10's and 1.14.4's, and the settings 1.5.2 and 1.6.4
            // keep in _eaglercraft.g (a root compound whose "servers" list is the saved server list).
            // {entries: [{raw: Uint8Array (the compound's payload), name, ip}], rest: [Uint8Array (other root tags)],
            //  head: Uint8Array (the root tag and its name), at: where the list was among the other tags (-1: none)}, or null.
            // Strings are Java's modified UTF-8 (what the games read and write; an emoji is two 3-byte halves there).
            function serversDatUtf(s) {
                var out = [];
                for (var i = 0; i < s.length; i++) {
                    var c = s.charCodeAt(i);
                    if (c >= 1 && c < 0x80) out.push(c);
                    else if (c < 0x800) out.push(0xc0 | (c >> 6), 0x80 | (c & 63));
                    else out.push(0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63));
                }
                return out;
            }
            function serversDatRead(b) {
                var p = 0;
                function need(n) { if (p + n > b.length) throw new Error("short"); }
                function u16() { need(2); var v = (b[p] << 8) | b[p + 1]; p += 2; return v; }
                function i32() { need(4); var v = (b[p] << 24) | (b[p + 1] << 16) | (b[p + 2] << 8) | b[p + 3]; p += 4; return v; }
                function str() {
                    var n = u16(), end = p + n, s = "";
                    need(n);
                    while (p < end) {
                        var c = b[p++];
                        if (c >= 0xe0 && p + 2 <= end) { c =((c & 15) << 12) | ((b[p] & 63) << 6) | (b[p + 1] & 63); p += 2; }
                        else if (c >= 0xc0 && p < end) { c = ((c & 31) << 6) | (b[p] & 63); p += 1; }
                        s += String.fromCharCode(c);
                    }
                    return s;
                }
                function len() { var n = i32(); if (n < 0) throw new Error("len"); return n; }
                function skip(type, depth) {
                    if (depth > 32) throw new Error("deep");
                    var n;
                    if (type === 1) { need(1); p += 1; } else if (type === 2) { need(2); p += 2; } else if (type === 3 || type === 5) { need(4); p += 4; }
                    else if (type === 4 || type === 6) { need(8); p += 8; } else if (type === 7) { n = len(); need(n); p += n; }
                    else if (type === 8) { n = u16(); need(n); p += n; } else if (type === 11) { n = len(); need(n * 4); p += n * 4; }
                    else if (type === 12) { n = len(); need(n * 8); p += n * 8; }
                    else if (type === 9) { need(1); var t = b[p++]; n = len(); for (var i = 0; i < n; i++) skip(t, depth + 1); }
                    else if (type === 10) { for (;;) { need(1); var k = b[p++]; if (k === 0) break; str(); skip(k, depth + 1); } }
                    else throw new Error("tag");
                }
                try {
                    need(3);
                    if (b[p++] !== 10) return null;
                    str();
                    var out = { entries: [], rest: [], head: b.subarray(0, p), at: -1 };
                    for (;;) {
                        need(1);
                        var start = p, type = b[p++];
                        if (type === 0) break;
                        var key = str();
                        if (key === "servers" && type === 9) {
                            if (out.at >= 0) return null;                   // two lists: not something to edit
                            out.at = out.rest.length;
                            need(1);
                            var et = b[p++], n = len();
                            if (n && et !== 10) return null;
                            for (var i = 0; i < n; i++) {
                                var s = p, e = { name: "", ip: "" };
                                for (;;) {
                                    need(1);
                                    var t = b[p++];
                                    if (t === 0) break;
                                    var k = str();
                                    if (t === 8 && (k === "name" || k === "ip")) e[k] = str();
                                    else skip(t, 1);
                                }
                                e.raw = b.subarray(s, p);
                                out.entries.push(e);
                            }
                        } else {
                            skip(type, 0);
                            out.rest.push(b.subarray(start, p));
                        }
                    }
                    return out;
                } catch (e) { return null; }
            }
            // hide: true/false adds hideAddress (1.5.2 and 1.6.4 write it for every server); undefined leaves it out
            function serversDatEntry(name, ip, hide) {
                var out = [];
                function s(v) { var t = serversDatUtf(v); out.push(t.length >> 8, t.length & 255); for (var i = 0; i < t.length; i++) out.push(t[i]); }
                out.push(8); s("name"); s(name);
                out.push(8); s("ip"); s(ip);
                if (hide !== undefined) { out.push(1); s("hideAddress"); out.push(hide ? 1 : 0); }
                out.push(0);
                return new Uint8Array(out);
            }
            // the other root tags as they were (byte for byte), the list where it was (or last)
            function serversDatWrite(doc) {
                var at = doc.at >= 0 && doc.at <= doc.rest.length ? doc.at : doc.rest.length;
                var parts = [doc.head || new Uint8Array([10, 0, 0])].concat(doc.rest.slice(0, at));
                var n = doc.entries.length, head = [9, 0, 7];
                "servers".split("").forEach(function (c) { head.push(c.charCodeAt(0)); });
                head.push(n ? 10 : 0, n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
                parts.push(new Uint8Array(head));
                doc.entries.forEach(function (e) { parts.push(e.raw); });
                parts = parts.concat(doc.rest.slice(at));
                parts.push(new Uint8Array([0]));
                var size = 0, at = 0;
                parts.forEach(function (x) { size += x.length; });
                var all = new Uint8Array(size);
                parts.forEach(function (x) { all.set(x, at); at += x.length; });
                return all;
            }
            // doc: what servers.dat holds (or null: none yet); list: the defaults now [{name, addr}];
            // given: {key: name} every default put in before; withHide: new entries say hideAddress (1.5.2, 1.6.4).
            // Returns {doc, given, changed}.
            // keep: the defaults of every client sharing this save (default: list). Only a default in none of them comes out.
            function serversDatMerge(doc, list, given, withHide, keep) {
                var k = function (a) { return String(a || "").trim().toLowerCase().replace(/\/+$/, ""); };
                doc = doc ? { entries: doc.entries.slice(), rest: doc.rest, head: doc.head, at: doc.at } : { entries: [], rest: [] };
                var now = {}, changed = false, out = {};
                (keep || list).forEach(function (s) { now[k(s.addr)] = s; });
                Object.keys(given).forEach(function (key) { if (now[key]) out[key] = given[key]; });
                doc.entries = doc.entries.filter(function (e) {
                    var key = k(e.ip);
                    if (given[key] === undefined || now[key] || e.name !== given[key]) return true;
                    changed = true;
                    return false;
                });
                var have = {};
                doc.entries.forEach(function (e) { have[k(e.ip)] = true; });
                list.forEach(function (s) {
                    var key = k(s.addr);
                    if (have[key] || given[key] !== undefined) return;
                    have[key] = true;
                    doc.entries.push({ name: s.name, ip: s.addr, raw: serversDatEntry(s.name, s.addr, withHide ? s.hide === true : undefined) });
                    out[key] = s.name;
                    changed = true;
                });
                return { doc: doc, given: out, changed: changed };
            }
            // serversdat-rules:end
            ctx.serversDat = { read: serversDatRead, write: serversDatWrite };
            if (typeof window.__eaglerBoot === "function" && ctx.worldsStore) {
                var vfs = ctx.worldsStore, GIVEN = "xl-servers-dat";
                // after the worlds module has moved an older list's servers.dat in
                Promise.all([loaded, ctx.worldsReady]).then(function () {
                    if (!list) return;
                    var given = {};
                    try { var g = JSON.parse(ctx.stored(GIVEN)); if (g && typeof g === "object" && !Array.isArray(g)) given = g; } catch (e) { /* none yet */ }
                    return vfs.open(vfs.db, true).then(function (db) {
                        var tx = db.transaction("filesystem", "readwrite"), st = tx.objectStore("filesystem");
                        return vfs.req(st.get(["servers.dat"])).then(function (rec) {
                            var doc = rec && rec.data ? serversDatRead(new Uint8Array(rec.data)) : null;
                            if (rec && rec.data && !doc) return;            // not a servers.dat this can read: left alone
                            var m = serversDatMerge(doc, list, given, undefined, keep);
                            if (m.changed) st.put({ path: "servers.dat", data: serversDatWrite(m.doc).buffer });
                            return vfs.done(tx).then(function () { ctx.store(GIVEN, JSON.stringify(m.given)); });
                        }).then(function () { db.close(); }, function () { db.close(); });
                    });
                }).catch(function () { /* the game's own list stays */ });
            }

            // ---- clients that keep their server list in their own storage (clients.yaml server_list, research J3/K6).
            // The defaults become ordinary saved servers, with the same rules as 26.x: each one is added once (one the
            // player deletes stays deleted), the player's own entries are never touched, one the panel drops comes out
            // unless the player renamed it, and every other byte of the file stays as it was. Done before the game
            // reads it, under the Web Lock "xl-db:<where>" (skipped while something else holds it), and never later
            // than 3 s into the boot: a list the game had already read would be lost on its next save.
            //   {format: g, key: <localStorage key>}  1.5.2 and 1.6.4: base64 of an uncompressed NBT compound, their
            //     settings, whose "servers" list is the saved list (checked in both built clients: options are read only
            //     where present, so a file holding just the list is fine); entries {name, ip, hideAddress}.
            //   {format: servers.dat, db: <IndexedDB>, path: <file>}  1.7.10 (mc/servers.dat) and 1.14.4 (run/servers.dat):
            //     uncompressed NBT {servers: [{name, ip, ...}]} in the game's "filesystem" store, read when Multiplayer
            //     opens. 1.14.4's own sponsor entry is the game's (it adds it itself, never saved): left alone.
            var slKey = serverList.format === "g" && typeof serverList.key === "string" && /^[A-Za-z0-9_.-]{1,80}$/.test(serverList.key) ? serverList.key : null;
            var slDb = serverList.format === "servers.dat" && typeof serverList.db === "string" && /^[A-Za-z0-9_.-]{1,120}$/.test(serverList.db) &&
                typeof serverList.path === "string" && /^[A-Za-z0-9_.-]{1,40}(\/[A-Za-z0-9_.-]{1,40}){0,3}$/.test(serverList.path) &&
                serverList.path.split("/").indexOf("..") < 0 && typeof indexedDB !== "undefined" && indexedDB ? serverList.db : null;
            if (slKey || slDb) {
                var slLocks = typeof navigator !== "undefined" && navigator && navigator.locks && typeof navigator.locks.request === "function" ? navigator.locks : null;
                // One record, lock and backup per save location (shared by the clients that use it; keep makes the
                // rules the same for each of them)
                var slWhere = slKey || slDb + "/" + serverList.path;
                var slLate = false, slGiven = "xl-servers-given:" + slWhere, slBackup = "xl-bak-s-" + slWhere;
                var slWait = function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };
                var slLocked = function (name, fn) {
                    if (!slLocks) return Promise.resolve().then(fn);
                    return Promise.resolve(slLocks.request(name, { mode: "exclusive", ifAvailable: true }, function (lock) { return lock ? fn() : null; }));
                };
                var slGivenNow = function () {
                    try { var g = JSON.parse(ctx.stored(slGiven)); if (g && typeof g === "object" && !Array.isArray(g)) return g; } catch (e) { /* none yet */ }
                    return {};
                };
                var slWrite = slKey ? function () {
                    if (slLate || !list) return;
                    var raw = ctx.stored(slKey), doc = null;
                    if (raw) {
                        try { doc = serversDatRead(ctx.b64ToBytes(raw)); } catch (e) { doc = null; }
                        if (!doc) return;                                  // settings this can't read: left alone
                    }
                    var m = serversDatMerge(doc, list, slGivenNow(), true, keep), out = m.changed ? ctx.bytesToB64(serversDatWrite(m.doc)) : null;
                    if (out && raw && !ctx.stored(slBackup)) ctx.store(slBackup, raw);     // the player's settings before the first change, once
                    if (out) ctx.store(slKey, out);
                    if (!out || ctx.stored(slKey) === out) ctx.store(slGiven, JSON.stringify(m.given));     // only what really went in
                } : function () {
                    if (slLate || !list) return;
                    var path = serverList.path;
                    return new Promise(function (resolve) {
                        var r = indexedDB.open(slDb);
                        r.onupgradeneeded = function () { r.result.createObjectStore("filesystem", { keyPath: ["path"] }); };   // the game's own layout
                        r.onerror = r.onblocked = function () { resolve(); };
                        r.onsuccess = function () {
                            var db = r.result, m = null;
                            if (!db.objectStoreNames.contains("filesystem") || slLate) { db.close(); return resolve(); }
                            var tx = db.transaction("filesystem", "readwrite"), st = tx.objectStore("filesystem"), g = st.get([path]);
                            g.onsuccess = function () {
                                var rec = g.result, doc = rec && rec.data ? serversDatRead(new Uint8Array(rec.data)) : null;
                                if (rec && rec.data && !doc) return;               // not a servers.dat this can read: left alone
                                m = serversDatMerge(doc, list, slGivenNow(), false, keep);
                                if (m.changed && rec && rec.data && !ctx.stored(slBackup)) ctx.store(slBackup, ctx.bytesToB64(new Uint8Array(rec.data)));    // once
                                if (m.changed) st.put({ path: path, data: serversDatWrite(m.doc).buffer });
                            };
                            tx.oncomplete = function () { if (m) ctx.store(slGiven, JSON.stringify(m.given)); db.close(); resolve(); };
                            tx.onerror = tx.onabort = function () { db.close(); resolve(); };
                        };
                    });
                };
                // "xl-servers:<where>" is held (shared) by every game tab using this save while it's open, so a write only
                // happens when no other tab has the list in memory (an open tab's next save would undo it); "xl-db:<where>"
                // keeps it off a restore of that database.
                var slHold = function () {
                    if (!slLocks) return;
                    Promise.resolve(slLocks.request("xl-servers:" + slWhere, { mode: "shared" }, function () { return new Promise(function () {}); }))
                        .catch(function () { /* nothing to hold */ });
                };
                ctx.waitFor(Promise.race([
                    Promise.race([loaded, slWait(1500)]).then(function () {
                        return slLocked("xl-servers:" + slWhere, function () { return slLocked("xl-db:" + (slKey || slDb), slWrite); });
                    }).then(slHold, slHold),
                    slWait(3000).then(function () { slLate = true; })
                ]));
            }
        } },

        // Mods (MOD-INJECTION-RESEARCH; Preston, 2026-11-20: allowed, at the player's own risk). A build's mod loader
        // (EaglerForge's ModLoader, and EaglerForgeInjector's) skips every mod while window.noLoadMods is true: ?mod= links,
        // eaglercraftXOpts.Mods and the mods the player added in its mod manager (kept in the browser). It's true from here
        // on, for every build, unless this build has a loader (__xlBuild.mods, clients.yaml mods:) and site.json says mods
        // are allowed (the admin panel's "Mods allowed"), read before the game boots: the boot waits at most 1.5 s, as for the
        // servers. No answer in time, a degraded or missing site.json: off for this page load. Nothing in the page can turn
        // it back on, and #xl= can't either (its flags only turn things off).
        { name: "mods", setup: function (ctx) {
            // mods-rules:start (test/runtime-mods.test.mjs runs these)
            function modsOn(build, doc) {
                return Boolean(build) && (build.mods === "eaglerforge" || build.mods === "eaglerpl") && Boolean(doc) && doc.v === 1 && doc.mods === true && doc.degraded !== true;
            }
            // mods-rules:end
            var off = true, decided = false;
            // noLoadMods: EaglerForge. noLoadPlugins: EaglerReborn's EaglerPL, which reads it on every load (?plugin= links,
            // eaglercraftXOpts.plugins, the plugins kept in the browser and its in-game plugin manager). Both follow one switch.
            ["noLoadMods", "noLoadPlugins"].forEach(function (name) {
                try {
                    Object.defineProperty(window, name, { configurable: false, enumerable: true,
                        get: function () { return off; }, set: function () { /* only site.json decides */ } });
                } catch (e) {
                    try { window[name] = true; } catch (e2) { /* can't be set: the Worker still strips mod links */ }
                }
            });
            ctx.mods = function () { return !off; };
            // The Mods page's lock (pages module, modsPage): held while this game runs, so its list is never written under it
            var modsId = ctx.build && ctx.build.mods === "eaglerpl" ? "pl" : ctx.build && ctx.build.mods === "eaglerforge" ? (/-u48$/.test(String(ctx.build.client)) ? "efi" : "ef") : null;
            if (modsId && navigator.locks && typeof navigator.locks.request === "function") {
                try { navigator.locks.request("xl-mods:" + modsId, function () { return new Promise(function () { /* until the tab closes */ }); }).catch(function () { /* no lock */ }); } catch (e) { /* no lock */ }
            }
            // EaglerForgeInjector shows its mod manager before every start; once the player keeps mods on the Mods page, skip it
            if (modsId === "efi") {
                var managed = false;
                try { managed = JSON.parse(localStorage.getItem("xl-mods-own:efi") || "[]").length > 0; } catch (e) { /* no */ }
                if (managed) ctx.onX18(function (opts) { opts.noInitialModGui = true; });
            }
            if (!ctx.build || !modsOn(ctx.build, { v: 1, mods: true }) || !ctx.site) return;
            ctx.waitFor(Promise.race([
                ctx.site.doc.then(function (doc) { if (!decided && modsOn(ctx.build, doc)) off = false; }),
                new Promise(function (resolve) { setTimeout(resolve, 1500); })
            ]).then(function () { decided = true; }, function () { decided = true; }));
        } },

        // Phase 2: a launch banner on a play host. The launcher's sessionStorage (the join module) isn't this tab's there, so
        // the link carries the banner's id (#xl= join), looked up in site.json's launch banners: only an address the admin
        // panel published, and only when the launcher sent the player here (its address is the referrer). A link from
        // anywhere else, a reload or an unknown id joins nothing. The boot waits at most 1.5 s, like the servers module.
        // The tab disguise (testing site only, from the launcher's link #xl= "cl"): this page's own tab shows its title and
        // icon instead of the game's, and keeps them when the game changes its title later. Not inside the launcher's frame,
        // where the launcher's tab already shows them.
        { name: "cloak", setup: function (ctx) {
            var c = ctx.launch && ctx.launch.cl;
            if (!c || window.top !== window) return;
            var busy = false;
            function put() {
                if (busy || !document.head) return;
                busy = true;
                try {
                    if (document.title !== c.t) document.title = c.t;
                    var mine = document.getElementById("xl-cloak-icon");
                    Array.prototype.forEach.call(document.querySelectorAll('link[rel~="icon"]'), function (l) { if (l !== mine) l.remove(); });
                    if (!mine) {
                        mine = document.createElement("link");
                        mine.id = "xl-cloak-icon";
                        mine.rel = "icon";
                        document.head.appendChild(mine);
                    }
                    if (mine.getAttribute("href") !== c.i) mine.setAttribute("href", c.i);
                } catch (e) { /* the page keeps its own */ }
                busy = false;
            }
            put();
            function watch() {
                put();
                try { new MutationObserver(put).observe(document.head, { childList: true, subtree: true, characterData: true }); } catch (e) { /* no observer */ }
            }
            if (document.head && document.readyState !== "loading") watch();
            else document.addEventListener("DOMContentLoaded", watch);
        } },

        { name: "join-banner", setup: function (ctx) {
            var id = ctx.launch && ctx.launch.join;
            if (!id || !ctx.site || window.top !== window) return;
            var addr = null;
            ctx.onX18(function (opts) { if (addr) opts.joinServer = addr; });
            ctx.waitFor(Promise.race([ctx.site.doc.then(function (doc) {
                var home = doc && playLauncher(doc.launcher), from = "";
                if (!home) return;
                try { from = document.referrer ? new URL(document.referrer).origin : ""; } catch (e) { /* no referrer */ }
                if (from !== new URL(home).origin) return;
                (Array.isArray(doc.banners) ? doc.banners : []).forEach(function (b) {
                    if (b && b.id === id && b.type === "server" && b.action === "launch" && typeof b.target === "string" &&
                        /^wss:\/\/[a-z0-9.-]{1,253}(:[0-9]{1,5})?(\/[A-Za-z0-9._~\/-]{0,100})?$/i.test(b.target)) addr = b.target;
                });
            }), new Promise(function (resolve) { setTimeout(resolve, 1500); })]));
        } },

        // "Join a server" in the launcher (2026-11-25): the address it sent (#xl= ja), joined only when the launcher's own page
        // sent the player here (its address is the referrer, as for launch banners) and this is the top page. A link from
        // anywhere else, a reload or a bad address joins nothing. The boot waits at most 1.5 s for site.json, like the others.
        { name: "join-address", setup: function (ctx) {
            var want = ctx.launch && ctx.launch.ja;
            if (!want || !JOIN_ADDR.test(want) || !ctx.site || window.top !== window) return;
            var addr = null;
            ctx.onX18(function (opts) { if (addr) opts.joinServer = addr; });
            ctx.waitFor(Promise.race([ctx.site.doc.then(function (doc) {
                var home = doc && playLauncher(doc.launcher), from = "";
                if (!home) return;
                try { from = document.referrer ? new URL(document.referrer).origin : ""; } catch (e) { /* no referrer */ }
                if (from === new URL(home).origin) addr = want;
            }), new Promise(function (resolve) { setTimeout(resolve, 1500); })]));
        } },

        // Java servers (Wispcraft; Preston 2026-12-06). Wispcraft (MercuryWorkshop, ISC, with epoxy-tls under AGPL-3.0:
        // _runtime/wispcraft/LICENSES.txt) lets a 1.8.8 or 1.12.2 EaglercraftX-family game join normal Java Edition servers
        // through a Wisp server, with Microsoft sign-in done on Microsoft's own page (its tokens kept in this browser by
        // Wispcraft itself: wispcraft_accounts). Off unless the launcher's Settings turned it on: the launch link's "w" is the
        // Wisp server picked there, used only when the launcher sent the player here (its address, or this page's own for a
        // game in the launcher's frame, is the referrer), never from a link anywhere else. Our own copy (_runtime/wispcraft/,
        // checked against its pinned SHA-256 before it runs) goes in before the game boots, the way the build's own scripts
        // would: a build that already has Wispcraft (Treasure Client: window.wispcraft, or eaglercraftXOpts already hooked) is
        // left alone. The boot waits at most 20 s for it; anything that fails starts the game without it.
        { name: "wispcraft", setup: function (ctx) {
            // wisp-rules:start (test/wispcraft.test.mjs runs these; the launcher's js/wisp.js has the same wispUrl)
            var WISP_FILE = "wispcraft-64077e4.js";
            var WISP_SHA256 = "2dfe0b45fa387f80cbf9ad4075cab9b093705c46388fff32bbdb7492d36c70a2";
            var WISP_MC = ["1.8.8", "1.12.2"];
            // A Wisp server address: wss:// only, a host name, no user, query or fragment; at most 200 characters. Else null.
            function wispUrl(v) {
                if (typeof v !== "string" || v.length > 200 || /[\s\\?#@%]/.test(v)) return null;
                var u;
                try { u = new URL(v); } catch (e) { return null; }
                if (u.protocol !== "wss:" || u.username || u.password || u.search || u.hash || !/^[a-z0-9.-]{1,253}$/.test(u.hostname) ||
                    !/^[A-Za-z0-9._~\/-]*$/.test(u.pathname)) return null;
                return u.href;
            }
            // The Wisp server to use, or null: o = {want (the link's w), mc (this build's: 1.8.8 and 1.12.2 are EaglercraftX
            // builds, which take window.eaglercraftXOpts), bundled (the build has its own Wispcraft), from (the referrer's
            // origin), own (this page's origin), home (site.json "launcher" origin, or null)}
            function wispDecide(o) {
                var url = wispUrl(o && o.want);
                if (!url || WISP_MC.indexOf(String(o.mc)) === -1 || o.bundled) return null;
                return o.from && (o.from === o.own || (o.home && o.from === o.home)) ? url : null;
            }
            // Wispcraft sends a fetch that fails (CORS, a blocked host) again through the Wisp server. Never ours (this site's
            // own addresses: our stats and pages) or Google Analytics: a blocked one stays blocked.
            function wispRetryOk(url, ours) {
                var u;
                try { u = new URL(String(url), ours[0]); } catch (e) { return false; }
                if (u.protocol !== "https:" && u.protocol !== "http:") return false;
                if (ours.indexOf(u.origin) !== -1) return false;
                return !/(^|\.)(google-analytics\.com|googletagmanager\.com|analytics\.google\.com|doubleclick\.net)$/i.test(u.hostname);
            }
            // The page's query without "wisp" (Wispcraft would take a server from ?wisp= over ours), or null when there is none
            function wispQueryWithout(search) {
                var q;
                try { q = new URLSearchParams(search || ""); } catch (e) { return null; }
                if (!q.has("wisp")) return null;
                q.delete("wisp");
                var s = q.toString();
                return s ? "?" + s : "";
            }
            function wispHex(buf) {
                var b = new Uint8Array(buf), out = "";
                for (var i = 0; i < b.length; i++) out += (b[i] < 16 ? "0" : "") + b[i].toString(16);
                return out;
            }
            // wisp-rules:end
            var want = ctx.launch && ctx.launch.w;
            XL.wisp = "off";
            if (!want || !wispUrl(want)) return;
            // Already there: Wispcraft's global, or eaglercraftXOpts hooked by something before us (Wispcraft's own hook)
            var desc = null;
            try { desc = Object.getOwnPropertyDescriptor(window, "eaglercraftXOpts"); } catch (e) { /* none */ }
            var bundled = typeof window.wispcraft !== "undefined" || Boolean(desc && (desc.get || desc.set));
            var src = runtimeSrc(), fileUrl = null;
            try { fileUrl = src ? new URL("wispcraft/" + WISP_FILE, src) : null; } catch (e) { fileUrl = null; }
            if (!fileUrl || fileUrl.origin !== location.origin || !window.crypto || !crypto.subtle) return;
            var from = "";
            try { from = document.referrer ? new URL(document.referrer).origin : ""; } catch (e) { /* no referrer */ }
            var facts = { want: want, mc: ctx.build && ctx.build.mc, bundled: bundled, from: from, own: location.origin, home: null };
            if (bundled) XL.wisp = "bundled";
            if (WISP_MC.indexOf(String(facts.mc)) === -1 || bundled || !from) return;
            var decided = false;
            var home = from === location.origin ? Promise.resolve(null) : !ctx.site ? Promise.resolve(null) : ctx.site.doc.then(function (doc) {
                var h = doc && playLauncher(doc.launcher);
                return h ? new URL(h).origin : null;
            }, function () { return null; });
            var job = home.then(function (h) {
                facts.home = h;
                var url = wispDecide(facts);
                if (!url) return null;                      // not sent by the launcher: not even downloaded
                return fetch(fileUrl.href, { credentials: "same-origin" }).then(function (res) {
                    if (!res.ok) throw new Error("wispcraft " + res.status);
                    return res.arrayBuffer();
                }).then(function (buf) {
                    return crypto.subtle.digest("SHA-256", buf).then(function (sum) {
                        if (wispHex(sum) !== WISP_SHA256) throw new Error("wispcraft checksum");
                        return { url: url, code: new TextDecoder("utf-8").decode(buf) };
                    });
                });
            }).then(function (got) {
                if (!got || decided) return;
                // ?wisp= would win over the server picked in the launcher: out of the address first, or no Wispcraft
                var rest = wispQueryWithout(location.search);
                if (rest !== null) history.replaceState(history.state, "", location.pathname + rest + location.hash);
                if (wispQueryWithout(location.search) !== null) return;
                var nativeAdd = window.addEventListener, nativeFetch = window.fetch;
                // Most builds set their options as the page loads, just before main(): Wispcraft's setter takes them then.
                // A build that set them already gets them set again, through it.
                var opts = window.eaglercraftXOpts;
                var now = Object.getOwnPropertyDescriptor(window, "eaglercraftXOpts");
                if (now && (now.get || now.set) || typeof window.wispcraft !== "undefined") { XL.wisp = "bundled"; return; }
                // Wispcraft reads its server from localStorage "wispcraft_wispurl" once, as it starts: ours for that moment,
                // then the player's own value (or none) back, so a Treasure Client game keeps its own choice
                var KEY = "wispcraft_wispurl", before = localStorage.getItem(KEY);
                localStorage.setItem(KEY, got.url);
                var ok = false;
                try {
                    var el = document.createElement("script");
                    el.textContent = got.code + "\n//# sourceURL=" + fileUrl.href;
                    (document.head || document.documentElement).appendChild(el);
                    ok = typeof window.wispcraft === "object" && window.wispcraft !== null;
                } finally {
                    if (before === null) localStorage.removeItem(KEY); else localStorage.setItem(KEY, before);
                }
                if (!ok) { XL.wisp = "failed"; return; }
                // The game's own options object, kept (Wispcraft's setter adds its "Wispcraft Settings" server to it)
                if (opts && typeof opts === "object") window.eaglercraftXOpts = opts;
                // Wispcraft's addEventListener drops the third argument (capture, passive, once): only keydown goes through it
                // (its settings window pauses the game's keys), everything else keeps its options
                var wispAdd = window.addEventListener, wispFetch = window.fetch;
                window.addEventListener = function (type, listener, options) {
                    return type === "keydown" ? wispAdd.call(window, type, listener) : nativeAdd.call(window, type, listener, options);
                };
                var ours = [location.origin];
                if (facts.home) ours.push(facts.home);
                if (typeof window.__xlFiles === "string") { try { ours.push(new URL(window.__xlFiles).origin); } catch (e) { /* none */ } }
                window.fetch = function (input, init) {
                    var url = typeof input === "string" ? input : input && typeof input.url === "string" ? input.url : String(input);
                    return wispRetryOk(url, ours) ? wispFetch.call(window, input, init) : nativeFetch.call(window, input, init);
                };
                XL.wisp = "on";
            }).catch(function () { XL.wisp = "failed"; });
            ctx.waitFor(Promise.race([job, new Promise(function (resolve) { setTimeout(resolve, 20000); })]).then(function () { decided = true; }));
            // The build's own server list (opts module) replaces the one Wispcraft added its entry to: put "Wispcraft Settings"
            // (sign in with Microsoft, its Wisp server) back at the top, as Wispcraft has it
            ctx.onX18(function (o) {
                if (XL.wisp !== "on" || !o || typeof o !== "object") return;
                if (!Array.isArray(o.servers)) o.servers = [];
                if (!o.servers.some(function (s) { return s && s.addr === "settings://"; })) o.servers.unshift({ addr: "settings://", name: "Wispcraft Settings" });
            });
        } },

        // Settings namespaces (research J5). 1.8, 1.7.10 and 26.x keep settings (.g), profile (.p), servers (.s) and relays
        // (.r) under the same localStorage names, so each overwrites the others'. From now on the game's own save hook
        // records which client last wrote each one ("xl-ls-owner": {"<namespace>.<name>": {c: client, t: seconds}}).
        // The split itself waits for proof that a build honours localStorageNamespace (PHASE-1-3-PLAN step 13): a build
        // whose __xlBuild has ls_ns {from, to} gets namespace "to", filled once from "from" (lsSplit: copy, never move,
        // never .c, a backup first, under the Web Lock "xl-ls-<to>"). No build has ls_ns yet, so nothing moves today.
        { name: "ls-owner", setup: function (ctx) {
            var client = String(ctx.build.client || ""), OWNER = "xl-ls-owner";
            if (!/^[a-z0-9][a-z0-9._-]{0,63}$/.test(client)) return;
            var seen = null, split = ctx.build.ls_ns, NS = /^_eaglercraft[A-Za-z0-9_.-]{0,40}$/;
            var locks = typeof navigator !== "undefined" && navigator && navigator.locks && typeof navigator.locks.request === "function" ? navigator.locks : null;
            if (split && typeof split === "object" && NS.test(split.from) && NS.test(split.to) && split.from !== split.to) {
                ctx.waitFor(lsSplit({ storage: localStorage, locks: locks, now: function () { return Date.now(); } }, split.from, split.to)
                    .then(function (ok) { if (ok) ctx.onX18(function (opts) { opts.localStorageNamespace = split.to; }); }));
            }
            ctx.onX18(function (opts) { seen = opts; });
            ctx.addHook("localStorageSaved", function (key) {
                if (!seen || ["p", "g", "s", "r"].indexOf(key) === -1) return;
                var ns = typeof seen.localStorageNamespace === "string" && NS.test(seen.localStorageNamespace) ? seen.localStorageNamespace : "_eaglercraftX";
                var all = null;
                try { all = JSON.parse(ctx.stored(OWNER) || "{}"); } catch (e) { /* start again */ }
                if (!all || typeof all !== "object" || Array.isArray(all)) all = {};
                all[ns + "." + key] = { c: client, t: Math.floor(Date.now() / 1000) };
                ctx.store(OWNER, JSON.stringify(all));
            });
        } },

        // Username + skin from the launcher; skip the startup Edit Profile screen
        { name: "profile", setup: function (ctx) {
            var profile = ctx.launch && ctx.launch.profile;
            if (!profile) return;
            // a 1.8-style client that keeps its profile the 1.5.2 way (clients.yaml profile.format: legacy, e.g. 1.4.7:
            // base64 NBT {name, ps, cs, skins} under <namespace>.p, uncompressed; seen in what it saves)
            var legacyFormat = (ctx.build.profile || {}).format === "legacy";

            function NBT() { this.out = []; }
            NBT.prototype = {
                u8: function (v) { this.out.push(v & 255); },
                u16: function (v) { this.u8(v >> 8); this.u8(v); },
                i32: function (v) { this.u8(v >>> 24); this.u8(v >>> 16); this.u8(v >>> 8); this.u8(v); },
                str: function (s) { var b = new TextEncoder().encode(s); this.u16(b.length); for (var i = 0; i < b.length; i++) this.u8(b[i]); },
                tag: function (type, name) { this.u8(type); this.str(name); },
                byte: function (name, v) { this.tag(1, name); this.u8(v); },
                int: function (name, v) { this.tag(3, name); this.i32(v); },
                string: function (name, v) { this.tag(8, name); this.str(v); },
                bytes: function (name, b) { this.tag(7, name); this.i32(b.length); for (var i = 0; i < b.length; i++) this.out.push(b[i]); },
                compound: function (name) { this.tag(10, name); },
                compoundList: function (name, count) { this.tag(9, name); this.u8(10); this.i32(count); },
                end: function () { this.u8(0); },
                bytesOut: function () { return new Uint8Array(this.out); }
            };
            // reorder the launcher's A,R,G,B pixels: 1.8 stores A,B,G,R (A,R,G,B shows red and blue
            // swapped, seen on a real u53 build); 1.5.2 stores B,G,R,A
            function reorder(order) {
                var src = profile.argb, out = new Uint8Array(16384);
                for (var i = 0; i < 16384; i += 4) {
                    for (var k = 0; k < 4; k++) out[i + k] = src[i + order[k]];
                }
                return out;
            }

            // 1.8 family: base64(gzip(NBT)) in localStorage["<namespace>.p"]
            var x18B64 = null, savedNs = null;
            try {
                var n = new NBT(), custom = !!profile.argb;
                n.compound("");
                // Steve-only lists (clients.yaml profile.skins: steve, the EaglerPorts builds: Default, Tennis, Tuxedo, Athlete,
                // Cyclist, Boxer, Prisoner, Scottish, Developer Steve, Herobrine): each Steve/Alex pair is one skin there
                var steve = ctx.build.profile && ctx.build.profile.skins === "steve";
                n.int("presetSkin", custom ? -1 : steve ? (profile.preset < 18 ? profile.preset >> 1 : 9) : profile.preset);
                n.int("customSkin", custom ? 0 : -1);
                n.int("presetCape", 0);
                n.int("customCape", -1);
                n.string("username", profile.name);
                n.compoundList("skins", custom ? 1 : 0);
                if (custom) {
                    n.string("name", "xlauncher.png");
                    n.bytes("data", reorder([0, 3, 2, 1]));
                    n.byte("model", profile.model);
                    n.end();
                }
                n.compoundList("capes", 0);
                n.end();
                ctx.waitFor(new Response(new Blob([n.bytesOut()]).stream().pipeThrough(new CompressionStream("gzip")))
                    .arrayBuffer().then(function (buf) {
                        x18B64 = ctx.bytesToB64(new Uint8Array(buf));
                        if (savedNs && !legacyFormat) ctx.store(savedNs + ".p", x18B64);     // a game that doesn't wait for this (26.x)
                    }));
            } catch (e) { /* no CompressionStream: the 1.8 profile can't be built */ }

            // 1.5.2 family: base64(NBT), uncompressed
            function legacyB64() {
                var n = new NBT(), custom = !!profile.argb;
                n.compound("");
                n.string("name", profile.name);
                n.int("ps", custom ? -1 : ctx.build.profile && ctx.build.profile.skins === "steve" ? (profile.preset < 18 ? profile.preset >> 1 : 9) : profile.preset);
                n.int("cs", custom ? 0 : -1);
                n.int("pc", 0);
                n.int("cc", -1);
                n.int("nsi", 99);
                n.compound("skins");
                if (custom) {
                    n.compound("xlauncher.png");
                    n.bytes("data", reorder([3, 2, 1, 0]));
                    n.byte("slim", profile.model);
                    n.end();
                }
                n.end();
                n.compound("capes");
                n.end();
                n.end();
                return ctx.bytesToB64(n.bytesOut());
            }

            // Press Done on Edit Profile. Done = 200x20 button at (w/2-100, h/6+168) in scaled GUI pixels.
            function clickAt(canvas, x, y, pointer) {
                XL.clicks.push({ x: Math.round(x), y: Math.round(y), at: Date.now() });
                var types = pointer ? ["pointermove", "mousemove", "pointerdown", "mousedown", "pointerup", "mouseup"]
                    : ["mousemove", "mousedown", "mouseup"];
                types.forEach(function (type, i) {
                    setTimeout(function () {
                        var Ev = type.indexOf("pointer") === 0 && window.PointerEvent ? PointerEvent : MouseEvent;
                        canvas.dispatchEvent(new Ev(type, {
                            bubbles: true, cancelable: true, clientX: x, clientY: y, button: 0,
                            buttons: /down/.test(type) ? 1 : 0, pointerType: "mouse", isPrimary: true
                        }));
                    }, i * 50);
                });
            }

            // ---- 1.8 family
            var clicks = 0, onEditProfile = false, startupDone = false;
            ctx.addHook("localStorageLoaded", function (key) {
                if (typeof key === "string" && /\.p$/.test(key)) { if (legacyFormat) return legacyB64(); if (x18B64) return x18B64; }
            });
            // Only the Edit Profile shown at startup is pressed, and only when the screen is
            // named GuiScreenEditProfile (obfuscated clients report other names: never clicked).
            ctx.addHook("screenChanged", function (name, scaledW, scaledH, realW, realH, scaleFactor) {
                if (XL.screens.length < 50) XL.screens.push(String(name));
                var was = onEditProfile;
                onEditProfile = /GuiScreenEditProfile$/.test(String(name || ""));
                if (was && !onEditProfile) startupDone = true;
                if (!onEditProfile || startupDone || clicks >= 2) return;
                var press = function () {
                    if (!onEditProfile || clicks >= 2) return;
                    var canvas = document.querySelector("canvas");
                    if (!canvas || !realW || !realH) return;
                    clicks++;
                    var rect = canvas.getBoundingClientRect();
                    clickAt(canvas,
                        rect.left + (scaledW / 2) * scaleFactor * (rect.width / realW),
                        rect.top + (Math.floor(scaledH / 6) + 178) * scaleFactor * (rect.height / realH), true);
                    setTimeout(press, 1500);    // still there: one retry
                };
                setTimeout(press, 400);
            });
            ctx.onX18(function (opts) {
                // Clients without hooks read the saved profile instead (pre-filled; one click on Done)
                var ns = (ctx.build.profile && ctx.build.profile.ns) || opts.localStorageNamespace || "_eaglercraftX";
                if (!/^[A-Za-z0-9_.-]{1,64}$/.test(ns)) return;
                savedNs = ns;
                if (legacyFormat) ctx.store(ns + ".p", legacyB64());
                else if (x18B64) ctx.store(ns + ".p", x18B64);
            });

            // ---- ports that keep the profile their own way (clients.yaml profile.format, checked in the real builds)
            // "egp2" (1.20.6): localStorage[profile.key] = "EGP2", u16 name length, name, int preset skin, int custom skin,
            // int preset cape, int custom cape, int skin count, int cape count. A custom skin from the launcher keeps the
            // port's own skin choice (its custom skin list isn't known); the name always goes in.
            // "options" (1.14.4): lines eaglerProfileName:/eaglerProfileSkin: of the vanilla-style options file
            // profile.path in IndexedDB profile.db (written before the game reads it; the file is made if there's none).
            var pf = ctx.build.profile || {};
            if (pf.format === "egp2" && typeof pf.key === "string" && /^[A-Za-z0-9_.-]{1,80}$/.test(pf.key)) {
                (function () {
                    var old = null, b;
                    try { b = ctx.b64ToBytes(ctx.stored(pf.key) || ""); } catch (e) { b = new Uint8Array(0); }
                    if (b.length >= 6 && b[0] === 69 && b[1] === 71 && b[2] === 80 && b[3] === 50) {
                        var n = (b[4] << 8) | b[5];
                        if (b.length >= 6 + n + 16) old = b.subarray(6 + n);
                    }
                    var name = new TextEncoder().encode(profile.name), out = [69, 71, 80, 50, name.length >> 8, name.length & 255];
                    for (var i = 0; i < name.length; i++) out.push(name[i]);
                    var i32 = function (v) { out.push(v >>> 24 & 255, v >>> 16 & 255, v >>> 8 & 255, v & 255); };
                    if (profile.argb && old) {
                        for (var j = 0; j < old.length; j++) out.push(old[j]);
                    } else {
                        i32(profile.argb ? 0 : profile.preset); i32(-1);
                        if (old) { for (var k = 8; k < old.length; k++) out.push(old[k]); } else { i32(0); i32(-1); i32(0); i32(0); }
                    }
                    ctx.store(pf.key, ctx.bytesToB64(new Uint8Array(out)));
                })();
            }
            if (pf.format === "options" && typeof pf.db === "string" && /^[A-Za-z0-9_.-]{1,120}$/.test(pf.db) &&
                typeof pf.path === "string" && /^[A-Za-z0-9_.\/-]{1,80}$/.test(pf.path) && typeof indexedDB !== "undefined" && indexedDB) {
                ctx.waitFor(new Promise(function (resolve) {
                    var r = indexedDB.open(pf.db);
                    r.onupgradeneeded = function () { r.result.createObjectStore("filesystem", { keyPath: ["path"] }); };
                    r.onerror = r.onblocked = function () { resolve(); };
                    r.onsuccess = function () {
                        var db = r.result;
                        if (!db.objectStoreNames.contains("filesystem")) { db.close(); return resolve(); }
                        var tx = db.transaction("filesystem", "readwrite"), st = tx.objectStore("filesystem"), g = st.get([pf.path]);
                        g.onsuccess = function () {
                            var text = g.result && g.result.data ? new TextDecoder().decode(g.result.data) : "";
                            var set = function (key, value) {
                                var line = key + ":" + value, re = new RegExp("^" + key + ":.*$", "m");
                                text = re.test(text) ? text.replace(re, line) : text + (text && !/\n$/.test(text) ? "\n" : "") + line + "\n";
                            };
                            set("eaglerProfileName", profile.name);
                            if (!profile.argb) set("eaglerProfileSkin", String(profile.preset));
                            st.put({ path: pf.path, data: new TextEncoder().encode(text).buffer });
                        };
                        tx.oncomplete = tx.onerror = tx.onabort = function () { db.close(); resolve(); };
                    };
                }));
            }
            // "beta173" (Beta 1.7.3's own runtime: window.config, no options object, no hooks): localStorage[profile.key] =
            // base64(gzip(NBT {username})), read once when the game starts (its main() runs on window load, after this).
            // Its own rule for names: letters and digits, anything else becomes "_", 16 at most. Written right away as a
            // stored (uncompressed) gzip, which its gzip reader takes: nothing waits for this game's boot.
            // Skin (profile.skin_key): its Edit Profile keeps the preset as base64(gzip(NBT {skin: int})) under that key,
            // read at the same time. Its list is the Steve one (Default, Tennis, Tuxedo, Athlete, Cyclist, Boxer, Prisoner,
            // Scottish, Developer Steve, Herobrine, then its own extras; checked in the built js/app.js), so a launcher
            // preset is matched the profile.skins: steve way. A custom skin from the launcher leaves the game's own choice.
            if (pf.format === "beta173" && typeof pf.key === "string" && /^[A-Za-z0-9_.-]{1,80}$/.test(pf.key)) {
                (function () {
                    function gzipStored(data) {
                        var len = data.length, crc = -1;
                        for (var i = 0; i < len; i++) {
                            crc ^= data[i];
                            for (var k = 0; k < 8; k++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
                        }
                        crc = ~crc >>> 0;
                        // gzip header, one final stored block (len, ~len), the data, CRC-32 and size (little-endian)
                        var out = [31, 139, 8, 0, 0, 0, 0, 0, 0, 255, 1, len & 255, len >> 8 & 255, ~len & 255, ~len >> 8 & 255];
                        for (var j = 0; j < len; j++) out.push(data[j]);
                        out.push(crc & 255, crc >>> 8 & 255, crc >>> 16 & 255, crc >>> 24 & 255, len & 255, len >> 8 & 255, 0, 0);
                        return ctx.bytesToB64(new Uint8Array(out));
                    }
                    var name = String(profile.name || "").trim().replace(/[^A-Za-z0-9]/g, "_").slice(0, 16), n;
                    if (name) {
                        n = new NBT();
                        n.compound(""); n.string("username", name); n.end();
                        ctx.store(pf.key, gzipStored(n.bytesOut()));
                    }
                    if (!profile.argb && typeof pf.skin_key === "string" && /^[A-Za-z0-9_.-]{1,80}$/.test(pf.skin_key) && pf.skin_key !== pf.key) {
                        n = new NBT();
                        n.compound(""); n.int("skin", pf.skins === "steve" ? (profile.preset < 18 ? profile.preset >> 1 : 9) : profile.preset); n.end();
                        ctx.store(pf.skin_key, gzipStored(n.bytesOut()));
                    }
                })();
            }

            // ---- 1.5.2 family: no screen hook, so Done is pressed only when the startup Edit
            // Profile is recognised on screen (its WebGL canvas is kept readable for that)
            ctx.onLegacy(function () {
                ctx.store("_eaglercraft.p", legacyB64());
                var proto = HTMLCanvasElement.prototype, originalGetContext = proto.getContext;
                proto.getContext = function (type, attrs) {
                    if (/^(webgl2?|experimental-webgl)$/.test(String(type))) {
                        attrs = Object.assign({}, attrs, { preserveDrawingBuffer: true });
                        proto.getContext = originalGetContext;     // only the game's own context
                    }
                    return originalGetContext.call(this, type, attrs);
                };
                setTimeout(function () { proto.getContext = originalGetContext; }, 60000);

                var probe = document.createElement("canvas");
                probe.width = probe.height = 1;
                var probeCtx = probe.getContext("2d", { willReadFrequently: true });
                var started = Date.now(), seen = 0, clicks = 0;
                var grey = function (p) { var a = (p[0] + p[1] + p[2]) / 3; return Math.abs(p[0] - p[1]) < 25 && p[2] - p[0] < 70 && a > 55 && a < 215; };
                var dark = function (p) { return (p[0] + p[1] + p[2]) / 3 < 80; };
                var timer = setInterval(function () {
                    if (clicks >= 2 || Date.now() - started > 120000) return clearInterval(timer);
                    var canvas = null, all = document.querySelectorAll("canvas");
                    for (var i = 0; i < all.length; i++) if (all[i].width >= 320) { canvas = all[i]; break; }
                    var showing = false, l = null;
                    if (canvas) {
                        // same GUI scale as the game (ScaledResolution, automatic GUI scale)
                        var dpr = window.devicePixelRatio || 1, baseW = canvas.width / dpr, baseH = canvas.height / dpr, s = 1;
                        while (baseW / (s + 1) >= 320 && baseH / (s + 1) >= 240) s++;
                        l = { s: s, dpr: dpr, baseW: baseW, w: Math.ceil(baseW / s), h: Math.ceil(baseH / s) };
                        var k = s * dpr, top = Math.floor(l.h / 6), mid = l.w / 2;
                        var px = function (x, y) {
                            probeCtx.clearRect(0, 0, 1, 1);
                            probeCtx.drawImage(canvas, Math.floor(x * k), Math.floor(y * k), 1, 1, 0, 0, 1, 1);
                            return probeCtx.getImageData(0, 0, 1, 1).data;
                        };
                        try {
                            // Done (w/2-100, h/6+168), Add Skin (w/2-21, h/6+110), Clear List (w/2+50,
                            // h/6+110, 72 wide) on dark dirt. On the title screen the top-left corner is
                            // sky and nothing reaches w/2+115 at that height.
                            showing = grey(px(mid - 96, top + 171)) && grey(px(mid + 96, top + 171)) &&
                                grey(px(mid - 17, top + 120)) && grey(px(mid + 115, top + 120)) &&
                                dark(px(4, 4)) && dark(px(4, top + 171)) && dark(px(l.w - 4, top + 171));
                        } catch (e) { showing = false; }
                    }
                    if (!showing) {
                        if (clicks > 0) clearInterval(timer);
                        seen = 0;
                        return;
                    }
                    if (++seen < 2) return;
                    seen = -6;      // after a press, wait ~1.5 s before trying once more
                    clicks++;
                    var rect = canvas.getBoundingClientRect(), css = rect.width / l.baseW;
                    clickAt(canvas, rect.left + (l.w / 2) * l.s * css,
                        rect.top + (Math.floor(l.h / 6) + 178) * l.s * css, false);
                }, 250);
            });
        } },

        // In-game overlay: small readouts on the player's own screen, each one turned on or off in the
        // launcher's Settings ("In-game overlay") or its game menu. Off until the player turns it on.
        // Each readout is its own widget. Layout modes: preset (all in one box in a corner), free (drag
        // anywhere), grid (drag, snapping to a grid) and snap (drag, sticking to the other widgets' edges
        // and the screen's edges and centre lines, to stack them into groups). Spots are kept as fractions
        // of the game area, so they survive resizes and other screens, and never end up off screen.
        // Dragging happens only in Edit layout, opened from the launcher's game menu; outside it the widgets
        // never take the mouse or keys. Settings: one JSON key, "xl-hud" (versioned; older ones converted),
        // the same one the launcher keeps when the games are on its domain, so a change in the launcher
        // reaches a game in another tab too ("storage" event). In the launcher's frame they also come as
        // {xl: "hud", cmd: "config", value}; {xl: "hud", cmd: "edit", value: true|false} opens and closes Edit
        // layout, and what the player arranges goes back as {xl: "hud-saved", value}. In a bare tab Alt+H
        // turns it on and off. It only reads: frames the game draws, the position packets the game already
        // sends (singleplayer worker or server connection), and the page's own key and mouse events. It never
        // sends anything to a server and never stops an event, except Alt+H and, while Edit layout is open,
        // everything. Ping (1.8 servers): the latency the server puts in its own tab list, read from the frames the
        // game receives (test/runtime-hud.test.mjs replays hand-built ones; no real server was used).
        { name: "hud", setup: function (ctx) {
            var KEY = "xl-hud";
            // hud-rules:start (the launcher has the same functions; test/worker.test.mjs runs both)
            var HUD_ITEMS = ["fps", "coords", "facing", "speed", "cps", "keys", "session", "clock", "ping",
                "frame", "memory", "device", "screen", "nether", "chunk", "distance", "server", "date", "battery",
                "health", "food", "xp", "effects", "tps", "worldtime", "weather", "fpsjoin", "pingjoin"];
            var HUD_MODES = ["preset", "free", "grid", "snap"];   // preset: all in one box in a corner
            var HUD_GRID = { s: 8, m: 16, l: 32 };                 // grid steps in px
            var HUD_SNAP = 6;                                      // px: how near an edge has to come to stick
            var HUD_MARGIN = 6, HUD_GAP = 2;
            var HUD_DEFAULTS = { v: 2, on: false, fps: true, coords: true, facing: true, speed: false, cps: false, keys: false,
                session: false, clock: false, ping: false, frame: false, memory: false, device: false, screen: false, nether: false,
                    chunk: false, distance: false, server: false, date: false, battery: false,
                    health: false, food: false, xp: false, effects: false, tps: false, worldtime: false, weather: false, fpsjoin: false, pingjoin: false, mode: "preset", pos: "tl", grid: "m", size: "m", bg: 40, w: {} };
            function hudSizeOk(v) { return v === "s" || v === "m" || v === "l"; }
            function hudBgOk(v) { return Number.isInteger(v) && v >= 0 && v <= 100; }
            // A fraction 0..1, 4 decimals; null when it isn't a number
            function hudFrac(v) {
                return typeof v === "number" && isFinite(v) ? Math.min(1, Math.max(0, Math.round(v * 10000) / 10000)) : null;
            }
            // Whatever was saved or sent, a complete, valid settings object (anything odd keeps its default).
            // Version 1 (no v) had no layout: its corner, size and background carry over, and the very
            // first overlay's dragged spot (x, y: 0..1) becomes the nearest corner.
            // w: per widget {x, y (0..1 of the room the game area leaves), size, bg, and in a snapped group
            // to, side, at: stuck to another widget (hudLink)}, each part optional.
            function hudSettings(raw) {
                var s = {};
                Object.keys(HUD_DEFAULTS).forEach(function (k) { s[k] = HUD_DEFAULTS[k]; });
                s.w = {};
                if (!raw || typeof raw !== "object" || Array.isArray(raw)) return s;
                ["on"].concat(HUD_ITEMS).forEach(function (k) { if (typeof raw[k] === "boolean") s[k] = raw[k]; });
                if (HUD_MODES.indexOf(raw.mode) !== -1) s.mode = raw.mode;
                if (["tl", "tr", "bl", "br"].indexOf(raw.pos) !== -1) s.pos = raw.pos;
                else if (typeof raw.x === "number" && typeof raw.y === "number") s.pos = (raw.y >= 0.5 ? "b" : "t") + (raw.x >= 0.5 ? "r" : "l");
                if (hudSizeOk(raw.grid)) s.grid = raw.grid;
                if (hudSizeOk(raw.size)) s.size = raw.size;
                if (hudBgOk(raw.bg)) s.bg = raw.bg;
                // t: when the player last changed them (ms), so the newer of the launcher's and the game's wins (GAME-HOST-PLAN C)
                if (typeof raw.t === "number" && isFinite(raw.t) && raw.t > 0 && raw.t < 1e14) s.t = Math.floor(raw.t);
                var w = raw.w;
                if (w && typeof w === "object" && !Array.isArray(w)) {
                    HUD_ITEMS.forEach(function (k) {
                        var one = Object.prototype.hasOwnProperty.call(w, k) ? w[k] : null;
                        if (!one || typeof one !== "object" || Array.isArray(one)) return;
                        var out = {}, x = hudFrac(one.x), y = hudFrac(one.y);
                        if (x !== null && y !== null) { out.x = x; out.y = y; }
                        if (hudSizeOk(one.size)) out.size = one.size;
                        if (hudBgOk(one.bg)) out.bg = one.bg;
                        if (HUD_ITEMS.indexOf(one.to) !== -1 && one.to !== k && ["t", "b", "l", "r"].indexOf(one.side) !== -1 &&
                            (one.at === "s" || one.at === "e" || (Number.isInteger(one.at) && Math.abs(one.at) <= 4000))) {
                            out.to = one.to;
                            out.side = one.side;
                            out.at = one.at;
                        }
                        if (Object.keys(out).length) s.w[k] = out;
                    });
                }
                return s;
            }
            // A w x h widget's top-left kept inside a W x H game area, whole pixels. clear: a square in the
            // top-left corner kept free (the launcher's menu button), left by the shorter way out.
            function hudClamp(left, top, w, h, W, H, clear) {
                var maxX = Math.max(0, W - w), maxY = Math.max(0, H - h);
                left = Math.min(maxX, Math.max(0, Math.round(left)));
                top = Math.min(maxY, Math.max(0, Math.round(top)));
                if (clear > 0 && left < clear && top < clear) {
                    if ((left >= top || clear > maxY) && clear <= maxX) left = clear;
                    else if (clear <= maxY) top = clear;
                }
                return [left, top];
            }
            // Fractions of the room left beside and under the widget, so one on an edge or the centre line
            // stays there in any window size; and back
            function hudToFrac(left, top, w, h, W, H) {
                return { x: W > w ? hudFrac(left / (W - w)) : 0, y: H > h ? hudFrac(top / (H - h)) : 0 };
            }
            function hudPlace(fx, fy, w, h, W, H) {
                return [Math.round(fx * Math.max(0, W - w)), Math.round(fy * Math.max(0, H - h))];
            }
            // The nearest grid line; the far edges count as lines too
            function hudGridSnap(left, top, w, h, W, H, step) {
                function one(v, room) {
                    var g = Math.round(v / step) * step;
                    return Math.abs(v - room) < Math.abs(v - g) ? room : g;
                }
                return hudClamp(one(left, W - w), one(top, H - h), w, h, W, H, 0);
            }
            // Snap: r {x, y, w, h} sticks, on each axis on its own, to the nearest line within dist: the
            // screen's edges and centre, the other widgets' edges (lined up with them), and their far sides
            // (next to them) when they're beside or above it. gx, gy: the line it stuck to, for a guide.
            function hudSnap(r, others, W, H, dist) {
                var xs = [[0, 0], [W - r.w, W], [(W - r.w) / 2, W / 2]], ys = [[0, 0], [H - r.h, H], [(H - r.h) / 2, H / 2]];
                others.forEach(function (o) {
                    xs.push([o.x, o.x], [o.x + o.w - r.w, o.x + o.w]);
                    ys.push([o.y, o.y], [o.y + o.h - r.h, o.y + o.h]);
                    if (r.y < o.y + o.h + dist && r.y + r.h > o.y - dist) xs.push([o.x + o.w, o.x + o.w], [o.x - r.w, o.x]);
                    if (r.x < o.x + o.w + dist && r.x + r.w > o.x - dist) ys.push([o.y + o.h, o.y + o.h], [o.y - r.h, o.y]);
                });
                function best(v, list) {
                    var b = null;
                    list.forEach(function (c) {
                        var d = Math.abs(c[0] - v);
                        if (d <= dist && (!b || d < b[2])) b = [c[0], c[1], d];
                    });
                    return b;
                }
                var bx = best(r.x, xs), by = best(r.y, ys);
                return { x: Math.round(bx ? bx[0] : r.x), y: Math.round(by ? by[0] : r.y),
                    gx: bx ? Math.round(bx[1]) : null, gy: by ? Math.round(by[1]) : null };
            }
            // What a widget r {x, y, w, h} sits against once snapped, so it stays with it in any window size:
            // the first of others [{name, x, y, w, h}] it touches edge to edge, one it lines up with first.
            // -> {to, side: "t" above it, "b" under, "l" left of, "r" right of, at: "s" lined up at the start,
            // "e" at the end, or px along} or null
            function hudLink(r, others) {
                var best = null;
                others.forEach(function (o) {
                    var acrossX = r.x < o.x + o.w && r.x + r.w > o.x, acrossY = r.y < o.y + o.h && r.y + r.h > o.y, side = null, at;
                    if (acrossX && r.y === o.y + o.h) side = "b";
                    else if (acrossX && r.y + r.h === o.y) side = "t";
                    else if (acrossY && r.x === o.x + o.w) side = "r";
                    else if (acrossY && r.x + r.w === o.x) side = "l";
                    if (!side) return;
                    if (side === "t" || side === "b") at = r.x === o.x ? "s" : r.x + r.w === o.x + o.w ? "e" : r.x - o.x;
                    else at = r.y === o.y ? "s" : r.y + r.h === o.y + o.h ? "e" : r.y - o.y;
                    if (!best || (typeof best.at === "number" && typeof at !== "number")) best = { to: o.name, side: side, at: at };
                });
                return best;
            }
            // Where a w x h widget stuck to another (at p [left, top], tw x th) goes
            function hudLinked(one, p, tw, th, w, h) {
                var across = one.side === "t" || one.side === "b", start = across ? p[0] : p[1];
                var a = one.at === "s" ? start : one.at === "e" ? start + (across ? tw - w : th - h) : start + one.at;
                if (one.side === "b") return [a, p[1] + th];
                if (one.side === "t") return [a, p[1] - h];
                if (one.side === "r") return [p[0] + tw, a];
                return [p[0] - w, a];
            }
            // A widget and every one stuck to it, however indirectly: they move with it
            function hudGroup(w, name) {
                var out = [name], grew = true;
                while (grew) {
                    grew = false;
                    HUD_ITEMS.forEach(function (k) {
                        var one = w && Object.prototype.hasOwnProperty.call(w, k) ? w[k] : null;
                        if (one && one.to && out.indexOf(k) === -1 && out.indexOf(one.to) !== -1) { out.push(k); grew = true; }
                    });
                }
                return out;
            }
            // The corner a dragged box is nearest to (by its middle)
            function hudCorner(left, top, w, h, W, H) {
                return (top + h / 2 >= H / 2 ? "b" : "t") + (left + w / 2 >= W / 2 ? "r" : "l");
            }
            // Where everything goes: a widget stuck to another one that's showing goes against it, one with a
            // saved spot there (not in preset); the rest one under the other in the chosen corner, in order.
            // fixed: {name: [left, top]} for the one being dragged (what's stuck to it comes along).
            // items: [{name, w, h}] -> {name: [left, top]}
            function hudLayout(s, items, W, H, clear, fixed) {
                var out = {}, rest = [], by = {}, busy = {};
                items.forEach(function (it) { by[it.name] = it; });
                function place(it) {
                    if (out[it.name]) return out[it.name];
                    if (fixed && Object.prototype.hasOwnProperty.call(fixed, it.name)) {
                        return (out[it.name] = hudClamp(fixed[it.name][0], fixed[it.name][1], it.w, it.h, W, H, clear));
                    }
                    var at = s.mode !== "preset" && s.w && Object.prototype.hasOwnProperty.call(s.w, it.name) ? s.w[it.name] : null;
                    if (!at) return null;
                    var p = null, to = at.to && Object.prototype.hasOwnProperty.call(by, at.to) && !busy[at.to] ? by[at.to] : null;
                    busy[it.name] = true;
                    var t = to ? place(to) : null;
                    busy[it.name] = false;
                    if (t) p = hudLinked(at, t, to.w, to.h, it.w, it.h);
                    else if (typeof at.x === "number" && typeof at.y === "number") p = hudPlace(at.x, at.y, it.w, it.h, W, H);
                    return p ? (out[it.name] = hudClamp(p[0], p[1], it.w, it.h, W, H, clear)) : null;
                }
                items.forEach(function (it) { if (!place(it)) rest.push(it); });
                var right = s.pos[1] === "r", bottom = s.pos[0] === "b", y = HUD_MARGIN;
                if (bottom) y = H - HUD_MARGIN - rest.reduce(function (t, it) { return t + it.h + HUD_GAP; }, -HUD_GAP);
                rest.forEach(function (it) {
                    var left = right ? W - HUD_MARGIN - it.w : (clear > 0 && !bottom ? clear : HUD_MARGIN);
                    out[it.name] = hudClamp(left, y, it.w, it.h, W, H, clear);
                    y += it.h + HUD_GAP;
                });
                return out;
            }
            // A drag is starting: every widget still stacked in the corner gets the spot it has now, so taking one
            // out of the stack moves nothing else. The settings with those spots, or null when there's nothing to
            // pin (preset: one box; or every widget already has a spot). Widgets stuck to another keep that link.
            function hudPin(s, items, W, H, clear) {
                if (s.mode === "preset") return null;
                var at = hudLayout(s, items, W, H, clear), out = hudSettings(s), changed = false;
                items.forEach(function (it) {
                    if (HUD_ITEMS.indexOf(it.name) === -1 || !at[it.name]) return;
                    var one = out.w[it.name] || {};
                    if (typeof one.x === "number") return;
                    var f = hudToFrac(at[it.name][0], at[it.name][1], it.w, it.h, W, H);
                    one.x = f.x;
                    one.y = f.y;
                    out.w[it.name] = one;
                    changed = true;
                });
                return changed ? out : null;
            }
            // Minecraft's yaw: 0 faces south (+Z), 90 west, 180 north, 270 east
            function hudFacing(yaw) {
                if (typeof yaw !== "number" || !isFinite(yaw)) return null;
                return ["S", "W", "N", "E"][Math.round((((yaw % 360) + 360) % 360) / 90) % 4];
            }
            // Blocks per second across the ground from [time ms, x, z] samples, oldest first, over the last
            // second. No new position for 300 ms means standing still; a jump of over 100 blocks is a teleport.
            function hudSpeed(samples, now) {
                var last = samples[samples.length - 1];
                if (!last || now - last[0] > 300) return 0;
                var from = 0;
                while (from < samples.length - 1 && samples[from + 1][0] <= now - 1000) from++;
                var dist = 0;
                for (var i = from + 1; i < samples.length; i++) {
                    var d = Math.sqrt(Math.pow(samples[i][1] - samples[i - 1][1], 2) + Math.pow(samples[i][2] - samples[i - 1][2], 2));
                    if (d < 100) dist += d;
                }
                var span = last[0] - samples[from][0];
                return span > 0 ? dist / (span / 1000) : 0;
            }
            // Clicks in the last second, from click times in ms
            function hudCps(times, now) {
                var n = 0;
                for (var i = 0; i < times.length; i++) if (times[i] > now - 1000 && times[i] <= now) n++;
                return n;
            }
            // hud-rules:end
            // hud-edit:start (word for word the same in the runtime and the launcher; test/worker.test.mjs compares them)
            // DOM only; styles are written whole, as WASM loaders restyle the page. The launcher shows sample widgets with it.
            var HUD_ORDER = ["fps", "fpsjoin", "frame", "memory", "coords", "nether", "chunk", "facing", "speed", "distance", "health", "food", "xp", "effects", "ping", "pingjoin", "server", "tps", "worldtime", "weather", "cps",
                "session", "clock", "date", "device", "screen", "battery", "keys"];
            var HUD_NAMES = { fps: "FPS", coords: "XYZ", facing: "Facing", speed: "Speed", ping: "Ping", cps: "CPS", session: "Session", clock: "Time", keys: "Keys",
                frame: "Frame", memory: "RAM", device: "Device", screen: "Screen", nether: "Nether", chunk: "Chunk", distance: "Walked", server: "Server",
                date: "Date", battery: "Battery",
                health: "Health", food: "Food", xp: "XP", effects: "Effects", tps: "TPS", worldtime: "World", weather: "Weather",
                fpsjoin: "Avg FPS", pingjoin: "Avg ping" };
            var HUD_FONT = { s: 11, m: 13, l: 16 };
            var HUD_TEXT = "font-family:ui-monospace,Menlo,Consolas,monospace;font-weight:600;line-height:1.35;color:#fff;" +
                "text-shadow:.1em .1em 0 #3f3f3f;white-space:pre;user-select:none;-webkit-user-select:none;";
            // Every event Edit layout takes while it's open
            var HUD_EDIT_EVENTS = ["pointerdown", "pointermove", "pointerup", "pointercancel", "mousedown", "mousemove", "mouseup", "click",
                "dblclick", "auxclick", "contextmenu", "wheel", "keydown", "keyup", "keypress", "touchstart", "touchmove", "touchend"];
            function hudEl(doc, tag, style, text) {
                var e = doc.createElement(tag);
                if (style) e.setAttribute("style", style);
                if (text) e.textContent = text;
                return e;
            }
            // One widget: a grey label and a white value, or for keys small key boxes
            function hudBody(doc, name) {
                var box = hudEl(doc, "div");
                if (name === "keys") {
                    var keys = {}, k = hudEl(doc, "div", "font-size:.85em;text-align:center;display:inline-block");
                    [[["W", 2]], [["A", 2], ["S", 2], ["D", 2]], [["LMB", 3.1], ["RMB", 3.1]], [["Space", 6.4]]].forEach(function (line) {
                        var l = hudEl(doc, "div");
                        line.forEach(function (b) {
                            var e = hudEl(doc, "span", "", b[0]);
                            e.dataset.w = b[1];
                            keys[b[0]] = e;
                            l.appendChild(e);
                        });
                        k.appendChild(l);
                    });
                    box.appendChild(k);
                    return { el: box, keys: keys };
                }
                var value = hudEl(doc, "span");
                box.appendChild(hudEl(doc, "span", "color:#aaa;text-shadow:.1em .1em 0 #2a2a2a", HUD_NAMES[name] + " "));
                box.appendChild(value);
                return { el: box, value: value };
            }
            function hudKeyStyle(b, down) {
                b.setAttribute("style", "display:inline-block;box-sizing:border-box;width:" + b.dataset.w + "em;margin:.1em;padding:.1em 0;" +
                    "text-align:center;text-shadow:none;border:1px solid rgba(255,255,255,.35);" +
                    (down ? "background:rgba(255,255,255,.85);color:#000" : "background:rgba(255,255,255,.08);color:#fff"));
            }
            // A box on the screen: the one preset box ("*") or a widget. edit: null outside Edit layout,
            // else the selected widget's name ("" for none)
            function hudBoxStyle(s, name, edit) {
                var one = (name !== "*" && s.w[name]) || {};
                return "position:fixed;left:0;top:0;z-index:2147483646;margin:0;padding:.3em .5em;box-sizing:border-box;" +
                    "background:rgba(0,0,0," + (typeof one.bg === "number" ? one.bg : s.bg) / 100 + ");" + HUD_TEXT +
                    "font-size:" + HUD_FONT[one.size || s.size] + "px;" +
                    (edit === null ? "pointer-events:none;" : "pointer-events:auto;cursor:move;touch-action:none;outline-offset:1px;outline:" +
                        (edit === name ? "2px solid #ffd84a;" : "1px dashed rgba(255,255,255,.75);"));
            }
            // What can be dragged now: the preset box, or each widget
            function hudItems(s, panel, widgets) {
                if (!s.on || !panel.childNodes.length) return [];
                if (s.mode === "preset") return [{ name: "*", el: panel }];
                return HUD_ORDER.filter(function (n) { return widgets[n]; }).map(function (n) { return { name: n, el: widgets[n] }; });
            }
            // Style and place everything. dragAt: {name, left, top} while one is being dragged
            function hudArrange(s, panel, widgets, edit, dragAt, W, H, clear) {
                if (!s.on || !panel.childNodes.length) return panel.setAttribute("style", "display:none");
                if (s.mode === "preset") {
                    panel.setAttribute("style", hudBoxStyle(s, "*", edit) + "text-align:" + (s.pos[1] === "r" ? "right" : "left"));
                    HUD_ORDER.forEach(function (n) {
                        var one = s.w[n] || {};
                        if (widgets[n]) widgets[n].setAttribute("style", (one.size ? "font-size:" + HUD_FONT[one.size] + "px;" : "") + (n === "keys" ? "margin-top:.2em;" : ""));
                    });
                } else {
                    panel.setAttribute("style", "position:fixed;left:0;top:0;width:0;height:0;margin:0;padding:0;overflow:visible;z-index:2147483646;pointer-events:none");
                    HUD_ORDER.forEach(function (n) { if (widgets[n]) widgets[n].setAttribute("style", hudBoxStyle(s, n, edit) + "text-align:left"); });
                }
                var list = hudItems(s, panel, widgets).map(function (it) { return { name: it.name, el: it.el, w: it.el.offsetWidth, h: it.el.offsetHeight }; });
                var fixed = {};
                if (dragAt) fixed[dragAt.name] = [dragAt.left, dragAt.top];
                var at = hudLayout(s, list, W, H, clear, fixed);
                list.forEach(function (it) {
                    var p = at[it.name];
                    it.el.style.left = p[0] + "px";
                    it.el.style.top = p[1] + "px";
                });
            }
            // Edit layout: drag the widgets, pick how they line up, size and background for one, Done.
            // o: {doc, items() -> [{name, el}], settings(), move(name, left, top) while dragging (null: let go),
            // save(settings), done(), clear}. The host passes it every HUD_EDIT_EVENTS event (hudEditEvent).
            function hudEditor(o) {
                var doc = o.doc, view = doc.defaultView, sel = null, drag = null, atBottom = false;
                var shade = hudEl(doc, "div"), gx = hudEl(doc, "div"), gy = hudEl(doc, "div"), bar = hudEl(doc, "div");
                shade.appendChild(gx);
                shade.appendChild(gy);
                function button(act, label, on) {
                    var b = hudEl(doc, "button", "font:inherit;color:#fff;cursor:pointer;margin:0;padding:3px 8px;border-radius:3px;border:1px solid " +
                        (on ? "#ffd84a;background:rgba(255,216,74,.22)" : "rgba(255,255,255,.3);background:rgba(255,255,255,.08)"), label);
                    b.type = "button";
                    b.dataset.hudAct = act;
                    if (on) b.setAttribute("aria-pressed", "true");
                    return b;
                }
                function words(t, dim) { return hudEl(doc, "span", dim ? "color:#bbb" : "font-weight:700", t); }
                function line(parts) {
                    var l = hudEl(doc, "div", "display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:4px 6px;margin:3px 0");
                    parts.forEach(function (p) { l.appendChild(p); });
                    return l;
                }
                function sizes(act, on) {
                    return ["s", "m", "l"].map(function (z) { return button(act + ":" + z, z.toUpperCase(), on === z); });
                }
                function draw() {
                    var s = o.settings(), list = o.items();
                    if (sel && !list.some(function (it) { return it.name === sel; })) sel = null;
                    var rows = [line([words("Overlay layout")].concat([["free", "Free"], ["grid", "Grid"], ["snap", "Snap"], ["preset", "Corners"]]
                        .map(function (m) { return button("mode:" + m[0], m[1], s.mode === m[0]); })))];
                    if (s.mode === "grid") rows.push(line([words("Grid", true)].concat(sizes("grid", s.grid))));
                    if (!list.length) rows.push(line([words("Turn on a readout to place it.", true)]));
                    else if (s.mode === "preset") rows.push(line([words("Drag the box to a corner.", true)]));
                    else if (!sel) rows.push(line([words(s.mode === "snap" ? "Drag a readout against another to stick them together. Click one to size it."
                        : "Drag a readout. Click one to size it.", true)]));
                    else {
                        var one = s.w[sel] || {}, bg = typeof one.bg === "number" ? one.bg : s.bg;
                        rows.push(line([words(HUD_NAMES[sel]), words("Size", true)].concat(sizes("size", one.size || ""),
                            [button("size:", "Same", !one.size), words("Background", true), button("bg:-", "-"), words(bg + "%", true),
                                button("bg:+", "+"), button("bg:", "Same", typeof one.bg !== "number")])));
                    }
                    rows.push(line([button("reset", "Reset layout"), button("bar", atBottom ? "Bar to top" : "Bar to bottom"), button("done", "Done")]));
                    bar.replaceChildren.apply(bar, rows);
                    keep();
                }
                function keep() {
                    var s = o.settings(), step = HUD_GRID[s.grid], W = view.innerWidth, H = view.innerHeight;
                    var grid = "rgba(255,255,255,.13) 1px,transparent 1px";
                    shade.setAttribute("style", "position:fixed;left:0;top:0;right:0;bottom:0;z-index:2147483645;margin:0;padding:0;cursor:default;" +
                        "touch-action:none;background-color:rgba(0,0,0,.3);" + (s.mode === "grid" ? "background-image:linear-gradient(" + grid +
                        "),linear-gradient(90deg," + grid + ");background-size:" + step + "px " + step + "px;" : ""));
                    var line = "position:absolute;margin:0;background:#ffd84a;";
                    gx.setAttribute("style", line + "top:0;bottom:0;width:1px;" + (drag && drag.gx !== null ? "left:" + Math.min(W - 1, drag.gx) + "px" : "display:none"));
                    gy.setAttribute("style", line + "left:0;right:0;height:1px;" + (drag && drag.gy !== null ? "top:" + Math.min(H - 1, drag.gy) + "px" : "display:none"));
                    bar.setAttribute("style", "position:fixed;left:50%;transform:translateX(-50%);" + (atBottom ? "bottom" : "top") + ":8px;z-index:2147483647;" +
                        "box-sizing:border-box;max-width:calc(100% - 16px);margin:0;padding:4px 8px;background:rgba(24,24,24,.94);color:#fff;" +
                        "border:1px solid rgba(255,255,255,.25);border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,.5);cursor:default;" +
                        "font:12px/1.3 system-ui,-apple-system,'Segoe UI',sans-serif;user-select:none;-webkit-user-select:none");
                    if (doc.body && !shade.isConnected) doc.body.appendChild(shade);
                    if (doc.body && !bar.isConnected) doc.body.appendChild(bar);
                }
                function act(a) {
                    var s = hudSettings(o.settings()), k = a.split(":")[0], v = a.slice(k.length + 1);
                    if (k === "done") return o.done();
                    if (k === "bar") { atBottom = !atBottom; return draw(); }
                    if (k === "mode" && HUD_MODES.indexOf(v) !== -1) s.mode = v;
                    else if (k === "grid") s.grid = v;
                    else if (k === "reset") { s.w = {}; s.pos = "tl"; sel = null; }
                    else if (sel && k === "size") {
                        s.w[sel] = s.w[sel] || {};
                        if (v) s.w[sel].size = v; else delete s.w[sel].size;
                    } else if (sel && k === "bg") {
                        var one = s.w[sel] = s.w[sel] || {};
                        if (!v) delete one.bg;
                        else one.bg = Math.max(0, Math.min(100, (typeof one.bg === "number" ? one.bg : s.bg) + (v === "+" ? 10 : -10)));
                    } else return;
                    o.save(hudSettings(s));
                    draw();
                }
                // Let go: the dragged one keeps its spot, what's stuck to it came along, and every other
                // widget keeps where it is now, so nothing else moves (until then they stack in the corner).
                // In Snap it sticks to the widget it was let go against; anywhere else it comes loose.
                function drop(d) {
                    var s = hudSettings(o.settings()), W = view.innerWidth, H = view.innerHeight;
                    if (s.mode === "preset") s.pos = hudCorner(d.x, d.y, d.w, d.h, W, H);
                    else {
                        var group = hudGroup(s.w, d.name), others = [];
                        o.items().forEach(function (it) {
                            var one = s.w[it.name] = s.w[it.name] || {}, b = it.el.getBoundingClientRect();
                            var r = it.name === d.name ? { name: d.name, x: d.x, y: d.y, w: d.w, h: d.h }
                                : { name: it.name, x: Math.round(b.left), y: Math.round(b.top), w: it.el.offsetWidth, h: it.el.offsetHeight };
                            if (group.indexOf(it.name) === -1) {
                                others.push(r);
                                if (typeof one.x === "number") return;
                            }
                            var f = hudToFrac(r.x, r.y, r.w, r.h, W, H);
                            one.x = f.x;
                            one.y = f.y;
                        });
                        var mine = s.w[d.name], link = s.mode === "snap" ? hudLink(d, others) : null;
                        delete mine.to;
                        delete mine.side;
                        delete mine.at;
                        if (link) {
                            mine.to = link.to;
                            mine.side = link.side;
                            mine.at = link.at;
                        }
                    }
                    o.save(hudSettings(s));
                }
                function itemFor(t) {
                    var list = o.items();
                    for (var i = 0; i < list.length; i++) if (list[i].el === t || list[i].el.contains(t)) return list[i];
                    return null;
                }
                function handle(e) {
                    var t = e.target;
                    if (e.type === "click") {
                        var b = t && t.closest ? t.closest("[data-hud-act]") : null;
                        if (b && bar.contains(b)) act(b.dataset.hudAct);
                        return;
                    }
                    if (e.type === "keydown") {
                        if (e.key === "Escape" || e.key === "Enter") o.done();
                        return;
                    }
                    if (e.type === "pointerdown") {
                        if (e.button !== 0 || bar.contains(t)) return;
                        var it = itemFor(t), was = sel;
                        if (!it) {
                            sel = null;
                            if (was) draw();
                            return;
                        }
                        var r = it.el.getBoundingClientRect();
                        drag = { name: it.name, id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, w: it.el.offsetWidth, h: it.el.offsetHeight,
                            x: Math.round(r.left), y: Math.round(r.top), moved: false, gx: null, gy: null };
                        try { it.el.setPointerCapture(e.pointerId); } catch (err) { /* still follows while over the page */ }
                        sel = it.name === "*" ? null : it.name;
                        if (was !== sel) draw();
                        return;
                    }
                    if (!drag || e.pointerId !== drag.id) return;
                    if (e.type === "pointermove") {
                        if (!drag.moved) {
                            // the drag really starts: the others keep their spots (hudPin), so none of them moves
                            var pin = hudPin(hudSettings(o.settings()), o.items().map(function (x) {
                                return { name: x.name, w: x.el.offsetWidth, h: x.el.offsetHeight };
                            }), view.innerWidth, view.innerHeight, o.clear);
                            if (pin) o.save(pin);
                        }
                        var s = o.settings(), W = view.innerWidth, H = view.innerHeight;
                        var left = e.clientX - drag.dx, top = e.clientY - drag.dy;
                        drag.gx = drag.gy = null;
                        if (s.mode === "grid") {
                            var g = hudGridSnap(left, top, drag.w, drag.h, W, H, HUD_GRID[s.grid]);
                            left = g[0];
                            top = g[1];
                        } else if (s.mode === "snap") {
                            var group = hudGroup(s.w, drag.name);   // what comes along can't be what it sticks to
                            var others = o.items().filter(function (x) { return group.indexOf(x.name) === -1; }).map(function (x) {
                                var b = x.el.getBoundingClientRect();
                                return { x: Math.round(b.left), y: Math.round(b.top), w: x.el.offsetWidth, h: x.el.offsetHeight };
                            });
                            var sn = hudSnap({ x: left, y: top, w: drag.w, h: drag.h }, others, W, H, HUD_SNAP);
                            left = sn.x;
                            top = sn.y;
                            drag.gx = sn.gx;
                            drag.gy = sn.gy;
                        }
                        var c = hudClamp(left, top, drag.w, drag.h, W, H, o.clear);
                        if (c[0] !== Math.round(left)) drag.gx = null;   // pushed off the line it was on
                        if (c[1] !== Math.round(top)) drag.gy = null;
                        drag.x = c[0];
                        drag.y = c[1];
                        drag.moved = true;
                        o.move(drag.name, c[0], c[1]);
                        keep();
                    } else if (e.type === "pointerup" || e.type === "pointercancel") {
                        var d = drag;
                        drag = null;
                        if (d.moved) drop(d);   // first, while what came along is still where it was shown
                        o.move(null);
                        keep();
                    }
                }
                return {
                    handle: handle, keep: keep, draw: draw,
                    selected: function () { return sel; },
                    stop: function () { drag = null; shade.remove(); bar.remove(); }
                };
            }
            // While Edit layout is open: the editor gets the event and nothing else on the page does
            function hudEditEvent(ed, e) {
                ed.handle(e);
                e.stopImmediatePropagation();
                if (e.cancelable) e.preventDefault();
            }
            // hud-edit:end
            var AXIS = { S: "+Z", W: "-X", N: "-Z", E: "+X" };
            var CLEAR = window.parent !== window ? 42 : 0;   // in the launcher its menu button takes the top-left corner, up to 36 px in
            var state = hudSettings(null);
            try { state = hudSettings(JSON.parse(localStorage.getItem(KEY))); } catch (e) { /* bad or blocked storage: defaults */ }
            // A change the player made here is stamped with its time; settings taken from the launcher keep the launcher's
            function save(theirs) {
                if (!theirs) state.t = Date.now();
                ctx.store(KEY, JSON.stringify(state));
            }
            // Phase 2: on a play host the launcher's "xl-hud" isn't this origin's, so its settings come with the link
            // (#xl= hud, the same checks as above) and are kept here, for reloads and games opened directly. Only when
            // they're at least as new as what was changed here: an Edit layout made in the game survives the next launch.
            if (ctx.launch && ctx.launch.hud) {
                var linked = hudSettings(ctx.launch.hud);
                if ((linked.t || 0) >= (state.t || 0)) {
                    state = linked;
                    save(true);
                }
            }
            var editor = null, dragAt = null;


            // Packets the player's client sends, per protocol: id, exact length, where z and the yaw are
            // (-1: not in it). x and y are always at 1 and 9. The exact length means a packet we don't
            // understand is ignored, never misread. 1.7, 1.6 and 1.4 follow their protocols but no build was tested;
            // 1.14 is from the 1.14.4 port's source (ProtocolType), no build tested either.
            var PROTOCOLS = {
                "1.8": { flying: 0x03, packets: [[0x04, 26, 17, -1], [0x06, 34, 17, 25], [0x05, 10, -1, 1]] },
                "1.12": { flying: 0x0C, packets: [[0x0D, 26, 17, -1], [0x0E, 34, 17, 25], [0x0F, 10, -1, 1]] },  // seen on the real 1.12.2 build
                "1.14": { flying: 0x14, packets: [[0x11, 26, 17, -1], [0x12, 34, 17, 25], [0x13, 10, -1, 1]] },
                "1.7": { flying: 0x03, packets: [[0x04, 34, 25, -1], [0x06, 42, 25, 33], [0x05, 10, -1, 1]] },   // x, feet y, head y, z
                "1.5": { flying: 0x0A, packets: [[0x0B, 34, 25, -1], [0x0D, 42, 25, 33], [0x0C, 10, -1, 1]] }    // x, y, stance, z
            };
            var mc = String(ctx.build.mc || "");
            var proto = /^1\.8(\.|$)/.test(mc) ? PROTOCOLS["1.8"] : /^1\.12(\.|$)/.test(mc) ? PROTOCOLS["1.12"]
                : /^1\.14(\.|$)/.test(mc) ? PROTOCOLS["1.14"]
                : /^1\.7(\.|$)/.test(mc) ? PROTOCOLS["1.7"] : /^1\.[456](\.|$)/.test(mc) ? PROTOCOLS["1.5"] : null;
            // hud-net:start (pure; test/runtime-hud.test.mjs runs these on hand-built frames)
            function hudBytes(data) {
                return data instanceof ArrayBuffer ? new Uint8Array(data)
                    : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : null;
            }
            // A movement frame read with a table {flying, packets} (PROTOCOLS): null when it isn't one, else
            // {yaw?, pos?: [x, y, z]}. Riding (y = -999: the client sends the vehicle's motion) gives no position;
            // a position that can't be one gives nothing at all.
            function hudMove(b, t) {
                // A server with compression on puts a 0 (uncompressed) in front of small packets
                if (b[0] === 0 && b.length > 2 && (b[1] === t.flying || t.packets.some(function (p) { return b[1] === p[0] && b.length === p[1] + 1; }))) b = b.subarray(1);
                if (b[0] === t.flying && b.length === 2) return {};
                for (var i = 0; i < t.packets.length; i++) {
                    var p = t.packets[i];
                    if (b[0] !== p[0] || b.length !== p[1]) continue;
                    var v = new DataView(b.buffer, b.byteOffset, b.byteLength), out = {};
                    if (p[3] >= 0) {
                        var r = v.getFloat32(p[3]);
                        if (isFinite(r)) out.yaw = r;
                    }
                    if (p[2] >= 0) {
                        var x = v.getFloat64(1), y = v.getFloat64(9), z = v.getFloat64(p[2]);
                        if (y === -999) return out;
                        if (!(isFinite(x) && isFinite(y) && isFinite(z) && Math.abs(x) < 3e7 && Math.abs(z) < 3e7 && Math.abs(y) < 1e5)) return { bad: true };
                        out.pos = [x, y, z];
                    }
                    return out;
                }
                return null;
            }
            // Learn mode, for versions whose ports nobody has read (1.20.6, 1.21.11, 26.x and anything else from 1.9 on).
            // Since 1.9 a position frame is [id][x f64][y f64][z f64]...[on ground / flags byte]: 26 bytes, or 34 with yaw
            // and pitch. An id (per length) is trusted only after 3 frames in a row that make sense, each near the last;
            // until then nothing is shown ("learning…"). table: what it has locked, in PROTOCOLS' form.
            // (Vanilla's ids would be 1.20.6 0x1A/0x1B, 1.21.11 0x1D/0x1E, 26.x 0x1E/0x1F: not assumed, as no port's source says so.)
            function hudLearner() {
                var seen = {}, table = { flying: -1, packets: [] };
                function small(v) { return v === 0 || Math.abs(v) > 1e-6; }   // random bytes are often tiny numbers; places aren't
                return {
                    table: table,
                    locked: function () { return table.packets.length > 0; },
                    feed: function (b) {
                        if (b[0] === 0 && (b.length === 27 || b.length === 35)) b = b.subarray(1);
                        var n = b.length, key = n + ":" + b[0];
                        if ((n !== 26 && n !== 34) || table.packets.some(function (p) { return p[0] === b[0] && p[1] === n; })) return;
                        var v = new DataView(b.buffer, b.byteOffset, n), x = v.getFloat64(1), y = v.getFloat64(9), z = v.getFloat64(17);
                        var ok = isFinite(x) && isFinite(y) && isFinite(z) && Math.abs(x) < 3e7 && Math.abs(z) < 3e7 && y > -2100 && y < 4100 &&
                            small(x) && small(y) && small(z) && b[n - 1] <= 3;
                        if (ok && n === 34) {
                            var pitch = v.getFloat32(29);
                            ok = isFinite(v.getFloat32(25)) && pitch >= -90 && pitch <= 90;
                        }
                        if (!ok) { delete seen[key]; return; }
                        if (y === -999) return;   // riding: says nothing about where the player is
                        var last = seen[key];
                        if (last && Math.abs(x - last.x) < 10 && Math.abs(y - last.y) < 10 && Math.abs(z - last.z) < 10) last.n++;
                        else last = seen[key] = { n: 1 };
                        last.x = x;
                        last.y = y;
                        last.z = z;
                        if (last.n >= 3) table.packets.push(n === 26 ? [b[0], 26, 17, -1] : [b[0], 34, 17, 25]);
                    }
                };
            }
            // A VarInt at b[i]: [value, index after it], or null
            function hudVarInt(b, i) {
                var v = 0;
                for (var n = 0; n < 5; n++) {
                    if (i >= b.length) return null;
                    var c = b[i++];
                    v |= (c & 0x7f) << (7 * n);
                    if (!(c & 0x80)) return [v, i];
                }
                return null;
            }
            function hudHex(b, i, n) {
                var s = "";
                for (var k = i; k < i + n; k++) s += (b[k] < 16 ? "0" : "") + b[k].toString(16);
                return s;
            }
            // A string (VarInt length, UTF-8) at b[i]: [its bytes as one char each, index after it], or null
            function hudStr(b, i) {
                var l = hudVarInt(b, i);
                if (!l || l[0] < 0 || l[1] + l[0] > b.length) return null;
                var s = "";
                for (var k = l[1]; k < l[1] + l[0]; k++) s += String.fromCharCode(b[k]);
                return [s, l[1] + l[0]];
            }
            // Eaglercraft's login answer (handshake frame 0x05, 1.8 servers): [0x05][u8 length][name][UUID 16 bytes]...
            // -> {name, uuid (32 hex)}, or null
            function hudAllowLogin(b) {
                if (b[0] !== 0x05 || b.length < 2) return null;
                var l = b[1];
                if (l < 1 || l > 16 || b.length < 2 + l + 16) return null;
                var name = "";
                for (var k = 2; k < 2 + l; k++) {
                    if (b[k] < 0x21 || b[k] > 0x7e) return null;
                    name += String.fromCharCode(b[k]);
                }
                return { name: name, uuid: hudHex(b, 2 + l, 16) };
            }
            // 1.8's Player Info (0x38): the latency in ms the server gives this player (its UUID, or else its name),
            // from action 0 (add) or 2 (update latency); null for anything else, or anything that doesn't read
            // exactly to its end (a misread never shows a number).
            function hudPlayerInfo(b, uuid, name) {
                var id = hudVarInt(b, 0), act = id && id[0] === 0x38 ? hudVarInt(b, id[1]) : null;
                if (!act || (act[0] !== 0 && act[0] !== 2)) return null;
                var count = hudVarInt(b, act[1]);
                if (!count || count[0] < 0 || count[0] > 1000) return null;
                var at = count[1], found = null, s, v;
                for (var e = 0; e < count[0]; e++) {
                    if (at + 16 > b.length) return null;
                    var who = hudHex(b, at, 16), nick = null;
                    at += 16;
                    if (act[0] === 0) {
                        if (!(s = hudStr(b, at))) return null;
                        nick = s[0];
                        at = s[1];
                        var props = hudVarInt(b, at);
                        if (!props || props[0] < 0 || props[0] > 64) return null;
                        at = props[1];
                        for (var p = 0; p < props[0]; p++) {
                            if (!(s = hudStr(b, at)) || !(s = hudStr(b, s[1]))) return null;
                            at = s[1];
                            if (b[at] === 1) { if (!(s = hudStr(b, at + 1))) return null; at = s[1]; }
                            else if (b[at] === 0) at++;
                            else return null;
                        }
                        if (!(v = hudVarInt(b, at))) return null;   // game mode
                        at = v[1];
                    }
                    if (!(v = hudVarInt(b, at))) return null;
                    var ms = v[0];
                    at = v[1];
                    if (act[0] === 0) {
                        if (b[at] === 1) { if (!(s = hudStr(b, at + 1))) return null; at = s[1]; }
                        else if (b[at] === 0) at++;
                        else return null;
                    }
                    if ((uuid ? who === uuid : nick !== null && nick === name) && ms >= 0 && ms < 100000) found = ms;
                }
                return at === b.length ? found : null;
            }
            // 1.8 server packets for the readouts added 2026-11-27 (health, food, XP, effects, TPS, world time, weather), read
            // only from what the server already sends this player. Each must read exactly to its end, or it's nothing (a misread
            // never shows a number). A server with compression on puts a 0 in front of small packets: that's skipped. Returns
            // {join: entityId} | {health, food, sat} | {xpBar, level} | {age, time} | {weather: reason, value} |
            // {effect: id, amp, ticks, eid} | {unEffect: id, eid} | {respawn: true} | null
            function hudServerStat(b) {
                if (!b || !b.length) return null;
                if (b[0] === 0 && b.length > 2) b = b.subarray(1);
                var v = new DataView(b.buffer, b.byteOffset, b.byteLength), id = b[0], n = b.length, x, y;
                if (id === 0x01) {          // Join Game: int entity id, game mode, dimension, difficulty, max players, level type, reduced debug
                    if (n < 10) return null;
                    var lt = hudStr(b, 9);
                    return lt && lt[1] + 1 === n && (b[n - 1] === 0 || b[n - 1] === 1) ? { join: v.getInt32(1) } : null;
                }
                if (id === 0x06) {          // Update Health: float health, VarInt food, float saturation
                    if (n < 10) return null;
                    x = hudVarInt(b, 5);
                    if (!x || x[1] + 4 !== n) return null;
                    var hp = v.getFloat32(1), sat = v.getFloat32(x[1]);
                    return isFinite(hp) && hp >= 0 && hp <= 2048 && x[0] >= 0 && x[0] <= 20 && isFinite(sat) && sat >= 0 && sat <= 20 ? { health: hp, food: x[0], sat: sat } : null;
                }
                if (id === 0x1F) {          // Set Experience: float bar, VarInt level, VarInt total
                    if (n < 7) return null;
                    x = hudVarInt(b, 5);
                    y = x && hudVarInt(b, x[1]);
                    var bar = v.getFloat32(1);
                    return y && y[1] === n && isFinite(bar) && bar >= 0 && bar <= 1 && x[0] >= 0 && x[0] < 100000 ? { xpBar: bar, level: x[0] } : null;
                }
                if (id === 0x03) {          // Time Update: long world age, long time of day (negative: the daylight cycle is off)
                    if (n !== 17) return null;
                    var age = v.getUint32(1) * 4294967296 + v.getUint32(5), tod = v.getInt32(9) * 4294967296 + v.getUint32(13);
                    return age >= 0 && age < 9e15 && Math.abs(tod) < 9e15 ? { age: age, time: tod } : null;
                }
                if (id === 0x2B) {          // Change Game State: reason byte, float value (1 rain starts, 2 rain stops, 7 rain level, 8 thunder level)
                    if (n !== 6) return null;
                    var val = v.getFloat32(2);
                    return [1, 2, 7, 8].indexOf(b[1]) >= 0 && isFinite(val) ? { weather: b[1], value: val } : null;
                }
                if (id === 0x1D) {          // Entity Effect: VarInt entity, byte effect, byte amplifier, VarInt duration, byte hide particles
                    x = hudVarInt(b, 1);
                    if (!x || x[1] + 2 >= n) return null;
                    y = hudVarInt(b, x[1] + 2);
                    return y && y[1] + 1 === n && b[x[1]] >= 1 && b[x[1]] <= 32 && b[n - 1] <= 1 ? { effect: b[x[1]], amp: b[x[1] + 1], ticks: y[0], eid: x[0] } : null;
                }
                if (id === 0x1E) {          // Remove Entity Effect: VarInt entity, byte effect
                    x = hudVarInt(b, 1);
                    return x && x[1] + 1 === n ? { unEffect: b[x[1]], eid: x[0] } : null;
                }
                if (id === 0x07) {          // Respawn: int dimension, difficulty, game mode, level type
                    if (n < 8) return null;
                    var lv = hudStr(b, 7);
                    return lv && lv[1] === n ? { respawn: true } : null;
                }
                return null;
            }
            // hud-net:end
            // Learn mode only from 1.9 on (1.20.6, 1.21.11, 26.x...): older frames are laid out differently
            var learn = !proto && /^(1\.(9|[1-9]\d)|[2-9]\d)(\.|$)/.test(mc) ? hudLearner() : null;
            var feeds = Boolean(proto || learn);
            var pos = null, yaw = null, lastMove = 0, samples = [], walked = 0, lastSock = null;
            // where the last position came from (a WebSocket, or null: the singleplayer worker), and the world's comings and goings
            var posFrom = null, lastLocal = 0, ipcAt = 0, everFed = false, lockedMs = 0, lastRender = 0, noFeed = false;
            // Off the main menu (clients.yaml overlay_on_menu: false, Starlike's licence, research B3): the overlay shows
            // only while the game talks to a world or a server (traffic in the last 5 s), or while Edit layout is open.
            // Only for versions whose traffic is read (feeds): elsewhere it could never show.
            var menuOff = ctx.build.overlay_on_menu === false && feeds, wsAt = 0;
            // hud-menu:start (pure; test/worker.test.mjs runs it)
            function hudOnMenu(off, lastTraffic, now, editing) {
                return off === true && !editing && !(lastTraffic > 0 && now - lastTraffic < 5000);
            }
            // hud-menu:end
            function wantsPackets() { return state.on && (state.coords || state.facing || state.speed || state.nether || state.chunk || state.distance); }
            function worldClosed() { pos = null; yaw = null; samples = []; lastMove = 0; posFrom = null; }
            // Which control messages (~!IPC, the packet id in the first byte, IPCPacketManager in u53) mean the world is
            // being left: 0x01 StopServer, or 0x0C PlayerChannel with its open flag (the last byte) false. Never 0x0B
            // Pause (Esc in singleplayer, after which the paused player sends nothing) or 0x19 Autosave. Checked on the
            // 1.8 (u53) source; the later ports are assumed to share the IPC design.
            function ipcLeaves(dat) {
                var b = dat instanceof ArrayBuffer ? new Uint8Array(dat) :
                    ArrayBuffer.isView(dat) ? new Uint8Array(dat.buffer, dat.byteOffset, dat.byteLength) : null;
                if (!b || !b.length) return false;
                return b[0] === 0x01 || (b[0] === 0x0C && b.length > 1 && b[b.length - 1] === 0);
            }
            function readPacket(data, from) {
                var b = hudBytes(data);
                if (!b || !b.length) return;
                var r = hudMove(b, proto || learn.table);
                if (!r) {
                    if (learn) learn.feed(b);
                    return;
                }
                if (r.bad) return;
                var now = Date.now();
                if (typeof r.yaw === "number") yaw = r.yaw;
                if (r.pos) {
                    // walked: the distance between positions, without teleports (over 100 blocks at once)
                    if (pos && posFrom === from) {
                        var step = Math.sqrt(Math.pow(r.pos[0] - pos[0], 2) + Math.pow(r.pos[1] - pos[1], 2) + Math.pow(r.pos[2] - pos[2], 2));
                        if (step < 100) walked += step;
                    }
                    pos = r.pos;
                    posFrom = from;
                    samples.push([now, r.pos[0], r.pos[2]]);
                    while (samples.length && samples[0][0] < now - 2000) samples.shift();
                }
                lastMove = now;
            }
            if (feeds) {
                // Singleplayer: the game talks to its built-in server in a worker. The message is read before it's
                // passed on (WASM builds transfer the buffer, which empties it here).
                var postMessage = Worker.prototype.postMessage;
                Worker.prototype.postMessage = function (message) {
                    try {
                        // 1.8 and 1.12 call the channel ~!LOCAL_PLAYER; 1.5.2 calls it NET|<username> (seen on the real builds)
                        var ch = message && typeof message === "object" ? message.ch : null;
                        if (ch === "~!IPC") { if (ipcLeaves(message.dat)) { ipcAt = leftAt = Date.now(); localGen++; } }
                        else if (ch === "~!LOCAL_PLAYER" || /^NET\|/.test(String(ch))) {
                            lastLocal = Date.now();
                            everFed = true;
                            noFeed = false;
                            if (wantsPackets()) readPacket(message.dat, null);
                        }
                    } catch (e) { /* never break the game */ }
                    return postMessage.apply(this, arguments);
                };
                // The built-in server stopped: out of the world
                var terminate = Worker.prototype.terminate;
                if (typeof terminate === "function") {
                    Worker.prototype.terminate = function () {
                        try { worldClosed(); leftAt = Date.now(); localGen++; } catch (e) { /* never break the game */ }
                        return terminate.apply(this, arguments);
                    };
                }
                // Multiplayer: the connection to the server
                if (typeof WebSocket === "function") {
                    var send = WebSocket.prototype.send;
                    WebSocket.prototype.send = function (data) {
                        try {
                            if (typeof data !== "string") {
                                everFed = true;
                                noFeed = false;
                                wsAt = Date.now();
                                lastSock = this;
                                if (wantsPackets()) readPacket(data, this);
                            }
                        } catch (e) { /* never break the game */ }
                        return send.apply(this, arguments);
                    };
                }
            }
            // Out of the world: a control message (~!IPC) and then no player traffic for 10 s, or the server left
            // (the connection the last position came from closed). In the world but nothing to read for 10 s of
            // playing (the mouse locked to the game): the game runs its server without a worker ("single-thread").
            function checkWorld(now) {
                if (pos && !posFrom && ipcAt > lastLocal && now - ipcAt > 10000) worldClosed();
                if (pos && posFrom && posFrom.readyState > 1) worldClosed();
                var step = lastRender ? Math.min(1000, now - lastRender) : 0;
                lastRender = now;
                if (feeds && !everFed && document.pointerLockElement) lockedMs += step;
                if (lockedMs > 10000 && !everFed) noFeed = true;
            }

            // Ping, 1.8 servers only (the u53 family): the latency the server measures and puts in its tab list
            // (Player Info 0x38, actions 0 and 2) for this player, found by the UUID in the server's login answer.
            // A listener of our own goes next to the game's "message" listener on the same connection; it only reads
            // event.data, never changes it. Singleplayer, or no word from the server for 60 s: "—".
            var pingOn = /^1\.8(\.|$)/.test(mc), ping = null, pingAt = 0, pingSock = null, pingHist = [];
            // Averages since joining (Preston, 2026-12-06): running sums [sum, count] only, so memory stays the same however long
            // the session. Ping: this connection's readings (a new login starts again). FPS: seconds in the current world or on
            // the current server (joinWhere), started again when that changes; seconds out of it (menus, a pause) don't count.
            var pingRun = [0, 0], fpsRun = [0, 0], joinKey = null, localGen = 0, leftAt = 0;
            if (pingOn && typeof WebSocket === "function" && typeof WeakSet === "function") {
                var listen = WebSocket.prototype.addEventListener, socks = new WeakSet();
                WebSocket.prototype.addEventListener = function (type) {
                    var out = listen.apply(this, arguments), ws = this;
                    try {
                        if (type === "message" && !socks.has(ws)) {
                            socks.add(ws);
                            var me = { login: true, uuid: null, name: null };
                            listen.call(ws, "message", function (e) {
                                try {
                                    var b = hudBytes(e.data);
                                    if (!b || !b.length) return;
                                    if (me.login) {
                                        // the handshake: the login answer (0x05) says who we are; 0x09 ends it
                                        var a = b[0] === 0x05 ? hudAllowLogin(b) : null;
                                        if (a) { me.uuid = a.uuid; me.name = a.name; }
                                        if (b[0] === 0x09) { me.login = false; pingSock = ws; ping = null; pingHist = []; pingRun = [0, 0]; srv = srvNew(ws); }
                                        return;
                                    }
                                    // Join Game and Respawn (0x01, 0x07) are always read, so Effects knows who this player is even when
                                    // it is turned on after joining; the rest only while a server readout is on
                                    var pid = b[0] === 0 && b.length > 2 ? b[1] : b[0];
                                    if (pid === 0x01 || pid === 0x07 || (state.on && (state.health || state.food || state.xp || state.effects || state.tps || state.worldtime || state.weather))) {
                                        var st = hudServerStat(b);
                                        if (st) srvStat(st, ws);
                                    }
                                    if (!(state.on && (state.ping || state.pingjoin)) || b[0] !== 0x38) return;
                                    var ms = hudPlayerInfo(b, me.uuid, me.name);
                                    if (ms !== null) {
                                        if (pingSock !== ws) { pingHist = []; pingRun = [0, 0]; }
                                        ping = ms; pingAt = Date.now(); pingSock = ws;
                                        pingHist.push([pingAt, ms]);
                                        pingRun[0] += ms; pingRun[1]++;
                                    }
                                } catch (err) { /* never break the game */ }
                            });
                        }
                    } catch (e) { /* never break the game */ }
                    return out;
                };
            }
            // What the server says about this player and its world (the readouts added 2026-11-27), for the connection in use
            function srvNew(ws) { return { ws: ws, eid: null, at: 0, health: null, food: null, sat: null, bar: null, level: null, time: null, ages: [], rain: false, thunder: 0, effects: {} }; }
            var srv = null;
            function srvStat(st, ws) {
                if (!srv || srv.ws !== ws) srv = srvNew(ws);
                var now = Date.now();
                srv.at = now;
                if ("join" in st) { srv.eid = st.join; srv.effects = {}; }
                else if (st.respawn) srv.effects = {};
                else if ("health" in st) { srv.health = st.health; srv.food = st.food; srv.sat = st.sat; }
                else if ("level" in st) { srv.bar = st.xpBar; srv.level = st.level; }
                else if ("age" in st) {
                    srv.time = st.time;
                    srv.ages.push([now, st.age]);
                    while (srv.ages.length > 2 && now - srv.ages[0][0] > 20000) srv.ages.shift();
                } else if ("weather" in st) {
                    if (st.weather === 1) srv.rain = true;
                    else if (st.weather === 2) { srv.rain = false; srv.thunder = 0; }
                    else if (st.weather === 7) srv.rain = st.value > 0.2;
                    else if (st.weather === 8) srv.thunder = st.value;
                } else if ("effect" in st && srv.eid !== null && st.eid === srv.eid) srv.effects[st.effect] = { amp: st.amp, until: now + st.ticks * 50 };
                else if ("unEffect" in st && srv.eid !== null && st.eid === srv.eid) delete srv.effects[st.unEffect];
            }
            var EFFECTS = ["", "Speed", "Slowness", "Haste", "Mining Fatigue", "Strength", "Instant Health", "Instant Damage", "Jump Boost", "Nausea",
                "Regeneration", "Resistance", "Fire Resistance", "Water Breathing", "Invisibility", "Blindness", "Night Vision", "Hunger", "Weakness",
                "Poison", "Wither", "Health Boost", "Absorption", "Saturation"];
            var ROMAN = ["", "", " II", " III", " IV", " V", " VI", " VII", " VIII", " IX", " X"];
            // Each new readout's text, or null when this connection can't say (not 1.8, singleplayer, or nothing heard yet)
            function srvText(name, now) {
                if (!pingOn) return "not in this version";
                if (!srv || !srv.ws || srv.ws.readyState !== 1) return "servers only";
                if (name === "health") return srv.health === null ? "…" : "♥ " + fmt(srv.health / 2) + " / 10";
                if (name === "food") return srv.food === null ? "…" : srv.food + " / 20 (saturation " + fmt(srv.sat) + ")";
                if (name === "xp") return srv.level === null ? "…" : "Level " + srv.level + " (" + Math.round(srv.bar * 100) + "%)";
                if (name === "worldtime") {
                    if (srv.time === null) return "…";
                    var t = ((Math.abs(srv.time) % 24000) + 24000) % 24000, mins = Math.floor((t / 1000 + 6) * 60) % 1440;
                    return "Day " + (Math.floor(Math.abs(srv.time) / 24000) + 1) + ", " + (mins < 600 ? "0" : "") + Math.floor(mins / 60) + ":" + (mins % 60 < 10 ? "0" : "") + (mins % 60) + (srv.time < 0 ? " (stopped)" : "");
                }
                if (name === "weather") return srv.thunder > 0.5 ? "Thunder" : srv.rain ? "Rain" : "Clear";
                if (name === "tps") {
                    var a = srv.ages;
                    if (a.length < 3 || a[a.length - 1][0] - a[0][0] < 3000) return "…";
                    var tps = (a[a.length - 1][1] - a[0][1]) / ((a[a.length - 1][0] - a[0][0]) / 1000);
                    return isFinite(tps) && tps >= 0 ? fmt(Math.min(20, tps)) + " (est.)" : "…";
                }
                if (name === "effects") {
                    var list = [];
                    Object.keys(srv.effects).forEach(function (k) {
                        var e = srv.effects[k], left = Math.max(0, Math.round((e.until - now) / 1000));
                        if (e.until <= now) return;               // past its time (the server also says so when it ends)
                        list.push((EFFECTS[k] || "Effect " + k) + (e.amp + 1 < ROMAN.length ? ROMAN[e.amp + 1] : " " + (e.amp + 1)) + " " + Math.floor(left / 60) + ":" + (left % 60 < 10 ? "0" : "") + (left % 60));
                    });
                    return list.length ? list.join(", ") : "none";
                }
                return "…";
            }
            // Averages over the last minute (Preston, 2026-11-20: like the competitor's overlay), once there are enough
            // readings to mean something: what the number is now, and what it has been
            var AVG_MS = 60000;
            function average(list) {
                if (!list.length) return null;
                var sum = 0;
                for (var i = 0; i < list.length; i++) sum += list[i];
                return Math.round(sum / list.length);
            }
            function pingText(now) {
                if (!pingOn) return null;
                if (!pingSock || pingSock.readyState !== 1 || ping === null || now - pingAt > 60000) return "—";
                while (pingHist.length && now - pingHist[0][0] > AVG_MS) pingHist.shift();
                var avg = pingHist.length >= 3 ? average(pingHist.map(function (s) { return s[1]; })) : null;
                return ping + " ms" + (avg === null ? "" : " (avg " + avg + ")");
            }
            // Where the player is now, for the FPS average: the server's connection, this singleplayer world (localGen moves on
            // when one is left), or null (menus, or a paused singleplayer game). Versions whose traffic isn't read: the whole tab.
            function joinWhere(now) {
                if (!feeds) return "page";
                if (lastSock && lastSock.readyState === 1 && now - wsAt < 10000) return lastSock;
                if (lastLocal > leftAt && now - lastLocal < 10000) return "local" + localGen;     // traffic since the last leave
                return null;
            }
            function joinFpsText(now) {
                var here = joinWhere(now) === joinKey && joinKey !== null;
                if (joinKey === null) return ["—", true];
                if (fpsRun[1] < 5) return ["…", !here];
                return [Math.round(fpsRun[0] / fpsRun[1]) + (feeds ? "" : " (since start)"), !here];
            }
            function joinPingText() {
                if (!pingOn) return ["not in this version", true];
                if (!pingSock || pingSock.readyState !== 1) return ["—", true];
                return pingRun[1] ? [Math.round(pingRun[0] / pingRun[1]) + " ms", false] : ["…", true];
            }

            // FPS: frames the screen actually showed. A browser frame counts when the game drew in it.
            var drew = false, frames = 0, fps = null, fpsHist = [], lastDraw = 0, worst = 0, worstShown = null;
            [window.WebGLRenderingContext, window.WebGL2RenderingContext].forEach(function (C) {
                if (!C) return;
                var clear = C.prototype.clear;
                C.prototype.clear = function () { drew = true; return clear.apply(this, arguments); };
            });
            var ticking = false;
            function tick() {
                if (!(state.on && (state.fps || state.frame || state.fpsjoin))) { ticking = false; return; }
                if (drew) {
                    frames++;
                    drew = false;
                    var t = typeof performance !== "undefined" ? performance.now() : Date.now();
                    if (lastDraw && t - lastDraw > worst) worst = t - lastDraw;
                    lastDraw = t;
                }
                requestAnimationFrame(tick);
            }

            // Clicks and keys, read from the page's own events (capture, never stopped or changed)
            var clicks = [[], []], held = {};
            var KEYS = { KeyW: "W", KeyA: "A", KeyS: "S", KeyD: "D", Space: "Space" };
            function listening() { return state.on && !editor && (state.cps || state.keys); }
            addEventListener("mousedown", function (e) {
                if (!listening() || (e.button !== 0 && e.button !== 2)) return;
                var list = clicks[e.button ? 1 : 0], now = Date.now();
                list.push(now);
                while (list.length && list[0] <= now - 1000) list.shift();
                held[e.button ? "RMB" : "LMB"] = true;
                if (state.keys) render();
            }, true);
            addEventListener("mouseup", function (e) {
                if (e.button !== 0 && e.button !== 2) return;
                held[e.button ? "RMB" : "LMB"] = false;
                if (state.on && state.keys) render();
            }, true);
            function keyEvent(down) {
                return function (e) {
                    if (!KEYS[e.code] || held[KEYS[e.code]] === down) return;
                    held[KEYS[e.code]] = down;
                    if (state.on && state.keys) render();
                };
            }
            addEventListener("keydown", keyEvent(true), true);
            addEventListener("keyup", keyEvent(false), true);
            addEventListener("blur", function () { held = {}; });

            // Battery (Chromium only): asked once, the first time the readout is on
            var battery = null, batteryAsked = false;
            function askBattery() {
                if (batteryAsked || !(state.on && state.battery)) return;
                batteryAsked = true;
                try { if (typeof navigator !== "undefined" && navigator.getBattery) navigator.getBattery().then(function (b) { battery = b; }, function () {}); } catch (e) { /* not here */ }
            }
            // ---- the widgets: Minecraft-like white text with a dark shadow, light grey labels, see-through boxes.
            // panel is the one box in preset, and only holds the widgets otherwise.
            var started = Date.now();
            var panel = document.createElement("div");
            panel.setAttribute("style", "display:none");
            var widgets = {}, parts = {};
            function build() {
                widgets = {};
                parts = {};
                var list = [];
                HUD_ORDER.forEach(function (name) {
                    if (!state[name] || (!feeds && (name === "facing" || name === "speed"))) return;
                    parts[name] = hudBody(document, name);
                    widgets[name] = parts[name].el;
                    list.push(widgets[name]);
                });
                panel.replaceChildren.apply(panel, list);
            }
            function fmt(n) { return (Math.round(n * 10) / 10).toFixed(1); }
            function clockText(ms) {
                var s = Math.floor(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60;
                return (h ? h + ":" + (m < 10 ? "0" : "") : "") + m + ":" + (s % 60 < 10 ? "0" : "") + (s % 60);
            }
            function set(name, text, dim) {
                var r = parts[name];
                if (!r || !r.value) return;
                if (r.value.textContent !== text) r.value.textContent = text;
                r.value.style.color = dim ? "#aaa" : "";
            }
            function render() {
                // the game empties the page when it boots: put the panel back
                if (!panel.isConnected && document.body) document.body.appendChild(panel);
                if (editor) editor.keep();
                if (state.on) {
                    var now = Date.now();
                    checkWorld(now);
                    var fresh = now - lastMove < 3000;   // stale (paused, or idle on 1.9+): the last value, dimmed
                    set("fps", fps === null ? "…" : String(fps) + (fpsHist.length >= 5 ? " (avg " + average(fpsHist) + ")" : ""));
                    if (state.fpsjoin) set("fpsjoin", joinFpsText(now)[0], joinFpsText(now)[1]);
                    if (state.pingjoin) set("pingjoin", joinPingText()[0], joinPingText()[1]);
                    if (!feeds) set("coords", "not in this version", true);
                    else if (pos) set("coords", fmt(pos[0]) + " / " + fmt(pos[1]) + " / " + fmt(pos[2]), !fresh);
                    else if (noFeed) set("coords", "not available here", true);
                    else set("coords", learn && !learn.locked() ? "learning…" : "…", true);
                    var face = hudFacing(yaw);
                    set("facing", face ? face + " (" + AXIS[face] + ")" : "…", face && !fresh);
                    set("speed", pos ? fmt(hudSpeed(samples, now)) + " b/s" : "…");
                    var pt = pingText(now);
                    set("ping", pt === null ? "not in this version" : pt, pt === null);
                    set("cps", hudCps(clicks[0], now) + " | " + hudCps(clicks[1], now));
                    set("session", clockText(now - started));
                    var t = new Date(now);
                    set("clock", (t.getHours() < 10 ? "0" : "") + t.getHours() + ":" + (t.getMinutes() < 10 ? "0" : "") + t.getMinutes());
                    // the readouts added 2026-11-24 (Preston: "lots of overlays")
                    set("frame", fps ? fmt(1000 / fps) + " ms" + (worstShown !== null ? " (worst " + worstShown + ")" : "") : "…");
                    var mem = typeof performance !== "undefined" ? performance.memory : null, nav = typeof navigator !== "undefined" ? navigator : {};
                    if (mem && mem.jsHeapSizeLimit) set("memory", Math.round(mem.usedJSHeapSize / 1048576) + " / " + Math.round(mem.jsHeapSizeLimit / 1048576) + " MB");
                    else set("memory", "not in this browser", true);
                    set("device", (nav.hardwareConcurrency ? nav.hardwareConcurrency + " threads" : "?") +
                        (nav.deviceMemory ? " · " + nav.deviceMemory + " GB" : ""));
                    var cv = document.querySelector ? document.querySelector("canvas") : null;
                    set("screen", (cv ? cv.width + "×" + cv.height : innerWidth + "×" + innerHeight) + " @" + (Math.round((window.devicePixelRatio || 1) * 100) / 100) + "x");
                    if (!feeds) { set("nether", "not in this version", true); set("chunk", "not in this version", true); set("distance", "not in this version", true); }
                    else if (pos) {
                        set("nether", fmt(pos[0] / 8) + " / " + fmt(pos[2] / 8), !fresh);
                        var cx = Math.floor(pos[0]), cz = Math.floor(pos[2]);
                        set("chunk", (cx >> 4) + ", " + (cz >> 4) + " (in " + (cx & 15) + ", " + (cz & 15) + ")", !fresh);
                    } else { set("nether", "…", true); set("chunk", "…", true); }
                    if (feeds) set("distance", walked < 1000 ? Math.round(walked) + " blocks" : fmt(walked / 1000) + "k blocks");
                    if (!feeds) set("server", "not in this version", true);
                    else if (lastSock && lastSock.readyState === 1 && now - wsAt < 10000) {
                        var host = "";
                        try { host = new URL(lastSock.url).host; } catch (e) { host = "?"; }
                        set("server", host);
                    } else if (now - lastLocal < 10000) set("server", "Singleplayer");
                    else set("server", "—", true);
                    set("date", t.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" }));
                    ["health", "food", "xp", "effects", "tps", "worldtime", "weather"].forEach(function (k) {
                        if (!state[k]) return;
                        var txt = srvText(k, now);
                        set(k, txt, txt === "not in this version" || txt === "servers only");
                    });
                    set("battery", battery ? Math.round(battery.level * 100) + "%" + (battery.charging ? " charging" : "") : batteryAsked ? "not in this browser" : "…", !battery);
                    var keys = parts.keys ? parts.keys.keys : {};
                    Object.keys(keys).forEach(function (b) { hudKeyStyle(keys[b], held[b] === true); });
                }
                if (hudOnMenu(menuOff, Math.max(lastLocal, wsAt), Date.now(), Boolean(editor))) return panel.setAttribute("style", "display:none");
                hudArrange(state, panel, widgets, editor ? editor.selected() || "" : null, dragAt, innerWidth, innerHeight, CLEAR);
            }
            function apply() {
                if (state.on && (state.fps || state.frame || state.fpsjoin) && !ticking) { ticking = true; frames = 0; drew = false; lastDraw = 0; requestAnimationFrame(tick); }
                if (!(state.on && (state.fps || state.frame || state.fpsjoin))) { fps = null; fpsHist = []; worstShown = null; }
                if (!wantsPackets()) { pos = null; yaw = null; samples = []; }
                if (!listening()) { clicks = [[], []]; held = {}; }
                askBattery();
                build();
                render();
                if (editor) editor.draw();
            }
            addEventListener("resize", function () { if (state.on) render(); });

            // ---- Edit layout. Only while it's open does the overlay take events: these listeners come
            // before the game's own, and pass everything on untouched while it's closed.
            HUD_EDIT_EVENTS.forEach(function (type) {
                addEventListener(type, function (e) { if (editor) hudEditEvent(editor, e); }, { capture: true, passive: false });
            });
            function startEdit() {
                if (editor) return;
                if (!state.on) { state.on = true; save(); }
                try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* not locked */ }
                held = {};
                editor = hudEditor({
                    doc: document, clear: CLEAR,
                    items: function () { return hudItems(state, panel, widgets); },
                    settings: function () { return state; },
                    move: function (name, left, top) { dragAt = name ? { name: name, left: left, top: top } : null; render(); },
                    save: function (s) {
                        state = hudSettings(s);
                        save();
                        if (window.parent !== window) {
                            try { window.parent.postMessage({ xl: "hud-saved", value: state }, "*"); } catch (e) { /* ignore */ }
                        }
                        apply();
                    },
                    done: stopEdit
                });
                apply();
                tellLauncher();
            }
            function stopEdit() {
                if (!editor) return;
                editor.stop();
                editor = null;
                dragAt = null;
                apply();
                tellLauncher();
            }
            setInterval(function () {
                if (state.on && (state.fps || state.frame || state.fpsjoin)) {
                    fps = frames;
                    frames = 0;
                    worstShown = fps ? Math.round(worst) : null;
                    worst = 0;
                    // a hidden tab draws nothing: those seconds aren't the game's frame rate
                    if (document.visibilityState !== "hidden") {
                        fpsHist.push(fps);
                        if (fpsHist.length > AVG_MS / 1000) fpsHist.shift();
                        var where = joinWhere(Date.now());
                        if (where !== null) {
                            if (where !== joinKey) { joinKey = where; fpsRun = [0, 0]; }
                            fpsRun[0] += fps; fpsRun[1]++;
                        }
                    }
                }
            }, 1000);
            // quick readouts (speed, clicks) every 200 ms, the rest is cheap enough to go along
            setInterval(function () { if (state.on) render(); }, 200);

            // For the runtime's own menu (menu module): on/off and Edit layout
            ctx.hud = {
                on: function () { return state.on; },
                toggle: function () { state.on = !state.on; save(); apply(); return state.on; },
                edit: function () { startEdit(); },
                // the menu's overlay settings (the same choices as the launcher's game menu and Settings)
                get: function () { return state; },
                set: function (changes) { state = hudSettings(Object.assign({}, state, changes)); save(); apply(); return state; }
            };
            // The overlay shortcut (Alt+H unless the player changed it in the launcher) turns it on and off in a bare tab
            addEventListener("keydown", function (e) {
                if (window.parent === window && gameKeyMatch(e, GAME_KEYS.hud)) {
                    e.stopImmediatePropagation();
                    e.preventDefault();
                    state.on = !state.on;
                    save();
                    apply();
                }
            }, true);
            // The launcher changed the settings in another tab on the same domain
            addEventListener("storage", function (e) {
                if (e.key !== KEY) return;
                try { state = hudSettings(JSON.parse(e.newValue)); } catch (err) { state = hudSettings(null); }
                if (!state.on && editor) stopEdit();
                apply();
            });

            // ---- the launcher's frame (only our parent page; display settings only)
            function tellLauncher() {
                if (window.parent === window) return;
                // position: whether coordinates, facing and speed can be read in this version (learning counts);
                // ping: whether ping can; edit: this overlay has Edit layout; editing: it's open now
                try { window.parent.postMessage({ xl: "hud-state", position: feeds, ping: pingOn, edit: true, editing: Boolean(editor) }, "*"); } catch (e) { /* ignore */ }
            }
            addEventListener("message", function (e) {
                if (window.parent === window || e.source !== window.parent) return;
                var d = e.data;
                if (!d || d.xl !== "hud" || typeof d.cmd !== "string") return;
                if (d.cmd === "edit" && typeof d.value === "boolean") {
                    return d.value ? startEdit() : stopEdit();
                } else if (d.cmd === "config") {
                    state = hudSettings(d.value);
                    if (!state.on && editor) stopEdit();
                    save(true);
                    return apply();
                } else if (d.cmd === "set" && ["on", "fps", "coords"].indexOf(d.key) !== -1 && typeof d.value === "boolean") {
                    // an older launcher's menu
                    state[d.key] = d.value;
                    if (d.key !== "on" && d.value) state.on = true;
                } else if (d.cmd === "size" && hudSizeOk(d.value)) {
                    state.size = d.value;
                } else {
                    return tellLauncher();
                }
                if (!state.on && editor) stopEdit();
                save();
                apply();
            });

            function attach() {
                document.body.appendChild(panel);
                apply();
                tellLauncher();
            }
            if (document.body) attach();
            else document.addEventListener("DOMContentLoaded", attach);
        } },

        // Google Analytics 4: the usual GA4 measurement (page views, sessions, engagement) plus game
        // launch/crash events, whenever the clients repo has a GA4 ID (the launcher's notice covers it).
        // Google signals and ad personalization off; never the username, chat or servers.
        // Only when the launcher says "xl-ga" = "on" (it sets that exactly when it loads GA4 itself: no consent needed, or
        // given). Missing (a game opened directly, before the launcher has said anything) or anything else: not at all.
        { name: "stats", setup: function (ctx) {
            // The ID: this site's own (site.json "ga4", e.g. the testing site's property), else the catalog's (the build's)
            var valid = function (v) { return typeof v === "string" && /^G-[A-Z0-9]{4,20}$/.test(v) ? v : ""; };
            var buildId = valid(ctx.build.ga4);
            if (!buildId && !ctx.site) return;
            if (!gaAllowed()) return;
            window.dataLayer = window.dataLayer || [];
            var gtag = window.gtag = function () { window.dataLayer.push(arguments); };
            gaPrivate(gtag);
            gtag("js", new Date());
            // Each client is one page, /<play path>/<client>/<variant>/, so updates don't split its numbers across
            // version folders. A clean address: nothing else from the real one reaches Google.
            var client = String(ctx.build.client), variant = String(ctx.build.variant || "");
            var at = location.pathname.indexOf("/" + client + "/");
            var path = (at < 0 ? "" : location.pathname.slice(0, at)) + "/" + client + "/" + (variant ? variant + "/" : "");
            // Sent with every event, as the launcher does (2026-11-30, checked against real gtag.js: what "config" sets is
            // ignored by its page_view, which then carried the full build folder and none of these)
            var base = { page_location: location.origin + path, page_title: client + (variant ? " " + variant : ""),
                game_client: client, variant: variant, mc_version: String(ctx.build.mc || ""),
                // which address (your own domains: the launcher marks its storage xl-own-domain, the games share it)
                site_host: location.hostname, own_domain: ctx.stored("xl-own-domain") === "1" ? "yes" : "no" };
            var ready = false, early = [];
            function send(name, params) { var all = {}, k; for (k in base) all[k] = base[k]; for (k in params || {}) all[k] = params[k]; gtag("event", name, all); }
            function ev(name, params) { if (ready) send(name, params); else if (early.length < 20) early.push([name, params || {}]); }
            ctx.addHook("crashReportShow", function () { ev("game_crash"); });
            window.xlGaEvent = function (name, params) { ev(name, params); };   // other modules' events
            // Loaded: the game's own canvas is drawing at a real size. How long that took, whether mods may load here and
            // which input it started with. Then, once, the first touch.
            var t0 = Date.now(), tries = 0, tick = setInterval(function () {
                var c = document.querySelector("canvas"), w = c ? c.getBoundingClientRect().width : 0;
                if (w >= 300 || ++tries > 180) {
                    clearInterval(tick);
                    if (w >= 300) ev("game_loaded", { load_seconds: Math.round((Date.now() - t0) / 1000),
                        mods_on: ctx.mods && ctx.mods() ? "yes" : "no", touch_device: (navigator.maxTouchPoints || 0) > 0 ? "yes" : "no" });
                    else ev("game_load_slow", { waited_seconds: 180 });
                }
            }, 1000);
            window.addEventListener("touchstart", function first() {
                window.removeEventListener("touchstart", first, true);
                ev("touch_used");
            }, true);
            function begin(id) {
                // the automatic hits (enhanced measurement: scrolls, a page view on history changes) get the clean address too
                gtag("set", { page_location: base.page_location, page_title: base.page_title });
                gtag("config", id, { allow_google_signals: false, allow_ad_personalization_signals: false, send_page_view: false });
                send("page_view");
                send("game_launch");
                ready = true;
                early.splice(0).forEach(function (e) { send(e[0], e[1]); });
                var s = document.createElement("script");
                s.async = true;
                s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id);
                document.head.appendChild(s);
            }
            (ctx.site ? ctx.site.doc.then(function (d) { return valid(d && d.ga4) || buildId; }, function () { return buildId; }) : Promise.resolve(buildId))
                .then(function (id) { try { if (id) begin(id); } catch (e) { /* never break the game */ } });
        } },

        // Pseudonymous counts for the admin panel: one beat when the game page loads, then every 600 s while
        // the tab is visible, and one more by sendBeacon when the page goes away (pagehide) (POST <PLAY_PATH>beat,
        // next to site.json). {session, page, client, variant}, where the tab came from on its first beat (beatFacts),
        // seconds the page was visible since the last beat (t), whether this client is new to the tab (n, kept in
        // the launcher's "xl-beat-seen" list) and crashes and failed launches when they happen.
        // The session id is random, one per tab, in sessionStorage. Never touches the options, never holds
        // up the boot, and stays off unless site.json says how many sessions should send them ("beat").
        // Nothing at all when the player turned stats off in the launcher ("xl-stats" = "off") or the browser sends
        // Global Privacy Control. A 429 (too many, or Cloudflare's 1027 daily limit) ends them for this tab.
        { name: "beat", setup: function (ctx) {
            if (!ctx.site) return;                              // PLAY_PATH unknown (see the servers module)
            function optedOut() {
                return ctx.stored("xl-stats") === "off" || ctx.linkOff("st") || (typeof navigator !== "undefined" && navigator.globalPrivacyControl === true);
            }
            if (optedOut()) return;
            var stopped = false;
            var url = new URL("../../beat", ctx.site.src).href;
            if (new URL(url).origin !== location.origin) return;
            var EVERY_MS = 600000, KEY = "xl-beat-session", FACTS_KEY = "xl-beat-facts", SEEN_KEY = "xl-beat-seen", ID = /^[a-f0-9]{32}$/, STARTUP_MS = 60000;
            var client = typeof ctx.build.client === "string" && /^[a-z0-9][a-z0-9._-]{0,63}$/.test(ctx.build.client) ? ctx.build.client : "";
            var variant = client && (ctx.build.variant === "js" || ctx.build.variant === "wasm") ? ctx.build.variant : "";
            // beat-rules:start (same function as the play Worker and the launcher; test/worker.test.mjs runs all three)
            function beatSampled(id, percent) {
                return percent >= 100 || (percent > 0 && parseInt(id.slice(0, 8), 16) % 100 < percent);
            }
            // beat-rules:end
            // beat-facts:start (same function as the launcher; test/worker.test.mjs runs both)
            // Where this tab came from: the other site's host name and never its address, UTM tags, a screen size bucket and a language.
            function beatFacts(doc, loc, nav, scr, entry) {
                var f = { en: entry };
                try {
                    var host = doc.referrer ? new URL(doc.referrer).hostname.toLowerCase() : "";
                    if (host !== loc.hostname && /^(?=.{1,100}$)[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/.test(host)) f.r = host;
                } catch (e) { /* no referrer */ }
                try {
                    var q = new URLSearchParams(loc.search || "");
                    [["us", "utm_source"], ["um", "utm_medium"], ["uc", "utm_campaign"]].forEach(function (pair) {
                        var v = (q.get(pair[1]) || "").toLowerCase();
                        if (/^[a-z0-9][a-z0-9._+-]{0,39}$/.test(v)) f[pair[0]] = v;
                    });
                } catch (e) { /* no tags */ }
                var w = scr && scr.width;
                if (w > 0) f.w = w < 480 ? "xs" : w < 768 ? "s" : w < 1280 ? "m" : w < 1920 ? "l" : "xl";
                var lang = String((nav && nav.language) || "").toLowerCase().split("-")[0];
                if (/^[a-z]{2,3}$/.test(lang)) f.l = lang;
                return f;
            }
            // beat-facts:end
            // Crashes and failed launches, kept until the beats can start. A crash right at startup is a failed launch.
            var events = {}, sendNow = null, started = Date.now(), launchFailed = false;
            function beatEvent(kind) {
                if (!client) return;
                if (kind === "lf") {
                    if (launchFailed) return;
                    launchFailed = true;
                }
                events[kind] = Math.min(5, (events[kind] || 0) + 1);
                if (sendNow) sendNow();
            }
            ctx.beatEvent = beatEvent;
            ctx.addHook("crashReportShow", function () { beatEvent(Date.now() - started < STARTUP_MS ? "lf" : "x"); });
            // One scrubbed crash report per page load (POST <PLAY_PATH>crash, RESEARCH-REPORT-2 K14), sent from inside the
            // game's crash hook as its README asks, only while this site collects stats (site.json "beat") and never when
            // the player opted out (above). Only crashFacts' allowlist leaves the page: the exception class, its message
            // scrubbed, class.method frames and a GPU family. The report's username, options, servers, page address,
            // time zone and browser details stay here. The play Worker checks and scrubs it all again.
            // crash-scrub:start (the play Worker holds the same function; test/worker.test.mjs runs both)
            // A crash message reduced to an allowlist (K14): numbers, addresses, quoted text, paths and ids become placeholders,
            // and then only common error-message words, Java/game class names (java., net.minecraft., ...) and *Exception/*Error
            // names stay. Every other word (a host name, a username, a world name) becomes "*". Over-scrubbing is fine.
            function crashScrub(s, max) {
                var words = {};
                ("a about access active after again all already an and any are argument array as at attempt attempted available bad " +
                 "be been before being bounds buffer but by call called can cannot cast caught class client close closed code " +
                 "compile connect connection context could create data decode decoding defined denied did disconnected does done " +
                 "element empty encode encoding end ended entity error exceeded exception expected failed failure false fatal file " +
                 "find for found frame from function game get got handshake has have id illegal in index initialized instance " +
                 "internal invalid ip is it its key kicked length level limit link list load loaded loading local lost malformed " +
                 "maximum memory method missing must native negative network new no non not null number object of on open or out " +
                 "overflow packet parse path permission player players program properties property protocol quota range read " +
                 "reading reason received refused required reset resource result returned script server set setting shader should " +
                 "size socket stack state status storage string support supported text texture than that the this thrown timed " +
                 "timeout to too type uncaught undefined unexpected unknown unsupported url email value version was webgl " +
                 "websocket were when while with without world write writing wrong").split(" ").forEach(function (w) { words[w] = true; });
                return String(s)
                    .replace(/[^\x20-\x7e]/g, " ")
                    .replace(/(["'`])(?:(?!\1).){0,200}\1/g, "<text>")
                    .replace(/\b[a-z][a-z0-9+.-]{1,15}:\/\/\S*/gi, "<url>")
                    .replace(/#xl=\S*/gi, "<url>")
                    .replace(/\S+@\S+/g, "<email>")
                    .replace(/\b[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}\b/gi, "<id>")
                    .replace(/\b[0-9a-f]{0,4}(?::[0-9a-f]{0,4}){2,7}\b/gi, "<ip>")
                    .replace(/(?:[A-Za-z]:)?(?:[\\/][^\s\\/]+){2,}[\\/]?/g, "<path>")
                    .replace(/[\w.-]*\d[\w.-]*/g, "#")
                    .replace(/[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*/g, function (w) {
                        if (words[w.toLowerCase()]) return w;
                        if (/^(?:java|javax|jdk|sun|net\.minecraft|net\.lax1dude|org\.teavm|io\.netty)\.[\w$.]+$/.test(w)) return w;
                        return /^[A-Z][A-Za-z]{0,60}(?:Exception|Error)$/.test(w) ? w : "*";
                    })
                    .replace(/\*(?:[\s.:_-]*\*)+/g, "*")
                    .replace(/\s+/g, " ")
                    .trim()
                    .slice(0, max);
            }
            // crash-scrub:end
            // crash-facts:start (test/worker.test.mjs runs it)
            // {ex, m, f, g} from the report text, or null when it names no exception. The first exception and its frames only:
            // the Minecraft crash report's "Details:" sections (world, entities, coordinates) are never read.
            function crashFacts(report) {
                var EX = /^\s*(?:Caused by:\s*)?((?:[A-Za-z_$][\w$]*\.)+[A-Za-z_$][\w$]*(?:Exception|Error|Throwable)[\w$]*)(?::\s?(.*))?$/;
                var AT = /^\s*at\s+([A-Za-z_$<][\w$<>.]*?)\s*(?:\(.*)?$/;
                var FRAME = /^(?=.{1,160}$)[A-Za-z_$<][\w$<>]*(?:\.[A-Za-z_$<][\w$<>]*)*$/;
                var lines = String(report).split(/\r?\n/), ex = "", m = "", f = [];
                for (var i = 0; i < lines.length && i < 400; i++) {
                    if (!ex) {
                        var e = EX.exec(lines[i]);
                        if (e) { ex = e[1]; m = e[2] || ""; }
                        continue;
                    }
                    var a = AT.exec(lines[i]);
                    if (!a) {
                        if (f.length) break;
                        continue;
                    }
                    if (FRAME.test(a[1])) f.push(a[1]);
                    if (f.length >= 15) break;
                }
                if (!ex || ex.length > 160) return null;
                var gpus = [[/swiftshader/i, "swiftshader"], [/nvidia|geforce|quadro/i, "nvidia"], [/\bamd\b|radeon/i, "amd"], [/intel/i, "intel"],
                            [/apple/i, "apple"], [/adreno|qualcomm/i, "qualcomm"], [/\bmali\b|\barm\b/i, "arm"], [/powervr|imagination/i, "imagination"]];
                var gl = lines.filter(function (l) { return /renderer|vendor/i.test(l) && !/^\s*at\s/.test(l); }).join(" "), g = "";
                for (var j = 0; j < gpus.length && !g; j++) if (gpus[j][0].test(gl)) g = gpus[j][1];
                if (!g && /webgl/i.test(report)) g = "other";
                return { ex: ex, m: crashScrub(m, 160), f: f, g: g };
            }
            // crash-facts:end
            var crashSent = false, statsOn = false;
            ctx.site.doc.then(function (doc) { statsOn = Boolean(doc) && Number.isInteger(doc.beat) && doc.beat >= 1; }).catch(function () {});
            ctx.addHook("crashReportShow", function (report) {
                if (crashSent || !statsOn || !client || stopped || optedOut()) return;
                crashSent = true;
                var c = crashFacts(report), body;
                if (!c) return;
                var msg = { c: client, v: variant, ex: c.ex, f: c.f };
                var folder = /\/(?:js|wasm)\/([0-9]{8}-[0-9a-f]{10})\//.exec(location.pathname);
                if (folder) msg.b = folder[1];
                if (c.m) msg.m = c.m;
                if (c.g) msg.g = c.g;
                try {
                    body = JSON.stringify(msg);
                    var crashUrl = new URL("../../crash", ctx.site.src).href;
                    if (new URL(crashUrl).origin !== location.origin) return;
                    fetch(crashUrl, { method: "POST", headers: { "Content-Type": "application/json" }, body: body, keepalive: true, credentials: "same-origin" })
                        .catch(function () { /* only a missed report */ });
                } catch (e) {
                    try { navigator.sendBeacon(new URL("../../crash", ctx.site.src).href, new Blob([body], { type: "application/json" })); } catch (e2) { /* missed */ }
                }
            });
            function sessionId() {
                var id = null;
                try { id = sessionStorage.getItem(KEY); } catch (e) { /* blocked: one id for this page load */ }
                if (id && ID.test(id)) return id;
                // the launcher's tab session, from the link (#xl= s), so a game on a play host counts as the same visit; only
                // when this tab has none of its own, and never used for anything else (J6)
                if (ctx.launch && ctx.launch.s && ID.test(ctx.launch.s)) {
                    try { sessionStorage.setItem(KEY, ctx.launch.s); } catch (e) { /* this page load only */ }
                    return ctx.launch.s;
                }
                var bytes = crypto.getRandomValues(new Uint8Array(16));
                id = "";
                for (var i = 0; i < 16; i++) id += (bytes[i] < 16 ? "0" : "") + bytes[i].toString(16);
                try { sessionStorage.setItem(KEY, id); } catch (e) { /* see above */ }
                return id;
            }
            ctx.site.doc.then(function (doc) {
                var percent = doc && doc.beat;
                if (!Number.isInteger(percent) || percent < 1 || percent > 100 || stopped || optedOut()) return;
                var id = sessionId();
                if (!beatSampled(id, percent)) return;
                var last = 0, timer = null, fresh = null, shownMs = 0, shownSince = document.visibilityState === "visible" ? Date.now() : 0;
                // Seconds visible since the last beat
                function seconds() {
                    var ms = shownMs + (shownSince ? Date.now() - shownSince : 0);
                    shownMs = 0;
                    if (shownSince) shownSince = Date.now();
                    return Math.min(3600, Math.round(ms / 1000));
                }
                // Is this the tab's first beat from this client? Marked in the list the launcher keeps of what the tab was counted for.
                function newHere() {
                    if (!client) return false;
                    var mark = "n:" + client;
                    try {
                        var list = JSON.parse(sessionStorage.getItem(SEEN_KEY) || "[]");
                        if (!Array.isArray(list)) list = [];
                        if (list.indexOf(mark) !== -1) return false;
                        list.push(mark);
                        sessionStorage.setItem(SEEN_KEY, JSON.stringify(list));
                    } catch (e) { /* blocked: new for this page load */ }
                    return true;
                }
                function factsOnce() {
                    var seen = false;
                    try {
                        seen = sessionStorage.getItem(FACTS_KEY) === "1";
                        sessionStorage.setItem(FACTS_KEY, "1");
                    } catch (e) { /* blocked: the Worker only uses them on a new session anyway */ }
                    return seen ? null : beatFacts(document, location, navigator, window.screen, "game");
                }
                function stop() {
                    stopped = true;
                    clearTimeout(timer);
                }
                // fetch first, so a refusal can be seen; a beacon only where fetch isn't there
                function answer(res) {
                    if (!res || res.status === 204 || res.ok) return;
                    if (res.status === 429) return stop();
                    // Cloudflare's own "error code: 1027" page (the daily limit), whatever its status
                    res.text().then(function (t) { if (/\b1027\b/.test(t)) stop(); }).catch(function () {});
                }
                function send(end) {
                    if (stopped) return;
                    if (optedOut()) return stop();
                    last = Date.now();
                    var msg = { s: id, p: "game", c: client, v: variant }, facts = factsOnce(), t = seconds();
                    if (facts) msg.f = facts;
                    if (fresh === null) fresh = newHere();
                    if (fresh) msg.n = 1;
                    fresh = false;
                    if (t > 0) msg.t = t;
                    if (end) msg.end = 1;
                    // Testing site only (site.json "testers", which the play Worker sends only with SITE_ROLE "testing"): after the tester closed the launcher's one-time notice with OK, the
                    // beat says so ("ta"), and the play Worker records it for that tester, whom it knows from Access itself
                    if (doc.testers === 1 && ctx.stored("xl-tester-notice") === "1") msg.ta = {};
                    if (Object.keys(events).length) msg.e = events;
                    events = {};
                    var body = JSON.stringify(msg);
                    // the page is going away: a beacon is what browsers still send then (fetch only if it's refused)
                    if (end) {
                        try {
                            if (navigator.sendBeacon(url, new Blob([body], { type: "application/json" }))) return;
                        } catch (e) { /* no beacon: fetch */ }
                    }
                    try {
                        // same-origin credentials, like a beacon: a private site's Access cookie has to come along
                        fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: body, keepalive: true, credentials: "same-origin" })
                            .then(answer, function () { /* only a missed count */ });
                        return;
                    } catch (e) { /* no fetch: try a beacon */ }
                    try {
                        navigator.sendBeacon(url, new Blob([body], { type: "application/json" }));
                    } catch (e) { /* only a missed count */ }
                }
                function schedule() {
                    clearTimeout(timer);
                    if (stopped) return;
                    timer = setTimeout(function () {
                        if (document.visibilityState === "visible") send();
                        schedule();
                    }, EVERY_MS);
                }
                document.addEventListener("visibilitychange", function () {
                    if (document.visibilityState === "visible") shownSince = shownSince || Date.now();
                    else if (shownSince) {
                        shownMs += Date.now() - shownSince;
                        shownSince = 0;
                    }
                    if (stopped || document.visibilityState !== "visible" || Date.now() - last <= EVERY_MS) return;
                    send();
                    schedule();
                });
                // The last beat, as the page goes; back from the back/forward cache, beats start again
                window.addEventListener("pagehide", function () {
                    clearTimeout(timer);
                    send(true);
                });
                window.addEventListener("pageshow", function (event) {
                    if (!event || !event.persisted || stopped) return;
                    shownSince = document.visibilityState === "visible" ? Date.now() : 0;
                    send();
                    schedule();
                });
                sendNow = send;
                send();
                schedule();
            }).catch(function () { /* no site.json: no beats */ });
        } },

        // Phase 2: the runtime's own small menu, for a game on a play host: top-level, and only when site.json says where
        // the launcher is (LAUNCHER_URL). In the launcher's frame the launcher's own menu does all this. A corner button, or
        // Alt+M (a keyboard way out, H4): Back to launcher, Full screen, the info overlay, World backups. Chromium: storage
        // persist() once, which never asks the player; Firefox: a "Keep my worlds safe" item (Firefox asks); iOS: a tip.
        // Nothing is called on Safari in a tab (D2). DOM only, no dialogs.
        // Texture packs (the packs page, /play/packs): before the game boots, the packs chosen for this build's version are
        // put into the game's own storage, in order, the way its Resource Packs screen would; packs we put there before and
        // that aren't chosen any more are taken out. The player's own packs (imported in the game) are never touched: what
        // we added is recorded in "xl-packs-own:<database>". Per family, from the games' code and tested in the real builds:
        //  1.8 (EaglercraftX and its forks): IndexedDB "..._1_8_8_<resourcePacksDB>" store "filesystem" {path, data}, files at
        //      resourcepacks/<folder>/..., the list in resourcepacks/manifest.json, and in <ns>.g (gzip text) the lines
        //      resourcePacks (lowest first) and incompatibleResourcePacks (so other pack formats aren't dropped).
        //  1.12, 1.21 and 26: the same kind of storage with their own names and lists (see specOf below).
        //  1.5.2 (sp2.01): IndexedDB "eagStorage2", files at texturepacks/<folder>/..., the folder list in the __LIST__ row, and
        //      one pack only, named by "skin" in _eaglercraft.g (NBT): the chosen packs are merged into one, the top one winning.
        // At most 20 s before the game starts anyway; a failure leaves the game as it was.
        { name: "packs", setup: function (ctx) {
            var fam = packFamilyOfMc(ctx.build.mc);
            if (ctx.page || !fam || typeof indexedDB === "undefined" || !indexedDB) return;
            var kind = fam === "1.5" ? (ctx.build.client === "eaglercraft-1.5.2" ? "152" : null) : "fs";
            if (!kind) return;
            var chosen = packsChosen(fam);
            function ownKey(db) { return "xl-packs-own:" + db; }
            function ownOf(db) { try { var v = JSON.parse(ctx.stored(ownKey(db))); return v && Array.isArray(v.folders) ? v : { folders: [] }; } catch (e) { return { folders: [] }; } }
            var GZ = typeof CompressionStream === "function" && typeof DecompressionStream === "function";
            function through(bytes, Stream) {
                return new Response(new Blob([bytes]).stream().pipeThrough(new Stream("gzip"))).arrayBuffer().then(function (x) { return new Uint8Array(x); });
            }
            function opened(name) {
                return new Promise(function (resolve, reject) {
                    var r = indexedDB.open(name, 1);
                    r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains("filesystem")) r.result.createObjectStore("filesystem", { keyPath: ["path"] }); };
                    r.onsuccess = function () { resolve(r.result); };
                    r.onerror = function () { reject(r.error); };
                    r.onblocked = function () { reject(packFail("blocked")); };
                });
            }
            function req(r) { return new Promise(function (resolve, reject) { r.onsuccess = function () { resolve(r.result); }; r.onerror = function () { reject(r.error); }; }); }
            // The chosen packs of this family, top first, unzipped: [{folder, name, files: [[path, bytes]]}]
            function loadPacks() {
                if (!chosen.length) return Promise.resolve([]);
                return packsTx("readonly", function (s) { return s.getAll(); }).then(function (all) {
                    var byId = {};
                    (all || []).forEach(function (p) { byId[p.id] = p; });
                    var list = chosen.map(function (id) { return byId[id]; }).filter(function (p) { return p && p.bytes && (p.family === fam || (!p.family && p.pickedFor === fam)); });
                    return Promise.all(list.map(function (p) {
                        var u8 = p.bytes instanceof Uint8Array ? p.bytes : new Uint8Array(p.bytes), entries = zipEntries(u8), root = packRoot(entries) || "";
                        var files = entries.filter(function (e) { return e.name.indexOf(root) === 0 && !/\/$/.test(e.name) && e.name.length > root.length && e.name.indexOf("..") === -1; });
                        return Promise.all(files.map(function (e) { return zipRead(u8, e).then(function (d) { return [e.name.slice(root.length), d]; }); }))
                            .then(function (fl) { return { folder: "xl-" + p.id.replace(/[^a-z0-9]/gi, ""), name: String(p.name).slice(0, 80), files: fl }; });
                    }));
                });
            }
            // Where each family keeps packs (packs-research reports, each tested with a red test pack in the real builds):
            //  1.8  ..._1_8_8_<resourcePacksDB>, manifest, <ns>.g gzip, bare folder ids (and incompatibleResourcePacks)
            //  1.12 ..._1_12_2_ (fixed: packs share the worlds database), manifest, _eaglercraft_1.12.g plain text, bare ids
            //  1.21 ..._1_8_8_<resourcePacksDB>, manifest, _eaglercraft_1.21.g plain text, "file/<folder>" ids after "vanilla"
            //  26   ..._1_8_8_<worldsDB> (26.3-JM's own prefix is added by its page), no manifest, _eaglercraftX.g gzip, "file/" ids
            var FS = "_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_";
            function nameOk(v) { return typeof v === "string" && /^[A-Za-z0-9_.-]{1,64}$/.test(v) ? v : null; }
            // Clients whose own names differ from their family's, fixed in their builds (packs-research reports): Starlike sets
            // its options only when its Play is pressed, so they can't be read in time
            var PACK_NAMES = { starlike: { resourcePacksDB: "resourcePacks_starlike", localStorageNamespace: "_eaglercraftX_starlike" } };
            function specOf(x) {
                var own = PACK_NAMES[ctx.build.client];
                if (own) x = { resourcePacksDB: x.resourcePacksDB || own.resourcePacksDB, localStorageNamespace: x.localStorageNamespace || own.localStorageNamespace, worldsDB: x.worldsDB };
                var ns = nameOk(x.localStorageNamespace) || (ctx.build.profile && nameOk(ctx.build.profile.ns));
                if (fam === "1.8") return { db: FS + "1_8_8_" + (nameOk(x.resourcePacksDB) || "resourcePacks"), key: (ns || "_eaglercraftX") + ".g", gz: true, manifest: true, prefix: "", vanilla: false };
                // Tuff JS keeps packs in their own database (no "Stupid fix" sharing them with the worlds); Tuff WASM uses the shared one like other 1.12 builds
                if (fam === "1.12") return { db: FS + "1_12_2_" + (ctx.build.client === "tuff-client" && ctx.build.variant === "js" ? nameOk(x.resourcePacksDB) || "resourcePacks" : ""), key: (ns || "_eaglercraft_1.12") + ".g", gz: false, manifest: true, prefix: "", vanilla: false };
                // version: a new settings file starts with the data version the game writes, or it throws the file away
                // format: the resource format the game takes. On these (vanilla code) a pack listed as incompatible that turns
                // out to fit is dropped from the selected list, so only packs that don't fit go on that list.
                if (fam === "1.21") return { db: FS + "1_8_8_" + (nameOk(x.resourcePacksDB) || "resourcePacks"), key: (ns || "_eaglercraft_1.21") + ".g", gz: false, manifest: true, prefix: "file/", vanilla: true, version: 4671, format: 75 };
                // 26.3 and later (seen 2026-11-23): the same database, but every folder needs its ".eaglerfsdir" marker or the
                // game says the pack "doesn't seem to exist anymore", and the settings are also an options.txt file in it.
                // Its data version is 5023 and it takes resource format 97 (found by loading packs of formats 88 to 110)
                var m26 = /^26\.(\d+)/.exec(String(ctx.build.mc || "")), fsdir = !!m26 && Number(m26[1]) >= 3;
                if (fam === "26") return { db: FS + "1_8_8_" + (nameOk(x.worldsDB) || "worlds"), key: (ns || "_eaglercraftX") + ".g", gz: true, manifest: false, prefix: "file/", vanilla: true, version: fsdir ? 5023 : 4903, format: fsdir ? 97 : 88, fsdir: fsdir };
                return null;
            }
            // 26.3+: the same two lists in the options.txt file the game keeps in its database (only when it's there:
            // a first start takes them from <ns>.g)
            function optionsFile(dbName, edit) {
                return opened(dbName).then(function (db) {
                    return new Promise(function (resolve) {
                        var tx = db.transaction("filesystem", "readwrite"), st = tx.objectStore("filesystem");
                        tx.oncomplete = tx.onerror = tx.onabort = function () { db.close(); resolve(); };
                        req(st.get(["options.txt"])).then(function (row) {
                            if (!row || !row.data) return;
                            st.put({ path: "options.txt", data: new TextEncoder().encode(edit(new TextDecoder().decode(row.data))).buffer });
                        }).catch(function () { try { tx.abort(); } catch (e) { /* done */ } });
                    });
                });
            }
            function installFs(x) {
                var spec = specOf(x);
                if (!spec) return Promise.resolve();
                var dbName = spec.db, own = ownOf(dbName);
                if (!chosen.length && !own.folders.length) return Promise.resolve();
                if (spec.gz && !GZ) return Promise.resolve();
                return loadPacks().then(function (packs) {
                    return opened(dbName).then(function (db) {
                        return new Promise(function (resolve, reject) {
                            var tx = db.transaction("filesystem", "readwrite"), st = tx.objectStore("filesystem"), enc = new TextEncoder();
                            tx.oncomplete = function () { db.close(); resolve(); };
                            tx.onerror = tx.onabort = function () { db.close(); reject(tx.error || packFail("db")); };
                            (spec.manifest ? req(st.get(["resourcepacks/manifest.json"])) : Promise.resolve(null)).then(function (man) {
                                var list = [];
                                try { list = JSON.parse(new TextDecoder().decode(man.data)).resourcePacks || []; } catch (e) { list = []; }
                                if (!Array.isArray(list)) list = [];
                                var mine = {};
                                own.folders.concat(packs.map(function (p) { return p.folder; })).forEach(function (f) { mine[f] = true; });
                                Object.keys(mine).forEach(function (f) { var lo = "resourcepacks/" + f + "/"; st.delete(IDBKeyRange.bound([lo], [lo + "\uffff"])); });
                                list = list.filter(function (e) { return !(e && mine[e.folder]); });
                                if (spec.fsdir && packs.length) st.put({ path: "resourcepacks/.eaglerfsdir", data: new ArrayBuffer(0) });
                                packs.forEach(function (p) {
                                    var domains = {}, dirs = {};
                                    dirs["resourcepacks/" + p.folder] = true;
                                    p.files.forEach(function (f) {
                                        var m = /^assets\/([^/]+)\//.exec(f[0]);
                                        if (m) domains[m[1]] = true;
                                        var path = "resourcepacks/" + p.folder + "/" + f[0];
                                        st.put({ path: path, data: f[1].slice().buffer });
                                        for (var cut = path.lastIndexOf("/"); cut > ("resourcepacks/" + p.folder).length; cut = path.lastIndexOf("/", cut - 1)) dirs[path.slice(0, cut)] = true;
                                    });
                                    if (spec.fsdir) Object.keys(dirs).forEach(function (d) { st.put({ path: d + "/.eaglerfsdir", data: new ArrayBuffer(0) }); });
                                    list.push({ folder: p.folder, name: p.name, timestamp: Date.now(), domains: Object.keys(domains), xlauncher: 1 });
                                });
                                if (spec.manifest) st.put({ path: "resourcepacks/manifest.json", data: enc.encode(JSON.stringify({ resourcePacks: list })).buffer });
                            }).catch(function () { try { tx.abort(); } catch (e) { /* done */ } });
                        });
                    }).then(function () {
                        // <ns>.g: the two lists, ours last (the top pack last), every other line as it was
                        var key = spec.key;
                        return gLocked(key, function () {
                        var old = ctx.stored(key);
                        var read = old === null ? Promise.resolve("") : (spec.gz ? through(ctx.b64ToBytes(old), DecompressionStream) : Promise.resolve(ctx.b64ToBytes(old)))
                            .then(function (u) { return new TextDecoder().decode(u); });
                        function edit(text) {
                            var lines = text.split("\n").filter(function (l) { return l !== ""; });
                            if (!lines.length && spec.version) lines.push("version:" + spec.version);
                            var get = function (k) { var l = lines.filter(function (s) { return s.indexOf(k + ":") === 0; })[0]; try { var v = l ? JSON.parse(l.slice(k.length + 1)) : []; return Array.isArray(v) ? v : []; } catch (e) { return []; } };
                            var set = function (k, v) { var at = -1; lines.forEach(function (s, i) { if (s.indexOf(k + ":") === 0) at = i; }); var l = k + ":" + JSON.stringify(v); if (at < 0) lines.push(l); else lines[at] = l; };
                            var mine = {};
                            own.folders.concat(packs.map(function (p) { return p.folder; })).forEach(function (f) { mine[spec.prefix + f] = true; });
                            var ours = packs.map(function (p) { return spec.prefix + p.folder; }).reverse();
                            var on = get("resourcePacks").filter(function (f) { return !mine[f]; });
                            if (spec.vanilla && on.indexOf("vanilla") === -1) on.unshift("vanilla");
                            set("resourcePacks", on.concat(ours));
                            var odd = spec.vanilla ? packs.filter(function (p) {
                                var meta = p.files.filter(function (f) { return f[0] === "pack.mcmeta"; })[0];
                                return !meta || !packFits(new TextDecoder().decode(meta[1]), spec.format);
                            }).map(function (p) { return spec.prefix + p.folder; }).reverse() : ours;
                            set("incompatibleResourcePacks", get("incompatibleResourcePacks").filter(function (f) { return !mine[f]; }).concat(odd));
                            return lines.join("\n") + "\n";
                        }
                        return read.then(function (text) {
                            var bytes = new TextEncoder().encode(edit(text));
                            return spec.gz ? through(bytes, CompressionStream) : bytes;
                        }).then(function (out) {
                            ctx.store(key, ctx.bytesToB64(out));
                            ctx.store(ownKey(dbName), JSON.stringify({ v: 1, folders: packs.map(function (p) { return p.folder; }) }));
                            if (spec.fsdir) return optionsFile(dbName, edit);
                        });
                        });
                    });
                });
            }
            function install152() {
                var dbName = "eagStorage2", folder = "xl_launcher", own = ownOf(dbName);
                var key = ctx.build.server_list && ctx.build.server_list.format === "g" && /^[A-Za-z0-9_.-]{1,80}$/.test(ctx.build.server_list.key || "") ? ctx.build.server_list.key : "_eaglercraft.g";
                if (!chosen.length && !own.folders.length) return Promise.resolve();
                return loadPacks().then(function (packs) {
                    // one pack: the lowest first, each higher one on top of it
                    var merged = {};
                    packs.slice().reverse().forEach(function (p) { p.files.forEach(function (f) { merged[f[0]] = f[1]; }); });
                    var on = packs.length > 0;
                    return opened(dbName).then(function (db) {
                        return new Promise(function (resolve, reject) {
                            var tx = db.transaction("filesystem", "readwrite"), st = tx.objectStore("filesystem");
                            tx.oncomplete = function () { db.close(); resolve(); };
                            tx.onerror = tx.onabort = function () { db.close(); reject(tx.error || packFail("db")); };
                            var lo = "texturepacks/" + folder + "/";
                            st.delete(IDBKeyRange.bound([lo], [lo + "\uffff"]));
                            Object.keys(merged).forEach(function (path) { st.put({ path: lo + path, data: merged[path].slice().buffer }); });
                            req(st.get(["__LIST__"])).then(function (row) {
                                var names = row && row.data ? new TextDecoder().decode(row.data).split("\n").filter(Boolean) : [];
                                names = names.filter(function (n) { return n !== folder; });
                                if (on) names.push(folder);
                                st.put({ path: "__LIST__", data: new TextEncoder().encode(names.join("\n")).buffer });
                            }).catch(function () { try { tx.abort(); } catch (e) { /* done */ } });
                        });
                    }).then(function () {
                        var raw = ctx.stored(key), bytes = raw ? ctx.b64ToBytes(raw) : null;
                        var cur = nbtSetString(bytes, "skin", "Default");     // read the current value without trusting the result yet
                        var prev = typeof own.skin === "string" ? own.skin : cur.old !== null && cur.old !== folder ? cur.old : "Default";
                        var next = on ? folder : (cur.old === folder ? prev : cur.old);
                        if (next !== null && next !== cur.old) ctx.store(key, ctx.bytesToB64(nbtSetString(bytes, "skin", next).bytes));
                        ctx.store(ownKey(dbName), JSON.stringify({ v: 1, folders: on ? [folder] : [], skin: on ? prev : null }));
                    });
                });
            }
            // 1.8: the game's own names come from its options, which its page sets before it starts (Starlike: before its Play)
            function x18Opts() {
                return new Promise(function (resolve) {
                    var tries = 0;
                    (function look() {
                        var x = window.eaglercraftXOpts;
                        if (x && typeof x === "object") return resolve(x);
                        if (++tries > 60) return resolve({});
                        setTimeout(look, 50);
                    })();
                });
            }
            var job = kind === "fs" ? x18Opts().then(installFs) : install152();
            ctx.waitFor(Promise.race([job.catch(function () { /* left as it was */ }), new Promise(function (resolve) { setTimeout(resolve, 20000); })]));
        } },

        // Keep running in a background tab (Settings, opt-in; Preston, 2026-11-21). Browsers slow a hidden tab's timers
        // to once a minute and may freeze it, so a game in another tab can stall and a server can drop the player. While
        // this page is hidden: a Web Lock (Chrome doesn't freeze a page holding one) and an inaudible 20 Hz tone at 0.1%
        // volume (a tab playing sound isn't throttled as hard). Both stop when the tab is in front again. Nothing is
        // recorded or sent. Browsers decide what they allow, so this helps but can't promise anything.
        { name: "keepalive", setup: function (ctx) {
            if (!ctx.launch || !ctx.launch.ka || ctx.page) return;
            var audio = null, lockHeld = false, release = null;
            function lock() {
                if (lockHeld || !navigator.locks || typeof navigator.locks.request !== "function") return;
                lockHeld = true;
                navigator.locks.request("xl-keepalive-" + Math.random().toString(36).slice(2), function () {
                    return new Promise(function (resolve) { release = resolve; });
                }).catch(function () { lockHeld = false; });
            }
            function unlock() { if (release) release(); release = null; lockHeld = false; }
            // An AudioContext can only start after a click or key press in this page: made on the first one
            function makeAudio() {
                if (audio) return;
                var AC = window.AudioContext || window.webkitAudioContext;
                if (!AC) return;
                try {
                    var a = new AC(), osc = a.createOscillator(), gain = a.createGain();
                    osc.frequency.value = 20;
                    gain.gain.value = 0.001;
                    osc.connect(gain);
                    gain.connect(a.destination);
                    osc.start();
                    a.suspend();
                    audio = a;
                } catch (e) { /* no audio: the lock still helps */ }
            }
            ["pointerdown", "keydown"].forEach(function (type) {
                addEventListener(type, function once() { makeAudio(); removeEventListener(type, once, true); }, true);
            });
            document.addEventListener("visibilitychange", function () {
                var hidden = document.visibilityState === "hidden";
                if (hidden) lock(); else unlock();
                if (audio) { try { (hidden ? audio.resume() : audio.suspend()).catch(function () {}); } catch (e) { /* ignore */ } }
            });
        } },

        { name: "menu", setup: function (ctx) {
            if (ctx.page || window.top !== window || !ctx.site) return;
            ctx.site.doc.then(function (doc) {
                var home = doc && playLauncher(doc.launcher);
                if (!home) return;
                var engine = playEngine(navigator), st = navigator.storage;
                if (engine === "chromium" && st && typeof st.persist === "function") {
                    Promise.resolve(typeof st.persisted === "function" ? st.persisted() : false)
                        .then(function (yes) { if (!yes) return st.persist(); }).catch(function () { /* only less safe */ });
                }
                var FONT = "font:13px/1.3 system-ui,-apple-system,'Segoe UI',sans-serif;color:#fff;";
                var wrap = document.createElement("div"), toggle = document.createElement("button"), panel = document.createElement("div");
                wrap.setAttribute("style", "position:fixed;top:6px;right:6px;z-index:2147483646;text-align:right;" + FONT);
                toggle.type = "button";
                toggle.textContent = "☰";
                var MENU_KEY = gameKeyLabel(GAME_KEYS.menu);
                toggle.setAttribute("aria-label", "Menu (" + MENU_KEY + ")");
                toggle.setAttribute("aria-keyshortcuts", MENU_KEY);
                toggle.title = "Menu (" + MENU_KEY + ")";
                toggle.setAttribute("aria-expanded", "false");
                toggle.setAttribute("style", "width:30px;height:30px;padding:0;border:1px solid rgba(255,255,255,.35);background:rgba(0,0,0,.45);" +
                    "color:#fff;font:18px/1 sans-serif;cursor:pointer;opacity:.45");
                toggle.addEventListener("mouseenter", function () { toggle.style.opacity = "1"; });
                toggle.addEventListener("mouseleave", function () { toggle.style.opacity = panel.hidden ? ".45" : "1"; });
                panel.hidden = true;
                panel.setAttribute("role", "menu");
                panel.setAttribute("style", "margin-top:4px;min-width:16rem;max-width:19rem;max-height:calc(100vh - 52px);overflow-y:auto;background:rgba(20,20,20,.95);border:1px solid #555;padding:4px;text-align:left");
                // An item's words, with its shortcut from the launcher's Settings (if the player set one) on the right
                function setText(b, text) {
                    b.textContent = text;
                    var key = b.__xlKey && gameKeyLabel(GAME_KEYS[b.__xlKey]);
                    if (!key) return;
                    var k = document.createElement("span");
                    k.textContent = key;
                    k.setAttribute("aria-hidden", "true");
                    k.setAttribute("style", "float:right;margin-left:12px;color:#999;" + FONT.replace("13px", "11px").replace("color:#fff;", ""));
                    b.appendChild(k);
                }
                function item(label, act, action) {
                    var b = document.createElement("button");
                    b.type = "button";
                    b.__xlKey = action || null;
                    if (action && GAME_KEYS[action]) b.setAttribute("aria-keyshortcuts", gameKeyLabel(GAME_KEYS[action]));
                    setText(b, label);
                    b.setAttribute("role", "menuitem");
                    b.setAttribute("style", "display:block;width:100%;margin:0;padding:7px 10px;border:0;background:transparent;text-align:left;cursor:pointer;" + FONT);
                    b.addEventListener("mouseenter", function () { b.style.background = "#3c8527"; });
                    b.addEventListener("mouseleave", function () { b.style.background = "transparent"; });
                    b.addEventListener("click", function () { act(b); });
                    panel.appendChild(b);
                    return b;
                }
                function setOpen(open) {
                    panel.hidden = !open;
                    toggle.setAttribute("aria-expanded", String(open));
                    toggle.style.opacity = open ? "1" : ".45";
                    if (open) {
                        try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) { /* not locked */ }
                        var first = panel.querySelector("button");
                        if (first) first.focus();
                    }
                }
                toggle.addEventListener("click", function () { setOpen(panel.hidden); });
                // Back: the launcher's own page again when it sent the player here in this tab (back/forward cache), else its address
                function leave() {
                    var from = "";
                    try { from = document.referrer ? new URL(document.referrer).origin : ""; } catch (e) { /* no referrer */ }
                    if (!(ctx.launch && ctx.launch.nt) && from === new URL(home).origin && history.length > 1) history.back();
                    else location.assign(home);
                }
                var armed = 0;
                var backItem = item("Back to launcher", function (b) {
                    if (!armed) {
                        setText(b, "Leave the game? Save and Quit to Title first");
                        armed = setTimeout(function () { armed = 0; setText(b, "Back to launcher"); }, 6000);
                        return;
                    }
                    clearTimeout(armed);
                    leave();
                }, "back");
                var full = item("Full screen", function () {
                    try {
                        if (document.fullscreenElement) document.exitFullscreen();
                        else document.documentElement.requestFullscreen().catch(function () { /* refused */ });
                    } catch (e) { /* no full screen here */ }
                    setOpen(false);
                }, "fullscreen");
                document.addEventListener("fullscreenchange", function () { setText(full, document.fullscreenElement ? "Exit full screen" : "Full screen"); });
                if (ctx.hud) {
                    var overlay = item(ctx.hud.on() ? "Hide info overlay" : "Show info overlay", function (b) {
                        setText(b, ctx.hud.toggle() ? "Hide info overlay" : "Show info overlay");
                    }, "hud");
                    var editItem = item("Edit overlay layout", function () { setOpen(false); ctx.hud.edit(); setText(overlay, "Hide info overlay"); }, "edit");
                    // Overlay settings, folded: which readouts show, their size and background, and Reset layout (Preston,
                    // 2026-11-21: the game site's menu has to be as good as the launcher's, which has all of these)
                    var more = item("Overlay settings ▸", function (b) {
                        sub.hidden = !sub.hidden;
                        b.textContent = sub.hidden ? "Overlay settings ▸" : "Overlay settings ▾";
                        b.setAttribute("aria-expanded", String(!sub.hidden));
                    });
                    more.setAttribute("aria-expanded", "false");
                    var sub = document.createElement("div");
                    sub.hidden = true;
                    sub.setAttribute("style", "padding:2px 10px 8px;text-align:left;");
                    var SMALL = FONT.replace("13px", "12px");
                    // Readouts by group, each an on/off chip (2026-11-24: Preston wanted more of them, and not one long list of
                    // checkboxes); the list scrolls inside the menu
                    var GROUPS = [["Performance", [["fps", "FPS"], ["fpsjoin", "Avg FPS since joining"], ["frame", "Frame time"], ["memory", "RAM"]]],
                        ["Position", [["coords", "Coordinates"], ["nether", "Nether XZ"], ["chunk", "Chunk"], ["facing", "Facing"], ["speed", "Speed"], ["distance", "Walked"]]],
                        ["Input", [["cps", "CPS"], ["keys", "Keystrokes"]]],
                        ["Connection", [["ping", "Ping"], ["pingjoin", "Avg ping since joining"], ["server", "Server"]]],
                        ["Server game", [["health", "Health"], ["food", "Food"], ["xp", "XP"], ["effects", "Effects"], ["tps", "TPS"], ["worldtime", "World time"], ["weather", "Weather"]]],
                        ["Time", [["session", "Session"], ["clock", "Clock"], ["date", "Date"]]],
                        ["Device", [["device", "Device"], ["screen", "Screen"], ["battery", "Battery"]]]];
                    var boxes = {};
                    function chipStyle(b, on) {
                        b.setAttribute("style", "margin:2px;padding:3px 8px;border-radius:999px;cursor:pointer;" + SMALL +
                            (on ? "background:#3c8527;border:1px solid #52a535;color:#fff;" : "background:#2b2b2b;border:1px solid #555;color:#ccc;"));
                    }
                    function setOne(name, on) {
                        var change = {};
                        change[name] = on;
                        if (on) change.on = true;       // picking a readout shows the overlay, as in the launcher
                        ctx.hud.set(change);
                        chipStyle(boxes[name], on);
                        boxes[name].setAttribute("aria-pressed", String(on));
                        setText(overlay, ctx.hud.on() ? "Hide info overlay" : "Show info overlay");
                    }
                    var list = document.createElement("div");
                    list.setAttribute("style", "max-height:38vh;overflow-y:auto;overscroll-behavior:contain;margin:0 -4px;padding:0 4px;");
                    GROUPS.forEach(function (g) {
                        var h = document.createElement("div");
                        h.textContent = g[0];
                        h.setAttribute("style", "margin:8px 0 2px;color:#9a9a9a;text-transform:uppercase;letter-spacing:.06em;" + SMALL.replace("12px", "10px"));
                        list.appendChild(h);
                        g[1].forEach(function (r) {
                            var b = document.createElement("button");
                            b.type = "button";
                            b.textContent = r[1];
                            var on = ctx.hud.get()[r[0]] === true;
                            b.setAttribute("aria-pressed", String(on));
                            boxes[r[0]] = b;
                            chipStyle(b, on);
                            b.addEventListener("click", function () { setOne(r[0], ctx.hud.get()[r[0]] !== true); });
                            list.appendChild(b);
                        });
                    });
                    sub.appendChild(list);
                    var all = document.createElement("div");
                    all.setAttribute("style", "display:flex;gap:6px;margin-top:6px;");
                    [["Show all", true], ["Hide all", false]].forEach(function (x) {
                        var b = document.createElement("button");
                        b.type = "button";
                        b.textContent = x[0];
                        b.setAttribute("style", "padding:3px 8px;background:#2b2b2b;border:1px solid #555;color:#ddd;cursor:pointer;" + SMALL);
                        b.addEventListener("click", function () {
                            var change = {};
                            Object.keys(boxes).forEach(function (k) { change[k] = x[1]; });
                            if (x[1]) change.on = true;
                            ctx.hud.set(change);
                            Object.keys(boxes).forEach(function (k) { chipStyle(boxes[k], x[1]); boxes[k].setAttribute("aria-pressed", String(x[1])); });
                            setText(overlay, ctx.hud.on() ? "Hide info overlay" : "Show info overlay");
                        });
                        all.appendChild(b);
                    });
                    sub.appendChild(all);
                    function row(name) {
                        var d = document.createElement("div");
                        d.setAttribute("style", "display:flex;align-items:center;gap:6px;margin-top:8px;" + SMALL);
                        var n = document.createElement("span");
                        n.textContent = name;
                        n.setAttribute("style", "min-width:76px;color:#bbb;");
                        d.appendChild(n);
                        sub.appendChild(d);
                        return d;
                    }
                    var sizeRow = row("Size"), sizes = {};
                    [["s", "Small"], ["m", "Normal"], ["l", "Large"]].forEach(function (s) {
                        var b = document.createElement("button");
                        b.type = "button";
                        b.textContent = s[1];
                        b.setAttribute("aria-pressed", String(ctx.hud.get().size === s[0]));
                        b.addEventListener("click", function () {
                            ctx.hud.set({ size: s[0] });
                            Object.keys(sizes).forEach(function (k) { paint(sizes[k], k === s[0]); });
                        });
                        sizes[s[0]] = b;
                        paint(b, ctx.hud.get().size === s[0]);
                        sizeRow.appendChild(b);
                    });
                    function paint(b, on) {
                        b.setAttribute("aria-pressed", String(on));
                        b.setAttribute("style", "padding:3px 8px;border:1px solid " + (on ? "#3c8527" : "rgba(255,255,255,.3)") + ";background:" +
                            (on ? "#3c8527" : "transparent") + ";cursor:pointer;" + SMALL);
                    }
                    var bgRow = row("Background"), bg = document.createElement("input");
                    bg.type = "range";
                    bg.min = "0";
                    bg.max = "100";
                    bg.step = "10";
                    bg.value = String(ctx.hud.get().bg);
                    bg.setAttribute("aria-label", "Overlay background opacity");
                    bg.setAttribute("style", "flex:1;accent-color:#3c8527;");
                    bg.addEventListener("input", function () { ctx.hud.set({ bg: Number(bg.value) }); });
                    bgRow.appendChild(bg);
                    var reset = document.createElement("button");
                    reset.type = "button";
                    reset.textContent = "Reset layout";
                    reset.setAttribute("style", "margin-top:8px;padding:4px 10px;border:1px solid rgba(255,255,255,.3);background:transparent;cursor:pointer;" + SMALL);
                    reset.addEventListener("click", function () {
                        ctx.hud.set({ w: {}, pos: "tl" });
                        reset.textContent = "Every readout is back top-left";
                        setTimeout(function () { reset.textContent = "Reset layout"; }, 3000);
                    });
                    sub.appendChild(reset);
                    panel.appendChild(sub);
                    // what changed elsewhere (Edit layout, Alt+H) shows the next time the menu opens
                    toggle.addEventListener("click", function () {
                        var s = ctx.hud.get();
                        Object.keys(boxes).forEach(function (k) { chipStyle(boxes[k], s[k] === true); boxes[k].setAttribute("aria-pressed", String(s[k] === true)); });
                        Object.keys(sizes).forEach(function (k) { paint(sizes[k], k === s.size); });
                        bg.value = String(s.bg);
                    });
                }
                item("World backups", function () {
                    window.open(new URL("../../worlds", ctx.site.src).href, "_blank", "noopener");
                    setOpen(false);
                });
                if (engine === "gecko" && st && typeof st.persist === "function") {
                    item("Keep my worlds safe", function (b) {
                        Promise.resolve(st.persist()).then(function (yes) {
                            b.textContent = yes ? "Worlds kept safe in this browser" : "Not allowed: download copies in World backups";
                        }, function () { b.textContent = "Not available in this browser"; });
                    });
                }
                if (engine === "ios") {
                    var tip = document.createElement("p");
                    tip.textContent = "Tip: add this site to your Home Screen to keep your worlds safer, and download copies under World backups.";
                    tip.setAttribute("style", "margin:6px 10px;color:#bbb;" + FONT.replace("color:#fff;", ""));
                    panel.appendChild(tip);
                }
                var hint = document.createElement("p");
                hint.textContent = MENU_KEY + " opens this menu from the game.";
                hint.setAttribute("style", "margin:6px 10px 4px;color:#999;text-align:left;" + FONT.replace("13px", "11px").replace("color:#fff;", ""));
                panel.appendChild(hint);
                wrap.appendChild(toggle);
                wrap.appendChild(panel);
                // The shortcuts set in the launcher (GAME_KEYS: Alt+M for the menu unless changed; fullscreen, edit layout and
                // back only when the player set them). The overlay's own is the hud module's.
                addEventListener("keydown", function (e) {
                    var act = gameKeyMatch(e, GAME_KEYS.menu) ? "menu" : gameKeyMatch(e, GAME_KEYS.fullscreen) ? "fullscreen"
                        : editItem && gameKeyMatch(e, GAME_KEYS.edit) ? "edit" : gameKeyMatch(e, GAME_KEYS.back) ? "back" : "";
                    if (act) {
                        e.stopImmediatePropagation();
                        e.preventDefault();
                        if (act === "menu") setOpen(panel.hidden);
                        else if (act === "fullscreen") full.click();
                        else if (act === "edit") editItem.click();
                        else {
                            // Back asks first, as its item does: the menu opens on it, already asking
                            setOpen(true);
                            if (!armed) backItem.click();
                            backItem.focus();
                        }
                    } else if (!panel.hidden && e.key === "Escape") {
                        e.stopImmediatePropagation();
                        setOpen(false);
                    }
                }, true);
                function attach() { document.body.appendChild(wrap); }
                if (document.body) attach();
                else document.addEventListener("DOMContentLoaded", attach);
                // the game empties the page when it boots (as the overlay found): put the menu back (seen 2026-11-24 on 1.8)
                setInterval(function () { if (!wrap.isConnected && document.body) attach(); }, 1000);
                // Some clients have their own buttons in the top-right corner (Eaglium 1.19.4: Keys, Profile, Settings):
                // the menu button moves left of them instead of covering one. Full-page layers and the game canvas don't count.
                function clear() {
                    if (!wrap.isConnected || !panel.hidden || typeof document.elementsFromPoint !== "function") return;
                    var right = 6;
                    for (var i = 0; i < 4; i++) {
                        wrap.style.right = right + "px";
                        var r = toggle.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
                        var hit = clearHit(document.elementsFromPoint(x, y), wrap, innerHeight);
                        if (!hit) return;
                        right = Math.max(right + 8, innerWidth - hit.left + 6);
                        if (right > innerWidth / 2) { wrap.style.right = "6px"; return; }
                    }
                }
                [1500, 5000, 12000, 30000].forEach(function (ms) { setTimeout(clear, ms); });
                addEventListener("resize", function () { setTimeout(clear, 300); });
            }).catch(function () { /* no site.json: no menu */ });
        } },

        // Phase 2: the play Worker's own pages (data-xl-page, see PAGE at the top), drawn with DOM calls only:
        //   worlds  (play host)  the worlds in this browser (download one as a file, back it up now, how to take it to a newer
        //           version), adding a world from a file, and the world backups (restore, delete, download);
        //   import  (play host)  moving everything from the launcher's address: a same-site frame of "export" on Chrome, Edge
        //           and Firefox, a popup window on macOS Safari, a popup tab on iOS with world files as the fallback (J6);
        //   export  (launcher's address)  the other end of the move (framed, or the popup), or, opened by itself, the worlds
        //           here to download as files (iOS).
        { name: "pages", setup: function (ctx) {
            if (!ctx.page) return;
            var main = document.getElementById("xl-page"), kit = ctx.worldsKit;
            if (!main) return;
            var idb = typeof indexedDB !== "undefined" && indexedDB ? indexedDB : null;
            var locks = navigator.locks && typeof navigator.locks.request === "function" ? navigator.locks : null;
            var engine = playEngine(navigator), ls = null;
            try { ls = localStorage; } catch (e) { /* blocked */ }
            var peers = String(document.documentElement.getAttribute("data-xl-peers") || "").split(" ").filter(function (o) {
                return /^https:\/\/[a-z0-9.-]+(:[0-9]{1,5})?$/.test(o);
            });
            var timer = { set: function (f, ms) { return setTimeout(f, ms); }, clear: function (t) { clearTimeout(t); } };
            var env = { indexedDB: idb, IDBKeyRange: typeof IDBKeyRange !== "undefined" ? IDBKeyRange : null, locks: locks, storage: ls,
                now: function () { return Date.now(); }, timer: timer };
            function el(tag, text, cls) {
                var e = document.createElement(tag);
                if (text) e.textContent = text;
                if (cls) e.className = cls;
                return e;
            }
            function add(parent) {
                for (var i = 1; i < arguments.length; i++) if (arguments[i]) parent.appendChild(arguments[i]);
                return parent;
            }
            function button(label, act, go) {
                var b = el("button", label, go ? "xl-go" : "");
                b.type = "button";
                b.addEventListener("click", function () { act(b); });
                return b;
            }
            // asks once more on the first click (no browser dialogs): the second click within 6 s does it
            function twoStep(label, again, act) {
                var armed = 0;
                return button(label, function (b) {
                    if (!armed) {
                        b.textContent = again;
                        armed = setTimeout(function () { armed = 0; b.textContent = label; }, 6000);
                        return;
                    }
                    clearTimeout(armed);
                    armed = 0;
                    b.textContent = label;
                    act(b);
                });
            }
            // GA4 on these pages too (2026-11-22): only when the launcher said "xl-ga" = "on" (as for the games), the ID from
            // clients.json beside this runtime, a clean address (/<play path><page>) and never a pack, mod or world name
            // beyond what the event says
            var gaQueue = [];
            // sent with every event (gtag.js ignores what "config" sets for its own page_view; see the stats module)
            var pageBase = { page_location: location.origin + location.pathname, page_title: String(document.title || ctx.page),
                site_host: location.hostname, own_domain: ctx.stored("xl-own-domain") === "1" ? "yes" : "no" };
            function gaSend(name, params) { var all = {}, k; for (k in pageBase) all[k] = pageBase[k]; for (k in params || {}) all[k] = params[k]; window.gtag("event", name, all); }
            function ga(name, params) {
                if (window.gtag && window.xlPageGa) gaSend(name, params);
                else if (gaQueue.length < 20) gaQueue.push([name, params || {}]);
            }
            (function () {
                if (!gaAllowed()) return;
                var src = runtimeSrc();
                if (!src) return;
                // this site's own ID (site.json "ga4") first, else the catalog's (clients.json)
                fetch(new URL("../../site.json", src).href, { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; })
                    .catch(function () { return null; }).then(function (site) {
                    var own = site && site.ga4;
                    if (typeof own === "string" && /^G-[A-Z0-9]{4,20}$/.test(own)) return { ga4: own };
                    return fetch(src.replace(/_runtime\/xl-runtime\.js(\?.*)?$/, "clients.json"), { credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; });
                }).then(function (doc) {
                    var id = doc && doc.ga4;
                    if (typeof id !== "string" || !/^G-[A-Z0-9]{4,20}$/.test(id)) return;
                    window.dataLayer = window.dataLayer || [];
                    window.gtag = function () { window.dataLayer.push(arguments); };
                    gaPrivate(window.gtag);
                    window.gtag("js", new Date());
                    window.gtag("set", { page_location: pageBase.page_location, page_title: pageBase.page_title });
                    window.gtag("config", id, { allow_google_signals: false, allow_ad_personalization_signals: false, send_page_view: false });
                    window.xlPageGa = true;
                    gaSend("page_view");
                    gaQueue.splice(0).forEach(function (e) { gaSend(e[0], e[1]); });
                    var s = document.createElement("script");
                    s.async = true;
                    s.src = "https://www.googletagmanager.com/gtag/js?id=" + encodeURIComponent(id);
                    document.head.appendChild(s);
                }, function () { /* no analytics */ });
            })();
            var status = el("p");
            status.setAttribute("role", "status");
            status.setAttribute("aria-live", "polite");
            function say(t) { status.textContent = t; }
            var ERR = {
                open: "A game is still open (here or in another tab). Close every game, then try again. Nothing was changed.",
                locks: "This browser can't tell whether a game is open, so this isn't possible here. Nothing was changed.",
                space: "Not enough free space in this browser. Delete an older backup, then try again. Nothing was changed.",
                damaged: "That copy doesn't match its record, so it wasn't used. Nothing was changed.",
                gone: "That backup is gone.", missing: "That world is gone from this browser.",
                file: "That isn't a world file this page can read (an .xlworld from this site, or an .epk world from Eaglercraft 1.8), or it is damaged. Nothing was changed.",
                epkname: "This world has a file whose name an .epk can't hold. Use Download (.xlworld) for it instead.",
                name: "There are too many worlds with that name. Rename one in the game first.",
                timeout: "The launcher's page stopped answering. Keep it open and try again.",
                busy: "A game is open on the launcher's site. Close it, then try again.",
                epk152: "This .epk holds a 1.5.2 world. Only Import World inside a 1.8 or 1.12 game can convert one; this page can't. Nothing was changed."
            };
            function oops(e) { say(ERR[e && e.code] || "That didn’t work. Nothing was changed."); }
            function download(name, bytes, ext) {
                var url = URL.createObjectURL(new Blob([bytes], { type: "application/octet-stream" })), a = el("a");
                a.href = url;
                a.download = String(name || "world").replace(/[^A-Za-z0-9 _.-]+/g, "_").slice(0, 60) + (ext || ".xlworld");
                document.body.appendChild(a);
                a.click();
                a.remove();
                setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
            }
            var src = runtimeSrc(), siteDoc = Promise.resolve(null);
            if (src) siteDoc = fetch(new URL("../../site.json", src).href, { credentials: "same-origin" })
                .then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
            // The testing site (site.json "role", from the play Worker's SITE_ROLE): worlds from other versions (Preston,
            // 2026-12-07, see the worlds module). The main site's page stays as it was.
            var testingRole = siteDoc.then(function (d) { return Boolean(d) && d.role === "testing"; });
            // Eaglercraft 1.12 (PeytonPlayz585's, and the clients built on it) keeps every world in this one database whatever
            // worldsDB says (its classes.js, 2026-12-07: the worlds filesystem gets no name of its own), same "filesystem" store
            // and layout as 1.8 (worlds_list.txt, worlds/<folder>/level0/...). Only the testing site's page lists it.
            var X12 = "_net_lax1dude_eaglercraft_v1_8_internal_PlatformFilesystem_1_12_2_";
            // Back to the launcher's Settings tab, where Worlds, Texture packs and Mods are opened (as a game's Back goes to its
            // version): the launcher's own page again when it sent the player here in this tab (it marked its address
            // ?page=settings before leaving), else its address with ?page=settings. top: first thing on the page.
            function homeLink(into, top) {
                siteDoc.then(function (doc) {
                    var home = doc && playLauncher(doc.launcher);
                    if (!home) return;
                    var a = el("a", top ? "← Back to Settings" : "Back to Settings");
                    a.href = home + "?page=settings";
                    a.addEventListener("click", function (e) {
                        var from = "";
                        try { from = document.referrer ? new URL(document.referrer).origin : ""; } catch (err) { /* no referrer */ }
                        if (from === new URL(home).origin && history.length > 1) { e.preventDefault(); history.back(); }
                    });
                    var p = add(el("p", "", top ? "xl-back" : ""), a);
                    if (top && into.firstChild) into.insertBefore(p, into.firstChild); else add(into, p);
                });
            }
            // the domain page keeps only its hostname (localStorage), so it works without IndexedDB
            if (ctx.page === "domain") { domainPage(); return; }
            if (!idb || !kit) {
                add(main, el("p", "This browser keeps no saved data for this site, so there is nothing here."));
                return;
            }
            var backups = kit.backups({ indexedDB: idb, IDBKeyRange: env.IDBKeyRange, locks: locks, now: env.now,
                storage: navigator.storage || null, subtle: window.crypto && window.crypto.subtle ? window.crypto.subtle : null });
            function versionOf(stamp) {
                for (var i = 0; i < kit.versions.length; i++) if (kit.versions[i][1] === stamp) return kit.versions[i][0];
                if (stamp === 1343) return "1.12";      // 1.12.2's DataVersion (a 1.12 world, on the testing site)
                if (stamp === 1) return "a newer version";
                var needs = kit.needs(stamp);
                return needs ? "a version up to " + needs : "a version newer than any listed here";
            }
            function unpack(b) {
                if (!b || b[0] !== 0x1f || b[1] !== 0x8b) return Promise.resolve(b);
                if (typeof DecompressionStream === "undefined") return Promise.resolve(null);
                return new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream("gzip"))).arrayBuffer()
                    .then(function (buf) { return new Uint8Array(buf); }, function () { return null; });
            }
            // The worlds in this browser: every game database (WORLDS_X18...) with worlds/<folder>/level.dat
            // also12: 1.12's worlds too (the testing site)
            function readWorlds(also12) {
                return Promise.resolve(typeof idb.databases === "function" ? idb.databases() : []).catch(function () { return []; }).then(function (list) {
                    var names = (list || []).map(function (x) { return x && x.name; })
                        .filter(function (n) { return typeof n === "string" && (n.indexOf(kit.X18) === 0 || (also12 && n === X12)); }).sort();
                    return Promise.all(names.map(function (db) {
                        return migrateOpen(idb, db, null).then(function (d) {
                            if (!d) return [];
                            if (!d.objectStoreNames.contains("filesystem")) { d.close(); return []; }
                            return migrateReq(d.transaction("filesystem", "readonly").objectStore("filesystem").getAllKeys()).then(function (ks) {
                                var arrayKeys = !ks.length || Array.isArray(ks[0]), paths = ks.map(migratePath), o = d.transaction("filesystem", "readonly").objectStore("filesystem");
                                return Promise.all(migrateLevelFolders(ks).map(function (f) {
                                    return migrateReq(o.get(arrayKeys ? ["worlds/" + f + "/level.dat"] : "worlds/" + f + "/level.dat")).then(function (rec) {
                                        return { db: db, folder: f, arrayKeys: arrayKeys, data: rec && rec.data ? new Uint8Array(rec.data) : null };
                                    });
                                })).then(function (found) {
                                    d.close();
                                    return Promise.all(found.map(function (w) {
                                        return unpack(w.data).then(function (raw) {
                                            var info = raw ? kit.levelInfo(raw) : null;
                                            var pre = "worlds/" + w.folder + "/";
                                            return { db: w.db, folder: w.folder, arrayKeys: w.arrayKeys, name: (info && info.levelName) || w.folder, stamp: kit.stamp(info, paths, w.folder),
                                                land: paths.some(function (p) { return typeof p === "string" && p.indexOf(pre) === 0 && /^(DIM-?1\/)?region\//.test(p.slice(pre.length)); }) };
                                        });
                                    }));
                                });
                            });
                        }).catch(function () { return []; });
                    })).then(function (all) { return [].concat.apply([], all); });
                });
            }
            // A world's files, read while no game can write (the exclusive Web Lock every game tab holds shared)
            function worldRows(w) {
                if (!locks) return Promise.reject(migrateFail("locks"));
                return Promise.resolve(locks.request("xl-db:" + w.db, { mode: "exclusive", ifAvailable: true }, function (lock) {
                    if (!lock) throw migrateFail("open");
                    return migrateOpen(idb, w.db, null).then(function (d) {
                        if (!d) throw migrateFail("missing");
                        var pre = "worlds/" + w.folder + "/";
                        return migrateReq(d.transaction("filesystem", "readonly").objectStore("filesystem").getAll(migrateRange(env, w.arrayKeys, pre))).then(function (recs) {
                            d.close();
                            return recs.filter(function (r) { return r && typeof r.path === "string" && r.path.indexOf(pre) === 0 && r.data; })
                                .map(function (r) { return { path: r.path.slice(pre.length), data: r.data }; });
                        }, function (e) { d.close(); throw e; });
                    });
                }));
            }
            function exportWorld(w) {
                say("Getting “" + w.name + "” ready…");
                return worldRows(w).then(function (rows) {
                    if (!rows.some(function (r) { return r.path === "level.dat"; })) throw migrateFail("missing");
                    download(w.name, worldFilePack({ db: w.db, folder: w.folder, name: w.name, stamp: w.stamp }, rows));
                    ga("world_download");
                    say("“" + w.name + "” is downloading. Keep the file somewhere safe; Add a world from a file puts it back.");
                }).catch(oops);
            }
            // Export as .epk (Preston, 2026-12-06): a world saved by 1.8 (stamp 0) in the file EaglercraftX 1.8's own
            // Export World writes, so any Eaglercraft 1.8 site (its Singleplayer › Import World) or this page can take it
            // (a 1.12 world, on the testing site: the file 1.12's own Export World writes, "epk/world1122")
            function exportEpk(w) {
                say("Getting “" + w.name + "” ready…");
                return worldRows(w).then(function (rows) {
                    if (!rows.some(function (r) { return r.path === "level.dat"; })) throw migrateFail("missing");
                    download(w.name, epkPack(w.folder, rows, env.now(), w.db === X12 ? EPK_TYPE_112 : EPK_TYPE), ".epk");
                    ga("world_download_epk");
                    say("“" + w.name + "” is downloading as an .epk. Import World in an Eaglercraft 1.8 game, here or on another site, opens it.");
                }).catch(oops);
            }
            // An .epk world (the game's own Export World, from this site or another) into a 1.8 list (db). A world with the same
            // folder stays, and the new one gets "(imported)", unless replace: then that world is backed up first (World backups,
            // reason "import") and replaced in one step, under the same lock as a restore.
            // types: the .epk file-types taken (the testing site: 1.12's too); got: the file already read, if it was
            function importEpk(file, db, replace, types, got0) {
                if (!locks) return Promise.reject(migrateFail("locks"));
                if (!file || file.size > WORLD_MAX) return Promise.reject(migrateFail("file"));
                return (got0 ? Promise.resolve(got0) : file.arrayBuffer().then(function (buf) { return epkRead(new Uint8Array(buf), WORLD_MAX, types); })).then(function (got) {
                    if (!got) throw migrateFail("file");
                    if (got.type === EPK_TYPE_152) throw migrateFail("epk152");
                    var meta = { name: db, version: 1, stores: [{ name: "filesystem", keyPath: ["path"], auto: false, indexes: [] }] };
                    return Promise.resolve(locks.request("xl-db:" + db, { mode: "exclusive", ifAvailable: true }, function (lock) {
                        if (!lock) throw migrateFail("open");
                        return migrateTarget(idb, meta).then(function (d) {
                            if (!d.objectStoreNames.contains("filesystem")) { d.close(); throw migrateFail("missing"); }
                            return migrateReq(d.transaction("filesystem", "readonly").objectStore("filesystem").getAllKeys()).then(function (ks) {
                                var taken = {}, want = epkFolder(got.name || (file.name || "").replace(/\.epk$/i, "")), rows = got.rows;
                                migrateLevelFolders(ks).forEach(function (f) { taken[f] = true; });
                                var swap = Boolean(replace && taken[want]), folder = swap ? want : kit.freeName(want, taken, "imported");
                                if (!folder) throw migrateFail("name");
                                return (swap ? backups.create(db, want, { reason: "import" }) : Promise.resolve()).then(function () {
                                    return migratePlace(env, d, "filesystem", !ks.length || Array.isArray(ks[0]), folder, function (at) {
                                        var end = at, bytes = 0;
                                        while (end < rows.length && end - at < MIGRATE_ROWS && (end === at || bytes < 4194304)) { bytes += rows[end].data.byteLength; end++; }
                                        return Promise.resolve({ rows: rows.slice(at, end), next: end, total: rows.length });
                                    });
                                }).then(function () { d.close(); return { name: got.name || folder, folder: folder, replaced: swap }; });
                            }).catch(function (e) { d.close(); throw e; });
                        });
                    }));
                });
            }
            // A world file into its game's list, under a free name ("<name> (imported)") if that one is taken
            function importFile(file) {
                if (!locks) return Promise.reject(migrateFail("locks"));
                return file.arrayBuffer().then(function (buf) {
                    var got = worldFileRead(new Uint8Array(buf), kit.X18);
                    if (!got) throw migrateFail("file");
                    var meta = { name: got.meta.db, version: 1, stores: [{ name: "filesystem", keyPath: ["path"], auto: false, indexes: [] }] };
                    return Promise.resolve(locks.request("xl-db:" + got.meta.db, { mode: "exclusive", ifAvailable: true }, function (lock) {
                        if (!lock) throw migrateFail("open");
                        return migrateTarget(idb, meta).then(function (d) {
                            if (!d.objectStoreNames.contains("filesystem")) { d.close(); throw migrateFail("missing"); }
                            return migrateReq(d.transaction("filesystem", "readonly").objectStore("filesystem").getAllKeys()).then(function (ks) {
                                var taken = {};
                                migrateLevelFolders(ks).forEach(function (f) { taken[f] = true; });
                                var folder = kit.freeName(got.meta.folder, taken, "imported"), rows = got.rows;
                                if (!folder) throw migrateFail("name");
                                return migratePlace(env, d, "filesystem", !ks.length || Array.isArray(ks[0]), folder, function (at) {
                                    var end = at, bytes = 0;
                                    while (end < rows.length && end - at < MIGRATE_ROWS && (end === at || bytes < 4194304)) { bytes += rows[end].data.byteLength; end++; }
                                    return Promise.resolve({ rows: rows.slice(at, end), next: end, total: rows.length });
                                }).then(function () { d.close(); return { name: got.meta.name, folder: folder }; });
                            }).catch(function (e) { d.close(); throw e; });
                        });
                    }));
                });
            }
            // ---- the testing site: a world copied to another version (Preston, 2026-12-07). Only where the other version can
            // read it at all: a 1.8 world into 1.12's worlds (1.12's own Import World takes 1.8 worlds; the chunks are the same
            // files), and a 1.12 world into the 1.8 worlds (the shared list: 1.8 then asks before it opens it, and 1.21 and 26.x
            // treat it as an older world). Worlds kept in region/ files (1.21, 26.x) have no copy: neither 1.8 nor 1.12 can read
            // their land. The world itself is backed up first (reason "copy"), then copied under a free name ("<name> (1.8)");
            // nothing that was there is changed.
            var VERSION_OF_DB = function (db) { return db === X12 ? "1.12" : "1.8"; };
            function copyTarget(w) {
                if (w.db === X12) return { db: kit.X18 + "worlds", label: "1.8" };
                if (w.db.indexOf(kit.X18) === 0 && w.stamp === 0 && !w.land) return { db: X12, label: "1.12" };
                return null;
            }
            // What can go wrong, said plainly (the same facts as the games' own warning in the worlds module)
            function crossWarning(fromV, toV) {
                if (fromV === "1.8" && toV === "1.12") return "1.12 upgrades the copy when it opens it (as its own Import World does). Blocks and items carry over, " +
                    "but some chunks may come out wrong, and 1.8 can't open the copy properly once 1.12 has saved it.";
                return "1.8 can't fully read a 1.12 world (its own Import World refuses them). Blocks and items added after 1.8 will be lost, and so may mobs and " +
                    "what's in chests (1.11 and later store them another way). Chunks may be lost or reset, and the world may not load at all.";
            }
            // rows into db as a new world (want, or "<want> (<tag>)" if taken), under the lock a restore takes
            function placeNew(db, want, tag, rows) {
                if (!locks) return Promise.reject(migrateFail("locks"));
                var meta = { name: db, version: 1, stores: [{ name: "filesystem", keyPath: ["path"], auto: false, indexes: [] }] };
                return Promise.resolve(locks.request("xl-db:" + db, { mode: "exclusive", ifAvailable: true }, function (lock) {
                    if (!lock) throw migrateFail("open");
                    return migrateTarget(idb, meta).then(function (d) {
                        if (!d.objectStoreNames.contains("filesystem")) { d.close(); throw migrateFail("missing"); }
                        return migrateReq(d.transaction("filesystem", "readonly").objectStore("filesystem").getAllKeys()).then(function (ks) {
                            var taken = {};
                            migrateLevelFolders(ks).forEach(function (f) { taken[f] = true; });
                            var folder = kit.freeName(want, taken, tag);
                            if (!folder) throw migrateFail("name");
                            return migratePlace(env, d, "filesystem", !ks.length || Array.isArray(ks[0]), folder, function (at) {
                                var end = at, bytes = 0;
                                while (end < rows.length && end - at < MIGRATE_ROWS && (end === at || bytes < 4194304)) { bytes += rows[end].data.byteLength; end++; }
                                return Promise.resolve({ rows: rows.slice(at, end), next: end, total: rows.length });
                            }).then(function () { d.close(); return folder; });
                        }).catch(function (e) { d.close(); throw e; });
                    });
                }));
            }
            function copyWorld(w, to) {
                say("Backing up “" + w.name + "” first…");
                return backups.create(w.db, w.folder, { reason: "copy", mc: to.label }).then(function () {
                    say("Copying “" + w.name + "” to " + to.label + "…");
                    return worldRows(w);
                }).then(function (rows) {
                    if (!rows.some(function (r) { return r.path === "level.dat"; })) throw migrateFail("missing");
                    return placeNew(to.db, w.folder, VERSION_OF_DB(w.db), rows);
                }).then(function (folder) {
                    say("A copy of “" + w.name + "” is in the " + to.label + " worlds" + (folder !== w.folder ? " (as “" + folder + "”)" : "") +
                        ". The world here is unchanged, and a backup of it is under World backups.");
                });
            }
            // A warning (no browser dialogs): the text, then Continue / Cancel, in place of the last one shown. Continue runs go().
            var warnShown = null;
            function warnFirst(into, text, go) {
                if (warnShown) warnShown.remove();
                var box = warnShown = el("div", "", "xl-warn"), p = el("p", text);
                box.setAttribute("role", "alert");
                var row = el("div", "", "xl-row");
                function close() { box.remove(); if (warnShown === box) warnShown = null; }
                add(row, button("Continue", function () { close(); go(); }, true), button("Cancel", function () { close(); say("Nothing was changed."); }));
                add(into, add(box, p, row));
            }

            // .xlworld (this site's own file) or .epk (EaglercraftX 1.8's Export World, from here or another site). An .epk has
            // no list of its own: it goes into a 1.8 list ("worlds", the one 1.8 and its PvP clients share, unless the player
            // picks another list that holds 1.8 worlds), and may replace a world of the same name, backed up first.
            function fileSection(into, done) {
                var input = el("input");
                input.type = "file";
                input.accept = ".xlworld,.epk";
                input.setAttribute("aria-label", "World file");
                var epkBox = el("div"), pick = el("select"), swap = el("input"), swapLabel = el("label");
                epkBox.hidden = true;
                pick.setAttribute("aria-label", "Add the .epk world to");
                swap.type = "checkbox";
                add(swapLabel, swap, document.createTextNode(" If a world with the same name is here, replace it (a backup of it is kept first, under World backups)"));
                add(epkBox, add(el("p", "An .epk world goes into the 1.8 worlds. Add it to: "), pick), add(el("p"), swapLabel));
                function isEpk(file) { return Boolean(file && /\.epk$/i.test(file.name || "")); }
                function lists() {
                    var first = kit.X18 + "worlds";
                    return readWorlds().catch(function () { return []; }).then(function (ws) {
                        var dbs = [first];
                        ws.forEach(function (w) { if (w.stamp === 0 && dbs.indexOf(w.db) < 0) dbs.push(w.db); });
                        return testingRole.then(function (t) { if (t) dbs.push(X12); return dbs; });     // the testing site: 1.12 too
                    }).then(function (dbs) {
                        pick.replaceChildren.apply(pick, dbs.map(function (db) {
                            var o = el("option", db === first ? "1.8 and its PvP clients (list worlds)" : db === X12 ? "1.12 (its own worlds)" : "list " + db.slice(kit.X18.length));
                            o.value = db;
                            return o;
                        }));
                    });
                }
                input.addEventListener("change", function () {
                    var file = input.files && input.files[0];
                    epkBox.hidden = !isEpk(file);
                    if (isEpk(file)) lists();
                });
                var go = button("Add this world", function (b) {
                    var file = input.files && input.files[0];
                    if (!file) { say("Pick a world file (.xlworld or .epk) first."); return; }
                    b.disabled = true;
                    say("Adding the world…");
                    file.slice(0, 8).arrayBuffer().then(function (head) {
                        var epk = new TextDecoder("latin1").decode(head) === EPK_MAGIC;
                        return testingRole.then(function (t) {
                            if (epk && t) return crossImport(file, b);
                            return (epk ? importEpk(file, pick.value || kit.X18 + "worlds", swap.checked) : importFile(file)).then(added(epk));
                        });
                    }).catch(oops).then(function () { b.disabled = false; });
                }, true);
                function added(epk) {
                    return function (r) {
                        ga(epk ? "world_import_epk" : "world_import");
                        say("“" + r.name + "” is in your worlds" + (r.folder !== r.name ? " (as “" + r.folder + "”)" : "") +
                            (r.replaced ? ", in place of the world that had its name; that one is under World backups" : "") + ". Open its version to play it.");
                        if (done) done();
                    };
                }
                // The testing site: an .epk from 1.8 or 1.12 into 1.8's or 1.12's worlds. Into the other version, a warning
                // first (Continue / Cancel); a 1.5.2 world is refused, honestly (only the games convert those).
                function crossImport(file, b) {
                    if (!file || file.size > WORLD_MAX) return Promise.reject(migrateFail("file"));
                    return file.arrayBuffer().then(function (buf) { return epkRead(new Uint8Array(buf), WORLD_MAX, EPK_TYPES_ALL); }).then(function (got) {
                        if (!got) throw migrateFail("file");
                        if (got.type === EPK_TYPE_152) throw migrateFail("epk152");
                        var db = pick.value || kit.X18 + "worlds", fromV = got.type === EPK_TYPE_112 ? "1.12" : "1.8", toV = VERSION_OF_DB(db);
                        var go = function () {
                            b.disabled = true;
                            say("Adding the world…");
                            return importEpk(file, db, swap.checked, EPK_TYPES_ALL, got).then(added(true)).catch(oops).then(function () { b.disabled = false; });
                        };
                        if (fromV === toV) return go();
                        say("This .epk is a " + fromV + " world, going into " + toV + "'s worlds. Read the warning below first.");
                        warnFirst(epkBox, crossWarning(fromV, toV) + " Your file stays as it is, so it is your backup" +
                            (swap.checked ? "; a world it replaces is backed up first, under World backups." : "."), go);
                    });
                }
                add(into, el("p", "A world file downloaded on this site (.xlworld) goes back into the version it came from. An .epk world (Export World in an " +
                    "Eaglercraft 1.8 game, here or on another site) goes into the 1.8 worlds. The file is read in this browser only; nothing is uploaded. " +
                    "A world with the same name is kept: the new one gets “(imported)” added, unless you choose to replace it."),
                    add(el("p"), input, document.createTextNode(" "), go), epkBox);
            }
            function keepSafe(into) {
                var st = navigator.storage;
                if (engine === "gecko" && st && typeof st.persist === "function") {
                    add(into, add(el("p", "Firefox can keep this site's saves even when space runs low. "),
                        button("Keep my worlds safe", function (b) {
                            Promise.resolve(st.persist()).then(function (yes) { b.textContent = yes ? "Kept safe" : "Not allowed"; }, function () { b.textContent = "Not available"; });
                        })));
                } else if (engine === "ios" || engine === "safari") {
                    add(into, el("p", "Safari deletes a site's saved data when it hasn't been used for a few weeks." +
                        (engine === "ios" ? " Adding this site to your Home Screen helps." : "") + " Download a copy of the worlds you care about."));
                }
            }

            // ---- worlds (play host)
            // Back up to a folder (plan 3.3, 2026-11-27): every world here as a .xlworld file (the same file Download makes) in a
            // folder the player picks, named "<world> <date>.xlworld" (the same day's file is replaced), so the copies survive
            // clearing this site's data. Only where the browser has a folder picker (Chrome and Edge on computers, Chrome on
            // Android 132+). The folder is remembered (IndexedDB "xl-folder", only the browser's handle to it, never its path)
            // and the last run (localStorage "xl-folder-backup": folder name, date, count), so Back up again is one click;
            // the browser asks once more for permission when it needs to.
            function folderSection(into) {
                if (typeof window.showDirectoryPicker !== "function" || !idb) return;
                var LAST = "xl-folder-backup";
                function handleDb(mode, fn) {
                    return new Promise(function (resolve, reject) {
                        var r = idb.open("xl-folder", 1);
                        r.onupgradeneeded = function () { r.result.createObjectStore("h"); };
                        r.onerror = function () { reject(r.error); };
                        r.onsuccess = function () {
                            var d = r.result, tx = d.transaction("h", mode), q = fn(tx.objectStore("h"));
                            tx.oncomplete = function () { d.close(); resolve(q && q.result); };
                            tx.onerror = tx.onabort = function () { d.close(); reject(tx.error); };
                        };
                    });
                }
                function lastRun() { try { return JSON.parse(localStorage.getItem(LAST)) || null; } catch (e) { return null; } }
                var info = el("p", "", "xl-hint"), again = null;
                function showLast() {
                    var l = lastRun();
                    info.textContent = l ? "Last backup: " + l.count + (l.count === 1 ? " world" : " worlds") + " to the folder “" + l.folder + "” on " + l.at + "." :
                        "Saves every world here as a file in a folder you pick, so you keep a copy even if this site's data is cleared. Run it again whenever you like; files from the same day are replaced.";
                    if (again) again.hidden = !l;
                }
                function dateText() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
                function run(dir) {
                    say("Backing up to “" + dir.name + "”…");
                    var day = dateText(), done = 0, failed = [], used = {};
                    return readWorlds().then(function (ws) {
                        if (!ws.length) { say("There are no worlds in this browser to back up."); return; }
                        return ws.reduce(function (p, w) {
                            return p.then(function () {
                                return worldRows(w).then(function (rows) {
                                    if (!rows.some(function (r) { return r.path === "level.dat"; })) throw migrateFail("missing");
                                    var bytes = worldFilePack({ db: w.db, folder: w.folder, name: w.name, stamp: w.stamp }, rows);
                                    // two worlds with the same name (two games, or two folders) never share a file: the second gets (2)
                                    var base = String(w.name || w.folder || "world").replace(/[^A-Za-z0-9 _.-]+/g, "_").slice(0, 60), k = 1;
                                    while (used[(base + (k > 1 ? " (" + k + ")" : "")).toLowerCase()]) k++;
                                    base += k > 1 ? " (" + k + ")" : "";
                                    used[base.toLowerCase()] = 1;
                                    var name = base + " " + day + ".xlworld";
                                    return dir.getFileHandle(name, { create: true }).then(function (fh) { return fh.createWritable(); })
                                        .then(function (wr) { return wr.write(bytes).then(function () { return wr.close(); }); })
                                        .then(function () { done++; say("Backing up to “" + dir.name + "”… " + done + " of " + ws.length); });
                                }).catch(function () { failed.push(w.name); });
                            });
                        }, Promise.resolve()).then(function () {
                            try { localStorage.setItem(LAST, JSON.stringify({ folder: String(dir.name).slice(0, 80), at: day, count: done })); } catch (e) { /* this visit */ }
                            ga("world_folder_backup", { count: done });
                            say(done + (done === 1 ? " world" : " worlds") + " backed up to “" + dir.name + "”." +
                                (failed.length ? " Not backed up (close every game, then try again): " + failed.join(", ") + "." : ""));
                            showLast();
                        });
                    }).catch(oops);
                }
                function pick() {
                    return window.showDirectoryPicker({ id: "xl-worlds", mode: "readwrite" }).then(function (dir) {
                        return handleDb("readwrite", function (st) { return st.put(dir, "worlds"); }).catch(function () { /* not remembered */ }).then(function () { return run(dir); });
                    }, function (e) { if (!e || e.name !== "AbortError") say("Couldn't open that folder. Try another one."); });
                }
                again = button("Back up again", function (b) {
                    b.disabled = true;
                    handleDb("readonly", function (st) { return st.get("worlds"); }).then(function (dir) {
                        if (!dir || typeof dir.requestPermission !== "function") return pick();
                        return dir.requestPermission({ mode: "readwrite" }).then(function (state) { return state === "granted" ? run(dir) : pick(); }, pick);
                    }, pick).then(function () { b.disabled = false; }, function () { b.disabled = false; });
                }, true);
                add(into, el("h2", "Back up to a folder"), info, add(el("div", null, "xl-row"), button("Pick a folder and back up", function () { pick(); }), again));
                showLast();
            }

            function worldsPage() {
                var list = el("div"), saved = el("div"), testing = false;
                // The testing site: where this world can go, or why it can't
                function crossHint(w, to) {
                    if (to && w.db === X12) return el("span", "Copy to 1.8 puts a copy in the 1.8 worlds, after a warning: 1.8 loses what it doesn't have.", "xl-hint");
                    if (to) return el("span", "Copy to 1.12 puts a copy in 1.12's worlds (1.12 can read 1.8 worlds and upgrades the copy).", "xl-hint");
                    if (w.land) return el("span", "1.8 and 1.12 can't read this world's land (1.21 and 26.x keep it in region files), so there's no copy for them. " +
                        "On the shared list, 1.8 can still open it after a warning, but it makes new land in its place.", "xl-hint");
                    return null;
                }
                function worldRow(w) {
                    var row = el("div", "", "xl-row"), text = el("span"), buttons = el("span");
                    var newer = kit.versions.filter(function (v) { return v[1] > w.stamp && w.stamp !== 1; }).map(function (v) { return v[0]; });
                    var to = testing ? copyTarget(w) : null, v12 = w.db === X12;
                    add(text, el("strong", w.name + (w.name !== w.folder ? " (" + w.folder + ")" : "")),
                        el("span", "Saved by " + (v12 ? "1.12" : versionOf(w.stamp)) + " · " + (v12 ? "1.12's worlds" : "list " + w.db.slice(kit.X18.length)), "xl-hint"),
                        testing ? crossHint(w, to) :
                        newer.length ? el("span", "To play it in " + newer.join(", ") + ": use this version's own world export in its Singleplayer menu, " +
                            "then the newer version's import, where it has one. It only goes forward: a newer version upgrades the world.", "xl-hint") : null);
                    // (a 1.12 world has no .xlworld: that file goes back into a 1.8-style list only)
                    add(buttons, v12 ? null : button("Download", function () { exportWorld(w); }),
                        // .epk only for worlds 1.8 saved: the format other Eaglercraft 1.8 sites import (and 1.12's own, for its worlds)
                        w.stamp === 0 || v12 ? button("Export as .epk", function () { exportEpk(w); }) : null,
                        to ? button("Copy to " + to.label, function () {
                            say("Copying “" + w.name + "” to " + to.label + ": read the warning first.");
                            warnFirst(row, crossWarning(VERSION_OF_DB(w.db), to.label) + " A backup of this world is kept first, and the world here isn't changed.", function () {
                                return copyWorld(w, to).catch(oops).then(refresh);
                            });
                        }) : null,
                        button("Back up now", function (b) {
                            b.disabled = true;
                            say("Backing up “" + w.name + "”…");
                            backups.create(w.db, w.folder, { reason: "manual" }).then(function () { say("Backed up. It's under World backups."); return refresh(); }, oops)
                                .then(function () { b.disabled = false; });
                        }));
                    return add(row, text, buttons);
                }
                function backupRow(m) {
                    var row = el("div", "", "xl-row"), text = el("span"), buttons = el("span"), when = new Date(m.createdAt).toLocaleString();
                    add(text, el("strong", m.name + (m.name !== m.folder ? " (" + m.folder + ")" : "")),
                        el("span", "Saved by " + versionOf(m.stamp) + " · " + when + " · " + m.files + (m.files === 1 ? " file" : " files") +
                            (m.reason === "upgrade" ? " · kept before " + (m.mc || "a newer version") + " opened it" : m.reason === "restore" ? " · the world just before a restore" :
                                m.reason === "import" ? " · the world just before an import replaced it" :
                                // the testing site's (2026-12-07): a world opened in, or copied to, another version
                                m.reason === "cross" ? " · kept before opening in " + (m.mc || "another version") + " (saved by " + versionOf(m.stamp) + ")" :
                                m.reason === "copy" ? " · kept before a copy went to " + (m.mc || "another version") : ""), "xl-hint"));
                    add(buttons,
                        twoStep("Restore", "Replace the world?", function () {
                            say("Restoring “" + m.name + "”…");
                            backups.restore(m.id).then(function () { ga("world_restore"); say("“" + m.name + "” is back as it was then. The world as it was just now is kept as a backup too."); }, oops).then(refresh);
                        }),
                        button("Download", function () {
                            backups.read(m.id).then(function (b) {
                                download(m.name, worldFilePack({ db: m.db, folder: m.folder, name: m.name, mc: m.mc, stamp: m.stamp }, b.rows.map(function (r) { return { path: r.path, data: r.data }; })));
                            }).catch(oops);
                        }),
                        twoStep("Delete", "Delete for good?", function () {
                            backups.remove(m.id).then(function () { say("Backup deleted. The world itself is untouched."); }, oops).then(refresh);
                        }));
                    return add(row, text, buttons);
                }
                function refresh() {
                    return testingRole.then(function (t) {
                        testing = t;
                        askAgain.hidden = !t;
                        return Promise.all([readWorlds(t).catch(function () { return []; }), backups.list().catch(function () { return []; })]);
                    }).then(function (got) {
                        list.replaceChildren.apply(list, got[0].length ? got[0].map(worldRow) : [el("p", "No worlds in this browser yet.")]);
                        saved.replaceChildren.apply(saved, got[1].length ? got[1].map(backupRow) : [el("p", "No world backups yet. One is made by itself before a newer version opens a world saved by an older one.")]);
                    });
                }
                // The testing site: the games ask before opening a world from another version, and remember the answer
                var askAgain = el("div");
                askAgain.hidden = true;
                add(askAgain, el("h2", "Worlds from another version"),
                    el("p", "When a game finds a world saved by another version, it warns you, backs the world up and asks first, then remembers your answer. " +
                        "Ask again forgets the answers, so each game asks once more the next time it starts."),
                    add(el("p"), button("Ask again", function () {
                        try { if (ls) ls.removeItem("xl-worlds-cross"); } catch (e) { /* storage blocked */ }
                        say("Done. Each game asks again the next time it starts.");
                    })));
                add(main, el("p", "Worlds stay in this browser only. Close every game before restoring or adding one."), status,
                    el("h2", "Worlds in this browser"), list, askAgain);
                folderSection(main);
                add(main, el("h2", "Add a world from a file"));
                fileSection(main, refresh);
                add(main, el("h2", "World backups"), saved);
                keepSafe(main);
                homeLink(main);
                refresh();
            }

            // ---- export (launcher's address): the sender, or world files
            function exportPage() {
                var target = window.parent !== window ? window.parent : window.opener || null;
                if (!target) {
                    var list = el("div");
                    add(main, el("p", "Download the worlds kept on this site, one file each, then add them on the new game site with “Add a world from a file”."), status, list);
                    readWorlds().then(function (ws) {
                        list.replaceChildren.apply(list, ws.length ? ws.map(function (w) {
                            var row = el("div", "", "xl-row");
                            return add(row, add(el("span"), el("strong", w.name), el("span", "Saved by " + versionOf(w.stamp), "xl-hint")), button("Download", function () { exportWorld(w); }));
                        }) : [el("p", "No worlds on this site.")]);
                    });
                    return;
                }
                // Nothing is sent until the player presses Allow here, on this site's own page (research round 3, A4): any page on
                // a game host (a mod in a game too) can open this frame, but it can't press a button inside it.
                var sender = migrateSender(env), from = null, allowed = false;
                var hosts = peers.map(function (o) { try { return new URL(o).host; } catch (e) { return o; } }).join(" or ");
                var top = document.querySelector("header.xl-top");
                if (top && window.parent !== window) top.hidden = true;
                var allow = button("Allow", function (b) {
                    allowed = true;
                    b.disabled = true;
                    say("Allowed. Copying starts now; keep this open until it says it's done.");
                    peers.forEach(function (o) { try { target.postMessage({ t: "ready" }, o); } catch (e) { /* not that one */ } });
                }, true);
                add(main, el("p", "Copy your worlds, game settings and world backups from this site to " + hosts + "? Only press Allow if you pressed Move my worlds yourself."), add(el("p"), allow), status);
                addEventListener("message", function (e) {
                    if (!allowed || e.source !== target || peers.indexOf(e.origin) < 0) return;
                    from = e.origin;
                    sender.handle(e.data).then(function (r) {
                        if (!r) return;
                        if (r.t === "batch") say("Copying… " + r.next + " of " + r.total + " in " + r.db);
                        if (r.t === "ok") say("Done. You can close this.");
                        try { target.postMessage(r, from); } catch (err) { /* asked again */ }
                    });
                });
                addEventListener("pagehide", function () { sender.release(); });
            }

            // ---- import (play host): the receiver
            function importPage() {
                var home = peers[0];
                if (!home) { add(main, el("p", "Moving worlds isn't set up on this site.")); return; }
                var exportUrl = new URL(location.pathname.replace(/import$/, "export"), home).href, results = el("div"), files = el("div");
                files.hidden = true;
                add(files, el("h2", "Or move them as files"),
                    add(el("p", "Open "), (function () { var a = el("a", "your worlds on the launcher's site"); a.href = exportUrl; a.target = "_blank"; a.rel = "noopener"; return a; })(),
                        document.createTextNode(", download each one, then add it here:")));
                fileSection(files, null);
                var start = button("Move my worlds", function (b) { b.disabled = true; move().then(function () { b.disabled = false; }); }, true);
                add(main, el("p", "Your worlds, game settings and world backups from " + new URL(home).host + " are copied here. Nothing there is deleted, " +
                    "and a world that is already here is kept. Close every game first, on both sites."), add(el("p"), start), status, results, files);
                keepSafe(main);
                homeLink(main);
                function move() {
                    var frame = null, win = null;
                    Array.prototype.forEach.call(main.querySelectorAll("iframe"), function (f) { f.remove(); });    // an earlier try's
                    if (engine === "chromium" || engine === "gecko" || engine === "other") {
                        // Same site: the frame gets the launcher site's real storage, in this tab, in front (J6)
                        // Shown: the player presses Allow inside it (the launcher site's own page), and nothing moves before that
                        frame = el("iframe");
                        frame.setAttribute("style", "display:block;width:100%;max-width:40rem;height:11rem;border:1px solid #353535;border-radius:4px;background:#1e1e1e;margin:.75rem 0");
                        frame.title = "Your worlds on the launcher's site";
                        frame.src = exportUrl;
                        status.parentNode.insertBefore(frame, status);
                        win = frame.contentWindow;
                    } else {
                        win = window.open(exportUrl, "xl-import", engine === "safari" ? "popup,width=520,height=640" : "");
                        if (!win) { say("Your browser blocked the window this needs. Allow pop-ups for this site, then press Move my worlds again."); return Promise.resolve(); }
                    }
                    var link = migrateLink(function (m) { win.postMessage(m, home); }, engine === "ios" ? 30000 : 20000, 3, timer), readyFn = null;
                    function listen(e) {
                        if (e.origin !== home || e.source !== win) return;
                        if (e.data && e.data.t === "ready") { if (readyFn) readyFn(); return; }
                        link.heard(e.data);
                    }
                    addEventListener("message", listen);
                    say(frame ? "Press Allow in the box above (it's the launcher's site asking)." : "Press Allow in the other window, and keep it open; this one does the work.");
                    var ready = new Promise(function (resolve, reject) {
                        readyFn = resolve;
                        setTimeout(function () { reject(migrateFail("noready")); }, 180000);
                    });
                    var receiver = migrateReceiver({ indexedDB: idb, IDBKeyRange: env.IDBKeyRange, locks: locks, storage: ls, now: env.now, call: link.call, engine: engine,
                        progress: function (db, n, total) { say("Copying… " + n + " of " + total + " in " + db); },
                        backup: function (db, folder) { return backups.create(db, folder, { reason: "restore" }); } });
                    var replaceable = false;
                    return ready.then(function () { return receiver.run(); }).then(function (r) {
                        var lines = [];
                        replaceable = r.skipped.length > 0;
                        if (r.worlds.length) lines.push(r.worlds.length + (r.worlds.length === 1 ? " world" : " worlds") + " moved.");
                        if (r.ls) lines.push("Game settings copied.");
                        if (r.busy.length) lines.push(ERR.busy);
                        if (r.here.length) lines.push("A game is open on this site. Close it, then press Move my worlds again.");
                        if (r.failed.length) lines.push("Some saved data couldn't be copied (" + r.failed.join(", ") + ").");
                        if (r.done) lines.push("Done. The copies on " + new URL(home).host + " stay until you delete them there.");
                        if (!lines.length) lines.push("There was nothing to move.");
                        // Replace still needs the other window (a popup outside Chromium and Firefox): it stays open
                        if (replaceable && !frame) lines.push("Keep the other window open to use Replace, and close it when you're done.");
                        say(lines.join(" "));
                        results.replaceChildren.apply(results, r.skipped.map(function (w) {
                            var row = el("div", "", "xl-row");
                            return add(row, add(el("span"), el("strong", w.folder), el("span", "Already here, so it was kept. Replace puts the launcher site's copy in its place (this one is backed up first).", "xl-hint")),
                                twoStep("Replace", "Replace the world here?", function (b) {
                                    if (!frame && (!win || win.closed)) {
                                        say("The other window was closed. Press Move my worlds again, then Replace.");
                                        return;
                                    }
                                    b.disabled = true;
                                    say("Replacing “" + w.folder + "”…");
                                    receiver.replace(w).then(function () { say("“" + w.folder + "” is the launcher site's copy now. The one that was here is under World backups."); row.remove(); }, oops);
                                }));
                        }));
                    }, function (e) {
                        if (e && e.code === "noready") {
                            say(frame ? "The launcher's site didn't answer (or Allow wasn't pressed). Open the launcher once to sign in, then try again." :
                                "The other window didn't answer. Keep it open and try again, or move your worlds as files below.");
                        } else oops(e);
                        files.hidden = false;
                    }).then(function () {
                        if (frame) frame.style.display = "none";      // still there for Replace, out of the way
                        if (!files.hidden || engine === "ios") files.hidden = false;
                        if (win && !frame && engine === "safari" && !replaceable) { try { win.close(); } catch (e) { /* the player can */ } }
                    });
                }
            }

            // ---- Texture packs: the game's own pack screen as a page (Available / Selected, in order), uploads, and sources
            function packsPage() {
                if (!idb) { add(main, el("p", "This browser keeps no saved data for this site, so packs can't be kept here.")); return; }
                var SOURCES = [{ id: "modrinth", name: "Modrinth", hint: "Modrinth's open catalog of resource packs. Searching sends your search words to Modrinth, and a pack you pick is downloaded from Modrinth into this browser. Packs belong to their authors; each shows its licence." }];
                function sourcesOn() {
                    var v = null;
                    try { v = JSON.parse(localStorage.getItem("xl-packs-sources")); } catch (e) { /* default */ }
                    return v && typeof v === "object" ? v : { modrinth: true };
                }
                function setSource(id, on) { var v = sourcesOn(); v[id] = on; try { localStorage.setItem("xl-packs-sources", JSON.stringify(v)); } catch (e) { /* this visit */ } }
                var family = "1.8";
                try { var f = localStorage.getItem("xl-packs-family"); if (PACK_FAMILIES.some(function (x) { return x.id === f; })) family = f; } catch (e) { /* default */ }
                var hashFam = /[#&]family=([0-9.]+)/.exec(location.hash);
                if (hashFam && PACK_FAMILIES.some(function (x) { return x.id === hashFam[1]; })) family = hashFam[1];
                function setChosen(list) { try { localStorage.setItem("xl-packs-on:" + family, JSON.stringify(list)); } catch (e) { say("Couldn't save the order in this browser."); } }
                var STYLE = "display:grid;grid-template-columns:repeat(auto-fit,minmax(17rem,1fr));gap:1rem;margin-top:.75rem";
                add(main, el("p", "Pick packs for each version, in order: the top pack wins where packs overlap, like the game's own Resource Packs screen. They're used the next time you start a game of that version (close any open game first)."), status);
                var tabs = el("div", null, "xl-tabs");
                tabs.setAttribute("role", "group");
                tabs.setAttribute("aria-label", "Game version");
                var cols = el("div");
                cols.setAttribute("style", STYLE);
                var availBox = el("div"), chosenBox = el("div");
                add(cols, add(el("section"), el("h2", "Available packs"), availBox), add(el("section"), el("h2", "Selected packs"), chosenBox));
                var file = el("input");
                file.type = "file";
                file.accept = ".zip,application/zip";
                file.multiple = true;
                file.hidden = true;
                var upload = button("Add your own pack (.zip)", function () { file.click(); }, true);
                var tools = add(el("div"), upload, file);
                tools.setAttribute("style", "margin-top:1rem;display:flex;gap:.5rem;flex-wrap:wrap");
                var browse = el("section"), sources = el("section");
                add(main, tabs, cols, tools, browse, sources);
                var packs = [];
                function load() {
                    return packsTx("readonly", function (s) { return s.getAll(); }).then(function (all) { packs = all || []; draw(); }, function () { say("Couldn't read the packs in this browser."); });
                }
                function mb(n) { return n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB"; }
                function row(p, actions) {
                    var r = el("div", null, "xl-row"), img = el("img");
                    img.width = 32; img.height = 32; img.alt = "";
                    img.setAttribute("style", "image-rendering:pixelated;background:#333");
                    if (p.icon) img.src = p.icon;
                    var txt = el("span");
                    add(txt, el("strong", p.name), el("span", p.description || "", "xl-hint"),
                        el("span", (p.source === "modrinth" ? "From Modrinth" + (p.licence ? " · " + p.licence.replace(/^LicenseRef-/, "").replace(/-/g, " ") : "") : "Your upload") + (p.size ? " · " + mb(p.size) : "") +
                            (p.family ? "" : " · made for an unknown version: it may not look right"), "xl-hint"));
                    var btns = el("span");
                    btns.setAttribute("style", "flex:0 0 auto;display:flex;gap:.3rem");
                    actions.forEach(function (b) { btns.appendChild(b); });
                    return add(r, img, txt, btns);
                }
                function draw() {
                    tabs.replaceChildren();
                    PACK_FAMILIES.forEach(function (f) {
                        var b = button(f.label, function () { family = f.id; try { localStorage.setItem("xl-packs-family", f.id); } catch (e) { /* this visit */ } draw(); drawBrowse(); });
                        b.setAttribute("aria-pressed", String(f.id === family));
                        if (f.id === family) b.className = "xl-go";
                        tabs.appendChild(b);
                    });
                    var mine = packs.filter(function (p) { return p.family === family || (!p.family && p.pickedFor === family); });
                    var chosen = packsChosen(family).filter(function (id) { return mine.some(function (p) { return p.id === id; }); });
                    var byId = {};
                    mine.forEach(function (p) { byId[p.id] = p; });
                    chosenBox.replaceChildren();
                    availBox.replaceChildren();
                    if (family === "1.5") chosenBox.appendChild(el("p", "1.5.2 can use one pack at a time, so the selected packs are combined into one: where they overlap, the top one wins.", "xl-hint"));
                    if (!chosen.length) chosenBox.appendChild(el("p", "None yet: the game's own textures."));
                    chosen.forEach(function (id, i) {
                        var move = function (d) { return function () { var l = chosen.slice(); l.splice(i, 1); l.splice(i + d, 0, id); setChosen(l); draw(); }; };
                        var up = button("↑", move(-1)), down = button("↓", move(1));
                        up.disabled = i === 0; down.disabled = i === chosen.length - 1;
                        up.setAttribute("aria-label", "Move " + byId[id].name + " up"); down.setAttribute("aria-label", "Move " + byId[id].name + " down");
                        chosenBox.appendChild(row(byId[id], [up, down, button("Remove", function () { setChosen(chosen.filter(function (x) { return x !== id; })); draw(); })]));
                    });
                    var rest = mine.filter(function (p) { return chosen.indexOf(p.id) === -1; });
                    if (!rest.length) availBox.appendChild(el("p", "No other packs for " + family + " in this browser. Add one below."));
                    rest.forEach(function (p) {
                        availBox.appendChild(row(p, [button("Use", function () { setChosen([p.id].concat(chosen)); ga("pack_use", { pack_family: family, selected_count: chosen.length + 1 }); draw(); }, true),
                            twoStep("Delete", "Delete for good?", function () {
                                packsTx("readwrite", function (s) { return s.delete(p.id); }).then(function () { say(p.name + " deleted from this browser."); load(); }, function () { say("Couldn't delete it."); });
                            })]));
                    });
                }
                function keep(bytes, name, extra) {
                    if (bytes.length > PACK_MAX_BYTES) return Promise.reject(packFail("big"));
                    return packInfo(bytes).then(function (info) {
                        var p = { id: "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 8), name: String(name).replace(/\.zip$/i, "").slice(0, 80) || "Pack",
                            description: info.description, icon: info.icon, family: info.family, pickedFor: family, format: info.format, root: info.root,
                            size: bytes.length, added: Date.now(), bytes: bytes };
                        for (var k in extra) p[k] = extra[k];
                        return packsTx("readwrite", function (s) { return s.put(p); }).then(function () {
                            ga("pack_add", { source: p.source === "modrinth" ? "modrinth" : "upload", pack_family: family, pack_name: p.source === "modrinth" ? p.name : "(upload)" });
                            return p;
                        });
                    });
                }
                var PACK_ERR = { zip: "That file isn't a zip file, or it's damaged.", notpack: "That zip isn't a resource pack (it has no pack.mcmeta).",
                    big: "That pack is larger than 100 MB.", space: "Not enough free space in this browser.", net: "Couldn't reach the source. Try again." };
                file.addEventListener("change", function () {
                    var list = Array.prototype.slice.call(file.files || []);
                    file.value = "";
                    list.reduce(function (pr, f) {
                        return pr.then(function () {
                            say("Adding " + f.name + "…");
                            return f.arrayBuffer().then(function (b) { return keep(new Uint8Array(b), f.name, { source: "upload" }); }).then(function (p) {
                                say(p.name + " added" + (p.family && p.family !== family ? " under " + p.family + " (the version it's made for)." : "."));
                            }, function (e) { say(f.name + ": " + (PACK_ERR[e && e.code] || "couldn't be added.")); });
                        });
                    }, Promise.resolve()).then(load);
                });
                // Browse: each source on in Sources adds a search here
                var bq = el("input"), bresults = el("div");
                bq.type = "search";
                bq.placeholder = "Search packs";
                bq.setAttribute("aria-label", "Search packs");
                bq.setAttribute("style", "font:inherit;padding:.35rem .5rem;background:#111;color:#eee;border:1px solid #555;min-width:14rem");
                function drawBrowse() {
                    browse.replaceChildren();
                    if (!sourcesOn().modrinth) { add(browse, el("h2", "Browse"), el("p", "Every source is off. Turn one on under Sources to browse packs.")); return; }
                    var go = button("Search", function () { search(); }, true);
                    var bar = add(el("div"), bq, go);
                    bar.setAttribute("style", "display:flex;gap:.5rem;flex-wrap:wrap");
                    add(browse, el("h2", "Browse packs for " + family + " (Modrinth)"), bar, bresults);
                    bq.onkeydown = function (e) { if (e.key === "Enter") search(); };
                    if (!bresults.childNodes.length) search();
                }
                function fam() { return PACK_FAMILIES.filter(function (f) { return f.id === family; })[0]; }
                function search() {
                    var f = fam(), facets = JSON.stringify([["project_type:resourcepack"], f.versions.map(function (v) { return "versions:" + v; })]);
                    bresults.replaceChildren(el("p", "Searching…"));
                    fetch("https://api.modrinth.com/v2/search?limit=20&index=" + (bq.value.trim() ? "relevance" : "downloads") + "&query=" + encodeURIComponent(bq.value.trim()) +
                        "&facets=" + encodeURIComponent(facets), { credentials: "omit", referrerPolicy: "no-referrer" }).then(function (r) {
                        if (!r.ok) throw packFail("net");
                        return r.json();
                    }).then(function (j) {
                        bresults.replaceChildren();
                        var hits = j && Array.isArray(j.hits) ? j.hits : [];
                        if (!hits.length) { bresults.appendChild(el("p", "Nothing found for " + f.label + ".")); return; }
                        hits.forEach(function (h) {
                            if (!h || typeof h.project_id !== "string" || typeof h.title !== "string") return;
                            var have = packs.some(function (p) { return p.sourceId === h.project_id && (p.family === family || p.pickedFor === family); });
                            var icon = typeof h.icon_url === "string" && /^https:\/\/cdn\.modrinth\.com\//.test(h.icon_url) ? h.icon_url : "";
                            var get = button(have ? "In your packs" : "Download", function (b) { download(h, b); }, !have);
                            get.disabled = have;
                            bresults.appendChild(row({ name: h.title, description: String(h.description || "").slice(0, 200), icon: icon, source: "modrinth",
                                licence: typeof h.license === "string" ? h.license : "", family: family, size: 0 }, [get]));
                        });
                    }, function () { bresults.replaceChildren(el("p", PACK_ERR.net)); });
                }
                function download(h, b) {
                    var f = fam();
                    b.disabled = true;
                    b.textContent = "Downloading…";
                    fetch("https://api.modrinth.com/v2/project/" + encodeURIComponent(h.project_id) + "/version?game_versions=" + encodeURIComponent(JSON.stringify(f.versions)),
                        { credentials: "omit", referrerPolicy: "no-referrer" }).then(function (r) { if (!r.ok) throw packFail("net"); return r.json(); }).then(function (vs) {
                        var v = Array.isArray(vs) ? vs[0] : null, fl = v && Array.isArray(v.files) ? (v.files.filter(function (x) { return x.primary; })[0] || v.files[0]) : null;
                        if (!fl || typeof fl.url !== "string" || !/^https:\/\/cdn\.modrinth\.com\//.test(fl.url)) throw packFail("notpack");
                        if (fl.size > PACK_MAX_BYTES) throw packFail("big");
                        return fetch(fl.url, { credentials: "omit", referrerPolicy: "no-referrer" }).then(function (r) { if (!r.ok) throw packFail("net"); return r.arrayBuffer(); })
                            .then(function (buf) { return keep(new Uint8Array(buf), h.title, { source: "modrinth", sourceId: h.project_id, licence: typeof h.license === "string" ? h.license : "", version: String(v.version_number || "").slice(0, 40) }); });
                    }).then(function (p) {
                        b.textContent = "In your packs";
                        say(p.name + " downloaded. Press Use to select it.");
                        load();
                    }, function (e) { b.disabled = false; b.textContent = "Download"; say(h.title + ": " + (PACK_ERR[e && e.code] || "couldn't be downloaded.")); });
                }
                function drawSources() {
                    sources.replaceChildren(el("h2", "Sources"));
                    SOURCES.forEach(function (s) {
                        var lab = el("label", null, "xl-row"), box = el("input");
                        box.type = "checkbox";
                        box.checked = sourcesOn()[s.id] !== false;
                        box.addEventListener("change", function () { setSource(s.id, box.checked); drawBrowse(); });
                        add(lab, add(el("span"), el("strong", s.name), el("span", s.hint, "xl-hint")), box);
                        sources.appendChild(lab);
                    });
                    sources.appendChild(el("p", "Your own uploads stay in this browser and never leave it.", "xl-hint"));
                }
                // the page header has the Launcher link (worker runtimePage)
                load().then(function () { drawBrowse(); drawSources(); });
            }

            // Mods (Preston, 2026-11-22: "allow any and all mods but warn at their own risk"; styled like Texture packs). The
            // three loaders keep their lists in this site's storage (scratchpad mods-research.md, each checked in the real
            // builds): EaglerForge localStorage "ml::Mods" and EaglerReborn "pl::plugins" (JSON arrays of URLs or data: URLs),
            // EaglerForgeInjector IndexedDB "EF_MODS" (mods.txt = entries joined by "|", sorted; mods/<name> = an uploaded
            // mod's text). Only entries added here are removed here ("xl-mods-own:<id>"); the game's own manager keeps the
            // rest. A running game of that loader holds the Web Lock "xl-mods:<id>" (the mods module), so nothing is written
            // under it. The admin panel's "Mods allowed" still decides whether any of them load.
            function modsPage() {
                var LOADERS = [
                    { id: "ef", label: "EaglerForge", games: "EaglerForge", key: "ml::Mods" },
                    { id: "efi", label: "EaglerForge (u48)", games: "EaglerForge (u48 v2.7)", idb: true },
                    { id: "pl", label: "EaglerReborn", games: "EaglerReborn (its plugins)", key: "pl::plugins" }
                ];
                var FIND = [
                    { name: "EaglerForge example mods", url: "https://github.com/EaglerForge/EaglerForgeInjector/tree/main/examplemods", hint: "For EaglerForge (u48). Non-commercial licence: credit the authors." },
                    { name: "EaglerReborn plugins", url: "https://github.com/radmanplays/eaglerreborn-plugins", hint: "For EaglerReborn." },
                    { name: "Community mod list", url: "https://github.com/evokerking1/Eaglerforge-Mod-List", hint: "Mods and plugins collected by players." }
                ];
                var MAX = 2 * 1048576;
                var loader = LOADERS[0];
                try { var saved = localStorage.getItem("xl-mods-loader"); LOADERS.forEach(function (l) { if (l.id === saved) loader = l; }); } catch (e) { /* default */ }
                function own(l) { try { var v = JSON.parse(localStorage.getItem("xl-mods-own:" + l.id)); return Array.isArray(v) ? v : []; } catch (e) { return []; } }
                function setOwn(l, v) { localStorage.setItem("xl-mods-own:" + l.id, JSON.stringify(v)); }
                function lsList(l) { var a; try { a = JSON.parse(localStorage.getItem(l.key) || "[]"); } catch (e) { a = []; } return Array.isArray(a) ? a.filter(function (x) { return typeof x === "string"; }) : []; }
                function efiOpen() {
                    return new Promise(function (ok, no) {
                        var r = idb.open("EF_MODS");                     // no version, as the game opens it
                        r.onsuccess = function () {
                            var db = r.result;
                            if (db.objectStoreNames.contains("filesystem")) return ok(db);
                            var v = db.version + 1;
                            db.close();
                            var r2 = idb.open("EF_MODS", v);
                            r2.onupgradeneeded = function () { if (!r2.result.objectStoreNames.contains("filesystem")) r2.result.createObjectStore("filesystem"); };
                            r2.onsuccess = function () { ok(r2.result); };
                            r2.onerror = function () { no(r2.error); };
                        };
                        r.onerror = function () { no(r.error); };
                        r.onblocked = function () { no(modsFail("open")); };
                    });
                }
                function req(r) { return new Promise(function (ok, no) { r.onsuccess = function () { ok(r.result); }; r.onerror = function () { no(r.error); }; }); }
                function blobText(b) { return b && typeof b.text === "function" ? b.text() : Promise.resolve(typeof b === "string" ? b : ""); }
                function modsFail(code) { var e = new Error(code); e.code = code; return e; }
                function list(l) {
                    if (!l.idb) return Promise.resolve(lsList(l));
                    if (!idb) return Promise.resolve([]);
                    return efiOpen().then(function (db) {
                        return req(db.transaction("filesystem").objectStore("filesystem").get("mods.txt")).then(blobText).then(function (s) {
                            db.close();
                            return String(s || "").split("|").filter(Boolean);
                        });
                    });
                }
                // change(l, add: [{entry, text?}], remove: [entry]) under the loader's lock: refused while its game is open
                function change(l, adds, removes) {
                    function run() {
                        if (!l.idb) {
                            var a = lsList(l).filter(function (x) { return removes.indexOf(x) < 0; });
                            adds.forEach(function (m) { if (a.indexOf(m.entry) < 0) a.push(m.entry); });
                            localStorage.setItem(l.key, JSON.stringify(a));
                            return Promise.resolve();
                        }
                        // read, then write in a second transaction: reading a Blob's text lets the first one close
                        return efiOpen().then(function (db) {
                            return req(db.transaction("filesystem").objectStore("filesystem").get("mods.txt")).then(blobText).then(function (s) {
                                var tx = db.transaction("filesystem", "readwrite"), st = tx.objectStore("filesystem");
                                var done = new Promise(function (ok, no) { tx.oncomplete = ok; tx.onerror = tx.onabort = function () { no(tx.error); }; });
                                var a = String(s || "").split("|").filter(Boolean).filter(function (x) { return removes.indexOf(x) < 0; });
                                removes.forEach(function (x) { if (!/^web@/.test(x)) st.delete("mods/" + x); });
                                adds.forEach(function (m) {
                                    if (a.indexOf(m.entry) < 0) a.push(m.entry);
                                    if (m.text != null) st.put(new Blob([m.text], { type: "text/plain" }), "mods/" + m.entry);
                                });
                                st.put(new Blob([a.sort().join("|")], { type: "text/plain" }), "mods.txt");
                                return done;
                            }).then(function () { db.close(); });
                        });
                    }
                    if (!locks) return Promise.reject(modsFail("locks"));
                    return locks.request("xl-mods:" + l.id, { ifAvailable: true }, function (lock) {
                        if (!lock) throw modsFail("open");
                        return run().then(function () {
                            adds.forEach(function (m) { ga("mod_add", { mod_loader: l.id, mod_kind: m.text != null || /^data:/.test(m.entry) ? "file" : "link" }); });
                            if (removes.length) ga("mod_remove", { mod_loader: l.id, count: removes.length });
                            var o = own(l).filter(function (x) { return removes.indexOf(x) < 0; });
                            adds.forEach(function (m) { if (o.indexOf(m.entry) < 0) o.push(m.entry); });
                            setOwn(l, o);
                        });
                    });
                }
                var MOD_ERR = {
                    open: "A game that uses these mods is open (here or in another tab). Close it, then try again. Nothing was changed.",
                    locks: "This browser can't tell whether a game is open, so mods can't be changed here.",
                    url: "That isn't a link to a mod: it must start with https:// (and have no | in it).",
                    big: "That file is over 2 MB, which is too big for a mod.",
                    js: "Pick a .js file."
                };
                function modName(entry) {
                    var m = /^data:[^,;]*;fs=([^;,]*)/.exec(entry);
                    if (m) { try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } }
                    if (/^data:/.test(entry)) return "A mod added from a file";
                    var u = entry.replace(/^web@/, "");
                    if (/^https?:\/\//.test(u)) { var path = u.split(/[?#]/)[0].split("/").filter(Boolean); return path[path.length - 1] || u; }
                    return u;
                }
                function where(entry) { var u = entry.replace(/^web@/, ""); return /^https?:\/\//.test(u) ? u.split(/[?#]/)[0].slice(0, 120) : "Kept in this browser"; }
                function b64(bytes) { var s = ""; for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); }

                var warn = el("p", null, "xl-warn");
                add(warn, el("strong", "At your own risk. "), document.createTextNode("A mod is code that runs inside your game. It can break or delete worlds, see what you type in the game, or do things you didn't expect. Only add mods from people you trust. Mods aren't checked by us."));
                var off = el("p", "", "xl-hint");
                add(main, warn, off, el("p", "Mods load the next time you start a game that supports them (close any open game first)."), status);
                siteDoc.then(function (doc) {
                    if (doc && doc.mods !== true) off.textContent = "Mods are switched off on this site right now: you can still add them, but they won't load until they're switched back on.";
                }, function () { /* unknown */ });
                var tabs = el("div", null, "xl-tabs");
                tabs.setAttribute("role", "group");
                tabs.setAttribute("aria-label", "Mod type");
                var mine = el("section"), theirs = el("section"), adder = el("section"), find = el("section");
                add(main, tabs, mine, adder, theirs, find);
                var url = el("input");
                url.type = "text";
                url.placeholder = "https://… link to a mod's .js file";
                url.setAttribute("aria-label", "Link to a mod");
                url.setAttribute("style", "flex:1;min-width:12rem");
                var file = el("input");
                file.type = "file";
                file.accept = ".js,text/javascript,application/javascript";
                file.hidden = true;
                function act(p, ok) { return p.then(function () { say(ok); draw(); }, function (e) { say(MOD_ERR[e && e.code] || "That didn't work. Nothing was changed."); }); }
                // Pinned link mods (2026-11-25): a link is downloaded once, here, and kept like an uploaded file, so the mod that
                // runs is the file you added, even if the link later serves something else. Its link, SHA-256 and date go in
                // xl-mods-pins ({<name>: {url, sha256, at}}); "Check for update" downloads it again and asks before swapping.
                // A site that doesn't let browsers download the file (no CORS) gets "save it and upload it" instead.
                var PINS = "xl-mods-pins";
                function pins() { try { var v = JSON.parse(localStorage.getItem(PINS)); return v && typeof v === "object" && !Array.isArray(v) ? v : {}; } catch (e) { return {}; } }
                function setPin(name, v) { var all = pins(); if (v) all[name] = v; else delete all[name]; try { localStorage.setItem(PINS, JSON.stringify(all)); } catch (e) { /* this visit */ } }
                function sha256(bytes) {
                    return crypto.subtle.digest("SHA-256", bytes).then(function (h) {
                        return Array.prototype.map.call(new Uint8Array(h), function (x) { return (x < 16 ? "0" : "") + x.toString(16); }).join("");
                    });
                }
                function fetchMod(u) {
                    return fetch(u, { credentials: "omit", cache: "no-store", redirect: "follow", referrerPolicy: "no-referrer" }).then(function (r) {
                        if (!r.ok) throw Object.assign(new Error("http"), { code: "fetch" });
                        return r.arrayBuffer();
                    }, function () { throw Object.assign(new Error("cors"), { code: "fetch" }); }).then(function (buf) {
                        var bytes = new Uint8Array(buf);
                        if (bytes.length > MAX) throw Object.assign(new Error("big"), { code: "big" });
                        var head = new TextDecoder().decode(bytes.subarray(0, 200)).replace(/^\s+/, "");
                        if (/^<(!doctype|html|head|body)/i.test(head)) throw Object.assign(new Error("page"), { code: "page" });
                        return sha256(bytes).then(function (hash) { return { bytes: bytes, hash: hash }; });
                    });
                }
                function modEntry(l, name, bytes) {
                    return l.idb ? { entry: name, text: new TextDecoder().decode(bytes) } : { entry: "data:text/javascript;fs=" + encodeURIComponent(name) + ";base64," + b64(bytes) };
                }
                function linkName(u) {
                    var base = modName(u).replace(/\.js$/i, "").replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 60) || "mod";
                    return "xl-" + base + ".js";
                }
                MOD_ERR.fetch = "That site doesn't let a browser download the file directly. Open the link, save the .js file, then add it with Upload a mod. Nothing was changed.";
                MOD_ERR.page = "That link is a web page, not a .js file. On GitHub, use the file's Raw link. Nothing was changed.";
                var addUrl = button("Add", function () {
                    var u = url.value.trim(), l = loader;
                    if (!/^https:\/\/[^\s|]{3,2000}$/.test(u)) { say(MOD_ERR.url); return; }
                    say("Downloading " + modName(u) + "…");
                    var name = linkName(u), had = pins();
                    // another link with the same file name (two GitHub "main.js") gets its own name, never replaces the first
                    for (var k = 2; had[name] && had[name].url !== u.slice(0, 2000) && k < 100; k++) name = linkName(u).replace(/\.js$/, "-" + k + ".js");
                    fetchMod(u).then(function (got) {
                        return list(l).then(function (all) {
                            var same = own(l).filter(function (x) { return modName(x) === name && all.indexOf(x) >= 0; });
                            return change(l, [modEntry(l, name, got.bytes)], same).then(function () {
                                setPin(name, { url: u.slice(0, 2000), sha256: got.hash, at: new Date().toISOString().slice(0, 10) });
                                url.value = "";
                                say(name + " added and pinned (SHA-256 " + got.hash.slice(0, 12) + "…).");
                                draw();
                            });
                        });
                    }).catch(function (e) { say(MOD_ERR[e && e.code] || "That didn't work. Nothing was changed."); });
                }, true);
                function checkUpdate(l, x) {
                    var name = modName(x), pin = pins()[name];
                    if (!pin) return;
                    say("Checking " + name + "…");
                    fetchMod(pin.url).then(function (got) {
                        if (got.hash === pin.sha256) { say(name + " hasn't changed."); return; }
                        say(name + " has changed at its link (new SHA-256 " + got.hash.slice(0, 12) + "…). Press Use the new file to switch, or leave it as it is.");
                        var row = document.querySelector('[data-pin="' + name.replace(/"/g, "") + '"]');
                        if (row && !row.querySelector(".xl-pin-new")) {
                            var b = twoStep("Use the new file", "Switch? Click again", function () {
                                act(change(l, [modEntry(l, name, got.bytes)], [x]).then(function () {
                                    setPin(name, { url: pin.url, sha256: got.hash, at: new Date().toISOString().slice(0, 10) });
                                }), name + " now uses the new file.");
                            });
                            b.classList.add("xl-pin-new");
                            row.appendChild(b);
                        }
                    }).catch(function (e) { say(MOD_ERR[e && e.code] || "Couldn't check it right now."); });
                }
                file.addEventListener("change", function () {
                    var f = file.files && file.files[0];
                    file.value = "";
                    if (!f) return;
                    if (!/\.js$/i.test(f.name)) { say(MOD_ERR.js); return; }
                    if (f.size > MAX) { say(MOD_ERR.big); return; }
                    var name = "xl-" + f.name.replace(/\.js$/i, "").replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 60) + ".js";
                    f.arrayBuffer().then(function (buf) {
                        var bytes = new Uint8Array(buf), m = loader.idb ? { entry: name, text: new TextDecoder().decode(bytes) }
                            : { entry: "data:text/javascript;fs=" + encodeURIComponent(name) + ";base64," + b64(bytes) };
                        // the same name again replaces that mod
                        return list(loader).then(function (all) {
                            var same = own(loader).filter(function (x) { return modName(x) === name && all.indexOf(x) >= 0; });
                            return act(change(loader, [m], same), name + " added.");
                        });
                    });
                });
                add(adder, el("h2", "Add a mod"), add(add(el("div", null, "xl-row"), url, addUrl)),
                    el("p", "A link is downloaded once and kept in this browser, so the mod can't change behind your back. Check for update fetches it again and asks first.", "xl-hint"),
                    add(el("div", null, "xl-row"), add(el("span"), el("strong", "From a file"), el("span", "A .js mod file from your computer. It's kept in this browser only.", "xl-hint")),
                        button("Upload a mod (.js)", function () { file.click(); }), file));
                add(find, el("h2", "Find mods"));
                FIND.forEach(function (f) {
                    var a = el("a", f.name);
                    a.href = f.url; a.target = "_blank"; a.rel = "noopener noreferrer";
                    add(find, add(el("div", null, "xl-row"), add(el("span"), a, el("span", f.hint, "xl-hint"))));
                });
                find.appendChild(el("p", "These are other people's sites. Copy the link of a mod's .js file (its Raw link on GitHub) into Add a mod.", "xl-hint"));
                function draw() {
                    tabs.replaceChildren();
                    LOADERS.forEach(function (l) {
                        var b = button(l.label, function () { loader = l; try { localStorage.setItem("xl-mods-loader", l.id); } catch (e) { /* this visit */ } draw(); });
                        b.setAttribute("aria-pressed", String(l === loader));
                        tabs.appendChild(b);
                    });
                    var l = loader;
                    list(l).then(function (all) {
                        if (l !== loader) return;
                        var o = own(l), ours = all.filter(function (x) { return o.indexOf(x) >= 0; }), rest = all.filter(function (x) { return o.indexOf(x) < 0; });
                        mine.replaceChildren(el("h2", "Your mods for " + l.games));
                        if (!ours.length) mine.appendChild(el("p", "None added here yet."));
                        ours.forEach(function (x) {
                            var pin = pins()[modName(x)], info = pin ? "Pinned from " + pin.url.split(/[?#]/)[0].slice(0, 100) + " on " + pin.at + " · SHA-256 " + String(pin.sha256).slice(0, 12) + "…" : where(x);
                            var row = add(el("div", null, "xl-row"), add(el("span"), el("strong", modName(x)), el("span", info, "xl-hint")));
                            if (pin) { row.setAttribute("data-pin", modName(x)); row.appendChild(button("Check for update", function () { checkUpdate(l, x); })); }
                            row.appendChild(twoStep("Remove", "Remove? Click again", function () { act(change(l, [], [x]), modName(x) + " removed.").then(function () { if (pin) setPin(modName(x), null); }); }));
                            mine.appendChild(row);
                        });
                        theirs.replaceChildren();
                        if (rest.length) {
                            add(theirs, el("h2", "Added in the game"), el("p", "Change these in the game's own mod menu.", "xl-hint"));
                            rest.forEach(function (x) { theirs.appendChild(add(el("div", null, "xl-row"), add(el("span"), el("strong", modName(x)), el("span", where(x), "xl-hint")))); });
                        }
                    }, function () { mine.replaceChildren(el("h2", "Your mods"), el("p", "Couldn't read the mods in this browser.")); });
                }
                draw();
            }

            // "Use your own domain" (launcher's own host): a quick start for anyone, no account and no email. Step 1 a hostname
            // (POST domains/start), step 2 the DNS records it answers, each with Copy, step 3 Check (GET domains/check) until it
            // says OK. The hostname is kept in this browser (xl-domain-setup) to come back and check later. GA4 gets only
            // domain_start / domain_check (its status) / domain_live, never the hostname.
            function domainPage() {
                var KEY = "xl-domain-setup";
                var base = String(runtimeSrc() || "").replace(/[^\/]+\/_runtime\/xl-runtime\.js(\?.*)?$/, "");
                var host = "", poll = 0, polls = 0, liveSent = false;
                function kept() { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } }
                function keep(h) { try { if (h) localStorage.setItem(KEY, h); else localStorage.removeItem(KEY); } catch (e) { /* this visit only */ } }
                function call(path, body) {
                    var init = body ? { method: "POST", credentials: "same-origin", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : { credentials: "same-origin", cache: "no-store" };
                    return fetch(base + path, init).then(function (r) {
                        return r.json().then(function (j) { return j || {}; }, function () { return { error: "http", message: r.status === 403 ? "Not allowed here." : "That didn't work. Try again in a minute." }; });
                    }, function () { return { error: "network", message: "Couldn't reach the site. Check your connection and try again." }; });
                }
                function para(parent, text, cls) { parent.appendChild(el("p", text, cls)); }
                function copyBox(label, value) {
                    var wrap = el("div", null, "xl-row"), box = el("input");
                    box.type = "text";
                    box.readOnly = true;
                    box.value = value;
                    box.setAttribute("aria-label", label);
                    box.setAttribute("style", "flex:1;min-width:12rem;font-family:ui-monospace,Menlo,monospace;font-size:.85rem");
                    var b = button("Copy", function () {
                        var done = function () { b.textContent = "Copied"; setTimeout(function () { b.textContent = "Copy"; }, 2000); };
                        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(value).then(done, function () { if (box.select) box.select(); });
                        else if (box.select) box.select();
                    });
                    return add(wrap, add(el("span"), el("strong", label)), box, b);
                }
                var WHY = {
                    cname: "Points your domain at the launcher. This one is needed.",
                    ownership: "Proves the domain is yours.",
                    certificate: "Lets your domain get its HTTPS certificate (the padlock)."
                };

                var intro = el("section");
                add(intro, el("h2", "What you get"));
                para(intro, "Put this launcher and its games on a domain you own, for free. No account and no email. Anyone can do it.");
                var gets = el("ul");
                ["Its own saves: worlds and settings on your domain are separate. Worlds from this site don't carry over (move them with a world file from Your worlds).",
                 "No ads.", "Never in search engines.", "The site's owner can pause or remove any domain."].forEach(function (t) { gets.appendChild(el("li", t)); });
                intro.appendChild(gets);
                var gated = el("p", "", "xl-warn");
                gated.hidden = true;
                intro.appendChild(gated);

                var one = el("section"), two = el("section"), three = el("section");
                add(main, intro, one, two, three);
                add(one, el("h2", "Step 1 · Your domain"));
                para(one, "Type the address you want players to use. A subdomain such as play.yoursite.com is best: it works with every DNS host.");
                para(one, "A root domain (yoursite.com on its own) only works if your DNS host supports CNAME flattening or ALIAS/ANAME records, as Cloudflare, DNSimple and some others do.", "xl-hint");
                var input = el("input");
                input.type = "text";
                input.placeholder = "play.yoursite.com";
                input.setAttribute("aria-label", "Your domain");
                input.setAttribute("autocomplete", "off");
                input.setAttribute("spellcheck", "false");
                input.setAttribute("style", "flex:1;min-width:12rem");
                var startBtn = button("Start", function () { start(); }, true);
                var again = button("Use another domain", function () {
                    keep(""); host = ""; input.value = ""; input.disabled = false; startBtn.disabled = false; again.hidden = true;
                    stopPoll(); two.hidden = true; three.hidden = true; say("");
                });
                again.hidden = true;
                add(one, add(el("div", null, "xl-row"), input, startBtn, again), status);
                input.addEventListener("keydown", function (e) { if (e && e.key === "Enter") start(); });

                two.hidden = true;
                three.hidden = true;
                var recordsBox = el("div");
                add(two, el("h2", "Step 2 · Add these DNS records"));
                para(two, "Sign in where you bought the domain (or wherever its DNS is kept) and open its DNS settings: often called DNS, DNS records, Manage DNS or Advanced DNS. Add each record below, exactly as shown. Use Copy so nothing gets mistyped.");
                two.appendChild(recordsBox);
                var tips = el("ul");
                ["Name (or Host): many DNS hosts add your domain to it by themselves. Then type only the first part: for play.yoursite.com type play, and leave .yoursite.com off the TXT names too.",
                 "Cloudflare DNS: DNS only (the grey cloud) is the surest. Proxied (orange) can work too; if Check then says your domain doesn't reach the launcher, switch it to DNS only.",
                 "If your domain is on Cloudflare: don't add your own Workers, Cache Rules, Page Rules or Rocket Loader for this hostname. They run before the launcher and can break it or show old pages.",
                 "Namecheap: Domain List › Manage › Advanced DNS › Add new record. GoDaddy: My Products › DNS › Add. Porkbun: Domain Management › DNS. Squarespace: Domains › DNS settings › Add record.",
                 "TTL: Auto, or the lowest it offers. Changes can take from a few minutes to a few hours to show up."].forEach(function (t) { tips.appendChild(el("li", t, "xl-hint")); });
                two.appendChild(tips);

                var checkStatus = el("p");
                checkStatus.setAttribute("role", "status");
                checkStatus.setAttribute("aria-live", "polite");
                var checkErrors = el("ul"), liveBox = el("p");
                add(three, el("h2", "Step 3 · Check"));
                para(three, "Press Check once the records are in. It's fine to close this page: it remembers your domain, so come back and press Check later.");
                var checkBtn = button("Check", function () { check(true); }, true);
                add(three, add(el("div", null, "xl-row"), checkBtn), checkStatus, checkErrors, liveBox);

                function showRecords(list) {
                    recordsBox.replaceChildren();
                    (list || []).forEach(function (r, i) {
                        var box = el("section");
                        add(box, el("h2", "Record " + (i + 1) + " · " + r.type), el("p", WHY[r.why] || "", "xl-hint"),
                            copyBox("Type", r.type), copyBox("Name", r.name), copyBox(r.type === "CNAME" ? "Target (points to)" : "Value", r.value));
                        recordsBox.appendChild(box);
                    });
                }
                function stopPoll() { if (poll) clearTimeout(poll); poll = 0; }
                function show(j) {
                    checkErrors.replaceChildren();
                    liveBox.replaceChildren();
                    checkStatus.textContent = j.message || "";
                    if (j.records && j.records.length) { showRecords(j.records); two.hidden = false; }
                    (j.errors || []).forEach(function (t) { checkErrors.appendChild(el("li", "Cloudflare says: " + t, "xl-hint")); });
                    if (j.ok) {
                        two.hidden = true;
                        var a = el("a", "Open " + host);
                        a.href = j.url || "https://" + host + "/";
                        a.target = "_blank";
                        a.rel = "noopener";
                        add(liveBox, el("strong", "OK — your domain works. "), a);
                        if (!liveSent) { liveSent = true; ga("domain_live"); }
                    }
                }
                function check(byHand) {
                    if (!host) return;
                    stopPoll();
                    checkBtn.disabled = true;
                    if (byHand) checkStatus.textContent = "Checking…";
                    call("domains/check?host=" + encodeURIComponent(host)).then(function (j) {
                        checkBtn.disabled = false;
                        if (j.error) { checkStatus.textContent = j.message || "That didn't work. Try again in a minute."; return; }
                        ga("domain_check", { status: String(j.status || "unknown") });
                        show(j);
                        // still on its way: look again every minute while the page is open (at most 30 times)
                        if (!j.ok && ["pending_dns", "verifying", "certificate_pending", "not_reaching", "setup_unfinished"].indexOf(j.status) >= 0 && polls++ < 30) poll = setTimeout(function () { check(false); }, 60000);
                    });
                }
                function begin(h, j) {
                    host = h;
                    keep(h);
                    input.value = h;
                    input.disabled = true;
                    startBtn.disabled = true;
                    again.hidden = false;
                    three.hidden = false;
                    if (j) show(j);
                }
                function start() {
                    var typed = String(input.value || "").trim();
                    if (!typed) { say("Type your domain first, like play.yoursite.com."); return; }
                    startBtn.disabled = true;
                    say("Setting it up…");
                    call("domains/start", { host: typed }).then(function (j) {
                        ga("domain_start", { result: j.error ? String(j.error) : "ok" });
                        if (j.error || !j.host) { startBtn.disabled = false; say(j.message || "That didn't work. Try again in a minute."); return; }
                        say(j.ok ? "" : "Done. Now add the records in step 2.");
                        begin(j.host, j);
                    });
                }
                var siteJson = base ? fetch(base + "site.json", { credentials: "same-origin" }).then(function (r) { return r.ok ? r.json() : null; }) : Promise.resolve(null);
                siteJson.then(function (doc) {
                    // Only on the testing site behind its gate (site.json "testers" comes only from SITE_ROLE "testing"): never on main
                    if (doc && doc.testers === 1) {
                        gated.textContent = "This site is for testers right now, so visitors to your domain have to sign in as a tester (others see “Forbidden”) until it opens to everyone. You can still set it up now.";
                        gated.hidden = false;
                    }
                }, function () { /* unknown */ });
                var back = kept();
                if (back) { begin(back, null); check(true); }
            }

            if (ctx.page === "worlds" || ctx.page === "packs" || ctx.page === "mods") homeLink(main, true);
            if (ctx.page === "worlds") worldsPage();
            else if (ctx.page === "packs") packsPage();
            else if (ctx.page === "mods") modsPage();
            else if (ctx.page === "import") importPage();
            else exportPage();
        } },

        // WASM build that this browser can't run: offer the JavaScript build of the same client
        { name: "wasm-fallback", setup: function (ctx) {
            if (ctx.build.variant !== "wasm" || !ctx.launch || !ctx.launch.alt) return;
            var shown = false, started = Date.now();
            function offer() {
                if (shown) return;
                shown = true;
                if (ctx.beatEvent) ctx.beatEvent("lf");
                if (window.xlGaEvent) window.xlGaEvent("wasm_unsupported");
                var box = document.createElement("div");
                box.setAttribute("style", "position:fixed;inset:0;z-index:2147483647;display:flex;align-items:center;" +
                    "justify-content:center;background:rgba(0,0,0,.85);font:16px system-ui,sans-serif;color:#fff");
                var panel = document.createElement("div");
                panel.setAttribute("style", "max-width:28rem;padding:1.5rem;background:#262626;text-align:center");
                var text = document.createElement("p");
                text.textContent = "This browser can't run the WebAssembly version of this client.";
                text.setAttribute("style", "margin:0 0 1rem");
                var button = document.createElement("a");
                button.textContent = "Play the JavaScript version";
                button.href = new URL(ctx.launch.alt, location.href).pathname + "?xl=1#xl=" + ctx.rawToken();
                button.setAttribute("style", "display:inline-block;padding:.7rem 1.4rem;background:#3c8527;color:#fff;text-decoration:none");
                button.addEventListener("click", function () { if (ctx.beatEvent) ctx.beatEvent("fb"); if (window.xlGaEvent) window.xlGaEvent("wasm_fallback_js"); });
                panel.appendChild(text);
                panel.appendChild(button);
                box.appendChild(panel);
                document.body.appendChild(box);
            }
            // The WASM loader's own error screens, or a crash right at startup
            var observer = new MutationObserver(function () {
                if (document.querySelector("._eaglercraftX_jspi_unsupported_container, ._eaglercraftX_loader_failed_container")) offer();
            });
            observer.observe(document.documentElement, { childList: true, subtree: true });
            setTimeout(function () { observer.disconnect(); }, 60000);
            ctx.addHook("crashReportShow", function () { if (Date.now() - started < 60000) offer(); });
        } }
    ];

    MODULES.forEach(function (m) {
        if (PAGE && m.name !== "worlds" && m.name !== "pages") return;     // one of the Worker's pages: no game here
        try { m.setup(ctx); } catch (e) { /* one module failing never stops the others */ }
    });
    if (PAGE) return;
    hookIn();
    // Eaglercraft 26.x has no main() and no loader context. A module script later in the page reads the global options and
    // the saved profile for itself, well after this runs, so that's where they go in.
    if (typeof window.__eaglerBoot === "function" && window.eaglercraftXOpts && typeof window.eaglercraftXOpts === "object") setupX18(window.eaglercraftXOpts);
})();
