// The Legal page's parts that depend on config.js and clients.json: the contact for takedowns and privacy
// (LEGAL_CONTACT), the ads paragraphs (only once ads are on), the "ad choices" buttons, and the list of every game
// with its author, source and licence. Loaded after js/index.js; DOM only.
(function () {
    'use strict';
    // Emails written into index.html in two parts (data-mail, data-mail-host), so the page's source has no address for
    // spam scrapers (SEO audit, 2026-12-13); joined here into normal links before anything below reads them
    document.querySelectorAll('a[data-mail][data-mail-host]').forEach(function (a) {
        var user = a.getAttribute('data-mail'), host = a.getAttribute('data-mail-host');
        if (!/^[a-z0-9._+-]{1,64}$/i.test(user) || !/^[a-z0-9.-]{1,120}\.[a-z]{2,}$/i.test(host)) return;
        a.href = 'mailto:' + user + '@' + host;
        a.textContent = user + '@' + host;
    });
    var config = window.XL_CONFIG || {};
    var ads = window.XL_ADS || { on: false };
    var EMAIL_RX = /^[^\s@<>"?&,;%#\/:]+@[^\s@<>"?&,;%#\/:]+\.[^\s@<>"?&,;%#\/:]+$/;
    var BAD_RX = /[\u0000-\u001f\u007f-\u009f\u00ad\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff]/;

    // An https:// address with no user name or password in it, else null
    function httpsLink(value) {
        if (typeof value !== 'string' || value.length > 300 || BAD_RX.test(value) || /\s/.test(value)) return null;
        try {
            var url = new URL(value);
            return url.protocol === 'https:' && !url.username && !url.password && url.hostname.indexOf('.') > 0 ? url.href : null;
        } catch (e) {
            return null;
        }
    }
    function link(href, text) {
        var a = document.createElement('a');
        a.href = href;
        a.textContent = text;
        if (!/^mailto:/.test(href)) {
            a.target = '_blank';
            a.rel = 'noopener noreferrer';
        }
        return a;
    }
    function pageButton(page, text) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'inlineLink';
        b.textContent = text;
        b.addEventListener('click', function () {
            var tab = document.querySelector('[data-page="' + page + '"]');   // js/index.js listens on these
            if (tab) tab.click();
        });
        return b;
    }

    // Contact: the configured email or link; without one, the emails of the people on the Credits page. Never a chat
    // link (Discord): that isn't an accepted way to reach us about rights or data.
    function emailOf(value) {
        var v = String(value || '').trim();
        return EMAIL_RX.test(v) && v.length <= 120 ? v : '';
    }
    var contact = String(config.LEGAL_CONTACT || '').trim();
    var email = emailOf(contact);
    var web = email ? null : httpsLink(contact);
    var creditEmails = [];
    document.querySelectorAll('#creditsPanel a.creditEmail[href^="mailto:"]').forEach(function (a) {
        var e = emailOf(a.getAttribute('href').slice(7));
        if (e && creditEmails.indexOf(e) < 0) creditEmails.push(e);
    });
    // Copyright notices: COPYRIGHT_CONTACT (an email or https link) when set, else the same contact as everything else
    var copyright = String(config.COPYRIGHT_CONTACT || '').trim();
    var copyrightEmail = emailOf(copyright);
    var copyrightWeb = copyrightEmail ? null : httpsLink(copyright);
    document.querySelectorAll('[data-copyright-contact]').forEach(function (slot) {
        if (copyrightEmail) return slot.replaceChildren(link('mailto:' + copyrightEmail, copyrightEmail));
        if (copyrightWeb) return slot.replaceChildren(link(copyrightWeb, new URL(copyrightWeb).hostname));
        slot.setAttribute('data-legal-contact', '');
    });
    document.querySelectorAll('[data-legal-contact]').forEach(function (slot) {
        if (email) return slot.replaceChildren(link('mailto:' + email, email));
        if (web) return slot.replaceChildren(link(web, new URL(web).hostname));
        // On the Legal page in English; anywhere else (the testers' notice) in the page's language (js/index.js say())
        var word = function (key, english) { return !slot.closest('#legal') && typeof say === 'function' ? say(key, english) : english; };
        // A sentence with {credits} in it: the text around it, and the Credits page button in its place
        var around = function (text) {
            var at = text.indexOf('{credits}');
            return [document.createTextNode(text.slice(0, at)), pageButton('credits', word('nav.credits', 'Credits')), document.createTextNode(text.slice(at + 9))];
        };
        var parts = [];
        creditEmails.forEach(function (e, i) {
            if (i) parts.push(document.createTextNode(i === creditEmails.length - 1 ? word('contact.or', ' or ') : ', '));
            parts.push(link('mailto:' + e, e));
        });
        if (parts.length) parts.push.apply(parts, around(word('contact.see', ' (see the {credits} page)')));
        else parts.push.apply(parts, around(word('contact.anyone', 'one of the people with an email on the {credits} page')));
        slot.replaceChildren.apply(slot, parts);
    });

    // Google Fonts: only said while the page really loads a font from there
    var googleFonts = Boolean(document.querySelector('link[rel="stylesheet"][href^="https://fonts.googleapis.com/"]'));
    document.querySelectorAll('[data-google-fonts]').forEach(function (el) { el.hidden = !googleFonts; });

    // Ads paragraphs and "ad choices": only once ads are on. The choices button only where NitroPay's window asks.
    document.querySelectorAll('[data-ads]').forEach(function (el) {
        el.hidden = (el.dataset.ads === 'on') !== Boolean(ads.on);
    });
    // "We ask for non-personalised ads": only while config.js ADS.personalised is false (js/ads.js then asks Google's
    // ad system; NitroPay's other bidders have no such switch, and the text says so)
    var adsConfig = config.ADS || {};
    document.querySelectorAll('[data-ads-np]').forEach(function (el) {
        el.hidden = !(ads.on && adsConfig.personalised !== true);
    });
    // "That window also covers Google Analytics": only once the "ga" custom consent is set up in NitroPay's dashboard
    // (config.js ADS.gaConsentInCmp and its numeric ADS.gaConsentId; js/ads.js works out gaInCmp)
    document.querySelectorAll('[data-ga-cmp]').forEach(function (el) {
        el.hidden = !(ads.on && ads.gaInCmp === true);
    });
    function syncChoices() {
        var present = ads.on && ads.cmp === 'present';
        document.querySelectorAll('[data-ad-choices]').forEach(function (el) { el.hidden = !present; });
    }
    document.querySelectorAll('[data-ad-choices] button, button[data-ad-choices]').forEach(function (b) {
        b.addEventListener('click', function () { ads.showChoices(); });
    });
    syncChoices();
    document.addEventListener('xl-ads-cmp', syncChoices);

    // The US opt-out link: NitroPay fills [data-ccpa-link] (js/ads.js asks it to) only where it applies, independent
    // of the consent window above, so its Settings row shows on its own once the link is there
    document.querySelectorAll('[data-ccpa-row]').forEach(function (row) {
        var spot = row.querySelector('[data-ccpa-link]');
        if (!spot || !ads.on) return;
        var sync = function () { row.hidden = !spot.firstElementChild && !spot.textContent.trim(); };
        new MutationObserver(sync).observe(spot, { childList: true, subtree: true, characterData: true });
        sync();
    });

    // Every game we host: name, version, who made it, licence and where its source is. From clients.json (js/index.js
    // sends "xl-clients"); "none" means the source has no licence file. Who made it is clients.json credits.made_by,
    // only set when confirmed: otherwise it says so, never a guess (and never the old author field, which may be a
    // re-uploader).
    var LICENCE_NOTE = { none: 'none stated', unknown: 'unknown' };
    function creditOf(c, key) {
        var v = c.credits && typeof c.credits === 'object' ? c.credits[key] : null;
        return typeof v === 'string' && v.trim() && !BAD_RX.test(v) && !/[<>]/.test(v) ? v.trim().slice(0, 160) : '';
    }
    function renderSources(list) {
        var box = document.getElementById('legalSources');
        if (!box) return;
        var rows = list.filter(function (c) { return c && typeof c.id === 'string'; }).map(function (c) {
            var name = String(c.name || c.id).slice(0, 80);
            var mc = typeof c.mc === 'string' ? c.mc.slice(0, 20) : '';
            var licence = typeof c.licence === 'string' && c.licence.trim() && !BAD_RX.test(c.licence) ? c.licence.trim().slice(0, 60) : 'unknown';
            return { name: name, mc: mc, made: creditOf(c, 'made_by'), kept: creditOf(c, 'maintained_by'), licence: licence,
                     note: creditOf(c, 'licence_note'), source: httpsLink(c.source_url) };
        }).sort(function (a, b) { return a.name.localeCompare(b.name); });
        if (!rows.length) return;
        var ul = document.createElement('ul');
        ul.className = 'legalSourceList';
        rows.forEach(function (r) {
            var li = document.createElement('li');
            var title = document.createElement('strong');
            title.textContent = r.name + (r.mc ? ' (' + r.mc + ')' : '');
            li.append(title, document.createTextNode('. Made by: ' + (r.made || 'not confirmed') + '. Maintained by: ' + (r.kept || 'not confirmed') +
                '. Licence: ' + (LICENCE_NOTE[r.licence] || r.licence) + '.' + (r.note ? ' ' + r.note : '')));
            if (r.source) li.append(document.createTextNode(' '), link(r.source, 'Source'));
            ul.appendChild(li);
        });
        box.replaceChildren(ul);
        box.hidden = false;
    }
    document.addEventListener('xl-clients', function (event) {
        if (event.detail && Array.isArray(event.detail.clients)) renderSources(event.detail.clients);
    });
    if (Array.isArray(window.XL_CLIENTS)) renderSources(window.XL_CLIENTS);
})();
