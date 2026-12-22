/* World backups (Settings > World backups).
 *
 * The game runtime (eagler-clients runtime/xl-runtime.js) keeps a backup of a world before a newer version opens
 * one saved by an older version (a newer version upgrades it, and the older one can't open it after that). The
 * backups live in the IndexedDB database "xl-world-backups" of the site the games run on. Games are served at
 * PLAY_BASE on this launcher's own address, so that is this page's IndexedDB; if PLAY_BASE points to another site,
 * this section says so and does nothing.
 *
 * Restore puts a backup back in place of the world, after keeping the world as it is now as one more backup. It is
 * refused while any game on that world list is open (each game tab holds the Web Lock "xl-db:<database>"), and the
 * swap is one IndexedDB transaction, so the world is either the old one or the restored one, never half of each.
 *
 * The two blocks below are copied from the runtime, unchanged; eagler-clients test/runtime-worlds.test.mjs checks
 * that they still match it. Change them there and copy them here.
 */
(function () {
    'use strict';
    const section = document.getElementById('worldBackups');
    if (!section) return;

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

    // ---------------------------------------------------------------- the Settings section
    const listEl = document.getElementById('worldBackupsList');
    const statusEl = document.getElementById('worldBackupsStatus');
    const status = (text) => { statusEl.textContent = text; };     // say() is js/index.js's: a string in the page's language
    const testingSite = Boolean(window.XL_CONFIG && window.XL_CONFIG.SITE_ROLE === 'testing');
    let playOrigin = location.origin;
    try { playOrigin = new URL((window.XL_CONFIG && window.XL_CONFIG.PLAY_BASE) || '/play/', location.href).origin; } catch (e) { /* the default */ }
    if (playOrigin !== location.origin) {
        status(say('backups.elsewhere', 'World backups are kept on the site the games run on ({origin}). Open the launcher there to see them.', { origin: playOrigin }));
        return;
    }
    // Phase 2 (PLAY_ORIGIN set): games run on the play host now, so what's listed here is the copy from before the move
    // (GAME-HOST-PLAN D). The play host's own worlds are on its /play/worlds page.
    const playHost = window.XL_CONFIG && typeof window.XL_CONFIG.PLAY_ORIGIN === 'string' ? window.XL_CONFIG.PLAY_ORIGIN : '';
    const oldCopies = /^https:\/\/[^/]+$/.test(playHost) && playHost !== location.origin;
    if (typeof indexedDB === 'undefined' || !indexedDB) {
        status(say('backups.noStorage', 'This browser keeps no saved data for this site, so there are no world backups.'));
        return;
    }
    const locks = navigator.locks && typeof navigator.locks.request === 'function' ? navigator.locks : null;
    const backups = worldsBackups({
        indexedDB: indexedDB, IDBKeyRange: IDBKeyRange, locks: locks, now: () => Date.now(),
        storage: navigator.storage || null, subtle: window.crypto && window.crypto.subtle ? window.crypto.subtle : null
    });

    const ERRORS = {
        open: () => say('backups.err.open', 'A game is still open (here or in another tab). Close every game, then try again. Nothing was changed.'),
        locks: () => say('backups.err.locks', "This browser can't tell whether a game is open, so restoring isn't possible here. Nothing was changed."),
        space: () => say('backups.err.space', 'Not enough free space in this browser to keep the world as it is now first. Delete an older backup, then try again. Nothing was changed.'),
        damaged: () => say('backups.err.damaged', "This backup doesn't match its record, so it wasn't used. Nothing was changed."),
        gone: () => say('backups.err.gone', 'That backup is gone.'),
        missing: () => say('backups.err.missing', "That world's list is gone from this browser.")
    };
    function versionOf(stamp) {
        for (let i = 0; i < WORLDS_DATA_VERSION.length; i++) if (WORLDS_DATA_VERSION[i][1] === stamp) return WORLDS_DATA_VERSION[i][0];
        if (stamp === 1343) return '1.12';      // 1.12.2's DataVersion: a 1.12 world copied on the testing site
        if (stamp === 1) return say('backups.newer', 'a newer version');
        const needs = worldsNeeds(stamp);
        return needs ? say('backups.upTo', 'a version up to {v}', { v: needs }) : say('backups.newest', 'a version newer than any listed here');
    }
    function size(bytes) {
        if (bytes < 1024 * 1024) return Math.max(1, Math.round(bytes / 1024)) + ' KB';
        return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    }
    function why(m) {
        if (m.reason === 'upgrade') return say('backups.why.upgrade', 'kept before {v} opened it', { v: m.mc || say('backups.newer', 'a newer version') });
        if (m.reason === 'restore') return say('backups.why.restore', 'the world just before a restore');
        if (m.reason === 'import') return say('worlds.backup.import', 'the world just before an import replaced it');     // an .epk import that replaced a world (2026-12-06)
        // The testing site's (Preston, 2026-12-07: worlds from another version, with a warning and a backup): a world opened in
        // another version, older or newer, or copied to one from the worlds page
        if (m.reason === 'cross') return say('backups.why.cross', 'kept before opening in {v} (saved by {from})', { v: m.mc || say('backups.another', 'another version'), from: versionOf(m.stamp) });
        if (m.reason === 'copy') return say('backups.why.copy', 'kept before a copy went to {v}', { v: m.mc || say('backups.another', 'another version') });
        return say('backups.why.backup', 'backup');
    }
    // A button that asks once more on the first click (no browser dialogs): the second click within 6 s does it
    function twoStep(button, again, act) {
        const label = button.textContent;
        let armed = 0;
        button.addEventListener('click', () => {
            if (!armed) {
                button.textContent = again;
                armed = setTimeout(() => { armed = 0; button.textContent = label; }, 6000);
                return;
            }
            clearTimeout(armed);
            armed = 0;
            button.textContent = label;
            act();
        });
    }
    let busy = false;
    function run(text, work) {
        if (busy) return;
        busy = true;
        listEl.querySelectorAll('button').forEach((b) => { b.disabled = true; });
        status(text);
        work().then((done) => { status(done); }, (e) => { status(e && ERRORS.hasOwnProperty(e.code) ? ERRORS[e.code]() : say('backups.err.other', 'That didn’t work. Nothing was changed.')); })
            .then(() => { busy = false; return refresh(); });
    }
    function row(m) {
        const item = document.createElement('div');
        item.className = 'settingRow openRow';
        const text = document.createElement('span');
        const title = document.createElement('strong');
        title.textContent = m.name + (m.name !== m.folder ? ' (' + m.folder + ')' : '');
        const hint = document.createElement('span');
        hint.className = 'settingHint';
        hint.textContent = say('backups.savedBy', 'Saved by {v}', { v: versionOf(m.stamp) }) + ' · ' + new Date(m.createdAt).toLocaleString() + ' · ' + size(m.bytes) +
            ' · ' + sayN('backups.files', '{n} file', '{n} files', { n: m.files }) + ' · ' + why(m);
        text.append(title, hint);
        const buttons = document.createElement('span');
        buttons.className = 'openButtons';
        const restore = document.createElement('button');
        restore.type = 'button';
        restore.className = 'smallButton';
        restore.textContent = say('backups.restore', 'Restore');
        restore.setAttribute('aria-label', say('backups.restoreFor', 'Restore {name} from {date}', { name: title.textContent, date: new Date(m.createdAt).toLocaleString() }));
        twoStep(restore, say('backups.restoreAgain', 'Replace the world?'), () => run(say('backups.restoring', 'Restoring “{name}”…', { name: m.name }), () => backups.restore(m.id)
            .then(() => say('backups.restored', '“{name}” is back as it was then. The world as it was just now is kept as a backup too.', { name: m.name }))));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'smallButton';
        remove.textContent = say('backups.delete', 'Delete');
        remove.setAttribute('aria-label', say('backups.deleteFor', 'Delete the backup of {name} from {date}', { name: title.textContent, date: new Date(m.createdAt).toLocaleString() }));
        twoStep(remove, say('backups.deleteAgain', 'Delete for good?'), () => run(say('backups.deleting', 'Deleting…'), () => backups.remove(m.id)
            .then(() => say('backups.deleted', 'Backup deleted. The world itself is untouched.'))));
        buttons.append(restore, remove);
        item.append(text, buttons);
        return item;
    }
    function refresh() {
        return backups.list().then((all) => {
            listEl.replaceChildren(...all.map(row));
            if (oldCopies && !statusEl.textContent) {
                status(say('backups.oldCopies', 'These are the backups from before games moved to {host}. Backups of the worlds there are on its own worlds page.', { host: new URL(playHost).host }));
                return;
            }
            if (!all.length && !statusEl.textContent) {
                // the testing site's games ask before opening a world from any other version (the runtime's worlds module)
                status(testingSite ? say('backups.none.testing', 'No world backups yet. One is made by itself before a game opens a world saved by another version.')
                    : say('backups.none', 'No world backups yet. One is made by itself before a newer version opens a world saved by an older one.'));
            }
        }, () => { status(say('backups.unreadable', "World backups can't be read in this browser.")); });
    }
    // read again each time Settings opens (a game may have made one since)
    const panel = document.getElementById('settingsPanel');
    if (panel) {
        new MutationObserver(() => { if (!panel.hidden && !busy) { status(''); refresh(); } }).observe(panel, { attributes: true, attributeFilter: ['hidden'] });
    }
    refresh();
})();
