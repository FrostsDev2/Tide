/*!
 * EaglerList portal mode for the Eaglercraft Launcher (from EaglerList's kit v2, 2026-12-16, changed for us)
 *
 * EaglerList shows the launcher inside its Play page (https://eaglerlist.net/play?portal=1), in a frame whose address is
 * <this launcher>/?embed=eaglerlist. This file only works out whether the page is in that frame. When it is, it marks the
 * page (html.xl-embed, window.XL_EMBED = 'eaglerlist'), tells js/index.js (a "xl-embed" event on document, for when that
 * is only known later, from EaglerList's hello message) and answers EaglerList's page.
 *
 * Our change from their kit (Preston, 2026-12-16: "treat it like a mirror except instead of it saying Mirror at the top say
 * EaglerList"): nothing is hidden and no page is locked. The launcher stays whole; js/index.js shows an "EaglerList" tag
 * where a mirror shows "Mirror", and anything the frame can't do (new tabs, other sites, the play host's own pages) says
 * so instead of doing nothing. See "EaglerList's portal" in js/index.js.
 *
 * Loaded in <head>, before the other scripts, so the mark is there before js/index.js runs. Anywhere else (a normal visit,
 * or a frame on any other site) it does nothing at all.
 */
(function () {
    'use strict';

    var PARTNER = 'https://eaglerlist.net';   // the only site that turns portal mode on
    var FLAG = 'xl-embed-eaglerlist';         // sessionStorage: this frame was confirmed once, so a reload keeps it

    var framed;
    try { framed = window.self !== window.top; } catch (error) { framed = true; }
    if (!framed) return;

    // Who is the top page? Chromium and Safari say it (location.ancestorOrigins). Firefox doesn't: there the address flag
    // with EaglerList as the referrer, or EaglerList's hello message (below), decides.
    var ancestors = window.location.ancestorOrigins;
    var topOrigin = ancestors && ancestors.length ? ancestors[ancestors.length - 1] : '';
    if (topOrigin && topOrigin !== PARTNER) return;              // framed by another site: the normal launcher

    var referrerOrigin = '';
    try { referrerOrigin = document.referrer ? new URL(document.referrer).origin : ''; } catch (error) { /* none */ }
    var asked = /[?&]embed=eaglerlist(?:&|$)/.test(window.location.search);
    var remembered = false;
    try { remembered = window.sessionStorage.getItem(FLAG) === '1'; } catch (error) { /* storage blocked */ }

    var active = false;

    function turnOn() {
        if (active) return;
        active = true;
        try { window.sessionStorage.setItem(FLAG, '1'); } catch (error) { /* this load only */ }
        window.XL_EMBED = 'eaglerlist';
        document.documentElement.classList.add('xl-embed');
        try { document.dispatchEvent(new Event('xl-embed')); } catch (error) { /* js/index.js reads XL_EMBED itself */ }
        tellPartner('ready');
    }

    // EaglerList listens for this, so its Play page knows the portal mode is on. Nothing personal is sent.
    function tellPartner(state) {
        try { window.parent.postMessage({ type: 'xl-embed', state: state, v: 1 }, PARTNER); } catch (error) { /* not framed by it */ }
    }

    // EaglerList's Play page says hello each time the frame loads: the way Firefox learns who framed it.
    window.addEventListener('message', function (event) {
        if (event.origin !== PARTNER || event.source !== window.parent) return;
        var data = event.data;
        if (data && typeof data === 'object' && data.type === 'eaglerlist:portal') turnOn();
    });

    if (topOrigin === PARTNER || remembered || (asked && referrerOrigin === PARTNER)) turnOn();
})();
