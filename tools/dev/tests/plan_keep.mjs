// The update's "what to keep" ticks (app/parts/phone/plan.html planEmber's keep): wiring always stays, the ticked
// groups stay, files in no group are deleted, and a restore (keep = null) keeps everything. Made-up files only.
//   node tools/dev/tests/plan_keep.mjs
import fs from 'fs';
import path from 'path';
import vm from 'vm';
import {fileURLToPath} from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APPDIR = path.join(HERE, '..', '..', '..', 'EMBER_01', 'app');
const FROZEN = path.join(HERE, '..', '..', '..', 'EMBER_01', 'BUILD_FROZEN');
const ctx = vm.createContext({console, TextEncoder, TextDecoder, crypto: globalThis.crypto, atob, btoa, Blob, Response,
    DecompressionStream, Uint8Array, Uint16Array, DataView, ArrayBuffer, Date, Math, JSON, Promise, Set, Map, Object, Array,
    String, Number, Error, RegExp, parseInt, setTimeout, Link: {on() {}}});   // (secret.html listens on the Link)
for (const part of ['padlists', 'keynames', 'keymap', 'convert/from_v3', 'convert/from_old', 'secret', 'share_format',
                    'phone/fwimage', 'phone/plan']) {
    const html = fs.readFileSync(path.join(APPDIR, 'parts', part + '.html'), 'utf8');
    for (const m of html.matchAll(/<script>([\s\S]*?)<\/script>/g)) vm.runInContext(m[1], ctx, {filename: part});
}
const run = code => vm.runInContext(code, ctx);
const enc = s => new TextEncoder().encode(typeof s === 'string' ? s : JSON.stringify(s));
const UID = '0123456789abcdef';
const layer = name => ({ember: 'layer', name, keys: [{label: 'A', text: 'a'}, null, null, null, null, null, null, null]});
const files = {
    'boot.py': enc('# old'), 'code.py': enc('# old'), 'boot_out.txt': enc('x'), 'MP1 Ember.html': enc('<html>'),
    'wiring.json': enc({board: 'YD-RP2040', encoder_a: 'GP9', encoder_b: 'GP8'}),
    'keymap.json': enc({ember: 'keymap', layers: ['main.json', 'two.json'], home: 'MAIN'}),
    'keymap.json.bak': enc({ember: 'keymap', layers: ['main.json'], home: 'MAIN'}),
    'layers/main.json': enc(layer('MAIN')), 'layers/two.json': enc(layer('TWO')), 'layers/two.json.bak': enc(layer('TWO')),
    'settings.json': enc({led_count: 8}), 'keymap-old.json': enc({}),
    'old_keymap_20261125-1200/keymap.json': enc({}), 'old_keymap_20261125-1200/REPORT.txt': enc('x'),
    'scenes/ocean.mp1scene.json': enc({mp1_scene: 1, steps: [{color: 'BLUE'}]}),
    'Boot/startup.bmp': enc('BMmine'),
    'Productivity_Tools/notes.txt': enc('hi'), 'crash.txt': enc('x'),
};
const dirs = ['layers', 'old_keymap_20261125-1200', 'scenes', 'Boot', 'Productivity_Tools', 'lib'];
ctx.__files = files; ctx.__dirs = dirs; ctx.__uid = UID;
ctx.__pkgBytes = new Uint8Array(fs.readFileSync(path.join(FROZEN, fs.readdirSync(FROZEN).filter(n => /^MP1_Ember_update_.*\.zip$/.test(n)).sort().pop())));
await run(`(async () => { __files['secret.json'] = new TextEncoder().encode(await secretText([{ember: 'layer', name: 'VAULT', keys: [{label: 'U', text: 'u'}]}], secretKeyFromUid(__uid))); })()`);

let ok = true;
const check = (name, cond, info = '') => { console.log((cond ? 'ok   ' : 'FAIL ') + name, info); ok &&= !!cond; };
const plan = keep => run(`(async () => {
    const pkg = await readPackage(__pkgBytes, 'test');
    const keep = ${keep === null ? 'null' : 'new Set(' + JSON.stringify(keep) + ')'};
    const p = await planEmber(pkg, __files, __dirs, __uid, new Date(2026, 10, 29, 12, 0), keep);
    return {paths: p.files.filter(f => !f.dir).map(f => f.path), dirs: p.files.filter(f => f.dir).map(f => f.path), notes: p.notes, pages: p.pages, layers: p.layers};
})()`);
const has = (p, f) => p.paths.includes(f);

// the ticks as they start: all but backups
let p = await plan(['keymap', 'secret', 'settings', 'scenes', 'pictures']);
check('wiring stays', has(p, 'wiring.json'));
check('keymap + layers stay', has(p, 'keymap.json') && has(p, 'layers/main.json') && has(p, 'layers/two.json') && p.layers === 2);
check('secret pages stay', has(p, 'secret.json'));
check('settings, scenes, start-up picture stay', has(p, 'settings.json') && has(p, 'scenes/ocean.mp1scene.json') && has(p, 'Boot/startup.bmp'));
check('backups go (.bak, keymap-old, old_keymap_)', !p.paths.some(f => /\.bak$|keymap-old|old_keymap_/.test(f)) && !p.dirs.some(d => /old_keymap_/.test(d)), p.paths.filter(f => /bak|old/.test(f)));
check('the rest goes (Productivity_Tools, crash.txt)', !p.paths.some(f => /Productivity_Tools|crash\.txt/.test(f)) && !p.dirs.includes('Productivity_Tools'));
check('the firmware files are the package\'s', has(p, 'boot.py') && has(p, 'code.py') && has(p, 'MP1 Ember.html'));
check('a note says what wasn\'t kept', p.notes.some(n => /Not kept/.test(n) && /Productivity_Tools/.test(n)), p.notes[0]);

// nothing ticked: wiring only, an empty MAIN layer
p = await plan([]);
check('nothing ticked: wiring still stays', has(p, 'wiring.json'));
check('nothing ticked: one empty MAIN layer', has(p, 'keymap.json') && has(p, 'layers/main.json') && !has(p, 'layers/two.json') && p.layers === 1);
check('nothing ticked: no secret, settings, scenes, pictures', !['secret.json', 'settings.json', 'scenes/ocean.mp1scene.json', 'Boot/startup.bmp'].some(f => has(p, f)));

// backups ticked
p = await plan(['keymap', 'backups']);
check('backups ticked: .bak, keymap-old, old_keymap_ stay', has(p, 'keymap.json.bak') && has(p, 'layers/two.json.bak') && has(p, 'keymap-old.json') && has(p, 'old_keymap_20261125-1200/keymap.json'));

// a restore: everything stays
p = await plan(null);
check('restore: everything of yours stays', ['wiring.json', 'keymap.json.bak', 'Productivity_Tools/notes.txt', 'crash.txt', 'secret.json', 'scenes/ocean.mp1scene.json'].every(f => has(p, f)));
console.log(ok ? 'all passed' : 'SOME FAILED');
process.exit(ok ? 0 : 1);
