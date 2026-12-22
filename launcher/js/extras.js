// Lite mode, launcher sounds and the Tester tab in Settings: testing site only (Preston, 2026-12-09). Seasonal touches: both sites
// (2026-12-14). Their choices live in the launcher's existing settings item (xl-settings: lite, sounds, season, seasonTest), so
// nothing new is stored.
(function () {
    const root = document.documentElement;
    const save = () => { try { storage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch (e) { /* kept for this visit */ } };
    const playing = () => document.body.classList.contains('is-playing');
    const reduced = () => root.classList.contains('reduce-motion') || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);

    // ---- Seasonal touches: a few drifting flakes, petals or leaves across the launcher (never clickable) (our own CSS shapes, nothing fetched).
    // Not with Lite mode, reduced motion or while a game is open (css hides the layer then).
    // Both sites since 2026-12-14 (Preston: "move seasonal affects to the main site but on appearance tip allow a toggle AND in
    // settings"): the Settings › Appearance switch and the same switch in the Appearance tip, kept in step.
    const seasonSwitches = ['seasonalTouches', 'lookTipSeason'].map((id) => document.getElementById(id)).filter(Boolean);
    if (typeof settings.season !== 'boolean') settings.season = true;
    seasonSwitches.forEach((box) => {
        box.checked = settings.season;
        box.addEventListener('change', () => {
            settings.season = box.checked; save(); seasonApply();
            seasonSwitches.forEach((other) => { other.checked = box.checked; });
            gaEvent('setting_change', { setting: 'seasonal', value: box.checked ? 'on' : 'off' });
        });
    });
    const SEASONS = ['winter', 'spring', 'autumn'];
    function seasonByDate(d) {
        const m = d.getMonth() + 1, day = d.getDate();
        if (m === 12 || m === 1 || m === 2) return 'winter';
        if ((m === 3 && day >= 20) || m === 4 || m === 5) return 'spring';
        if (m === 10 || m === 11) return 'autumn';
        return null;
    }
    function seasonNow() {
        const test = SITE_ROLE === 'testing' ? settings.seasonTest : undefined;     // the Tester tab's override
        if (test === 'none') return null;
        if (SEASONS.includes(test)) return test;
        return seasonByDate(new Date());
    }
    let layer = null;
    function seasonApply() {
        const season = settings.season && !root.classList.contains('xl-lite') && !reduced() ? seasonNow() : null;
        if (layer) { layer.remove(); layer = null; }
        root.dataset.season = season || '';
        if (!season) return;
        layer = document.createElement('div');
        layer.className = 'seasonLayer season-' + season;
        layer.setAttribute('aria-hidden', 'true');
        const count = window.innerWidth < 700 ? 10 : 18;
        for (let i = 0; i < count; i++) {
            const bit = document.createElement('span');
            bit.style.left = (Math.random() * 100).toFixed(1) + '%';
            bit.style.animationDelay = (-Math.random() * 14).toFixed(1) + 's';
            bit.style.animationDuration = (10 + Math.random() * 8).toFixed(1) + 's';
            bit.style.setProperty('--size', (season === 'winter' ? 4 + Math.random() * 5 : 7 + Math.random() * 6).toFixed(1) + 'px');
            bit.style.setProperty('--drift', ((Math.random() - 0.5) * 120).toFixed(0) + 'px');
            layer.appendChild(bit);
        }
        document.body.appendChild(layer);
    }
    seasonApply();
    if (window.matchMedia) { const m = matchMedia('(prefers-reduced-motion: reduce)'); if (m.addEventListener) m.addEventListener('change', seasonApply); }
    const motion = document.getElementById('reduceMotion');
    if (motion) motion.addEventListener('change', seasonApply);

    // ---- Everything below: testing site only
    if (SITE_ROLE !== 'testing') return;

    // ---- Lite mode: hides News, Featured, Popular, background pictures, music and seasonal touches (css: html.xl-lite)
    const lite = document.getElementById('liteMode');
    lite.checked = settings.lite === true;
    lite.addEventListener('change', () => {
        settings.lite = lite.checked;
        save();
        gaEvent('setting_change', { setting: 'lite', value: lite.checked ? 'on' : 'off' });
        root.classList.toggle('xl-lite', lite.checked);
        if (typeof musicLookChanged === 'function') musicLookChanged();
        if (!lite.checked) { loadHomePopular(); if (activePage === 'home') { renderHomePopular(); homePoll(); } }
        seasonApply();
    });

    // ---- Launcher sounds: our own, made here with Web Audio, for New Look; Minecraft's own click and toast for Classic (the
    // play Worker's /music/ relay fetches them from Mojang, so Mojang sees our server, not the player). Off while a game is open.
    const soundSwitch = document.getElementById('launcherSounds');
    if (typeof settings.sounds !== 'boolean') settings.sounds = true;       // on by default on the testing site
    soundSwitch.checked = settings.sounds;
    soundSwitch.addEventListener('change', () => {
        settings.sounds = soundSwitch.checked; save();
        gaEvent('setting_change', { setting: 'sounds', value: soundSwitch.checked ? 'on' : 'off' });
        if (soundSwitch.checked) sound('click', true);
    });
    let audio = null;
    const classicBuffers = {};
    function ctx() {
        if (!audio) { const A = window.AudioContext || window.webkitAudioContext; if (!A) return null; audio = new A(); }
        if (audio.state === 'suspended') audio.resume().catch(() => {});
        return audio;
    }
    function tone(ac, freq, to, start, length, volume) {
        const osc = ac.createOscillator(), gain = ac.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ac.currentTime + start);
        osc.frequency.exponentialRampToValueAtTime(to, ac.currentTime + start + length);
        gain.gain.setValueAtTime(0.0001, ac.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(volume, ac.currentTime + start + 0.008);
        gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + start + length);
        osc.connect(gain).connect(ac.destination);
        osc.start(ac.currentTime + start);
        osc.stop(ac.currentTime + start + length + 0.02);
    }
    function ownSound(kind) {
        const ac = ctx();
        if (!ac) return;
        if (kind === 'toast') { tone(ac, 660, 640, 0, 0.16, 0.06); tone(ac, 990, 960, 0.09, 0.22, 0.05); }
        else tone(ac, 1250, 820, 0, 0.045, 0.05);
    }
    async function classicSound(kind) {
        const ac = ctx();
        if (!ac) return;
        try {
            if (!classicBuffers[kind]) {
                classicBuffers[kind] = (async () => {
                    const list = await (await fetch('./assets/music.json')).json();
                    const hash = list && list.sounds && list.sounds[kind];
                    if (!/^[0-9a-f]{40}$/.test(hash || '')) throw new Error('no sound');
                    const res = await fetch('./music/' + hash);
                    if (!res.ok) throw new Error('no sound');
                    return await ac.decodeAudioData(await res.arrayBuffer());
                })();
            }
            const buffer = await classicBuffers[kind];
            const src = ac.createBufferSource(), gain = ac.createGain();
            gain.gain.value = kind === 'toast' ? 0.35 : 0.45;
            src.buffer = buffer;
            src.connect(gain).connect(ac.destination);
            src.start();
        } catch (e) {
            classicBuffers[kind] = null;       // can't decode it here (some Safari): our own sound instead
            ownSound(kind);
        }
    }
    function sound(kind, force) {
        if ((!settings.sounds && !force) || playing() || document.hidden) return;
        if (lookClassic()) classicSound(kind); else ownSound(kind);
    }
    window.XL_SOUND = sound;
    const CLICKABLE = 'button, [role="tab"], a.smallPlayButton, a.smallButton, .installation, summary';
    document.addEventListener('click', (event) => {
        const el = event.target instanceof Element && event.target.closest(CLICKABLE);
        if (!el || el.disabled || el.closest('#gameOverlay') || el.id === 'testerClick' || el.id === 'testerToast') return;
        sound('click');
    }, true);
    if (typeof showToast === 'function') {
        const plainToast = showToast;
        showToast = function () { sound('toast'); return plainToast.apply(this, arguments); };   // eslint-disable-line no-global-assign
    }


    // ---- Tester tab
    const seasonPick = document.getElementById('testerSeason');
    seasonPick.value = SEASONS.includes(settings.seasonTest) || settings.seasonTest === 'none' ? settings.seasonTest : '';
    seasonPick.addEventListener('change', () => {
        settings.seasonTest = seasonPick.value || undefined;
        save();
        seasonApply();
        gaEvent('tester_tool', { tool: 'season', value: seasonPick.value || 'by_date' });
    });
    document.getElementById('testerClick').addEventListener('click', () => { sound('click', true); gaEvent('tester_tool', { tool: 'sound', value: 'click' }); });
    document.getElementById('testerToast').addEventListener('click', () => { sound('toast', true); gaEvent('tester_tool', { tool: 'sound', value: 'toast' }); });
    document.getElementById('testerTip').addEventListener('click', () => {
        gaEvent('tester_tool', { tool: 'reset_tip' });
        try {
            const gone = dismissedNotices();
            delete gone['tip-appearance'];
            delete gone['tip-discord'];      // js/tips.js
            storage.setItem('noticesDismissed', JSON.stringify(gone));
            storage.removeItem(WELCOMED_KEY);
        } catch (e) { /* nothing saved */ }
        showToast(say('tester.tipDone', 'The tip shows on the next load (the welcome window comes first).'), say('tester.done', 'Done'), 'check');
    });
    document.getElementById('testerCache').addEventListener('click', async () => {
        gaEvent('tester_tool', { tool: 'clear_cache' });
        try {
            if (navigator.serviceWorker) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
            if (window.caches) for (const k of await caches.keys()) if (k.startsWith('xl-shell-')) await caches.delete(k);
        } catch (e) { /* reload anyway */ }
        location.reload();
    });
    function infoRows() {
        const yes = (v) => (v ? say('tester.yes', 'yes') : say('tester.no', 'no'));
        let wasmGc = false;
        try { wasmGc = WebAssembly.validate(new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 95, 1, 127, 0])); } catch (e) { /* no */ }
        const version = document.querySelector('.versionLabel, #launcherVersion');
        return [
            ['Site', SITE_ROLE + ' · ' + location.host],
            ['Launcher', (version && version.textContent.trim()) || '?'],
            ['Look', (lookClassic() ? 'Classic' : 'New') + ' · ' + (root.dataset.theme || 'dark')],
            ['Lite / sounds / season', yes(settings.lite) + ' / ' + yes(settings.sounds) + ' / ' + (root.dataset.season || 'none')],
            ['Game build', String(settings.build || 'auto')],
            ['WebAssembly GC', yes(wasmGc)],
            ['JSPI', yes(typeof WebAssembly.Suspending !== 'undefined')],
            ['Screen', window.innerWidth + '×' + window.innerHeight + ' @' + (window.devicePixelRatio || 1) + 'x'],
            ['Touch', yes(navigator.maxTouchPoints > 0)],
            ['Browser', navigator.userAgent]
        ];
    }
    function infoShow() {
        const dl = document.getElementById('testerInfo');
        dl.replaceChildren();
        for (const [k, v] of infoRows()) {
            const dt = document.createElement('dt'), dd = document.createElement('dd');
            dt.textContent = k; dd.textContent = v;
            dl.append(dt, dd);
        }
    }
    document.getElementById('settingsTab-tester').addEventListener('click', infoShow);
    document.getElementById('testerCopy').addEventListener('click', async () => {
        const text = infoRows().map(([k, v]) => k + ': ' + v).join('\n');
        gaEvent('tester_tool', { tool: 'copy_info' });
        try { await navigator.clipboard.writeText(text); showToast(say('tester.copied', 'Paste it into your bug report.'), say('home.copied', 'Copied'), 'check'); }
        catch (e) { showToast(say('tester.cantCopy', "Couldn't copy here. Select the lines and copy them yourself.")); }
    });
    infoShow();
})();
