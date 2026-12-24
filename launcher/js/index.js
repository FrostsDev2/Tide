// Storage that survives private mode / blocked site data
const storage = (() => {
    try {
        const test = '__xlauncher__';
        localStorage.setItem(test, test);
        localStorage.removeItem(test);
        return localStorage;
    } catch (error) {
        return { getItem: () => null, setItem: () => {}, removeItem: () => {} };
    }
})();

// Built-in list: names, authors and categories of the clients we host. What's playable, and where,
// comes from clients.json under PLAY_BASE (see config.js). Until it loads, or if it can't, every
// entry shows "Coming soon". Ids match clients.yaml in the clients repo. No links to other sites.
// Each entry is a main version with its own place in the sidebar, keyed by its version line ("1.12").
// A client marked `major` in clients.json adds a new one with no change here.
const GRASS = './assets/block.png';
// Version lines with a picture of their own (the Play page's background, icons, the title)
const HERO_LINES = ['26', '1.21', '1.20', '1.19', '1.18', '1.17', '1.16', '1.15', '1.14', '1.13', '1.12', '1.11', '1.10', '1.9', '1.8', '1.5'];
// The Classic look (on both sites, picked in Appearance; New Look is the default since 2026-12-08): real game
// art per line in assets/test-look/. Lists of which files exist, so nothing asks for one that isn't there.
const CLASSIC_PANO_LINES = ['1.5', '1.8', '1.9', '1.10', '1.11', '1.12', '1.13', '1.14', '1.15', '1.16', '1.17', '1.18', '1.19', '1.20', '1.21', '26', 'other'];
const CLASSIC_ICON_LINES = ['1.5', '1.8', '1.9', '1.10', '1.11', '1.12', '1.13', '1.14', '1.15', '1.16', '1.17', '1.18', '1.19', '1.20', '1.21', '26', 'other', 'minor'];
// Classic: EAGLERCRAFT as each era's real logo, built in Blockbench (claude-handoff/logo-blockbench/), with that
// version's real JAVA EDITION subtitle from 1.12 on. [width, height, file]: versions that share a logo share one file
// (logo-<file>.png), so switching between them asks for nothing new
const CLASSIC_LOGOS = { '1.5': [1348, 176, '1.5'], '1.8': [1348, 176, '1.5'], '1.9': [1348, 176, '1.5'], '1.10': [1348, 176, '1.5'], '1.11': [1348, 176, '1.5'], '1.12': [1348, 204, '1.12'], '1.13': [1348, 204, '1.12'], '1.14': [1348, 204, '1.12'], '1.15': [1348, 204, '1.12'], '1.16': [1356, 208, '1.16'], '1.17': [1356, 208, '1.16'], '1.18': [1356, 208, '1.16'], '1.19': [1356, 208, '1.16'], '1.20': [1258, 203, '1.20'], '1.21': [1258, 203, '1.20'], '26': [1258, 203, '1.20'] };
// Safer per-version icons, assets/blocks/block-<line>.png: lines are added here once their files exist
const SAFE_ICON_LINES = ['1.5', '1.8', '1.9', '1.10', '1.11', '1.12', '1.13', '1.14', '1.15', '1.16', '1.17', '1.18', '1.19',
    '1.20', '1.21', '26', 'minor'];   // assets/blocks/ (our own art, claude-handoff/blocks-render.py)
const heroName = (line) => (HERO_LINES.includes(line) ? line : 'other');
// Classic art is looked up per line too: the line's own file, else 'other''s
const classicName = (list, line) => (list.includes(line) ? line : list.includes('other') ? 'other' : null);
// The icon for a version line ('1.12', '26', 'minor'; Safer: anything without its own counts as the grass block)
function lineIcon(line) {
    const classicIcon = lookClassic() && classicName(CLASSIC_ICON_LINES, line);
    if (classicIcon) return './assets/test-look/icon-' + classicIcon + '.png';
    if (SAFE_ICON_LINES.includes(line)) return './assets/blocks/block-' + line + '.png';
    return GRASS;
}
// A client's icon: its own catalog icon when it has one, else its version line's
function gameIcon(game) {
    return game.icon && game.icon !== GRASS ? game.icon : lineIcon(lineOf(String(game.version || '')));
}
const launcherGames = {
    '26': {
        title: 'Eaglercraft 26',
        games: [{ id: 'eaglercraft-26.3', title: 'Vanilla 26.3', version: '26.3', author: 'Eaglercraft project', category: 'vanilla' },
            { id: 'eaglercraft-26.2', title: 'Vanilla 26.2', version: '26.2', author: 'o_xer', category: 'vanilla' },
            { id: 'eaglercraft-26.1.2', title: 'Vanilla 26.1.2', version: '26.1.2', category: 'vanilla' }]
    },
    '1.21': {
        title: 'Eaglercraft 1.21',
        games: [{ id: 'eaglercraft-1.21.11', title: 'Vanilla (beta)', version: '1.21.11', author: 'syntaxsavy12', category: 'vanilla' }]
    },
    '1.20': {
        title: 'Eaglercraft 1.20',
        games: [{ id: 'eymen-1.20.6', title: 'Vanilla (pre-release)', version: '1.20.6', author: 'eymenwsmc', category: 'vanilla' },
            { id: 'eaglercraft-1.20.4', title: 'Vanilla 1.20.4', version: '1.20.4', category: 'vanilla' }]
    },
    // Main versions with no client yet (clients.yaml coming_soon): always "Coming soon" until one exists
    '1.19': { title: 'Eaglercraft 1.19', games: [{ id: 'eaglercraft-1.19.4', title: 'Vanilla', version: '1.19.4', category: 'vanilla' }] },
    '1.18': { title: 'Eaglercraft 1.18', games: [{ id: 'eaglercraft-1.18.2', title: 'Vanilla', version: '1.18.2', category: 'vanilla' }] },
    '1.17': { title: 'Eaglercraft 1.17', games: [{ id: 'eaglercraft-1.17.1', title: 'Vanilla', version: '1.17.1', category: 'vanilla' }] },
    '1.16': { title: 'Eaglercraft 1.16', games: [{ id: 'eaglercraft-1.16.5', title: 'Vanilla', version: '1.16.5', category: 'vanilla' }] },
    '1.15': { title: 'Eaglercraft 1.15', games: [{ id: 'eaglercraft-1.15.2', title: 'Vanilla', version: '1.15.2', category: 'vanilla' }] },
    '1.13': { title: 'Eaglercraft 1.13', games: [{ id: 'eaglercraft-1.13.2', title: 'Vanilla', version: '1.13.2', category: 'vanilla' }] },
    '1.11': { title: 'Eaglercraft 1.11', games: [{ id: 'eaglercraft-1.11.2', title: 'Vanilla', version: '1.11.2', category: 'vanilla' }] },
    '1.10': { title: 'Eaglercraft 1.10', games: [{ id: 'eaglercraft-1.10.2', title: 'Vanilla', version: '1.10.2', category: 'vanilla' }] },
    '1.9': { title: 'Eaglercraft 1.9', games: [{ id: 'eaglercraft-1.9.4', title: 'Vanilla', version: '1.9.4', category: 'vanilla' }] },
    '1.14': {
        title: 'Eaglercraft 1.14',
        games: [{ id: 'eymen-1.14.4', title: 'Vanilla', version: '1.14.4', author: 'eymenwsmc', category: 'vanilla' }]
    },
    '1.12': {
        title: 'Eaglercraft 1.12',
        games: [
            { id: 'eaglercraft-1.12', title: 'Vanilla', version: '1.12.2', author: 'PeytonPlayz585', category: 'vanilla' },
            { id: 'tuff-client', title: 'TuffClient', version: '1.12.2', author: 'TuffNetwork', category: 'pvp' },
            { id: 'crystal-client-1.12', title: 'Crystal Client', version: '1.12.2', author: 'Emusf135', category: 'pvp' },
            { id: 'legend-client', title: 'Legend Client', version: '1.12.2', author: 'jamie666real', category: 'pvp' },
            { id: 'eaglermodpack-1.12', title: 'Eaglermodpack', version: '1.12.2', author: 'radmanplays', category: 'modded' },
            { id: 'eaglercreate-beta', title: 'EaglerCreate (beta)', version: '1.12.2', author: 'radmanplays', category: 'modded' }
        ]
    },
    '1.8': {
        title: 'Eaglercraft 1.8',
        games: [
            { id: 'eaglercraftx-1.8', title: 'Vanilla', version: '1.8.8', author: 'lax1dude', category: 'vanilla' },
            { id: 'resent', title: 'Resent Client', version: '1.8.8', author: 'Resent Client Team', category: 'pvp' },
            { id: 'shadow-client', title: 'Shadow Client', version: '1.8.8', author: 'PeytonPlayz595', category: 'pvp' },
            { id: 'astra-client', title: 'Astra Client', version: '1.8.8', author: 'AstraClientOrg', category: 'pvp' },
            { id: 'prism-client', title: 'Prism Client', version: '1.8.8', category: 'pvp' },
            { id: 'eaglerx-client', title: 'EaglerX Client', version: '1.8.8', author: 'catfoolyou', category: 'other' },
            { id: 'eaglerforge', title: 'EaglerForge', version: '1.8.8', author: 'eaglerforge', category: 'modded' },
            { id: 'eaglerforge-u48', title: 'EaglerForge Injector (u48)', version: '1.8.8', category: 'modded' },
            { id: 'starlike', title: 'Starlike Client', version: '1.8.8', author: 'zumbiepig and SpeedSlicer', category: 'modded' },
            { id: 'eaglymc', title: 'EaglyMC', version: '1.8.8', category: 'modded' },
            { id: 'eclipse-client', title: 'Eclipse Client (1.19 items)', version: '1.8.8 base', author: 'ShadowNetworkDevs', category: 'feature-port' }
        ]
    },
    '1.5': {
        title: 'Eaglercraft 1.5',
        games: [
            { id: 'eaglercraft-1.5.2', title: 'Vanilla', version: '1.5.2', author: 'lax1dude', category: 'vanilla' },
            { id: 'precision-beta-2', title: 'Precision Beta 2', version: '1.5.2', category: 'pvp' },
            { id: 'precision-beta', title: 'Precision Beta', version: '1.5.2', category: 'pvp' }
        ]
    }
};
Object.values(launcherGames).forEach((launcher) => launcher.games.forEach((game) => { game.icon = GRASS; }));

// Minor Versions page: every other version. Which of these can be played, and any others, come from
// clients.json; the rest stay as "Coming soon".
const minorGames = [
    { id: 'eagler-versions-1.7.10', title: 'Eaglercraft 1.7.10', version: '1.7.10', author: 'Eagler-Versions' },
    { id: 'eaglercraft-1.6.4', title: 'Eaglercraft 1.6.4', version: '1.6.4', author: 'catfoolyou' },
    { id: 'eymen-1.4.7-optifine', title: 'Eaglercraft 1.4.7 with OptiFine', version: '1.4.7', author: 'eymenwsmc' },
    { id: 'eaglerports-1.2.5', title: 'Release 1.2.5', version: '1.2.5', author: 'EaglerPorts' },
    { id: 'eaglerports-b1.8.1', title: 'Beta 1.8.1', version: 'b1.8.1', author: 'EaglerPorts' },
    { id: 'beta-1.7.3', title: 'Beta 1.7.3', version: 'b1.7.3', author: 'PeytonPlayz595' },
    { id: 'eymen-b1.6.4', title: 'Beta 1.6.4', version: 'b1.6.4', author: 'eymenwsmc' },
    { id: 'eaglerports-b1.6-tb3', title: 'Beta 1.6 Test Build 3', version: 'b1.6-tb3', author: 'EaglerPorts' },
    { id: 'eymen-b1.5_01', title: 'Beta 1.5_01', version: 'b1.5_01', author: 'eymenwsmc' },
    { id: 'eaglerports-b1.3_01', title: 'Beta 1.3_01', version: 'b1.3_01', author: 'EaglerPorts' },
    { id: 'beta-1.3', title: 'Beta 1.3', version: 'b1.3', author: 'lax1dude' },
    { id: 'peyton-b1.1_02', title: 'Beta 1.1_02', version: 'b1.1_02', author: 'PeytonPlayz595' },
    { id: 'alpha-1.2.6', title: 'Alpha 1.2.6', version: 'a1.2.6', author: 'EaglerPorts' },
    { id: 'eaglerports-a1.0.16', title: 'Alpha 1.0.16_02', version: 'a1.0.16', author: 'EaglerPorts' },
    { id: 'eymen-a1.0.6_03', title: 'Alpha 1.0.6_03', version: 'a1.0.6_03', author: 'eymenwsmc' },
    { id: 'infdev-20100630', title: 'Infdev 20100630', version: 'infdev', author: 'PeytonPlayz595' },
    { id: 'eaglerports-indev', title: 'Indev 20100223', version: 'indev', author: 'EaglerPorts' },
    { id: 'radman-classic-0.30', title: 'Classic 0.30', version: 'c0.30', author: 'radmanplays' },
    { id: 'radman-classic-0.0.21a', title: 'Classic 0.0.21a', version: 'c0.0.21a', author: 'radmanplays' },
    { id: 'rd-132211', title: 'rd-132211', version: 'rd-132211', author: 'radmanplays' }
];
minorGames.forEach((game) => { game.icon = GRASS; game.category = 'vanilla'; });

const dropdown = document.getElementById('dropdn');
const dropdownSelector = document.getElementById('dropdownSelector');
const toast = document.getElementById('toast');
// Before every version had its own entry the three there were had fixed names: carry those over
const DEFAULT_LAUNCHER = '1.12';
// The version a section selects until the player picks another one
const DEFAULT_GAME = { '26': 'eaglercraft-26.3' };
const OLD_LAUNCHERS = { assisted: '1.12', modded: '1.8', base: '1.5', '26.3': '26', '26.2': '26' };
Object.entries(OLD_LAUNCHERS).forEach(([old, line]) => {
    const saved = storage.getItem('selected-' + old);
    if (saved && !storage.getItem('selected-' + line)) storage.setItem('selected-' + line, saved);
    storage.removeItem('selected-' + old);
});
let activeLauncher = DEFAULT_LAUNCHER;
let waitingForLauncher = null;     // the last one used, when it only exists once clients.json or site.json has loaded
let sectionChosen = Boolean(storage.getItem('launcher'));   // false on a first visit, until the player picks a section
let landedHere = false;            // on the default page and not picked by the player: not remembered as their section

// Not built yet: one "Coming soon!" toast, worded the same everywhere
let toastTimer;
function comingSoon(text) {
    showToast(text, say('toast.soon', 'Coming soon!'), 'clock');
}
function errorNA(feature) {
    comingSoon(say('toast.featureSoon', '{feature} is on the way. Check back soon!', { feature: feature.charAt(0).toUpperCase() + feature.slice(1) }));
}

// Launcher popup (styled like the launcher, not the browser's confirm box). Resolves with
// {value, checked}: the pressed button's value, and whether "Don't show this again" was ticked.
// While it's open everything else on the page is inert (no Tab, click or screen reader can reach it, so focus
// stays in the popup), and when it closes focus goes back to whatever opened it (WCAG 2.4.3, research H4).
let dialogDone = null;
function dialogInert(on) {
    const dialog = document.getElementById('dialog');
    Array.from(document.body.children).forEach((element) => {
        if (element === dialog || element.tagName === 'SCRIPT') return;
        if (on && !element.inert) {
            element.inert = true;
            element.dataset.dialogInert = '1';
        } else if (!on && element.dataset.dialogInert) {
            element.inert = false;
            delete element.dataset.dialogInert;
        }
    });
}
// body: an optional element shown under the text (built with the DOM only, e.g. a game's credits)
function showDialog({ title, text, buttons, checkbox = false, body = null }) {
    if (dialogDone) dialogDone({ value: false, checked: false });
    const opener = document.activeElement;
    const dialog = document.getElementById('dialog');
    document.getElementById('dialogTitle').textContent = title;
    document.getElementById('dialogText').textContent = text || '';
    document.getElementById('dialogText').hidden = !text;
    const extra = document.getElementById('dialogBody');
    extra.replaceChildren(...(body ? [body] : []));
    extra.hidden = !body;
    document.getElementById('dialogCheckRow').hidden = !checkbox;
    document.getElementById('dialogCheck').checked = false;
    const box = document.getElementById('dialogButtons');
    box.replaceChildren();
    return new Promise((resolve) => {
        dialogDone = (result) => {
            dialogDone = null;
            dialog.hidden = true;
            dialogInert(false);
            if (opener && opener !== document.body && opener.isConnected && typeof opener.focus === 'function') opener.focus();
            resolve(result);
        };
        buttons.forEach((button) => {
            const element = document.createElement('button');
            element.type = 'button';
            element.className = button.primary ? 'smallPlayButton' : 'textButton';
            element.textContent = button.label;
            element.addEventListener('click', () => dialogDone({ value: button.value, checked: document.getElementById('dialogCheck').checked }));
            box.appendChild(element);
        });
        dialog.hidden = false;
        dialogInert(true);
        box.lastElementChild.focus();
    });
}
document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !dialogDone) return;
    dialogDone({ value: false, checked: false });
    event.preventDefault();     // only the popup closes (the profile editor under the wardrobe stays open)
});

// A toast card like the game's advancement pop-ups. icon: 'clock' (coming soon), 'check' or 'alert'.
function showToast(text, title = say('toast.sorry', 'Sorry!'), icon = /^(copied|layout reset)/i.test(title) ? 'check' : 'alert') {
    clearTimeout(toastTimer);
    document.getElementById('toastIcon').dataset.icon = icon;
    toast.dataset.kind = icon;
    toast.hidden = false;
    // role=status: screen readers read the new title and text
    document.getElementById('toastTitle').textContent = title;
    document.getElementById('toastText').textContent = text;
    toast.classList.remove('is-leaving');
    // Restart the drop-in animation when clicked repeatedly
    void toast.offsetWidth;
    toast.classList.add('is-visible');
    toastTimer = setTimeout(() => {
        toast.classList.add('is-leaving');
        toastTimer = setTimeout(() => {
            toast.hidden = true;
            toast.classList.remove('is-visible', 'is-leaving');
        }, 200);
    }, Math.min(6000, 2500 + text.length * 40));
}

// Where clients are served. config.js sets PLAY_BASE (default /play/, the same domain as the
// launcher, so no domain is written anywhere); each host can ship its own config.js.
const XL_CONFIG = Object.assign({ PLAY_BASE: '/play/', CLIENTS_INDEX: 'clients/clients.json' }, window.XL_CONFIG || {});
// Which site this is (config.js SITE_ROLE, which the play Worker sets): 'testing', or 'main' (the default, and for anything else).
// Tester things and the testing wording only ever show on 'testing'.
const SITE_ROLE = XL_CONFIG.SITE_ROLE === 'testing' ? 'testing' : 'main';
// The Classic look is on: only when the player picked it (xl-look "classic"; New Look is the default since Preston's
// 2026-12-08 call) and config.js TEST_LOOK is on. The head script in index.html puts the class on <html> before the page draws.
function lookClassic() {
    return true;
}
const PLAY_BASE = XL_CONFIG.PLAY_BASE.endsWith('/') ? XL_CONFIG.PLAY_BASE : XL_CONFIG.PLAY_BASE + '/';
// Phase 2 (claude-handoff/PLAY-HOST-SETUP.md): games on their own address, opened top-level (config PLAY_ORIGIN, an https
// origin). Empty (default): games open in this page's frame, as before. clients.json, site.json and beats stay here.
const PLAY_ORIGIN = (() => {
    const raw = String(XL_CONFIG.PLAY_ORIGIN || '').replace(/\/$/, '');
    try {
        const url = new URL(raw);
        return url.protocol === 'https:' && url.origin === raw ? url.origin : '';
    } catch (error) {
        return '';
    }
})();
// The parent domain the launcher and the play host share, for the privacy cookie "xl-priv" (writePrivCookie). Empty: none.
const PRIV_COOKIE_DOMAIN = /^[a-z0-9](?:[a-z0-9.-]{0,251}[a-z0-9])?$/.test(String(XL_CONFIG.PRIV_COOKIE_DOMAIN || '')) ? String(XL_CONFIG.PRIV_COOKIE_DOMAIN) : '';

// The privacy choices for games on the play host, which can't read this page's storage (RESEARCH-REPORT-2 J6): "xl-priv" on
// the parent domain says ga1 (Google Analytics allowed: this page loads it itself, consent given where it's asked) or ga0
// (not), and st0 (no usage stats). ga1 is the only "on" (2026-11-30: without it GA4 never ran on the play host, whose own
// storage never has "xl-ga"); ga0 or a "ga: 0" in the link always wins. No personal data.
function writePrivCookie() {
    if (!PRIV_COOKIE_DOMAIN) return;
    const parts = [storage.getItem('xl-ga') === 'on' ? 'ga1' : 'ga0'];
    if (storage.getItem('xl-stats') === 'off' || navigator.globalPrivacyControl === true) parts.push('st0');
    document.cookie = 'xl-priv=' + parts.join('.') + '; Domain=' + PRIV_COOKIE_DOMAIN + '; Path=/; Secure; SameSite=Lax; Max-Age=31536000';
}

// Can this browser run the WebAssembly (WASM-GC) builds? They need JSPI (the new API), WasmGC and
// exceptions, so each is checked for itself rather than guessed from the browser's name.
const WASM_CAPABLE = (() => {
    try {
        if (typeof WebAssembly !== 'object' || typeof WebAssembly.validate !== 'function') return false;
        if (typeof WebAssembly.Suspending !== 'function' || typeof WebAssembly.promising !== 'function') return false;
        // A module with one struct type (WasmGC)
        const gc = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 95, 1, 120, 0]);
        // A module with one tag and a function that catches it (exceptions, the try/catch form the games use)
        const eh = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 4, 1, 96, 0, 0, 3, 2, 1, 0, 13, 3, 1, 0, 0,
            10, 9, 1, 7, 0, 6, 64, 7, 0, 11, 11]);
        return WebAssembly.validate(gc) && WebAssembly.validate(eh);
    } catch (error) {
        return false;
    }
})();
// iPhone and iPad (an iPad can say it's a Mac, but a Mac has no touch screen): JS until WASM is tested there
const IS_IOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
// Which of the admin panel's browser words this one answers to: its system (ios, android) and its browser
// (chrome, edge, firefox, safari), or "other". Every iOS browser is Safari underneath, so it's only "ios".
function browserFamilies() {
    const agent = navigator.userAgent;
    if (IS_IOS) return ['ios'];
    const list = /Android/.test(agent) ? ['android'] : [];
    if (/Edg(e|A)?\//.test(agent)) list.push('edge');
    else if (/OPR\/|SamsungBrowser\//.test(agent)) list.push('other');
    else if (/Firefox\//.test(agent)) list.push('firefox');
    else if (/Chrome\/|Chromium\//.test(agent)) list.push('chrome');
    else if (/Safari\//.test(agent)) list.push('safari');
    else list.push('other');
    return list;
}
const WASM_FAMILIES = ['chrome', 'edge', 'firefox', 'safari', 'ios', 'android', 'other'];
// Server-side kill switches: clients.json {default: false} or {block: ["safari", ...]} (words in the browser's
// name), and site.json status.wasm_block (browser families from the admin panel)
let wasmPolicy = { default: true, block: [] };
let siteStatus = null;              // site.json status (kill switch), set by loadSite
function wasmBlockedHere() {
    const families = (siteStatus && Array.isArray(siteStatus.wasm_block) ? siteStatus.wasm_block : []).filter((f) => WASM_FAMILIES.includes(f));
    if (browserFamilies().some((f) => families.includes(f))) return true;
    const agent = navigator.userAgent.toLowerCase();
    return (wasmPolicy.block || []).some((word) => agent.includes(String(word).toLowerCase()));
}
function wasmByDefault() {
    return WASM_CAPABLE && !IS_IOS && wasmPolicy.default !== false && !wasmBlockedHere();
}

// Which build a client starts: the player's choice for that client, else Settings (Auto by default).
// A player who picks WASM gets it, even where the checks say it won't run.
function buildFor(game) {
    const builds = game.variants || {};
    const choice = storage.getItem('xl-build-' + game.id) || settings.build;
    if (choice === 'wasm' && builds.wasm) return 'wasm';
    if (choice === 'js' && builds.js) return 'js';
    if (builds.wasm && wasmByDefault()) return 'wasm';
    if (builds.js) return 'js';
    return builds.wasm ? 'wasm' : null;    // WASM-only client: the game itself explains if it can't run
}

function gameLink(game) {
    const build = buildFor(game);
    return build ? PLAY_BASE + game.variants[build] : null;
}

// Launcher profiles: each saved profile is a username + skin clients start with.
// Play opens the client as <link>#xl=<base64url JSON>; the client's boot script (added to every
// build by the clients repo) reads it, so the game skips Edit Profile and goes straight to the title.
const PROFILES_KEY = 'xl-profiles';
const OLD_PROFILE_KEY = 'xl-profile';   // single profile, before the profile manager
const MAX_PROFILES = 8;

function readProfile(saved) {
    saved = saved || {};
    const result = { id: typeof saved.id === 'string' ? saved.id : newProfileId(), name: cleanName(String(saved.name || '')),
        skin: 0, custom: null, javaSkin: saved.javaSkin === true, java: null };
    if (saved.custom && typeof saved.custom.argb === 'string' && typeof saved.custom.face === 'string') {
        result.custom = { argb: saved.custom.argb, face: saved.custom.face, model: saved.custom.model === 1 ? 1 : 0 };
    }
    result.skin = saved.skin === 'custom' && result.custom ? 'custom'
        : Number.isInteger(saved.skin) && saved.skin >= 0 && saved.skin <= 18 ? saved.skin : 0;
    if (saved.java && typeof saved.java.name === 'string' && typeof saved.java.argb === 'string' && typeof saved.java.face === 'string') {
        result.java = { name: saved.java.name, argb: saved.java.argb, face: saved.java.face, model: saved.java.model === 1 ? 1 : 0 };
    }
    return result;
}

function newProfileId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

const profiles = { enabled: true, active: '', list: [] };
try {
    const saved = JSON.parse(storage.getItem(PROFILES_KEY));
    if (saved && Array.isArray(saved.list)) {
        profiles.enabled = saved.enabled !== false;
        profiles.list = saved.list.slice(0, MAX_PROFILES).map(readProfile);
        profiles.active = saved.active;
    } else {
        const old = JSON.parse(storage.getItem(OLD_PROFILE_KEY));
        if (old) {
            profiles.enabled = old.enabled !== false;
            profiles.list = [readProfile(old)];
        }
    }
} catch (error) {
    storage.removeItem(PROFILES_KEY);
}
if (!profiles.list.length) profiles.list.push(readProfile());
// The profile being used and edited
let profile = profiles.list.find((item) => item.id === profiles.active) || profiles.list[0];
profiles.active = profile.id;

function cleanName(name) {
    return name.replace(/[^A-Za-z0-9_]/g, '').slice(0, 16);
}

function saveProfile() {
    try {
        storage.setItem(PROFILES_KEY, JSON.stringify(profiles));
        storage.removeItem(OLD_PROFILE_KEY);
    } catch (error) {
        showToast(say('profile.cantSave', "Couldn't save your profiles in this browser. They work until you close the page."));
    }
}

// The skin pulled from the Java account, when it's switched on and matches the current name
function javaSkin(p = profile) {
    const java = p.java;
    return p.javaSkin && java && java.name.toLowerCase() === p.name.toLowerCase() ? java : null;
}

// Custom shortcuts are a testing-site feature (Preston, 2026-12-07): a game started from the main site gets none, so it
// keeps its defaults (Alt+M, Alt+H) and drops a copy kept from before (xl-keys-game, runtime GAME_KEYS)
function gameKeysField() {
    if (SITE_ROLE !== 'testing') return '';
    try { return typeof keysLink === 'function' ? keysLink(JSON.parse(storage.getItem('xl-keys'))) : ''; } catch (error) { return ''; }
}
// The tab disguise (testing site only, js/brand.js): {t, i} while it's on, for a game's own tab
function gameCloakField() {
    return SITE_ROLE === 'testing' && window.XL_BRAND && XL_BRAND.cloak ? XL_BRAND.cloak() : null;
}
// JSON for a #xl= link in plain ASCII (a disguise title can have any letter; btoa takes only Latin-1), still read as the same JSON
const linkJson = (payload) => JSON.stringify(payload).replace(/[\u007f-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'));
function profileHash(extra = {}) {
    const payload = { v: 1, ...extra };
    if (profiles.enabled && profile.name) {
        const java = javaSkin();
        payload.name = profile.name;
        payload.skin = java ? { argb: java.argb, model: java.model }
            : profile.skin === 'custom' ? { argb: profile.custom.argb, model: profile.custom.model }
            : { preset: profile.skin };
    }
    // Off switches only (the runtime ignores anything but 0, so a link can never turn tracking on)
    if (storage.getItem('xl-ga') !== 'on') payload.ga = 0;
    if (storage.getItem('xl-stats') === 'off') payload.st = 0;
    // The player's game shortcuts (js/look.js keysLink), only when changed: a game on the game site or in its own tab
    // can't read xl-keys
    const keys = gameKeysField();
    if (keys) payload.k = keys;
    const cloak = gameCloakField();
    if (cloak) payload.cl = cloak;
    if (Object.keys(payload).length === 1) return '';
    return '#xl=' + btoa(linkJson(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Graphics presets (research K5): Low, Medium, High, or the player's own settings from before the first preset
// ("reset"), picked in Settings. Kept as {p, id} in xl-gfx with a new random id for each pick. The runtime applies
// a pick once per client and remembers its id, so a reload or a later Play changes nothing and what the player sets
// in the game stays. "Don't change" (the default) sends nothing.
const GFX_KEY = 'xl-gfx';
const GFX_CHOICES = ['low', 'medium', 'high', 'reset'];
function readGfxPick() {
    try {
        const saved = JSON.parse(storage.getItem(GFX_KEY));
        if (saved && GFX_CHOICES.includes(saved.p) && /^[A-Za-z0-9]{6,24}$/.test(saved.id)) return { p: saved.p, id: saved.id };
    } catch (error) {
        // Unreadable: no preset
    }
    return null;
}
let gfxPick = readGfxPick();

// Every playable client is one of ours (from clients.json), so it has the launcher runtime that
// reads #xl=: the profile, and for WASM builds the JS build to fall back to.
function playLink(game) {
    const link = gameLink(game);
    if (!link) return null;
    const extra = buildFor(game) === 'wasm' && game.variants.js ? { alt: PLAY_BASE + game.variants.js } : {};
    // A graphics preset the player picked in Settings, for clients whose settings the runtime can write
    if (gfxPick && game.features && game.features.graphics) extra.gfx = gfxPick;
    if (settings.keepAlive === true) extra.ka = 1;       // Settings: keep running in other tabs (opt-in)
    const wisp = typeof wispField === 'function' ? wispField(game) : null;    // Settings: Java servers (js/wisp.js, opt-in)
    if (wisp) extra.w = wisp;
    const hash = profileHash(extra);
    // ?xl=1: "this link had a #xl=". If a sign-in on the way drops the fragment, the runtime sends the tab back here.
    return hash ? link + '?xl=1' + hash : link;
}

// Fast start for the big client pages (2026-12-22): a 55-86 MB page takes about twice as long from our own
// host as from rawcdn.githack.com (Cloudflare's network, the same files from this repo). fast-client.html
// loads that copy and writes it into the normal client address, so the game stays on this domain with the
// same saves and profile; if the copy fails it opens our own file. Links, copies and ?play= stay the normal
// client path. 1.21.11 is not here: its page is 3 KB and its 44 MB assets.epw does not cache on githack.
const FAST_CLIENTS = [
    'clients/eaglercraft-26.4/wasm/20261222-58b33dc4d0/index.html',
    'clients/eaglercraft-26.3/wasm/20261121-9973b3e2d8/index.html',
    'clients/eaglercraft-26.2/wasm/20261201-2d435160a7/index.html',
    'clients/26.3-jm/wasm/20261221-jm/index.html',
    'clients/eymen-1.20.6/wasm/20261121-c3baf738fb/index.html',
    'clients/eaglercraft-1.0/wasm/20261222-11e3f1c776/index.html',
    'clients/eaglercraft-1.2.3/wasm/20261222-0f4c6abe78/index.html',
    'clients/eaglerports-1.2.5/wasm/20261222-9ee87b9b51/index.html',
    'clients/eaglercraft-1.3.2/wasm/20261222-89efbca34e/index.html',
    'clients/eaglercraft-1.4.7/wasm/20261222-ea7c9254bb/index.html',
    'clients/eagler-versions-1.7.10/wasm/20261222-345a925083/index.html',
    'clients/eaglercraftx-1.8/wasm/20261222-aaf80ea3fe/index.html',
    'clients/eaglercraft-1.9.4/wasm/20261222-80b8b674a9/index.html',
    'clients/eaglercraft-1.12/wasm/20261222-6c4bd6610c/index.html',
    'clients/eaglercraft-1.13.2/wasm/20261222-86483a4697/index.html',
    'clients/eymen-1.14.4/wasm/20261222-ce8f16c3ce/index.html',
    'clients/eaglercraft-1.15.2/wasm/20261222-2dcf323279/index.html',
    'clients/eaglercraft-1.16.5/wasm/20261222-bbb5e36122/index.html',
    'clients/eaglercraft-1.19.4/wasm/20261222-3500bea07f/index.html',
    'clients/eaglercraft-26.1.2/wasm/20261222-845f1e5e7e/index.html',
    'clients/chromium-client/wasm/20261222-f7e096cca5/index.html',
    'clients/dylan-client/wasm/20261222-386b298587/index.html'
];
function fastClientLink(link) {
    if (!link || !/^https?:$/.test(location.protocol)) return link;      // file://: the local file is already fast
    let path = link, search = '', hash = '';
    const hi = link.indexOf('#');
    if (hi >= 0) { hash = link.slice(hi); path = link.slice(0, hi); }
    const qi = path.indexOf('?');
    if (qi >= 0) { search = path.slice(qi + 1); path = path.slice(0, qi); }
    const client = FAST_CLIENTS.find((p) => path === PLAY_BASE + p);
    if (!client) return link;
    return 'fast-client.html?c=' + encodeURIComponent(client) + (search ? '&' + search : '') + hash;
}

// "1.8.8 · Modded", "1.8.8 · WASM", "1.12.2 · Coming soon"
const CATEGORY_LABELS = { modded: 'Modded', 'feature-port': 'Feature port' };
// A version as players read it: catalog versions like "pe-0.7.2" (Pocket Edition) say so in words
const shownVersion = (version) => (/^pe-\d/i.test(String(version || '')) ? say('version.pe', 'Pocket Edition {v}').replace('{v}', String(version).slice(3)) : version);
function versionLine(game, author = '') {
    const build = buildFor(game);
    const both = game.variants && game.variants.js && game.variants.wasm;
    const category = CATEGORY_LABELS[game.category] ? say('category.' + game.category, CATEGORY_LABELS[game.category]) : '';
    return [shownVersion(game.version), author, category, both ? build.toUpperCase() : '',
        gameLink(game) ? '' : say('settings.comingSoon', 'Coming soon')].filter(Boolean).join(' · ');
}

// Play buttons are real <button>s (research H4): playClicked works out the link when pressed, so it's always current
function setPlayLink(element, game) {
    const link = playLink(game);
    if (link) {
        element.removeAttribute('aria-disabled');
        element.textContent = say('play.button', 'Play');
    } else {
        // A locked stone button: still focusable (aria-disabled, not disabled), and pressing it says it's coming soon
        element.setAttribute('aria-disabled', 'true');
        const icon = document.createElement('span');
        icon.className = 'pixelIcon';
        icon.dataset.icon = 'clock';
        icon.setAttribute('aria-hidden', 'true');
        element.replaceChildren(icon, say('settings.comingSoon', 'Coming soon'));
    }
    // Straight to grey when it locks: no green flash from the colour transition
    const locking = !link && !element.classList.contains('is-disabled');
    if (locking) element.style.transition = 'none';
    element.classList.toggle('is-disabled', !link);
    if (locking) {
        void element.offsetWidth;
        element.style.removeProperty('transition');
    }
}

// Preset skins show the matching default head; Herobrine has his own
function headSrc(p = profile) {
    if (javaSkin(p)) return javaSkin(p).face;
    if (p.skin === 'custom') return p.custom.face;
    const head = p.skin === 18 ? 'MHF_Herobrine' : p.skin % 2 ? 'MHF_Alex' : 'MHF_Steve';
    return `https://mc-heads.net/avatar/${head}/64`;
}

const playerChip = document.getElementById('playerChip');
const profilePopover = document.getElementById('profilePopover');
const profileName = document.getElementById('profileName');
const profileSkin = document.getElementById('profileSkin');

// Saved profiles: one head per profile, plus "+" to add another
function renderProfileList() {
    const list = document.getElementById('profileList');
    list.replaceChildren();
    profiles.list.forEach((item) => {
        const tab = document.createElement('button');
        tab.type = 'button';
        tab.className = 'profileTab';
        tab.setAttribute('aria-pressed', String(item === profile));
        tab.title = item.name || say('home.newProfile', 'New profile');
        const head = document.createElement('img');
        head.className = 'pixelated';
        head.src = headSrc(item);
        head.alt = '';
        const name = document.createElement('span');
        name.textContent = item.name || say('profile.new', 'New');
        tab.append(head, name);
        tab.addEventListener('click', () => switchProfile(item.id));
        list.appendChild(tab);
    });
    if (profiles.list.length < MAX_PROFILES) {
        const add = document.createElement('button');
        add.type = 'button';
        add.className = 'profileTab profileAdd';
        add.title = say('profile.addTitle', 'Add a profile');
        add.setAttribute('aria-label', add.title);
        const addIcon = document.createElement('span');
        addIcon.className = 'profileAddIcon';
        addIcon.setAttribute('aria-hidden', 'true');
        addIcon.textContent = '+';
        const addLabel = document.createElement('span');
        addLabel.textContent = say('profile.add', 'Add');
        add.append(addIcon, addLabel);
        add.addEventListener('click', addProfile);
        list.appendChild(add);
    }
    document.getElementById('profileDeleteRow').hidden = profiles.list.length < 2;
}

function switchProfile(id) {
    const next = profiles.list.find((item) => item.id === id);
    if (!next || next === profile) return;
    profile = next;
    profiles.active = id;
    profileName.value = profile.name;
    saveProfile();
    resetProfileHints();
    renderProfile();
    lookupJavaSkin();
}

function addProfile() {
    if (profiles.list.length >= MAX_PROFILES) return;
    const created = readProfile();
    profiles.list.push(created);
    switchProfile(created.id);
    profileName.focus();
}

function resetProfileHints() {
    const nameHint = document.getElementById('profileNameHint');
    nameHint.removeAttribute('data-i18n');
    nameHint.textContent = say('profile.nameHint', 'Letters, numbers and _ only, up to 16.');
    nameHint.classList.remove('is-error');
    const skinHint = document.getElementById('customSkinHint');
    skinHint.removeAttribute('data-i18n');
    skinHint.textContent = say('profile.skinHint', '64×64 or 64×32 PNG.');
    skinHint.classList.remove('is-error');
}

document.getElementById('profileDelete').addEventListener('click', async () => {
    if (profiles.list.length < 2) return;
    const choice = await showDialog({
        title: say('profile.deleteTitle', 'Delete profile?'),
        text: say('profile.deleteText', '"{name}" and its skin will be removed from this browser.', { name: profile.name || say('home.newProfile', 'New profile') }),
        buttons: [{ label: say('dialog.cancel', 'Cancel'), value: false }, { label: say('setups.delete', 'Delete'), value: true, primary: true }]
    });
    if (!choice.value) return;
    profiles.list = profiles.list.filter((item) => item !== profile);
    profile = profiles.list[0];
    profiles.active = profile.id;
    profileName.value = profile.name;
    saveProfile();
    resetProfileHints();
    renderProfile();
    lookupJavaSkin();
});

function renderProfile() {
    renderProfileList();
    const src = headSrc();
    document.getElementById('playerHead').src = src;
    document.getElementById('profilePreview').src = src;
    document.getElementById('playerName').removeAttribute('data-i18n');   // JS owns its text now
    document.getElementById('playerName').textContent = profile.name || say('home.noName', 'Set username');
    playerChip.classList.toggle('is-off', !profiles.enabled);
    document.getElementById('profileEnabled').checked = profiles.enabled;
    if (document.activeElement !== profileName) profileName.value = profile.name;
    profileSkin.value = String(profile.skin);
    document.getElementById('profileJavaSkin').checked = profile.javaSkin;
    document.getElementById('skinChoice').disabled = Boolean(javaSkin());
    document.getElementById('customSkinBox').hidden = profileSkin.value !== 'custom';
    if (profile.custom) {
        document.querySelector(`input[name="profileModel"][value="${profile.custom.model}"]`).checked = true;
    }
    if (currentGame) {
        setPlayLink(document.getElementById('playbutton'), currentGame);
        renderInstallations();
    }
    renderHomeProfile();
}

function setProfileOpen(open) {
    if (!open) closeWelcome();
    profilePopover.hidden = !open;
    playerChip.setAttribute('aria-expanded', String(open));
    if (open) {
        setDropdownOpen(false);
        profileName.focus();
    }
}

playerChip.addEventListener('click', () => setProfileOpen(profilePopover.hidden));

profileName.addEventListener('input', () => {
    const cleaned = cleanName(profileName.value);
    const hint = document.getElementById('profileNameHint');
    hint.removeAttribute('data-i18n');
    const changed = cleaned !== profileName.value;
    hint.textContent = changed && cleaned
        ? say('profile.nameUsed', 'Clients will use “{name}”. Letters, numbers and _ only, up to 16.', { name: cleaned })
        : say('profile.nameHint', 'Letters, numbers and _ only, up to 16.');
    hint.classList.toggle('is-error', changed);
    profile.name = cleaned;
    saveProfile();
    renderProfile();
    if (profile.javaSkin) lookupJavaSkinSoon();
});
profileName.addEventListener('blur', () => {
    profileName.value = profile.name;
    document.getElementById('profileNameHint').classList.remove('is-error');
});

profileSkin.addEventListener('change', () => {
    if (profileSkin.value === 'custom') {
        document.getElementById('customSkinBox').hidden = false;
        if (!profile.custom) return;  // waits for an upload
        profile.skin = 'custom';
    } else {
        profile.skin = Number(profileSkin.value);
    }
    saveProfile();
    renderProfile();
});

document.getElementById('profileEnabled').addEventListener('change', (event) => {
    profiles.enabled = event.target.checked;
    saveProfile();
    renderProfile();
});

document.querySelectorAll('input[name="profileModel"]').forEach((input) => {
    input.addEventListener('change', () => {
        if (!profile.custom) return;
        profile.custom.model = Number(input.value);
        saveProfile();
        renderProfile();
    });
});

document.getElementById('profileSkinFile').addEventListener('change', async (event) => {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    const hint = document.getElementById('customSkinHint');
    hint.removeAttribute('data-i18n');
    try {
        const skin = await readSkin(file);
        const model = Number(document.querySelector('input[name="profileModel"]:checked').value);
        profile.custom = { ...skin, model };
        profile.skin = 'custom';
        hint.textContent = `${file.name} · 64×64 PNG.`;
        hint.classList.remove('is-error');
        saveProfile();
        renderProfile();
        wardrobeNote(profile.custom, file.name.replace(/\.png$/i, ''), 'profile');
    } catch (error) {
        hint.textContent = error.message;
        hint.classList.add('is-error');
    }
});

// "Use the skin from this Java account": playerdb.co says whether the account exists and if its
// skin is slim; mc-heads.net serves the skin PNG. Both allow requests from any site.
let javaLookupTimer;
let javaLookupId = 0;
function lookupJavaSkinSoon() {
    clearTimeout(javaLookupTimer);
    javaLookupId++;  // drop any lookup still running for the old name
    const hint = document.getElementById('javaSkinHint');
    hint.hidden = !profile.name;
    hint.textContent = say('profile.lookingUp', 'Looking up {name}…', { name: profile.name });
    hint.classList.remove('is-error');
    javaLookupTimer = setTimeout(lookupJavaSkin, 500);
}

// A Java account's skin: {name, model, argb, face}, or null when there's no account by that name. Throws when a service
// can't be reached.
async function javaSkinFetch(name) {
    const response = await fetch(`https://playerdb.co/api/player/minecraft/${encodeURIComponent(name)}`);
    const data = await response.json();
    if (!data.success) return null;
    const player = data.data.player;
    const textures = (player.properties || []).find((property) => property.name === 'textures');
    const model = textures && /"model"\s*:\s*"slim"/.test(atob(textures.value)) ? 1 : 0;
    const png = await fetch(`https://mc-heads.net/skin/${encodeURIComponent(player.username)}`);
    if (!png.ok) throw new Error('HTTP ' + png.status);
    const skin = await readSkin(await png.blob());
    return { name: player.username, model, ...skin };
}
// A skin the player just put on a profile goes into the wardrobe's recently used ones (js/wardrobe.js)
function wardrobeNote(skin, name, src) {
    if (window.XL_WARDROBE) window.XL_WARDROBE.note(skin, name, src);
}
// Puts a skin on the profile being edited: {argb, face, model} or a preset number. The Java account's skin is switched off,
// or it would be used instead.
function profileUseSkin(skin) {
    if (typeof skin === 'number') {
        profile.skin = skin;
    } else {
        profile.custom = { argb: skin.argb, face: skin.face, model: skin.model === 1 ? 1 : 0 };
        profile.skin = 'custom';
    }
    profile.javaSkin = false;
    saveProfile();
    renderProfile();
    lookupJavaSkin();
}

async function lookupJavaSkin() {
    const hint = document.getElementById('javaSkinHint');
    const name = profile.name;
    const id = ++javaLookupId;
    const show = (text, error) => {
        hint.hidden = !text;
        hint.textContent = text;
        hint.classList.toggle('is-error', Boolean(error));
    };
    if (!profile.javaSkin) return show('');
    if (!name) return show(say('profile.javaEnter', 'Enter your Java username above.'));
    if (javaSkin()) return show(say('profile.javaUsing', "Using {name}'s skin.", { name: profile.java.name }));
    show(say('profile.lookingUp', 'Looking up {name}…', { name }));
    try {
        const java = await javaSkinFetch(name);
        if (id !== javaLookupId) return;
        if (!java) {
            show(say('profile.javaNone', 'No Java account named {name}. Using the skin below.', { name }), true);
            return;
        }
        profile.java = java;
        saveProfile();
        renderProfile();
        wardrobeNote(java, java.name, 'java');
        show(say('profile.javaUsing', "Using {name}'s skin.", { name: java.name }));
    } catch (error) {
        if (id === javaLookupId) show(say('profile.javaFailed', "Couldn't reach the skin service. Using the skin below for now."), true);
    }
}

document.getElementById('profileJavaSkin').addEventListener('change', (event) => {
    profile.javaSkin = event.target.checked;
    saveProfile();
    renderProfile();
    lookupJavaSkin();
});

// First visit: open the profile editor as a welcome window
const WELCOMED_KEY = 'xl-welcomed';
function openWelcome() {
    profilePopover.classList.add('is-welcome');
    document.getElementById('profileHeading').removeAttribute('data-i18n');   // JS owns its text now
    document.getElementById('profileHeading').textContent = say('profile.welcome', 'Welcome to {name}', { name: (window.XL_BRAND && XL_BRAND.name()) || 'Minecraft Launcher' });
    document.getElementById('profileIntro').hidden = false;
    document.getElementById('profileWelcomeActions').hidden = false;
    document.getElementById('modalBackdrop').hidden = false;
    setProfileOpen(true);
}

function closeWelcome() {
    if (!profilePopover.classList.contains('is-welcome')) return;
    storage.setItem(WELCOMED_KEY, '1');
    profilePopover.classList.remove('is-welcome');
    document.getElementById('profileHeading').removeAttribute('data-i18n');   // JS owns its text now
    document.getElementById('profileHeading').textContent = say('profile.heading', 'Profile');
    document.getElementById('profileIntro').hidden = true;
    document.getElementById('profileWelcomeActions').hidden = true;
    document.getElementById('modalBackdrop').hidden = true;
    if (typeof lookTipSoon === 'function') lookTipSoon();      // js/look.js: the Appearance tip, now the welcome is done
}

document.getElementById('profileSkip').addEventListener('click', () => setProfileOpen(false));
document.getElementById('profileSave').addEventListener('click', () => {
    if (!profile.name) {
        const hint = document.getElementById('profileNameHint');
        hint.removeAttribute('data-i18n');
        hint.textContent = say('profile.needName', 'Enter a username first, or press Skip for now.');
        hint.classList.add('is-error');
        profileName.focus();
        return;
    }
    setProfileOpen(false);
});

// Reads a skin PNG: 64x64, or legacy 64x32 (converted like Minecraft does).
// Returns the 64x64 pixels as base64 A,R,G,B bytes plus an 8x8 face (with hat) for the head.
async function readSkin(file) {
    if (file.size > 1024 * 1024) throw new Error(say('skin.tooBig', 'That file is too big for a skin.'));
    const image = new Image();
    const url = URL.createObjectURL(file);
    try {
        image.src = url;
        await image.decode();
    } catch (error) {
        throw new Error(say('skin.notPng', "That file isn't a PNG image."));
    } finally {
        URL.revokeObjectURL(url);
    }
    const { naturalWidth: w, naturalHeight: h } = image;
    if (w !== 64 || (h !== 64 && h !== 32)) throw new Error(say('skin.size', 'Skins must be 64×64 or 64×32 (this one is {w}×{h}).', { w, h }));

    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(image, 0, 0);
    if (h === 32) convertLegacySkin(ctx);
    const rgba = ctx.getImageData(0, 0, 64, 64).data;

    let binary = '';
    for (let i = 0; i < rgba.length; i += 4) {
        binary += String.fromCharCode(rgba[i + 3], rgba[i], rgba[i + 1], rgba[i + 2]);
    }

    const face = document.createElement('canvas');
    face.width = 8;
    face.height = 8;
    const faceCtx = face.getContext('2d');
    faceCtx.drawImage(canvas, 8, 8, 8, 8, 0, 0, 8, 8);
    faceCtx.drawImage(canvas, 40, 8, 8, 8, 0, 0, 8, 8);
    return { argb: btoa(binary), face: face.toDataURL('image/png') };
}

// 64x32 -> 64x64: the left arm and leg are mirrored copies of the right ones
function convertLegacySkin(ctx) {
    const image = ctx.getImageData(0, 0, 64, 64);
    const px = image.data;
    const copy = (x, y, dx, dy, w, h) => {
        for (let row = 0; row < h; row++) {
            for (let col = 0; col < w; col++) {
                const from = ((y + row) * 64 + x + col) * 4;
                const to = ((y + dy + row) * 64 + x + dx + (w - 1 - col)) * 4;
                for (let k = 0; k < 4; k++) px[to + k] = px[from + k];
            }
        }
    };
    copy(4, 16, 16, 32, 4, 4);
    copy(8, 16, 16, 32, 4, 4);
    copy(0, 20, 24, 32, 4, 12);
    copy(4, 20, 16, 32, 4, 12);
    copy(8, 20, 8, 32, 4, 12);
    copy(12, 20, 16, 32, 4, 12);
    copy(44, 16, -8, 32, 4, 4);
    copy(48, 16, -8, 32, 4, 4);
    copy(40, 20, 0, 32, 4, 12);
    copy(44, 20, -8, 32, 4, 12);
    copy(48, 20, -16, 32, 4, 12);
    copy(52, 20, -8, 32, 4, 12);
    ctx.putImageData(image, 0, 0);
}

// The tab cloak and "Open in a hidden tab" were removed. Clear the cloak's old saved settings once; they're ignored.
try {
    storage.removeItem('xl-cloak');
} catch (error) {
    // Storage blocked: nothing saved to clear.
}

// Settings (Clients switches)
const SETTINGS_KEY = 'xl-settings';
const settings = { modded: true, featurePorts: true, build: 'auto', inLauncher: true, keepAlive: false, mobileOnly: false };
try {
    Object.assign(settings, JSON.parse(storage.getItem(SETTINGS_KEY)) || {});
} catch (error) {
    storage.removeItem(SETTINGS_KEY);
}

// The games a launcher shows, after the Settings switches. A version of the automatic sidebar always has something to
// play; a saved section the switches empty is hidden instead (usableSections).
function gamesFor(launcher) {
    const all = sectionGames(launcher);
    return sidebarItem(launcher) ? allowedGames(all) : shownGames(all);
}

function allowedGames(all) {
    return all.filter((game) =>
        (settings.modded || game.category !== 'modded') &&
        (settings.featurePorts || game.category !== 'feature-port') &&
        (!settings.mobileOnly || mobileFriendly(game)));
}

function shownGames(all) {
    const shown = allowedGames(all);
    return shown.length ? shown : all;
}

// Game Dropdown
function setDropdownOpen(open) {
    dropdown.hidden = !open;
    dropdownSelector.setAttribute('aria-expanded', String(open));
}

let currentGame = null;
// A pick is remembered; what the page falls back to isn't, so a client that only clients.json knows survives a reload
function selectGame(game, picked) {
    const musicWas = currentGame && currentGame.version;
    currentGame = game;
    if (typeof musicChanged === 'function' && musicWas !== game.version) musicChanged();
    document.getElementById('gametitle').textContent = game.title;
    document.getElementById('gameversion').textContent = versionLine(game);
    document.getElementById('gameicon').src = gameIcon(game);
    setPlayLink(document.getElementById('playbutton'), game);
    dropdown.querySelectorAll('.dropdownOption').forEach((option) => {
        option.setAttribute('aria-selected', String(option.dataset.link === (game.id || game.link)));
    });
    // Remember the client id, not the link: a client's link changes with every update
    if (!picked) return;
    storage.setItem('selected-' + activeLauncher, game.id || game.link);
    playerPicked();                  // and that's where they want to be, whatever was still loading
    rememberSection(activeLauncher);
}

function renderGames() {
    dropdown.replaceChildren();
    gamesFor(activeLauncher).forEach((game) => {
        const option = document.createElement('button');
        option.type = 'button';
        option.className = 'dropdownOption';
        option.setAttribute('role', 'option');
        option.dataset.link = game.id || game.link;

        const icon = document.createElement('img');
        icon.src = gameIcon(game);
        icon.alt = '';
        const text = document.createElement('span');
        text.className = 'versionText';
        const title = document.createElement('strong');
        title.textContent = game.title;
        const version = document.createElement('span');
        version.textContent = versionLine(game);

        text.append(title, version);
        option.append(icon, text);
        option.addEventListener('click', () => {
            selectGame(game, true);
            setDropdownOpen(false);
            dropdownSelector.focus();
        });
        dropdown.appendChild(option);
    });
}

// Touch screens (research K11): three honest states from clients.json (clients.yaml touch:), for the build that would
// start: "tested" (someone played it on a phone), "controls" (touch controls found in its code, nobody has tried them on
// a phone yet) and "keyboard" (no touch support found). A phone or tablet is a device whose main pointer is a finger.
const TOUCH_STATES = ['tested', 'controls', 'keyboard'];
// Players see one label (Preston, 2026-11-22): "Mobile friendly" for a client checked on phones (clients.yaml touch: tested),
// and nothing for the rest. The other two states stay in the data for us.
const TOUCH_LABELS = {
    tested: ['touch.tested', 'Mobile friendly'],
    controls: ['touch.controls', 'Not checked on phones yet'],
    keyboard: ['touch.keyboard', 'Not made for phones']
};
const mobileFriendly = (game) => touchState(game) === 'tested';
// A launcher string from assets/lang (js/i18n.js) once it's loaded, else the English written here. say('key', 'Hi {name}',
// {name: 'Steve'}) fills the {placeholders}; with a number n, 'key.one' is tried for one of something (Intl.PluralRules),
// so a caller passes the English that fits n (sayN does that).
function say(key, english, vars) {
    const text = window.XL_I18N && typeof window.XL_I18N.t === 'function' ? window.XL_I18N.t(key, vars) : key;
    if (typeof text === 'string' && text !== key) return text;
    if (!vars) return english;
    return String(english).replace(/\{(\w+)\}/g, (all, name) => (Object.prototype.hasOwnProperty.call(vars, name) ? String(vars[name]) : all));
}
// say() for a count: 'key.one' in en.json is the English for one, 'key' for the rest
const sayN = (key, one, other, vars) => say(key, vars.n === 1 ? one : other, vars);
function touchState(game) {
    const build = game.variants ? buildFor(game) : null;
    const own = build && game.touchByBuild ? game.touchByBuild[build] : null;
    const state = TOUCH_STATES.includes(own) ? own : game.features && game.features.touch;
    if (state === true) return 'tested';     // clients.json from before 2026-11-19: true meant played on a phone
    return TOUCH_STATES.includes(state) ? state : 'keyboard';
}
const touchLabel = (game) => say(...TOUCH_LABELS[touchState(game)]);
function touchTag(game) {
    if (!mobileFriendly(game)) return null;
    const tag = document.createElement('span');
    tag.className = 'touchTag';
    tag.dataset.touch = touchState(game);
    tag.textContent = touchLabel(game);
    return tag;
}

// Mods (clients.json features.mods, clients.yaml mods:; Preston, 2026-11-20: allowed, at the player's own risk). A client
// whose build has a mod loader says "Supports mods" while the site allows them (site.json "mods", the admin panel's switch)
// and "Mods off" while it doesn't. The game page itself enforces it (the play Worker and the runtime): this only tells.
const MODS_NOTED_KEY = 'xl-mods-noted';
let siteMods = SITE_ROLE === 'testing' ? null : false;   // site.json "mods": true, false, or null until it has loaded (main: false)
// A known mod loader (clients.yaml mods:): EaglerForge, or EaglerReborn's EaglerPL plugins. Both follow the Mods switch.
const MOD_LOADERS = ['eaglerforge', 'eaglerpl'];
const hasMods = (game) => Boolean(game && game.features && MOD_LOADERS.includes(game.features.mods));
const modsLabel = () => (siteMods === false ? say('mods.off', 'Mods off') : say('mods.supported', 'Supports mods'));
function modsTag(game) {
    const tag = document.createElement('span');
    tag.className = 'modsTag';
    tag.dataset.mods = siteMods === false ? 'off' : 'on';
    tag.textContent = modsLabel();
    tag.title = siteMods === false ? say('mods.offHint', 'This game can load mods, but this site has them turned off for now.')
        : say('mods.supportedHint', 'This game can load mods. Mods are code from other people: use them at your own risk.');
    return tag;
}
// Before a mod-capable game starts while mods are allowed (or not known yet): what mods can do, unless the player ticked
// "Don't show this again". true = go ahead.
async function modsWarningOk(game) {
    if (!hasMods(game) || siteMods === false || storage.getItem(MODS_NOTED_KEY)) return true;
    const choice = await showDialog({
        title: say('mods.warnTitle', 'Mods are at your own risk'),
        text: say('mods.warnText', '{name} can load mods. Mods are code written by other people, and they get full access to this ' +
            "site's games. A mod can delete or copy the saved worlds of every client here, and your launcher settings. Cheat mods can " +
            'get you, and this site, banned from servers. Only add mods from people you trust, and back up your worlds first ' +
            '(Settings > World backups). If you play with mods, you do so at your own risk.').replace('{name}', game.name || game.title),
        checkbox: true,
        buttons: [{ label: say('mods.cancel', 'Cancel'), value: false }, { label: say('mods.play', 'Play anyway'), value: true, primary: true }]
    });
    if (choice.value && choice.checked) {
        try {
            storage.setItem(MODS_NOTED_KEY, '1');
        } catch (error) {
            // Storage full or blocked: it asks again next time
        }
    }
    return Boolean(choice.value);
}

// ---- Game credits (clients.json credits, research B1): who made the client, who keeps the build we take, what it's
// based on, where it comes from and its licence. clients.json carries only what could be confirmed; anything missing
// says "Not confirmed", never a guess.
const CREDIT_TEXT_RX = /^[^\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]{1,240}$/;
const creditText = (value) => (typeof value === 'string' && CREDIT_TEXT_RX.test(value.trim()) ? value.trim() : '');
function cleanCredits(raw) {
    const credits = {};
    if (raw && typeof raw === 'object') {
        ['made_by', 'maintained_by', 'based_on', 'licence_note'].forEach((key) => {
            const text = creditText(raw[key]);
            if (text) credits[key] = text;
        });
    }
    return credits;
}
const LICENCE_LABELS = { none: 'None stated', unknown: 'Unknown' };
function creditList(game) {
    const notConfirmed = () => {
        const span = document.createElement('span');
        span.className = 'notConfirmed';
        span.textContent = say('credits.notConfirmed', 'Not confirmed');
        return span;
    };
    const credits = game.credits || {};
    const list = document.createElement('dl');
    list.className = 'gameCreditList';
    const row = (key, label, value) => {
        const line = document.createElement('div');
        line.className = 'gameCreditRow';
        line.dataset.credit = key;
        const term = document.createElement('dt');
        term.textContent = say('credits.' + key, label);
        const detail = document.createElement('dd');
        if (value instanceof Node) detail.append(value);
        else if (value) detail.textContent = value;
        else detail.append(notConfirmed());
        line.append(term, detail);
        list.append(line);
        return detail;
    };
    row('madeBy', 'Made by', credits.made_by);
    row('maintainedBy', 'Maintained by', credits.maintained_by);
    row('basedOn', 'Original project', credits.based_on);
    // Only an https:// link to a public host (siteLink, the rule the panel's links follow too)
    const href = siteLink(game.source);
    const source = href ? new URL(href) : null;
    let link = null;
    if (source) {
        link = document.createElement('a');
        link.href = source.href;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = source.hostname.replace(/^www\./, '');
        link.setAttribute('aria-label', say('credits.sourceLink', '{name} source on {host} (opens in a new tab)', { name: game.name || game.title, host: link.textContent }));
    }
    row('source', 'Source', link);
    const licence = creditText(game.licence) || 'unknown';
    const licenceText = say('credits.licence.' + licence, LICENCE_LABELS[licence] || licence);
    const detail = row('licence', 'Licence', licenceText);
    if (credits.licence_note) {
        const note = document.createElement('span');
        note.className = 'gameCreditNote';
        note.textContent = credits.licence_note;
        detail.append(document.createElement('br'), note);
    }
    if (mobileFriendly(game)) row('phones', 'Phones', touchLabel(game));
    if (hasMods(game)) row('mods', 'Mods', modsLabel());
    return list;
}
// What a client is, from clients.json only (no made-up numbers): which builds it has and how big each is, which one this
// browser starts, when it was updated, its kind, and phones and mods
const sizeText = (bytes) => (bytes >= 1e9 ? (bytes / 1e9).toFixed(1) + ' GB' : bytes >= 1e6 ? Math.round(bytes / 1e6) + ' MB' : Math.max(1, Math.round(bytes / 1e3)) + ' KB');
const KIND_LABELS = { vanilla: 'Vanilla', pvp: 'PvP client', modded: 'Modded', 'feature-port': 'Feature port', other: 'Other' };
function detailList(game) {
    const list = document.createElement('dl');
    list.className = 'gameCreditList gameDetailList';
    const row = (key, label, value, textKey = key) => {
        if (!value) return;
        const line = document.createElement('div');
        line.className = 'gameCreditRow';
        line.dataset.detail = key;
        const term = document.createElement('dt');
        term.textContent = say('details.' + textKey, label);
        const detail = document.createElement('dd');
        detail.textContent = value;
        line.append(term, detail);
        list.append(line);
    };
    row('version', 'Minecraft version', shownVersion(game.version));
    row('kind', 'Kind', KIND_LABELS[game.category] ? say('kind.' + game.category, KIND_LABELS[game.category]) : '');
    const info = game.buildInfo || {};
    const starts = buildFor(game);
    const builds = ['js', 'wasm'].filter((build) => info[build]).map((build) => (build === 'js' ? 'JavaScript' : 'WebAssembly') +
        (info[build].size ? ' · ' + sizeText(info[build].size) : '') + (build === starts ? ' ' + say('details.startsHere', '(this browser starts it)') : ''));
    row('builds', builds.length > 1 ? 'Builds' : 'Build', builds.join('\n'), builds.length > 1 ? 'builds' : 'build');
    const updated = ['js', 'wasm'].map((build) => info[build] && info[build].updated).filter(Boolean).sort().pop();
    row('updated', 'Updated here', updated || '');
    row('phones', 'Phones', mobileFriendly(game) ? touchLabel(game) : say('touch.keyboard', 'Not made for phones'));
    if (hasMods(game)) row('mods', 'Mods', modsLabel());
    return list;
}
// Offline downloads (testing site only; Preston, 2026-12-09): site.json's "downloads" lists the clients with one HTML file that
// plays without the internet (since 2026-12-15 made from our own build for every client, else the author's); the button
// downloads it through PLAY_BASE download/<id>, named after the client
let offlineIds = new Set();
function offlineDownloadBox(game) {
    if (!game.id || !offlineIds.has(game.id)) return null;     // both sites since 2026-12-16 (site.json decides)
    const box = document.createElement('div');
    box.className = 'offlineDownload';
    const link = document.createElement('a');
    link.className = 'smallPlayButton offlineDownloadButton';
    link.href = PLAY_BASE + 'download/' + encodeURIComponent(game.id);
    link.dataset.gaEvent = 'offline_download';
    link.dataset.gaGameClient = game.id;
    link.setAttribute('download', '');
    link.textContent = say('offline.button', 'Download offline');
    link.setAttribute('aria-label', say('offline.buttonFor', 'Download {name} to play offline', { name: game.name || game.title }));
    const note = document.createElement('p');
    note.className = 'offlineDownloadNote';
    note.textContent = say('offline.note', "One HTML file: open it in your browser to play singleplayer without the internet. Worlds you make in it are kept by your browser, apart from the launcher's.");
    box.append(link, note);
    return box;
}
// The dialog a row's Details button opens: what it is, then its credits
function showCredits(game) {
    gaEvent('client_details', { game_client: game.id });
    const body = document.createElement('div');
    const what = document.createElement('h3');
    what.className = 'gameDetailHeading';
    what.textContent = say('details.about', 'About this client');
    const who = document.createElement('h3');
    who.className = 'gameDetailHeading';
    who.textContent = say('details.credits', 'Credits');
    const offline = offlineDownloadBox(game);
    if (offline) body.append(offline);
    body.append(what, detailList(game), who);
    const disclaimer = document.createElement('p');
    disclaimer.className = 'gameCreditDisclaimer';
    disclaimer.lang = 'en';
    disclaimer.textContent = 'Not an official Minecraft product. Not approved by or associated with Mojang or Microsoft.';
    body.append(creditList(game), disclaimer);
    if (typeof infoDetailParts === 'function') {      // js/info.js: a warning first, the checksum before the disclaimer
        const parts = infoDetailParts(game);
        body.prepend(...parts.before);
        disclaimer.before(...parts.after);
    }
    showDialog({
        title: say('details.title', '{name}').replace('{name}', game.name || game.title),
        text: '',
        body,
        buttons: [{ label: say('credits.close', 'Close'), value: true, primary: true }]
    });
}
function creditsButton(game) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'creditsButton';
    button.textContent = say('details.button', 'Details');
    button.setAttribute('aria-label', say('details.buttonFor', 'Details and credits for {name}').replace('{name}', game.title));
    button.addEventListener('click', () => showCredits(game));
    return button;
}

// The Credits page's list of every playable game with its credits (built from clients.json)
function renderGameCredits() {
    const box = document.getElementById('gameCreditsList');
    if (!box) return;
    const games = [...Object.values(launcherGames).flatMap((launcher) => launcher.games), ...minorGames]
        .filter((game) => game.variants && gameLink(game))
        .filter((game, i, all) => all.findIndex((other) => other.id === game.id) === i)
        .sort((a, b) => String(a.name || a.title).localeCompare(String(b.name || b.title)));
    box.replaceChildren(...games.map((game) => {
        const item = document.createElement('li');
        item.className = 'gameCreditItem';
        const title = document.createElement('h3');
        title.className = 'gameCreditName';
        title.textContent = (game.name || game.title) + (game.version ? ` (${game.version})` : '');
        item.append(title, creditList(game));
        return item;
    }));
    document.getElementById('gameCredits').hidden = !games.length;
}

// One client in a list: the Installations tab and the Minor Versions page
function installationRow(game, line, onPlay) {
    const item = document.createElement('li');
    item.className = 'installation';

    const icon = document.createElement('img');
    icon.src = gameIcon(game);
    icon.alt = '';
    const text = document.createElement('span');
    text.className = 'versionText';
    const title = document.createElement('strong');
    title.textContent = game.title;
    const version = document.createElement('span');
    // The locked button already says "Coming soon"
    const soon = ' · ' + say('settings.comingSoon', 'Coming soon');
    version.textContent = gameLink(game) || !line.endsWith(soon) ? line : line.slice(0, -soon.length);
    const play = document.createElement('button');
    play.type = 'button';
    play.className = 'playButton';
    setPlayLink(play, game);
    // Every row has a Play button: its name says which client it starts
    play.setAttribute('aria-label', (gameLink(game) ? say('play.for', 'Play {name}') : say('play.soonFor', 'Coming soon: {name}')).replace('{name}', game.title));
    play.addEventListener('click', onPlay);
    play.addEventListener('auxclick', (event) => { if (event.button === 1) onPlay(event); });   // middle click: a new tab
    item.classList.toggle('comingSoon', !gameLink(game));
    text.append(title, version);
    // Touch: only clients someone has played on a phone say "Touch controls" (clients.json features.touch); the
    // others say they need a keyboard and mouse (shown on touch screens only, see css). Not on "Coming soon" rows.
    if (gameLink(game) && mobileFriendly(game)) text.append(touchTag(game));
    // A build with a mod loader: "Supports mods" (or "Mods off" while the site has them off)
    if (gameLink(game) && hasMods(game)) text.append(modsTag(game));
    // Testing site only: how often it's been opened here and how many players starred it (client-stats.json)
    if (SITE_ROLE === 'testing' && gameLink(game) && game.id) {
        item.dataset.statsId = game.id;
        const tag = clientStatsTag(game.id);
        if (tag) text.append(tag);
    }
    item.append(icon, text);
    // What the page searches (listSearch): its names, id, version, author and kind, not just what the row shows
    item.dataset.search = [game.title, game.name, game.id, game.version, game.author, game.category, line].filter(Boolean).join(' ');
    // Who made it, who keeps it, where it's from and its licence (not on "Coming soon" rows: nothing is hosted)
    // and a link that opens the launcher on this client (?client=), for sending to someone. Together, so a phone keeps
    // them in one place.
    if (gameLink(game)) {
        const actions = document.createElement('span');
        actions.className = 'rowActions';
        if (game.id) actions.append(favButton(game));
        actions.append(creditsButton(game));
        if (game.id) actions.append(shareButton(game));
        item.append(actions);
    }
    // Clients with both builds: pick JS or WASM for this client only
    if (game.variants && game.variants.js && game.variants.wasm) item.append(buildSwitch(game));
    item.append(play);
    return item;
}

// Installations Tab
function renderInstallations() {
    document.getElementById('installationsList').replaceChildren(...gamesFor(activeLauncher).map((game) =>
        installationRow(game, versionLine(game), (event) => {
            selectGame(game, true);
            playClicked(event, game);
        })));
}

// ---- Search on the list pages (Preston, 2026-11-20): Installations, Minor Versions, Settings and the game credits.
// Hides what doesn't match as you type, and again whenever the list is redrawn. Every word has to match, in any order;
// accents and punctuation don't count ("eaglerforge u48" finds "EaglerForge (u48)").
const searchNorm = (text) => String(text || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9.]+/g, ' ').trim();
const searchWords = (text) => searchNorm(text).split(' ').filter(Boolean);
const matchesWords = (text, words) => { const have = searchNorm(text); return words.every((word) => have.includes(word)); };
function filterItems(items, words, textOf) {
    let shown = 0;
    items.forEach((element) => {
        const match = !words.length || matchesWords(textOf(element), words);
        element.classList.toggle('searchHidden', !match);
        if (match) shown++;
    });
    return shown;
}
// The box: typing filters, Escape empties it (and stops there, so it doesn't also close something else)
function searchBox(inputId, apply) {
    const input = document.getElementById(inputId);
    if (!input) return () => {};
    const run = () => apply(searchWords(input.value), input);
    let told = 0;
    input.addEventListener('input', run);
    // GA4: what was searched and where, once typing stops for 1.5 s (never more than 60 characters)
    input.addEventListener('input', () => {
        clearTimeout(told);
        told = setTimeout(() => {
            const term = input.value.trim().slice(0, 60);
            if (term) gaEvent('search', { search_term: term, search_box: inputId.replace(/Search$/, '') });
        }, 1500);
    });
    input.addEventListener('keydown', (event) => {
        if (event.key !== 'Escape' || !input.value) return;
        event.stopPropagation();
        input.value = '';
        run();
    });
    return run;
}
// Nothing found in a search: a quiet note with no link.
function searchSuggest(onOpen) {
    const note = document.createElement('p');
    note.className = 'searchSuggest';
    note.hidden = true;
    return note;
}
function listSearch(inputId, listId, emptyId, onSearch) {
    const list = document.getElementById(listId), empty = document.getElementById(emptyId);
    const run = searchBox(inputId, (words) => {
        if (onSearch) onSearch(words);
        const shown = filterItems([...list.children], words, (element) => element.dataset.search || element.textContent);
        empty.hidden = !words.length || shown > 0;
    });
    new MutationObserver(run).observe(list, { childList: true });
    return run;
}
listSearch('installationsSearch', 'installationsList', 'installationsEmpty');
listSearch('minorSearch', 'minorList', 'minorEmpty');
document.getElementById('minorEmpty').after(Object.assign(searchSuggest(), { id: 'minorSuggest', hidden: true }));
new MutationObserver(() => { const s = document.getElementById('minorSuggest'); if (s) s.hidden = document.getElementById('minorEmpty').hidden; })
    .observe(document.getElementById('minorEmpty'), { attributes: true, attributeFilter: ['hidden'] });
// The game credits list is folded away: searching opens it
listSearch('creditsSearch', 'gameCreditsList', 'creditsEmpty', (words) => {
    if (words.length) document.getElementById('gameCreditsAll').open = true;
});
// ---- Settings tabs (Preston, 2026-12-07: "clean up the settings page … styled like the mc launcher settings"): General,
// Appearance, In-game, Saves & files and Privacy, as a tablist (arrow keys, Home and End move between tabs). One tab's
// panel shows at a time; while the settings search has words, every panel shows (the matches from all tabs) and no tab
// is marked. A deep link (the whole-site search, ?page=settings&tab=…, Legal's usage stats link) picks the right tab.
const SETTINGS_TABS = ['general', 'appearance', 'ingame', 'saves', 'privacy'].concat(XL_CONFIG.SITE_ROLE === 'testing' ? ['tester'] : []);
// The Tester tab's panel exists on the testing site only: elsewhere it's taken out, so the Settings search (which shows every
// panel's matches) can never show its rows (review 2026-12-10)
if (XL_CONFIG.SITE_ROLE !== 'testing') document.getElementById('settingsPane-tester')?.remove();
const settingsTabs = [...document.querySelectorAll('#settingsPanel [role="tab"]')];
let settingsTabNow = 'general';
let settingsSearching = false;
function settingsTabShown() {
    settingsTabs.forEach((tab) => {
        const on = tab.dataset.settingsTab === settingsTabNow;
        tab.setAttribute('aria-selected', on && !settingsSearching ? 'true' : 'false');
        tab.tabIndex = on ? 0 : -1;
    });
    document.querySelector('#settingsPanel .settingsInner').classList.toggle('is-searching', settingsSearching);
    document.querySelectorAll('#settingsPanel [role="tabpanel"]').forEach((pane) => {
        pane.hidden = !settingsSearching && pane.dataset.settingsPane !== settingsTabNow;
    });
}
// Show a tab (a name in SETTINGS_TABS, or any element inside its panel). A search in progress is emptied first.
function settingsTab(which) {
    const pane = typeof which === 'string' ? document.getElementById('settingsPane-' + which) : which && which.closest('#settingsPanel [role="tabpanel"]');
    if (!pane) return;
    const box = document.getElementById('settingsSearch');
    if (box && box.value) { box.value = ''; box.dispatchEvent(new Event('input')); }
    settingsTabNow = pane.dataset.settingsPane;
    settingsTabShown();
    // on a phone the row scrolls sideways: the open tab comes into view (only the row moves)
    const tab = document.getElementById('settingsTab-' + settingsTabNow), row = tab && tab.parentElement;
    if (row && row.scrollWidth > row.clientWidth) row.scrollLeft = Math.max(0, tab.offsetLeft - row.offsetLeft - (row.clientWidth - tab.offsetWidth) / 2);
}
settingsTabs.forEach((tab, i) => {
    tab.addEventListener('click', () => settingsTab(tab.dataset.settingsTab));
    tab.addEventListener('keydown', (event) => {
        const shown = settingsTabs.filter((t) => !t.hidden), at = shown.indexOf(tab);       // a site's hidden tab is skipped
        const to = event.key === 'ArrowRight' ? at + 1 : event.key === 'ArrowLeft' ? at - 1 : event.key === 'Home' ? 0
            : event.key === 'End' ? shown.length - 1 : null;
        if (to === null) return;
        event.preventDefault();
        const next = shown[(to + shown.length) % shown.length];
        settingsTab(next.dataset.settingsTab);
        next.focus();
    });
});
// Settings: a group whose heading matches shows whole, otherwise only its matching rows. A group the page keeps hidden
// (the testing ones) stays hidden: this only ever adds searchHidden.
searchBox('settingsSearch', (words) => {
    let any = 0;
    settingsSearching = words.length > 0;
    settingsTabShown();
    document.querySelectorAll('#settingsPanel .settingsGroup').forEach((group) => {
        const heading = group.querySelector('.settingsHeading');
        const rows = [...group.querySelectorAll('.settingRow')];
        const whole = words.length > 0 && matchesWords(heading ? heading.textContent : '', words);
        let show;
        if (!words.length || whole) {
            rows.forEach((row) => row.classList.remove('searchHidden'));
            show = true;
        } else {
            show = rows.length ? filterItems(rows, words, (row) => row.textContent) > 0 : matchesWords(group.textContent, words);
            if (!show && rows.length && matchesWords(group.textContent, words)) {
                rows.forEach((row) => row.classList.remove('searchHidden'));    // matched a hint between the rows
                show = true;
            }
        }
        group.classList.toggle('searchHidden', !show);
        if (show && !group.hidden) any++;
    });
    document.getElementById('settingsEmpty').hidden = !words.length || any > 0;
});

// ---- Links to a client (Preston, 2026-11-20): this launcher's own address with ?client=<id>, and &build=js or
// &build=wasm when the sender picked one (without it, the player's own choice or Auto). Made from where the page is,
// never a written-in domain (bring-your-own-domain comes later).
// &join=<wss address> (testing site only for now): whoever opens it goes straight into that server with this client.
function clientLink(game, build, server) {
    const url = new URL('./', document.baseURI);     // the launcher's root (index.html's <base>), whatever page is open
    if (game.version) url.searchParams.set('version', String(game.version));
    url.searchParams.set('client', game.id);
    if (build === 'js' || build === 'wasm') url.searchParams.set('build', build);
    if (server) url.searchParams.set('join', server);
    return url.href;
}
// The Link button's optional server (testing site only): '' for none, null when cancelled
async function askLinkServer(game) {
    const body = document.createElement('div');
    const field = document.createElement('label');
    field.className = 'field';
    const label = document.createElement('span');
    label.className = 'fieldLabel';
    label.textContent = say('share.serverLabel', 'Server address (optional)');
    const input = document.createElement('input');
    input.type = 'text';
    input.placeholder = 'wss://play.example.net';
    input.autocomplete = 'off';
    input.spellcheck = false;
    const hint = document.createElement('span');
    hint.className = 'settingHint';
    hint.textContent = say('share.serverHint', 'With a server, the link opens {name} and joins it straight away. Leave it empty for just the client.').replace('{name}', game.title);
    field.append(label, input, hint);
    body.append(field);
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); document.querySelector('#dialogButtons .smallPlayButton')?.click(); }
    });
    setTimeout(() => input.focus(), 50);
    for (;;) {
        const choice = await showDialog({ title: say('share.pickTitle', 'Link to {name}').replace('{name}', game.title), text: '', body,
            buttons: [{ label: say('share.cancel', 'Cancel'), value: false }, { label: say('share.copy', 'Copy link'), value: true, primary: true }] });
        if (!choice || !choice.value) return null;
        const raw = input.value.trim();
        if (!raw) return '';
        const addr = /^wss:\/\//i.test(raw) ? serverAddress(raw) : null;
        if (addr && siteWss(addr)) return addr;
        showToast(say('join.bad', 'That isn\'t a server address. It looks like wss://play.example.net'));
    }
}
async function copyText(text) {
    try {
        await navigator.clipboard.writeText(text);
        return true;
    } catch (error) {
        // An older browser or no permission: the old way, through a hidden text box
        const box = document.createElement('textarea');
        box.value = text;
        box.setAttribute('readonly', '');
        box.style.cssText = 'position:fixed;opacity:0;pointer-events:none';
        document.body.appendChild(box);
        box.select();
        let done = false;
        try { done = document.execCommand('copy'); } catch (e) { /* not allowed */ }
        box.remove();
        return done;
    }
}
function shareButton(game) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'shareButton';
    button.textContent = say('share.button', 'Link');
    button.setAttribute('aria-label', say('share.buttonFor', 'Copy a link to {name}').replace('{name}', game.title));
    button.title = say('share.title', 'Copy a link that opens the launcher on this client');
    button.addEventListener('click', async () => {
        // A client with both builds: link either one, or leave it to whoever opens it
        let build = '';
        if (game.variants && game.variants.js && game.variants.wasm) {
            const choice = await showDialog({
                title: say('share.pickTitle', 'Link to {name}').replace('{name}', game.title),
                text: say('share.pickText', 'Pick a build for the link, or leave it to whoever opens it (their own choice, or Auto).'),
                buttons: [{ label: say('share.cancel', 'Cancel'), value: false }, { label: 'JS', value: 'js' },
                    { label: 'WASM', value: 'wasm' }, { label: say('share.any', 'Any build'), value: 'any', primary: true }]
            });
            if (!choice.value) return;
            build = choice.value === 'any' ? '' : choice.value;
        }
        const server = SITE_ROLE === 'testing' ? await askLinkServer(game) : '';
        if (server === null) return;
        const link = clientLink(game, build, server);
        gaEvent('share', { method: 'link', content_type: 'client', item_id: game.id, build: build || 'any', with_server: server ? 'yes' : 'no' });
        if (await copyText(link)) showToast(link, say('share.copied', 'Copied link'), 'check');
        else showToast(say('share.copyThis', 'Copy this link: {link}', { link }), say('share.copyIt', 'Copy the link'), 'check');
    });
    return button;
}

// Page switch animation: replays the slide-in on whatever just came into view
function animateIn(...elements) {
    elements.forEach((element) => {
        if (!element) return;
        element.classList.remove('pageIn');
        void element.offsetWidth;
        element.classList.add('pageIn');
    });
}

function visiblePanel() {
    return document.querySelector('.tabPanel:not([hidden])');
}

// Header Tabs
function selectTab(panelId) {
    const changed = visiblePanel() && visiblePanel().id !== panelId;
    if (changed && !activePage) { beatPage(panelId === 'installationsPanel' ? 'installations' : 'play'); setTimeout(gaScreen); }
    document.querySelectorAll('.headerButton').forEach((tab) => {
        const selected = tab.dataset.tab === panelId;
        tab.classList.toggle('selected', selected);
        tab.setAttribute('aria-selected', String(selected));
    });
    document.querySelectorAll('.tabPanel').forEach((panel) => {
        panel.hidden = panel.id !== panelId;
    });
    if (changed) animateIn(visiblePanel());
}

document.querySelectorAll('.headerButton').forEach((tab) => {
    tab.addEventListener('click', () => selectTab(tab.dataset.tab));
});

// Sidebar Launchers

// Newest first, like the Java launcher: 26.3, 26.2, 1.21, ... 1.5
function compareVersions(a, b) {
    const left = versionNumbers(a), right = versionNumbers(b);
    for (let i = 0; i < Math.max(left.length, right.length); i++) {
        const difference = (right[i] ?? -1) - (left[i] ?? -1);
        if (difference) return difference;
    }
    return 0;
}

function versionNumbers(version) {
    return (String(version).match(/\d+/g) || []).map(Number);
}

// A sidebar saved in the admin panel takes the place of the automatic one, which goes by clients.json so new versions
// appear by themselves. Saved sections are keyed 'sb:<id>': neither a version line nor an older launcher name has a colon.
const SECTION_PREFIX = 'sb:';
const SIDEBAR_KEY = 'xl-sidebar';     // this browser's last copy, so a returning player doesn't see the automatic one first
let sidebarLayout = null;             // its items (cleanSiteSidebar), or null
let sidebarDefaults = { page: 'latest', always: false, bottom: null };   // where the launcher opens (cleanSiteDefaults)
let activeFolder = null;              // the folder item the Minor Versions page is showing, or null for the automatic list
let unbuiltGames = [];                // listed in clients.json with no build yet: "Coming soon" where a saved sidebar names them

const sectionKey = (item) => SECTION_PREFIX + item.id;

function knownGame(id) {
    for (const launcher of Object.values(launcherGames)) {
        const game = launcher.games.find((g) => g.id === id);
        if (game) return game;
    }
    return minorGames.find((g) => g.id === id) || unbuiltGames.find((g) => g.id === id) || null;
}

// The clients of a saved section we know about, in the order the automatic lists use. Off ones aren't known.
function itemGames(item) {
    return item.clients.map(knownGame).filter(Boolean).sort(item.kind === 'folder' ? byMinorOrder : byLauncherOrder);
}

function sidebarItem(key) {
    return sidebarLayout && sidebarLayout.find((item) => sectionKey(item) === key) || null;
}

// The saved sections with something to show, or null when the automatic sidebar is in use. With nothing to show there
// (all disabled, deleted, unknown or hidden by the Settings switches) it's the automatic one too: players always have
// something to pick.
function usableSections() {
    if (!sidebarLayout) return null;
    const items = sidebarLayout.filter((item) => allowedGames(itemGames(item)).length);
    return items.length ? items : null;
}

// With several versions in one list, a label like "Vanilla" says too little: the full name
function fullTitle(game) {
    return { ...game, title: game.name || (/^Vanilla/.test(game.title) ? 'Eaglercraft ' + game.version : game.title) };
}

function sectionGames(key) {
    const item = sidebarItem(key);
    if (!item) return launcherGames[key] ? launcherGames[key].games : [];
    if (item.kind !== 'direct') return [];
    const games = itemGames(item);
    return new Set(games.map((game) => game.version)).size > 1 ? games.map(fullTitle) : games;
}

function sectionTitle(key) {
    const item = sidebarItem(key);
    return item ? item.label : launcherGames[key] ? launcherGames[key].title : '';
}

function sidebarTab(key, title, onClick) {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.className = 'sidebarOption';
    tab.dataset.launcher = key;
    const icon = document.createElement('img');
    icon.src = lineIcon(sectionLine(key));
    icon.alt = '';
    const label = document.createElement('span');
    // On a phone the row of tabs only says the version
    const name = title.match(/^(Eaglercraft\S* )(.+)$/);
    if (name) {
        const prefix = document.createElement('span');
        prefix.className = 'sidebarPrefix';
        prefix.textContent = name[1];
        label.append(prefix, name[2]);
        tab.setAttribute('aria-label', title);
    } else {
        label.textContent = title;
    }
    tab.append(icon, label);
    tab.addEventListener('click', () => {
        playerPicked();
        onClick();
    });
    return tab;
}

// A version tab says which versions we have available here ("Available") and which are still coming soon.
function markTabAvailability(tab, available, title) {
    tab.classList.toggle('isAvailable', available);
    tab.classList.toggle('isSoon', !available);
    const badge = document.createElement('span');
    badge.className = 'sidebarBadge' + (available ? ' on' : '');
    badge.textContent = available ? 'Available' : 'Soon';
    tab.append(badge);
    if (title) tab.title = title + (available ? ' — available to play' : ' — coming soon');
    return tab;
}
function renderSidebar() {
    const box = document.getElementById('majorVersions');
    const items = usableSections();
    box.replaceChildren(...(items
        ? items.map((item) => markTabAvailability(
            sidebarTab(sectionKey(item), item.label,
                () => (item.kind === 'folder' ? openFolder(item) : switchLauncher(sectionKey(item)))),
            itemGames(item).some((game) => Boolean(gameLink(game))), item.label))
        : Object.keys(launcherGames).sort(compareVersions).map((line) => markTabAvailability(
            sidebarTab(line, launcherGames[line].title, () => switchLauncher(line)),
            launcherGames[line].games.some((game) => Boolean(gameLink(game))), launcherGames[line].title))));
    const minor = document.querySelector('.sidebarVersions [data-page="minor"]');
    minor.hidden = Boolean(items);
    minor.querySelector('img').src = lineIcon('minor');
    markSelectedLauncher();
}

function markSelectedLauncher() {
    const current = activePage === 'minor' && activeFolder ? sectionKey(activeFolder) : activePage ? null : activeLauncher;
    document.querySelectorAll('[data-launcher]').forEach((tab) => {
        const selected = tab.dataset.launcher === current;
        tab.classList.toggle('selected', selected);
        tab.setAttribute('aria-current', selected ? 'page' : 'false');
        if (selected) revealTab(tab);
    });
    syncSidebarEdges();
}

// The selected version in view: in the list on a desktop, along the bar on a phone. On the bar nothing moves when it's
// already in view, and it never stops with a sliver of the logo left over.
function revealTab(tab) {
    const bar = tab.closest('.sidebar');
    if (bar.scrollWidth <= bar.clientWidth) {
        tab.scrollIntoView({ block: 'nearest', inline: 'nearest' });
        return;
    }
    const box = bar.getBoundingClientRect();
    const place = tab.getBoundingClientRect();
    if (place.left >= box.left && place.right <= box.right) return;
    const logoEnd = bar.querySelector('.sidebarBrand').getBoundingClientRect().right - box.left + bar.scrollLeft;
    const left = bar.scrollLeft + (place.right > box.right ? place.right - box.right : place.left - box.left);
    bar.scrollLeft = left > 0 && left < logoEnd ? logoEnd : left;
}

// A fade where there's more to scroll to: an overlay scrollbar shows nothing
function syncSidebarEdges() {
    const bar = document.querySelector('.sidebar');
    const list = document.querySelector('.sidebarVersions');
    bar.classList.toggle('has-more', bar.scrollLeft + bar.clientWidth < bar.scrollWidth - 4);
    list.classList.toggle('has-more', list.scrollTop + list.clientHeight < list.scrollHeight - 4);
}
document.querySelector('.sidebar').addEventListener('scroll', syncSidebarEdges, { passive: true });
document.querySelector('.sidebarVersions').addEventListener('scroll', syncSidebarEdges, { passive: true });
window.addEventListener('resize', syncSidebarEdges);

// Where the automatic sidebar goes when the wanted one isn't there
function automaticLauncher(wanted) {
    if (launcherGames[wanted] && launcherGames[wanted].games.length) return wanted;
    if (launcherGames[activeLauncher] && launcherGames[activeLauncher].games.length) return activeLauncher;
    return launcherGames[DEFAULT_LAUNCHER] ? DEFAULT_LAUNCHER : Object.keys(launcherGames).sort(compareVersions)[0];
}

// The section to show for the wanted one. A returning player coming from a version of the automatic sidebar gets the
// saved section with the game they had selected there, or another of that version's. On a first visit nothing has been
// chosen, so it's the first direct section, as the admin ordered them.
function directSection(wanted) {
    const items = usableSections();
    if (!items) return automaticLauncher(wanted);
    const direct = items.filter((item) => item.kind === 'direct');
    const keys = direct.map(sectionKey);
    if (keys.includes(wanted)) return wanted;
    if (keys.includes(activeLauncher)) return activeLauncher;
    const line = launcherGames[wanted] ? wanted : activeLauncher;
    if (sectionChosen && launcherGames[line]) {
        const had = storage.getItem('selected-' + line);
        for (const id of [had, ...launcherGames[line].games.map((game) => game.id)]) {
            const item = direct.find((d) => d.clients.includes(id));
            if (!item) continue;
            if (id === had && !storage.getItem('selected-' + sectionKey(item))) storage.setItem('selected-' + sectionKey(item), had);
            return sectionKey(item);
        }
    }
    return keys.length ? keys[0] : automaticLauncher(line);
}

// The section is on screen. A stand-in shown while the wanted one isn't known yet isn't remembered, and neither is the
// landing of a first visit: until the player picks, a change of order in the admin panel still applies to them.
function rememberSection(key) {
    if (waitingForLauncher && waitingForLauncher !== key) return;
    waitingForLauncher = null;
    if (sectionChosen && !landedHere) storage.setItem('launcher', key);
}

function selectLauncher(launcher) {
    launcher = directSection(launcher);
    activeLauncher = launcher;
    activeFolder = null;
    rememberSection(launcher);
    showPage(null);
    markSelectedLauncher();
    document.getElementById('gameedition').textContent = sectionTitle(launcher);

    setDropdownOpen(false);
    refreshGames();
    showHero();
    gaScreen();
}

// A sidebar section's version line: its own key, or the version of the first client it lists
function sectionLine(key) {
    if (launcherGames[key]) return key;
    const first = (sectionGames(key) || [])[0];
    return first ? lineOf(String(first.version || '')) : null;
}

// The Play page's background: the picture of the section's version, or the general one
function showHero() {
    // Minor Versions mixes versions, so it gets the general picture (and the Eaglercraft title)
    const line = activePage === 'minor' ? 'other' : sectionLine(activeLauncher);
    const name = heroName(line);
    const small = window.matchMedia('(max-width: 960px)').matches ? '-960' : '';
    const classic = lookClassic();
    // A full address: a relative url() inside a custom property resolves against the stylesheet (css/), not the page
    // Classic (when picked) shows that version's real title-screen panorama
    const pano = classicName(CLASSIC_PANO_LINES, line);
    const file = new URL(classic ? 'assets/test-look/pano-' + (pano || 'other') + small + '.webp'
        : 'assets/backgrounds/bg-' + name + small + '.webp', document.baseURI).href;
    document.querySelector('.gameBg').style.setProperty('--hero', 'url("' + file + '")');
    // Classic shows that version's real title logo above Play
    const title = document.getElementById('heroTitle');
    const logoName = classic && classicName(Object.keys(CLASSIC_LOGOS), line);
    const logo = logoName && CLASSIC_LOGOS[logoName];
    const src = logo ? './assets/test-look/logo-' + logo[2] + '.png' : './assets/eaglercraft-title-1000.webp';
    if (title.getAttribute('src') !== src) {
        title.src = src;
        title.alt = 'Eaglercraft';
        title.width = logo ? logo[0] : 1000;
        title.height = logo ? logo[1] : 144;
    }
}

// A saved folder: the Minor Versions page with its clients
function openFolder(item) {
    const other = activePage === 'minor' && activeFolder !== item;
    activeFolder = item;
    rememberSection(sectionKey(item));
    renderMinorVersions();
    showPage('minor');
    document.getElementById('gameedition').textContent = item.label;
    if (other) animateIn(document.getElementById('gameedition'), document.getElementById('minorPanel'));
    gaScreen();
}

// A remembered section, whichever kind it is. A sidebar with only folders opens the first.
function openSection(wanted) {
    const items = usableSections();
    const item = items && items.find((i) => sectionKey(i) === wanted);
    if (item && item.kind === 'folder') openFolder(item);
    else if (items && !items.some((i) => i.kind === 'direct')) openFolder(items[0]);
    else selectLauncher(wanted);
}

function sectionReady(key) {
    const items = usableSections();
    if (items) return items.some((item) => sectionKey(item) === key);
    return Boolean(launcherGames[key] && launcherGames[key].games.length);
}

// The clients or the saved sidebar have just loaded: go to the section still waiting, or keep what's on screen if it's
// still there. A page the player opened themselves (Settings, say) stays.
function resumeSection() {
    if (waitingForLauncher && sectionReady(waitingForLauncher) && (!activePage || activePage === 'home' || (activePage === 'minor' && activeFolder))) {
        const wanted = waitingForLauncher;
        underHome(() => openSection(wanted));
        return;
    }
    if (activePage === 'minor' && (activeFolder || usableSections())) {
        const items = usableSections() || [];
        const item = activeFolder && items.find((i) => i.id === activeFolder.id);
        if (item && item.kind === 'folder') openFolder(item);
        else selectLauncher(activeLauncher);
        return;
    }
    if ((!activePage || activePage === 'home') && !sectionReady(activeLauncher)) {
        underHome(() => openSection(activeLauncher));
        return;
    }
    if (!activePage) document.getElementById('gameedition').textContent = sectionTitle(activeLauncher);
    refreshGames();
}

// The page a visit opens on, from the admin panel. A first visit goes there, and with default_always every visit does,
// without touching the section a returning player has remembered. Where that is takes clients.json (what's published)
// and site.json (the setting), so what names a section stays hidden until they're in, or LANDING_WAIT_MS has gone by.
const LANDING_WAIT_MS = 1500;
let landingWaits = 2;              // clients.json and site.json, still to come
let landingOpen = true;            // false once landed, or once the player has gone somewhere themselves
let landingTimer = null;

function startLanding(returning) {
    if (returning && !sidebarDefaults.always) return;
    document.body.classList.add('is-landing');
    landingTimer = setTimeout(revealLauncher, LANDING_WAIT_MS);
}

function revealLauncher() {
    clearTimeout(landingTimer);
    document.body.classList.remove('is-landing');
    gaScreen();
}

function playerPicked() {
    sectionChosen = true;
    waitingForLauncher = null;
    landedHere = false;
    landingOpen = false;
    revealLauncher();
}

const playableGame = (game) => Boolean(gameLink(game)) && !gameStopped(game);

// The newest main version with something to play, as a section: with a saved sidebar the direct section that has it,
// the one whose default client is of that version if there are several. null with nothing playable anywhere.
function latestSection() {
    const lines = Object.keys(launcherGames).filter((line) => allowedGames(launcherGames[line].games).some(playableGame)).sort(compareVersions);
    const items = usableSections();
    if (!items) return lines[0] || null;
    const direct = items.filter((item) => item.kind === 'direct');
    const playable = (item) => allowedGames(itemGames(item)).filter(playableGame);
    for (const line of lines) {
        const holders = direct.filter((item) => playable(item).some((game) => lineOf(String(game.version)) === line));
        if (!holders.length) continue;
        const main = holders.find((item) => {
            const game = item.default_client && knownGame(item.default_client);
            return game && lineOf(String(game.version)) === line;
        });
        return sectionKey(main || holders[0]);
    }
    const other = direct.find((item) => playable(item).length);
    return other ? sectionKey(other) : null;
}

// The default page, or the latest version when it's gone or has nothing published
function landingTarget() {
    const page = sidebarDefaults.page;
    const items = usableSections();
    const item = items && items.find((i) => i.id === page);
    const line = !items && SITE_LINE_RX.test(page) && launcherGames[page] ? page : null;
    const key = item ? sectionKey(item) : line;
    const games = item ? itemGames(item) : line ? launcherGames[line].games : [];
    return allowedGames(games).some(playableGame) ? key : latestSection() || key;
}

// A game in front (opened from an address, or from a banner) keeps going: this runs again when it's closed
function land() {
    if (!landingOpen || landingWaits > 0) return;
    revealLauncher();
    if (!gameOverlay.hidden) return;
    landingOpen = false;
    if (activePage && activePage !== 'home' && !(activePage === 'minor' && activeFolder)) return;    // a page the player opened themselves stays
    if (storage.getItem('launcher') && !sidebarDefaults.always) return;
    const target = landingTarget();
    if (!target) return;
    waitingForLauncher = null;
    landedHere = true;
    underHome(() => openSection(target));      // on Home: the section under it, for the Play bar
}

function landingSettled() {
    landingWaits--;
    land();
}

// Redraw the active launcher's menus without leaving the current page
function refreshGames() {
    if (!sectionReady(activeLauncher)) activeLauncher = directSection(activeLauncher);
    renderGames();
    renderInstallations();
    renderMinorVersions();
    const games = gamesFor(activeLauncher);
    const saved = storage.getItem('selected-' + activeLauncher);
    const item = sidebarItem(activeLauncher);
    const game = games.find((g) => g.id === saved || g.link === saved) ||
        (item && games.find((g) => g.id === item.default_client)) ||
        games.find((g) => g.id === DEFAULT_GAME[activeLauncher]) || games[0];
    if (game) selectGame(game);
    // Home (favourites, popular clients) opened before the clients list arrived is drawn again now that it knows them
    if (activePage === 'home' && typeof renderHome === 'function') renderHome();
}

function switchLauncher(launcher) {
    const changed = launcher !== activeLauncher || mainPage.classList.contains('is-page');
    if (launcher !== activeLauncher) playPanel.scrollTop = 0;    // another version reads as a fresh Play page
    selectLauncher(launcher);
    if (changed) animateIn(document.getElementById('gameedition'), visiblePanel());
}

// Live client list: PLAY_BASE + clients/clients.json (served at /play/ on the launcher's domain).
// Each client goes in the main version it belongs to, or on the Minor Versions page; clients we list
// but don't host yet stay as "Coming soon".
const CATEGORY_ORDER = ['vanilla', 'pvp', 'modded', 'feature-port', 'other'];
const PATH_RX = /^[A-Za-z0-9_.-]+(\/[A-Za-z0-9_.-]+)*$/;    // relative paths only: never another site

// A version's sidebar tab. "1.12.2" -> "1.12"; since Minecraft's year numbering "26.3" -> "26", so a year is one tab.
// "b1.7.3" and "indev" have none (always minor)
function lineOf(mc) {
    const match = /^(\d+)\.(\d+)/.exec(mc);
    if (!match) return null;
    return match[1] === '1' ? match[1] + '.' + match[2] : match[1];
}
// A tab says its short version: Eaglercraft 1.21, Eaglercraft 26. The clients inside show their full one.
function lineTitle(mc) {
    return 'Eaglercraft ' + lineOf(mc);
}

function launcherFor(mc) {
    const line = lineOf(mc);
    return line && launcherGames[line] ? line : null;
}

// Minor Versions, newest first: releases, then beta, alpha, infdev, indev, classic, pre-classic, then anything else
// (like Minecraft 4k's "4k", which isn't a release number)
const MINOR_ERAS = [/^\d+\.\d/, /^b/i, /^a/i, /^inf/i, /^in/i, /^c/i, /^rd/i];
function minorEra(version) {
    const era = MINOR_ERAS.findIndex((rx) => rx.test(version));
    return era === -1 ? MINOR_ERAS.length : era;
}

function rank(category) {
    const i = CATEGORY_ORDER.indexOf(category);
    return i === -1 ? CATEGORY_ORDER.length : i;
}

function byMinorOrder(a, b) {
    return minorEra(a.version) - minorEra(b.version) || compareVersions(a.version, b.version);
}

// On a phone or tablet, a version's clients with touch support come first (tested, then controls), so the one picked by
// default can be played there; elsewhere the order is unchanged
function byLauncherOrder(a, b) {
    return Boolean(gameLink(b)) - Boolean(gameLink(a)) ||
        rank(a.category) - rank(b.category) || compareVersions(a.version, b.version) || String(a.title).localeCompare(String(b.title));
}

// clients.json says which versions are main ones and which clients are off, so Edit in the admin panel decides and
// the built-in list only fills in until it has loaded. Without that (an older clients.json) the list stays as it is.
// Returns the ids of the clients that are off.
function applyCatalog(data) {
    const off = new Set(Array.isArray(data.off) ? data.off : []);
    const majors = (Array.isArray(data.majors) ? data.majors : []).filter((m) =>
        m && typeof m.id === 'string' && typeof m.mc === 'string' && lineOf(m.mc));
    if (!majors.length) return off;
    const lines = new Set(majors.map((m) => lineOf(m.mc)));
    Object.keys(launcherGames).forEach((line) => {
        if (lines.has(line)) return;
        // No longer a main version: what it listed goes to Minor Versions, under its version's name
        minorGames.push(...launcherGames[line].games.map((game) => (
            /^Vanilla/.test(game.title) ? { ...game, title: 'Eaglercraft ' + game.version } : game)));
        delete launcherGames[line];
    });
    majors.forEach((m) => {
        const line = lineOf(m.mc);
        if (!launcherGames[line]) launcherGames[line] = { title: lineTitle(m.mc), games: [] };
        launcherGames[line].title = lineTitle(m.mc);
        const row = { id: m.id, title: m.label || m.name || m.id, name: m.name, version: m.mc, icon: GRASS, category: m.category };
        if (!launcherGames[line].games.some((game) => game.id === m.id)) launcherGames[line].games.push(row);
    });
    if (!launcherGames[activeLauncher] && !sidebarItem(activeLauncher)) {
        activeLauncher = launcherGames[DEFAULT_LAUNCHER] ? DEFAULT_LAUNCHER : Object.keys(launcherGames).sort(compareVersions)[0];
    }
    return off;
}

// Over Cloudflare's daily limit (Error 1027) or rate limited (429): the site is busy. Say so once, keep what's
// on screen (the saved sidebar and the built-in list), and try again later, waiting longer each time.
// Beats stop for this tab: they'd only add to it.
const BUSY_RETRY_MS = [60000, 120000, 300000, 600000, 900000];
const BUSY_TRIES = 8;
let busyToastShown = false;
class SiteBusy extends Error {}
async function playFetch(path) {
    const response = await fetch(PLAY_BASE + path, { cache: 'no-cache' });
    if (response.ok) return response;
    // Error 1027 is looked for whatever the status (it can come as a 429 or a 5xx), as the beats and the panel do
    let busy = response.status === 429, dailyLimit = false;
    if (busy || response.status >= 500) {
        try {
            dailyLimit = /\b1027\b/.test(await response.text());
            busy = busy || dailyLimit;
        } catch (error) { /* unreadable: an ordinary error (or a plain 429) */ }
    }
    if (!busy) throw new Error('HTTP ' + response.status);
    beatsLimited();
    if (!busyToastShown) {
        busyToastShown = true;
        // Error 1027 is Cloudflare's daily request limit (Workers Free), which resets at midnight UTC
        showToast(dailyLimit ? say('site.dailyLimit', 'The site has reached its daily limit. Games are back at 00:00 UTC.')
            : say('site.busy', 'The site is busy right now, try again in a few minutes.'), say('site.busyTitle', 'Busy'));
    }
    throw new SiteBusy('HTTP ' + response.status);
}
// true when it will try again
function retryWhenBusy(error, tries, again) {
    if (!(error instanceof SiteBusy) || tries + 1 >= BUSY_TRIES) return false;
    setTimeout(() => again(tries + 1), BUSY_RETRY_MS[Math.min(tries, BUSY_RETRY_MS.length - 1)]);
    return true;
}

async function loadClients(tries = 0) {
    try {
        let data;
        try {
            const response = await playFetch(XL_CONFIG.CLIENTS_INDEX);
            data = await response.json();
        } catch (error) {
            // No fetch (a file:// page, or a host with no clients.json): use the list built into config.js
            if (!window.XL_CLIENTS_FALLBACK) throw error;
            data = window.XL_CLIENTS_FALLBACK;
        }
        if (data.wasm && typeof data.wasm === 'object') wasmPolicy = data.wasm;
        const clients = (data.clients || []).filter((client) => client && client.variants);
        const off = applyCatalog(data);
        unbuiltGames = (Array.isArray(data.unbuilt) ? data.unbuilt : []).filter((c) => c && typeof c.id === 'string' && typeof c.mc === 'string' && !off.has(c.id))
            .map((c) => ({ id: c.id, title: String(c.name || c.id), version: c.mc, author: String(c.author || ''), icon: GRASS, category: c.category }));
        // A new main version: a sidebar entry of its own, before its clients are sorted in
        clients.forEach((client) => {
            const line = lineOf(String(client.mc || ''));
            if (client.major === true && line && !launcherGames[line]) launcherGames[line] = { title: lineTitle(String(client.mc)), games: [] };
        });
        clients.forEach((client) => {
            const launcher = launcherFor(String(client.mc || ''));
            const variants = {};
            ['js', 'wasm'].forEach((build) => {
                const path = client.variants[build] && client.variants[build].path;
                if (typeof path === 'string' && PATH_RX.test(path) && !path.split('/').includes('..')) variants[build] = path;
            });
            if (!variants.js && !variants.wasm) return;
            // each build's own touch state (a build can differ from the client's), else the client's
            const touchByBuild = {};
            ['js', 'wasm'].forEach((build) => {
                const state = client.variants[build] && client.variants[build].touch;
                if (variants[build] && TOUCH_STATES.includes(state)) touchByBuild[build] = state;
            });
            const game = {
                id: client.id,
                title: (launcher && client.label) || client.name,   // a label like "Vanilla" only reads under its version
                name: client.name,
                version: client.mc,
                author: client.author || '',
                icon: typeof client.icon === 'string' && PATH_RX.test(client.icon) ? PLAY_BASE + client.icon : GRASS,
                category: client.category,
                features: client.features || {},
                touchByBuild,
                credits: cleanCredits(client.credits),
                licence: client.licence,
                source: client.source_url,
                variants,
                // Size and last update of each build, for the Details dialog
                buildInfo: Object.fromEntries(['js', 'wasm'].filter((build) => variants[build]).map((build) => {
                    const v = client.variants[build] || {};
                    return [build, { size: Number.isFinite(v.size) && v.size > 0 ? v.size : 0, updated: typeof v.updated === 'string' ? v.updated.slice(0, 10) : '',
                        ...(typeof infoBuildChecksum === 'function' ? infoBuildChecksum(v) : {}) }];      // its main file and SHA-256 (js/info.js), for Details
                })),
                warning: typeof infoWarningText === 'function' ? infoWarningText(client.warning) : ''      // clients.json warning (js/info.js): Details and before its first start
            };
            const games = launcher ? launcherGames[launcher].games : minorGames;
            let i = games.findIndex((g) => g.id === game.id);
            // The same version under another id: it takes the place of the "Coming soon" row
            if (i === -1 && !launcher) i = games.findIndex((g) => !g.variants && g.version === game.version);
            if (i === -1) games.push(game);
            else games[i] = game;
        });
        // "Coming soon" rows for a client that's now off, or that is hosted and has gone to another version
        const hosted = new Set(clients.map((client) => client.id));
        const stale = (game) => !game.variants && (off.has(game.id) || hosted.has(game.id));
        Object.values(launcherGames).forEach((launcher) => { launcher.games = launcher.games.filter((game) => !stale(game)); });
        minorGames.splice(0, minorGames.length, ...minorGames.filter((game) => !stale(game)));
        minorGames.sort(byMinorOrder);
        Object.values(launcherGames).forEach((launcher) => { launcher.games.sort(byLauncherOrder); });
        renderSidebar();
        resumeSection();
        renderBuildHint();
        renderGameCredits();
        // The Legal page's list of games with their sources and licences (js/legal.js)
        window.XL_CLIENTS = clients;
        document.dispatchEvent(new CustomEvent('xl-clients', { detail: { clients } }));
        linkSettled();
    } catch (error) {
        console.warn('Clients unavailable, showing the list only:', error);
        if (!retryWhenBusy(error, tries, loadClients)) linkSettled();
    }
    if (tries === 0) landingSettled();
}

// Banners, notifications, default servers and credits from the admin panel: PLAY_BASE + site.json
// (served next to the clients). It's checked again here, and if it can't load there are simply no
// banners or notifications and the credits written in index.html stay.
// site-rules:start (same rules as the play Worker and the admin panel)
const SITE_ID_RX = /^[a-z0-9-]{1,40}$/;
const SITE_WSS_RX = /^wss:\/\/[a-z0-9.-]{1,253}(:[0-9]{1,5})?(\/[A-Za-z0-9._~\/-]{0,100})?$/i;
const SITE_DISCORD_RX = /^[A-Za-z0-9-]{2,32}$/;
const SITE_HEAD_RX = /^[A-Za-z0-9_]{1,16}$/;
const SITE_EMAIL_RX = /^[^\s@<>"?&,;%#\/:]+@[^\s@<>"?&,;%#\/:]+\.[^\s@<>"?&,;%#\/:]+$/;
const SITE_BAD_RX = /[\u0000-\u001f\u007f-\u009f\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u2028-\u202e\u2060-\u206f\u2800\u3164\ufeff\uffa0\ufff0-\ufffb]|^\s*[\ufe00-\ufe0f]|\udb40[\udc00-\uddef]/;
const SITE_PRIVATE_RX = /(^|\.)(localhost|local|lan|internal|intranet|home\.arpa)$/;
const BANNER_BUTTONS = { server: 'Copy address', discord: 'Join Discord', link: 'Open', news: 'Read more' };
// The default button names (the play Worker fills them in when the panel leaves one empty) in the page's language
const BANNER_BUTTON_KEYS = new Map([['Copy address', 'banner.copy'], ['Join Discord', 'banner.discord'], ['Open', 'banner.open'],
    ['Read more', 'banner.more'], ['Play now', 'banner.play']]);
const bannerButtonText = (text) => (BANNER_BUTTON_KEYS.has(text) ? say(BANNER_BUTTON_KEYS.get(text), text) : text);
const BANNER_DISMISS_KEY = 'bannersDismissed';
const BANNER_DISMISS_MS = 7 * 24 * 60 * 60 * 1000;
const BANNER_ROTATE_MS = 8000;
const SVG_NS = 'http://www.w3.org/2000/svg';
const NOTICE_LEVELS = ['info', 'update', 'warning'];
const NOTICE_DISMISS_KEY = 'noticesDismissed';
const NOTICE_REMEMBER = 200;       // ids kept in this browser, the newest ones
const NOTICE_MAX_SHOWN = 3;
const SITE_REFRESH_MS = 5 * 60 * 1000;
const SIDEBAR_CLIENT_RX = /^[a-z0-9][a-z0-9._-]{1,60}$/;
const SITE_LINE_RX = /^(\d{1,4}\.\d{1,4}|[1-9]\d{1,3})$/;      // a version line of the automatic sidebar ("1.8", "26")

// trimmed text of min..max characters without control, zero-width or bidi characters, else null
function siteText(value, min, max) {
    if (typeof value !== 'string') return null;
    const text = value.trim();
    return text.length >= min && text.length <= max && !SITE_BAD_RX.test(value) ? text : null;
}

// A host every player can reach, never this machine or a local network. Takes the name URL() reports.
function sitePublicHost(hostname) {
    const host = hostname.toLowerCase().replace(/\.$/, '');
    if (!host.includes('.') || host.includes(':') || host.includes('[') || SITE_PRIVATE_RX.test(host)) return false;
    if (!/^(\d+|0x[0-9a-f]*)$/.test(host.slice(host.lastIndexOf('.') + 1))) return true;
    const ip = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);
    if (!ip) return false;
    const a = Number(ip[1]), b = Number(ip[2]);
    return !(a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
             (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 198 && (b === 18 || b === 19)));
}

function siteWss(value) {
    if (typeof value !== 'string' || value.length > 400 || SITE_BAD_RX.test(value)) return null;
    const match = SITE_WSS_RX.exec(value);
    if (!match || (match[1] && !(Number(match[1].slice(1)) >= 1 && Number(match[1].slice(1)) <= 65535))) return null;
    const host = value.slice(6).split(/[:/]/)[0].toLowerCase();
    if (host.startsWith('.') || host.startsWith('-') || host.endsWith('-') || host.includes('..')) return null;
    try {
        return new URL(value).hostname === host && sitePublicHost(host) ? value : null;
    } catch (error) {
        return null;
    }
}

function siteLink(value) {
    if (typeof value !== 'string' || value.length > 300 || SITE_BAD_RX.test(value) || /\s/.test(value) || !/^https:\/\//i.test(value)) return null;
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password && sitePublicHost(url.hostname) && url.href.length <= 300 ? url.href : null;
    } catch (error) {
        return null;
    }
}

function cleanSiteNotice(n) {
    if (!n || typeof n !== 'object' || typeof n.id !== 'string' || !SITE_ID_RX.test(n.id) || !NOTICE_LEVELS.includes(n.level)) return null;
    const title = siteText(n.title, 1, 60);
    const text = n.text == null ? '' : siteText(n.text, 0, 300);
    const label = n.link_label == null ? '' : siteText(n.link_label, 0, 24);
    if (title === null || text === null || label === null) return null;
    const link = n.link == null || n.link === '' ? '' : siteLink(n.link);
    if (link === null) return null;
    if (n.dismissible != null && typeof n.dismissible !== 'boolean') return null;
    const auto = n.auto_dismiss == null ? 0 : n.auto_dismiss;
    if (!Number.isInteger(auto) || auto < 0 || auto > 3600) return null;
    return { id: n.id, level: n.level, title, text, link, link_label: link ? label : '', dismissible: n.dismissible === true, auto_dismiss: auto,
             ...(n.repeat === true && n.dismissible === true ? { repeat: true } : {}) };      // Development site: like a tip (js/tips.js)
}

// The saved sidebar's sections, or null with none or the wrong shape. A section that breaks a rule is left out.
function cleanSiteSidebar(sidebar) {
    if (!sidebar || typeof sidebar !== 'object' || !Array.isArray(sidebar.items)) return null;
    const seen = new Set();
    return sidebar.items.slice(0, 30).map((item) => {
        if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !SITE_ID_RX.test(item.id) || seen.has(item.id)) return null;
        const label = siteText(item.label, 1, 24);
        if (label === null || (item.kind !== 'direct' && item.kind !== 'folder')) return null;
        if (!Array.isArray(item.clients) || item.clients.length > 40 || new Set(item.clients).size !== item.clients.length) return null;
        if (!item.clients.every((id) => typeof id === 'string' && SIDEBAR_CLIENT_RX.test(id))) return null;
        const fallback = item.default_client == null ? null : item.default_client;
        if (fallback !== null && (item.kind !== 'direct' || !item.clients.includes(fallback))) return null;
        seen.add(item.id);
        return { id: item.id, label, kind: item.kind, clients: [...item.clients], ...(fallback !== null ? { default_client: fallback } : {}) };
    }).filter(Boolean);
}

// Where the launcher opens: 'latest', one of the cleaned sections, or with none of those a version line. Anything else: latest.
// The lower sidebar: Discord, Credits, Settings and links, in the admin's order. Without Settings it's not used at all.
function cleanSiteBottom(list) {
    if (!Array.isArray(list)) return null;
    const seen = new Set(), out = [];
    list.slice(0, 8).forEach((it) => {
        if (!it || typeof it !== 'object' || typeof it.id !== 'string' || !SITE_ID_RX.test(it.id) || seen.has(it.id)) return;
        const label = siteText(it.label, 1, 24);
        if (label === null) return;
        let target = null;
        if (it.id === 'discord') target = typeof it.target === 'string' && SITE_DISCORD_RX.test(it.target) ? it.target : null;
        else if (it.id !== 'credits' && it.id !== 'settings') { target = siteLink(it.target); if (target === null) return; }
        seen.add(it.id);
        out.push({ id: it.id, enabled: it.id === 'settings' || it.enabled === true, label, target });
    });
    return seen.has('settings') ? out : null;
}
function cleanSiteDefaults(sidebar, items) {
    const page = sidebar && typeof sidebar === 'object' ? sidebar.default_page : null;
    const known = typeof page === 'string' && (items && items.length ? items.some((item) => item.id === page) : SITE_LINE_RX.test(page));
    const bottom = sidebar && typeof sidebar === 'object' ? cleanSiteBottom(sidebar.bottom) : null;
    return { page: known ? page : 'latest', always: Boolean(sidebar) && sidebar.default_always === true, bottom };
}
// site-rules:end

function cleanSiteBanner(b) {
    if (!b || typeof b !== 'object' || typeof b.id !== 'string' || !SITE_ID_RX.test(b.id) || typeof b.type !== 'string' || !Object.prototype.hasOwnProperty.call(BANNER_BUTTONS, b.type)) return null;
    if (b.kind !== 'regular' && b.kind !== 'sponsored') return null;
    const title = siteText(b.title, 1, 60);
    const text = b.text == null ? '' : siteText(b.text, 0, 200);
    const button = b.button == null ? '' : siteText(b.button, 0, 24);
    if (title === null || text === null || button === null) return null;
    let target = null;
    if (b.type === 'server') target = siteWss(b.target);
    else if (b.type === 'discord') target = typeof b.target === 'string' && SITE_DISCORD_RX.test(b.target) ? b.target : null;
    else if (b.type === 'news' && (b.target == null || b.target === '')) target = '';
    else target = siteLink(b.target);
    if (target === null) return null;
    const launch = b.type === 'server' && b.action === 'launch';
    const placement = b.type === 'news' ? 'featured' : b.placement == null ? 'top' : b.placement;
    if (!['top', 'featured', 'both'].includes(placement)) return null;
    const date = b.type === 'news' && typeof b.date === 'string' && Number.isFinite(Date.parse(b.date)) ? b.date : '';
    return { id: b.id, kind: b.kind, type: b.type, title, text, button: button || (launch ? 'Play now' : BANNER_BUTTONS[b.type]), target, launch, placement, date };
}

function cleanSitePerson(p) {
    if (!p || typeof p !== 'object') return null;
    const name = siteText(p.name, 1, 32);
    const title = p.title == null ? '' : siteText(p.title, 0, 40);
    if (name === null || title === null) return null;
    const tags = Array.isArray(p.tags) ? p.tags.slice(0, 6).map((tag) => siteText(tag, 1, 40)).filter(Boolean) : [];
    const email = siteText(p.email, 1, 100);
    return {
        name, title, tags,
        head: typeof p.mc_head === 'string' && SITE_HEAD_RX.test(p.mc_head) ? p.mc_head : null,
        email: email && SITE_EMAIL_RX.test(email) ? email : null,
        discord: siteText(p.discord, 1, 40),
        // Partners (2026-12-16): an uploaded icon (a small PNG, JPEG or WebP data: URL, never fetched), an https link, the owner
        icon: typeof p.icon === 'string' && p.icon.length <= 22000 && PARTNER_ICON_RX.test(p.icon) ? p.icon : null,
        link: siteLink(p.link),
        owner: siteText(p.owner, 1, 32)
    };
}
const PARTNER_ICON_RX = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

function cleanSiteCredits(credits) {
    if (!credits || typeof credits !== 'object' || !Array.isArray(credits.sections)) return [];
    let people = 0;
    return credits.sections.slice(0, 10).map((section) => {
        if (!section || typeof section !== 'object' || !Array.isArray(section.people)) return null;
        const title = section.title == null ? '' : siteText(section.title, 0, 40);
        if (title === null) return null;
        const list = [];
        section.people.forEach((p) => {
            const person = people < 40 ? cleanSitePerson(p) : null;
            if (person) { list.push(person); people++; }
        });
        return { title, divider: section.divider !== false, partners: section.layout === 'partners', people: list };
    }).filter(Boolean);
}


// Blocky icons for banners and notifications, drawn from rows of pixels
const PIXEL_ICONS = {
    server: ['#######', '#.#...#', '#######', '.......', '#######', '#.#...#', '#######'],
    discord: ['.#####.', '#######', '##.#.##', '#######', '###.###', '.#...#.'],
    link: ['...####', '.....##', '....#.#', '...#..#', '..#....', '.#.....', '#......'],
    prev: ['...#', '..##', '.###', '..##', '...#'],
    next: ['#...', '##..', '###.', '##..', '#...'],
    close: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#'],
    info: ['.##.', '.##.', '....', '###.', '.##.', '.##.', '####'],
    update: ['...#...', '..###..', '.#####.', '#######', '..###..', '..###..', '..###..'],
    warning: ['##', '##', '##', '##', '..', '##'],
    down: ['#######', '.#####.', '..###..', '...#...']
};
function pixelIcon(kind) {
    const rows = PIXEL_ICONS[kind];
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', `0 0 ${Math.max(...rows.map((row) => row.length))} ${rows.length}`);
    svg.setAttribute('fill', 'currentColor');
    svg.setAttribute('shape-rendering', 'crispEdges');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(SVG_NS, 'path');
    path.setAttribute('d', rows.flatMap((row, y) => [...row].map((pixel, x) => (pixel === '#' ? `M${x} ${y}h1v1h-1z` : ''))).join(''));
    svg.appendChild(path);
    return svg;
}

// ---- Banners on the Play page: one at a time, dots and arrows to switch, auto-advance
let siteServerAddrs = new Set();
let banners = [];                  // placement top or both: the strip under the tabs
let featuredBanners = [];          // placement featured or both: the section below the panorama
let bannerIndex = 0;
let bannerTimer = null;
let bannerPaused = false;
const bannerBox = document.getElementById('siteBanners');

function dismissedBanners() {
    try {
        const saved = JSON.parse(storage.getItem(BANNER_DISMISS_KEY) || '{}');
        return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    } catch (error) {
        return {};
    }
}

function dismissBanner(id) {
    const saved = dismissedBanners(), now = Date.now();
    Object.keys(saved).forEach((key) => { if (!(now - saved[key] < BANNER_DISMISS_MS)) delete saved[key]; });
    saved[id] = now;
    storage.setItem(BANNER_DISMISS_KEY, JSON.stringify(saved));
    banners = banners.filter((b) => b.id !== id);
    if (bannerIndex >= banners.length) bannerIndex = 0;
    renderBanner();
}

// "Play now" on a server banner: vanilla 1.8 opens in the launcher and joins it. The runtime reads the
// address from this tab's sessionStorage once; it never goes in a link. A launch that never reached a game (the kill
// switch's page, a failed load) has left it there, and it must not go to whatever is played next.
function forgetJoin() {
    try {
        sessionStorage.removeItem('xl-join');
    } catch (error) { /* storage blocked: nothing was left either */ }
}

function launchServer(banner) {
    const all = Object.keys(launcherGames).flatMap(gamesFor);
    const game = all.find((g) => g.id === 'eaglercraftx-1.8' && playLink(g));
    if (!game) {
        showToast(say('game.unavailableNow', "This game isn't available right now."));
        return;
    }
    if (gameStopped(game)) {
        const maintenance = siteStatus.maintenance === true;
        showDialog({
            title: maintenance ? say('status.maintenance', 'Down for maintenance') : say('status.unavailable', 'This client is unavailable'),
            text: (typeof siteStatus.message === 'string' && siteStatus.message) || (maintenance ? say('status.checkBack', 'Please check back soon.') : say('status.tryAnother', 'Try another client for now.')),
            buttons: [{ label: say('dialog.ok', 'OK'), value: true, primary: true }]
        });
        return;
    }
    // Phase 2: the play host can't read this tab's sessionStorage, so the link carries the banner's id, which the runtime
    // looks up in site.json (only a launch banner, only when the launcher sent the player): never the address itself
    if (PLAY_ORIGIN) {
        goTop(playTopLink(game, { join: banner.id }));
        return;
    }
    try {
        sessionStorage.setItem('xl-join', banner.target);
    } catch (error) {
        showToast(say('join.startFailed', "Couldn't start it. The address is {addr}", { addr: banner.target }));
        return;
    }
    openGame(playLink(game), game, false, true);
}

async function bannerAction(banner) {
    if (banner.type !== 'server') return;
    if (banner.launch) return launchServer(banner);
    const known = siteServerAddrs.has(banner.target.toLowerCase().replace(/\/+$/, ''));
    try {
        await navigator.clipboard.writeText(banner.target);
        showToast(known ? say('banner.copiedKnown', "{addr} is copied, and it's already in the Multiplayer list of most clients.", { addr: banner.target })
            : say('banner.copied', '{addr} is copied. Add it in Multiplayer.', { addr: banner.target }), say('home.copied', 'Copied'), 'check');
    } catch (error) {
        showToast(say('home.copyFailed', 'Couldn\'t copy it. The address is {addr}', { addr: banner.target }));
    }
}

// The button of a banner or a Featured card: server banners copy or launch, the others are links
function bannerControl(banner, className, placement) {
    let action;
    if (banner.type === 'server' || banner.type === 'discord') {
        action = document.createElement('button');
        action.type = 'button';
        action.addEventListener('click', () => (banner.type === 'discord' ? discordPopup(banner.target) : bannerAction(banner)));
    } else {
        action = document.createElement('a');
        action.href = banner.target;
        action.target = '_blank';
        action.rel = 'noopener noreferrer';
    }
    action.addEventListener('click', () => beatOnce(placement === 'featured' ? 'fc' : 'bc', banner.id));
    action.className = className;
    action.textContent = bannerButtonText(banner.button);
    return action;
}

function scheduleBanner() {
    clearTimeout(bannerTimer);
    if (banners.length > 1 && !bannerPaused) {
        bannerTimer = setTimeout(() => showBanner(bannerIndex + 1), BANNER_ROTATE_MS);
    }
}

function showBanner(index) {
    if (!banners.length) return;
    bannerIndex = (index + banners.length) % banners.length;
    renderBanner();
}

function renderBanner() {
    bannerBox.replaceChildren();
    bannerBox.hidden = !banners.length;
    if (!banners.length) return clearTimeout(bannerTimer);
    const banner = banners[bannerIndex];
    if (document.visibilityState === 'visible') beatOnce('bi', banner.id);

    const card = document.createElement('article');
    card.className = 'siteBanner' + (banner.kind === 'sponsored' ? ' is-sponsored' : '');
    card.setAttribute('aria-label', banner.kind === 'sponsored' ? say('banner.ad', 'Advertisement') : say('banner.announcement', 'Announcement'));
    const icon = document.createElement('span');
    icon.className = 'siteBannerIcon is-' + banner.type;
    icon.appendChild(pixelIcon(banner.type));

    const body = document.createElement('div');
    body.className = 'siteBannerBody';
    if (banner.kind === 'sponsored') {
        const label = document.createElement('span');
        label.className = 'siteBannerLabel';
        label.textContent = say('banner.adLabel', 'Ad');
        body.appendChild(label);
    }
    const title = document.createElement('strong');
    title.className = 'siteBannerTitle';
    title.textContent = banner.title;
    body.appendChild(title);
    if (banner.text) {
        const text = document.createElement('p');
        text.className = 'siteBannerText';
        text.textContent = banner.text;
        text.title = banner.text;
        body.appendChild(text);
    }

    const action = bannerControl(banner, 'smallPlayButton siteBannerButton', 'top');

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'siteBannerClose';
    close.title = say('banner.hide', 'Hide this for a week');
    close.setAttribute('aria-label', close.title);
    close.appendChild(pixelIcon('close'));
    close.addEventListener('click', () => dismissBanner(banner.id));

    card.append(icon, body);
    if (banners.length > 1) {
        const nav = document.createElement('div');
        nav.className = 'siteBannerNav';
        const arrow = (kind, step, label) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'siteBannerArrow';
            button.setAttribute('aria-label', label);
            button.appendChild(pixelIcon(kind));
            button.addEventListener('click', () => showBanner(bannerIndex + step));
            return button;
        };
        nav.appendChild(arrow('prev', -1, say('banner.prev', 'Previous')));
        banners.forEach((b, i) => {
            const dot = document.createElement('button');
            dot.type = 'button';
            dot.className = 'siteBannerDot' + (i === bannerIndex ? ' is-current' : '');
            dot.setAttribute('aria-label', say('banner.show', 'Show {i} of {total}', { i: i + 1, total: banners.length }));
            if (i === bannerIndex) dot.setAttribute('aria-current', 'true');
            dot.addEventListener('click', () => showBanner(i));
            nav.appendChild(dot);
        });
        nav.appendChild(arrow('next', 1, say('banner.next', 'Next')));
        card.appendChild(nav);
    }
    card.append(action, close);
    bannerBox.appendChild(card);
    scheduleBanner();
}

['mouseenter', 'focusin'].forEach((type) => bannerBox.addEventListener(type, () => {
    bannerPaused = true;
    clearTimeout(bannerTimer);
}));
['mouseleave', 'focusout'].forEach((type) => bannerBox.addEventListener(type, (event) => {
    if (type === 'focusout' && bannerBox.contains(event.relatedTarget)) return;
    if (type === 'focusout' && bannerBox.matches(':hover')) return;
    bannerPaused = false;
    scheduleBanner();
}));

// ---- Featured section: below the panorama on the Play page, scroll down to reach it. With nothing
// to feature the page doesn't scroll and looks as if the section weren't there.
const playPanel = document.getElementById('playPanel');
const featuredBox = document.getElementById('siteFeatured');
const featuredList = document.getElementById('featuredList');
const featuredHint = document.getElementById('featuredHint');
featuredHint.appendChild(pixelIcon('down'));

// A Featured card counts as seen once it has actually been scrolled to
const featuredSeen = 'IntersectionObserver' in window ? new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
        if (entry.isIntersecting) beatOnce('bf', entry.target.dataset.bannerId);
    });
}, { threshold: 0.5 }) : { observe(card) { beatOnce('bf', card.dataset.bannerId); }, disconnect() {} };

function renderFeatured() {
    featuredSeen.disconnect();
    featuredList.replaceChildren(...featuredBanners.map((banner) => {
        const card = document.createElement('article');
        card.className = 'featuredCard';
        const title = document.createElement('h3');
        title.className = 'featuredTitle';
        title.textContent = banner.title;
        if (banner.kind === 'sponsored') {
            const label = document.createElement('span');
            label.className = 'siteBannerLabel';
            label.textContent = say('banner.adLabel', 'Ad');
            card.appendChild(label);
        }
        card.appendChild(title);
        if (banner.date) {
            const date = document.createElement('time');
            date.className = 'featuredDate';
            date.dateTime = banner.date;
            date.textContent = new Date(banner.date).toLocaleDateString(undefined, { dateStyle: 'long' });
            card.appendChild(date);
        }
        if (banner.text) {
            const text = document.createElement('p');
            text.className = 'featuredText';
            text.textContent = banner.text;
            card.appendChild(text);
        }
        if (banner.target) card.appendChild(bannerControl(banner, 'playButton featuredButton', 'featured'));
        card.dataset.bannerId = banner.id;
        featuredSeen.observe(card);
        return card;
    }));
    featuredBox.hidden = featuredHint.hidden = !featuredBanners.length;
    syncFeaturedHint();
}

// The hint is only for those who haven't scrolled yet
function syncFeaturedHint() {
    featuredHint.classList.toggle('is-scrolled', playPanel.scrollTop > 16);
}

playPanel.addEventListener('scroll', syncFeaturedHint, { passive: true });
featuredHint.addEventListener('click', () => {
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('reduce-motion');
    // Only this panel: scrollIntoView would move the page sideways too when the page is wider than the window
    const top = playPanel.scrollTop + featuredBox.getBoundingClientRect().top - playPanel.getBoundingClientRect().top;
    playPanel.scrollTo({ top, behavior: calm ? 'auto' : 'smooth' });
});

// ---- Notifications: small cards in the top-right corner, above everything, also a running game.
// Only the cards take clicks. Cards stay put across refreshes, so a timer isn't restarted by one.
const noticeBox = document.getElementById('siteNotices');
const heroTitle = document.getElementById('heroTitle');
const noticeCards = new Map();     // id -> {notice, el, left, started, timer, hover}
const noticesGone = new Set();     // closed in this tab, even if the browser won't store it
// Development site (Preston, 2026-12-16: "we also have a notif system (Content>notifications) somehow merge it with the tip
// system"): the panel's notifications sit in the tip stack (js/tips.js), bottom right, below the tips, instead of the top
// right. They keep their level, link, auto-dismiss and close rules, and still show over a running game (tips don't). One set
// as "Like a tip" (repeat) comes back every visit until "Don't show again"; X and its timer close it for that visit only.
const NOTICES_IN_TIPS = SITE_ROLE === 'testing';
const noticesClosedNow = new Set();     // repeat notifications closed for this page load
let noticeList = [];

function dismissedNotices() {
    try {
        const saved = JSON.parse(storage.getItem(NOTICE_DISMISS_KEY) || '{}');
        return saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {};
    } catch (error) {
        return {};
    }
}

function rememberNotice(id) {
    noticesGone.add(id);
    try {
        const saved = dismissedNotices();
        saved[id] = Date.now();
        const newest = Object.entries(saved).sort((a, b) => b[1] - a[1]).slice(0, NOTICE_REMEMBER);
        storage.setItem(NOTICE_DISMISS_KEY, JSON.stringify(Object.fromEntries(newest)));
    } catch (error) { /* it stays gone until this tab closes */ }
}

// A timer doesn't run while nobody can see the card: a hidden tab, or a game fullscreened over it
function noticesUnseen() {
    return document.visibilityState !== 'visible' || (document.fullscreenElement && !document.fullscreenElement.contains(noticeBox));
}

function syncNoticeTimer(card) {
    if (!card.left) return;
    if (noticesUnseen() || card.hover) {
        if (card.started) {
            clearTimeout(card.timer);
            card.left = Math.max(1, card.left - (Date.now() - card.started));
            card.started = 0;
        }
    } else if (!card.started) {
        card.started = Date.now();
        card.timer = setTimeout(() => closeNotice(card.notice.id), card.left);
    }
    card.el.classList.toggle('is-paused', !card.started);
}

// The tip stack closed one (js/tips.js): "Don't show again", or any close of a regular one, is for good, as at the top
// right; X or the timer on a repeat one is for this page load only
function noticeLeftStack(notice, how) {
    if (how === 'never' || !notice.repeat) rememberNotice(notice.id);
    else noticesClosedNow.add(notice.id);
    noticeList = noticeList.filter((n) => n.id !== notice.id);
    const card = noticeCards.get(notice.id);
    if (card) card.el.remove();
    noticeCards.delete(notice.id);
    fillNotices();
    if (!gameOverlay.hidden) focusGame();
}

function removeNoticeCard(id) {
    const card = noticeCards.get(id);
    if (!card) return;
    if (NOTICES_IN_TIPS && typeof tipsDetach === 'function') tipsDetach(id);
    clearTimeout(card.timer);
    card.el.remove();
    noticeCards.delete(id);
}

function closeNotice(id) {
    rememberNotice(id);
    noticeList = noticeList.filter((n) => n.id !== id);
    removeNoticeCard(id);
    fillNotices();
}

function addNoticeCard(notice) {
    const el = document.createElement('article');
    el.className = 'siteNotice is-' + notice.level;
    el.setAttribute('role', notice.level === 'warning' ? 'alert' : 'status');
    const icon = document.createElement('span');
    icon.className = 'siteNoticeIcon';
    icon.appendChild(pixelIcon(notice.level));
    const body = document.createElement('div');
    body.className = 'siteNoticeBody';
    const title = document.createElement('strong');
    title.className = 'siteNoticeTitle';
    title.textContent = notice.title;
    body.appendChild(title);
    if (notice.text) {
        const text = document.createElement('p');
        text.className = 'siteNoticeText';
        text.textContent = notice.text;
        body.appendChild(text);
    }
    if (notice.link) {
        const link = document.createElement('a');
        link.className = 'siteNoticeLink';
        link.href = notice.link;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = notice.link_label || say('settings.open', 'Open');
        link.addEventListener('click', () => beatOnce('nc', notice.id));
        body.appendChild(link);
    }
    el.append(icon, body);
    if (notice.dismissible) {
        const close = document.createElement('button');
        close.type = 'button';
        close.className = 'siteNoticeClose';
        close.title = say('credits.close', 'Close');
        close.setAttribute('aria-label', close.title);
        close.appendChild(pixelIcon('close'));
        close.addEventListener('click', () => {
            if (NOTICES_IN_TIPS) tipClose('x', notice.id);
            else closeNotice(notice.id);
            if (!gameOverlay.hidden) focusGame();   // the keyboard goes back to the game
        });
        el.appendChild(close);
    }
    const card = { notice, el, left: notice.auto_dismiss * 1000, started: 0, timer: null, hover: false };
    if (NOTICES_IN_TIPS) {
        el.classList.add('tipStackNotice');
        if (notice.repeat) {
            const never = document.createElement('button');
            never.type = 'button';
            never.className = 'inlineLink noticeNever';
            never.dataset.i18n = 'tip.never';
            never.textContent = say('tip.never', "Don't show again");
            never.addEventListener('click', () => tipClose('never', notice.id));
            body.appendChild(never);
        }
        if (notice.auto_dismiss) {
            const bar = document.createElement('span');
            bar.className = 'siteNoticeTimer';
            bar.style.animationDuration = notice.auto_dismiss + 's';
            el.appendChild(bar);
        }
        noticeCards.set(notice.id, card);
        el.hidden = true;
        document.body.appendChild(el);
        beatOnce('ni', notice.id);
        const item = { id: notice.id, el, ms: notice.auto_dismiss * 1000, closable: notice.dismissible, notice: true,
                       onClose: (how) => noticeLeftStack(notice, how) };
        if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => tipsAttach(item), { once: true });
        else tipsAttach(item);
        return;
    }
    if (notice.auto_dismiss) {
        const bar = document.createElement('span');
        bar.className = 'siteNoticeTimer';
        bar.style.animationDuration = notice.auto_dismiss + 's';
        el.appendChild(bar);
        ['mouseenter', 'focusin'].forEach((type) => el.addEventListener(type, () => { card.hover = true; syncNoticeTimer(card); }));
        ['mouseleave', 'focusout'].forEach((type) => el.addEventListener(type, () => { card.hover = false; syncNoticeTimer(card); }));
    }
    noticeCards.set(notice.id, card);
    noticeBox.appendChild(el);
    beatOnce('ni', notice.id);
    syncNoticeTimer(card);
}

function fillNotices() {
    noticeList.forEach((notice) => {
        if (noticeCards.size < NOTICE_MAX_SHOWN && !noticeCards.has(notice.id)) addNoticeCard(notice);
    });
    noticeBox.hidden = NOTICES_IN_TIPS || !noticeCards.size;
    placeNotices();
}

function applyNotices(raw) {
    const dismissed = dismissedNotices(), seen = new Set();
    noticeList = (Array.isArray(raw) ? raw.slice(0, 20) : []).map(cleanSiteNotice)
        .filter((n) => n && !seen.has(n.id) && seen.add(n.id) && !noticesGone.has(n.id) && !noticesClosedNow.has(n.id) && !(n.id in dismissed));
    noticeCards.forEach((card, id) => {
        const next = noticeList.find((n) => n.id === id);
        if (!next || JSON.stringify(next) !== JSON.stringify(card.notice)) removeNoticeCard(id);
    });
    fillNotices();
}

// In the launcher the cards stay clear of the banner strip (its buttons), of the title when they'd
// reach it and, on a phone, of the tabs. They end above the Play bar, so they can never take its clicks.
// With no room for one card under the title they go back beside or over it: a notification must always show. So on
// very short windows (about 570px high or less) a card can cover the title or the Featured hint, never Play.
// Scrolling down to Featured takes them up with the panorama as far as the top of the page, so they
// don't stay in the middle of the cards. The toast goes below them.
function placeNotices() {
    // Nothing to place: no cards and no banner strip to keep clear of (skips every layout read on scroll and resize)
    if (noticeBox.hidden && !bannerBox.firstElementChild) {
        noticeBox.style.top = '';
        document.documentElement.style.removeProperty('--notices-bottom');
        return;
    }
    let top = null;
    let above = null;       // the same without moving under the title
    let bottom = window.innerHeight - 8;
    if (gameOverlay.hidden) {
        // Above the bottom ad (js/ads.js sets --xl-ad-bottom to its height), on every page
        bottom -= parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--xl-ad-bottom')) || 0;
        const scrolled = playPanel.scrollTop;
        const strip = bannerBox.getBoundingClientRect();
        const header = document.querySelector('.gameHeader').getBoundingClientRect();
        const title = heroTitle.getBoundingClientRect();
        const bar = document.querySelector('.gameSelection').getBoundingClientRect();
        const lift = (value) => (value !== null && scrolled ? Math.max(value - scrolled, playPanel.getBoundingClientRect().top + 8) : value);
        if (strip.height) top = strip.bottom + scrolled + 8;
        else if (header.height && window.matchMedia('(max-width: 760px)').matches) top = header.bottom + 8;
        above = lift(top);
        const left = window.innerWidth - noticeBox.offsetWidth - parseFloat(getComputedStyle(noticeBox).right);
        if (!noticeBox.hidden && title.height && left < title.right + 8) top = title.bottom + scrolled + 8;
        top = lift(top);
        if (bar.height) bottom = bar.top - 8;
    }
    noticeBox.style.top = top === null ? '' : top + 'px';
    if (noticeBox.hidden) {
        document.documentElement.style.removeProperty('--notices-bottom');
        return;
    }
    const first = noticeBox.firstElementChild;
    const need = Math.min(noticeBox.scrollHeight, first ? first.offsetHeight : 0);
    let start = noticeBox.getBoundingClientRect().top;
    if (bottom - start < need) {
        noticeBox.style.top = above === null ? '' : above + 'px';
        start = noticeBox.getBoundingClientRect().top;
    }
    if (bottom - start < need) {
        start = Math.max(8, bottom - need);
        noticeBox.style.top = start + 'px';
    }
    noticeBox.style.maxHeight = Math.max(need, bottom - start) + 'px';
    document.documentElement.style.setProperty('--notices-bottom', noticeBox.getBoundingClientRect().bottom + 'px');
}

// Open launchers get new notifications: site.json again every few minutes, only while the page is
// visible, and nothing but the notifications from it (banners and credits may be in use).
let siteFetched = 0;
let siteRefreshTimer = null;
function scheduleSiteRefresh() {
    clearTimeout(siteRefreshTimer);
    if (document.visibilityState !== 'visible') return;
    siteRefreshTimer = setTimeout(refreshNotices, Math.max(0, siteFetched + SITE_REFRESH_MS - Date.now()));
}

async function refreshNotices() {
    try {
        applyNotices((await fetchSite()).notifications);
    } catch (error) { /* the cards on screen stay; the next round tries again */ }
    scheduleSiteRefresh();
}

function startNotices() {
    document.addEventListener('visibilitychange', () => {
        scheduleSiteRefresh();
        noticeCards.forEach(syncNoticeTimer);
    });
    document.addEventListener('fullscreenchange', () => noticeCards.forEach(syncNoticeTimer));
    // Scrolling, resizing and the observers place them at most once a frame
    let placing = 0;
    const placeSoon = () => {
        if (!placing) placing = requestAnimationFrame(() => { placing = 0; placeNotices(); });
    };
    window.addEventListener('resize', placeSoon);
    new MutationObserver(placeSoon).observe(gameOverlay, { attributes: true, attributeFilter: ['hidden'] });
    const resized = new ResizeObserver(placeSoon);      // also when the strip or its tab goes away
    resized.observe(bannerBox);
    resized.observe(noticeBox);
    resized.observe(heroTitle);                         // also when it comes back with its tab
    playPanel.addEventListener('scroll', placeSoon, { passive: true });
    scheduleSiteRefresh();
}

// ---- Credits page: same cards as the built-in ones in index.html
function renderSiteCredits(sections) {
    if (!sections.some((section) => section.people.length)) return;
    const inner = document.querySelector('#creditsPanel .creditsInner');
    const nodes = [];
    sections.forEach((section) => {
        if (!section.people.length && !section.title) return;
        if (section.title) {
            // With a divider the title sits on the line, also on the first section, where it's the page's heading
            const heading = document.createElement('h2');
            heading.className = section.divider ? 'creditSectionTitle is-lined' : 'creditSectionTitle';
            heading.textContent = section.title;
            nodes.push(heading);
        } else if (nodes.length && section.divider) {
            const divider = document.createElement('hr');
            divider.className = 'creditDivider';
            nodes.push(divider);
        }
        if (section.partners) {
            const grid = document.createElement('div');
            grid.className = 'partnerGrid';
            section.people.forEach((partner) => grid.appendChild(partnerCard(partner)));
            nodes.push(grid);
            return;
        }
        section.people.forEach((person) => {
            const card = document.createElement('article');
            card.className = 'creditCard';
            let head;
            if (person.head) {
                head = document.createElement('img');
                head.src = `https://mc-heads.net/avatar/${person.head}/64`;
                head.alt = say('credits.head', "{name}'s player head", { name: person.head });
                head.width = 96;
                head.height = 96;
            } else {
                head = document.createElement('div');
                head.setAttribute('aria-hidden', 'true');
            }
            head.className = 'creditHead pixelated';

            const text = document.createElement('div');
            text.className = 'creditText';
            if (person.title) {
                const role = document.createElement('p');
                role.className = 'creditRole';
                role.textContent = person.title;
                text.appendChild(role);
            }
            const name = document.createElement('h2');
            name.className = 'creditName';
            name.textContent = person.name;
            text.appendChild(name);
            if (person.tags.length) {
                const badges = document.createElement('ul');
                badges.className = 'creditBadges';
                badges.setAttribute('aria-label', say('credits.also', 'Also'));
                person.tags.forEach((tag) => {
                    const item = document.createElement('li');
                    item.textContent = tag;
                    badges.appendChild(item);
                });
                text.appendChild(badges);
            }
            let email;
            if (person.email) {
                email = document.createElement('a');
                email.href = 'mailto:' + encodeURIComponent(person.email).replace('%40', '@');
                email.className = 'creditEmail';
                email.textContent = person.email;
            } else {
                email = document.createElement('p');
                email.className = 'creditEmail is-empty';
                email.textContent = say('credits.noEmail', 'No email specified');
            }
            text.appendChild(email);
            card.append(head, text);
            nodes.push(card);
        });
    });
    inner.replaceChildren(...nodes);
}

// A partner on the Credits page: a small card (two to a row) with the service's icon, name (a link when there is one),
// its tags, and the owner and how to reach them when the admin panel gives them
function partnerCard(partner) {
    const card = document.createElement('article');
    card.className = 'partnerCard';
    let icon;
    if (partner.icon) {
        icon = document.createElement('img');
        icon.src = partner.icon;
        icon.alt = '';
        icon.width = 56;
        icon.height = 56;
        icon.decoding = 'async';
    } else {
        icon = document.createElement('div');
        icon.setAttribute('aria-hidden', 'true');
    }
    icon.className = 'partnerIcon';
    const text = document.createElement('div');
    text.className = 'partnerText';
    const name = document.createElement('h3');
    name.className = 'partnerName';
    if (partner.link) {
        const a = document.createElement('a');
        a.href = partner.link;
        a.target = '_blank';
        a.rel = 'noopener';
        a.textContent = partner.name;
        a.setAttribute('aria-label', say('credits.partnerLink', '{name} (opens in a new tab)', { name: partner.name }));
        name.appendChild(a);
    } else name.textContent = partner.name;
    text.appendChild(name);
    if (partner.tags.length) {
        const badges = document.createElement('ul');
        badges.className = 'creditBadges partnerBadges';
        partner.tags.forEach((tag) => { const li = document.createElement('li'); li.textContent = tag; badges.appendChild(li); });
        text.appendChild(badges);
    }
    if (partner.owner) {
        const owner = document.createElement('p');
        owner.className = 'partnerOwner';
        owner.textContent = say('credits.partnerOwner', 'Owner: {name}', { name: partner.owner });
        text.appendChild(owner);
    }
    if (partner.email) {
        const email = document.createElement('a');
        email.href = 'mailto:' + encodeURIComponent(partner.email).replace('%40', '@');
        email.className = 'creditEmail partnerContact';
        email.textContent = partner.email;
        text.appendChild(email);
    }
    card.append(icon, text);
    return card;
}

// Kill switch from the admin panel. The Worker enforces it on the game page; this just says so nicely.
function gameStopped(game) {
    if (!siteStatus) return false;
    const blocked = Array.isArray(siteStatus.blocked) ? siteStatus.blocked : [];
    return siteStatus.maintenance === true || blocked.includes(game.id) || blocked.includes(game.id + '/' + buildFor(game));
}

async function fetchSite() {
    siteFetched = Date.now();
    const response = await playFetch('site.json');
    const data = await response.json();
    if (!data || data.v !== 1) throw new Error('unknown site.json');
    consentRegionKnown(response.headers.get('XL-Consent-Region'));
    return data;
}

// The sidebar from site.json. It isn't refreshed while the launcher is open: sections moving under the player's mouse
// would be worse than the next visit bringing the change.
function applySidebar(items, defaults) {
    const next = items && items.length ? items : null;
    const same = JSON.stringify(next) === JSON.stringify(sidebarLayout);
    sidebarDefaults = defaults;
    renderSidebarBottom();
    if (next || defaults.page !== 'latest' || defaults.always || defaults.bottom) {
        storage.setItem(SIDEBAR_KEY, JSON.stringify({ items: next || [], default_page: defaults.page, default_always: defaults.always, bottom: defaults.bottom }));
    } else {
        storage.removeItem(SIDEBAR_KEY);
    }
    if (same) return;
    sidebarLayout = next;
    renderSidebar();
    resumeSection();
}

function loadSavedSidebar() {
    try {
        const saved = JSON.parse(storage.getItem(SIDEBAR_KEY));
        const items = cleanSiteSidebar(saved);
        sidebarLayout = items && items.length ? items : null;
        sidebarDefaults = cleanSiteDefaults(saved, items);
        renderSidebarBottom();
    } catch (error) {
        storage.removeItem(SIDEBAR_KEY);
    }
}

// Puts the lower sidebar in the admin's order and names. Legal, in the foot below it, doesn't move. Nothing saved: as built.
const BOTTOM_BUILT_IN = {
    credits: document.querySelector('.sidebarBottom [data-page="credits"]'),
    settings: document.querySelector('.sidebarBottom [data-page="settings"]')
};
const BOTTOM_NAMES = { credits: 'Credits', settings: 'Settings' };
// The panel's invite (lower sidebar), else config.js DISCORD_INVITE
const CONFIG_DISCORD = typeof XL_CONFIG.DISCORD_INVITE === 'string' && SITE_DISCORD_RX.test(XL_CONFIG.DISCORD_INVITE) ? XL_CONFIG.DISCORD_INVITE : null;
let discordInvite = CONFIG_DISCORD;

// Discord links never open by themselves: a popup offers Copy link, Open Discord or Cancel
async function discordPopup(code) {
    const link = 'https://discord.gg/' + code;
    const { value } = await showDialog({
        title: say('discord.title', 'Join our Discord'),
        text: link,
        buttons: [{ label: say('dialog.cancel', 'Cancel'), value: false }, { label: say('discord.copy', 'Copy link'), value: 'copy' },
            { label: say('discord.open', 'Open Discord'), value: 'open', primary: true }]
    });
    if (value) gaEvent('discord_invite', { action: value });
    if (value === 'open') window.open(link, '_blank', 'noopener,noreferrer');
    else if (value === 'copy') {
        try {
            await navigator.clipboard.writeText(link);
            showToast(say('discord.copied', '{link} is copied.', { link }), say('home.copied', 'Copied'), 'check');
        } catch (error) {
            showToast(say('discord.copyFailed', "Couldn't copy it. The invite is {link}", { link }));
        }
    }
}

function sidebarLinkButton(item) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'sidebarOption';
    button.dataset.sidebarLink = item.id;
    const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    icon.setAttribute('class', 'sidebarIcon');
    icon.setAttribute('viewBox', '0 0 24 24');
    icon.setAttribute('fill', 'none');
    icon.setAttribute('stroke', 'currentColor');
    icon.setAttribute('stroke-width', '2');
    icon.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', 'M14 4h6v6M20 4l-9 9M18 14v6H4V6h6');
    icon.append(path);
    button.append(icon, document.createElement('span'));
    button.addEventListener('click', () => window.open(item.target, '_blank', 'noopener,noreferrer'));
    return button;
}

function renderSidebarBottom() {
    const box = document.querySelector('.sidebarBottom');
    const foot = box.querySelector('.launcherFoot');
    const list = (sidebarDefaults.bottom || Object.keys(BOTTOM_BUILT_IN).map((id) => ({ id, enabled: true, label: BOTTOM_NAMES[id], target: null }))).slice();
    // Texture packs moved from the lower sidebar to Settings (Preston, 2026-11-22): a list saved with it skips it
    for (let i = list.length - 1; i >= 0; i--) if (list[i] && list[i].id === 'packs') list.splice(i, 1);
    box.querySelectorAll('[data-sidebar-link]').forEach((button) => button.remove());
    Object.values(BOTTOM_BUILT_IN).forEach((button) => { button.hidden = true; });
    list.forEach((item) => {
        if (item.id === 'discord') return;
        const button = BOTTOM_BUILT_IN[item.id] || sidebarLinkButton(item);
        button.querySelector('span').textContent = item.label;
        button.hidden = !item.enabled;
        box.insertBefore(button, foot);
    });
    // Settings can't be hidden, and a list without it is never saved or used
    BOTTOM_BUILT_IN.settings.hidden = false;
}

async function loadSite(tries = 0) {
    try {
        const data = await fetchSite();
        siteStatus = data.status && typeof data.status === 'object' ? data.status : null;
        // Mods allowed (admin panel): the mod-capable rows say so once it's known, and again if it changes
        // The main site has no mods for now (Preston, 2026-12-07): "Mods off" there whatever site.json says
        const mods = SITE_ROLE !== 'testing' ? false : data.mods === true ? true : data.mods === false ? false : null;
        if (mods !== siteMods) {
            siteMods = mods;
            if (Object.values(launcherGames).some((launcher) => launcher.games.some(hasMods)) || minorGames.some(hasMods)) {
                refreshGames();
                renderGameCredits();
            }
        }
        if (siteStatus && Array.isArray(siteStatus.wasm_block) && siteStatus.wasm_block.length) {
            refreshGames();      // WASM paused for this browser: Auto now picks JS
            renderBuildHint();
        }
        siteServerAddrs = new Set((Array.isArray(data.servers) ? data.servers : [])
            .filter((s) => s && siteWss(s.addr))
            .map((s) => s.addr.toLowerCase().replace(/\/+$/, '')));
        const dismissed = dismissedBanners(), now = Date.now(), seen = new Set();
        const active = (Array.isArray(data.banners) ? data.banners.slice(0, 20) : []).map(cleanSiteBanner)
            .filter((b) => b && !seen.has(b.id) && seen.add(b.id));
        // The close button is on the strip and hides the strip. Featured has none: it's below the fold, and stays.
        banners = active.filter((b) => b.placement !== 'featured' && !(now - dismissed[b.id] < BANNER_DISMISS_MS));
        featuredBanners = active.filter((b) => b.placement !== 'top');
        bannerIndex = 0;
        renderBanner();
        renderFeatured();
        applyNotices(data.notifications);
        renderSiteCredits(cleanSiteCredits(data.credits));
        // "degraded": the Worker couldn't read its store, which says nothing about the sidebar: this browser's copy stays
        if (data.degraded !== true) {
            const items = cleanSiteSidebar(data.sidebar);
            applySidebar(items, cleanSiteDefaults(data.sidebar, items));
            if (window.XL_BRAND) XL_BRAND.apply(data.branding);       // js/brand.js checks it; an outage keeps this browser's copy too
            setHomeServers(data.featured);       // Home's Featured servers (an outage keeps what's shown)
            applyServerLists(data.serverLists);  // Find more servers (testing, and main once released; left out: the HTML stays)
        }
        beatOptions = { il: settings.inLauncher ? 1 : 0, md: settings.modded ? 1 : 0, fp: settings.featurePorts ? 1 : 0, b: ['auto', 'js', 'wasm'].includes(settings.build) ? settings.build : 'auto' };
        applySiteStage(data.stage);       // the main site's Open Beta or Alpha tag; left out of an outage's answer
        applySiteVersion(data.version);   // the admin panel's Version page: number and tag, both sites
        // Only the testing site: site.json "testers" (sent only by a testing play Worker) and both roles say so
        testerSite(data.testers === 1 && data.role === 'testing' && SITE_ROLE === 'testing');
        // Offline downloads (both sites since 2026-12-16): the clients whose Details get a Download offline button
        offlineIds = new Set((Array.isArray(data.downloads) ? data.downloads.slice(0, 300) : []).filter((id) => typeof id === 'string' && LINK_ID_RX.test(id)));
        startBeats(data.beat);
    } catch (error) {
        console.warn('Site extras unavailable (banners, notifications, credits, sidebar, name and icon):', error);
        retryWhenBusy(error, tries, loadSite);
    }
    if (tries > 0) return;
    startNotices();
    landingSettled();
    linkSettled();
}

// Sidebar Pages (Minor Versions or a saved folder, Credits); null goes back to the launcher view
const PAGES = {
    home: { title: say('nav.home', 'Home'), panel: 'homePanel' },
    minor: { title: say('nav.minor', 'Minor Versions'), panel: 'minorPanel' },
    settings: { title: say('nav.settings', 'Settings'), panel: 'settingsPanel' },
    credits: { title: say('nav.credits', 'Credits'), panel: 'creditsPanel' },
    legal: { title: say('site.legal', 'Legal'), panel: 'legalPanel' },
    // Here too (js/info.js sets the same), so an address or a ?page=guide link can open it before js/info.js has run
    guide: { title: (SITE_ROLE === 'testing' ? say('guide.title.testing', 'Guide & FAQ') : say('guide.title', 'Guide')), panel: 'guidePanel' }
};
// Servers: the Development site only (Preston, 2026-12-16), EaglerList's live list in place of Home's Find more servers
PAGES.servers = { title: say('nav.servers', 'Servers'), panel: 'serversPanel' };
// Ranked: the Development site only (Preston, 2026-12-16), our partner Eaglercraft Ranked's clients
PAGES.ranked = { title: say('nav.ranked', 'Ranked'), panel: 'rankedPanel' };
const mainPage = document.querySelector('.mainPage');
let activePage = null;

function showPage(page) {
    // Favourites moved to Home (2026-12-03): ?page=favourites and anything else asking for it opens Home there
    if (page === 'favourites') { showPage('home'); homeScrollTo('homeFavourites'); return; }
    if (homeKeep && page !== 'home') return;       // landing under Home (underHome): the section changes, Home stays
    const opening = page && page !== activePage;
    activePage = page;
    // Every page is one of the play Worker's beat pages (its BEAT_PAGES; Ranked and Guide too since 2026-12-16)
    beatPage(page || (document.getElementById('installationsPanel').hidden ? 'play' : 'installations'));
    mainPage.classList.toggle('is-page', Boolean(page));
    mainPage.classList.toggle('is-home', page === 'home');
    Object.entries(PAGES).forEach(([name, info]) => {
        document.getElementById(info.panel).hidden = name !== page;
    });
    document.querySelectorAll('[data-page]').forEach((tab) => {
        tab.classList.toggle('selected', tab.dataset.page === page);
    });
    if (page) {
        if (page !== 'home') {         // Home keeps the Play bar, its menus and the first visit's welcome
            setDropdownOpen(false);
            setProfileOpen(false);
        }
        markSelectedLauncher();
        document.getElementById('gameedition').textContent = page === 'minor' && activeFolder ? activeFolder.label : PAGES[page].title;
        if (opening) animateIn(document.getElementById('gameedition'), document.getElementById(PAGES[page].panel));
        if (page === 'minor') showHero();
        if (page === 'home') { renderHome(); loadHomePopular(); }
        if (page === 'servers') loadEaglerList();
    }
    homeVisibility();
    gaScreen();
}

// ---- Page addresses (Preston, 2026-12-16: "give every launcher page its own real URL path", the Development site first).
// With XL_CONFIG.PAGE_PATHS true (config.js itself has no such line: the play Worker inserts it from its PAGE_PATHS var, "on" for the Development site only)
// every page has its own address: Home /, /settings, /credits, /legal, /guide, /minor-versions, the Development site's /servers
// and /ranked, a version of the automatic sidebar /<line> (/1.8, /1.12, /26: the sidebar's own keys) and a section or
// folder saved in the admin panel /s/<id>. Opening one (or reloading) shows that page; moving around updates the address
// (pushState after a click or key, replaceState for anything the launcher does by itself) and Back/Forward go back through
// them (popstate). Old links still work: ?page=x is read as before and its address replaced with the page's path; any other
// query (?client=, ?join=, ?embed=eaglerlist, …) stays exactly as it was. /minor, /favourites and /whats-new are kept as
// shortcuts that open their page (Favourites on Home, What's new over Home) and then show its address. Off (main today):
// nothing here changes the address, and the old ?page= links work as they always did. GA4 (gaScreen) reports these paths
// as page_location while it's on. A game (its overlay) leaves the address alone.
const PAGE_PATHS_ON = XL_CONFIG.PAGE_PATHS === true;
const PAGE_PATH = { home: '/', minor: '/minor-versions', settings: '/settings', credits: '/credits', legal: '/legal', guide: '/guide',
    servers: '/servers', ranked: '/ranked' };
const PAGE_PATH_ALIASES = { '/index.html': 'home', '/minor': 'minor', '/favourites': 'favourites', '/whats-new': 'news' };
const SECTION_PATH_RX = /^\/s\/([a-z0-9-]{1,40})$/;         // SITE_ID_RX
// What an address asks for: { page }, { section } (a sidebar key), or null for anything else
function pathTarget(pathname) {
    const path = String(pathname || '/').replace(/(.)\/+$/, '$1').toLowerCase();
    const page = Object.keys(PAGE_PATH).find((name) => PAGE_PATH[name] === path) || PAGE_PATH_ALIASES[path];
    if (page) return { page };
    if (/^\/[^/]+$/.test(path) && SITE_LINE_RX.test(path.slice(1))) return { section: path.slice(1) };
    const saved = SECTION_PATH_RX.exec(path);
    return saved ? { section: SECTION_PREFIX + saved[1] } : null;
}
// The address of what's on screen, or null for nothing to say (a game, an unknown section)
function screenPath() {
    if (!gameOverlay.hidden) return null;
    if (activePage === 'minor' && activeFolder) return '/s/' + activeFolder.id;
    if (activePage) return PAGES[activePage] && PAGE_PATH[activePage] || null;
    if (!activeLauncher) return null;
    if (activeLauncher.startsWith(SECTION_PREFIX)) return '/s/' + activeLauncher.slice(SECTION_PREFIX.length);
    return SITE_LINE_RX.test(activeLauncher) ? '/' + activeLauncher : null;
}
let pathHold = PAGE_PATHS_ON;         // until the start (below, at the end of this file) has opened what the address asked for
let pathRouting = false;              // opening what Back/Forward asked for: only ever replaces
let pathInputAt = -1e9;               // the last click or key: a change right after one is the player's, so it gets its own entry
['pointerdown', 'keydown'].forEach((type) => document.addEventListener(type, () => { pathInputAt = performance.now(); }, true));
function syncAddress() {
    if (!PAGE_PATHS_ON || pathHold || document.body.classList.contains('is-landing')) return;
    // a section still being looked for (its address was opened before the clients were in): its stand-in isn't the address
    if (!activePage && waitingForLauncher && waitingForLauncher !== activeLauncher && landingWaits > 0) return;
    const path = screenPath();
    if (!path || path === location.pathname) return;
    const push = !pathRouting && performance.now() - pathInputAt < 1500;
    try {
        if (push) history.pushState(null, '', path + location.search);
        else history.replaceState(history.state, '', path + location.search + location.hash);
    } catch (error) { /* the address stays as it was */ }
}
// Opens what an address asked for (the start, and Back/Forward)
function openPathTarget(target) {
    if (target && target.section) {
        openSection(target.section);
        return;
    }
    const page = target && target.page;
    if (page === 'news') {
        showPage('home');
        // js/info.js (openNews) runs after this file, and the start may still show or close its own windows: once it's loaded
        const open = () => setTimeout(() => { if (typeof openNews === 'function') openNews(); }, 400);
        if (document.readyState === 'complete') open();
        else window.addEventListener('load', open, { once: true });
        return;
    }
    if (page === 'minor') activeFolder = null;
    if (page === 'minor') renderMinorVersions();
    showPage(page && (PAGES[page] || page === 'favourites') ? page : 'home');      // a page this site doesn't have: Home
}
if (PAGE_PATHS_ON) window.addEventListener('popstate', () => {
    if (screenPath() === location.pathname) return;       // only the #fragment changed
    const target = pathTarget(location.pathname);
    pathRouting = true;
    pathHold = true;          // the steps on the way (revealLauncher, showPage(null)) aren't the address
    try {
        revealLauncher();
        openPathTarget(target);
    } finally { pathRouting = false; pathHold = false; }
    pathRouting = true;
    try { syncAddress(); } finally { pathRouting = false; }   // an address that isn't a page here becomes the one shown (replaced)
});

// ---- Servers page (Development site only, Preston 2026-12-16): EaglerList's server list for the launcher (their partner kit
// v1). It has no Play buttons: each server has Copy address, and the player uses our own Join a server. The frame loads the
// first time the page opens, in the launcher's theme and language, and grows to the height the list reports. Only
// eaglerlist.net, and only from this frame, is listened to. If the list never reports in (EaglerList hasn't allowed this
// address to frame it yet, or it's down), a short note links to eaglerlist.net instead.
const EAGLERLIST = 'https://eaglerlist.net';
let eaglerListHeard = false, eaglerListTimer = 0;
function eaglerListUrl(frame) {
    const url = new URL(frame.dataset.src);
    if (document.documentElement.getAttribute('data-theme') === 'light') url.searchParams.set('theme', 'light');
    const lang = (document.documentElement.lang || '').slice(0, 2).toLowerCase();
    if (/^(es|pt|fr|de|id)$/.test(lang)) url.searchParams.set('lang', lang);
    return url.href;
}
// On a mirror: no frame (EaglerList's frame-ancestors names only the main site), a note with a link to the main site's
// Servers page (MAIN_URL from the Worker, as the Mirror tag uses) instead
let eaglerListTryAnyway = false;      // Try anyway (Preston, 2026-12-16): load the list on a mirror regardless; if EaglerList
                                      // refuses it, the usual "didn't load here" notice shows after its wait
function serversOnMirror(frame) {
    frame.hidden = true;
    const note = document.getElementById('serversMirror'), link = document.getElementById('serversMirrorMain');
    if (!note || !note.hidden) return;
    if (SITE_ROLE === 'testing' && !OWN_DOMAIN) {        // the Development site's own wording
        const text = note.querySelector('[data-i18n="servers.mirror"]');
        if (text) { text.dataset.i18n = 'servers.dev'; text.textContent = say('servers.dev', "EaglerList's server list doesn't work on the Development site. Open it on the main site, or on EaglerList."); }
    }
    let main = null;
    try {
        const u = new URL(String((OWN_DOMAIN ? XL_CONFIG.MAIN_URL : XL_CONFIG.STABLE_URL) || ''));     // a mirror's main site, or Development's
        if (u.protocol === 'https:' && !u.username && !u.password && u.host !== location.host) main = u.origin + '/?page=servers';
    } catch (error) { /* no main address: the link is left out */ }
    if (main) link.href = main;
    else link.hidden = true;
    note.hidden = false;
    document.getElementById('serversMirrorTry').onclick = () => {
        eaglerListTryAnyway = true;
        note.hidden = true;
        frame.hidden = false;
        loadEaglerList(true);
    };
}
function loadEaglerList(again) {
    const frame = document.getElementById('eaglerlistFrame');
    if (!frame) return;
    // a mirror, or the Development site (Preston, 2026-12-16): EaglerList's list only shows on the main site, so a note says so
    if (!inEmbed() && (OWN_DOMAIN || SITE_ROLE === 'testing') && !eaglerListTryAnyway) return serversOnMirror(frame);
    if (inEmbed()) return;           // EaglerList's portal: never EaglerList inside EaglerList (a note says so instead)
    if (!again && frame.getAttribute('src')) return;
    const next = eaglerListUrl(frame);
    if (frame.getAttribute('src') === next) return;
    frame.setAttribute('src', next);
    clearTimeout(eaglerListTimer);
    if (!eaglerListHeard) eaglerListTimer = setTimeout(() => {
        if (eaglerListHeard) return;
        frame.hidden = true;
        document.getElementById('serversFailed').hidden = false;
    }, 12000);
}
if (document.getElementById('eaglerlistFrame')) {      // both sites since 2026-12-16 (Preston)
    // theme or language changed: reload the list in that look (only once it has been opened)
    new MutationObserver(() => { if (document.getElementById('eaglerlistFrame').getAttribute('src')) loadEaglerList(true); })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'lang'] });
    window.addEventListener('message', (event) => {
        const frame = document.getElementById('eaglerlistFrame');
        if (event.origin !== EAGLERLIST || !frame || event.source !== frame.contentWindow) return;
        const data = event.data;
        if (!data || data.type !== 'eaglerlist:list-height' || typeof data.height !== 'number' || !isFinite(data.height)) return;
        eaglerListHeard = true;
        clearTimeout(eaglerListTimer);
        frame.hidden = false;
        document.getElementById('serversFailed').hidden = true;
        frame.style.height = Math.max(200, Math.min(8000, Math.ceil(data.height))) + 'px';
    });
    document.getElementById('serversJoin').addEventListener('click', () => document.getElementById('favJoinButton').click());
}

// ---- Ranked page (Development site only, Preston 2026-12-16): Eaglercraft Ranked (eaglercraftranked.com), a partner.
// TEMPORARY (2026-12-16): where its two clients load from, the partner's own server on our subdomain, until our own hosted
// Ranked clients (the normal client pipeline) replace this page, and only with the owner's OK. Change the paths here if the
// partner uses different ones; nothing else needs to change. PLAY fails until that subdomain's DNS record is live.
const RANKED_CLIENTS = {
    '18': 'https://ranked.eaglercraft.win/1.8.8/',     // Ranked 1.8
    '26': 'https://ranked.eaglercraft.win/26.2/'          // Ranked 26.2
};
// PLAY leaves the launcher for their page in this same tab (Preston, 2026-12-16): never our game view (a frame) or a new tab,
// whatever the click (Ctrl/Cmd/Shift or middle click too), as their anti-cheat flags a client that runs inside another page.
// So none of the launcher's game features (game menu, Join a server, profile, overlay, keys) reach it, as the page's note
// says. Inside EaglerList's portal that would put it in EaglerList's frame, so there it says it can't, with Copy link.
// The play_click goes first, by beacon (transport_type), so it isn't lost as the page is left; our own stats' last beat too.
function playRanked(event, button) {
    const version = button.dataset.ranked;
    const url = Object.prototype.hasOwnProperty.call(RANKED_CLIENTS, version) ? RANKED_CLIENTS[version] : '';
    if (!url) return;
    event.preventDefault();
    if (inEmbed()) return embedBlocked(url);       // a same-tab visit would land inside EaglerList's frame
    gaEvent('play_click', { game_client: 'ranked-' + version, mobile_friendly: 'no', new_tab: 'no', transport_type: 'beacon' });
    beatLaunch('tab');                             // leaves the launcher, like a new tab; the last beat goes as the page is left
    location.assign(url);
}
{      // both sites since 2026-12-16 (Preston)
    document.querySelectorAll('.rankedPlay').forEach((button) => {
        button.addEventListener('click', (event) => playRanked(event, button));
        button.addEventListener('auxclick', (event) => { if (event.button === 1) playRanked(event, button); });
    });
    const rankedHelp = document.querySelector('.rankedHelp');      // the ? note opens on hover, focus, or a tap (touch screens)
    rankedHelp.querySelector('.rankedHelpButton').addEventListener('click', () => rankedHelp.classList.toggle('is-open'));
    document.addEventListener('click', (event) => { if (!rankedHelp.contains(event.target)) rankedHelp.classList.remove('is-open'); });
    ['rankedVisit'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('click', (event) => {
            if (!inEmbed()) return;         // EaglerList's frame can't open new tabs
            event.preventDefault();
            embedBlocked(event.currentTarget.href);
        });
    });
}

// ---- Favourites, recently played and pinned servers (Preston, 2026-11-25). All kept in this browser only.
//   xl-favs     client ids you starred (newest first)
//   xl-recent   the last 6 clients you started (newest first)
//   xl-servers-pinned  servers you pinned in "Join a server" (beta): [{name, addr}], at most 6
const FAVS_KEY = 'xl-favs', RECENT_KEY = 'xl-recent', PINNED_KEY = 'xl-servers-pinned';
const ID_LIST_RX = /^[a-z0-9][a-z0-9._-]{0,79}$/;
function readIds(key, max) {
    try {
        const v = JSON.parse(storage.getItem(key));
        return Array.isArray(v) ? v.filter((id, i) => typeof id === 'string' && ID_LIST_RX.test(id) && v.indexOf(id) === i).slice(0, max) : [];
    } catch (error) { return []; }
}
function writeIds(key, ids) {
    try { if (ids.length) storage.setItem(key, JSON.stringify(ids)); else storage.removeItem(key); } catch (error) { /* this visit only */ }
}
const isFav = (game) => Boolean(game && game.id) && readIds(FAVS_KEY, 200).includes(game.id);
function toggleFav(game) {
    const ids = readIds(FAVS_KEY, 200).filter((id) => id !== game.id);
    const on = !isFav(game);
    writeIds(FAVS_KEY, on ? [game.id, ...ids] : ids);
    gaEvent('favourite', { game_client: game.id, value: on ? 'on' : 'off' });
    document.querySelectorAll('.favButton[data-id="' + CSS.escape(game.id) + '"]').forEach((b) => setFavLook(b, on, game));
    if (activePage === 'home') renderFavourites();
    return on;
}
function setFavLook(button, on, game) {
    button.setAttribute('aria-pressed', String(on));
    button.textContent = on ? '★' : '☆';
    button.title = on ? say('fav.remove', 'Remove from favourites') : say('fav.add', 'Add to favourites');
    button.setAttribute('aria-label', (on ? say('fav.removeFor', 'Remove {name} from favourites') : say('fav.addFor', 'Add {name} to favourites')).replace('{name}', game.title));
}
function favButton(game) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'favButton';
    button.dataset.id = game.id;
    setFavLook(button, isFav(game), game);
    button.addEventListener('click', (event) => { event.stopPropagation(); toggleFav(game); });
    return button;
}
// Favourite counts, testing site only (Preston, 2026-12-07: "also in testing put stats for favorite count and view count
// for all clients"; experimental things are testing-only). xl-favs never leaves the browser: the beats only say which
// clients were starred (fa) or unstarred (fr) since this browser last told the site, worked out from xl-favs and
// xl-favs-told (the ids it has told the site about). Nothing goes, and xl-favs-told isn't touched, while "Send usage stats"
// is off or the browser sends Global Privacy Control (the beats themselves stop); turned on again, the difference goes then.
const FAVS_TOLD_KEY = 'xl-favs-told';
const FAV_SEND_RX = /^[a-z0-9][a-z0-9._-]{0,63}$/;    // what the play Worker takes as a client id
const favSync = SITE_ROLE !== 'testing' ? null : {
    diff() {
        const favs = readIds(FAVS_KEY, 200).filter((id) => FAV_SEND_RX.test(id)), told = readIds(FAVS_TOLD_KEY, 200);
        return { told, add: favs.filter((id) => !told.includes(id)), remove: told.filter((id) => !favs.includes(id)) };
    },
    pending() {
        const d = favSync.diff();
        return d.add.length + d.remove.length > 0;
    },
    // Up to `room` ids for this beat; they count as told once they're on it (a lost beat only misses a count)
    take(room) {
        const d = favSync.diff();
        const fa = d.add.slice(0, room), fr = d.remove.slice(0, Math.max(0, room - fa.length));
        if (!fa.length && !fr.length) return {};
        writeIds(FAVS_TOLD_KEY, [...fa, ...d.told.filter((id) => !fr.includes(id))].slice(0, 200));
        return { ...(fa.length ? { fa } : {}), ...(fr.length ? { fr } : {}) };
    },
};

function rememberPlayed(game) {
    if (!game || !game.id || !ID_LIST_RX.test(game.id)) return;
    writeIds(RECENT_KEY, [game.id, ...readIds(RECENT_KEY, 6).filter((id) => id !== game.id)].slice(0, 6));
}
// wss:// only, as the games take it: a host name, an optional port and path (the runtime checks it the same way)
const SERVER_ADDR_RX = /^wss:\/\/[a-z0-9.-]{1,253}(:[0-9]{1,5})?(\/[A-Za-z0-9._~\/-]{0,100})?$/i;
function serverAddress(text) {
    let t = String(text || '').trim();
    if (!t) return null;
    if (!/^[a-z]+:\/\//i.test(t)) t = 'wss://' + t;            // "play.example.net" means wss://play.example.net
    t = t.replace(/\/$/, '');
    return SERVER_ADDR_RX.test(t) ? t.replace(/^wss:\/\/([^/:]+)/i, (m, host) => 'wss://' + host.toLowerCase()) : null;
}
function readPinned() {
    try {
        const v = JSON.parse(storage.getItem(PINNED_KEY));
        return Array.isArray(v) ? v.filter((x) => x && serverAddress(x.addr) === x.addr && typeof x.name === 'string').map((x) => ({ name: x.name.slice(0, 40), addr: x.addr })).slice(0, 6) : [];
    } catch (error) { return []; }
}
function writePinned(list) {
    try { if (list.length) storage.setItem(PINNED_KEY, JSON.stringify(list.slice(0, 6))); else storage.removeItem(PINNED_KEY); } catch (error) { /* this visit only */ }
}
// Start a game and join a server straight away. Same checks as Play (unavailable, the mods notice); always in this tab.
// On a play host the address rides in the launch (#xl= ja), which the game takes only when this launcher sent it there,
// never on a reload; on the launcher's own address it's this tab's xl-join, used once (runtime "join" modules).
async function joinServerWith(game, addr) {
    if (!game || !playLink(game)) { showToast(say('join.pickGame', "Pick a game that's available first.")); return; }
    if (gameStopped(game)) { showToast(say('join.stopped', 'This client is unavailable right now. Try another one.')); return; }
    if (!await modsWarningOk(game)) return;
    if (typeof infoWarningOk === 'function' && !await infoWarningOk(game)) return;     // a clients.json warning, once (js/info.js)
    gaEvent('server_join', { game_client: game.id || 'none', source: 'direct' });
    rememberPlayed(game);
    if (PLAY_ORIGIN && game.id) { goTop(playTopLink(game, { ja: addr })); return; }
    try { sessionStorage.setItem('xl-join', addr); } catch (error) { showToast(say('join.startFailed', "Couldn't start it. The address is {addr}", { addr })); return; }
    openGame(playLink(game), game, false, true);
}
async function directConnect(prefill, options = {}) {
    const game = currentGame;
    const body = document.createElement('div');
    const field = document.createElement('label');
    field.className = 'field';
    const label = document.createElement('span');
    label.className = 'fieldLabel';
    label.textContent = say('join.address', 'Server address');
    const input = document.createElement('input');
    input.type = 'text';
    input.id = 'directAddress';
    input.placeholder = 'wss://play.example.net';
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.value = prefill || '';
    const hint = document.createElement('span');
    hint.className = 'settingHint';
    hint.textContent = say('join.hint', 'An Eaglercraft server address (wss://). It opens {game} and joins it. Works in EaglercraftX-based games; others start on their main menu.').replace('{game}', game ? fullTitle(game).title : say('join.anyGame', 'the game you picked'));
    field.append(label, input, hint);
    const pinRow = document.createElement('label');
    pinRow.className = 'settingRow switchRow pinRow';
    const pinText = document.createElement('span');
    pinText.innerHTML = '<strong></strong><span class="settingHint"></span>';
    pinText.firstChild.textContent = say('join.pin', 'Pin this server (beta)');
    pinText.lastChild.textContent = say('join.pinHint', 'It stays under Favourites, ready to join in one click.');
    const pin = document.createElement('input');
    pin.type = 'checkbox';
    pin.className = 'switch';
    pinRow.append(pinText, pin);
    body.append(field, pinRow);
    const [asked, ...help] = joinLinkNotes(options.fromLink);    // Home's ?join= links
    if (options.fromLink) body.prepend(asked); else help.unshift(asked);
    const pinned = readPinned();
    if (pinned.length) {
        const h = document.createElement('h3');
        h.className = 'gameDetailHeading';
        h.textContent = say('join.pinned', 'Pinned servers');
        const ul = document.createElement('ul');
        ul.className = 'pinnedList';
        pinned.forEach((srv) => {
            const li = document.createElement('li');
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'pinnedPick';
            b.textContent = srv.name + ' · ' + srv.addr.replace(/^wss:\/\//, '');
            b.addEventListener('click', () => { input.value = srv.addr; input.focus(); });
            li.append(b);
            ul.append(li);
        });
        body.append(h, ul);
    }
    body.append(...help);
    input.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); document.querySelector('#dialogButtons .smallPlayButton')?.click(); }
    });
    setTimeout(() => input.focus(), 50);
    const choice = await showDialog({ title: say('join.title', 'Join a server'), text: '', body,
        buttons: [{ label: say('join.cancel', 'Cancel'), value: false }, { label: say('join.go', 'Join'), value: true, primary: true }] });
    if (!choice || !choice.value) return;
    const addr = serverAddress(input.value);
    if (!addr) { showToast(say('join.bad', 'That isn\'t a server address. It looks like wss://play.example.net')); return; }
    if (pin.checked) {
        const name = addr.replace(/^wss:\/\//, '').split(/[/:]/)[0].slice(0, 40);
        writePinned([{ name, addr }, ...readPinned().filter((x) => x.addr !== addr)]);
    }
    joinServerWith(game, addr);
}
document.getElementById('joinServerButton')?.addEventListener('click', () => directConnect(''));
document.getElementById('favJoinButton')?.addEventListener('click', () => directConnect(''));

function renderFavourites() {
    const box = document.getElementById('homeFavourites');
    if (!box) return;
    const row = (game) => installationRow(fullTitle(game), versionLine(game, game.author), (event) => { selectGame(game, true); playClicked(event, game); });
    const games = (ids) => ids.map(knownGame).filter((g) => g && g.variants);
    const recent = games(readIds(RECENT_KEY, 6));
    const favs = games(readIds(FAVS_KEY, 200));
    document.getElementById('recentList').replaceChildren(...recent.map(row));
    document.getElementById('recentSection').hidden = !recent.length;
    document.getElementById('favList').replaceChildren(...favs.map(row));
    document.getElementById('favEmpty').hidden = favs.length > 0;
    const pinned = readPinned();
    document.getElementById('pinnedSection').hidden = !pinned.length;
    document.getElementById('pinnedServers').replaceChildren(...pinned.map((srv) => {
        const li = document.createElement('li');
        li.className = 'installation pinnedServer';
        const text = document.createElement('span');
        text.className = 'versionText';
        const t = document.createElement('strong');
        t.textContent = srv.name;
        const a = document.createElement('span');
        a.textContent = srv.addr + (currentGame ? ' · ' + say('join.with', 'with {game}').replace('{game}', fullTitle(currentGame).title) : '');
        text.append(t, a);
        const actions = document.createElement('span');
        actions.className = 'rowActions';
        const unpin = document.createElement('button');
        unpin.type = 'button';
        unpin.className = 'creditsButton unpinButton';
        unpin.textContent = say('join.unpin', 'Unpin');
        unpin.addEventListener('click', () => { writePinned(readPinned().filter((x) => x.addr !== srv.addr)); renderFavourites(); });
        actions.append(unpin);
        const play = document.createElement('button');
        play.type = 'button';
        play.className = 'playButton';
        play.textContent = say('join.go', 'Join');
        play.setAttribute('aria-label', say('home.joinFor', 'Join {name}', { name: srv.name }));
        play.addEventListener('click', () => joinServerWith(currentGame, srv.addr));
        li.append(text, actions, play);
        return li;
    }));
}

// ---- Home (Preston, 2026-12-03): the page a plain visit opens on, and what the brand at the top left opens. Every link still
// goes straight where it points (?client, ?version, ?page, ?build, ?play, ?join, the search, the sidebar's versions): Home is
// only the default, and nothing is remembered that forces it. It has the whole-site search, your profile, Featured servers
// (site.json "featured", from the admin panel), your favourites, recently played and pinned servers (moved here from their
// own page) and Popular clients (popular.json). The Play bar stays at the bottom, so the picked game is one click away.
// Two places are kept free for later (#homeSide on wide screens, #homeBottom): nothing goes in them yet.
// var, not let: renderProfile (which draws Home's profile card) runs before this part of the file does.
var homeKeep = false;            // true while landing picks the section under Home (underHome): Home stays on screen
var homeServers = [];            // site.json "featured", checked again here
var homeStatus = null;           // the status poller (js/server-status.js), made the first time Home shows a server
var homeTimer = null;
var homePopularIds = null;       // popular.json "clients": null until it's asked for, [] when there's none
var homePopularAsked = false;
var homeSearchOptions = [];
var homeSearchActive = -1;

// Landing (land, resumeSection) picks the section under Home without leaving it
function underHome(fn) {
    if (activePage !== 'home') return fn();
    homeKeep = true;
    try { fn(); } finally { homeKeep = false; }
    document.getElementById('gameedition').textContent = PAGES.home.title;
    markSelectedLauncher();
    renderHome();
}
function homeScrollTo(id) {
    const section = document.getElementById(id);
    if (section && !section.hidden) section.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
// The Legal page's "Last updated" date is the one source: for 30 days after it, Home says the page changed, until closed
var LEGAL_NOTICE_DAYS = 30;   // var: renderHome can run before this line does
function renderHomeLegal() {
    const box = document.getElementById('homeLegalNotice');
    const stamp = document.querySelector('#legal .legalUpdated time[datetime]');
    if (!box || !stamp) return;
    const when = Date.parse(stamp.getAttribute('datetime') + 'T00:00:00Z');
    const id = 'legal-' + stamp.getAttribute('datetime');
    const age = Date.now() - when;
    const show = Number.isFinite(when) && age >= 0 && age < LEGAL_NOTICE_DAYS * 864e5 && !noticesGone.has(id) && !(id in dismissedNotices());
    box.hidden = !show;
    if (!show) return;
    const date = document.getElementById('homeLegalDate');
    date.setAttribute('datetime', stamp.getAttribute('datetime'));
    let text = stamp.textContent;
    try { text = new Date(when).toLocaleDateString(document.documentElement.lang || undefined, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }); } catch (error) { /* keep the page's own words */ }
    date.textContent = text;
    box.dataset.id = id;
}
document.getElementById('homeLegalRead').addEventListener('click', () => showPage('legal'));
// Closed with its ×: never shown again in this browser for this date (Preston 2026-12-08: "if they click x dont show again for them")
document.getElementById('homeLegalClose').appendChild(pixelIcon('close'));
document.getElementById('homeLegalClose').addEventListener('click', () => {
    const box = document.getElementById('homeLegalNotice');
    rememberNotice(box.dataset.id);
    box.hidden = true;
});
function renderHome() {
    if (document.getElementById('homePanel').hidden) return;
    renderHomeLegal();
    renderFavourites();
    renderHomePopular();
    renderHomeServers();
    renderHomeProfile();
}
// Shown or not: the status queries run only while Home is on screen (and the tab is visible, and no game is open)
function homeVisibility() {
    clearInterval(homeTimer);
    homeTimer = null;
    if (activePage !== 'home' || document.hidden || !window.XL_SERVER_STATUS || document.body.classList.contains('is-playing')) return;
    homePoll();
    homeTimer = setInterval(homePoll, XL_SERVER_STATUS.MIN_GAP_MS);
}
document.addEventListener('visibilitychange', homeVisibility);
const homeRow = (game) => installationRow(fullTitle(game), versionLine(game, game.author), (event) => { selectGame(game, true); playClicked(event, game); });

// Your profile: the head and name every client starts with; Edit opens the editor by Play, the heads switch profile
function renderHomeProfile() {
    const head = document.getElementById('homeProfileHead');
    if (!head || !profile) return;
    head.src = headSrc();
    document.getElementById('homeProfileName').removeAttribute('data-i18n');   // JS owns its text now
    document.getElementById('homeProfileName').textContent = profile.name || say('home.noName', 'Set username');
    document.getElementById('homeProfileList').replaceChildren(...(profiles.list.length > 1 ? profiles.list.map((item) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'homeProfileSwitch';
        button.setAttribute('aria-pressed', String(item === profile));
        const label = item.name || say('home.newProfile', 'New profile');
        button.title = label;
        button.setAttribute('aria-label', say('home.switchTo', 'Use {name}').replace('{name}', label));
        const img = document.createElement('img');
        img.className = 'pixelated';
        img.src = headSrc(item);
        img.alt = '';
        img.width = 28;
        img.height = 28;
        button.append(img);
        button.addEventListener('click', () => switchProfile(item.id));
        return button;
    }) : []));
}
// stopPropagation: the page's own click handler closes the editor on clicks outside it
document.getElementById('homeProfileEdit').addEventListener('click', (event) => { event.stopPropagation(); setProfileOpen(true); });

// Popular clients: the ones played most here in the last 30 days (popular.json, the play Worker's own stats, kept an hour).
// Only playable clients the Settings switches allow.
// Lite mode (testing site, js/extras.js) asks for none of Home's extras
const liteOn = () => document.documentElement.classList.contains('xl-lite');
async function loadHomePopular() {
    if (homePopularAsked || liteOn()) return;
    homePopularAsked = true;
    try {
        const response = await fetch(PLAY_BASE + 'popular.json');      // the browser keeps it the hour the Worker says
        const data = response.ok ? await response.json() : null;
        homePopularIds = data && Array.isArray(data.clients) ? data.clients.filter((id) => typeof id === 'string' && ID_LIST_RX.test(id)).slice(0, 8) : [];
    } catch (error) {
        homePopularIds = [];
    }
    if (activePage === 'home') renderHomePopular();
}
// Client stats, testing site only (Preston, 2026-12-07): views (times a client was opened on this site, the play Worker's
// daily "plays" counters) and favourites (players who starred it, see favSync), from client-stats.json, which the play
// Worker serves only on the testing site and keeps an hour. Shown on every client row, Home's lists included.
// var: installationRow runs before this part of the file does.
var clientStats = null;          // {id: {views, favs}} once it has answered
var clientStatsAsked = false;
async function loadClientStats() {
    if (SITE_ROLE !== 'testing' || clientStatsAsked) return;
    clientStatsAsked = true;
    try {
        const response = await fetch(PLAY_BASE + 'client-stats.json');     // the browser keeps it the hour the Worker says
        const data = response.ok ? await response.json() : null;
        const list = data && data.v === 1 && data.clients && typeof data.clients === 'object' ? data.clients : null;
        if (!list) return;
        const count = (n) => (Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
        clientStats = {};
        Object.keys(list).slice(0, 2000).forEach((id) => {
            const row = list[id];
            if (ID_LIST_RX.test(id) && row && typeof row === 'object') clientStats[id] = { views: count(row.views), favs: count(row.favs) };
        });
    } catch (error) {
        return;          // no counts shown: nothing else depends on them
    }
    document.querySelectorAll('.installation[data-stats-id]').forEach((item) => {
        const text = item.querySelector('.versionText'), old = item.querySelector('.clientStatsTag'), tag = clientStatsTag(item.dataset.statsId);
        if (old) old.remove();
        if (text && tag) text.append(tag);
    });
}
// 1234 as "1.2K" (or the page language's own short form)
function compactCount(n) {
    try { return new Intl.NumberFormat(document.documentElement.lang || undefined, { notation: 'compact', maximumFractionDigits: 1 }).format(n); } catch (error) { return String(n); }
}
// "★ 12 · 340 views" for a client, or null before client-stats.json has answered (and always on the main site)
function clientStatsTag(id) {
    if (SITE_ROLE !== 'testing' || !clientStats) return null;
    const row = clientStats[id] || { views: 0, favs: 0 };
    const tag = document.createElement('span');
    tag.className = 'clientStatsTag';
    const favs = compactCount(row.favs), views = compactCount(row.views);
    tag.textContent = say('clientStats.favs', '★ {count}', { count: favs }) + ' · ' + sayN('clientStats.views', '{count} view', '{count} views', { n: row.views, count: views });
    tag.title = sayN('clientStats.favsHint', '{count} player has it in their favourites', '{count} players have it in their favourites', { n: row.favs, count: favs }) + '. ' +
        sayN('clientStats.viewsHint', 'Opened {count} time on this development site', 'Opened {count} times on this development site', { n: row.views, count: views }) + '.';
    return tag;
}
if (SITE_ROLE === 'testing') loadClientStats();

// Only what the stats say (popular.json, Preston 2026-12-07: "make sure popular clients is real and uses stats"): no padding
// with other clients when few have been played, so the list is never made up.
function homePopularGames() {
    const usable = (game) => Boolean(game && game.variants) && playableGame(game) && allowedGames([game]).length > 0;
    return (homePopularIds || []).map(knownGame).filter(usable).slice(0, 6);
}
function renderHomePopular() {
    const games = homePopularGames();
    document.getElementById('homePopularList').replaceChildren(...games.map(homeRow));
    const empty = document.getElementById('homePopularEmpty');
    empty.hidden = games.length > 0;
    // null: popular.json hasn't answered yet; an empty answer: nothing has been played here yet. Ids with no game to show
    // yet: clients.json is still loading.
    const none = Array.isArray(homePopularIds) && homePopularIds.length === 0;
    empty.textContent = none ? say('home.popularNone', 'Nothing has been played enough yet. Check back soon.') : say('home.popularEmpty', 'The clients are still loading.');
}

// Featured servers: only the ones the admin panel lists. Join starts a client of the server's version; status comes from
// the server itself (js/server-status.js), asked from this browser while Home is on screen.
const HOME_VERSION_RX = /^[A-Za-z0-9][A-Za-z0-9._-]{0,19}$/;
function cleanHomeServers(list) {
    const seen = new Set();
    return (Array.isArray(list) ? list.slice(0, 12) : []).map((s) => {
        if (!s || typeof s !== 'object') return null;
        const name = siteText(s.name, 1, 40), addr = siteWss(s.addr);
        const version = typeof s.version === 'string' && HOME_VERSION_RX.test(s.version) ? s.version : null;
        if (!name || !addr || !version) return null;
        const key = addr.toLowerCase().replace(/\/+$/, '');
        if (seen.has(key)) return null;
        seen.add(key);
        const tags = Array.isArray(s.tags) ? s.tags.slice(0, 6).map((t) => siteText(t, 1, 20)).filter(Boolean) : [];
        return { name, addr, version, tags, text: siteText(s.text, 1, 120) || '' };
    }).filter(Boolean);
}
function setHomeServers(list) {
    homeServers = cleanHomeServers(list);
    if (activePage === 'home') { renderHomeServers(); homePoll(); }
}
// The client Join starts: the picked one when it's of that version, else the one picked last for that version, else the first
function homeGameFor(version) {
    const usable = (game) => Boolean(game) && playableGame(game);
    const line = launcherFor(version);
    if (!line) return minorGames.find((game) => game.version === version && usable(game)) || null;
    if (currentGame && lineOf(String(currentGame.version || '')) === line && usable(currentGame)) return currentGame;
    const games = launcherGames[line].games, saved = storage.getItem('selected-' + line);
    const allowed = allowedGames(games);
    return allowed.find((game) => game.id === saved && usable(game)) || allowed.find((game) => game.version === version && usable(game))
        || allowed.find(usable) || games.find(usable) || null;
}
function homeServerCard(server) {
    const li = document.createElement('li');
    li.className = 'homeServer';
    li.dataset.addr = server.addr;
    const main = document.createElement('div');
    main.className = 'homeServerMain';
    const top = document.createElement('p');
    top.className = 'homeServerTop';
    const name = document.createElement('strong');
    name.className = 'homeServerName';
    name.textContent = server.name;
    const version = document.createElement('span');
    version.className = 'homeTag homeVersionTag';
    version.textContent = server.version;
    top.append(name, version, ...server.tags.map((tag) => {
        const t = document.createElement('span');
        t.className = 'homeTag';
        t.textContent = tag;
        return t;
    }));
    const status = document.createElement('p');
    status.className = 'homeServerStatus';
    const dot = document.createElement('span');
    dot.className = 'homeDot';
    dot.setAttribute('aria-hidden', 'true');
    const statusText = document.createElement('span');
    statusText.className = 'homeStatusText';
    status.append(dot, statusText);
    const addr = document.createElement('p');
    addr.className = 'homeServerAddr';
    addr.textContent = server.addr;
    main.append(top, status, addr);
    if (server.text) {
        const text = document.createElement('p');
        text.className = 'homeServerText';
        text.textContent = server.text;
        main.append(text);
    }
    const motd = document.createElement('p');
    motd.className = 'homeServerMotd';
    motd.hidden = true;
    main.append(motd);
    const actions = document.createElement('div');
    actions.className = 'homeServerActions';
    const copy = document.createElement('button');
    copy.type = 'button';
    copy.className = 'homeCopy';
    copy.textContent = say('home.copy', 'Copy address');
    copy.setAttribute('aria-label', say('home.copyFor', 'Copy the address of {name}').replace('{name}', server.name));
    copy.addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(server.addr);
            showToast(server.addr, say('home.copied', 'Copied'), 'check');
        } catch (error) {
            showToast(say('home.copyFailed', 'Couldn\'t copy it. The address is {addr}').replace('{addr}', server.addr));
        }
    });
    const join = document.createElement('button');
    join.type = 'button';
    join.className = 'smallPlayButton';
    join.textContent = say('join.go', 'Join');
    join.setAttribute('aria-label', say('home.joinFor', 'Join {name}').replace('{name}', server.name));
    join.addEventListener('click', () => {
        const game = homeGameFor(server.version);
        if (!game) { showToast(say('home.noClient', 'There\'s no {version} client here to join it with yet.').replace('{version}', server.version)); return; }
        joinServerWith(game, server.addr);
    });
    actions.append(copy, join);
    li.append(main, actions);
    homeServerPaint(li, homeStatus ? homeStatus.result(server.addr) : null);
    return li;
}
function homeServerPaint(li, result) {
    const text = li.querySelector('.homeStatusText'), motd = li.querySelector('.homeServerMotd');
    li.classList.toggle('is-online', Boolean(result && result.up));
    li.classList.toggle('is-offline', Boolean(result && !result.up));
    const players = result && result.up && result.online !== null
        ? (result.max !== null ? result.online + '/' + result.max : String(result.online)) : '';
    text.textContent = !result ? say('home.checking', 'Checking…') : !result.up ? say('home.offline', 'Offline')
        : players ? say('home.players', 'Online · {n} playing').replace('{n}', players) : say('home.online', 'Online');
    motd.textContent = result && result.up ? result.motd.join(' · ') : '';
    motd.hidden = !motd.textContent;
}
function renderHomeServers() {
    const section = document.getElementById('homeServers');
    section.hidden = !homeServers.length;
    document.getElementById('homeServerList').replaceChildren(...homeServers.map(homeServerCard));
    homeServerFilter();
}
function homeServerFilter() {
    const only = document.getElementById('homeOnlineOnly').checked;
    let shown = 0;
    document.querySelectorAll('#homeServerList .homeServer').forEach((li) => {
        li.hidden = only && !li.classList.contains('is-online');
        if (!li.hidden) shown++;
    });
    document.getElementById('homeServersEmpty').hidden = shown > 0 || !homeServers.length;
}
document.getElementById('homeOnlineOnly').addEventListener('change', homeServerFilter);
function homePoll() {
    if (liteOn() || activePage !== 'home' || document.hidden || !homeServers.length || !window.XL_SERVER_STATUS
        || document.body.classList.contains('is-playing')) return;
    if (!homeStatus) homeStatus = XL_SERVER_STATUS.createPoller({ onResult: (addr, result) => {
        const li = [...document.querySelectorAll('#homeServerList .homeServer')].find((item) => item.dataset.addr === addr);
        if (!li) return;
        homeServerPaint(li, result);
        homeServerFilter();
    } });
    homeStatus.poll(homeServers.map((server) => server.addr));
}

// The search box on Home: the title bar's search (siteSearchRank over siteSearchEntries), its results in the page
const homeSearchInput = document.getElementById('homeSearch');
const homeSearchList = document.getElementById('homeSearchList');
function closeHomeSearch() {
    homeSearchList.hidden = true;
    homeSearchInput.setAttribute('aria-expanded', 'false');
    homeSearchInput.removeAttribute('aria-activedescendant');
    homeSearchOptions = [];
    homeSearchActive = -1;
}
function setHomeSearchActive(index) {
    homeSearchActive = homeSearchOptions.length ? (index + homeSearchOptions.length) % homeSearchOptions.length : -1;
    homeSearchOptions.forEach(({ element }, i) => element.setAttribute('aria-selected', String(i === homeSearchActive)));
    const active = homeSearchOptions[homeSearchActive];
    if (active) {
        homeSearchInput.setAttribute('aria-activedescendant', active.element.id);
        active.element.scrollIntoView({ block: 'nearest' });
    } else homeSearchInput.removeAttribute('aria-activedescendant');
}
function renderHomeSearch() {
    if (!searchWords(homeSearchInput.value).length) return closeHomeSearch();
    homeSearchOptions = [];
    const parts = siteSearchRank(siteSearchEntries(), homeSearchInput.value, 5, 14).map(({ group, items }, g) => {
        const box = document.createElement('div');
        box.setAttribute('role', 'group');
        box.setAttribute('aria-labelledby', 'homeSearchG' + g);
        const head = document.createElement('div');
        head.className = 'siteSearchGroup';
        head.id = 'homeSearchG' + g;
        head.setAttribute('role', 'presentation');
        head.textContent = say(SITE_SEARCH_GROUPS[group][0], SITE_SEARCH_GROUPS[group][1]);
        box.append(head);
        items.forEach((entry) => {
            const option = document.createElement('div');
            option.className = 'siteSearchOption';
            option.id = 'homeSearchO' + homeSearchOptions.length;
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', 'false');
            if (entry.icon) {
                const icon = document.createElement('img');
                icon.className = 'siteSearchIcon' + (group === 'people' ? '' : ' pixelated');
                icon.src = entry.icon;
                icon.alt = '';
                icon.onerror = () => { icon.style.visibility = 'hidden'; };
                option.append(icon);
            }
            const text = document.createElement('span');
            text.className = 'siteSearchText';
            const label = document.createElement('strong');
            label.textContent = entry.label;
            text.append(label);
            if (entry.sub) {
                const sub = document.createElement('span');
                sub.textContent = entry.sub;
                text.append(sub);
            }
            option.append(text);
            const index = homeSearchOptions.length;
            option.addEventListener('mousemove', () => { if (homeSearchActive !== index) setHomeSearchActive(index); });
            option.addEventListener('click', () => chooseHomeSearch(index));
            homeSearchOptions.push({ element: option, entry });
            box.append(option);
        });
        return box;
    });
    if (!parts.length) {
        const none = document.createElement('p');
        none.className = 'siteSearchNone';
        none.setAttribute('role', 'status');
        none.textContent = say('search.site.none', 'Nothing matches. Try another word.');
        parts.push(none);
        parts.push(searchSuggest(() => { homeSearchInput.value = ''; closeHomeSearch(); homeSearchInput.blur(); }));
    }
    homeSearchList.replaceChildren(...parts);
    homeSearchList.scrollTop = 0;
    homeSearchList.hidden = false;
    homeSearchInput.setAttribute('aria-expanded', 'true');
    setHomeSearchActive(0);
}
function chooseHomeSearch(index) {
    const chosen = homeSearchOptions[index];
    if (!chosen) return;
    homeSearchInput.value = '';
    closeHomeSearch();
    homeSearchInput.blur();
    chosen.entry.open();
}
const runHomeSearch = searchBox('homeSearch', () => renderHomeSearch());
homeSearchInput.addEventListener('focus', () => { if (homeSearchInput.value) runHomeSearch(); });
homeSearchInput.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (homeSearchList.hidden) { if (homeSearchInput.value) runHomeSearch(); return; }
        event.preventDefault();
        setHomeSearchActive(homeSearchActive + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Enter') {
        event.preventDefault();
        if (!homeSearchList.hidden) chooseHomeSearch(homeSearchActive);
    } else if (event.key === 'Escape' && !homeSearchList.hidden) {
        event.stopPropagation();
        closeHomeSearch();
    }
});
homeSearchList.addEventListener('mousedown', (event) => event.preventDefault());
document.getElementById('homeSearchWrap').addEventListener('focusout', (event) => {
    if (!document.getElementById('homeSearchWrap').contains(event.relatedTarget)) closeHomeSearch();
});

// ?join=wss://host[:port][/path]&v=<Minecraft version> (Preston, 2026-12-03): for server owners to link players here. It opens
// "Join a server" with the address filled in, on that version's section, and nothing connects until the player presses
// Join. wss:// only, and only a public host (never this machine or a local network). Taken out of the address at once.
function readJoinParams(search) {
    const params = new URLSearchParams(search);
    if (!params.has('join')) return null;
    const raw = (params.get('join') || '').trim();
    const v = (params.get('v') || '').trim().toLowerCase();
    const clean = /^wss:\/\//i.test(raw) ? serverAddress(raw) : null;
    return { addr: clean && siteWss(clean) ? clean : null, version: /^[0-9a-z][0-9a-z._-]{0,19}$/.test(v) ? v : '' };
}
function readJoinLink() {
    const link = readJoinParams(location.search);
    if (!link) return null;
    const params = new URLSearchParams(location.search);
    params.delete('join');
    params.delete('v');
    const rest = params.toString();
    try { history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash); } catch (error) { /* the address keeps it */ }
    return link;
}
var joinLink = null;
// Once clients.json and site.json are in (linkSettled)
// asked: the client link that came with it (?client=), if any
function openJoinLink(asked) {
    const link = joinLink;
    joinLink = null;
    if (!link || !gameOverlay.hidden) return;
    if (!link.addr) {
        showToast(say('join.linkBad', 'That link\'s server address doesn\'t work here. It has to be a wss:// address.'), say('share.notFound', 'Link not found'));
        return;
    }
    // A client link with a server (the Link button's optional server; testing site only for now, Preston 2026-12-13: "join
    // straight away"): that client, straight into the server, no dialog. The main site still asks, below.
    if (SITE_ROLE === 'testing' && asked && asked.client) {
        const linked = findLinkedGame(asked.client);
        if (linked && currentGame && currentGame.id === linked.id) {
            gaEvent('server_link_join', { game_client: linked.id });
            joinServerWith(linked, link.addr);
            return;
        }
    }
    const section = link.version && launcherFor(link.version);
    if (section && launcherGames[section]) {
        playerPicked();
        switchLauncher(section);
        const exact = gamesFor(section).find((game) => game.version === link.version && playableGame(game));
        if (exact && (!currentGame || currentGame.version !== link.version)) selectGame(exact);
    }
    directConnect(link.addr, { fromLink: true });
}
// The two extra lines in "Join a server": what a link asked for, and how a server owner makes one
function joinLinkNotes(fromLink) {
    const notes = [];
    if (fromLink) {
        const asked = document.createElement('p');
        asked.className = 'joinLinkAsked';
        asked.textContent = say('join.fromLink', 'A link asked to join this server. Check the address, then press Join.');
        notes.push(asked);
    }
    const help = document.createElement('p');
    help.className = 'settingHint joinLinkHelp';
    const example = new URL('./', document.baseURI).href + '?join=wss://play.example.net&v=1.8.8';
    const parts = say('join.linkHelp', 'Run a server? Link to us: {link} opens this with your address filled in.').split('{link}');
    const code = document.createElement('code');
    code.textContent = example;
    help.append(parts[0], code, parts.slice(1).join(''));
    notes.push(help);
    return notes;
}

function renderMinorVersions() {
    const folder = activeFolder && (usableSections() || []).find((item) => item.id === activeFolder.id);
    document.getElementById('minorHint').removeAttribute('data-i18n');   // JS owns its text now
    document.getElementById('minorHint').textContent = folder ? say('minor.folderHint', 'Pick a client to play it. Some may still be on the way.')
        : say('nav.minor.hint', 'Older and in-between versions of Eaglercraft. Some are still on the way.');
    if (folder) {
        // A folder mixes versions, so a label like "Vanilla" gets its full name
        document.getElementById('minorList').replaceChildren(...allowedGames(itemGames(folder)).map(fullTitle).map((game) =>
            installationRow(game, versionLine(game, game.author), (event) => playClicked(event, game))));
        return;
    }
    document.getElementById('minorList').replaceChildren(...shownGames(minorGames).map((game) =>
        installationRow(game, versionLine(game, game.author), (event) => playClicked(event, game))));
}

document.querySelectorAll('[data-page]').forEach((tab) => {
    tab.addEventListener('click', () => {
        revealLauncher();
        if (tab.dataset.page === 'minor') activeFolder = null;    // that button is the automatic sidebar's own list
        showPage(tab.dataset.page);
    });
});
document.querySelectorAll('[data-feature]').forEach((tab) => {
    tab.addEventListener('click', () => errorNA(tab.dataset.feature));
});

dropdownSelector.addEventListener('click', () => {
    setProfileOpen(false);
    setDropdownOpen(dropdown.hidden);
});
document.addEventListener('click', (event) => {
    if (!dropdown.hidden && !event.target.closest('.dropdown')) setDropdownOpen(false);
    if (!profilePopover.hidden && !profilePopover.classList.contains('is-welcome') && event.target.isConnected &&
        !event.target.closest('#profilePopover, #playerChip, #dialog')) setProfileOpen(false);
});
document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    if (!dropdown.hidden) {
        setDropdownOpen(false);
        dropdownSelector.focus();
    }
    if (!profilePopover.hidden) {
        setProfileOpen(false);
        playerChip.focus();
    }
});

[['showModded', 'modded'], ['showFeaturePorts', 'featurePorts'], ['mobileOnly', 'mobileOnly'], ['playInLauncher', 'inLauncher'], ['keepAlive', 'keepAlive']].forEach(([id, key]) => {
    const input = document.getElementById(id);
    input.checked = settings[key];
    input.addEventListener('change', () => {
        settings[key] = input.checked;
        storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
        gaEvent('setting_change', { setting: key, value: input.checked ? 'on' : 'off' });
        renderSidebar();     // a saved section can come or go with these
        refreshGames();
    });
});

// Settings > Appearance > Look, on both sites (Preston, 2026-12-07: "keep classic and new"; 2026-12-08: "default to new/safe
// look on main and testing"). "" = New Look (our own font and art, the default: nothing saved), "classic" = Classic (the real
// Minecraft font and panorama), saved in xl-look as "classic". An older "new" counts as the default. The page reloads so the
// font goes on before drawing. config.js TEST_LOOK off: no Classic and no choice (New Look only).
try { storage.removeItem('xl-look'); } catch (error) { /* Classic is always on */ }
// Puts a Look on without a reload (both sites): the class and the Classic font as index.html's first script does, then
// everything drawn from lookClassic() once: the sidebar's icons, the hero picture and title, the game list, Classic's music
// controls, and the Theme lock (look.js)
function lookApplyLive(classic) {
    document.documentElement.classList.toggle('look-classic', classic);
    let font = document.getElementById('classicFont');
    if (classic && !font) {
        font = document.createElement('link');
        font.rel = 'stylesheet';
        font.id = 'classicFont';
        font.href = 'https://fonts.cdnfonts.com/css/minecraft-4';
        document.head.appendChild(font);
    } else if (!classic && font) {
        font.remove();
    }
    renderSidebar();
    showHero();
    refreshGames();
    musicLookChanged();
    if (typeof lookThemeRefresh === 'function') lookThemeRefresh();
    gaEvent('setting_change', { setting: 'look', value: classic ? 'classic' : 'new' });
}

// Graphics preset (gfxPick above): each pick gets a new id, so a client that already had a preset gets the new one
const gfxSelect = document.getElementById('graphicsChoice');
gfxSelect.value = gfxPick ? gfxPick.p : '';
gfxSelect.addEventListener('change', () => {
    const p = gfxSelect.value;
    gaEvent('setting_change', { setting: 'graphics', value: p || 'none' });
    if (!GFX_CHOICES.includes(p)) {
        gfxPick = null;
        storage.removeItem(GFX_KEY);
        return;
    }
    const random = window.crypto && crypto.getRandomValues ? crypto.getRandomValues(new Uint8Array(12))
        : Array.from({ length: 12 }, () => Math.floor(Math.random() * 256));
    gfxPick = { p, id: Array.from(random, (b) => (b % 36).toString(36)).join('') };
    try {
        storage.setItem(GFX_KEY, JSON.stringify(gfxPick));
    } catch (error) {
        showToast(say('settings.graphics.cantSave', "Couldn't save the graphics preset in this browser. It still applies to games you start from this page."));
    }
});

// Game build: Auto / WebAssembly / JavaScript
const buildSelect = document.getElementById('buildChoice');
buildSelect.value = ['auto', 'wasm', 'js'].includes(settings.build) ? settings.build : 'auto';
buildSelect.addEventListener('change', () => {
    settings.build = buildSelect.value;
    storage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    gaEvent('setting_change', { setting: 'build', value: settings.build });
    refreshGames();
});
function renderBuildHint() {
    const hint = document.getElementById('buildHint');
    if (!WASM_CAPABLE) {
        hint.textContent = say('settings.build.noWasm', 'This browser failed the WebAssembly check, so Auto uses JavaScript. Try WASM may not start here.');
    } else if (IS_IOS) {
        hint.textContent = say('settings.build.ios', "WebAssembly builds aren't tested on iPhone and iPad yet, so Auto uses JavaScript. Try WASM to test them.");
    } else {
        hint.textContent = wasmByDefault() ? say('settings.build.wasmOk', 'This browser can run WebAssembly builds, so Auto uses them.')
            : say('settings.build.paused', 'WebAssembly builds are paused for this browser for now, so Auto uses JavaScript.');
    }
}

// Per-client JS/WASM switch (Installations tab)
function buildSwitch(game) {
    const box = document.createElement('span');
    box.className = 'buildSwitch';
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', say('settings.build.for', 'Build for {name}', { name: game.title }));
    ['js', 'wasm'].forEach((build) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = build === 'js' ? 'JS' : 'WASM';
        button.setAttribute('aria-pressed', String(buildFor(game) === build));
        if (build === 'wasm' && !WASM_CAPABLE) button.title = say('settings.build.wasmFailed', 'This browser failed the WebAssembly check: it may not start');
        button.addEventListener('click', () => {
            storage.setItem('xl-build-' + game.id, build);
            refreshGames();
        });
        box.appendChild(button);
    });
    return box;
}

// Play inside the launcher: the client opens in a full-window frame on this page (same domain,
// so saves, profile and storage are the launcher's own). Ctrl/Cmd-click still opens a new tab.
const gameOverlay = document.getElementById('gameOverlay');
async function playClicked(event, game) {
    const link = playLink(game);
    if (!link) {
        event.preventDefault();
        comingSoon(say('play.notYet', "{name} isn't playable yet. It's on the way, check back soon!", { name: game.title }));
        return;
    }
    if (gameStopped(game)) {
        event.preventDefault();
        const maintenance = siteStatus.maintenance === true;
        showDialog({
            title: maintenance ? say('status.maintenance', 'Down for maintenance') : say('status.unavailable', 'This client is unavailable'),
            text: (typeof siteStatus.message === 'string' && siteStatus.message) || (maintenance ? say('status.checkBack', 'Please check back soon.') : say('status.tryAnother', 'Try another client for now.')),
            buttons: [{ label: say('dialog.ok', 'OK'), value: true, primary: true }]
        });
        return;
    }
    const asked = event.ctrlKey || event.metaKey || event.shiftKey || event.button !== 0;   // Ctrl/Cmd/Shift or middle click
    // EaglerList's portal (inEmbed): always here, the frame can't open a new tab
    const newTab = !inEmbed() && (!settings.inLauncher || asked);
    gaEvent('play_click', { game_client: game.id, mobile_friendly: mobileFriendly(game) ? 'yes' : 'no', new_tab: newTab ? 'yes' : 'no' });
    event.preventDefault();
    rememberPlayed(game);
    // A client with a mod loader while mods are allowed: what mods can do, before it starts (unless turned off)
    if (!await modsWarningOk(game)) return;
    if (typeof infoWarningOk === 'function' && !await infoWarningOk(game)) return;     // a clients.json warning, once (js/info.js)
    // A client that can't take the launcher profile: say so, every time unless turned off
    const hideKey = 'xl-nosupport-' + game.id;
    if (game.features && game.features.profile === false && profiles.enabled && profile.name && !storage.getItem(hideKey)) {
        const choice = await showDialog({
            title: say('profile.unsupported', 'Profile not supported'),
            text: say('profile.unsupportedText', "{name} can't use your launcher username and skin. You'll set them inside the game instead.", { name: game.title }),
            checkbox: true,
            buttons: [{ label: say('dialog.cancel', 'Cancel'), value: false }, { label: say('mods.play', 'Play anyway'), value: true, primary: true }]
        });
        if (choice.checked) storage.setItem(hideKey, '1');
        if (!choice.value) return;
        if (newTab) openInNewTab(link, game);
        else openGame(link, game);
        return;
    }
    // In-launcher play off: the game's own page, in this tab (or a new one when asked for); otherwise the new tab gets
    // the launcher too
    // Phase 2: on the play host there is no frame; the same switch says this tab or a new one
    if (PLAY_ORIGIN) {
        if (newTab) openInNewTab(link, game);
        else openGame(link, game);
        return;
    }
    if (!settings.inLauncher) {
        beatLaunch('tab');
        const gamePage = fastClientLink(link);
        if (asked && !inEmbed()) window.open(gamePage, '_blank', 'noopener');
        else location.assign(gamePage);
        return;
    }
    if (newTab) openInNewTab(link, game);
    else openGame(link, game);
}

let oldWorldsHere = false;       // playHostSettings found game databases on this address (shows the Settings row)

// A new tab opens the launcher with the game already running in it (game menu included), not the
// bare game page: ?play=<client path>#xl=... The path must be one of ours under PLAY_BASE.
function openInNewTab(link, game) {
    beatLaunch('tab');
    let href;
    if (PLAY_ORIGIN) {
        // Phase 2: the game's own page on the play host; "nt" tells its menu to go to the launcher's address, not back
        writePrivCookie();
        href = game && game.id ? playTopLink(game, { nt: 1 }) : topLinkFrom(link);
    } else {
        const url = new URL(document.baseURI);
        url.search = '?play=' + encodeURIComponent(link.slice(PLAY_BASE.length).split(/[?#]/)[0])
            + (game ? '&title=' + encodeURIComponent(game.title) : '');
        url.hash = link.includes('#') ? link.slice(link.indexOf('#')) : '';
        href = url.href;
    }
    // The tab stays at about:blank: the launcher runs in a frame that fills it
    const tab = window.open('about:blank', '_blank');
    if (!tab) return;
    try { tab.opener = null; } catch (error) { /* already cleared */ }
    const src = href.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    tab.document.open();
    tab.document.write('<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;overflow:hidden;background:#000}iframe{border:0;width:100%;height:100%;display:block}</style></head><body><iframe title="Game" src="' + src + '" allow="fullscreen; autoplay; gamepad; clipboard-write" allowfullscreen></iframe></body></html>');
    tab.document.close();
}

// ?client=<id> opens the launcher on that client, selected and ready to play (it never starts by itself: a game starts
// only from a click, and the touch, mods and profile notices still come first), &build=js|wasm picks its build. ?page=settings|credits|minor|legal|
// installations opens that page. Both are taken out of the address at once, so a reload goes where the player is.
// An id is the catalog's (clients.yaml id); a client's name in lower case with dashes works too ("eaglymc", "tuff-client").
const LINK_PAGES = ['settings', 'credits', 'minor', 'legal', 'guide', 'installations', 'favourites', 'servers', 'ranked'];     // Servers and Ranked: both sites (2026-12-16)
const LINK_ID_RX = /^[a-z0-9][a-z0-9._-]{0,79}$/;
let linkTarget = null;
let linkWaits = 2;          // clients.json (loaded, or given up) and site.json (its saved sidebar decides where a client is)
function linkSettled() {
    if (--linkWaits === 0) { const asked = linkTarget; openLinkTarget(); openJoinLink(asked); }
}
function readLinkTarget() {
    const params = new URLSearchParams(location.search);
    if (params.has('play') || (!params.has('client') && !params.has('page') && !params.has('version'))) return null;
    // Links have three fields: ?version=<Minecraft version>&client=<id>&build=js|wasm. Each one is optional:
    // version alone opens that version's section, client opens (and starts) that client, build picks its JS or WASM build.
    const version = (params.get('version') || '').trim().toLowerCase();
    const client = (params.get('client') || '').trim().toLowerCase();
    const page = (params.get('page') || '').trim().toLowerCase();
    const build = (params.get('build') || '').trim().toLowerCase();
    const tab = (params.get('tab') || '').trim().toLowerCase();       // ?page=settings&tab=saves: that Settings tab
    params.delete('tab');
    params.delete('version');
    params.delete('client');
    params.delete('page');
    params.delete('build');
    const rest = params.toString();
    try {
        history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + location.hash);
    } catch (error) { /* the address keeps it */ }
    const target = { client: LINK_ID_RX.test(client) ? client : '', page: LINK_PAGES.includes(page) ? page : '',
        tab: page === 'settings' && SETTINGS_TABS.includes(tab) ? tab : '',
        build: build === 'js' || build === 'wasm' ? build : '', asked: Boolean(client),
        version: /^[0-9a-z][0-9a-z._-]{0,19}$/.test(version) ? version : '' };
    if (target.version && !target.client) target.asked = true;      // a version link waits for the client list too
    return target.client || target.page || target.asked ? target : null;
}
const slugOf = (text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
function findLinkedGame(id) {
    const all = [...Object.values(launcherGames).flatMap((launcher) => launcher.games), ...minorGames];
    return all.find((game) => game.id === id) || all.find((game) => slugOf(game.name) === id || slugOf(game.title) === id) || null;
}
// A page asked for in the link: right away, it needs nothing loaded
function openLinkedPage(page, tab) {
    if (page === 'installations') selectTab('installationsPanel');
    else showPage(page);
    if (page === 'settings' && tab) settingsTab(tab);
}
// The client asked for in the link, once clients.json is in (or failed for good)
// quiet: opened from the launcher's own search, not a link (no client_link_open)
function openLinkTarget(quiet) {
    const target = linkTarget;
    linkTarget = null;
    const linkEvent = quiet ? () => {} : gaEvent;
    if (!target || !target.asked) return;
    if (!gameOverlay.hidden) return;                  // something already started: leave it
    const game = target.client && findLinkedGame(target.client);
    // A version with no client (or a client that isn't here): that version's section
    const section = target.version && launcherFor(target.version);
    if ((!target.client || !game) && section && launcherGames[section]) {
        selectLauncher(section);
        linkEvent('client_link_open', { link_version: target.version, game_client: target.client || 'none', build: target.build || 'any', found: target.client ? 'no' : 'section' });
        if (target.client) showToast(say('share.versionInstead', "That client isn't on this launcher, so here's its version instead."), say('share.notFound', 'Link not found'));
        return;
    }
    // An older version (no section of its own): Minor Versions, where it's listed
    if (target.version && !target.client) {
        showPage('minor');
        linkEvent('client_link_open', { link_version: target.version, game_client: 'none', build: target.build || 'any', found: 'minor' });
        return;
    }
    if (!game || !gameLink(game)) {
        showToast(game ? say('share.notPlayable', "{name} isn't playable yet. Pick another client for now.", { name: game.title })
            : say('share.missing', "That client isn't on this launcher. Pick one from the list."), say('share.notFound', 'Link not found'));
        return;
    }
    linkEvent('client_link_open', { link_version: target.version || 'none', game_client: game.id, build: target.build || 'any', found: 'yes' });
    // &build=: that build for this client from now on, the same as its JS/WASM switch (which shows it). One it doesn't
    // have is left as it was.
    if (target.build && game.variants && game.variants[target.build]) {
        try { storage.setItem('xl-build-' + game.id, target.build); } catch (error) { /* storage blocked: Auto stays */ }
    } else if (target.build) {
        showToast(say('share.noBuild', '{name} has no {build} build, so it uses the one it has.', { name: game.title, build: target.build === 'js' ? 'JavaScript' : 'WebAssembly' }), say('toast.headsUp', 'Heads up'), 'check');
    }
    revealLauncher();
    playerPicked();
    const items = usableSections();
    const direct = items && items.find((item) => item.kind === 'direct' && item.clients.includes(game.id));
    const folder = items && items.find((item) => item.kind === 'folder' && item.clients.includes(game.id));
    const line = launcherFor(String(game.version || ''));
    if (direct || (!items && line)) {
        const key = direct ? sectionKey(direct) : line;
        storage.setItem('selected-' + key, game.id);     // refreshGames picks it
        switchLauncher(key);
        const shown = gamesFor(key).find((g) => g.id === game.id);
        selectGame(shown || game, true);
        if (target.page === 'installations') selectTab('installationsPanel');
        else selectTab('playPanel');
        if (!shown) showToast(say('share.hiddenPicked', "{name} is hidden by your Settings (modded or feature-port clients). It's selected anyway.", { name: game.title }), say('toast.headsUp', 'Heads up'), 'check');
        const play = document.getElementById('playbutton');
        if (play) play.focus({ preventScroll: true });
        return;
    }
    // Minor Versions, or a saved folder: the list, scrolled to its row, which is marked for a moment
    if (folder) openFolder(folder);
    else {
        activeFolder = null;
        renderMinorVersions();
        showPage('minor');
    }
    const row = [...document.querySelectorAll('#minorList .installation')].find((item) => (item.dataset.search || '').split(' ').includes(game.id));
    if (row) {
        row.scrollIntoView({ block: 'center' });
        row.classList.add('isLinked');
        setTimeout(() => row.classList.remove('isLinked'), 2600);
        const play = row.querySelector('.playButton');
        if (play) play.focus({ preventScroll: true });
    } else {
        showToast(say('share.hidden', '{name} is hidden by your Settings (modded or feature-port clients).', { name: game.title }), say('toast.headsUp', 'Heads up'), 'check');
    }
}

// ?play=<path> with no #xl= (the runtime sends a tab back here when a sign-in dropped it, see its lostLink): a fresh
// profile hash, as a normal Play makes, so the game still gets the name and skin (and the GA4/stats off switches).
// No "alt" (a WASM build's JS fallback): clients.json hasn't loaded yet at this point.
function playFromAddress() {
    const params = new URLSearchParams(location.search);
    const path = params.get('play');
    if (!path) return false;
    const start = window.XL_START_HASH || location.hash;    // js/boot.js took it out of the address already
    history.replaceState(null, '', location.pathname);   // a reload goes back to the launcher
    if (!PATH_RX.test(path) || path.split('/').includes('..') || !/\.html$/.test(path)) return false;
    const hash = /^#xl=[A-Za-z0-9_-]*$/.test(start) ? linkHashWithoutWisp(start) : profileHash();
    const title = (params.get('title') || 'Eaglercraft').slice(0, 80);
    openGame(PLAY_BASE + path + hash, { title }, true);
    return true;
}

// A #xl= that came in a link (?play=): never a Wisp server (#xl= w). The game in this page's frame would take it as sent by
// the launcher, so only Settings' Java servers may set one. Read the way the runtime reads it (base64url, UTF-8, JSON): one
// it can't read goes as it is, since the runtime can't read it either.
function linkHashWithoutWisp(hash) {
    const m = /^#xl=([A-Za-z0-9_-]+)$/.exec(hash || '');
    if (!m) return hash;
    let payload;
    try {
        const bin = atob(m[1].replace(/-/g, '+').replace(/_/g, '/'));
        payload = JSON.parse(new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0))));
    } catch (error) { return hash; }
    if (!payload || typeof payload !== 'object' || !('w' in payload)) return hash;
    delete payload.w;
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    let bin = '';
    bytes.forEach((b) => { bin += String.fromCharCode(b); });
    return '#xl=' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// Phase 2: the link that opens a game top-level on PLAY_ORIGIN, made when it's opened (never for drawing a button): the
// profile as always, plus this tab's stats session (s), the overlay settings from Settings (hud) and any extra (nt, join).
function playTopLink(game, more = {}) {
    const own = gameLink(game);
    if (!own) return null;
    const extra = { ...more };
    if (buildFor(game) === 'wasm' && game.variants.js) extra.alt = PLAY_BASE + game.variants.js;
    if (gfxPick && game.features && game.features.graphics) extra.gfx = gfxPick;
    // This tab's beat session goes with it only in this tab: a new tab (nt) is its own session, so two live tabs never
    // share one row (or count one play per tab)
    if (beatAllowed() && !more.nt) extra.s = beatSession();
    extra.hud = hud;
    if (settings.keepAlive === true) extra.ka = 1;
    const wisp = typeof wispField === 'function' ? wispField(game) : null;    // Settings: Java servers (js/wisp.js, opt-in)
    if (wisp) extra.w = wisp;
    return new URL(own, PLAY_ORIGIN + '/').href + '?xl=1' + profileHash(extra);
}
// A link made here (PLAY_BASE + path + #xl=...) as the play host's address, with the ?xl=1 marker when it has a #xl=
function topLinkFrom(link) {
    const at = link.indexOf('#'), path = (at < 0 ? link : link.slice(0, at)).split('?')[0];
    const hash = withPlayHostFields(at < 0 ? '' : link.slice(at));
    return new URL(path, PLAY_ORIGIN + '/').href + (hash ? '?xl=1' + hash : '');
}
// A ?play= address (an old bookmark, a sign-in that dropped the fragment) carries only the profile: add what a normal Play
// sends the play host, the overlay settings (hud), shortcuts (k), this tab's stats session (s) and keep-alive (ka) (GAME-HOST-PLAN H)
function withPlayHostFields(hash) {
    const m = /^#xl=([A-Za-z0-9_-]*)$/.exec(hash || '');
    let payload = { v: 1 };
    if (m && m[1]) {
        try { payload = JSON.parse(atob(m[1].replace(/-/g, '+').replace(/_/g, '/'))); } catch (error) { return hash; }
        if (!payload || typeof payload !== 'object') return hash;
    }
    delete payload.ja;           // a server address only ever comes from "Join a server" here, never from a link
    delete payload.w;            // and a Wisp server only from Settings (Java servers), never from a link
    if (!payload.hud) payload.hud = hud;
    if (!payload.k && gameKeysField()) payload.k = gameKeysField();
    if (!payload.cl && gameCloakField()) payload.cl = gameCloakField();
    if (!payload.s && beatAllowed()) payload.s = beatSession();
    if (settings.keepAlive === true) payload.ka = 1;
    return '#xl=' + btoa(linkJson(payload)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
// Leave for the game's page in this tab. The page hide sends what the beats have waiting (a beacon), and the game's page
// counts its own time from here; back from it (the back/forward cache), launcherPageShow starts again.
function goTop(url, replace) {
    beatLaunch('tab');
    beatInGame = true;
    writePrivCookie();
    if (replace) location.replace(url);
    else location.assign(url);
}

function openGame(link, game, fromAddress, joining) {
    if (!joining) forgetJoin();
    if (PLAY_ORIGIN) {
        // Always a new history entry (never replace), also from a ?play= address (playFromAddress already took that out of
        // the address): the game menu's "Back to launcher" goes back one step, and that step must be this launcher
        goTop(game && game.id && !fromAddress ? playTopLink(game) : topLinkFrom(link), false);
        return;
    }
    if (!fromAddress) beatLaunch('frame');
    gamePlaying = { id: game && game.id || 'none', at: Date.now() };
    beatFlush(true);                 // before the overlay shows: from here on the game frame sends the beats
    // Where focus goes back to when the game is closed (WCAG 2.4.3): the Play button or row that started it
    gameOpener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    const frame = document.createElement('iframe');
    frame.title = game.title;
    frame.allow = 'fullscreen; autoplay; gamepad; clipboard-read; clipboard-write';
    frame.setAttribute('allowfullscreen', '');
    frame.dataset.link = link;
    const bootNote = document.getElementById('gameBootNote');
    if (bootNote) bootNote.hidden = false;   // first boot takes a while: say so until the game has loaded
    frame.src = fastClientLink(link);
    frame.addEventListener('load', () => {
        if (bootNote) bootNote.hidden = true;
        frame.focus();
        // The game page is on this domain: Alt+M reaches the launcher from inside it too (gameMenuKey)
        try {
            frame.contentWindow.addEventListener('keydown', gameMenuKey, true);
        } catch (error) {
            // Another origin: its own menu (the runtime's) is the way out there
        }
    });
    document.getElementById('gameFrameHolder').replaceChildren(frame);
    gameOverlay.hidden = false;
    document.body.classList.add('is-playing');   // hides and unloads the launcher's heavy parts
    homeVisibility();                            // and Home's server checks stop until the game is closed
    setDropdownOpen(false);
    setProfileOpen(false);
    frame.focus();
}

var gamePlaying = null;     // {id, at}: the game in the frame and when it started, for game_end
async function closeGame() {
    setGameMenuOpen(false);
    const choice = await showDialog({
        title: say('game.backTitle', 'Back to the launcher?'),
        text: say('game.backText', "If you're in a world, use Save and Quit to Title first so nothing is lost."),
        buttons: [{ label: say('game.keepPlaying', 'Keep playing'), value: false }, { label: say('game.back', 'Back to launcher'), value: true, primary: true }]
    });
    if (!choice.value) {
        focusGame();
        return;
    }
    document.getElementById('gameFrameHolder').replaceChildren();
    if (gamePlaying) {
        gaEvent('game_end', { game_client: gamePlaying.id, minutes: Math.min(600, Math.round((Date.now() - gamePlaying.at) / 60000)) });
        gamePlaying = null;
    }
    hudPosition = null;
    hudPing = null;
    hudFrameEdits = false;
    renderHudControls();
    forgetJoin();
    const bootNote = document.getElementById('gameBootNote');
    if (bootNote) bootNote.hidden = true;
    gameOverlay.hidden = true;
    document.body.classList.remove('is-playing');
    launcherBeatNow();
    homeVisibility();
    land();
    focusAfterGame();
}

// Back from the game: focus returns to what started it, or to the Play button, or to the page itself, never to nothing
var gameOpener;     // var: openGame can run (from an address) before this line is reached
function focusAfterGame() {
    const shown = (el) => el && el.isConnected && !el.closest('[hidden]') && el.getClientRects().length > 0;
    const opener = gameOpener;
    gameOpener = null;
    const play = document.getElementById('playbutton');
    let target = shown(opener) ? opener : shown(play) ? play : document.querySelector('main');
    if (!target) return;
    if (target.tagName === 'MAIN' && !target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus();
}

function focusGame() {
    const frame = document.querySelector('#gameFrameHolder iframe');
    if (frame) frame.focus();
}

// Game menu: hover opens it; a click on the three lines keeps it open until clicked again
const gameMenu = document.getElementById('gameMenu');
function setGameMenuOpen(open) {
    gameMenu.classList.toggle('is-open', open);
    document.getElementById('gameMenuToggle').setAttribute('aria-expanded', String(open));
}
document.getElementById('gameMenuToggle').addEventListener('click', () => setGameMenuOpen(!gameMenu.classList.contains('is-open')));
// A keyboard way out of the game (WCAG 2.1.2, research H4): Alt+M opens the game menu and moves focus into it, from
// the launcher page or from inside the game's frame (listened to there before the game sees the key). Escape in the
// menu closes it and goes back to the game. A bare Escape stays the game's (it releases the mouse).
function gameMenuKey(event) {
    if (gameOverlay.hidden || dialogDone) return;
    if (event.key === 'Escape' && gameMenu.classList.contains('is-open') && gameMenu.contains(document.activeElement)) {
        event.preventDefault();
        setGameMenuOpen(false);
        focusGame();
        return;
    }
    // The other game shortcuts, and the menu's own one, as set in Settings > Shortcuts (js/look.js; Alt+M by default)
    if (typeof lookKeyAction === 'function' && lookKeyAction(event)) return;
    // The key's position (KeyM: macOS, where Option+M types µ) or the letter it types (AZERTY's M sits elsewhere)
    if (typeof lookKeyIs === 'function' ? !lookKeyIs(event, 'menu', false)
        : !event.altKey || event.ctrlKey || event.metaKey || (event.code !== 'KeyM' && event.key !== 'm' && event.key !== 'M')) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const frame = document.querySelector('#gameFrameHolder iframe');
    try {
        if (frame && frame.contentDocument && frame.contentDocument.pointerLockElement) frame.contentDocument.exitPointerLock();
    } catch (error) {
        // Another origin: the browser's own Escape still releases the mouse
    }
    setGameMenuOpen(true);
    document.getElementById('gameBack').focus();
}
document.addEventListener('keydown', gameMenuKey, true);
document.getElementById('gameBack').addEventListener('click', closeGame);
document.getElementById('gameFullscreen').addEventListener('click', () => {
    setGameMenuOpen(false);
    const frame = document.querySelector('#gameFrameHolder iframe');
    if (document.fullscreenElement) document.exitFullscreen();
    else if (frame) frame.requestFullscreen().catch(() => showToast(say('game.noFullscreen', "This browser won't go fullscreen here.")));
    focusGame();
});
document.getElementById('gameNewTab').addEventListener('click', () => {
    setGameMenuOpen(false);
    const frame = document.querySelector('#gameFrameHolder iframe');
    if (frame) openInNewTab(frame.dataset.link, { title: frame.title });
});
// In-game overlay: drawn by the runtime inside the game page. Its settings are one JSON key, "xl-hud", the same
// one the runtime reads when the games are on this domain (a game in another tab picks changes up by itself).
// Settings and the game menu show the same choices. A running game in the frame gets each change as
// {xl: 'hud', cmd: 'config', value}, says whether it can read positions and has Edit layout ({xl: 'hud-state'}),
// opens Edit layout on {xl: 'hud', cmd: 'edit', value: true}, and sends back what the player arranged ({xl: 'hud-saved'}).
const HUD_KEY = 'xl-hud';
// hud-rules:start (the runtime has the same functions; the clients repo's test/worker.test.mjs runs both)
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
    // t: when the player last changed them (ms); on a play host the game keeps whichever is newer (GAME-HOST-PLAN C)
    if (typeof raw.t === 'number' && isFinite(raw.t) && raw.t > 0 && raw.t < 1e14) s.t = Math.floor(raw.t);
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
let hud = readHud();
let hudPosition = null;      // can the running game read positions (coordinates, facing, speed)? null: no game, or it didn't say
let hudFrameEdits = false;   // the running game's overlay has Edit layout (an older runtime doesn't)
let hudPing = null;          // can the running game read ping (1.8 servers)? null: no game, or it didn't say
function readHud() {
    try {
        return hudSettings(JSON.parse(storage.getItem(HUD_KEY)));
    } catch (error) {
        return hudSettings(null);
    }
}
function hudFrame() {
    const frame = document.querySelector('#gameFrameHolder iframe');
    return frame && frame.contentWindow;
}
function hudSendConfig() {
    const target = hudFrame();
    if (target) target.postMessage({ xl: 'hud', cmd: 'config', value: hud }, '*');
}
function storeHud() {
    try {
        storage.setItem(HUD_KEY, JSON.stringify(hud));
    } catch (error) { /* kept for this visit only */ }
}
function saveHud(change) {
    hud = hudSettings(Object.assign({}, hud, change, { t: Date.now() }));
    storeHud();
    renderHudControls();
    hudSendConfig();
    if (hudEdit) {
        buildHudPreview();
        hudEdit.draw();
    }
}
// Every control carries data-hud (the setting) and, for a choice, data-value
function renderHudControls() {
    document.querySelectorAll('[data-hud]').forEach((control) => {
        const key = control.dataset.hud;
        if (control.type === 'checkbox') control.checked = hud[key] === true;
        else if (control.type === 'radio') control.checked = hud[key] === control.value;
        else if (control.type === 'range') control.value = String(hud[key]);
        else control.classList.toggle('is-selected', hud[key] === control.dataset.value);
    });
    document.querySelectorAll('.hudBgValue').forEach((label) => { label.textContent = hud.bg + '%'; });
    document.querySelectorAll('.hudControls').forEach((box) => box.classList.toggle('is-off', !hud.on));
    document.querySelectorAll('.hudNoPosition').forEach((note) => { note.hidden = hudPosition !== false; });
    document.querySelectorAll('.hudNoPing').forEach((note) => { note.hidden = hudPing !== false || !hud.ping; });
    document.querySelectorAll('.hudGridOnly').forEach((row) => { row.hidden = hud.mode !== 'grid'; });
    document.querySelectorAll('.hudCornerLabel').forEach((label) => { label.textContent = hud.mode === 'preset' ? say('hud.corner', 'Corner') : say('hud.newStart', 'New readouts start'); });
    renderHudPickers();
}
// The readouts, by group (2026-11-24, Preston: lots of overlays, and not one long list of checkboxes). Settings shows
// them as cards (search, a group filter, a sample of each, Show all / Hide all, scrolling); the game menu as compact
// chips. Each card or chip holds an ordinary checkbox with data-hud, so saving works as for every other control.
const HUD_SAMPLES = { fps: '60 (avg 58)', coords: '-182.4 / 71.0 / 240.7', facing: 'N (-Z)', speed: '4.3 b/s', ping: '48 ms', cps: '3 | 0', session: '12:48',
    frame: '16.7 ms (worst 21)', memory: '412 / 4096 MB', device: '8 threads · 8 GB', screen: '1920×1080 @1.25x', nether: '-22.8 / 30.1',
    chunk: '-12, 15 (in 9, 0)', distance: '1.2k blocks', server: 'play.example.net', battery: '85% charging',
    health: '♥ 8.5 / 10', food: '18 / 20 (saturation 2.5)', xp: 'Level 12 (42%)', effects: 'Speed II 1:23', tps: '19.8 (est.)',
    worldtime: 'Day 3, 14:30', weather: 'Rain', fpsjoin: '57', pingjoin: '52 ms' };
const HUD_GROUPS = ['Performance', 'Position', 'Input', 'Connection', 'Server game', 'Time', 'Device'];
// A group's or a readout's name and hint in the page's language (HUD_GROUPS / HUD_INFO keep the English, used as ids)
const hudGroupName = (g) => say('hud.group.' + g.toLowerCase().replace(/ /g, '-'), g);
const HUD_INFO = {
    fps: ['Performance', 'FPS', 'Frames per second, with the last minute\'s average.'],
    frame: ['Performance', 'Frame time', 'How long a frame takes, and the slowest one in the last second (stutters show here).'],
    memory: ['Performance', 'RAM', 'Memory the game is using, out of what the browser allows it (Chrome and Edge).'],
    coords: ['Position', 'Coordinates', 'Where you are: X / Y / Z.'],
    nether: ['Position', 'Nether XZ', 'Your X and Z divided by 8: where a Nether portal here comes out.'],
    chunk: ['Position', 'Chunk', 'Which chunk you\'re in, and where inside it.'],
    facing: ['Position', 'Facing', 'North, east, south or west, and the axis you look along.'],
    speed: ['Position', 'Speed', 'How fast you move, in blocks per second.'],
    distance: ['Position', 'Walked', 'Blocks walked, flown and swum this session (teleports don\'t count).'],
    cps: ['Input', 'CPS', 'Clicks per second, left | right.'],
    keys: ['Input', 'Keystrokes', 'W A S D, both mouse buttons and space, lit while held.'],
    ping: ['Connection', 'Ping', 'The ping the server shows for you in its player list (1.8 servers).'],
    server: ['Connection', 'Server', 'The server you\'re on, or Singleplayer.'],
    health: ['Server game', 'Health', 'Your hearts, as the server tells the game (1.8 servers).'],
    food: ['Server game', 'Food', 'Hunger and saturation (1.8 servers).'],
    xp: ['Server game', 'XP', 'Your level and how far into it (1.8 servers).'],
    effects: ['Server game', 'Effects', 'Potion effects on you, with the time left (1.8 servers).'],
    tps: ['Server game', 'TPS', 'How fast the server runs, worked out from its clock: 20 is full speed (1.8 servers).'],
    worldtime: ['Server game', 'World time', 'The day in the world and its time of day (1.8 servers).'],
    weather: ['Server game', 'Weather', 'Clear, rain or thunder (1.8 servers).'],
    session: ['Time', 'Session', 'How long you\'ve been playing this time.'],
    clock: ['Time', 'Clock', 'The time on your computer.'],
    date: ['Time', 'Date', 'Today\'s date.'],
    device: ['Device', 'Device', 'Your processor\'s threads and the device\'s memory.'],
    screen: ['Device', 'Screen', 'The game\'s size in pixels and the screen\'s scale.'],
    battery: ['Device', 'Battery', 'Battery level, and whether it\'s charging (Chrome and Edge).'],
    fpsjoin: ['Performance', 'Avg FPS since joining', 'Your average frames per second since you joined this world or server; it starts again when you join another.'],
    pingjoin: ['Connection', 'Avg ping since joining', 'Your average ping since you joined this server; it starts again when you join another (1.8 servers).']
};
// The averages since joining (2026-12-06) take their label and hint from assets/lang (hud.fpsJoin, hud.fpsJoin.hint, ...)
const HUD_INFO_KEYS = { fpsjoin: 'hud.fpsJoin', pingjoin: 'hud.pingJoin' };
const hudInfoText = (name) => HUD_INFO_KEYS[name] ? [say(HUD_INFO_KEYS[name], HUD_INFO[name][1]), say(HUD_INFO_KEYS[name] + '.hint', HUD_INFO[name][2])] : HUD_INFO[name].slice(1);
const HUD_POSITION_READOUTS = ['coords', 'nether', 'chunk', 'facing', 'speed', 'distance', 'server'];
function hudSample(name) {
    const now = new Date();
    if (name === 'clock') return String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
    if (name === 'date') return now.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' });
    return HUD_SAMPLES[name] || '';
}
function buildHudPickers() {
    document.querySelectorAll('[data-hud-picker]').forEach((picker) => {
        const full = picker.dataset.hudPicker === 'full';
        picker.replaceChildren();
        const tools = document.createElement('div');
        tools.className = 'hudPickerTools';
        let search = null, filter = 'All';
        const chips = [];
        if (full) {
            search = document.createElement('input');
            search.type = 'search';
            search.className = 'hudPickerSearch';
            search.placeholder = say('hud.search', 'Search readouts');
            search.setAttribute('aria-label', search.placeholder);
            tools.appendChild(search);
            const groups = document.createElement('div');
            groups.className = 'hudPickerGroups';
            groups.setAttribute('role', 'group');
            groups.setAttribute('aria-label', say('hud.showGroup', 'Show a group'));
            ['All'].concat(HUD_GROUPS).forEach((g) => {
                const b = document.createElement('button');
                b.type = 'button';
                b.className = 'hudGroupChip';
                b.textContent = hudGroupName(g);
                b.dataset.group = g;
                b.setAttribute('aria-pressed', String(g === 'All'));
                b.addEventListener('click', () => {
                    filter = g;
                    chips.forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.group === g)));
                    applyFilter();
                });
                chips.push(b);
                groups.appendChild(b);
            });
            tools.appendChild(groups);
        }
        const count = document.createElement('span');
        count.className = 'hudPickerCount';
        tools.appendChild(count);
        [[say('hud.showAll', 'Show all'), true], [say('hud.hideAll', 'Hide all'), false]].forEach(([label, on]) => {
            const b = document.createElement('button');
            b.type = 'button';
            b.className = 'hudPickerAll' + (full ? ' smallButton' : '');
            b.textContent = label;
            b.addEventListener('click', () => {
                const change = {};
                HUD_ITEMS.forEach((k) => { change[k] = on; });
                if (on) change.on = true;
                saveHud(change);
            });
            tools.appendChild(b);
        });
        picker.appendChild(tools);
        const list = document.createElement('div');
        list.className = full ? 'hudCards' : 'hudChips';
        const items = [];
        HUD_GROUPS.forEach((group) => {
            const head = document.createElement('p');
            head.className = 'hudGroupHead';
            head.textContent = hudGroupName(group);
            head.dataset.group = group;
            list.appendChild(head);
            const names = HUD_ITEMS.filter((n) => HUD_INFO[n] && HUD_INFO[n][0] === group);
            names.forEach((name) => {
                const [label, hint] = HUD_INFO_KEYS[name] ? hudInfoText(name) : [say('hud.info.' + name, HUD_INFO[name][1]), say('hud.info.' + name + '.hint', HUD_INFO[name][2])];
                const box = document.createElement('label');
                box.className = full ? 'hudCard' : 'hudChip';
                box.dataset.readout = name;
                box.title = hint;
                const input = document.createElement('input');
                input.type = 'checkbox';
                input.dataset.hud = name;
                if (full) {
                    input.className = 'switch';
                    const text = document.createElement('span');
                    text.className = 'hudCardText';
                    const strong = document.createElement('strong');
                    strong.textContent = label;
                    const sample = document.createElement('code');
                    sample.className = 'hudCardSample';
                    if (name === 'keys') sample.textContent = 'W  A S D';
                    else sample.textContent = hudSample(name);
                    const small = document.createElement('span');
                    small.className = 'hudCardHint';
                    small.textContent = hint;
                    const later = document.createElement('span');
                    later.className = 'hudCardNo';
                    later.textContent = say('hud.notInGame', "Not in the game that's open");
                    later.hidden = true;
                    text.append(strong, sample, small, later);
                    box.append(text, input);
                } else {
                    const span = document.createElement('span');
                    span.textContent = label;
                    box.append(input, span);
                }
                list.appendChild(box);
                items.push({ name, box, head, text: (label + ' ' + hint + ' ' + hudGroupName(group)).toLowerCase() });
            });
        });
        picker.appendChild(list);
        function applyFilter() {
            const q = search ? search.value.trim().toLowerCase() : '';
            const shown = {};
            items.forEach((it) => {
                const ok = (filter === 'All' || HUD_INFO[it.name][0] === filter) && (!q || it.text.includes(q));
                it.box.hidden = !ok;
                if (ok) shown[HUD_INFO[it.name][0]] = true;
            });
            list.querySelectorAll('.hudGroupHead').forEach((h) => { h.hidden = !shown[h.dataset.group]; });
        }
        if (search) search.addEventListener('input', applyFilter);
        picker._count = count;
    });
}
function renderHudPickers() {
    const on = HUD_ITEMS.filter((k) => hud[k] === true).length;
    document.querySelectorAll('[data-hud-picker]').forEach((picker) => {
        if (picker._count) picker._count.textContent = say('hud.count', '{on} of {total} on', { on, total: HUD_ITEMS.length });
        picker.querySelectorAll('[data-readout]').forEach((box) => {
            const name = box.dataset.readout;
            const no = (hudPosition === false && HUD_POSITION_READOUTS.includes(name)) || (hudPing === false && name === 'ping');
            box.classList.toggle('is-on', hud[name] === true);
            box.classList.toggle('is-unavailable', no);
            const note = box.querySelector('.hudCardNo');
            if (note) note.hidden = !no;
        });
    });
}
buildHudPickers();
document.querySelectorAll('[data-hud]').forEach((control) => {
    const key = control.dataset.hud;
    if (control.type === 'checkbox') control.addEventListener('change', () => saveHud({ [key]: control.checked, ...(key !== 'on' && control.checked ? { on: true } : {}) }));
    else if (control.type === 'radio') control.addEventListener('change', () => { if (control.checked) saveHud({ [key]: control.value }); });
    else if (control.type === 'range') control.addEventListener('input', () => saveHud({ [key]: Number(control.value) }));
    else control.addEventListener('click', () => saveHud({ [key]: control.dataset.value }));
});
// Edit layout: in a running game its overlay does it (the real widgets, over the real game). Otherwise
// (Settings, or a game whose overlay is older) the launcher shows sample widgets the size of the window,
// which is the size of the game area here, with the same rules.
document.querySelectorAll('.hudEditLayout').forEach((button) => button.addEventListener('click', () => {
    setGameMenuOpen(false);
    const target = hudFrame();
    if (target && hudFrameEdits) {
        if (!hud.on) saveHud({ on: true });
        target.postMessage({ xl: 'hud', cmd: 'edit', value: true }, '*');
        focusGame();
    } else {
        openHudEditor();
    }
}));
document.querySelectorAll('.hudResetLayout').forEach((button) => button.addEventListener('click', () => {
    saveHud({ w: {}, pos: 'tl' });
    showToast(say('hud.resetDone', "Every readout is back in the top-left corner, at the overlay's size and background."), say('hud.resetTitle', 'Layout reset'), 'check');
}));

let hudEdit = null;          // the launcher's own Edit layout, while it's open
let hudPreview = null;       // its sample widgets
let hudPreviewWidgets = {};
let hudDragAt = null;
const HUD_CLEAR = 42;        // the game menu's button, as the overlay keeps clear of it in the launcher's frame
function buildHudPreview() {
    if (!hudPreview) return;
    hudPreviewWidgets = {};
    const list = [];
    HUD_ORDER.forEach((name) => {
        if (!hud[name] || (hudPosition === false && (name === 'facing' || name === 'speed'))) return;
        const part = hudBody(document, name);
        const now = new Date();
        if (part.value) part.value.textContent = hudSample(name);
        if (part.keys) Object.keys(part.keys).forEach((key) => hudKeyStyle(part.keys[key], key === 'W'));
        hudPreviewWidgets[name] = part.el;
        list.push(part.el);
    });
    hudPreview.replaceChildren(...list);
    arrangeHudPreview();
}
function arrangeHudPreview() {
    if (!hudPreview || !hudEdit) return;
    hudArrange(hud, hudPreview, hudPreviewWidgets, hudEdit.selected() || '', hudDragAt, window.innerWidth, window.innerHeight, HUD_CLEAR);
    hudEdit.keep();
}
function hudEditListener(event) {
    if (hudEdit) hudEditEvent(hudEdit, event);
}
function openHudEditor() {
    if (hudEdit) return;
    if (!hud.on) saveHud({ on: true });
    hudPreview = document.createElement('div');
    document.body.appendChild(hudPreview);
    hudEdit = hudEditor({
        doc: document, clear: HUD_CLEAR,
        items: () => hudItems(hud, hudPreview, hudPreviewWidgets),
        settings: () => hud,
        move(name, left, top) {
            hudDragAt = name ? { name, left, top } : null;
            arrangeHudPreview();
        },
        save(next) {
            hud = hudSettings(Object.assign({}, next, { t: Date.now() }));
            storeHud();
            renderHudControls();
            hudSendConfig();
            buildHudPreview();
        },
        done: closeHudEditor
    });
    buildHudPreview();
    hudEdit.draw();
    arrangeHudPreview();
    HUD_EDIT_EVENTS.forEach((type) => window.addEventListener(type, hudEditListener, { capture: true, passive: false }));
    window.addEventListener('resize', arrangeHudPreview);
}
function closeHudEditor() {
    if (!hudEdit) return;
    HUD_EDIT_EVENTS.forEach((type) => window.removeEventListener(type, hudEditListener, { capture: true }));
    window.removeEventListener('resize', arrangeHudPreview);
    hudEdit.stop();
    hudEdit = null;
    hudPreview.remove();
    hudPreview = null;
    hudDragAt = null;
    if (!gameOverlay.hidden) focusGame();
}

window.addEventListener('message', (event) => {
    const data = event.data;
    if (!data || (data.xl !== 'hud-state' && data.xl !== 'hud-saved') || !hudFrame() || event.source !== hudFrame()) return;
    if (data.xl === 'hud-saved') {
        // the player arranged the widgets in the game: keep it (no echo back, the game has it)
        hud = hudSettings(data.value);
        storeHud();
        renderHudControls();
        return;
    }
    // The game's overlay just started (or answered): give it the current settings. An older runtime
    // doesn't say whether it can read positions: unknown, not "can't".
    hudPosition = typeof data.position === 'boolean' ? data.position : null;
    hudPing = typeof data.ping === 'boolean' ? data.ping : null;
    hudFrameEdits = data.edit === true;
    if (data.editing === false && document.activeElement !== document.querySelector('#gameFrameHolder iframe')) focusGame();
    renderHudControls();
    if (data.editing !== true) hudSendConfig();
});
window.addEventListener('storage', (event) => {
    if (event.key !== HUD_KEY) return;
    hud = readHud();
    renderHudControls();
});
renderHudControls();

document.getElementById('playbutton').addEventListener('click', (event) => {
    if (currentGame) playClicked(event, currentGame);
});
document.getElementById('playbutton').addEventListener('auxclick', (event) => {   // middle click: a new tab
    if (currentGame && event.button === 1) playClicked(event, currentGame);
});
// Google Analytics 4 when config.js has an ID. The Legal page covers it. Every screen counts as its own page, as the
// old site's separate pages did: /section/<name>, /folder/<name>, /minor, /settings, /credits, /legal, /news.
// Each page gets its own clean address, set before its page_view so later events (scrolls, game_launch) carry it
// too, and a #xl= profile or ?play= link in the real one never reaches Google.
const GA_ID = /^G-[A-Z0-9]{4,20}$/.test(String(XL_CONFIG.GA4_ID || '')) ? String(XL_CONFIG.GA4_ID) : '';
// Your own domains: the Worker's config.js says OWN_DOMAIN there. Every hit carries the address and the flag (site_host,
// own_domain), and the games on that domain (same address, same storage) read xl-own-domain to say the same.
const OWN_DOMAIN = XL_CONFIG.OWN_DOMAIN === true;
try { if (OWN_DOMAIN) storage.setItem('xl-own-domain', '1'); else storage.removeItem('xl-own-domain'); } catch (error) { /* this visit */ }
const GA_SITE = { site_host: location.hostname, own_domain: OWN_DOMAIN ? 'yes' : 'no' };

// ---- EaglerList's portal (2026-12-16). EaglerList's Play page (https://eaglerlist.net/play?portal=1) shows this launcher in
// a frame; js/eaglerlist-embed.js (loaded in <head>) says when (html.xl-embed, window.XL_EMBED, an "xl-embed" event when
// only known later). Preston: "treat it like a mirror except instead of it saying Mirror at the top say EaglerList", and
// every feature either works in the frame or says it doesn't. So nothing is hidden. In the portal:
//   - the Mirror tag says "EaglerList" (with its own explanation, and no link);
//   - Settings › General says once that saves and settings there are kept apart from the launcher opened directly;
//   - EaglerList's frame has no allow-popups and no allow-top-navigation (claude-handoff/eaglerlist-kit/README.md): a link
//     to a new tab or another site, window.open, and the play host's own pages (packs, mods, worlds, move my worlds; their
//     frame-ancestors are 'none') show "Not available inside EaglerList" with this launcher's own address and Copy link;
//   - Play always plays in the frame (no new tab), downloads (allow-downloads) and game pages (the play Worker's
//     PLAY_FRAME_ANCESTORS) work as usual;
//   - GA4 hits carry embed: "eaglerlist" (only with the visitor's yes, as everywhere: the consent banner stays) and our own
//     beats carry em: "eaglerlist" (a source label only; the play Worker counts it as embed_* metrics).
// Normal visits and real mirrors are exactly as before: none of this runs unless the page is in EaglerList's frame.
// embed-rules:start (eagler-clients test/launcher-portal.test.mjs runs these)
const EMBED_PARTNER = 'eaglerlist';
function inEmbed() {
    return window.XL_EMBED === EMBED_PARTNER && document.documentElement.classList.contains('xl-embed');
}
// fn once portal mode is known: now, or when EaglerList's hello message turns it on (Firefox)
function whenEmbed(fn) {
    if (inEmbed()) { fn(); return; }
    document.addEventListener('xl-embed', function once() {
        if (!inEmbed()) return;
        document.removeEventListener('xl-embed', once);
        fn();
    });
}
// This launcher's own address (no ?embed=, no #): where to go to use what the frame can't. Never a written-in domain.
function launcherHome() {
    const url = new URL('./', document.baseURI);     // the root, also from a page address like /s/<id>
    url.search = '';
    url.hash = '';
    return url.href;
}
// The one "can't do that here" message. link: what the player tried to open (copied by Copy link), else this launcher.
function embedBlocked(link) {
    const home = launcherHome();
    const target = typeof link === 'string' && /^https?:/i.test(link) ? link : home;
    showDialog({
        title: say('embed.noTitle', 'Not available inside EaglerList'),
        text: say('embed.noText', "EaglerList's frame can't open new tabs, other sites or this page. Open the launcher directly to use it: {url}", { url: home }),
        buttons: [{ label: say('embed.copy', 'Copy link'), value: 'copy' }, { label: say('dialog.ok', 'OK'), value: true, primary: true }]
    }).then(async (choice) => {
        if (choice.value !== 'copy') return;
        if (await copyText(target)) showToast(target, say('home.copied', 'Copied'), 'check');
        else showToast(say('embed.copyFailed', "Couldn't copy here. The address is {url}", { url: target }));
    });
}
// A link the frame can't follow: a new tab (no allow-popups) or another site (EaglerList's frame-src allows only us and the play host)
function embedLinkAway(link) {
    if (link.hasAttribute('download')) return false;            // allow-downloads: offline downloads and world files work
    let url;
    try { url = new URL(link.getAttribute('href'), document.baseURI); } catch (error) { return true; }
    if (url.protocol === 'javascript:') return false;
    if (link.target && link.target !== '_self') return true;
    return url.origin !== location.origin;
}
// embed-rules:end
whenEmbed(() => {
    GA_SITE.embed = EMBED_PARTNER;               // every GA4 hit from here (startAnalytics sets GA_SITE; see also below)
    if (typeof window.gtag === 'function') gtag('set', { embed: EMBED_PARTNER });   // GA4 already started (Firefox: told later)
    // The tag a mirror shows, saying EaglerList (index.html #mirrorTag): an explanation instead of a link
    const tag = document.getElementById('mirrorTag');
    if (tag) {
        tag.removeAttribute('href');
        tag.removeAttribute('rel');
        tag.classList.add('embedTag');
        tag.tabIndex = 0;
        tag.setAttribute('role', 'button');
        tag.removeAttribute('target');
        tag.classList.remove('embeddedTag', 'unknownTag');      // EaglerList's hello came after the Embedded tag (Firefox)
        const label = tag.firstElementChild;
        if (label) { label.dataset.i18n = 'sidebar.embed'; label.textContent = say('sidebar.embed', 'EaglerList'); }
        const tip = document.getElementById('mirrorTip');
        if (tip) { tip.dataset.i18n = 'sidebar.embedTip'; tip.textContent = say('sidebar.embedTip', "You're playing through EaglerList, our partner. Saves and settings here are kept apart from the launcher opened directly."); }
        tag.setAttribute('aria-label', say('sidebar.embedLabel', 'Playing through EaglerList: what this means'));
        const explain = (event) => {
            event.preventDefault();
            showDialog({
                title: say('embed.title', 'Playing through EaglerList'),
                text: say('sidebar.embedTip', "You're playing through EaglerList, our partner. Saves and settings here are kept apart from the launcher opened directly.") + ' ' +
                    say('embed.direct', 'The launcher on its own: {url}', { url: launcherHome() }),
                buttons: [{ label: say('embed.copy', 'Copy link'), value: 'copy' }, { label: say('dialog.ok', 'OK'), value: true, primary: true }]
            }).then(async (choice) => {
                if (choice.value === 'copy' && await copyText(launcherHome())) showToast(launcherHome(), say('home.copied', 'Copied'), 'check');
            });
        };
        tag.addEventListener('click', explain);
        tag.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') explain(event); });
        tag.hidden = false;
    }
    // Settings › General: said once, where the player looks for it
    const group = document.getElementById('embedGroup');
    if (group) {
        group.hidden = false;
        const where = document.getElementById('embedHome');
        if (where) where.textContent = launcherHome();
        const copy = document.getElementById('embedCopy');
        if (copy) copy.addEventListener('click', async () => { if (await copyText(launcherHome())) showToast(launcherHome(), say('home.copied', 'Copied'), 'check'); });
    }
    // Links to a new tab or another site, and the middle button on any link: the message instead of a dead click
    const guard = (event) => {
        const link = event.target instanceof Element && event.target.closest('a[href]');
        if (!link || (event.type === 'auxclick' && event.button !== 1) || (event.type === 'click' && !embedLinkAway(link) && !event.ctrlKey && !event.metaKey && !event.shiftKey)) return;
        if (event.type === 'auxclick' && link.hasAttribute('download')) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        let href = '';
        try { href = new URL(link.getAttribute('href'), document.baseURI).href; } catch (error) { /* this launcher's address instead */ }
        embedBlocked(href);
    };
    document.addEventListener('click', guard, true);
    document.addEventListener('auxclick', guard, true);
    // Anything that opens a window (Discord, a banner, World backups, a game in a new tab): the frame would swallow it
    window.open = function (url) {
        let href = '';
        try { href = url ? new URL(String(url), document.baseURI).href : ''; } catch (error) { /* this launcher's address instead */ }
        embedBlocked(href);
        return null;
    };
    // EaglerList's own server list (the Development site's Servers page) inside EaglerList: say where it is instead
    const list = document.getElementById('eaglerlistFrame');
    if (list && !document.getElementById('embedServersNote')) {
        const note = document.createElement('p');
        note.className = 'installationsHint';
        note.id = 'embedServersNote';
        note.setAttribute('role', 'status');
        note.dataset.i18n = 'embed.servers';
        note.textContent = say('embed.servers', "You're on EaglerList already: its server list is on its own pages. Copy an address there, then use Join a server here.");
        list.hidden = true;
        list.before(note);
    }
});
// A mirror (an own domain) says so: a small "Mirror ?" tag under the site's name, which links to the main site
// (MAIN_URL, from the Worker: its LAUNCHER_URL). Hovering or focusing it explains (Preston, 2026-11-25).
(() => {
    const tag = document.getElementById('mirrorTag');
    if (!tag || !OWN_DOMAIN || inEmbed()) return;      // in EaglerList's portal the tag says EaglerList (above)
    let main = null;
    try {
        const u = new URL(String(XL_CONFIG.MAIN_URL || ''));
        if (u.protocol === 'https:' && !u.username && !u.password && u.host !== location.host) main = u.origin + '/';
    } catch (error) { /* no main address: no tag */ }
    if (!main) return;
    const host = new URL(main).host;
    tag.href = main;
    tag.rel = 'noopener';
    const tip = document.getElementById('mirrorTip');
    if (tip) tip.textContent = say('sidebar.mirrorTip', 'This is a mirror of {host}. Click to go to the main site. Saves and settings here are separate from there.', { host });
    tag.setAttribute('aria-label', say('sidebar.mirrorLabel', 'Mirror of {host}: go to the main site', { host }));
    tag.hidden = false;
})();
// Embedded / Unknown (Preston, 2026-12-16): where the Mirror tag sits, say so when this launcher is shown inside another
// site's frame (not EaglerList's portal, which has its own tag) or is served from an address that isn't ours or an approved
// mirror (a proxy or a copy: config.js's SERVED_HOST, written by our Worker, doesn't match). A tag only: nothing is blocked.
// The main and Development sites, served by our Worker at their own address and not framed, show nothing new.
(() => {
    const tag = document.getElementById('mirrorTag');
    if (!tag || inEmbed()) return;
    let framed = false;
    try { framed = window.top !== window.self; } catch (error) { framed = true; }
    const served = String(XL_CONFIG.SERVED_HOST || '').toLowerCase();
    const unknown = !OWN_DOMAIN && served !== location.host.toLowerCase();
    if (!framed && !unknown) return;                    // ours, or a mirror (its own tag above)
    const kind = framed ? 'embedded' : 'unknown';
    const label = tag.querySelector('[data-i18n="sidebar.mirror"]');
    if (label) { label.dataset.i18n = 'sidebar.' + kind; label.textContent = say('sidebar.' + kind, framed ? 'Embedded' : 'Unknown'); }
    let target = null;
    if (framed) target = launcherHome();
    else if (/^[a-z0-9.-]{1,253}(?::\d{1,5})?$/.test(served)) target = 'https://' + served + '/';
    const tip = document.getElementById('mirrorTip');
    const tipKey = 'sidebar.' + kind + 'Tip' + (target ? '' : 'NoLink');
    const tips = {
        'sidebar.embeddedTip': "This launcher is shown inside another site. Click to open it on its own. Saves and settings may be kept apart from there.",
        'sidebar.unknownTip': "This copy of the launcher isn't on one of our addresses, so we can't vouch for it. Click to go to the real launcher.",
        'sidebar.unknownTipNoLink': "This copy of the launcher isn't on one of our addresses, so we can't vouch for it."
    };
    if (tip) { tip.dataset.i18n = tipKey; tip.textContent = say(tipKey, tips[tipKey] || tips['sidebar.embeddedTip']); }
    if (target) { tag.href = target; tag.target = '_blank'; tag.rel = 'noopener'; }
    else { tag.removeAttribute('href'); tag.tabIndex = 0; }
    tag.classList.add(framed ? 'embeddedTag' : 'unknownTag');
    tag.setAttribute('aria-label', (label ? label.textContent : kind) + ': ' + (tip ? tip.textContent : ''));
    tag.hidden = false;
})();
let gaStarted = false;
function startAnalytics(consented) {
    if (!GA_ID || gaStarted) return;
    gaStarted = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    // Consent mode, basic: this only runs after Accept (where it's asked for), and Google is told so before anything else.
    // Everywhere, not only where consent is asked: no ad storage, no ad user data, no ad personalisation, and no Google
    // signals or ad personalisation through gtag('set') too, so it holds for every hit (research round 3, C3).
    gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: consented ? 'denied' : 'granted' });
    if (consented) gtag('consent', 'update', { analytics_storage: 'granted' });
    gtag('set', 'allow_google_signals', false);
    gtag('set', 'allow_ad_personalization_signals', false);
    gtag('js', new Date());
    gtag('config', GA_ID, { allow_google_signals: false, allow_ad_personalization_signals: false, send_page_view: false,
        page_location: location.origin + '/', page_title: 'Minecraft Launcher', ...GA_SITE,
        // EaglerList's portal: a frame on another site, where a plain (SameSite=Lax) cookie can't be kept, so GA4's own
        // cookie is a partitioned one, for this launcher inside EaglerList only (browsers that refuse it: a new visitor each time)
        ...(inEmbed() ? { cookie_flags: 'SameSite=None;Secure;Partitioned' } : {}) });
    gtag('set', GA_SITE);
    // What this browser can run, so reports can split by it (user scope)
    gtag('set', 'user_properties', { wasm_support: WASM_CAPABLE ? 'yes' : 'no', touch_device: (navigator.maxTouchPoints || 0) > 0 ? 'yes' : 'no' });
    const script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + encodeURIComponent(GA_ID);
    document.head.appendChild(script);
    gaTrackNews();
    gaScreen();
    gaWaiting.splice(0).forEach(([name, params]) => gtag('event', name, params));
}
let gaLastPath = '';
function gaPageView(path, title) {
    if (!window.gtag || path === gaLastPath) return;
    gaLastPath = path;
    const page = { page_location: location.origin + path, page_title: title + ' | Minecraft Launcher' };
    gtag('set', page);
    gtag('event', 'page_view', page);
}
// ---- GA4 events (Preston, 2026-12-10: "make sure the ga4 is fully working with all the events and i can add more events")
// Every event the launcher sends, with the details (parameters) it may carry: the one list to read or add to. To add one:
// put a line here, then call gaEvent('name', {...}) where it happens, or, for a plain button or link, give it
// data-ga-event="name" and data-ga-<param>="value" attributes (no code). GA4-EVENTS.md lists them all for reports.
// GA4's own limits are checked: names in snake_case, at most 40 characters, not starting with ga_/google_/firebase_;
// at most 25 details, names at most 40 characters, values at most 100. Anything else is warned about in the console
// and not sent, so a typo can't quietly start a new, wrong event in the reports. Never a username, skin, chat or server.
const GA_EVENTS = {
    play_click: ['game_client', 'mobile_friendly', 'new_tab', 'transport_type'],  // Play pressed (transport_type: beacon, Ranked)
    server_join: ['game_client', 'source'],                                      // Join a server
    favourite: ['game_client', 'value'],                                         // a client starred or unstarred
    share: ['method', 'content_type', 'item_id', 'build', 'with_server'],       // a client's link copied (with_server: testing)
    server_link_join: ['game_client'],
    search_suggest: ['source'],                                                 // no search results: Suggest it on Discord                                          // a client link with a server, joined straight away (testing)
    search: ['search_term', 'search_box'],                                       // a search box used
    setting_change: ['setting', 'value'],                                        // a Settings choice changed
    discord_invite: ['action'],                                                  // the Discord window
    server_list_open: ['list', 'kind'],                                          // Home: Find more servers (both sites)
    offline_download: ['game_client'],                                           // a client's Download offline (testing)
    tip: ['tip_id', 'action'],                                                   // a tip shown, closed (x, auto, never) or Join Discord (testing)
    tester_tool: ['tool', 'value'],                                              // Settings > Tester (testing)
    client_details: ['game_client'],                                             // a client's About / credits opened
    game_end: ['game_client', 'minutes']                                         // back to the launcher: how long it was played
};
const GA_NAME_RX = /^(?!ga_|google_|firebase_)[a-z][a-z0-9_]{0,39}$/;
function gaClean(name, params) {
    const allowed = GA_EVENTS[name];
    if (!allowed || !GA_NAME_RX.test(name)) { console.warn('[GA4] not sent: "' + name + '" is not in GA_EVENTS (js/index.js)'); return null; }
    const out = {};
    for (const [key, value] of Object.entries(params || {})) {
        if (!allowed.includes(key)) { console.warn('[GA4] "' + name + '": detail "' + key + '" is not listed in GA_EVENTS, left out'); continue; }
        if (value === undefined || value === null) continue;
        out[key] = typeof value === 'number' || typeof value === 'boolean' ? value : String(value).slice(0, 100);
    }
    return out;
}
// One event, only when GA4 is running here (consent given or not needed). Before then, kept (at most 10) and sent if it starts.
const gaWaiting = [];
function gaEvent(name, params) {
    const clean = gaClean(name, params);
    if (!clean) return;
    if (window.gtag && gaStarted) gtag('event', name, clean);
    else if (gaWaiting.length < 10) gaWaiting.push([name, clean]);
}
// The no-code way: <a data-ga-event="server_list_open" data-ga-list="topeaglerservers">: every data-ga-<detail> goes with it
document.addEventListener('click', (event) => {
    const el = event.target instanceof Element && event.target.closest('[data-ga-event]');
    if (!el) return;
    const params = {};
    for (const [key, value] of Object.entries(el.dataset)) {
        if (key === 'gaEvent' || !key.startsWith('ga')) continue;
        params[key.slice(2).replace(/^./, (c) => c.toLowerCase()).replace(/[A-Z]/g, (c) => '_' + c.toLowerCase())] = value;
    }
    gaEvent(el.dataset.gaEvent, params);
}, true);
function gaSlug(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9.]+/g, '-').replace(/^-+|-+$/g, '') || 'unnamed';
}
// What's on screen now. Waits a moment so the steps of one change count once, and the landing (still hidden, or
// showing a stand-in) only counts the section it ends on. A game counts itself, from its own page.
let gaTimer = 0;
function gaScreen() {
    syncAddress();                                    // the page's own address (PAGE_PATHS), before anything counts it
    document.dispatchEvent(new Event('xl-view'));    // js/ads.js: a new screen
    if (!window.gtag) return;
    clearTimeout(gaTimer);
    gaTimer = setTimeout(() => {
        if (document.body.classList.contains('is-landing') || document.querySelector('#gameFrameHolder iframe')) return;
        // With page addresses on (PAGE_PATHS, the Development site): the real address (/credits, /1.12, /s/<id>, / for Home).
        // Off (main): the virtual paths the reports have always had (/home, /section/<name>, /folder/<name>).
        const real = PAGE_PATHS_ON ? screenPath() : null;
        if (activePage === 'minor' && activeFolder) return gaPageView(real || '/folder/' + gaSlug(activeFolder.label), activeFolder.label);
        if (activePage) return gaPageView(real || '/' + activePage, PAGES[activePage].title);
        const title = sectionTitle(activeLauncher);
        const tab = document.getElementById('installationsPanel').hidden ? '' : '/installations';
        gaPageView((real || '/section/' + gaSlug(title)) + tab, title);
    }, 400);
}
// News & Featured is reached by scrolling, not a button: counted the first time it comes into view on each load
function gaTrackNews() {
    const news = document.getElementById('siteFeatured');
    if (!news || !window.IntersectionObserver) return;
    const seen = new IntersectionObserver((entries) => {
        if (!entries.some((entry) => entry.isIntersecting)) return;
        seen.disconnect();
        gaLastPath = '/news';
        const page = { page_location: location.origin + '/news', page_title: 'News & Featured | Eaglercraft Launcher' };
        gtag('set', page);
        gtag('event', 'page_view', page);
    });
    seen.observe(news);
}

// Consent (config.js CONSENT_MODE 'eu'). site.json's XL-Consent-Region header says if this visitor needs to be asked
// (EEA, UK, Switzerland: "required"). Until it's known GA4 doesn't load; where it's required, only after Accept.
// The choice is kept in "xl-consent" (granted/denied). "xl-ga" tells the games (same address) whether they may load
// GA4: "on" exactly when the launcher itself loads it (a GA4 ID, and CONSENT_MODE 'off', a visitor who needn't be
// asked, or consent given), "off" otherwise. The games load GA4 only on "on", so a game opened directly, before the
// launcher has said anything, never does.
const CONSENT_EU = XL_CONFIG.CONSENT_MODE === 'eu';
const CONSENT_KEY = 'xl-consent';
const consentBanner = document.getElementById('consentBanner');
const gaConsentSwitch = document.getElementById('gaConsent');
let consentRegion = null;         // 'required' or 'none' once site.json has answered
function gamesGa(on) {
    storage.setItem('xl-ga', on && GA_ID ? 'on' : 'off');
    writePrivCookie();      // the play host reads the same choice from "xl-priv" (ga1/ga0)
}
function consentRegionKnown(header) {
    if (!CONSENT_EU || consentRegion) return;
    consentRegion = header === 'required' ? 'required' : 'none';
    if (consentRegion === 'none') {
        gamesGa(true);
        startAnalytics(false);
        return;
    }
    const choice = storage.getItem(CONSENT_KEY);
    // No GA4 ID yet: nothing to ask about (games use the same ID, set at the same time). They stay told not to load it.
    if (!String(XL_CONFIG.GA4_ID || '')) { gamesGa(choice === 'granted'); return; }
    document.getElementById('gaConsentRow').hidden = false;
    gaConsentSwitch.checked = choice === 'granted';
    gamesGa(choice === 'granted');
    if (choice === 'granted') startAnalytics(true);
    else if (choice !== 'denied') askConsent();
}
// With ads on (js/ads.js), NitroPay's consent window asks in the EEA, the UK and Switzerland, Google Analytics
// included (its custom consent "ga"). The banner above waits for it, and only shows if that window isn't there.
// Only when its "ga" custom consent is set up in NitroPay's dashboard (config ADS.gaConsentInCmp): otherwise the banner asks.
const adsConsent = window.XL_ADS && window.XL_ADS.on && window.XL_ADS.gaInCmp === true ? window.XL_ADS : null;
let consentAsked = false;
function askConsent() {
    consentAsked = true;
    if (adsConsent && adsConsent.cmp !== 'none') return;
    consentBanner.hidden = false;
}
document.addEventListener('xl-ads-cmp', () => {
    if (adsConsent && adsConsent.cmp === 'none' && consentAsked && !storage.getItem(CONSENT_KEY)) consentBanner.hidden = false;
});
// Its answer counts as the visitor's choice for Google Analytics too, as Accept or Reject on the banner would
document.addEventListener('xl-ads-consent', (event) => {
    if (adsConsent && event.detail && typeof event.detail.granted === 'boolean') setConsent(event.detail.granted);
});
if (adsConsent && typeof adsConsent.gaChoice === 'boolean') setConsent(adsConsent.gaChoice);
// Google's own cookies (_ga, _ga_<id>), on this host and the domains above it
function clearGaCookies() {
    const hosts = location.hostname.split('.').map((_, i, parts) => parts.slice(i).join('.')).filter((h) => h.includes('.'));
    document.cookie.split(';').map((c) => c.split('=')[0].trim()).filter((name) => /^_ga(_|$)/.test(name)).forEach((name) => {
        [''].concat(hosts.map((h) => '; domain=.' + h)).forEach((domain) => {
            document.cookie = name + '=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/' + domain;
        });
    });
}
function setConsent(granted) {
    storage.setItem(CONSENT_KEY, granted ? 'granted' : 'denied');
    consentBanner.hidden = true;
    gaConsentSwitch.checked = granted;
    gamesGa(granted);
    if (GA_ID) window['ga-disable-' + GA_ID] = !granted;
    if (granted && !gaStarted) return startAnalytics(true);
    if (!gaStarted) return;
    gtag('consent', 'update', { analytics_storage: granted ? 'granted' : 'denied' });
    if (!granted) clearGaCookies();
}
document.getElementById('consentAccept').addEventListener('click', () => setConsent(true));
document.getElementById('consentReject').addEventListener('click', () => setConsent(false));
document.getElementById('consentLegal').addEventListener('click', () => showPage('legal'));
gaConsentSwitch.addEventListener('change', () => setConsent(gaConsentSwitch.checked));
if (!CONSENT_EU) {
    gamesGa(true);
    startAnalytics(false);
} else if (storage.getItem(CONSENT_KEY) !== 'granted') {
    gamesGa(false);              // until site.json says whether this visitor has to be asked
}
// The Privacy text only says Google Analytics is used once it is
document.querySelectorAll('[data-ga]').forEach((el) => {
    el.hidden = (el.dataset.ga === 'on') !== Boolean(GA_ID);
});
document.querySelectorAll('[data-consent]').forEach((el) => {
    el.hidden = (el.dataset.consent === 'eu') !== CONSENT_EU;     // "eu" or "off", as config.js CONSENT_MODE
});

// Pseudonymous counts for the admin panel: one beat when the launcher loads, then every 600 s while the
// tab is visible, and one more by sendBeacon when the page goes away (pagehide) (POST PLAY_BASE + beat).
// {session, page}, where the tab came from on its first beat, seconds the page was visible since the last beat,
// whether this is the tab's first launcher beat (kept in "xl-beat-seen", with the games' own marks), how many
// pages the page load has opened, and what happened since the last beat: pages opened, banners and notifications
// seen and clicked, how games were started. Those wait for the next beat, or for the tab being hidden or a game
// starting, so they add no requests of their own. The session id is random, one per tab, in sessionStorage, shared with the game frame, which sends
// the beats while a game is open here. Off unless site.json says how many sessions should send them, and when
// the clients are on another address (the Worker only takes beats from its own). The Worker adds country, browser
// and system family and device type. The Legal page and the Privacy row in Settings say all of this: change them if this changes.
// beat-client:start (test/worker.test.mjs runs this block)
const BEAT_EVERY_MS = 600000;
const BEAT_SESSION_KEY = 'xl-beat-session';
const BEAT_FACTS_KEY = 'xl-beat-facts';
const BEAT_SEEN_KEY = 'xl-beat-seen';
const BEAT_MAX_IDS = 8;           // per beat, which keeps it under the Worker's size limit; the rest wait for the next one
let beatUrl = null;
let beatId = null;
let beatLast = 0;
let beatTimer = null;
let beatPageNow = 'play';         // the page on screen
let beatPageCounted = false;
let beatPageSent = '';            // the last page the Worker was told about
let beatOptions = null;           // settings to report once, set by the launcher
let beatViews = 0;                // pages opened in this page load (the Worker keeps the most a tab has said)
let beatShownMs = 0;              // visible time not sent yet, and since when the page has been visible (0: hidden)
let beatShownSince = 0;
let beatInGame = false;           // a game took over this page: its frame counts the time until it closes
const beatEvents = { pv: {}, m: {}, bi: [], bf: [], bc: [], fc: [], ni: [], nc: [], sv: [], sc: [] };      // sv/sc: server lists seen/opened (Development)
const beatSeen = new Set();       // banners and notifications counted in this tab: once each, even across a reload
let beatTester = null;            // testing site only: returns the tester's launcher settings, once they closed the tester notice with OK
let beatFavs = null;              // testing site only: {pending(), take(room)}, clients starred (fa) and unstarred (fr) not told yet
let beatOff = false;              // "Send usage stats" is off in Settings
let beatLimited = false;          // the Worker is over its limit (429, Error 1027): nothing more from this tab

// Global Privacy Control means no beats, whatever Settings say
function beatAllowed() {
    return !beatOff && !beatLimited && navigator.globalPrivacyControl !== true;
}

// beat-rules:start (same function as the play Worker and the runtime; test/worker.test.mjs runs all three)
function beatSampled(id, percent) {
    return percent >= 100 || (percent > 0 && parseInt(id.slice(0, 8), 16) % 100 < percent);
}
// beat-rules:end

    // beat-facts:start (same function as the runtime; test/worker.test.mjs runs both)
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
function beatSession() {
    let id = null;
    try {
        id = sessionStorage.getItem(BEAT_SESSION_KEY);
    } catch (error) { /* blocked: one id for this page load */ }
    if (id && /^[a-f0-9]{32}$/.test(id)) return id;
    id = Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, '0')).join('');
    try {
        sessionStorage.setItem(BEAT_SESSION_KEY, id);
    } catch (error) { /* see above */ }
    return id;
}

function beatFactsOnce() {
    let seen = false;
    try {
        seen = sessionStorage.getItem(BEAT_FACTS_KEY) === '1';
        sessionStorage.setItem(BEAT_FACTS_KEY, '1');
    } catch (error) { /* blocked: the Worker only uses them on a new session anyway */ }
    if (seen) return null;
    const facts = beatFacts(document, location, navigator, window.screen, beatPageNow);
    if (beatOptions) facts.o = beatOptions;
    return facts;
}

// A page was opened. The same page twice in a row is one view.
function beatPage(page) {
    if (page === beatPageNow && beatPageCounted) return;
    beatPageCounted = true;
    beatPageNow = page;
    beatViews = Math.min(999, beatViews + 1);
    beatEvents.pv[page] = Math.min(50, (beatEvents.pv[page] || 0) + 1);
}

// A banner or notification was shown or clicked: once per tab, however often it comes round
function beatOnce(list, id) {
    if (beatMark(list + ':' + id)) beatEvents[list].push(id);
}

// True the first time this tab sees `key`. The list is shared with the game pages (their "n:<client>" marks),
// so it's read again each time and never written over.
function beatMark(key) {
    try {
        const saved = JSON.parse(sessionStorage.getItem(BEAT_SEEN_KEY) || '[]');
        if (Array.isArray(saved)) saved.forEach((k) => beatSeen.add(k));
    } catch (error) { /* blocked: counted for this page load only */ }
    if (beatSeen.has(key)) return false;
    beatSeen.add(key);
    try {
        sessionStorage.setItem(BEAT_SEEN_KEY, JSON.stringify([...beatSeen]));
    } catch (error) { /* see above */ }
    return true;
}

function beatTimeFromNow() {
    beatShownMs = 0;
    beatShownSince = document.visibilityState === 'visible' ? Date.now() : 0;
}

// Seconds visible since the last beat, and the count starts again
function beatSeconds() {
    const now = Date.now();
    const ms = beatShownMs + (beatShownSince ? now - beatShownSince : 0);
    beatShownMs = 0;
    if (beatShownSince) beatShownSince = now;
    return Math.min(3600, Math.round(ms / 1000));
}

function beatLaunch(mode) {
    beatEvents.m[mode] = Math.min(20, (beatEvents.m[mode] || 0) + 1);
}

function beatHasEvents() {
    return Object.keys(beatEvents.pv).length > 0 || Object.keys(beatEvents.m).length > 0 ||
        ['bi', 'bf', 'bc', 'fc', 'ni', 'nc', 'sv', 'sc'].some((list) => beatEvents[list].length > 0) || Boolean(beatFavs && beatFavs.pending());
}

function beatTakeEvents() {
    const taken = {};
    if (Object.keys(beatEvents.pv).length) taken.pv = beatEvents.pv;
    taken.lp = beatPageNow;          // every time: the Worker only writes some beats, and the last page is the exit page
    if (Object.keys(beatEvents.m).length) taken.m = beatEvents.m;
    let room = BEAT_MAX_IDS;
    ['bc', 'fc', 'nc', 'sc', 'bi', 'bf', 'ni', 'sv'].forEach((list) => {
        if (!beatEvents[list].length || !room) return;
        taken[list] = beatEvents[list].splice(0, room);
        room -= taken[list].length;
    });
    beatEvents.pv = {};
    beatEvents.m = {};
    beatPageSent = beatPageNow;
    return taken;
}

// Whatever is waiting goes now: the tab is being hidden, or a game is taking over (withTime: the launcher's time
// on screen goes too, as the game frame counts its own from here)
function beatFlush(withTime) {
    if (withTime) beatInGame = true;
    if (!beatUrl || !gameOverlay.hidden) return;
    if (beatHasEvents() || (withTime && beatShownMs + (beatShownSince ? Date.now() - beatShownSince : 0) >= 1000)) sendBeat();
}

function sendBeat(end) {
    if (!beatAllowed()) return;
    beatLast = Date.now();
    const message = { s: beatId, p: 'launcher', c: '', v: '' };
    // EaglerList's portal (js/eaglerlist-embed.js sets XL_EMBED): the source only (the play Worker counts it apart)
    if (window.XL_EMBED === 'eaglerlist') message.em = 'eaglerlist';
    const facts = beatFactsOnce();
    if (facts) message.f = facts;
    if (beatMark('n:~launcher')) message.n = 1;
    const seconds = beatSeconds();
    if (seconds > 0) message.t = seconds;
    if (beatViews > 0) message.k = beatViews;
    if (end) message.end = 1;
    // Testing site only: the tester has seen what is recorded (the play Worker knows who they are from Access, never from this)
    if (beatTester) message.ta = beatTester();
    const events = beatTakeEvents();
    // Testing site only: favourites told on the beat itself, so they only ever go while beats are allowed
    if (beatFavs) Object.assign(events, beatFavs.take(BEAT_MAX_IDS));
    if (Object.keys(events).length) message.e = events;
    const body = JSON.stringify(message);
    // the page is going away: a beacon is what browsers still send then (fetch only if it's refused)
    if (end) {
        try {
            if (navigator.sendBeacon(beatUrl, new Blob([body], { type: 'application/json' }))) return;
        } catch (error) { /* no beacon: fetch */ }
    }
    // fetch first, so a refusal can be seen (429, or Cloudflare's "error code: 1027" page, whatever its
    // status) and the beats stop; a beacon only where fetch isn't there. keepalive lets it outlive the page,
    // and same-origin credentials, like a beacon, bring a private site's Access cookie along.
    try {
        fetch(beatUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true, credentials: 'same-origin' })
            .then((response) => {
                if (!response || response.ok || response.status === 204) return;
                if (response.status === 429) return beatsLimited();
                response.text().then((text) => { if (/\b1027\b/.test(text)) beatsLimited(); }).catch(() => {});
            }, () => { /* only a missed count */ });
        return;
    } catch (error) { /* no fetch: try a beacon */ }
    try {
        navigator.sendBeacon(beatUrl, new Blob([body], { type: 'application/json' }));
    } catch (error) { /* only a missed count */ }
}

function scheduleBeat() {
    clearTimeout(beatTimer);
    if (!beatAllowed()) return;
    beatTimer = setTimeout(() => {
        if (document.visibilityState === 'visible' && gameOverlay.hidden) sendBeat();
        scheduleBeat();
    }, BEAT_EVERY_MS);
}

function launcherBeatNow() {
    if (!beatUrl) return;
    beatPageSent = '';               // back from a game: the Worker last heard "game"
    if (beatInGame) beatTimeFromNow();   // the game frame counted the time in the game
    beatInGame = false;
    sendBeat();
    scheduleBeat();
}

function startBeats(percent) {
    if (beatUrl || !Number.isInteger(percent) || percent < 1 || percent > 100) return;
    try {
        const url = new URL(PLAY_BASE + 'beat', location.href);
        if (url.origin !== location.origin) return;
        const id = beatSession();
        if (!beatSampled(id, percent)) return;
        beatId = id;
        beatUrl = url.href;
        beatShownSince = document.visibilityState === 'visible' ? Date.now() : 0;
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') beatShownSince = beatShownSince || Date.now();
            else if (beatShownSince) {
                beatShownMs += Date.now() - beatShownSince;
                beatShownSince = 0;
            }
            if (document.visibilityState === 'hidden') beatFlush();
            else if (document.visibilityState === 'visible' && gameOverlay.hidden && Date.now() - beatLast > BEAT_EVERY_MS) launcherBeatNow();
        });
        // The last beat as the page goes (while a game is open, the game frame sends its own); beats start
        // again when the page comes back from the back/forward cache
        window.addEventListener('pagehide', () => {
            if (!gameOverlay.hidden) return;
            clearTimeout(beatTimer);
            sendBeat(true);
        });
        window.addEventListener('pageshow', (event) => {
            if (event && event.persisted && gameOverlay.hidden) launcherBeatNow();
        });
        if (gameOverlay.hidden) sendBeat();
        scheduleBeat();
    } catch (error) { /* only missed counts */ }
}

function beatsLimited() {
    beatLimited = true;
    clearTimeout(beatTimer);
}

// Tester activity starts: from now on each launcher beat says so, with what settingsOf() returns ({lk, gp, gb, ov})
function setBeatTester(settingsOf) {
    beatTester = typeof settingsOf === 'function' ? settingsOf : null;
}

// Favourite counts start (testing site only): from now on each launcher beat carries what source.take() gives
function setBeatFavs(source) {
    beatFavs = source && typeof source.take === 'function' && typeof source.pending === 'function' ? source : null;
}

// "Send usage stats" switched: off stops at once and drops what was waiting; on starts again (what happened while
// it was off is never sent)
function setBeatsOn(on) {
    if (beatOff === !on) return;
    beatOff = !on;
    beatTakeEvents();
    beatTimeFromNow();
    if (on) launcherBeatNow();
    else clearTimeout(beatTimer);
}
// beat-client:end
if (favSync) setBeatFavs(favSync);

// The "Send usage stats" switch, stored as "xl-stats" = "off" (the games read it too). Greyed out with GPC.
const statsSwitch = document.getElementById('sendStats');
if (navigator.globalPrivacyControl === true) {
    statsSwitch.checked = false;
    statsSwitch.disabled = true;
    document.getElementById('statsHint').removeAttribute('data-i18n');   // JS owns its text now
    document.getElementById('statsHint').textContent = say('settings.sendStats.gpc', 'Off: your browser sends Global Privacy Control, so this site sends no usage stats from it.');
} else {
    statsSwitch.checked = storage.getItem('xl-stats') !== 'off';
    beatOff = !statsSwitch.checked;
    statsSwitch.addEventListener('change', () => {
        if (statsSwitch.checked) storage.removeItem('xl-stats');
        else storage.setItem('xl-stats', 'off');
        setBeatsOn(statsSwitch.checked);
        writePrivCookie();
    });
}
document.getElementById('legalStatsLink').addEventListener('click', (event) => {
    event.preventDefault();
    showPage('settings');
    settingsTab(statsSwitch);
    flashInto(statsSwitch.closest('.settingRow') || statsSwitch);
});

// ---- Tester activity notice (testing site only)
// site.json "testers": 1 comes only from the testing site's play Worker (SITE_ROLE "testing") behind its Access gate, which
// records tester activity, and the launcher also needs SITE_ROLE 'testing' itself, so the main site never shows any of this.
// Before anything is recorded for a tester, they see once what is collected, who can see it, how long it's kept and how to have it deleted (the Legal page says the same). Only OK starts it: the beats then carry "ta",
// and the games' beats too (they read xl-tester-notice). Esc or closing the notice records nothing and it shows again next
// time. "Send usage stats" off, or Global Privacy Control, means no beats at all, so nothing is recorded either way.
const TESTER_NOTICE_KEY = 'xl-tester-notice';
const TESTER_NOTICE_VERSION = '1';       // a new version shows the notice again (change it if what's collected changes)
const testerNoticeBox = document.getElementById('testerNotice');
let testerOn = false;
let testerNoticeShown = false;

// The four settings, from fixed lists only (the play Worker checks them again)
function testerSettings() {
    return {
        lk: lookClassic() ? 'classic' : 'new',
        gp: gfxPick && GFX_CHOICES.includes(gfxPick.p) ? gfxPick.p : 'none',
        gb: ['auto', 'js', 'wasm'].includes(settings.build) ? settings.build : 'auto',
        ov: hud && hud.on ? 1 : 0
    };
}
function testerNoticeAccepted() {
    try {
        return storage.getItem(TESTER_NOTICE_KEY) === TESTER_NOTICE_VERSION;
    } catch (error) {
        return false;
    }
}
// Why nothing would be recorded right now, or '' when it would be
function testerOffReason() {
    if (navigator.globalPrivacyControl === true) return say('tester.offGpc', 'Right now nothing is recorded for you: your browser sends Global Privacy Control.');
    if (beatOff) return say('tester.offStats', 'Right now nothing is recorded for you: "Send usage stats" is off in Settings.');
    return '';
}
function openTesterNotice() {
    if (!testerNoticeBox || testerNoticeBox.open) return;
    const reason = testerOffReason();
    const status = document.getElementById('testerNoticeStatus');
    status.textContent = reason;
    status.hidden = !reason;
    document.getElementById('testerNoticeOff').hidden = Boolean(reason);
    try {
        testerNoticeBox.showModal();
    } catch (error) {
        testerNoticeBox.setAttribute('open', '');        // no showModal: still shown, in the page
    }
    document.getElementById('testerNoticeTitle').focus();
}
function closeTesterNotice(accepted) {
    if (accepted) {
        try {
            storage.setItem(TESTER_NOTICE_KEY, TESTER_NOTICE_VERSION);
        } catch (error) { /* this page load only */ }
        setBeatTester(testerSettings);
    }
    if (testerNoticeBox.open) testerNoticeBox.close();
}
function testerSite(on) {
    testerOn = on;
    document.querySelectorAll('[data-testers]').forEach((element) => { element.hidden = !on; });
    if (!on) return setBeatTester(null);
    if (testerNoticeAccepted()) return setBeatTester(testerSettings);
    if (!testerNoticeShown) {
        testerNoticeShown = true;
        openTesterNotice();
    }
}
if (testerNoticeBox) {
    document.getElementById('testerNoticeOk').addEventListener('click', () => closeTesterNotice(true));
    document.getElementById('testerNoticeOff').addEventListener('click', () => {
        if (statsSwitch.checked && !statsSwitch.disabled) {
            statsSwitch.checked = false;
            statsSwitch.dispatchEvent(new Event('change'));
        }
        closeTesterNotice(true);
        showToast(say('tester.offToast', 'Usage stats are off, so nothing is recorded for you. Turn them back on in Settings.'), say('tester.offTitle', 'Usage stats off'), 'check');
    });
    document.getElementById('testerNoticeLegal').addEventListener('click', () => {
        closeTesterNotice(false);
        showPage('legal');
        const section = document.getElementById('legalTesters');
        if (section) section.scrollIntoView({ block: 'start' });
    });
    // "What's recorded" in Settings and on the Legal page opens it again (OK there starts recording too)
    document.querySelectorAll('[data-tester-notice-open]').forEach((button) => button.addEventListener('click', () => { if (testerOn) openTesterNotice(); }));
}

document.getElementById('privacyLink').addEventListener('click', (event) => {
    event.preventDefault();
    showPage('legal');
});

// The main site's stage (Preston, 2026-12-07: "put Open Beta for main site settings or alpha"): site.json "stage", set in the
// admin panel, shown as a small tag beside the version. Only "open-beta" and "alpha" on the main site. The testing site always
// shows its own "Testing" tag (Preston, 2026-12-08: "testing has testing version tag"), whatever site.json says, from the start.
// On the main site nothing until site.json says (an outage leaves the tag as it is); nothing stored.
// v2 (Preston 2026-12-14): main is Stable, the testing site's tag says Development; Open Beta and Alpha stay for the Version page
const SITE_STAGES = { stable: ['site.stage.stable', 'Stable'], 'open-beta': ['site.stage.openBeta', 'Open Beta'], alpha: ['site.stage.alpha', 'Alpha'], testing: ['site.stage.testing', 'Development'] };
function applySiteStage(stage) {
    if (typeof stage !== 'string') return;
    if (SITE_ROLE === 'testing') stage = 'testing';
    const known = stage !== 'testing' || SITE_ROLE === 'testing' ? (Object.prototype.hasOwnProperty.call(SITE_STAGES, stage) ? SITE_STAGES[stage] : null) : null;
    document.querySelectorAll('[data-site-stage]').forEach((element) => {
        element.style.removeProperty('background'); element.style.removeProperty('color'); element.style.removeProperty('border-color');
        element.hidden = !known;
        if (!known) { element.textContent = ''; delete element.dataset.i18n; delete element.dataset.stage; return; }
        element.dataset.i18n = known[0];
        element.dataset.stage = stage;
        element.textContent = say(known[0], known[1]);
    });
}
// The Version page in the admin panel (Preston, 2026-12-09), both sites: site.json "version" {version: "2.1.0" (optional; VERSIONS.md has the numbering),
// mode: "default" | "none" | "custom", tag: {text, bg, fg} for custom}. A version replaces the built-in one; "default" keeps
// the site's own tag (above), "none" hides it, "custom" shows the panel's text and colours. Checked again here; nothing stored.
const HEX_RX = /^#[0-9a-f]{6}$/i;
function applySiteVersion(v) {
    if (!v || typeof v !== 'object') return;
    if (typeof v.version === 'string' && /^\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(v.version)) {
        document.querySelectorAll('.launcherVersion').forEach((element) => {
            delete element.dataset.i18n;            // a language change keeps it
            element.textContent = 'v' + v.version;
        });
    }
    if (v.mode === 'none') {
        document.querySelectorAll('[data-site-stage]').forEach((element) => { element.hidden = true; element.textContent = ''; delete element.dataset.i18n; delete element.dataset.stage; });
        return;
    }
    const tag = v.tag;
    if (v.mode !== 'custom' || !tag || typeof tag.text !== 'string' || !tag.text.trim() || tag.text.length > 20 || !HEX_RX.test(tag.bg || '')) return;
    const fg = HEX_RX.test(tag.fg || '') ? tag.fg : (() => {      // black or white, whichever reads better on the colour
        const n = parseInt(tag.bg.slice(1), 16), lum = 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255);
        return lum > 150 ? '#000000' : '#ffffff';
    })();
    document.querySelectorAll('[data-site-stage]').forEach((element) => {
        delete element.dataset.i18n;
        element.dataset.stage = 'custom';
        element.textContent = tag.text.trim();
        element.style.background = tag.bg;
        element.style.borderColor = tag.bg;
        element.style.color = fg;
        element.hidden = false;
    });
}
// Find more servers (testing site only; the admin panel's Find more servers, 2026-12-10): site.json "serverLists" replaces the
// four cards written in index.html, which stay as they are when it's left out (never saved, or the store couldn't be read).
// [] hides the section. Each card: {name, url, text?, icon, tag?: {preset} | {text, bg, fg}, accent?, sponsored?}, checked
// again here and built with textContent and setAttribute only; the icons are drawn from the fixed shapes below, never
// from site.json. Links open in a new tab with rel noopener noreferrer (and sponsored for a paid one); nothing stored.
const SERVER_LIST_SHAPES = {
    'server-stack': [['path', { d: 'M4 4h16v6H4zm0 10h16v6H4z' }], ['path', { d: 'M7 7h2M7 17h2' }]],
    globe: [['circle', { cx: '12', cy: '12', r: '9' }], ['path', { d: 'M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18' }]],
    star: [['path', { d: 'M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z', 'stroke-linejoin': 'round' }]],
    trophy: [['path', { d: 'M8 4h8v5a4 4 0 0 1-8 0z' }], ['path', { d: 'M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8 20h8M9 17h6' }]]
};
const SERVER_LIST_PRESETS = {
    eaglercraft: ['home.serverLists.tagEagler', 'Eaglercraft'], java: ['home.serverLists.tagJava', 'Java'],
    sponsored: ['home.serverLists.tagSponsored', 'Sponsored'], featured: ['home.serverLists.tagFeatured', 'Featured']
};
// The edition tag, shown before the promo tag and separate from it (Preston, 2026-12-10): which servers the list has.
const SERVER_LIST_EDITIONS = {
    eaglercraft: ['home.serverLists.tagEagler', 'Eaglercraft', 'eagler'], java: ['home.serverLists.tagJava', 'Java', 'java'],
    both: ['home.serverLists.tagBoth', 'Eaglercraft + Java', 'both']
};
function serverListLink(value) {
    if (typeof value !== 'string' || value.length > 300 || !/^https:\/\//i.test(value)) return null;
    try {
        const url = new URL(value);
        return url.protocol === 'https:' && !url.username && !url.password ? url.href : null;
    } catch (error) { return null; }
}
// Our own stats (Development site; Preston, 2026-12-16, with the Legal page's "server lists shown or clicked"): each list
// once per tab when its card is on screen (sv) and when its Open is pressed (sc), by an id made from its name the same way
// as the play Worker (serverListStatId there), which only counts ids of lists site.json has
const SERVER_LIST_STATS = SITE_ROLE === 'testing';
function serverListStatId(name) {
    return String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '') || 'list';
}
const serverListSeen = SERVER_LIST_STATS && typeof IntersectionObserver === 'function' ? new IntersectionObserver((entries) => {
    for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        serverListSeen.unobserve(entry.target);
        beatOnce('sv', entry.target.dataset.statId);
    }
}, { threshold: 0.6 }) : null;
function serverListCard(entry) {
    if (!entry || typeof entry !== 'object') return null;
    const name = typeof entry.name === 'string' ? entry.name.trim() : '', href = serverListLink(entry.url);
    const text = typeof entry.text === 'string' ? entry.text.trim() : '';
    const icon = Object.prototype.hasOwnProperty.call(SERVER_LIST_SHAPES, entry.icon) || entry.icon === 'none' ? entry.icon : null;
    if (!name || name.length > 40 || !href || text.length > 120 || !icon) return null;
    const card = document.createElement('li');
    card.className = 'serverListCard serverListCard-' + icon;
    if (icon !== 'none') {
        const badge = document.createElement('span');
        badge.className = 'serverListBadge serverListBadge-' + icon;
        const NS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(NS, 'svg');
        for (const [key, value] of Object.entries({ class: 'serverListIcon', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' })) svg.setAttribute(key, value);
        for (const [tag, attrs] of SERVER_LIST_SHAPES[icon]) {
            const shape = document.createElementNS(NS, tag);
            for (const [key, value] of Object.entries({ fill: 'none', stroke: 'currentColor', 'stroke-width': '2', ...attrs })) shape.setAttribute(key, value);
            svg.append(shape);
        }
        badge.append(svg);
        card.append(badge);
    }
    const main = document.createElement('div');
    main.className = 'serverListMain';
    const top = document.createElement('p');
    top.className = 'homeServerTop';
    const strong = document.createElement('strong');
    strong.className = 'homeServerName';
    strong.textContent = name;
    top.append(strong);
    const edition = Object.prototype.hasOwnProperty.call(SERVER_LIST_EDITIONS, entry.edition) ? SERVER_LIST_EDITIONS[entry.edition] : null;
    if (edition) {
        const span = document.createElement('span');
        span.className = 'homeTag homeVersionTag serverListEdition';
        span.dataset.i18n = edition[0];
        span.textContent = say(edition[0], edition[1]);
        top.append(span);
    }
    const tag = entry.tag && typeof entry.tag === 'object' ? entry.tag : null;
    let sponsored = entry.sponsored === true;
    if (tag && Object.prototype.hasOwnProperty.call(SERVER_LIST_PRESETS, tag.preset)) {
        const [key, english] = SERVER_LIST_PRESETS[tag.preset], span = document.createElement('span');
        span.className = 'homeTag homeVersionTag';
        span.dataset.i18n = key;
        span.textContent = say(key, english);
        top.append(span);
        if (tag.preset === 'sponsored') sponsored = true;
    } else if (tag && typeof tag.text === 'string' && tag.text.trim() && tag.text.trim().length <= 20 && HEX_RX.test(tag.bg || '')) {
        const span = document.createElement('span');
        span.className = 'homeTag homeVersionTag';
        span.textContent = tag.text.trim();
        span.style.background = tag.bg;
        span.style.borderColor = tag.bg;
        span.style.color = HEX_RX.test(tag.fg || '') ? tag.fg : '#ffffff';
        top.append(span);
    }
    main.append(top);
    if (text) {
        const desc = document.createElement('p');
        desc.className = 'serverListDesc';
        desc.textContent = text;
        main.append(desc);
    }
    card.append(main);
    const link = document.createElement('a');
    link.className = 'smallButton serverListOpen';
    link.setAttribute('href', href);
    link.setAttribute('target', '_blank');
    link.setAttribute('rel', 'noopener noreferrer' + (sponsored ? ' sponsored' : ''));
    link.dataset.gaEvent = 'server_list_open';
    link.dataset.gaList = gaSlug(name);
    link.dataset.gaKind = edition ? edition[2] : icon;   // the built-in cards say eagler or java too
    if (SERVER_LIST_STATS) {
        card.dataset.statId = serverListStatId(name);
        link.addEventListener('click', () => beatOnce('sc', card.dataset.statId));
        if (serverListSeen) serverListSeen.observe(card);
    }
    const open = document.createElement('span');
    open.dataset.i18n = 'home.serverLists.open';
    open.textContent = say('home.serverLists.open', 'Open');
    const arrow = document.createElement('span');
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '↗';
    link.append(open, ' ', arrow);
    card.append(link);
    if (HEX_RX.test(entry.accent || '')) card.style.borderLeftColor = entry.accent;
    return card;
}
// The play Worker sends site.json "serverLists" only where Find more servers is on: the testing site, and the main site
// from its release (SERVERLISTS_MAIN, 2026-12-14). Without it the section stays as the HTML has it (testing: the four
// built-in cards; main: hidden).
function applyServerLists(lists) {
    if (!Array.isArray(lists) || SITE_ROLE === 'testing') return;    // the Development site has the Servers page instead
    const section = document.getElementById('homeServerLists'), box = section && section.querySelector('.serverListCards');
    if (!box) return;
    const cards = lists.slice(0, 12).map(serverListCard).filter(Boolean);
    box.replaceChildren(...cards);
    section.hidden = !cards.length;
}
// The testing site's own wording (SITE_ROLE): its version line says "testing", and Cloud saves looks like a working feature
// there (a plain Open button). It isn't built yet: pressing it only says "Working on it…", nothing is saved or sent.
// The main site keeps the HTML as written: the plain version and the "Coming soon" button.
function applySiteRole() {
    if (SITE_ROLE !== 'testing') return;
    document.querySelectorAll('[data-site-role="testing"]').forEach((element) => { element.hidden = false; });
    // Main-only text (data-site-role="main", e.g. the Legal page's storage list without the testing-only Mods page)
    document.querySelectorAll('[data-site-role="main"]').forEach((element) => { element.hidden = true; });
    // Find more servers: gone from the Development site's Home (Preston, 2026-12-16), the sidebar's Servers page replaces it
    const serverLists = document.getElementById('homeServerLists');
    if (serverLists) serverLists.hidden = true;
    document.querySelectorAll('.launcherVersion[data-i18n="site.version"]').forEach((element) => {
        element.dataset.i18n = 'site.version.testing';
        element.textContent = say('site.version.testing', 'v2.2.0');
    });
    applySiteStage('testing');      // its "Testing" tag beside the version, from the start
    // World backups: the testing site's games ask before opening a world saved by another version, older or newer, and
    // back it up first (Preston, 2026-12-07); the main site keeps today's text (a newer version upgrades an older world)
    document.querySelectorAll('[data-i18n="settings.backups.hint"]').forEach((element) => {
        element.dataset.i18n = 'settings.backups.hint.testing';
        element.textContent = say('settings.backups.hint.testing', 'Before a game opens a world saved by another version, older or newer, it warns you and keeps a copy here first (the last 3 for each world). A world can lose blocks, items or chunks in another version, and may not load at all. Restore puts a copy back in place of the world, and keeps the world as it is now as one more backup first. Close every game first. Backups stay in this browser only.');
    });
    // Guide & FAQ: the Guide's name on the testing site, where its Common questions section shows (Preston, 2026-12-13);
    // the main site keeps "Guide" until that moves there
    document.querySelectorAll('[data-i18n="guide.link"]').forEach((element) => {
        element.dataset.i18n = 'guide.link.testing';
        element.textContent = say('guide.link.testing', 'Guide & FAQ');
    });
    const cloud = document.getElementById('cloudSaves');
    cloud.classList.remove('soonButton');
    cloud.dataset.i18n = 'settings.open';
    cloud.textContent = say('settings.open', 'Open');
}
applySiteRole();

document.getElementById('cloudSaves').addEventListener('click', () => {
    if (SITE_ROLE === 'testing') {
        showToast(say('settings.cloud.working', 'Working on it…'), say('settings.cloud.heading', 'Cloud saves'), 'clock');
        return;
    }
    comingSoon(say('settings.cloud.soon', 'Cloud saves for your profiles, worlds and servers are on the way. Check back soon!'));
});

// Settings › Install as an app (testing site only, Preston 2026-12-07): on the way, so it only says so. Nothing is installed,
// registered or saved (config.js PWA stays off).
document.getElementById('appInstall').addEventListener('click', () => {
    comingSoon(say('settings.app.soon', 'Installing the launcher as an app is on the way. Check back soon!'));
});

// Mods (Preston, 2026-12-07): testing site only for now. On the main site the Mods row stays in Settings as "Coming soon",
// like Cloud saves (it opens nothing), and the mod-capable games say "Mods off": the play Worker sends site.json "mods"
// false there, so the games load none (runtime mods module), whatever the admin panel's Mods allowed says.
const modsOpenButton = document.getElementById('modsOpen');
if (SITE_ROLE !== 'testing') {
    const icon = document.createElement('span');
    icon.className = 'pixelIcon';
    icon.dataset.icon = 'clock';
    icon.setAttribute('aria-hidden', 'true');
    const words = document.createElement('span');
    words.dataset.i18n = 'settings.comingSoon';
    words.textContent = say('settings.comingSoon', 'Coming soon');
    modsOpenButton.removeAttribute('data-i18n');
    modsOpenButton.classList.add('soonButton');
    modsOpenButton.replaceChildren(icon, words);
}

// Settings › Use your own domain: the quick-start page, on the launcher's own address. On a mirror (OWN_DOMAIN) too (Preston,
// 2026-12-09: "add byod to byod sites too or if not possible put it there but say redirect to settings page on main site"):
// the quick start and its checks run only on the main launcher, so there it says so and opens it there (the mirror's own
// PLAY_PATH domain sends the page on to the main launcher's: no address is written here)
if (OWN_DOMAIN) {
    const hint = document.querySelector('#ownDomain').closest('.settingRow').querySelector('.settingHint');
    hint.dataset.i18n = 'settings.domain.hintMirror';
    hint.textContent = say('settings.domain.hintMirror', 'Run your own copy of this launcher on a domain you own, for free. The quick start is on the main site: this takes you there.');
    const open = document.getElementById('ownDomain');
    open.dataset.i18n = 'settings.domain.openMain';
    open.textContent = say('settings.domain.openMain', 'Open on main site');
}
document.getElementById('ownDomain').addEventListener('click', () => {
    if (inEmbed()) return embedBlocked(new URL(PLAY_BASE + 'domain', location.href).href);     // EaglerList's portal: refuses frames
    gaPageView('/domain', 'Use your own domain');
    location.assign(PLAY_BASE + 'domain');
});

// Back from a game on the play host through the back/forward cache (RESEARCH-REPORT-2 J6): no reload, so the beats start
// again (beat-client's own pageshow) and site.json, and the privacy cookie, are fetched and written again here
function launcherPageShow(event) {
    if (!event || !event.persisted) return;
    writePrivCookie();
    refreshNotices();
}
window.addEventListener('pageshow', launcherPageShow);
writePrivCookie();

// Phase 2 in Settings: the switch says this tab or a new one, World backups points to the game site, and while this
// address still has saves from before (any IndexedDB database here: the games' worlds, packs and backups) that haven't
// been moved, "Move my worlds" opens the play host's import page. Nothing here is ever deleted.
function playHostSettings() {
    if (!PLAY_ORIGIN) return;
    const box = document.getElementById('playInLauncher') && document.getElementById('playInLauncher').closest('label');
    const label = box && box.querySelector('strong');
    const hint = box && box.querySelector('.settingHint');
    if (label && hint) {
        label.removeAttribute('data-i18n');
        hint.removeAttribute('data-i18n');
        label.textContent = say('settings.thisTab', 'Open games in this tab');
        hint.textContent = say('settings.thisTab.hint', 'Games open on their own page here, with Back to launcher in their menu. Turn off to open each game in a new tab.');
    }
    const section = document.getElementById('worldBackups');
    if (!section) return;
    const row = (title, text, buttonLabel, act) => {
        const item = document.createElement('div');
        item.className = 'settingRow openRow';
        const words = document.createElement('span');
        const strong = document.createElement('strong');
        strong.textContent = title;
        const small = document.createElement('span');
        small.className = 'settingHint';
        small.textContent = text;
        words.append(strong, small);
        const buttons = document.createElement('span');
        buttons.className = 'openButtons';
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'smallButton';
        button.textContent = buttonLabel;
        button.addEventListener('click', act);
        buttons.append(button);
        item.append(words, buttons);
        section.insertBefore(item, section.children[1] || null);
    };
    const host = new URL(PLAY_ORIGIN).host;
    if (storage.getItem('xl-migrated') || typeof indexedDB === 'undefined' || !indexedDB || typeof indexedDB.databases !== 'function') return;
    indexedDB.databases().then((list) => {
        if (!(list || []).some((db) => db && typeof db.name === 'string' && db.name)) return;
        oldWorldsHere = true;
        row(say('settings.moveWorlds', 'Move my worlds'), say('settings.moveWorlds.hint', 'Your worlds and game settings from before are still on this site. This copies them to {host} (close every game first). Nothing here is deleted.', { host }),
            say('settings.moveWorlds', 'Move my worlds'), () => (inEmbed() ? embedBlocked(PLAY_ORIGIN + PLAY_BASE + 'import') : location.assign(PLAY_ORIGIN + PLAY_BASE + 'import')));
        // No popup or toast (Preston, 2026-11-21: "dont do the move my worlds popup"): the Settings row is there for anyone who wants it
    }).catch(() => { /* can't tell: no notice */ });
}
playHostSettings();

renderBuildHint();
renderProfile();
if (profile.javaSkin) lookupJavaSkin();
forgetJoin();
linkTarget = readLinkTarget();
const playingFromAddress = playFromAddress();
// A first visit (never welcomed, no name) already meets today's Legal page, so "we changed how we handle data" is only
// for people who used the site before it changed: mark the current date's notice as seen for newcomers.
if (!storage.getItem(WELCOMED_KEY) && !profile.name) {
    const stamp = document.querySelector('#legal .legalUpdated time[datetime]');
    if (stamp) { rememberNotice('legal-' + stamp.getAttribute('datetime')); renderHomeLegal(); }
}
if (!playingFromAddress && !storage.getItem(WELCOMED_KEY) && !profile.name) openWelcome();

// Settings › Texture packs and worlds: pages on the site the games run on (that's where the games keep them); each has
// "← Launcher" in its header
// Each counts as its own page in GA4 (/packs, /mods, /worlds), sent as the launcher leaves (gtag sends by beacon)
const openGamePage = (name, title) => () => {
    // EaglerList's portal: these pages refuse every frame (frame-ancestors 'none')
    if (inEmbed()) return embedBlocked(new URL((PLAY_ORIGIN || '') + PLAY_BASE + name, location.href).href);
    gaPageView('/' + name, title);
    // the browser's Back (and the page's own "Back to Settings") lands on Settings again, as a game's Back lands on its version
    try {
        const q = new URLSearchParams(location.search); q.set('page', 'settings'); q.set('tab', 'saves');
        history.replaceState(history.state, '', location.pathname + '?' + q.toString() + location.hash);
    } catch (error) { /* Back opens the launcher's start */ }
    location.assign((PLAY_ORIGIN || '') + PLAY_BASE + name);
};
document.getElementById('packsOpen').addEventListener('click', openGamePage('packs', 'Texture packs'));
document.getElementById('modsOpen').addEventListener('click', SITE_ROLE === 'testing' ? openGamePage('mods', 'Mods')
    : () => comingSoon(say('settings.mods.soon', 'Adding mods is on the way. Check back soon!')));
document.getElementById('worldsOpen').addEventListener('click', openGamePage('worlds', 'Your worlds'));

// ---- Search the whole launcher (Preston, 2026-12-02): the box at the top right of the title bar. Clients and versions,
// every Settings row (by its label and hint), the pages and the people on Credits, all found in this page: nothing is
// sent anywhere except the usual GA4 "search" event every search box sends (search_box "site", at most 60 characters).
// Keys: "/" (not while typing somewhere else) or Ctrl/Cmd+K focus it, arrows move, Enter opens, Esc closes.
// siteSearchRank is pure (test/launcher-search.test.mjs): every word has to match the entry's label, hint or keywords;
// labels that start with the words come first, then the rest in the order given ("later" ones, like clients that are
// still Coming soon, after the others that match as well). At most perGroup per group and total
// in all; the groups come in the order of their best match.
function siteSearchRank(entries, query, perGroup, total) {
    const words = searchWords(query);
    if (!words.length) return [];
    const whole = words.join(' ');
    const scored = [];
    entries.forEach((entry, index) => {
        if (!matchesWords([entry.label, entry.sub, entry.keys].join(' '), words)) return;
        const label = searchNorm(entry.label);
        const score = label === whole ? 0 : label.startsWith(whole) ? 1
            : (' ' + label).includes(' ' + words[0]) && matchesWords(entry.label, words) ? 2
            : matchesWords(entry.label, words) ? 3 : 4;
        scored.push({ entry, score, index });
    });
    scored.sort((a, b) => a.score - b.score || Boolean(a.entry.later) - Boolean(b.entry.later) || a.index - b.index);
    const groups = [];
    let shown = 0;
    for (const { entry } of scored) {
        if (shown >= total) break;
        let group = groups.find((g) => g.group === entry.group);
        if (!group) groups.push(group = { group: entry.group, items: [] });
        if (group.items.length >= perGroup) continue;
        group.items.push(entry);
        shown++;
    }
    return groups.filter((g) => g.items.length);
}

const siteSearchWrap = document.getElementById('siteSearchWrap');
const siteSearchInput = document.getElementById('siteSearch');
const siteSearchList = document.getElementById('siteSearchList');
const SITE_SEARCH_GROUPS = {
    clients: ['search.site.clients', 'Clients and versions'],
    settings: ['search.site.settings', 'Settings'],
    pages: ['search.site.pages', 'Pages'],
    people: ['search.site.people', 'Credits']
};
let siteSearchOptions = [];        // [{element, entry}] as shown
let siteSearchActive = -1;

// A row or card on a page: in view, marked for a moment
function flashInto(element) {
    element.scrollIntoView({ block: 'center' });
    element.classList.add('searchFlash');
    setTimeout(() => element.classList.remove('searchFlash'), 2600);
}
// Shown in the page right now (a row its page hides, like the tester row on main or the overlay's options while it's off, isn't)
function shownIn(element, page) {
    for (let el = element; el && el !== page; el = el.parentElement) {
        if (el.getAttribute('role') === 'tabpanel') continue;     // a Settings tab that isn't open: opening the row opens it
        if (el.hidden || getComputedStyle(el).display === 'none') return false;
    }
    return true;
}
// An element's text without its hidden parts (the Analytics hint has a GA and a no-GA start, one of them hidden)
function textOf(element) {
    if (!element) return '';
    const copy = element.cloneNode(true);
    copy.querySelectorAll('[hidden]').forEach((part) => part.remove());
    return copy.textContent.replace(/\s+/g, ' ').trim();
}

// Everything there is to find, read from the page as it is now (clients load later, Settings rows come and go)
function siteSearchEntries() {
    const entries = [];
    // versions in the sidebar, then every client (each once)
    document.querySelectorAll('#majorVersions [data-launcher]').forEach((tab) => {
        const label = textOf(tab);
        if (!label || tab.hidden) return;
        const icon = tab.querySelector('img');
        entries.push({ group: 'clients', label, sub: say('search.site.version', 'Version'), keys: tab.dataset.launcher,
            icon: icon ? icon.src : '', open: () => tab.click() });
    });
    const seen = new Set();
    [...Object.keys(launcherGames).sort(compareVersions).flatMap((line) => launcherGames[line].games), ...minorGames].forEach((game) => {
        if (!game || !game.id || seen.has(game.id)) return;
        seen.add(game.id);
        entries.push({ group: 'clients', label: game.title || game.name || game.id,
            sub: [game.version, game.author, gameLink(game) ? '' : say('settings.comingSoon', 'Coming soon')].filter(Boolean).join(' · '),
            keys: [game.name, game.id, game.category].filter(Boolean).join(' '), icon: gameIcon(game), later: !gameLink(game),
            open: () => { linkTarget = { client: game.id, page: '', build: '', asked: true, version: '' }; openLinkTarget(true); } });
    });
    // the pages, and what opens them
    const click = (id) => () => { const b = document.getElementById(id); if (b) b.click(); };
    const minorTab = document.querySelector('.sidebarVersions [data-page="minor"]');
    const pageEntries = [
        ['nav.home', 'Home', 'start featured servers popular clients profile', () => showPage('home')],
        ['nav.favourites', 'Favourites', 'starred recently played pinned servers', () => showPage('favourites')],
        minorTab && !minorTab.hidden ? ['nav.minor', 'Minor Versions', 'older versions alpha beta', () => showPage('minor')] : null,
        ['nav.servers', 'Servers', 'server list eaglerlist multiplayer find servers', () => showPage('servers')],
        ['nav.ranked', 'Ranked', 'ranked pvp elo eaglercraft ranked sword axe mace uhc pot smp 1.8 26', () => showPage('ranked')],
        ['nav.settings', 'Settings', 'options preferences', () => showPage('settings')],
        ['nav.credits', 'Credits', 'team authors game credits', () => showPage('credits')],
        ['site.legal', 'Legal', 'privacy cookies storage takedown copyright licence terms', () => showPage('legal')],
        ['join.title', 'Join a server', 'multiplayer address ip', click('favJoinButton')],
        ['settings.worlds', 'Your worlds', 'saves backup download restore', click('worldsOpen')],
        ['settings.packs', 'Texture packs', 'resource packs modrinth', click('packsOpen')],
        ['settings.mods', 'Mods', 'eaglerforge eaglerreborn', click('modsOpen')],
        ['settings.domain', 'Use your own domain', 'dns mirror', click('ownDomain')],
        // the Shortcuts menu, testing site only (js/look.js keysMenuOpen)
        SITE_ROLE === 'testing' && typeof keysMenuOpen === 'function' ? ['keys.open', 'Keyboard shortcuts', 'shortcuts keys hotkeys keybinds', () => keysMenuOpen()] : null
    ].filter(Boolean).map(([key, english, keys, open]) => ({ group: 'pages', label: say(key, english),
        sub: textOf(document.querySelector('[data-i18n="' + key + '.hint"]')), keys, open }));      // the Settings row's hint, where it has one
    const pageNames = new Set(pageEntries.map((entry) => entry.label.toLowerCase()));
    // every Settings row a player can see, by its label and hint, with its group's heading
    const settings = document.getElementById('settingsPanel');
    settings.querySelectorAll('.settingRow').forEach((row) => {
        const label = textOf(row.querySelector('strong'));
        if (!label || pageNames.has(label.toLowerCase()) || !shownIn(row, settings)) return;   // a page's own row: the page instead
        const hint = [...row.querySelectorAll('.settingHint')].filter((h) => shownIn(h, row)).map(textOf).join(' ');
        const group = row.closest('.settingsGroup');
        entries.push({ group: 'settings', label, sub: hint, keys: group ? textOf(group.querySelector('.settingsHeading')) : '',
            open: () => {
                showPage('settings');
                settingsTab(row);            // its tab, with the settings search emptied
                flashInto(row);
                const control = row.querySelector('input, select, button');
                if (control) control.focus({ preventScroll: true });
            } });
    });
    entries.push(...pageEntries);
    if (typeof infoSearchEntries === 'function') entries.push(...infoSearchEntries());     // Guide sections, What's new (js/info.js)
    // the people on Credits
    const credits = document.getElementById('creditsPanel');
    credits.querySelectorAll('.creditCard').forEach((card) => {
        const label = textOf(card.querySelector('.creditName'));
        if (!label) return;
        const head = card.querySelector('.creditHead');
        entries.push({ group: 'people', label, sub: textOf(card.querySelector('.creditRole')),
            keys: [...card.querySelectorAll('.creditBadges li')].map(textOf).join(' '), icon: head ? head.src : '',
            open: () => { showPage('credits'); flashInto(card); } });
    });
    return entries;
}

function setSiteSearchActive(index) {
    siteSearchActive = siteSearchOptions.length ? (index + siteSearchOptions.length) % siteSearchOptions.length : -1;
    siteSearchOptions.forEach(({ element }, i) => element.setAttribute('aria-selected', String(i === siteSearchActive)));
    const active = siteSearchOptions[siteSearchActive];
    if (active) {
        siteSearchInput.setAttribute('aria-activedescendant', active.element.id);
        active.element.scrollIntoView({ block: 'nearest' });
    } else siteSearchInput.removeAttribute('aria-activedescendant');
}
function closeSiteSearch() {
    siteSearchList.hidden = true;
    siteSearchInput.setAttribute('aria-expanded', 'false');
    siteSearchInput.removeAttribute('aria-activedescendant');
    siteSearchOptions = [];
    siteSearchActive = -1;
}
function collapseSiteSearch() {
    closeSiteSearch();
    siteSearchWrap.classList.remove('is-open');
    document.getElementById('siteSearchToggle').setAttribute('aria-expanded', 'false');
}
function renderSiteSearch(query) {
    const groups = siteSearchRank(siteSearchEntries(), query, 5, 14);
    siteSearchOptions = [];
    siteSearchActive = -1;
    if (!searchWords(query).length) return closeSiteSearch();
    const parts = groups.map(({ group, items }, g) => {
        const box = document.createElement('div');
        box.setAttribute('role', 'group');
        box.setAttribute('aria-labelledby', 'siteSearchG' + g);
        const head = document.createElement('div');
        head.className = 'siteSearchGroup';
        head.id = 'siteSearchG' + g;
        head.setAttribute('role', 'presentation');
        head.textContent = say(SITE_SEARCH_GROUPS[group][0], SITE_SEARCH_GROUPS[group][1]);
        box.append(head);
        items.forEach((entry) => {
            const option = document.createElement('div');
            option.className = 'siteSearchOption';
            option.id = 'siteSearchO' + siteSearchOptions.length;
            option.setAttribute('role', 'option');
            option.setAttribute('aria-selected', 'false');
            if (entry.icon) {
                const icon = document.createElement('img');
                icon.className = 'siteSearchIcon' + (group === 'people' ? '' : ' pixelated');
                icon.src = entry.icon;
                icon.alt = '';
                icon.onerror = () => { icon.style.visibility = 'hidden'; };
                option.append(icon);
            }
            const text = document.createElement('span');
            text.className = 'siteSearchText';
            const label = document.createElement('strong');
            label.textContent = entry.label;
            text.append(label);
            if (entry.sub) {
                const sub = document.createElement('span');
                sub.textContent = entry.sub;
                text.append(sub);
            }
            option.append(text);
            const index = siteSearchOptions.length;
            option.addEventListener('mousemove', () => { if (siteSearchActive !== index) setSiteSearchActive(index); });
            option.addEventListener('click', () => chooseSiteSearch(index));
            siteSearchOptions.push({ element: option, entry });
            box.append(option);
        });
        return box;
    });
    if (!parts.length) {
        const none = document.createElement('p');
        none.className = 'siteSearchNone';
        none.setAttribute('role', 'status');
        none.textContent = say('search.site.none', 'Nothing matches. Try another word.');
        parts.push(none);
        parts.push(searchSuggest(() => { siteSearchInput.value = ''; collapseSiteSearch(); siteSearchInput.blur(); }));
    }
    siteSearchList.replaceChildren(...parts);
    siteSearchList.scrollTop = 0;
    siteSearchList.hidden = false;
    siteSearchInput.setAttribute('aria-expanded', 'true');
    setSiteSearchActive(0);
}
function chooseSiteSearch(index) {
    const chosen = siteSearchOptions[index];
    if (!chosen) return;
    siteSearchInput.value = '';
    collapseSiteSearch();
    siteSearchInput.blur();
    chosen.entry.open();
}
const runSiteSearch = searchBox('siteSearch', (words, input) => renderSiteSearch(input.value));
siteSearchInput.addEventListener('focus', () => { if (siteSearchInput.value) runSiteSearch(); });
siteSearchInput.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (siteSearchList.hidden) { if (siteSearchInput.value) runSiteSearch(); return; }
        event.preventDefault();
        setSiteSearchActive(siteSearchActive + (event.key === 'ArrowDown' ? 1 : -1));
    } else if (event.key === 'Enter') {
        event.preventDefault();
        if (!siteSearchList.hidden) chooseSiteSearch(siteSearchActive);
    } else if (event.key === 'Escape') {
        // searchBox's own Escape empties a box that has text first
        event.stopPropagation();
        if (!siteSearchList.hidden) closeSiteSearch();
        else { collapseSiteSearch(); siteSearchInput.blur(); }
    }
});
// clicks in the list keep the focus in the box; leaving the box closes it
siteSearchList.addEventListener('mousedown', (event) => event.preventDefault());
siteSearchWrap.addEventListener('focusout', (event) => {
    if (siteSearchWrap.contains(event.relatedTarget)) return;
    closeSiteSearch();
    if (!siteSearchInput.value) collapseSiteSearch();
});
function openSiteSearch() {
    siteSearchWrap.classList.add('is-open');
    document.getElementById('siteSearchToggle').setAttribute('aria-expanded', 'true');
    siteSearchInput.focus();
    siteSearchInput.select();
}
document.getElementById('siteSearchToggle').addEventListener('click', openSiteSearch);
document.addEventListener('keydown', (event) => {
    if (event.defaultPrevented || document.body.classList.contains('is-playing') || document.querySelector('dialog[open]')
        || !document.getElementById('dialog').hidden || !document.getElementById('modalBackdrop').hidden) return;
    const target = event.target;
    const typing = target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
    const slash = event.key === '/' && !typing && !event.ctrlKey && !event.metaKey && !event.altKey;
    const k = (event.key === 'k' || event.key === 'K') && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
    // As set in Settings > Shortcuts (js/look.js; / and Ctrl/Cmd+K by default)
    const keyed = typeof lookKeyIs === 'function' ? lookKeyIs(event, 'search', typing) || lookKeyIs(event, 'search2', typing) : slash || k;
    if (!keyed) return;
    if (siteSearchWrap.offsetParent === null) return;        // its header isn't shown (a game is open)
    event.preventDefault();
    openSiteSearch();
});
loadSavedSidebar();
renderSidebar();
const savedLauncher = storage.getItem('launcher');
const lastLauncher = OLD_LAUNCHERS[savedLauncher] || savedLauncher || DEFAULT_LAUNCHER;
joinLink = readJoinLink();
// A page's own address (PAGE_PATHS): that page, or that section, instead of Home. A client, page or server link wins.
const pathAsked = PAGE_PATHS_ON && !linkTarget && !joinLink && !playingFromAddress ? pathTarget(location.pathname) : null;
const pathSection = pathAsked && pathAsked.section || null;
const pathPage = pathAsked && pathAsked.page && pathAsked.page !== 'home' ? pathAsked : null;
if (pathSection) waitingForLauncher = pathSection;
else if (savedLauncher) waitingForLauncher = lastLauncher;
// A link to a client, page or server goes there instead of the landing page
if (linkTarget || joinLink || pathSection || pathPage) landingOpen = false;
else if (!playingFromAddress) startLanding(Boolean(savedLauncher));
openSection(pathSection || lastLauncher);
if (linkTarget && linkTarget.page && !linkTarget.asked) {
    openLinkedPage(linkTarget.page, linkTarget.tab);
    linkTarget = null;
}
if (pathPage) openPathTarget(pathPage);
// Home: a plain visit opens on it (the section the landing picks stays under it, for the Play bar)
if (!linkTarget && !joinLink && !playingFromAddress && !activePage && !pathSection) {
    showPage('home');
    // no version is picked on Home, so the sidebar starts at its top (opening the section above scrolled to it)
    document.querySelector('.sidebarVersions').scrollTop = 0;
    document.querySelector('.sidebar').scrollLeft = 0;
    syncSidebarEdges();
}
// The address now says what's on screen (?page=x becomes /x, an unknown page becomes /): replaced, never a new entry
pathHold = false;
syncAddress();
// ---------------------------------------------------------------- background music (2026-11-24, Preston)
// Optional, off by default: real Minecraft music while the launcher is on screen, from the picked game's version only.
// assets/music.json lists, from Mojang's own asset indexes, which tracks each version had (no Nether or End music, no
// discs); before 1.6 one index covers every version, so the Minecraft Wiki's history decides: none before Classic
// 0.0.22a or in Infdev, the three "calm" tracks from Classic 0.0.22a and in Indev, "piano" from Alpha v1.0.14, "hal"
// and "nuance" from Alpha v1.2.0. The files play straight from Mojang's server (nothing is copied here). Never before
// the player's first click or key (browsers block it anyway), paused while a game is open or the tab is hidden.
var MUSIC_KEY = 'xl-music';
var MUSIC_HOST = 'https://resources.download.minecraft.net/';
var music = (() => {
    try {
        const raw = JSON.parse(storage.getItem(MUSIC_KEY));
        return { on: Boolean(raw && raw.on === true), vol: raw && Number.isInteger(raw.vol) && raw.vol >= 0 && raw.vol <= 100 ? raw.vol : 40 };
    } catch (error) {
        return { on: false, vol: 40 };
    }
})();
var musicData = null, musicLoading = null, musicAudio = null, musicQueue = [], musicFor = null, musicTrack = null, musicGesture = false;
var musicFails = 0, musicBroken = false;
function musicOldTracks(mc, d) {
    const all = d.old.calm.concat(d.old.piano, d.old.hal);
    if (/^rd-|^4k$/.test(mc) || mc === 'infdev') return [];
    if (mc === 'indev') return d.old.calm;
    let m = /^c0\.0\.(\d+)a/.exec(mc);
    if (m) return Number(m[1]) >= 22 ? d.old.calm : [];
    if (/^c0\./.test(mc)) return d.old.calm;
    m = /^a1\.(\d+)\.(\d+)/.exec(mc);
    if (m) {
        const minor = Number(m[1]), patch = Number(m[2]);
        if (minor >= 2) return all;
        if (minor === 1 || patch >= 14) return d.old.calm.concat(d.old.piano);
        return [];
    }
    // 1.6.x: Mojang's "legacy" index already lists 1.7's menu and creative tracks (research round 3, G3), so 1.6 keeps the 12
    if (/^b1\./.test(mc) || /^1\.[0-6](\.|$)/.test(mc)) return all;
    return null;
}
function musicTracks(mc) {
    const d = musicData;
    if (!d || typeof mc !== 'string') return [];
    const old = musicOldTracks(mc, d);
    if (old) return old;
    let set = d.versions[mc];
    if (set === undefined) {
        // a version Mojang doesn't list as such (1.20.6 is, 1.16.5 is): the newest one of its line that it does
        const m = /^(\d+\.\d+)/.exec(mc);
        const near = m && Object.keys(d.versions).find((v) => v === m[1] || v.startsWith(m[1] + '.'));
        set = near ? d.versions[near] : undefined;
    }
    return set === undefined ? [] : d.sets[set] || [];
}
function musicSave() {
    try { storage.setItem(MUSIC_KEY, JSON.stringify(music)); } catch (error) { /* this visit only */ }
}
function musicNative() {
    const a = document.createElement('audio');
    return Boolean(a.canPlayType && a.canPlayType('audio/ogg; codecs="vorbis"'));
}
// Every browser (Preston 2026-11-30): one that can't play Ogg Vorbis (Safari before 18.4 and some others) gets each track
// through this site's /music/<sha1> (the Worker fetches only tracks music.json lists; Mojang's server sends no CORS header),
// decoded here by a small WebAssembly Vorbis decoder (assets/vendor, MIT, loaded only then) into a WAV the <audio> plays.
function musicCanPlay() {
    return musicNative() || (typeof WebAssembly === 'object' && typeof Blob === 'function' && typeof URL.createObjectURL === 'function');
}
let musicDecoder = null, musicBlobUrl = null;
function musicDecoderReady() {
    if (!musicDecoder) musicDecoder = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = './assets/vendor/ogg-vorbis-decoder.min.js';
        s.charset = 'UTF-8';
        s.onload = () => {
            const lib = window['ogg-vorbis-decoder'];
            if (!lib) return reject(new Error('decoder'));
            const d = typeof Worker === 'function' ? new lib.OggVorbisDecoderWebWorker() : new lib.OggVorbisDecoder();
            d.ready.then(() => resolve(d), reject);
        };
        s.onerror = () => reject(new Error('decoder'));
        document.head.appendChild(s);
    }).catch((error) => { musicDecoder = null; throw error; });
    return musicDecoder;
}
function musicWav(channels, rate) {
    const ch = Math.min(2, channels.length), n = channels[0].length;
    const buf = new ArrayBuffer(44 + n * ch * 2), v = new DataView(buf);
    const str = (o, t) => { for (let i = 0; i < t.length; i++) v.setUint8(o + i, t.charCodeAt(i)); };
    str(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true); v.setUint32(24, rate, true);
    v.setUint32(28, rate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * ch * 2, true);
    const out = new Int16Array(buf, 44);
    for (let i = 0, k = 0; i < n; i++) for (let c = 0; c < ch; c++, k++) {
        const x = Math.max(-1, Math.min(1, channels[c][i]));
        out[k] = x < 0 ? x * 32768 : x * 32767;
    }
    return new Blob([buf], { type: 'audio/wav' });
}
function musicDecoded(hash) {
    return Promise.all([musicDecoderReady(), fetch('./music/' + hash, { credentials: 'same-origin' }).then((r) => {
        if (!r.ok) throw new Error('fetch');
        return r.arrayBuffer();
    })]).then(([d, bytes]) => d.decodeFile(new Uint8Array(bytes)).then((got) => {
        const p = d.reset ? d.reset() : null;
        return Promise.resolve(p).then(() => {
            if (!got || !got.channelData || !got.channelData.length || !got.samplesDecoded) throw new Error('decode');
            return URL.createObjectURL(musicWav(got.channelData, got.sampleRate));
        });
    }));
}
function musicLoad() {
    if (musicData) return Promise.resolve(musicData);
    if (!musicLoading) musicLoading = fetch('./assets/music.json').then((r) => (r.ok ? r.json() : null)).then((d) => {
        musicData = d && Array.isArray(d.sets) && d.versions && d.old ? d : null;
        return musicData;
    }).catch(() => null);
    return musicLoading;
}
// Only with the Classic Look (Preston, 2026-11-25: "only for classic look for now, for the safe one no music"): New Look
// has no music at all. So music is offered (off until turned on) only to players who picked Classic, with config.js
// TEST_LOOK on.
function musicAllowed() { return lookClassic() && !liteOn(); }
function musicWanted() {
    return musicAllowed() && music.on && musicGesture && !document.body.classList.contains('is-playing') && document.visibilityState !== 'hidden';
}
function musicShow(text) {
    const now = document.getElementById('musicNow');
    if (now) { now.removeAttribute('data-i18n'); now.textContent = text; }
}
function musicVersion() {
    return currentGame && typeof currentGame.version === 'string' ? currentGame.version : null;
}
function musicNext() {
    const mc = musicVersion();
    const tracks = musicTracks(mc);
    if (!tracks.length) {
        musicTrack = null;
        if (musicAudio) musicAudio.pause();
        musicShow(mc ? say('music.none', 'Minecraft {v} had no music.', { v: mc }) : say('music.pick', 'Pick a game to hear its music.'));
        return;
    }
    if (musicFor !== mc || !musicQueue.length) {
        musicFor = mc;
        musicQueue = tracks.slice().sort(() => Math.random() - 0.5);
        if (musicTrack && musicQueue.length > 1 && musicQueue[0][1] === musicTrack[1]) musicQueue.push(musicQueue.shift());
    }
    musicTrack = musicQueue.shift();
    if (!musicAudio) {
        // One element for every track (Safari unlocks audio per element), no referrer sent to Mojang, no crossorigin (their
        // server sends no CORS headers) and no Web Audio. Never proxied or cached here: that would be hosting it (A2, D3).
        musicAudio = new Audio();
        musicAudio.preload = 'auto';
        musicAudio.referrerPolicy = 'no-referrer';
        musicAudio.setAttribute('referrerpolicy', 'no-referrer');
        musicAudio.addEventListener('ended', () => { musicFails = 0; setTimeout(() => { if (musicWanted()) musicNext(); }, 4000); });
        musicAudio.addEventListener('playing', () => { musicFails = 0; });
        musicAudio.addEventListener('error', () => {
            const code = musicAudio.error && musicAudio.error.code;
            musicFails += 1;
            // 4 = the browser can't play this file (macOS Safari with application/ogg, iOS before 18.4): stop quietly
            if (code === 4 || musicFails >= 3) {
                musicBroken = true;
                musicAudio.removeAttribute('src');
                document.querySelectorAll('.musicNoOgg').forEach((n) => { n.hidden = false; });
                return musicShow(say('music.unsupported', "Music isn't supported in this browser."));
            }
            musicShow(say('music.trackFailed', "That track didn't load. Trying the next one…"));
            setTimeout(() => { if (musicWanted()) musicNext(); }, 3000);
        });
    }
    musicAudio.volume = music.vol / 100;
    if (musicNative()) {
        musicAudio.src = MUSIC_HOST + musicTrack[1].slice(0, 2) + '/' + musicTrack[1];
        musicShow(musicTrack[0] + ' · Minecraft ' + mc);
        musicAudio.play().catch(() => musicShow(say('music.click', 'Click anywhere to start the music.')));
        return;
    }
    const track = musicTrack;
    musicShow(say('music.loading', 'Loading {track}…', { track: track[0] }));
    musicDecoded(track[1]).then((src) => {
        if (musicTrack !== track || !musicWanted()) { URL.revokeObjectURL(src); if (musicTrack === track) musicTrack = null; return; }
        if (musicBlobUrl) URL.revokeObjectURL(musicBlobUrl);
        musicBlobUrl = src;
        musicAudio.src = src;
        musicShow(track[0] + ' · Minecraft ' + mc);
        musicAudio.play().catch(() => musicShow(say('music.click', 'Click anywhere to start the music.')));
    }, () => {
        if (musicTrack !== track) return;
        musicFails += 1;
        if (musicFails >= 3) {
            musicBroken = true;
            document.querySelectorAll('.musicNoOgg').forEach((n) => { n.hidden = false; });
            return musicShow(say('music.unsupported', "Music isn't supported in this browser."));
        }
        musicShow(say('music.trackFailed', "That track didn't load. Trying the next one…"));
        setTimeout(() => { if (musicWanted()) musicNext(); }, 3000);
    });
}
function musicUpdate() {
    if (!musicAllowed()) { if (musicAudio) musicAudio.pause(); return; }
    const box = document.querySelector('.musicControls');
    if (box) box.classList.toggle('is-off', !music.on);
    const vol = document.getElementById('musicVolumeValue');
    if (vol) vol.textContent = music.vol + '%';
    if (!music.on) {
        if (musicAudio) musicAudio.pause();
        musicShow(say('music.off', 'Off'));
        return;
    }
    if (!musicCanPlay() || musicBroken) {
        document.querySelectorAll('.musicNoOgg').forEach((n) => { n.hidden = false; });
        musicShow(say('music.notHere', 'Not in this browser'));
        return;
    }
    if (!musicWanted()) {
        if (musicAudio) musicAudio.pause();
        if (!musicGesture) musicShow(say('music.nextClick', 'Starts with your next click or key.'));
        return;
    }
    musicLoad().then(() => {
        if (!musicWanted()) return;
        if (!musicData) return musicShow(say('music.listFailed', "The music list didn't load."));
        if (musicTrack && musicFor === musicVersion() && musicAudio && musicAudio.src) {
            musicAudio.volume = music.vol / 100;
            if (musicAudio.paused) musicAudio.play().catch(() => {});
            musicShow(musicTrack[0] + ' · Minecraft ' + musicFor);
        } else {
            musicNext();
        }
    });
}
(() => {
    const on = document.getElementById('musicOn'), vol = document.getElementById('musicVolume'), skip = document.getElementById('musicSkip');
    if (!on) return;
    musicControlsShown();     // only with the Classic look; wired either way, so a Look switched without a reload has them
    on.checked = music.on;
    vol.value = String(music.vol);
    on.addEventListener('change', () => {
        music.on = on.checked;
        musicGesture = true;
        musicSave();
        musicUpdate();
        gaEvent('setting_change', { setting: 'music', value: music.on ? 'on' : 'off' });
    });
    vol.addEventListener('input', () => {
        music.vol = Number(vol.value);
        if (musicAudio) musicAudio.volume = music.vol / 100;
        musicSave();
        musicUpdate();
    });
    skip.addEventListener('click', () => { if (music.on) { musicGesture = true; musicLoad().then(() => { if (musicWanted() && musicData) musicNext(); }); } });
    const first = () => {
        if (musicGesture) return;
        musicGesture = true;
        musicUpdate();
    };
    document.addEventListener('pointerdown', first, true);
    document.addEventListener('keydown', first, true);
    document.addEventListener('visibilitychange', musicUpdate);
    new MutationObserver(musicUpdate).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    musicUpdate();
})();
function musicControlsShown() {
    document.querySelectorAll('.musicControls').forEach((n) => { n.hidden = !musicAllowed(); });
}
function musicLookChanged() {
    musicControlsShown();
    musicUpdate();
}
function musicChanged() {
    // the first pick comes before this part of the script has run: nothing to change then
    if (!music || !music.on || !musicData || !musicWanted()) return;
    musicNext();
}

loadClients();
loadSite();
