// ---- Tips (both sites; Development first, then Stable on 2026-12-16 ("push the tip system (and discord notif) to stable"); Preston, 2026-12-15: "since we have two tips make a tip system ... autodismiss set them
// both to 60 seconds and figure out the do not show again and X to dismiss", then "make the tips stack if its set to, like
// discord stacks on top of the appearance tip and they move around according to dismissal").
//
// How it works:
//   - Tips are cards in the bottom-right corner, in the order of TIPS below (Appearance at the bottom, Discord above it).
//   - A tip with stack: true shows on top of the ones already up, a moment after the one below it. A tip without it waits
//     until no tip is showing. When a card closes, the ones above it slide down into its place.
//   - Every page load shows every tip that's still on, until the player presses "Don't show again" on it.
//   - X: closed for this page load only, nothing is remembered, so it comes back next time. Esc closes the top card.
//   - Each card closes by itself after 60 seconds, like X. Its clock stops while the pointer is over it, while something
//     in it has focus, while the tab is hidden or a game is open, and goes on from where it was.
//   - "Don't show again": remembered with the other closed notices (noticesDismissed), so never again in this browser.
//     The tester tools' "Tips" Reset brings them all back.
//   - Never over the first-visit welcome window or a game.
//   - Development site: the admin panel's notifications join the stack too (js/index.js addNoticeCard, NOTICES_IN_TIPS),
//     always at the bottom, below the tips. They keep their own rules: their auto-dismiss time (or none), an X only when
//     players may close them, and they stay over a running game. Tips that don't stack only wait for other tips, not them.
const TIPS_ON = true;
const TIP_AUTO_MS = 60000;      // auto-dismiss, every tip
const TIP_GAP_MS = 1500;        // before the next tip shows (a new one, or one that waited for the others to close)
const TIP_SPACE_PX = 12;        // between stacked cards
const TIP_ROOM = 0.45;          // a tip only joins while the stack's top is lower than this share of the window
const TIPS = [];
const tipsClosedNow = new Set();     // closed with X or by the clock: back on the next page load
const tipsShown = [];                // in the order they came: { id, el, left, since, timer, notice?, closable?, onClose? }
let tipsTimer = 0;

function tipEl(id) {
    const tip = TIPS.find((t) => t.id === id);
    return tip ? document.getElementById(tip.el) : null;
}
function tipNeverAgain(id) {
    return noticesGone.has(id) || Object.prototype.hasOwnProperty.call(dismissedNotices(), id);
}
// While a game is open only notifications stay up
function tipVisible(tip) {
    return !tip.el.hidden && (tip.notice || !document.body.classList.contains('is-playing'));
}
function tipsBlocked() {
    return document.getElementById('profilePopover').classList.contains('is-welcome') || document.body.classList.contains('is-playing');
}
// Each card sits above the ones below it; a change in height or a closed card moves the rest (a CSS transition)
// Notifications at the bottom, tips above them
function tipsLayout() {
    if (!tipsShown.length) return;
    let bottom = 6 * parseFloat(getComputedStyle(document.documentElement).fontSize);
    const order = [...tipsShown.filter((t) => t.notice), ...tipsShown.filter((t) => !t.notice)].filter(tipVisible);
    for (const tip of order) {
        // a tip pushed off the top (a notification came in under it) steps out without a close, and comes back when there's room
        if (!tip.notice && bottom + tip.el.offsetHeight > window.innerHeight - 8) {
            clearTimeout(tip.timer);
            tip.el.hidden = true;
            tipsShown.splice(tipsShown.indexOf(tip), 1);
            continue;
        }
        tip.el.style.bottom = bottom + 'px';
        bottom += tip.el.offsetHeight + TIP_SPACE_PX;
    }
}
// Room for one more tip: the stack still ends below TIP_ROOM of the window
function tipsRoom() {
    const tops = tipsShown.filter(tipVisible).map((t) => t.el.getBoundingClientRect().top);
    return !tops.length || Math.min(...tops) > window.innerHeight * TIP_ROOM;
}
// The clock only runs while the card can be read and isn't being used
function tipPaused(tip) {
    return document.visibilityState !== 'visible' || (!tip.notice && document.body.classList.contains('is-playing')) ||
        tip.el.matches(':hover') || tip.el.contains(document.activeElement);
}
function tipClock(tip) {
    clearTimeout(tip.timer);
    if (tip.since) tip.left -= Date.now() - tip.since;
    tip.since = 0;
    if (tip.left <= 0) return tipClose('auto', tip.id);
    if (tip.left === Infinity) return;      // a notification with no auto-dismiss
    const bar = tip.el.querySelector('.tipTimer, .siteNoticeTimer');
    if (tipPaused(tip)) {
        if (bar) bar.style.animationPlayState = 'paused';
        return;
    }
    if (bar) bar.style.animationPlayState = 'running';
    tip.since = Date.now();
    tip.timer = setTimeout(() => tipClock(tip), tip.left);
}
function tipsClock() {
    for (const tip of [...tipsShown]) tipClock(tip);
}
function tipShow(id) {
    const el = tipEl(id);
    if (!el) return;
    if (id === 'tip-appearance' && typeof lookTipPrepare === 'function') lookTipPrepare();
    let bar = el.querySelector('.tipTimer');
    if (!bar) {
        bar = document.createElement('span');
        bar.className = 'tipTimer';
        bar.setAttribute('aria-hidden', 'true');
        el.appendChild(bar);
    }
    bar.style.animation = 'none';
    void bar.offsetWidth;      // restart the bar
    bar.style.animation = '';
    bar.style.animationDuration = TIP_AUTO_MS + 'ms';
    el.classList.add('tipCard');
    el.style.transition = 'none';      // a new card starts in its place; only moves after that slide
    el.hidden = false;
    const tip = { id, el, left: TIP_AUTO_MS, since: 0, timer: 0 };
    tipsShown.push(tip);
    tipsLayout();
    void el.offsetWidth;
    el.style.transition = '';
    tipClock(tip);
    gaEvent('tip', { tip_id: id, action: 'shown' });
}
// A notification from js/index.js: in the stack at once, below the tips
function tipsAttach(item) {
    if (tipsShown.some((t) => t.id === item.id)) return;
    const tip = { id: item.id, el: item.el, left: item.ms > 0 ? item.ms : Infinity, since: 0, timer: 0, notice: true,
                  closable: item.closable, onClose: item.onClose };
    item.el.style.transition = 'none';
    item.el.hidden = false;
    tipsShown.push(tip);
    for (const type of ['pointerenter', 'pointerleave', 'focusin', 'focusout']) item.el.addEventListener(type, () => setTimeout(tipsClock));
    if (typeof ResizeObserver === 'function') new ResizeObserver(tipsLayout).observe(item.el);
    tipsLayout();
    void item.el.offsetWidth;
    item.el.style.transition = '';
    tipClock(tip);
}
// Taken away without a close (site.json changed): no close is recorded
function tipsDetach(id) {
    const tip = tipsShown.find((t) => t.id === id);
    if (!tip) return;
    clearTimeout(tip.timer);
    tipsShown.splice(tipsShown.indexOf(tip), 1);
    tipsLayout();
}
// The next tip that's still on: on top of what's up if it stacks, or once no other tip is up (notifications don't count)
function tipsNext() {
    clearTimeout(tipsTimer);
    if (!TIPS_ON || tipsBlocked()) return;      // the welcome window and the game's end call tipsSoon again
    const next = TIPS.find((t) => tipEl(t.id) && !tipsClosedNow.has(t.id) && !tipNeverAgain(t.id) && !tipsShown.some((s) => s.id === t.id));
    if (!next || (tipsShown.some((s) => !s.notice) && !next.stack) || !tipsRoom()) return;      // a close calls tipsSoon again
    tipShow(next.id);
    tipsSoon();      // a stacking tip after it
}
function tipsSoon(ms) {
    clearTimeout(tipsTimer);
    tipsTimer = setTimeout(tipsNext, ms === undefined ? TIP_GAP_MS : ms);
}
// how: 'x' (X, Esc), 'auto' (60 seconds), 'never' (Don't show again); id: which card (the top one when left out)
function tipClose(how, id) {
    const tip = id ? tipsShown.find((t) => t.id === id) : [...tipsShown].reverse().find((t) => tipVisible(t) && (!t.notice || t.closable));
    if (!tip) return;
    clearTimeout(tip.timer);
    tip.el.hidden = true;
    tipsShown.splice(tipsShown.indexOf(tip), 1);
    if (tip.onClose) tip.onClose(how);      // a notification: js/index.js remembers it its own way
    else {
        if (how === 'never') rememberNotice(tip.id);
        else tipsClosedNow.add(tip.id);
        gaEvent('tip', { tip_id: tip.id, action: how });
    }
    tipsLayout();
    tipsSoon();
}

if (TIPS_ON) {
    // "Don't show again" on the Appearance tip (its "No thanks" on main)
    const lookNever = document.getElementById('lookTipDismiss');
    if (lookNever) {
        lookNever.dataset.i18n = 'tip.never';
        lookNever.textContent = say('tip.never', "Don't show again");
    }
    for (const t of TIPS) {
        const el = tipEl(t.id);
        if (!el) continue;
        for (const type of ['pointerenter', 'pointerleave', 'focusin', 'focusout']) el.addEventListener(type, () => setTimeout(tipsClock));
        // a card that grows or shrinks (the Classic note, another language) moves the ones above it
        if (typeof ResizeObserver === 'function') new ResizeObserver(tipsLayout).observe(el);
    }
    window.addEventListener('resize', tipsLayout);
    document.addEventListener('visibilitychange', tipsClock);
    document.addEventListener('keydown', (event) => { if (event.key === 'Escape' && tipsShown.length && !document.body.classList.contains('is-playing')) tipClose('x'); });      // Esc in a game is the game's
    // a game opening or closing: the clocks stop, and tips that waited show once the game is gone
    new MutationObserver(() => { tipsLayout(); tipsClock(); tipsSoon(); }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    tipsSoon();
}
