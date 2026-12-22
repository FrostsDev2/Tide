/* Featured servers' status on the launcher's Home (Preston, 2026-12-03): the Eaglercraft MOTD query. The player's browser opens
   a WebSocket to the server's own wss:// address and sends the text "Accept: MOTD"; an Eaglercraft server answers with one JSON
   text frame ({"type": "motd", "name", "data": {"motd": [lines], "online", "max", ...}}) and maybe its icon as a binary frame,
   which is ignored. Nothing else is sent: not the player's name, profile or anything from this page. The server sees the
   player's address, as when they join it (the Legal page says so). Only while Home is on screen (js/index.js), each server
   at most once a minute (createPoller), one query per server at a time, given up after a few seconds.
   Pure parts (parseMotd, stripCodes, queryServer with a given WebSocket, createPoller) are tested in eagler-clients
   test/home.test.mjs against a local mock server, never a real one. */
(function (root) {
    'use strict';
    var MIN_GAP_MS = 60000;
    var TIMEOUT_MS = 5000;
    var LINE_MAX = 100;

    /** Minecraft's colour and style codes (§a, §l...) and control characters out. */
    function stripCodes(text) {
        return String(text == null ? '' : text).replace(/§[0-9a-fk-orx]?/gi, '').replace(/[\u0000-\u001f\u007f-\u009f]/g, '');
    }
    function count(v) {
        return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 9999999 ? v : null;
    }
    /** A server's answer to "Accept: MOTD", or null when it isn't one: {name, online, max, motd: [at most 2 lines]}. */
    function parseMotd(text) {
        if (typeof text !== 'string' || text.length > 65536) return null;
        var d;
        try { d = JSON.parse(text); } catch (error) { return null; }
        if (!d || typeof d !== 'object' || String(d.type).toLowerCase() !== 'motd' || !d.data || typeof d.data !== 'object') return null;
        var raw = Array.isArray(d.data.motd) ? d.data.motd : typeof d.data.motd === 'string' ? d.data.motd.split('\n') : [];
        var motd = raw.filter(function (line) { return typeof line === 'string'; }).slice(0, 2)
            .map(function (line) { return stripCodes(line).trim().slice(0, LINE_MAX); })
            .filter(function (line) { return line.length > 0; });
        return { name: typeof d.name === 'string' ? stripCodes(d.name).trim().slice(0, 60) : '', online: count(d.data.online), max: count(d.data.max), motd: motd };
    }
    /** Ask one server. Always resolves: {up: true, ...parseMotd} when it answered, {up: false} when it didn't in time. */
    function queryServer(addr, options) {
        var opts = options || {};
        var WS = opts.WebSocket || root.WebSocket;
        var timeout = opts.timeout || TIMEOUT_MS;
        return new Promise(function (resolve) {
            var ws = null, done = false, timer = null;
            function finish(result) {
                if (done) return;
                done = true;
                clearTimeout(timer);
                try { if (ws) ws.close(); } catch (error) { /* already closed */ }
                resolve(result);
            }
            if (typeof WS !== 'function' || !/^wss:\/\//i.test(String(addr))) { resolve({ up: false }); return; }
            try { ws = new WS(addr); } catch (error) { resolve({ up: false }); return; }
            try { ws.binaryType = 'arraybuffer'; } catch (error) { /* the icon is ignored anyway */ }
            timer = setTimeout(function () { finish({ up: false }); }, timeout);
            ws.onopen = function () {
                try { ws.send('Accept: MOTD'); } catch (error) { finish({ up: false }); }
            };
            ws.onmessage = function (event) {
                if (typeof event.data !== 'string') return;            // the server's icon
                var motd = parseMotd(event.data);
                finish(motd ? { up: true, name: motd.name, online: motd.online, max: motd.max, motd: motd.motd }
                    : { up: true, name: '', online: null, max: null, motd: [] });
            };
            ws.onerror = function () { finish({ up: false }); };
            ws.onclose = function () { finish({ up: false }); };
        });
    }
    /** poll(addrs) asks each server that hasn't been asked in minGap ms and has no query going; onResult(addr, result). */
    function createPoller(options) {
        var opts = options || {};
        var query = opts.query || queryServer;
        var minGap = typeof opts.minGap === 'number' ? Math.max(opts.minGap, 0) : MIN_GAP_MS;
        var now = opts.now || Date.now;
        var state = new Map();
        function poll(addrs) {
            (addrs || []).forEach(function (addr) {
                var s = state.get(addr);
                if (!s) { s = { at: -Infinity, busy: false, result: null }; state.set(addr, s); }
                if (s.busy || now() - s.at < minGap) return;
                s.busy = true;
                s.at = now();
                Promise.resolve().then(function () { return query(addr); })
                    .then(function (r) { return r && typeof r === 'object' ? r : { up: false }; }, function () { return { up: false }; })
                    .then(function (r) {
                        s.busy = false;
                        s.result = r;
                        if (opts.onResult) opts.onResult(addr, r);
                    });
            });
        }
        return { poll: poll, result: function (addr) { var s = state.get(addr); return s ? s.result : null; } };
    }
    var api = { parseMotd: parseMotd, stripCodes: stripCodes, queryServer: queryServer, createPoller: createPoller, MIN_GAP_MS: MIN_GAP_MS, TIMEOUT_MS: TIMEOUT_MS };
    root.XL_SERVER_STATUS = api;
    if (typeof module === 'object' && module && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
