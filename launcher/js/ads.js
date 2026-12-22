// Ads (NitroPay). OFF unless config.js ADS has provider 'nitropay' and a site id: then, and only then, NitroPay's
// script for that site loads. With no site id nothing here runs, nothing is added to the page and nothing is requested.
//
// Where ads go: only around the launcher. A side rail in the spare space on wide screens (right from 1400px, left
// too from 1760px) and an anchor at the bottom; css/style.css makes room for them, so they never cover the launcher.
// Never over or inside a game: while one is open (body.is-playing) every placement is removed, and made again when the
// player is back. No pre-roll, interstitials or video (outstream: 'never' on every placement; NitroPay's default
// 'auto' would put video in them). Non-personalised by default (config ADS.personalised).
//
// Consent: in the EEA, the UK and Switzerland NitroPay's own consent window (a TCF CMP) asks first. Set up a custom
// consent for Google Analytics in the NitroPay dashboard (site settings, "(EU) Custom Consents"), put the number it
// gets in config ADS.gaConsentId (NitroPay reads custom consents by numeric id; check with ?gdpr_debug=1 and the
// "ncmp-cc" cookie) and set ADS.gaConsentInCmp: true. Only then does its answer also decide Google Analytics:
// js/index.js reads window.XL_ADS (gaInCmp) and the "xl-ads-consent" event. Otherwise, or if the window isn't there
// (script blocked), the launcher's own consent banner asks as before.
// If the script is blocked or never loads, the room for ads closes again.
// The launcher changes screens without changing the address, so there's no data-spa: each new screen ("xl-view")
// calls onNavigate() on the ads that exist, as NitroPay's API reference has it.
(function () {
    'use strict';
    var config = (window.XL_CONFIG && window.XL_CONFIG.ADS) || {};
    var siteId = String(config.siteId || '').trim();
    var gaConsentId = /^[0-9]{1,6}$/.test(String(config.gaConsentId == null ? '' : config.gaConsentId).trim())
        ? Number(String(config.gaConsentId).trim()) : null;
    var on = config.provider === 'nitropay' && /^[0-9]{1,10}$/.test(siteId);
    var api = {
        on: on,
        gaInCmp: on && config.gaConsentInCmp === true && gaConsentId !== null,   // its window also decides Google Analytics
        blocked: false,
        cmp: 'pending',       // 'pending', 'present' (NitroPay's consent window is here) or 'none'
        gaChoice: null,       // that window's answer for Google Analytics (custom consent "ga"), once the visitor gave one
        showChoices: function () {
            if (typeof window.__cmp === 'function') window.__cmp('showModal');
        }
    };
    window.XL_ADS = api;
    if (!api.on) return;

    var root = document.documentElement;
    var ids = { right: 'xl-ad-rail-right', left: 'xl-ad-rail-left', anchor: 'xl-ad-anchor' };
    var live = {};            // id -> NitroAd, while it exists
    var report = { enabled: true, icon: true, wording: 'Report Ad', position: 'top-right' };
    // outstream 'never': no video in these placements (the default, 'auto', adds it)
    var common = { className: 'xl-ad', outstream: 'never', refreshTime: 60, onNavigateMin: 30000, report: report };
    // Sizes from NitroPay's formats page (every createAd needs them since 2026-04-30). Rails fit the 320px css/style.css keeps.
    var RAIL_SIZES = [[160, 600], [300, 600], [300, 250]];
    var ANCHOR_SIZES = [[728, 90], [970, 90], [320, 50], [320, 100]];
    var placements = [
        [ids.right, { format: 'rail', rail: 'right', railOffsetTop: 0, railOffsetBottom: 0, railSpacing: 10, railVerticalAlign: 'center',
            sizes: RAIL_SIZES, mediaQuery: '(min-width: 1400px)' }],
        [ids.left, { format: 'rail', rail: 'left', railOffsetTop: 0, railOffsetBottom: 0, railSpacing: 10, railVerticalAlign: 'center',
            sizes: RAIL_SIZES, mediaQuery: '(min-width: 1760px)' }],
        [ids.anchor, { format: 'anchor-v2', anchor: 'bottom', anchorClose: true, anchorPersistClose: false, anchorStickyOffset: 0,
            anchorBgColor: 'rgb(0 0 0 / 80%)', sizes: ANCHOR_SIZES, mediaQuery: '(min-width: 0px)' }]
    ];

    function emit(name, detail) {
        document.dispatchEvent(new CustomEvent(name, { detail: detail }));
    }
    function setCmp(state) {
        if (api.cmp !== 'pending') return;
        api.cmp = state;
        emit('xl-ads-cmp', { cmp: state === 'present' });
    }
    // Blocked, failed or never loaded: no room kept for ads, and the launcher's own consent banner takes over
    function collapse() {
        api.blocked = true;
        root.classList.remove('xl-ads');
        root.style.removeProperty('--xl-ad-bottom');
        removeAll();
        setCmp('none');
    }

    root.classList.add('xl-ads');
    // Non-personalised (and child-directed, if config says so) for Google's ads, set before any ad request
    window.googletag = window.googletag || { cmd: [] };
    window.googletag.cmd = window.googletag.cmd || [];
    if (config.personalised !== true || config.childDirected === true || config.underAgeOfConsent === true) {
        window.googletag.cmd.push(function () {
            var privacy = {};
            if (config.personalised !== true) privacy.nonPersonalizedAds = true;
            if (config.childDirected === true) privacy.childDirectedTreatment = true;
            if (config.underAgeOfConsent === true) privacy.underAgeOfConsent = true;
            window.googletag.pubads().setPrivacySettings(privacy);
        });
    }
    // NitroPay's queue, as their install guide has it, then their script for this site (never self-hosted or proxied)
    window.nitroAds = window.nitroAds || {
        createAd: function () {
            var args = arguments;
            return new Promise(function (resolve) { window.nitroAds.queue.push(['createAd', args, resolve]); });
        },
        addUserToken: function () { window.nitroAds.queue.push(['addUserToken', arguments]); },
        queue: []
    };
    var script = document.createElement('script');
    script.async = true;
    script.setAttribute('data-cfasync', 'false');
    if (config.demo === true) script.setAttribute('data-demo', 'true');   // NitroPay's placeholders instead of real ads (testing)
    script.src = 'https://s.nitropay.com/ads-' + siteId + '.js';
    script.addEventListener('error', collapse);
    var loadTimer = setTimeout(function () { if (!window.nitroAds || !window.nitroAds.loaded) collapse(); }, 15000);
    document.head.appendChild(script);

    // NitroPay's ad-block verdict is {signals: [...]} (only on sites they turned detection on for); anything else isn't one
    function adBlockSeen(verdict) {
        return Boolean(verdict && typeof verdict === 'object' && Array.isArray(verdict.signals) && verdict.signals.length > 0);
    }
    document.addEventListener('nitroAds.loaded', function () {
        clearTimeout(loadTimer);
        if (window.nitroAds && adBlockSeen(window.nitroAds.adBlock)) return collapse();
        watchConsent();
        if (window.__uspapi) window.__uspapi('addLink', 1);
    });
    document.addEventListener('nitroAds.adBlock', function (event) {
        if (adBlockSeen(event && event.detail) || (window.nitroAds && adBlockSeen(window.nitroAds.adBlock))) collapse();
    });
    // The signal NitroPay says to rely on: each placement's first result. All of them "blocked": collapse.
    var firstResult = {};
    document.addEventListener('nitroAds.adResult', function (event) {
        var d = event && event.detail;
        if (!d || typeof d.id !== 'string' || typeof d.status !== 'string' || firstResult[d.id]) return;
        if (d.id !== ids.right && d.id !== ids.left && d.id !== ids.anchor) return;
        firstResult[d.id] = d.status;
        var made = Object.keys(live);
        if (!made.length || !made.every(function (id) { return firstResult[id]; })) return;
        var counted = made.filter(function (id) { return firstResult[id] !== 'skipped'; });
        if (counted.length && counted.every(function (id) { return firstResult[id] === 'blocked'; })) collapse();
    });

    // NitroPay's consent window is a TCF CMP: __tcfapi exists only where it asks (EEA, UK, Switzerland)
    function watchConsent() {
        if (typeof window.__tcfapi !== 'function') return setCmp('none');
        setCmp('present');
        var check = function () {
            if (!api.gaInCmp) return;    // no custom consent for Google Analytics set up: the launcher's banner decides
            try {
                window.__tcfapi('hasCustomConsent', 2, function (granted) {
                    api.gaChoice = granted === true;
                    emit('xl-ads-consent', { granted: api.gaChoice });
                }, gaConsentId);
            } catch (e) { /* no answer: Google Analytics stays as it is */ }
        };
        try {
            // tcloaded: a choice made on an earlier visit; useractioncomplete: just made. Not before the visitor answers.
            window.__tcfapi('addEventListener', 2, function (data, ok) {
                if (ok && data && (data.eventStatus === 'tcloaded' || data.eventStatus === 'useractioncomplete')) check();
            });
        } catch (e) { /* see above */ }
    }

    // The bottom anchor's real height, so the launcher's Play bar moves up above it (0 when it's closed or gone)
    var anchorSeen = null;
    var sizer = 'ResizeObserver' in window ? new ResizeObserver(function () { syncBottom(); }) : null;
    function syncBottom() {
        if (!document.body) return;
        var el = document.getElementById(ids.anchor);
        if (el && el !== anchorSeen && sizer) {
            if (anchorSeen) sizer.unobserve(anchorSeen);
            anchorSeen = el;
            sizer.observe(el);
        }
        var h = el && !api.blocked && !document.body.classList.contains('is-playing') ? Math.round(el.getBoundingClientRect().height) : 0;
        if (h > 0 && h < 300) root.style.setProperty('--xl-ad-bottom', h + 'px');
        else root.style.removeProperty('--xl-ad-bottom');
    }
    document.addEventListener('nitroAds.rendered', syncBottom);
    document.addEventListener('nitroAds.anchorVisibility', function () { setTimeout(syncBottom, 50); });

    function playing() {
        return document.body.classList.contains('is-playing');
    }
    function createAll() {
        if (api.blocked || playing()) return;
        placements.forEach(function (p) {
            if (live[p[0]]) return;
            live[p[0]] = true;
            var options = {};
            Object.keys(common).forEach(function (k) { options[k] = common[k]; });
            Object.keys(p[1]).forEach(function (k) { options[k] = p[1][k]; });
            window.nitroAds.createAd(p[0], options).then(function (ad) {
                if (live[p[0]] === true && ad) live[p[0]] = ad;
                syncBottom();
            });
        });
    }
    // Completely removed, not just hidden, as NitroPay asks for single-page apps
    function removeAll() {
        live = {};
        firstResult = {};
        if (!document.body) return;
        document.querySelectorAll('.xl-ad, [id^="xl-ad-"]').forEach(function (el) { el.remove(); });
        syncBottom();
    }
    // A new launcher screen (js/index.js "xl-view"): fresh ads, at most every 30 s (onNavigateMin)
    document.addEventListener('xl-view', function () {
        Object.keys(live).forEach(function (id) {
            var ad = live[id];
            if (ad && typeof ad.onNavigate === 'function') ad.onNavigate();
        });
        if (window.__uspapi) window.__uspapi('addLink', 1);
    });

    function start() {
        // A game opening or closing (js/index.js sets body.is-playing): ads go, and come back afterwards
        new MutationObserver(function () {
            if (playing()) removeAll();
            else createAll();
        }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
        createAll();
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
    else start();
})();
