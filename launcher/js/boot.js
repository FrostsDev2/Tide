// Runs in <head>, before the page draws: takes a #xl= profile out of the address bar at once (index.js still gets it, for a ?play= link), so nothing that loads later sees it.
(function () {
    window.XL_START_HASH = '';
    if (/^#xl=/.test(location.hash)) {
        window.XL_START_HASH = location.hash;
        try {
            history.replaceState(null, '', location.pathname + location.search);
        } catch (e) { /* the address keeps it; GA4 never sends fragments anyway */ }
    }
})();
