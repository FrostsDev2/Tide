// ---- Java servers (Wispcraft; Preston 2026-12-06). Off unless the player turns it on in Settings. When it's on, a game that
// can take it (clients.json features.wispcraft "inject": Eaglercraft 1.8.8 and 1.12.2 clients) starts with Wispcraft, by
// Mercury Workshop, which joins normal Java Edition servers through a Wisp server. The launch link carries only the Wisp
// server's address (#xl= w); the game's runtime adds our own pinned copy of Wispcraft, and only when this launcher sent the
// player there. Clients with Wispcraft of their own (Treasure Client, "bundled") are left as they are.
// The default Wisp server is config.js WISP_URL (the play Worker's WISP_URL can set it); empty hides all of this.
// Kept only here: xl-wisp {on, server: "default" | "custom", custom}. Sign-in is Wispcraft's own, on Microsoft's page, and
// Wispcraft keeps it in the games' storage (wispcraft_accounts), never here. Loaded after js/index.js (storage, say,
// showToast). Nothing about it goes to analytics.

// wisp-rules:start (eagler-clients test/wispcraft.test.mjs runs these; the runtime's wispcraft module has the same wispUrl)
// A Wisp server address: wss:// only, a host name, no user, query or fragment; at most 200 characters. Else null.
function wispUrl(v) {
    if (typeof v !== 'string' || v.length > 200 || /[\s\\?#@%]/.test(v)) return null;
    let u;
    try { u = new URL(v); } catch (error) { return null; }
    if (u.protocol !== 'wss:' || u.username || u.password || u.search || u.hash || !/^[a-z0-9.-]{1,253}$/.test(u.hostname) ||
        !/^[A-Za-z0-9._~/-]*$/.test(u.pathname)) return null;
    return u.href;
}
// What's kept in xl-wisp, checked: {on, server, custom}. Off and the default server unless it says otherwise.
function wispClean(saved) {
    const s = saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    const custom = typeof s.custom === 'string' ? s.custom.trim().slice(0, 200) : '';
    return { on: s.on === true, server: s.server === 'custom' ? 'custom' : 'default', custom };
}
// The Wisp server a game gets (its launch link's w), or null: on, the game can take it, and the address is a good one
function wispFor(state, game, defaultUrl) {
    const def = wispUrl(defaultUrl);
    if (!def || !state || state.on !== true || !game || !game.features || game.features.wispcraft !== 'inject') return null;
    return state.server === 'custom' ? wispUrl(state.custom) : def;
}
// wisp-rules:end

const WISP_KEY = 'xl-wisp';
const WISP_DEFAULT = wispUrl(XL_CONFIG.WISP_URL || '');
let wispState = { on: false, server: 'default', custom: '' };
try { wispState = wispClean(JSON.parse(storage.getItem(WISP_KEY))); } catch (error) { /* off */ }

// index.js playLink / playTopLink: the w for this game's launch link, or null
function wispField(game) {
    return wispFor(wispState, game, WISP_DEFAULT);
}

(function wispSettings() {
    const group = document.getElementById('javaServers');
    if (!group || !WISP_DEFAULT) {                  // no default Wisp server on this site: the setting stays hidden
        // and the hidden Credits links to our copy's files become plain text, so crawlers find no links without an address
        document.querySelectorAll('a[data-wisp-file]').forEach((a) => {
            const span = document.createElement('span');
            span.className = a.className;
            span.textContent = a.textContent;
            a.replaceWith(span);
        });
        return;
    }
    group.hidden = false;
    // The Guide's section, the Legal page's paragraph and the Credits for Wispcraft, with where our copy and its source are
    document.querySelectorAll('[data-wisp]').forEach((el) => { el.hidden = false; });
    document.querySelectorAll('[data-wisp-host]').forEach((el) => { el.textContent = new URL(WISP_DEFAULT).host; });
    const files = PLAY_BASE + String(XL_CONFIG.CLIENTS_INDEX || '').replace(/[^/]*$/, '') + '_runtime/wispcraft/';
    // (rel and target come with the address: an <a> without href may have neither)
    document.querySelectorAll('[data-wisp-file]').forEach((a) => {
        a.href = files + a.getAttribute('data-wisp-file');
        a.rel = 'noopener noreferrer';
        if (a.hasAttribute('data-wisp-blank')) a.target = '_blank';
    });
    const toggle = document.getElementById('wispOn');
    const choice = document.getElementById('wispServer');
    const customRow = document.getElementById('wispCustomRow');
    const input = document.getElementById('wispCustom');
    const status = document.getElementById('wispStatus');
    const defaultOption = choice.querySelector('option[value="default"]');
    defaultOption.textContent = say('wisp.server.default', 'Default ({host})', { host: new URL(WISP_DEFAULT).host });

    function save() {
        try {
            if (wispState.on || wispState.server === 'custom') storage.setItem(WISP_KEY, JSON.stringify(wispState));
            else storage.removeItem(WISP_KEY);
            return true;
        } catch (error) {
            showToast(say('wisp.cantSave', "Couldn't save this in your browser. It works until you close the page."));
            return false;
        }
    }
    function draw() {
        toggle.checked = wispState.on;
        choice.value = wispState.server;
        choice.disabled = !wispState.on;
        customRow.hidden = wispState.server !== 'custom';
        input.disabled = !wispState.on;
        if (document.activeElement !== input) input.value = wispState.custom;
        const bad = wispState.on && wispState.server === 'custom' && !wispUrl(wispState.custom);
        status.classList.toggle('is-error', bad);
        status.textContent = !wispState.on ? say('wisp.status.off', 'Off. Games start without Wispcraft.')
            : bad ? say('wisp.status.badCustom', 'Type a wss:// address for your Wisp server. Until then, games start without Wispcraft.')
                : say('wisp.status.on', 'On. Takes effect the next time you start a game.');
    }
    toggle.addEventListener('change', () => {
        wispState.on = toggle.checked;
        save();
        draw();
    });
    choice.addEventListener('change', () => {
        wispState.server = choice.value === 'custom' ? 'custom' : 'default';
        save();
        draw();
        if (wispState.server === 'custom') input.focus();
    });
    input.addEventListener('input', () => {
        wispState.custom = input.value.trim().slice(0, 200);
        save();
        draw();
    });
    draw();
})();
