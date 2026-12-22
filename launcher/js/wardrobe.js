// ---- The skin wardrobe (Preston 2026-12-06): skins kept in this browser to put on a profile in one click. Uploaded PNGs,
// skins looked up by Java name, the last few a profile used, and the built-in presets, each shown front and back (both
// layers, classic or slim arms). Loaded after js/index.js and js/look.js and uses their helpers (storage, say, sayN,
// showDialog, profile, readSkin, convertLegacySkin, profileUseSkin, javaSkinFetch, wardrobeAdd, wardrobeClean…).
// Stored only here: xl-wardrobe (look.js look-rules says what it holds). Nothing is uploaded; a Java name lookup asks
// playerdb.co and mc-heads.net, as "Use the skin from this Java account" does. No gallery, no sharing.

const WARDROBE_KEY = 'xl-wardrobe';
function wardrobeRead() {
    try { return wardrobeClean(JSON.parse(storage.getItem(WARDROBE_KEY)), lookNewId); } catch (error) { return { v: 1, list: [] }; }
}
function wardrobeStore(wardrobe) {
    try {
        if (wardrobe.list.length) storage.setItem(WARDROBE_KEY, JSON.stringify(wardrobe));
        else storage.removeItem(WARDROBE_KEY);
        return true;
    } catch (error) {
        showToast(say('wardrobe.cantSave', "Couldn't save the wardrobe in this browser. Delete a few skins and try again."));
        return false;
    }
}

// A skin's 64x64 A,R,G,B pixels (index.js readSkin) as a canvas, and as a PNG data: URL for the wardrobe
function wardrobeArgbCanvas(argb) {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const image = ctx.createImageData(64, 64);
    const bytes = atob(argb);
    for (let i = 0; i < 64 * 64; i++) {
        image.data[i * 4] = bytes.charCodeAt(i * 4 + 1);
        image.data[i * 4 + 1] = bytes.charCodeAt(i * 4 + 2);
        image.data[i * 4 + 2] = bytes.charCodeAt(i * 4 + 3);
        image.data[i * 4 + 3] = bytes.charCodeAt(i * 4);
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
}
const wardrobePng = (argb) => wardrobeArgbCanvas(argb).toDataURL('image/png');

// A kept PNG read back: {canvas (64x64), argb, face}, once per PNG
const wardrobeDecoded = new Map();
function wardrobeDecode(png) {
    if (!wardrobeDecoded.has(png)) {
        wardrobeDecoded.set(png, fetch(png).then((response) => response.blob()).then(readSkin).then((skin) => ({ ...skin, canvas: wardrobeArgbCanvas(skin.argb) })));
    }
    return wardrobeDecoded.get(png);
}

// Front and back, side by side, as the skin layout (64x64) maps them: head, body, arms (4 wide, or 3 when slim) and legs,
// then the second layer over each. A frame is 16x32 skin pixels; the canvas is 40x36 at `scale`.
const WARDROBE_VIEW = { w: 40, h: 36 };
// [base x, y, overlay x, y, width, height, x, y in the frame] per part; a = arm width
function wardrobeParts(a) {
    return {
        front: [[8, 8, 40, 8, 8, 8, 4, 0], [20, 20, 20, 36, 8, 12, 4, 8], [44, 20, 44, 36, a, 12, 4 - a, 8], [36, 52, 52, 52, a, 12, 12, 8],
            [4, 20, 4, 36, 4, 12, 4, 20], [20, 52, 4, 52, 4, 12, 8, 20]],
        back: [[24, 8, 56, 8, 8, 8, 4, 0], [32, 20, 32, 36, 8, 12, 4, 8], [40 + a, 52, 56 + a, 52, a, 12, 4 - a, 8], [48 + a, 20, 48 + a, 36, a, 12, 12, 8],
            [28, 52, 12, 52, 4, 12, 4, 20], [12, 20, 12, 36, 4, 12, 8, 20]]
    };
}
function wardrobeDraw(target, source, model, scale = 4) {
    target.width = WARDROBE_VIEW.w * scale;
    target.height = WARDROBE_VIEW.h * scale;
    const ctx = target.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, target.width, target.height);
    const parts = wardrobeParts(model === 1 ? 3 : 4);
    [['front', 2], ['back', 22]].forEach(([side, left]) => {
        [0, 2].forEach((layer) => parts[side].forEach((p) => {
            ctx.drawImage(source, p[layer], p[layer + 1], p[4], p[5], (left + p[6]) * scale, (2 + p[7]) * scale, p[4] * scale, p[5] * scale);
        }));
    });
}

// A skin a profile just started using (uploaded in the editor, or the Java account's): kept with the recently used ones
function wardrobeNoteSkin(skin, name, src) {
    if (!skin || typeof skin.argb !== 'string') return;
    let png;
    try { png = wardrobePng(skin.argb); } catch (error) { return; }
    const result = wardrobeAdd(wardrobeRead(), { name: wardrobeName(name), png, model: skin.model, src, saved: false }, lookNewId(), Date.now());
    if (result.ok && wardrobeStore(result.wardrobe)) wardrobeRender();
}
window.XL_WARDROBE = { note: wardrobeNoteSkin, open: () => wardrobeOpen() };

// ---- The window
let wardrobeBody = null;        // the open wardrobe's contents, or null
let wardrobeConfirm = '';       // the id whose Delete was pressed once
let wardrobeConfirmTimer;
let wardrobeRenaming = '';      // the id being renamed
const wardrobeEl = (tag, className, text) => {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
};
const wardrobeButton = (text, className, focusKey, onClick, label) => {
    const button = wardrobeEl('button', className, text);
    button.type = 'button';
    button.dataset.wfocus = focusKey;
    if (label) button.setAttribute('aria-label', label);
    button.addEventListener('click', onClick);
    return button;
};
function wardrobeStatus(text, error) {
    const status = wardrobeBody && wardrobeBody.querySelector('.wardrobeStatus');
    if (!status) return;
    status.textContent = text;
    status.classList.toggle('is-error', Boolean(error));
}
const wardrobeShownName = (item) => item.name || say('wardrobe.unnamed', 'Unnamed skin');
const wardrobeSrcText = (src) => (src === 'java' ? say('wardrobe.fromJava', 'Java account') : src === 'profile' ? say('wardrobe.fromProfile', 'From a profile') : say('wardrobe.uploaded', 'Uploaded'));
const wardrobeModelText = (model) => (model === 1 ? say('profile.slim', 'Slim') : say('profile.classic', 'Classic'));
function wardrobeChange(fn) {
    const wardrobe = wardrobeRead();
    if (fn(wardrobe) === false) return false;
    if (!wardrobeStore(wardrobe)) return false;
    wardrobeRender();
    return true;
}
// Whether the profile being edited wears this skin now (index.js javaSkin: the Java account's skin comes first)
function wardrobeInUse(decoded) {
    return Boolean(decoded && !javaSkin() && profile.skin === 'custom' && profile.custom && profile.custom.argb === decoded.argb);
}

async function wardrobeUse(item) {
    let decoded;
    try { decoded = await wardrobeDecode(item.png); } catch (error) { wardrobeStatus(error.message, true); return; }
    profileUseSkin({ argb: decoded.argb, face: decoded.face, model: item.model });
    wardrobeChange((wardrobe) => { wardrobe.list.forEach((x) => { if (x.id === item.id) x.t = Date.now(); }); });
    wardrobeStatus(say('wardrobe.using', '{name} now wears {skin}.', { name: profile.name || say('home.newProfile', 'New profile'), skin: wardrobeShownName(item) }));
}

function wardrobeItemRow(item) {
    const row = wardrobeEl('li', 'wardrobeItem');
    row.dataset.id = item.id;
    const name = wardrobeShownName(item);
    const preview = wardrobeEl('canvas', 'wardrobePreview pixelated');
    preview.setAttribute('role', 'img');
    preview.setAttribute('aria-label', say('wardrobe.previewOf', 'Front and back of {name}', { name }));
    preview.width = WARDROBE_VIEW.w * 4;
    preview.height = WARDROBE_VIEW.h * 4;
    const info = wardrobeEl('div', 'wardrobeInfo');
    if (wardrobeRenaming === item.id) {
        const input = wardrobeEl('input', 'wardrobeRename');
        input.type = 'text';
        input.maxLength = 32;
        input.value = item.name;
        input.dataset.wfocus = item.id + ':rename';
        input.setAttribute('aria-label', say('wardrobe.renameLabel', 'New name for {name}', { name }));
        const done = (keep) => {
            if (wardrobeRenaming !== item.id) return;
            wardrobeRenaming = '';
            if (keep) wardrobeChange((wardrobe) => { wardrobe.list.forEach((x) => { if (x.id === item.id) x.name = wardrobeName(input.value); }); });
            else wardrobeRender();
            const back = wardrobeBody && wardrobeBody.querySelector(`[data-wfocus="${item.id}:rename"]`);
            if (back) back.focus();
        };
        input.addEventListener('keydown', (event) => {
            if (event.key === 'Enter') { event.preventDefault(); done(true); }
            if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); done(false); }
        });
        input.addEventListener('blur', () => done(true));
        info.append(input);
    } else {
        info.append(wardrobeEl('strong', 'wardrobeName', name));
    }
    const meta = wardrobeEl('span', 'settingHint', [wardrobeModelText(item.model), wardrobeSrcText(item.src)].join(' · '));
    const using = wardrobeEl('span', 'wardrobeUsing', say('wardrobe.inUse', 'On this profile'));
    using.hidden = true;
    info.append(meta, using);

    const actions = wardrobeEl('div', 'wardrobeActions');
    const use = wardrobeButton(say('wardrobe.use', 'Use'), 'smallPlayButton wardrobeUse', item.id + ':use', () => wardrobeUse(item),
        say('wardrobe.useLabel', 'Use {name} on this profile', { name }));
    actions.append(use);
    if (!item.saved) {
        actions.append(wardrobeButton(say('wardrobe.keep', 'Keep'), 'textButton', item.id + ':keep', () => {
            const result = wardrobeAdd(wardrobeRead(), { ...item, saved: true }, item.id, Date.now());
            if (!result.ok) { wardrobeStatus(say('wardrobe.full', 'The wardrobe is full (24 skins). Delete one first.'), true); return; }
            if (wardrobeStore(result.wardrobe)) {
                wardrobeRender();
                wardrobeStatus(say('wardrobe.kept', '{name} is saved in the wardrobe.', { name }));
                const back = wardrobeBody.querySelector(`[data-wfocus="${item.id}:use"]`);
                if (back) back.focus();
            }
        }, say('wardrobe.keepLabel', 'Keep {name} in the wardrobe', { name })));
    }
    actions.append(wardrobeButton(say('wardrobe.rename', 'Rename'), 'textButton', item.id + ':rename', () => {
        wardrobeRenaming = item.id;
        wardrobeRender();
        const input = wardrobeBody.querySelector('.wardrobeRename');
        if (input) { input.focus(); input.select(); }
    }, say('wardrobe.renameButton', 'Rename {name}', { name })));
    const arms = wardrobeButton(say('wardrobe.armsSlim', 'Slim arms'), 'textButton wardrobeArms', item.id + ':arms', async () => {
        const model = item.model === 1 ? 0 : 1;
        let decoded = null;
        try { decoded = await wardrobeDecode(item.png); } catch (error) { /* only the wardrobe changes */ }
        // the profile wearing it changes with it
        if (wardrobeInUse(decoded)) profileUseSkin({ argb: decoded.argb, face: decoded.face, model });
        wardrobeChange((wardrobe) => { wardrobe.list.forEach((x) => { if (x.id === item.id) x.model = model; }); });
        wardrobeStatus(model === 1 ? say('wardrobe.nowSlim', '{name} has slim arms now.', { name }) : say('wardrobe.nowClassic', '{name} has classic arms now.', { name }));
    }, say('wardrobe.armsLabel', 'Slim arms for {name}', { name }));
    arms.setAttribute('aria-pressed', String(item.model === 1));
    actions.append(arms);
    const sure = wardrobeConfirm === item.id;
    actions.append(wardrobeButton(sure ? say('wardrobe.sure', 'Press again to delete') : say('setups.delete', 'Delete'), 'textButton dangerText', item.id + ':delete', () => {
        clearTimeout(wardrobeConfirmTimer);
        if (wardrobeConfirm !== item.id) {
            wardrobeConfirm = item.id;
            wardrobeRender();
            wardrobeStatus(say('wardrobe.sureText', 'Press Delete again to remove {name} from this browser.', { name }));
            wardrobeConfirmTimer = setTimeout(() => { wardrobeConfirm = ''; wardrobeRender(); }, 5000);
            return;
        }
        wardrobeConfirm = '';
        const at = [...wardrobeBody.querySelectorAll('.wardrobeItem')].findIndex((x) => x.dataset.id === item.id);
        wardrobeChange((wardrobe) => { wardrobe.list = wardrobe.list.filter((x) => x.id !== item.id); });
        wardrobeStatus(say('wardrobe.deleted', '{name} was deleted.', { name }));
        // focus goes to the skin that took its place, or the add button
        const rows = [...wardrobeBody.querySelectorAll('.wardrobeItem .wardrobeUse')];
        (rows[Math.min(at, rows.length - 1)] || wardrobeBody.querySelector('.wardrobeAddFile input')).focus();
    }, sure ? say('wardrobe.sureLabel', 'Press again to delete {name}', { name }) : say('wardrobe.deleteLabel', 'Delete {name}', { name })));
    row.append(preview, info, actions);

    wardrobeDecode(item.png).then((decoded) => {
        wardrobeDraw(preview, decoded.canvas, item.model);
        const on = wardrobeInUse(decoded);
        row.classList.toggle('is-used', on);
        using.hidden = !on;
    }).catch(() => {
        meta.textContent = say('wardrobe.broken', "This skin can't be read.");
    });
    return row;
}

// The built-in skins every client has (the Skin list's presets): their heads, as the profile shows them
function wardrobePresetRow() {
    const list = wardrobeEl('ul', 'wardrobePresets');
    [...document.querySelectorAll('#profileSkin option')].filter((o) => /^\d+$/.test(o.value)).forEach((option) => {
        const n = Number(option.value);
        const li = wardrobeEl('li');
        const button = wardrobeButton('', 'wardrobePreset', 'preset:' + n, () => {
            profileUseSkin(n);
            wardrobeRender();
            wardrobeStatus(say('wardrobe.using', '{name} now wears {skin}.', { name: profile.name || say('home.newProfile', 'New profile'), skin: option.textContent }));
        });
        button.setAttribute('aria-pressed', String(!javaSkin() && profile.skin === n));
        const head = wardrobeEl('img', 'pixelated');
        head.src = headSrc({ skin: n, javaSkin: false });
        head.alt = '';
        head.width = 32;
        head.height = 32;
        button.append(head, wardrobeEl('span', '', option.textContent));
        li.append(button);
        list.append(li);
    });
    return list;
}

function wardrobeRender() {
    if (!wardrobeBody || !wardrobeBody.isConnected) { wardrobeBody = null; return; }
    const focused = document.activeElement && wardrobeBody.contains(document.activeElement) ? document.activeElement.dataset.wfocus : '';
    const wardrobe = wardrobeRead();
    const saved = wardrobe.list.filter((x) => x.saved);
    const recent = wardrobe.list.filter((x) => !x.saved).sort((a, b) => b.t - a.t);
    const lists = wardrobeBody.querySelector('.wardrobeLists');
    const section = (id, title, items, empty) => {
        const box = wardrobeEl('section', 'wardrobeSection');
        const heading = wardrobeEl('h3', 'wardrobeHeading', title);
        heading.id = id;
        box.setAttribute('aria-labelledby', id);
        box.append(heading);
        if (items.length) {
            const list = wardrobeEl('ul', 'wardrobeList');
            list.append(...items.map(wardrobeItemRow));
            box.append(list);
        } else if (empty) {
            box.append(wardrobeEl('p', 'settingHint', empty));
        }
        return box;
    };
    const parts = [section('wardrobeSaved', say('wardrobe.saved', 'Saved'), saved, say('wardrobe.empty', 'No saved skins yet. Add a PNG or look up a Java name above.'))];
    if (recent.length) parts.push(section('wardrobeRecent', say('wardrobe.recent', 'Recently used'), recent));
    const presets = section('wardrobePresets', say('wardrobe.presets', 'Built-in skins'), []);
    presets.append(wardrobePresetRow());
    parts.push(presets);
    lists.replaceChildren(...parts);
    wardrobeBody.querySelector('.wardrobeCount').textContent = sayN('wardrobe.count', '{n} skin saved, up to {max}.', '{n} skins saved, up to {max}.', { n: saved.length, max: WARDROBE_SAVED_MAX });
    if (focused) {
        const again = wardrobeBody.querySelector(`[data-wfocus="${focused}"]`);
        if (again && document.activeElement !== again) again.focus();
    }
}

// Adds a skin the player gave the wardrobe; a message for the status line
async function wardrobeKeep(skin, name, src) {
    const result = wardrobeAdd(wardrobeRead(), { name: wardrobeName(name), png: wardrobePng(skin.argb), model: skin.model, src, saved: true }, lookNewId(), Date.now());
    if (!result.ok) {
        return result.error === 'full' ? [say('wardrobe.full', 'The wardrobe is full (24 skins). Delete one first.'), true]
            : [say('wardrobe.tooDetailed', 'That skin has too much detail to keep in the wardrobe.'), true];
    }
    if (!wardrobeStore(result.wardrobe)) return ['', false];
    wardrobeRender();
    return [say('wardrobe.added', '{name} was added to the wardrobe.', { name: wardrobeShownName(result.item) }), false];
}

function wardrobeOpen() {
    const body = wardrobeEl('div', 'wardrobe');
    body.append(wardrobeEl('p', 'settingHint', say('wardrobe.intro', 'Skins you keep here stay in this browser only. Pick one to put it on the profile you\'re editing.')));
    const add = wardrobeEl('div', 'wardrobeAdd');
    const fileLabel = wardrobeEl('label', 'fileButton wardrobeAddFile');
    const file = wardrobeEl('input');
    file.type = 'file';
    file.accept = 'image/png';
    file.multiple = true;
    file.dataset.wfocus = 'add-file';
    fileLabel.append(file, wardrobeEl('span', '', say('wardrobe.addFile', 'Add skin PNGs')));
    file.addEventListener('change', async () => {
        const files = [...file.files];
        file.value = '';
        let last = ['', false];
        for (const one of files) {
            try {
                const skin = await readSkin(one);
                last = await wardrobeKeep({ ...skin, model: 0 }, one.name.replace(/\.png$/i, ''), 'upload');
            } catch (error) {
                last = [one.name + ': ' + error.message, true];
            }
            if (last[1]) break;
        }
        wardrobeStatus(...last);
    });
    const java = wardrobeEl('form', 'wardrobeJava');
    const javaName = wardrobeEl('input');
    javaName.type = 'text';
    javaName.maxLength = 16;
    javaName.autocomplete = 'off';
    javaName.spellcheck = false;
    javaName.placeholder = say('wardrobe.javaPlaceholder', 'Java username');
    javaName.setAttribute('aria-label', say('wardrobe.javaLabel', 'Java username to look up'));
    const javaGo = wardrobeEl('button', 'smallButton', say('wardrobe.javaFind', 'Look up'));
    javaGo.type = 'submit';
    java.append(javaName, javaGo);
    java.addEventListener('submit', async (event) => {
        event.preventDefault();
        const name = cleanName(javaName.value);
        if (!name) { wardrobeStatus(say('wardrobe.javaEnter', 'Type a Java username first.'), true); return; }
        wardrobeStatus(say('profile.lookingUp', 'Looking up {name}…', { name }));
        javaGo.disabled = true;
        try {
            const skin = await javaSkinFetch(name);
            if (!skin) wardrobeStatus(say('wardrobe.javaNone', 'No Java account named {name}.', { name }), true);
            else { wardrobeStatus(...await wardrobeKeep(skin, skin.name, 'java')); javaName.value = ''; }
        } catch (error) {
            wardrobeStatus(say('wardrobe.javaFailed', "Couldn't reach the skin service. Try again in a moment."), true);
        } finally {
            javaGo.disabled = false;
        }
    });
    add.append(fileLabel, java);
    const status = wardrobeEl('p', 'settingHint wardrobeStatus');
    status.setAttribute('role', 'status');
    body.append(add, wardrobeEl('p', 'settingHint wardrobeCount'), status, wardrobeEl('div', 'wardrobeLists'));
    const done = showDialog({ title: say('wardrobe.title', 'Skin wardrobe'), body, buttons: [{ label: say('wardrobe.done', 'Done'), value: true, primary: true }] });
    wardrobeBody = body;    // in the page now (showDialog puts it there at once)
    // the profile's own skin is there to keep
    const current = javaSkin() || (profile.skin === 'custom' ? profile.custom : null);
    if (current) wardrobeNoteSkin(current, javaSkin() ? current.name : profile.name, javaSkin() ? 'java' : 'profile');
    wardrobeRender();
    done.then(() => {
        wardrobeBody = null;
        wardrobeRenaming = '';
        wardrobeConfirm = '';
        clearTimeout(wardrobeConfirmTimer);
    });
    return done;
}

document.getElementById('profileWardrobe').addEventListener('click', () => wardrobeOpen());
// stopPropagation: like Edit profile next to it
document.getElementById('homeWardrobe').addEventListener('click', (event) => { event.stopPropagation(); wardrobeOpen(); });
