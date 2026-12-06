'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');

function checkFileExists(rel) {
  const full = path.join(ROOT, rel);
  assert.ok(fs.existsSync(full), `Missing required file: ${rel}`);
  return full;
}

function checkSyntax(rel) {
  const full = checkFileExists(rel);
  const src = fs.readFileSync(full, 'utf8');
  new vm.Script(src, { filename: rel });
  console.log(`  [OK] Syntax valid: ${rel}`);
}

console.log('=== Defenders 3 Build & Integrity Verification ===');

// 1. Required files & JSON validation
const requiredFiles = [
  'index.html',
  'style.css',
  'manifest.json',
  'icon-192.png',
  'icon-512.png',
  'js/config.js',
  'js/sound.js',
  'js/renderer.js',
  'js/customizer.js',
  'js/game.js'
];
requiredFiles.forEach(checkFileExists);

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
assert.strictEqual(manifest.short_name, 'Defenders 3');
console.log('  [OK] manifest.json valid');

// 2. JS Syntax checks
['js/config.js', 'js/sound.js', 'js/renderer.js', 'js/customizer.js', 'js/game.js', 'scripts/serve.js'].forEach(checkSyntax);

// 3. DOM ID cross-check between index.html and js/game.js
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const gameJs = fs.readFileSync(path.join(ROOT, 'js/game.js'), 'utf8');
const idMatches = [...gameJs.matchAll(/document\.getElementById\(['"]([a-zA-Z0-9_-]+)['"]\)/g)];
assert.ok(idMatches.length > 20, 'Expected DOM ID lookups in game.js');
for (const m of idMatches) {
  const id = m[1];
  assert.ok(html.includes(`id="${id}"`), `DOM element id="${id}" referenced in js/game.js not found in index.html`);
}
console.log(`  [OK] All ${idMatches.length} static DOM IDs match index.html`);

// 4. Two-front geometry & 100-wave logic checks
const cfgMod = require(path.join(ROOT, 'js/config.js'));
const { CONFIG, getTileCenter, getTileFromPos, getColSide, isFrontlineCol } = cfgMod;

assert.strictEqual(CONFIG.WAVES.length, 100, 'Expected 100 waves');
for (let lane = 0; lane < CONFIG.CANVAS.lanes; lane++) {
  for (let col = 0; col < CONFIG.CANVAS.cols; col++) {
    const center = getTileCenter(lane, col);
    const mapped = getTileFromPos(center.x, center.y);
    assert.ok(mapped, `Tile (${lane},${col}) center failed reverse lookup`);
    assert.strictEqual(mapped.lane, lane);
    assert.strictEqual(mapped.col, col);
    assert.strictEqual(mapped.side, getColSide(col));
  }
}
// Central HQ must NOT be deployable
assert.strictEqual(getTileFromPos(CONFIG.CANVAS.hqCenterX, 220), null, 'Central HQ gap should not be a deployable tile');
assert.strictEqual(isFrontlineCol(0), true);
assert.strictEqual(isFrontlineCol(1), true);
assert.strictEqual(isFrontlineCol(2), false);
assert.strictEqual(isFrontlineCol(5), false);
assert.strictEqual(isFrontlineCol(6), true);
assert.strictEqual(isFrontlineCol(7), true);

for (const w of CONFIG.WAVES) {
  assert.ok(w.enemies.length >= 12, `Wave ${w.wave} has too few enemies`);
  const hasWest = w.enemies.some((e) => e.side === 'west');
  const hasEast = w.enemies.some((e) => e.side === 'east');
  assert.ok(hasWest && hasEast, `Wave ${w.wave} must spawn enemies on both west and east roads`);
  for (const e of w.enemies) {
    assert.ok(CONFIG.ENEMIES[e.type], `Unknown enemy type ${e.type} in wave ${w.wave}`);
  }
}
console.log('  [OK] Two-front geometry (24 tiles + Central HQ) & all 100 dual-road waves verified');

// 5. Headless runtime combat & renderer smoke test
const noop = () => {};
const fakeGrad = () => ({ addColorStop: noop });
const fakeCtx = new Proxy({}, { get: (_, prop) => (String(prop).includes('Gradient') ? fakeGrad : noop) });
const fakeEl = () => ({
  classList: { add: noop, remove: noop, toggle: noop, contains: () => true },
  addEventListener: noop,
  querySelector: () => fakeEl(),
  querySelectorAll: () => [],
  getBoundingClientRect: () => ({ width: 1280, height: 480, left: 0, top: 0 }),
  getContext: () => fakeCtx,
  style: {},
  dataset: {},
  parentElement: { getBoundingClientRect: () => ({ width: 1280, height: 480 }) },
  width: 1280,
  height: 480,
  textContent: '',
  innerHTML: ''
});
const store = {};
const sandbox = {
  console,
  Math,
  Date,
  JSON,
  Object,
  Array,
  Set,
  Number,
  String,
  Boolean,
  performance: { now: () => 1000 },
  requestAnimationFrame: noop,
  setTimeout: noop,
  clearTimeout: noop,
  localStorage: { getItem: (k) => store[k] || null, setItem: (k, v) => { store[k] = v; } },
  document: {
    getElementById: () => fakeEl(),
    documentElement: { style: { setProperty: noop, removeProperty: noop } }
  },
  window: { addEventListener: noop, innerWidth: 1280, innerHeight: 720, devicePixelRatio: 1 }
};
sandbox.window.window = sandbox.window;
vm.createContext(sandbox);
for (const f of ['js/config.js', 'js/sound.js', 'js/renderer.js', 'js/customizer.js', 'js/game.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), sandbox, { filename: f });
}
const sim = vm.runInContext(`
  const g = new DefendersGame();
  g.closeGameMenu();
  g.cost = 55;
  g.deployHero('vanguard', 1, 1);
  g.deployHero('antitank', 1, 6);
  g.deployHero('sniper', 1, 2);
  g.deployHero('medic', 1, 5);
  g.autoDeployHero('vanguard');
  g.spawnNextEnemy('militia', 1, 'west');
  g.spawnNextEnemy('mbt', 1, 'east');
  g.spawnNextEnemy('boss_railmech', 1, 'west');
  g.spawnNextEnemy('boss_carrier', 1, 'east');
  for (let i = 0; i < 140; i++) g.update(0.05);
  g.activateSkill('1'); g.activateSkill('2'); g.activateSkill('3'); g.activateSkill('4');
  g.gold = 9999;
  g.buyShopItem('freeze'); g.usePotion('freeze');
  g.buyShopItem('invincible'); g.usePotion('invincible');
  g.buyUpgrade('vanguard', 5); g.buyUpgrade('base', 1);
  // 캐릭터 커스텀 저장/적용/초기화 검증 (아군 & 적군)
  g.customizer.applyHeroOverride('vanguard', g.customizer.sanitizeHeroDraft('vanguard', { name: '특수방패대', color: '#22d3ee', accessory: 'crown', maxHp: 700 }));
  g.customizer.applyEnemyOverride('mbt', g.customizer.sanitizeEnemyDraft('mbt', { name: '슈퍼전차', color: '#f43f5e', accessory: 'fireAura', maxHp: 2000 }));
  const customHeroName = CONFIG.HEROES.vanguard.name;
  const customEnemyName = CONFIG.ENEMIES.mbt.name;
  g.renderer.render(g);
  g.saveBookmark(0); g.loadBookmark(0);
  ({ wave: g.waveIndex + 1, heroes: g.heroes.length, lvVanguard: g.levels.vanguard, lvBase: g.levels.base, customHeroName, customEnemyName });
`, sandbox);
assert.strictEqual(sim.lvVanguard, 6);
assert.strictEqual(sim.lvBase, 2);
assert.strictEqual(sim.customHeroName, '특수방패대');
assert.strictEqual(sim.customEnemyName, '슈퍼전차');
assert.ok(sim.heroes >= 4);
console.log('  [OK] Headless combat, skills, shop, upgrade, renderer & bookmark simulation passed:', JSON.stringify(sim));
console.log('=== Verification PASSED ===');
