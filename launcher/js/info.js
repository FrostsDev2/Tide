// ---- Guide, What's new, checksums and game warnings (Preston, 2026-12-03). Runs after js/index.js and uses its helpers
// (say, storage, showDialog, showToast, showPage, flashInto, textOf, PAGES, SITE_SEARCH_GROUPS, PLAY_BASE).
// Nothing here is sent anywhere. In this browser only: xl-news-seen (the newest What's new date seen) and xl-warned (the
// clients whose warning was shown before their first start). Both are on the Legal page.
// Pure helpers (newsUnseen, newsSeenValue, infoBuildChecksum, infoWarningText, infoWarnedAdd) are tested in
// eagler-clients test/launcher-info.test.mjs.

// ---------------------------------------------------------------- What's new
// Newest first. Player-facing changes only, in plain words. Each line's text is also in assets/lang/en.json
// (news.<date>.title, news.<date>.<n>); the English here is the fallback.
const NEWS = [
    { date: '2026-12-16', title: 'Tips and client pages', items: [
        'Tips now show in the corner. They stack and close by themselves after a minute.',
        'Close a tip with X to see it next time, or press Don\'t show again to hide it for good.',
        'Every client and version now has a fuller page of its own: which devices it works on, how to play, and answers to common questions.'] },
    { date: '2026-12-14', title: 'Version 2.0', items: [
        'Minecraft Launcher 2.0 is here.',
        'Find more servers on Home: server lists run by others, tagged Eaglercraft, Java or both.',
        'Seasonal touches: snow in winter, petals in spring and leaves in autumn. Turn them off in Settings › Appearance.',
        'Search can\'t find something? It now points you to our Discord, where you can suggest it.'] },
    { date: '2026-12-03', title: 'A guide, and more in Details', items: [
        'New Guide page with short answers on playing, servers, worlds, phones and shortcuts (bottom of the sidebar).',
        'Details now shows a checksum (SHA-256) for each game file, so you can check it\'s the file we serve.',
        'Some games come with a short warning before you play them the first time.',
        'Long game names on phones wrap instead of being cut off.'] },
    { date: '2026-12-02', title: 'Search everything', items: [
        'Search the whole launcher from the box at the top: games, versions, settings, pages and credits. Press / or Ctrl+K.'] },
    { date: '2026-12-01', title: 'Eaglercraft 1.15.2', items: [
        'Eaglercraft 1.15.2 is here, in JavaScript and WebAssembly builds.'] },
    { date: '2026-11-30', title: 'Music everywhere', items: [
        'Background music now plays in every browser, Safari included.',
        'Back from Your worlds, Texture packs or Mods takes you to Settings.'] },
    { date: '2026-11-27', title: 'More in the overlay', items: [
        'The in-game overlay can show health, food, XP, effects, TPS, world time and weather on 1.8 servers.'] },
    { date: '2026-11-25', title: 'Favourites and Join a server', items: [
        'Star any game to keep it in Favourites, next to the games you played last.',
        'Join a server from the button next to Play: type a wss:// address and pin the ones you use.',
        'Details on every game: its builds, sizes, last update, phone support and credits.'] },
    { date: '2026-11-24', title: 'Music and a bigger overlay', items: [
        'Optional background music from your game\'s own version (Settings › Music, off unless you turn it on).',
        'Ten more overlay readouts, 19 in all, with search and groups in Settings.',
        'Kone Client added.'] },
    { date: '2026-11-22', title: 'Your own domain', items: [
        'Run this launcher on a domain you own, for free: Settings › Use your own domain.'] },
    { date: '2026-11-21', title: 'Texture packs and mods', items: [
        'Texture packs page: add your own packs or find them on Modrinth, per version.',
        'Mods page for the games that support mods, at your own risk.',
        'Games checked on phones say Mobile friendly.'] },
    { date: '2026-11-20', title: 'Links and search', items: [
        'Share a link straight to a game with its Link button.',
        'Search on the game lists, Settings and the game credits.',
        'Optional: keep games running in other tabs (Settings).'] }
];
const NEWS_SEEN_KEY = 'xl-news-seen';
const NEWS_DATE_RX = /^\d{4}-\d{2}-\d{2}$/;

// The newest date in the list ('' for none)
function newsNewest(entries) {
    return entries.reduce((newest, entry) => (entry && NEWS_DATE_RX.test(entry.date) && entry.date > newest ? entry.date : newest), '');
}
// true when there's an entry newer than the one last seen (nothing seen yet counts as older)
function newsUnseen(entries, seen) {
    const newest = newsNewest(entries);
    return Boolean(newest) && (!NEWS_DATE_RX.test(String(seen || '')) || newest > seen);
}
// What to keep after opening the list: the newest date, never going back
function newsSeenValue(entries, seen) {
    const newest = newsNewest(entries);
    return NEWS_DATE_RX.test(String(seen || '')) && seen > newest ? seen : newest;
}

function newsSeen() {
    try { return storage.getItem(NEWS_SEEN_KEY) || ''; } catch (error) { return ''; }
}
function renderNewsDots() {
    const unseen = newsUnseen(NEWS, newsSeen());
    document.querySelectorAll('[data-news-dot]').forEach((dot) => { dot.hidden = !unseen; });
    document.querySelectorAll('[data-news-open]').forEach((button) => {
        if (unseen) button.setAttribute('aria-label', say('news.linkNew', "What's new (new updates)"));
        else button.removeAttribute('aria-label');
    });
}
function newsDateText(date) {
    try {
        return new Intl.DateTimeFormat(document.documentElement.lang || 'en', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
            .format(new Date(date + 'T00:00:00Z'));
    } catch (error) { return date; }
}
function openNews() {
    const list = document.createElement('div');
    list.className = 'newsList';
    list.tabIndex = 0;     // scrolls with the keyboard
    list.setAttribute('aria-label', say('news.title', "What's new"));
    NEWS.forEach((entry) => {
        const key = 'news.' + entry.date.replace(/-/g, '');
        const section = document.createElement('section');
        section.className = 'newsEntry';
        const head = document.createElement('h3');
        head.className = 'gameDetailHeading';
        const time = document.createElement('time');
        time.dateTime = entry.date;
        time.textContent = newsDateText(entry.date);
        head.append(time);
        const title = document.createElement('p');
        title.className = 'newsTitle';
        title.textContent = say(key + '.title', entry.title);
        const items = document.createElement('ul');
        items.className = 'legalList';
        entry.items.forEach((text, i) => {
            const li = document.createElement('li');
            li.textContent = say(key + '.' + (i + 1), text);
            items.append(li);
        });
        section.append(head, title, items);
        list.append(section);
    });
    try { storage.setItem(NEWS_SEEN_KEY, newsSeenValue(NEWS, newsSeen())); } catch (error) { /* the dot comes back next visit */ }
    renderNewsDots();
    showDialog({ title: say('news.title', "What's new"), text: '', body: list,
        buttons: [{ label: say('credits.close', 'Close'), value: true, primary: true }] });
}
document.querySelectorAll('[data-news-open]').forEach((button) => button.addEventListener('click', openNews));
renderNewsDots();

// ---------------------------------------------------------------- Guide
PAGES.guide = { title: (SITE_ROLE === 'testing' ? say('guide.title.testing', 'Guide & FAQ') : say('guide.title', 'Guide')), panel: 'guidePanel' };
// A Guide button that does what another control does (Open Your worlds), by that control's id
document.querySelectorAll('[data-guide-click]').forEach((button) => button.addEventListener('click', () => {
    const target = document.getElementById(button.dataset.guideClick);
    if (target) target.click();
}));
function openGuideSection(section) {
    showPage('guide');
    section.open = true;
    flashInto(section);
    const summary = section.querySelector('summary');
    if (summary) summary.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- site search: Guide sections, Guide and What's new
SITE_SEARCH_GROUPS.guide = ['search.site.guide', 'Guide'];
function infoSearchEntries() {
    const entries = [];
    document.querySelectorAll('#guidePanel [data-guide]').forEach((section) => {
        const label = textOf(section.querySelector('summary'));
        const body = textOf(section.querySelector('.guideBody'));
        if (!label || section.hidden) return;      // a section for something this site doesn't offer (Java servers off)
        entries.push({ group: 'guide', label, sub: body.length > 90 ? body.slice(0, 88).replace(/\s+\S*$/, '') + '…' : body,
            keys: body + ' help faq', open: () => openGuideSection(section) });
    });
    entries.push({ group: 'pages', label: (SITE_ROLE === 'testing' ? say('guide.link.testing', 'Guide & FAQ') : say('guide.link', 'Guide')), sub: '', keys: 'help faq questions how to play', open: () => showPage('guide') });
    entries.push({ group: 'pages', label: say('news.link', "What's new"), sub: '', keys: 'changelog news updates changes', open: openNews });
    return entries;
}

// ---------------------------------------------------------------- checksums (clients.json variants.<v>.main / .sha256)
const INFO_SHA_RX = /^[0-9a-f]{64}$/;
const INFO_FILE_RX = /^[A-Za-z0-9._ -]{1,120}(\/[A-Za-z0-9._ -]{1,120}){0,5}$/;
// A build's checksum as clients.json gives it, checked: {sha256, main} or {} (none published yet)
function infoBuildChecksum(variant) {
    const v = variant && typeof variant === 'object' ? variant : {};
    if (typeof v.sha256 !== 'string' || !INFO_SHA_RX.test(v.sha256)) return {};
    const main = typeof v.main === 'string' && INFO_FILE_RX.test(v.main) && !v.main.split('/').some((part) => part === '..' || part === '.') ? v.main : '';
    return { sha256: v.sha256, main };
}
async function copyChecksum(hash) {
    try {
        await navigator.clipboard.writeText(hash);
        showToast(say('checksum.copied', 'The checksum is copied.'), say('checksum.copiedTitle', 'Copied'), 'check');
    } catch (error) {
        showToast(say('checksum.copyFailed', "Couldn't copy it. Select the checksum and copy it yourself."));
    }
}
function checksumSection(game) {
    const info = game.buildInfo || {};
    const builds = ['js', 'wasm'].filter((build) => info[build]);
    if (!builds.length) return [];
    const heading = document.createElement('h3');
    heading.className = 'gameDetailHeading';
    heading.textContent = say('checksum.heading', 'Checksum (SHA-256)');
    const note = document.createElement('p');
    note.className = 'gameCreditNote checksumNote';
    note.textContent = say('checksum.note', "A checksum is a file's fingerprint. If you download the file and its SHA-256 matches this one exactly, it's the same file we serve.");
    const list = document.createElement('dl');
    list.className = 'gameCreditList checksumList';
    builds.forEach((build) => {
        const row = document.createElement('div');
        row.className = 'gameCreditRow';
        row.dataset.checksum = build;
        const term = document.createElement('dt');
        term.textContent = build === 'js' ? 'JavaScript' : 'WebAssembly';
        const detail = document.createElement('dd');
        const { sha256, main } = info[build];
        if (sha256) {
            if (main && game.variants && game.variants[build]) {
                const file = document.createElement('a');
                file.className = 'checksumFile';
                file.href = PLAY_BASE + game.variants[build].replace(/[^/]*$/, '') + main.split('/').map(encodeURIComponent).join('/');
                file.download = main.split('/').pop();
                file.textContent = main;
                file.setAttribute('aria-label', say('checksum.download', 'Download {file}').replace('{file}', main));
                detail.append(file);
            }
            const code = document.createElement('code');
            code.className = 'checksumHash';
            code.textContent = sha256;
            const copy = document.createElement('button');
            copy.type = 'button';
            copy.className = 'smallButton checksumCopy';
            copy.textContent = say('checksum.copy', 'Copy');
            copy.setAttribute('aria-label', say('checksum.copyFor', 'Copy the {build} checksum').replace('{build}', term.textContent));
            copy.addEventListener('click', () => copyChecksum(sha256));
            detail.append(code, copy);
        } else {
            const none = document.createElement('span');
            none.className = 'notConfirmed';
            none.textContent = say('checksum.none', 'Not available yet');
            detail.append(none);
        }
        row.append(term, detail);
        list.append(row);
    });
    return [heading, note, list];
}

// ---------------------------------------------------------------- game warnings (clients.json warning)
const INFO_WARNING_RX = /^[^\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff<>]{1,400}$/;
const INFO_ID_RX = /^[a-z0-9][a-z0-9._-]{0,79}$/;
const WARNED_KEY = 'xl-warned';
// clients.json warning, checked: one paragraph of plain text, else ''
function infoWarningText(raw) {
    const text = typeof raw === 'string' ? raw.trim() : '';
    return INFO_WARNING_RX.test(text) ? text : '';
}
// The warned list with this id added (newest first, at most 200 kept)
function infoWarnedAdd(list, id) {
    const clean = (Array.isArray(list) ? list : []).filter((x, i, all) => typeof x === 'string' && INFO_ID_RX.test(x) && x !== id && all.indexOf(x) === i);
    return INFO_ID_RX.test(String(id || '')) ? [id, ...clean].slice(0, 200) : clean.slice(0, 200);
}
function infoWarned() {
    try { return infoWarnedAdd(JSON.parse(storage.getItem(WARNED_KEY)), null); } catch (error) { return []; }
}
function warningBox(game) {
    const box = document.createElement('div');
    box.className = 'infoWarning';
    box.setAttribute('role', 'note');
    const title = document.createElement('strong');
    title.textContent = say('warning.label', 'Warning');
    const text = document.createElement('p');
    text.textContent = game.warning;
    box.append(title, text);
    return box;
}
// Before a client with a warning starts for the first time in this browser: the warning, then Play or Cancel.
// true = go ahead. Seen once it's been played past.
async function infoWarningOk(game) {
    if (!game || !game.warning || !game.id || infoWarned().includes(game.id)) return true;
    const { value } = await showDialog({
        title: say('warning.title', 'Before you play {name}').replace('{name}', game.name || game.title),
        text: game.warning,
        buttons: [{ label: say('mods.cancel', 'Cancel'), value: false }, { label: say('warning.play', 'I understand, play'), value: true, primary: true }]
    });
    if (value) {
        try { storage.setItem(WARNED_KEY, JSON.stringify(infoWarnedAdd(infoWarned(), game.id))); } catch (error) { /* asks again next time */ }
    }
    return Boolean(value);
}

// What the Details dialog adds: the warning at the top, the checksums before the disclaimer
function infoDetailParts(game) {
    // a tall dialog scrolls to its Close button as that gets focus: start at the top, where the warning is
    requestAnimationFrame(() => { const panel = document.querySelector('#dialog .dialogPanel'); if (panel) panel.scrollTop = 0; });
    return { before: game && game.warning ? [warningBox(game)] : [], after: game ? checksumSection(game) : [] };
}
