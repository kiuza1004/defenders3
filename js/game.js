'use strict';

/**
 * ============================================================================
 * DefendersGame: 현대전 양면 도시 방어 핵심 엔진 및 UI 컨트롤러
 * ============================================================================
 */
class DefendersGame {
  constructor() {
    this.canvas = document.getElementById('gameCanvas');
    this.ctx = this.canvas.getContext('2d');
    this.sound = new SoundManager();
    this.renderer = new BattlefieldRenderer();
    this.customizer = new CharacterCustomizer(this);

    this.dom = {
      appContainer: document.getElementById('appContainer'),
      waveText: document.getElementById('waveText'),
      waveSubText: document.getElementById('waveSubText'),
      baseHpText: document.getElementById('baseHpText'),
      baseHpBar: document.getElementById('baseHpBar'),
      costText: document.getElementById('costText'),
      costBar: document.getElementById('costBar'),
      goldText: document.getElementById('goldText'),
      unitCountText: document.getElementById('unitCountText'),
      shopBtn: document.getElementById('shopBtn'),
      bookmarkBtn: document.getElementById('bookmarkBtn'),
      menuBtn: document.getElementById('menuBtn'),
      fullscreenBtn: document.getElementById('fullscreenBtn'),
      soundBtn: document.getElementById('soundBtn'),
      speedBtn: document.getElementById('speedBtn'),
      pauseBtn: document.getElementById('pauseBtn'),
      activeBuffBanner: document.getElementById('activeBuffBanner'),
      potionQuickBar: document.getElementById('potionQuickBar'),
      synergyList: document.getElementById('synergyList'),
      battleToast: document.getElementById('battleToast'),
      resumeUpgradeModalBtn: document.getElementById('resumeUpgradeModalBtn'),
      retreatModeBtn: document.getElementById('retreatModeBtn'),
      heroCardsContainer: document.getElementById('heroCardsContainer'),
      skillCardsContainer: document.getElementById('skillCardsContainer'),
      upgradeModal: document.getElementById('upgradeModal'),
      upgradeModalTitle: document.getElementById('upgradeModalTitle'),
      upgradeModalReward: document.getElementById('upgradeModalReward'),
      modalGoldText: document.getElementById('modalGoldText'),
      upgradeList: document.getElementById('upgradeList'),
      upgradeBookmarkBtn: document.getElementById('upgradeBookmarkBtn'),
      upgradeShopBtn: document.getElementById('upgradeShopBtn'),
      inspectFieldBtn: document.getElementById('inspectFieldBtn'),
      nextWaveBtn: document.getElementById('nextWaveBtn'),
      gameMenuModal: document.getElementById('gameMenuModal'),
      menuTopCloseBtn: document.getElementById('menuTopCloseBtn'),
      menuTabs: document.getElementById('menuTabs'),
      menuTabContent: document.getElementById('menuTabContent'),
      menuResumeBookmarkBtn: document.getElementById('menuResumeBookmarkBtn'),
      closeMenuBtn: document.getElementById('closeMenuBtn'),
      shopModal: document.getElementById('shopModal'),
      shopGoldText: document.getElementById('shopGoldText'),
      shopItemList: document.getElementById('shopItemList'),
      closeShopBtn: document.getElementById('closeShopBtn'),
      bookmarkModal: document.getElementById('bookmarkModal'),
      bookmarkTopCloseBtn: document.getElementById('bookmarkTopCloseBtn'),
      bookmarkSlotList: document.getElementById('bookmarkSlotList'),
      closeBookmarkBtn: document.getElementById('closeBookmarkBtn'),
      gameEndModal: document.getElementById('gameEndModal'),
      endTitle: document.getElementById('endTitle'),
      endSummary: document.getElementById('endSummary'),
      endStats: document.getElementById('endStats'),
      endReturnBookmarkBtn: document.getElementById('endReturnBookmarkBtn'),
      endOpenBookmarksBtn: document.getElementById('endOpenBookmarksBtn'),
      restartBtn: document.getElementById('restartBtn')
    };

    this.uidCounter = 1;
    this.viewW = CONFIG.CANVAS.width;
    this.viewH = CONFIG.CANVAS.height;
    this.dpr = 1;
    this.toastTimer = null;
    this.menuActiveTab = 'story';
    this.menuOpenedInitial = false;
    this.pausedByModal = false;
    this.bookmarks = this.loadBookmarksFromStorage();

    this.resetState();
    this.customizer.init();
    this.bindEvents();
    this.handleViewportScale();
    this.renderStaticUI();
    this.syncBookmarkButtons();
    this.updateDynamicUI();

    // 최초 실행 시 작전 브리핑 모달 오픈 (양면 방어 안내 + 오디오 언락 유도)
    this.openGameMenu('story', true);

    this.lastTimestamp = performance.now();
    requestAnimationFrame((ts) => this.gameLoop(ts));
  }

  resetState() {
    this.phase = 'prep'; // 'prep' | 'combat' | 'between' | 'ended'
    this.waveIndex = 0;
    this.paused = false;
    this.gameSpeed = 1;

    this.levels = {
      vanguard: 1,
      antitank: 1,
      sniper: 1,
      medic: 1,
      base: 1
    };

    this.baseMaxHp = this.computeBaseMaxHp(1);
    this.baseHp = this.baseMaxHp;
    this.maxCost = CONFIG.ECONOMY.maxCost;
    this.cost = CONFIG.ECONOMY.initialCost;
    this.gold = CONFIG.ECONOMY.initialGold;

    this.heroes = [];
    this.enemies = [];
    this.projectiles = [];
    this.effects = [];
    this.floatingTexts = [];
    this.spawnQueue = [];
    this.spawnTimer = 0;
    this.currentSpawnInterval = 1.25;

    this.selectedHeroId = null;
    this.retreatMode = false;
    this.hoverTile = null;

    this.skillCooldowns = { '1': 0, '2': 0, '3': 0, '4': 0 };
    this.globalBuffs = { medicHasteTimer: 0 };
    this.potions = {};
    for (const item of SHOP_ITEMS) {
      this.potions[item.id] = 0;
    }
    this.potionBuffs = {
      hpBoostTimer: 0,
      invincibleTimer: 0,
      frenzyTimer: 0,
      manaSurgeTimer: 0,
      goldRushTimer: 0
    };

    this.stats = {
      kills: 0,
      goldEarned: CONFIG.ECONOMY.initialGold,
      skillsUsed: 0,
      itemsUsed: 0
    };

    this.synergyMods = this.computeSynergyMods();
    this.dom.upgradeModal.classList.add('hidden');
    this.dom.gameEndModal.classList.add('hidden');
    this.dom.resumeUpgradeModalBtn.classList.add('hidden');
    this.dom.speedBtn.textContent = '⏩ 1x';
    this.dom.pauseBtn.innerHTML = '⏸<span class="btn-label"> 정지</span>';
    this.dom.retreatModeBtn.classList.remove('active');
  }

  bindEvents() {
    const unlockAudio = () => this.sound.unlock();
    window.addEventListener('pointerdown', unlockAudio, { passive: true });
    window.addEventListener('keydown', unlockAudio);
    window.addEventListener('resize', () => this.handleViewportScale());
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => this.handleViewportScale());
    }

    // 캔버스 마우스/터치 상호작용
    this.canvas.addEventListener('pointermove', (e) => {
      const pos = this.getCanvasPos(e);
      this.hoverTile = getTileFromPos(pos.x, pos.y);
    });

    this.canvas.addEventListener('pointerleave', () => {
      this.hoverTile = null;
    });

    this.canvas.addEventListener('click', (e) => {
      const pos = this.getCanvasPos(e);
      const tile = getTileFromPos(pos.x, pos.y);
      if (!tile) return;
      if (this.retreatMode) {
        this.retreatHeroAt(tile.lane, tile.col);
        return;
      }
      if (this.selectedHeroId) {
        this.deployHero(this.selectedHeroId, tile.lane, tile.col);
      } else {
        const existing = this.getHeroAt(tile.lane, tile.col);
        if (existing) {
          const sideKo = existing.side === 'west' ? '서부' : '동부';
          this.showToast(`🪖 [${sideKo} 전선] ${existing.name} Lv.${this.levels[existing.type]} (HP ${Math.ceil(existing.hp)}/${existing.maxHp}) · 우클릭으로 철수`);
        }
      }
    });

    this.canvas.addEventListener('contextmenu', (e) => {
      e.preventDefault();
      const pos = this.getCanvasPos(e);
      const tile = getTileFromPos(pos.x, pos.y);
      if (!tile) return;
      if (this.getHeroAt(tile.lane, tile.col)) {
        this.retreatHeroAt(tile.lane, tile.col);
      } else {
        this.selectedHeroId = null;
        this.retreatMode = false;
        this.dom.retreatModeBtn.classList.remove('active');
        this.updateDynamicUI();
      }
    });

    // 상단 HUD 버튼
    this.dom.shopBtn.addEventListener('click', () => this.openShopModal());
    this.dom.bookmarkBtn.addEventListener('click', () => this.openBookmarkModal());
    this.dom.menuBtn.addEventListener('click', () => this.openGameMenu(this.menuActiveTab, false));
    this.dom.fullscreenBtn.addEventListener('click', () => this.toggleFullscreen());
    this.dom.soundBtn.addEventListener('click', () => {
      this.sound.unlock();
      this.sound.toggleMute();
      this.syncSoundButton();
    });
    this.dom.speedBtn.addEventListener('click', () => {
      this.gameSpeed = this.gameSpeed === 1 ? 2 : this.gameSpeed === 2 ? 3 : 1;
      this.dom.speedBtn.textContent = `⏩ ${this.gameSpeed}x`;
      this.dom.speedBtn.classList.toggle('active-toggle', this.gameSpeed > 1);
    });
    this.dom.pauseBtn.addEventListener('click', () => this.togglePause());

    this.dom.retreatModeBtn.addEventListener('click', () => {
      this.retreatMode = !this.retreatMode;
      if (this.retreatMode) this.selectedHeroId = null;
      this.dom.retreatModeBtn.classList.toggle('active', this.retreatMode);
      this.updateDynamicUI();
    });

    // 업그레이드 모달 버튼
    this.dom.upgradeBookmarkBtn.addEventListener('click', () => this.openBookmarkModal());
    this.dom.upgradeShopBtn.addEventListener('click', () => this.openShopModal());
    this.dom.inspectFieldBtn.addEventListener('click', () => {
      this.dom.upgradeModal.classList.add('hidden');
      this.dom.resumeUpgradeModalBtn.classList.remove('hidden');
      this.showToast('🔍 좌·우 전선에 병력을 정비한 뒤 우측 상단 버튼으로 다음 웨이브를 시작하세요!');
    });
    this.dom.resumeUpgradeModalBtn.addEventListener('click', () => {
      this.dom.resumeUpgradeModalBtn.classList.add('hidden');
      this.openUpgradeModal(false);
    });
    this.dom.nextWaveBtn.addEventListener('click', () => {
      this.dom.upgradeModal.classList.add('hidden');
      this.dom.resumeUpgradeModalBtn.classList.add('hidden');
      this.startWave(this.waveIndex + 1);
    });

    // 메뉴 모달
    this.dom.menuTabs.addEventListener('click', (e) => {
      const btn = e.target.closest('.menu-tab-btn');
      if (!btn) return;
      this.customizer.editingTarget = null;
      this.renderMenuTab(btn.dataset.tab);
    });
    this.dom.menuTopCloseBtn.addEventListener('click', () => this.closeGameMenu());
    this.dom.closeMenuBtn.addEventListener('click', () => this.closeGameMenu());
    this.dom.menuResumeBookmarkBtn.addEventListener('click', () => {
      const latest = this.getLatestBookmarkSlot();
      if (latest !== null) {
        this.menuOpenedInitial = false;
        this.dom.gameMenuModal.classList.add('hidden');
        this.loadBookmark(latest);
      }
    });

    // 상점 모달
    this.dom.closeShopBtn.addEventListener('click', () => this.closeShopModal());

    // 책갈피 모달
    this.dom.bookmarkTopCloseBtn.addEventListener('click', () => this.closeBookmarkModal());
    this.dom.closeBookmarkBtn.addEventListener('click', () => this.closeBookmarkModal());

    // 게임 종료 모달
    this.dom.restartBtn.addEventListener('click', () => {
      this.resetState();
      this.renderStaticUI();
      this.startWave(0);
    });
    this.dom.endReturnBookmarkBtn.addEventListener('click', () => {
      const latest = this.getLatestBookmarkSlot();
      if (latest !== null) {
        this.dom.gameEndModal.classList.add('hidden');
        this.loadBookmark(latest);
      }
    });
    this.dom.endOpenBookmarksBtn.addEventListener('click', () => this.openBookmarkModal());

    // 단축키
    window.addEventListener('keydown', (e) => {
      if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA')) return;
      const key = e.key.toLowerCase();

      if (key === 'escape') {
        if (!this.dom.bookmarkModal.classList.contains('hidden')) return this.closeBookmarkModal();
        if (!this.dom.shopModal.classList.contains('hidden')) return this.closeShopModal();
        if (!this.dom.gameMenuModal.classList.contains('hidden')) return this.closeGameMenu();
        this.selectedHeroId = null;
        this.retreatMode = false;
        this.dom.retreatModeBtn.classList.remove('active');
        this.updateDynamicUI();
        return;
      }

      if (key === ' ') {
        e.preventDefault();
        this.togglePause();
        return;
      }
      if (key === 'm') {
        this.sound.toggleMute();
        this.syncSoundButton();
        return;
      }
      if (key === 'f') {
        this.toggleFullscreen();
        return;
      }
      if (key === 's') {
        this.dom.shopModal.classList.contains('hidden') ? this.openShopModal() : this.closeShopModal();
        return;
      }
      if (key === 'b') {
        this.dom.bookmarkModal.classList.contains('hidden') ? this.openBookmarkModal() : this.closeBookmarkModal();
        return;
      }
      if (key === 'h') {
        this.dom.gameMenuModal.classList.contains('hidden')
          ? this.openGameMenu(this.menuActiveTab, false)
          : this.closeGameMenu();
        return;
      }
      if (['1', '2', '3', '4'].includes(key)) {
        this.activateSkill(key);
        return;
      }
      const shopItem = SHOP_ITEMS.find((it) => it.key.toLowerCase() === key);
      if (shopItem) {
        this.usePotion(shopItem.id);
      }
    });
  }

  toggleFullscreen() {
    const el = document.documentElement;
    if (!document.fullscreenElement && !document.webkitFullscreenElement) {
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req) {
        req.call(el).catch(() => {
          this.showToast('📱 브라우저에서 [홈 화면에 추가]로 실행하면 전체화면으로 즐길 수 있습니다!');
        });
      } else {
        this.showToast('📱 iOS/미지원 브라우저는 공유 → [홈 화면에 추가]로 전체화면 실행 가능합니다.');
      }
    } else {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) exit.call(document).catch(() => {});
    }
  }

  handleViewportScale() {
    const vv = window.visualViewport;
    const isSmall = window.innerWidth < 1280 || window.innerHeight < 720;
    if (isSmall && vv && vv.height > 150) {
      document.documentElement.style.setProperty('--app-height', `${Math.floor(vv.height)}px`);
      document.documentElement.style.setProperty('--app-width', `${Math.floor(vv.width)}px`);
    } else {
      document.documentElement.style.removeProperty('--app-height');
      document.documentElement.style.removeProperty('--app-width');
    }

    const wrapper = this.canvas.parentElement;
    if (!wrapper) return;
    const rect = wrapper.getBoundingClientRect();
    const cssW = Math.max(260, Math.floor(rect.width || CONFIG.CANVAS.width));
    const cssH = Math.max(150, Math.floor(rect.height || CONFIG.CANVAS.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    if (this.viewW === cssW && this.viewH === cssH && this.dpr === dpr) return;
    this.viewW = cssW;
    this.viewH = cssH;
    this.dpr = dpr;
    this.canvas.width = Math.round(cssW * dpr);
    this.canvas.height = Math.round(cssH * dpr);
  }

  getCanvasPos(e) {
    const rect = this.canvas.getBoundingClientRect();
    const touch = (e.touches && e.touches[0]) || (e.changedTouches && e.changedTouches[0]);
    const clientX = touch ? touch.clientX : e.clientX;
    const clientY = touch ? touch.clientY : e.clientY;
    const x = ((clientX - rect.left) / (rect.width || CONFIG.CANVAS.width)) * CONFIG.CANVAS.width;
    const y = ((clientY - rect.top) / (rect.height || CONFIG.CANVAS.height)) * CONFIG.CANVAS.height;
    return { x, y };
  }

  syncSoundButton() {
    this.dom.soundBtn.textContent = this.sound.muted ? '🔇' : '🔊';
    this.dom.soundBtn.classList.toggle('muted-toggle', this.sound.muted);
  }

  togglePause() {
    if (this.phase === 'ended') return;
    this.paused = !this.paused;
    this.dom.pauseBtn.innerHTML = this.paused ? '▶<span class="btn-label"> 재개</span>' : '⏸<span class="btn-label"> 정지</span>';
    this.dom.pauseBtn.classList.toggle('active-toggle', this.paused);
  }

  showToast(msg) {
    this.dom.battleToast.textContent = msg;
    this.dom.battleToast.classList.remove('hidden');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => {
      this.dom.battleToast.classList.add('hidden');
    }, 3200);
  }

  /**
   * ============================================================================
   * 웨이브 및 좌·우 양면 적군 스폰
   * ============================================================================
   */
  startWave(index) {
    if (index >= CONFIG.WAVES.length) {
      this.finishGame(true);
      return;
    }
    this.waveIndex = index;
    const waveCfg = CONFIG.WAVES[index];
    this.phase = 'combat';
    this.spawnQueue = waveCfg.enemies.map((item) => ({ ...item }));
    this.currentSpawnInterval = waveCfg.spawnInterval;
    this.spawnTimer = 0.7;

    this.sound.playWaveStart(waveCfg.isBossWave);
    this.showToast(`🚨 WAVE ${waveCfg.wave}: ${waveCfg.title}`);
    this.updateDynamicUI();
  }

  spawnNextEnemy(forcedType = null, forcedLane = null, forcedSide = null, forcedX = null) {
    let type = forcedType;
    let side = forcedSide;

    if (!type) {
      if (this.spawnQueue.length === 0) return null;
      const next = this.spawnQueue.shift();
      type = next.type;
      side = side || next.side;
    }
    side = side || (Math.random() < 0.5 ? 'west' : 'east');

    const cfg = CONFIG.ENEMIES[type];
    if (!cfg) return null;

    const lane =
      forcedLane !== null && forcedLane !== undefined
        ? clamp(forcedLane, 0, CONFIG.CANVAS.lanes - 1)
        : Math.floor(Math.random() * CONFIG.CANVAS.lanes);

    // 100단계 스케일링 곡선
    const w = this.waveIndex;
    const hpScale = 1 + w * 0.2 + Math.pow(w, 1.56) * 0.032;
    const atkScale = 1 + w * 0.14 + Math.pow(w, 1.42) * 0.018;
    const defBonus = Math.floor(w * 0.45);
    const goldScale = 1 + w * 0.12 + Math.pow(w, 1.28) * 0.014;

    const dir = side === 'west' ? 1 : -1;
    const spawnX =
      forcedX !== null
        ? forcedX
        : side === 'west'
          ? CONFIG.CANVAS.westSpawnX - Math.random() * 14
          : CONFIG.CANVAS.eastSpawnX + Math.random() * 14;
    const y = CONFIG.CANVAS.laneTopY + lane * CONFIG.CANVAS.laneHeight + CONFIG.CANVAS.laneHeight * 0.5;

    const enemy = {
      uid: this.uidCounter++,
      type: cfg.id,
      name: cfg.name,
      color: cfg.color,
      isBoss: Boolean(cfg.isBoss),
      side,
      dir,
      lane,
      x: spawnX,
      y,
      radius: cfg.radius,
      maxHp: Math.round(cfg.maxHp * hpScale),
      hp: Math.round(cfg.maxHp * hpScale),
      hpScale,
      atk: Math.round(cfg.atk * atkScale),
      atkScale,
      def: cfg.def + defBonus,
      defBonus,
      goldScale,
      visualType: cfg.visualType || cfg.id,
      accessory: cfg.accessory || 'none',
      speed: cfg.speed,
      range: cfg.range,
      attackInterval: cfg.attackInterval,
      attackCooldown: 0.35,
      attackAnim: 0,
      blockWeight: cfg.blockWeight,
      rangedResist: cfg.rangedResist || 0,
      baseDamage: cfg.baseDamage,
      goldReward: Math.round(cfg.goldReward * goldScale),
      costReward: cfg.costReward,
      blockedById: null,
      stunTimer: 0,
      slowTimer: 0,
      slowRatio: 0.4,
      skillType: cfg.skillType || null,
      skillInterval: cfg.skillInterval || 0,
      skillTimer: cfg.skillInterval ? cfg.skillInterval * 0.72 : 0,
      skillCfg: cfg
    };

    this.enemies.push(enemy);
    if (enemy.isBoss) {
      const sideKo = side === 'west' ? '◀ 서부 고속도로' : '동부 고속도로 ▶';
      this.showToast(`🚨 보스 출현! [${sideKo}] ${enemy.name} 진입!`);
    }
    return enemy;
  }

  /**
   * ============================================================================
   * 병과 스탯, 시너지, 배치, 철수, 액티브 스킬
   * ============================================================================
   */
  getMaxPartyUnits() {
    const extra = Math.min(
      CONFIG.BASE.maxExtraUnits,
      Math.floor((this.levels.base - 1) / CONFIG.BASE.unitCapStepLevels)
    );
    return CONFIG.ECONOMY.maxPartyUnits + extra;
  }

  getHeroAt(lane, col) {
    return this.heroes.find((h) => h.lane === lane && h.col === col && h.hp > 0) || null;
  }

  computeHeroBaseStats(heroType) {
    const cfg = CONFIG.HEROES[heroType];
    const lv = this.levels[heroType] || 1;
    const lvDelta = lv - 1;
    const u = CONFIG.UPGRADES;
    const quad = 1 + lvDelta * u.hpGrowthPerLv + lvDelta * lvDelta * u.quadFactor;
    const atkQuad = 1 + lvDelta * u.atkGrowthPerLv + lvDelta * lvDelta * u.quadFactor;
    const healQuad = 1 + lvDelta * u.healGrowthPerLv + lvDelta * lvDelta * u.quadFactor;

    const maxHp = Math.round(cfg.maxHp * quad);
    const atk = Math.round(cfg.atk * atkQuad);
    const def = Math.round(cfg.def + lvDelta * u.defGrowthPerLv);
    const heal = cfg.heal > 0 ? Math.round(cfg.heal * healQuad) : 0;

    let blockCount = cfg.blockCount;
    if (heroType === 'vanguard') {
      blockCount = Math.min(9, cfg.blockCount + Math.floor(lvDelta / 15));
    }
    let cleaveTargets = cfg.cleaveTargets;
    if (heroType === 'antitank') {
      cleaveTargets = Math.min(6, cfg.cleaveTargets + Math.floor(lvDelta / 20));
    }
    let range = cfg.range;
    let critChance = cfg.critChance;
    if (heroType === 'sniper') {
      range = Math.min(520, cfg.range + lvDelta * 1.4);
      critChance = Math.min(0.75, cfg.critChance + lvDelta * 0.004);
    }
    let healTargets = 1;
    if (heroType === 'medic') {
      healTargets = 1 + (lv >= 30 ? 1 : 0) + (lv >= 60 ? 1 : 0) + (lv >= 90 ? 1 : 0);
    }

    return {
      maxHp,
      atk,
      def,
      heal,
      range,
      blockCount,
      cleaveTargets,
      critChance,
      critMultiplier: cfg.critMultiplier,
      armorPierce: cfg.armorPierce,
      attackInterval: cfg.attackInterval,
      healTargets
    };
  }

  computeSynergyMods() {
    const present = new Set(this.heroes.map((h) => h.type));
    const mods = {
      activeIds: [],
      meleeHpMult: 0,
      meleeDefAdd: 0,
      globalAtkMult: 0,
      globalHpMult: 0,
      healMult: 0,
      vanguardBlockAdd: 0,
      globalAtkSpeedMult: 0,
      cooldownHaste: 0,
      costRegenMult: 0
    };

    for (const syn of CONFIG.SYNERGIES) {
      if (syn.required.every((req) => present.has(req))) {
        mods.activeIds.push(syn.id);
        for (const [k, v] of Object.entries(syn.bonuses)) {
          mods[k] = (mods[k] || 0) + v;
        }
      }
    }
    return mods;
  }

  refreshAllHeroStats(healDelta = true) {
    this.synergyMods = this.computeSynergyMods();
    const hpPotionMult = this.potionBuffs.hpBoostTimer > 0 ? 1.35 : 1;

    for (const hero of this.heroes) {
      const base = this.computeHeroBaseStats(hero.type);
      const isFrontType = hero.type === 'vanguard' || hero.type === 'antitank';
      const newMaxHp = Math.round(
        base.maxHp * (1 + this.synergyMods.globalHpMult + (isFrontType ? this.synergyMods.meleeHpMult : 0)) * hpPotionMult
      );
      const hpDiff = newMaxHp - hero.maxHp;
      hero.maxHp = newMaxHp;
      if (healDelta && hpDiff > 0) {
        hero.hp = Math.min(hero.maxHp, hero.hp + hpDiff);
      } else {
        hero.hp = Math.min(hero.maxHp, hero.hp);
      }

      hero.atk = Math.round(base.atk * (1 + this.synergyMods.globalAtkMult));
      hero.def = base.def + (isFrontType ? this.synergyMods.meleeDefAdd : 0);
      hero.heal = Math.round(base.heal * (1 + this.synergyMods.healMult));
      hero.range = base.range;
      hero.blockCount = base.blockCount + (hero.type === 'vanguard' ? this.synergyMods.vanguardBlockAdd : 0);
      hero.cleaveTargets = base.cleaveTargets;
      hero.critChance = base.critChance;
      hero.critMultiplier = base.critMultiplier;
      hero.armorPierce = base.armorPierce;
      hero.baseAttackInterval = base.attackInterval;
      hero.healTargets = base.healTargets;
    }
  }

  deployHero(heroType, lane, col) {
    const cfg = CONFIG.HEROES[heroType];
    if (!cfg) return false;

    if (this.getHeroAt(lane, col)) {
      this.sound.playError();
      this.showToast('⚠️ 이미 병력이 배치된 도로 타일입니다.');
      return false;
    }
    if (this.heroes.length >= this.getMaxPartyUnits()) {
      this.sound.playError();
      this.showToast(`⚠️ 최대 배치 병력(${this.getMaxPartyUnits()}기)에 도달했습니다. 사령부를 강화해 편제를 확장하세요!`);
      return false;
    }
    if (this.cost < cfg.cost) {
      this.sound.playError();
      this.showToast(`⚡ 보급 포인트가 부족합니다! (필요: ${cfg.cost})`);
      return false;
    }

    this.cost -= cfg.cost;
    const center = getTileCenter(lane, col);
    const side = center.side;
    const base = this.computeHeroBaseStats(heroType);

    const hero = {
      uid: this.uidCounter++,
      type: heroType,
      name: cfg.name,
      color: cfg.color,
      visualType: cfg.visualType || heroType,
      accessory: cfg.accessory || 'none',
      cost: cfg.cost,
      lane,
      col,
      side,
      facing: side === 'west' ? -1 : 1,
      x: center.x,
      y: center.y,
      maxHp: base.maxHp,
      hp: base.maxHp,
      atk: base.atk,
      def: base.def,
      heal: base.heal,
      range: base.range,
      blockCount: base.blockCount,
      cleaveTargets: base.cleaveTargets,
      critChance: base.critChance,
      critMultiplier: base.critMultiplier,
      armorPierce: base.armorPierce,
      baseAttackInterval: base.attackInterval,
      healTargets: base.healTargets,
      attackCooldown: 0.15,
      attackAnim: 0,
      shieldBuffTimer: 0
    };

    this.heroes.push(hero);
    this.refreshAllHeroStats(true);
    this.sound.playDeploy();

    this.effects.push({
      type: 'ring',
      x: hero.x,
      y: hero.y,
      radius: 8,
      maxRadius: 36,
      color: cfg.color,
      alpha: 0.85,
      duration: 0.3,
      elapsed: 0
    });

    this.selectedHeroId = null;
    this.updateDynamicUI();
    return true;
  }

  // 더블클릭 시 좌·우 양면 전선 균형 및 적 위협을 고려해 자동 배치
  autoDeployHero(heroType) {
    const cfg = CONFIG.HEROES[heroType];
    if (!cfg) return;

    const westCount = this.heroes.filter((h) => h.side === 'west').length;
    const eastCount = this.heroes.filter((h) => h.side === 'east').length;
    const westThreat = this.enemies.filter((e) => e.side === 'west').length;
    const eastThreat = this.enemies.filter((e) => e.side === 'east').length;

    let preferredSides;
    if (westCount < eastCount) {
      preferredSides = ['west', 'east'];
    } else if (eastCount < westCount) {
      preferredSides = ['east', 'west'];
    } else {
      preferredSides = eastThreat > westThreat ? ['east', 'west'] : ['west', 'east'];
    }

    for (const side of preferredSides) {
      const cols = cfg.preferFrontline
        ? side === 'west'
          ? [1, 0, 2, 3]
          : [6, 7, 5, 4]
        : side === 'west'
          ? [2, 3, 1, 0]
          : [5, 4, 6, 7];

      // 적이 있거나 병력이 적은 차선 우선
      const lanes = [0, 1, 2].sort((a, b) => {
        const aHeroes = this.heroes.filter((h) => h.side === side && h.lane === a).length;
        const bHeroes = this.heroes.filter((h) => h.side === side && h.lane === b).length;
        if (aHeroes !== bHeroes) return aHeroes - bHeroes;
        const aEnemies = this.enemies.filter((e) => e.side === side && e.lane === a).length;
        const bEnemies = this.enemies.filter((e) => e.side === side && e.lane === b).length;
        return bEnemies - aEnemies;
      });

      for (const col of cols) {
        for (const lane of lanes) {
          if (!this.getHeroAt(lane, col)) {
            this.deployHero(heroType, lane, col);
            return;
          }
        }
      }
    }

    this.sound.playError();
    this.showToast('⚠️ 배치 가능한 빈 도로 타일이 없습니다.');
  }

  retreatHeroAt(lane, col) {
    const idx = this.heroes.findIndex((h) => h.lane === lane && h.col === col);
    if (idx === -1) return;
    const hero = this.heroes[idx];
    this.releaseBlockedEnemies(hero.uid);
    this.heroes.splice(idx, 1);

    const refund = Math.round(hero.cost * CONFIG.ECONOMY.retreatRefundRatio);
    this.cost = Math.min(this.maxCost, this.cost + refund);
    this.refreshAllHeroStats(false);
    this.sound.playRetreat();
    this.addFloatingText(hero.x, hero.y - 16, `⚡ +${refund} 회수`, '#38bdf8');
    this.updateDynamicUI();
  }

  releaseBlockedEnemies(heroUid) {
    for (const e of this.enemies) {
      if (e.blockedById === heroUid) {
        e.blockedById = null;
      }
    }
  }

  getHeroBlockCapacity(hero) {
    const bonus = hero.shieldBuffTimer > 0 ? CONFIG.SKILLS[0].bonusBlock : 0;
    return hero.blockCount + bonus;
  }

  getHeroCurrentBlockLoad(heroUid) {
    let total = 0;
    for (const e of this.enemies) {
      if (e.hp > 0 && e.blockedById === heroUid) {
        total += e.blockWeight;
      }
    }
    return total;
  }

  activateSkill(key) {
    const skill = CONFIG.SKILLS.find((s) => s.key === key);
    if (!skill) return;
    if (this.phase === 'ended') return;

    const casters = this.heroes.filter((h) => h.type === skill.heroId && h.hp > 0);
    if (casters.length === 0) {
      this.sound.playError();
      this.showToast(`⚠️ [${skill.name}] 사용을 위해 ${CONFIG.HEROES[skill.heroId].name}을(를) 배치하세요!`);
      return;
    }
    if (this.skillCooldowns[key] > 0) {
      this.sound.playError();
      return;
    }

    this.skillCooldowns[key] = skill.cooldown;
    this.stats.skillsUsed++;
    this.sound.playSkill(key);

    if (key === '1') {
      // 반응장갑 방벽
      for (const h of casters) {
        h.shieldBuffTimer = skill.duration;
        const heal = Math.round(h.maxHp * skill.instantHealRatio);
        h.hp = Math.min(h.maxHp, h.hp + heal);
        this.addFloatingText(h.x, h.y - 24, `🛡️ 방벽 +${heal}`, '#38bdf8');
        this.effects.push({
          type: 'shockwave',
          x: h.x,
          y: h.y,
          radius: 12,
          maxRadius: 78,
          color: '#38bdf8',
          alpha: 0.85,
          duration: 0.42,
          elapsed: 0
        });
      }
    } else if (key === '2') {
      // 전술 정밀 포격 (JDAM)
      for (const h of casters) {
        const strikeX = h.x + h.facing * 55;
        const dmg = Math.round(h.atk * skill.damageMultiplier);
        this.effects.push({
          type: 'shockwave',
          x: strikeX,
          y: h.y,
          radius: 18,
          maxRadius: skill.radius,
          color: '#f97316',
          alpha: 0.92,
          duration: 0.5,
          elapsed: 0
        });
        for (const e of this.enemies) {
          if (e.hp > 0 && getDistance(strikeX, h.y, e.x, e.y) <= skill.radius) {
            this.damageEnemy(e, dmg, true, { armorPierce: 0.55, isRanged: false });
            e.stunTimer = Math.max(e.stunTimer, skill.stunDuration);
          }
        }
      }
      this.showToast('💥 전술 정밀 포격 투하! 적 기갑 EMP 기절!');
    } else if (key === '3') {
      // 전선 일제 저격
      for (const h of casters) {
        const range = h.range + skill.rangeBonus;
        const targets = this.enemies
          .filter((e) => e.hp > 0 && getDistance(h.x, h.y, e.x, e.y) <= range)
          .sort((a, b) => Math.abs(a.x - CONFIG.CANVAS.hqCenterX) - Math.abs(b.x - CONFIG.CANVAS.hqCenterX))
          .slice(0, skill.maxTargetsPerSniper);
        const dmg = Math.round(h.atk * skill.damageMultiplier);
        for (const t of targets) {
          h.facing = t.x >= h.x ? 1 : -1;
          this.effects.push({
            type: 'beam',
            x1: h.x,
            y1: h.y - 6,
            x2: t.x,
            y2: t.y,
            color: '#4ade80',
            alpha: 0.95,
            duration: 0.25,
            elapsed: 0
          });
          this.damageEnemy(t, dmg, true, { armorPierce: 0.35, isRanged: true });
          t.slowTimer = Math.max(t.slowTimer, skill.slowDuration);
          t.slowRatio = Math.max(t.slowRatio, skill.slowRatio);
        }
      }
      this.showToast('🎯 전선 일제 저격 발사! 적 이동 제압!');
    } else if (key === '4') {
      // 긴급 보급 투하
      const totalHeal = Math.round(casters[0].heal * skill.healMultiplier);
      for (const ally of this.heroes) {
        ally.hp = Math.min(ally.maxHp, ally.hp + totalHeal);
        this.addFloatingText(ally.x, ally.y - 22, `+${totalHeal}`, '#4ade80');
      }
      const repair = skill.baseRepair + this.levels.medic * 8;
      this.baseHp = Math.min(this.baseMaxHp, this.baseHp + repair);
      this.globalBuffs.medicHasteTimer = Math.max(this.globalBuffs.medicHasteTimer, skill.buffDuration);
      this.addFloatingText(CONFIG.CANVAS.hqCenterX, 170, `🏢 사령부 수리 +${repair}`, '#fde047');
      this.showToast('🚁 긴급 보급 투하! 전군 회복 · 사령부 수리 · 연사 가속!');
    }

    this.updateDynamicUI();
  }

  /**
   * ============================================================================
   * 메인 게임 루프 및 전투 업데이트
   * ============================================================================
   */
  gameLoop(timestamp) {
    const rawDt = (timestamp - this.lastTimestamp) / 1000;
    this.lastTimestamp = timestamp;

    if (!this.paused && this.phase !== 'ended') {
      const dt = Math.min(rawDt, 0.05) * this.gameSpeed;
      this.update(dt);
    }

    const waveCfg = CONFIG.WAVES[this.waveIndex];
    this.sound.updateBgm(rawDt, this.phase, this.paused, Boolean(waveCfg && waveCfg.isBossWave));

    this.renderer.render(this);
    requestAnimationFrame((ts) => this.gameLoop(ts));
  }

  update(dt) {
    // 1. 작전 보급 포인트 회복
    if (this.phase === 'combat') {
      const baseRegenBonus = (this.levels.base - 1) * CONFIG.BASE.upgradeCostRegenBonus;
      const surgeMult = this.potionBuffs.manaSurgeTimer > 0 ? 2 : 1;
      const regen = (CONFIG.ECONOMY.costRegenPerSec + baseRegenBonus) * (1 + this.synergyMods.costRegenMult) * surgeMult;
      this.cost = Math.min(this.maxCost, this.cost + regen * dt);
    }

    // 2. 쿨타임 및 버프 타이머 갱신
    const cdRate = 1 + this.synergyMods.cooldownHaste;
    for (const k of ['1', '2', '3', '4']) {
      if (this.skillCooldowns[k] > 0) {
        this.skillCooldowns[k] = Math.max(0, this.skillCooldowns[k] - dt * cdRate);
      }
    }
    if (this.globalBuffs.medicHasteTimer > 0) {
      this.globalBuffs.medicHasteTimer = Math.max(0, this.globalBuffs.medicHasteTimer - dt);
    }

    const hadHpBoost = this.potionBuffs.hpBoostTimer > 0;
    for (const bKey of Object.keys(this.potionBuffs)) {
      if (this.potionBuffs[bKey] > 0) {
        this.potionBuffs[bKey] = Math.max(0, this.potionBuffs[bKey] - dt);
      }
    }
    if (hadHpBoost && this.potionBuffs.hpBoostTimer <= 0) {
      this.refreshAllHeroStats(false);
    }

    // 3. 좌·우 도로 적군 스폰 (다중 분대 동시 침공)
    if (this.phase === 'combat' && this.spawnQueue.length > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        const waveCfg = CONFIG.WAVES[this.waveIndex];
        const maxSquad = waveCfg && waveCfg.squadSize ? waveCfg.squadSize : 1;
        const burst =
          maxSquad > 1 && this.spawnQueue.length >= 2 && this.spawnQueue.length % 2 === 0
            ? Math.min(maxSquad, this.spawnQueue.length)
            : 1;
        const startLane = Math.floor(Math.random() * CONFIG.CANVAS.lanes);
        for (let b = 0; b < burst; b++) {
          const next = this.spawnQueue[0];
          const isBoss = next && CONFIG.ENEMIES[next.type] && CONFIG.ENEMIES[next.type].isBoss;
          const forcedLane = isBoss ? 1 : burst > 1 ? (startLane + b) % CONFIG.CANVAS.lanes : null;
          this.spawnNextEnemy(null, forcedLane);
        }
        this.spawnTimer = this.currentSpawnInterval * (burst > 1 ? 1.35 : 1);
      }
    }

    // 4. 아군/적군/투사체/이펙트 갱신
    this.updateHeroes(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateEffects(dt);
    this.cleanupEntities();

    // 5. 승패 판정
    if (this.baseHp <= 0 && this.phase !== 'ended') {
      this.baseHp = 0;
      this.finishGame(false);
      return;
    }

    if (this.phase === 'combat' && this.spawnQueue.length === 0 && this.enemies.length === 0) {
      this.onWaveCleared();
    }

    this.updateDynamicUI();
  }

  updateHeroes(dt) {
    const frenzyActive = this.potionBuffs.frenzyTimer > 0;
    const speedMult =
      1 +
      this.synergyMods.globalAtkSpeedMult +
      (this.globalBuffs.medicHasteTimer > 0 ? CONFIG.SKILLS[3].atkSpeedBonus : 0) +
      (frenzyActive ? 0.45 : 0);

    for (const hero of this.heroes) {
      if (hero.shieldBuffTimer > 0) hero.shieldBuffTimer = Math.max(0, hero.shieldBuffTimer - dt);
      if (hero.attackAnim > 0) hero.attackAnim = Math.max(0, hero.attackAnim - dt);

      hero.attackCooldown -= dt * speedMult;
      if (hero.attackCooldown > 0) continue;

      // 의무드론병 우선 치료 (사령부 반대편 포함 사거리 내 부상 아군)
      if (hero.type === 'medic') {
        const injured = this.heroes
          .filter((ally) => ally.hp < ally.maxHp && getDistance(hero.x, hero.y, ally.x, ally.y) <= hero.range)
          .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);

        if (injured.length > 0) {
          const targets = injured.slice(0, hero.healTargets || 1);
          for (const t of targets) {
            this.projectiles.push({
              kind: 'heal',
              x: hero.x,
              y: hero.y - 16,
              targetHeroId: t.uid,
              tx: t.x,
              ty: t.y,
              speed: 450,
              value: hero.heal,
              color: '#facc15'
            });
          }
          hero.attackAnim = 0.24;
          this.sound.playHeal();
          hero.attackCooldown = hero.baseAttackInterval;
          continue;
        }
      }

      // 공격 대상 탐색
      const candidates = this.enemies.filter((e) => {
        if (e.hp <= 0) return false;
        if (hero.type === 'vanguard') {
          if (e.side !== hero.side || e.lane !== hero.lane) return false;
        } else if (hero.type === 'antitank') {
          if (e.side !== hero.side) return false;
          if (e.lane !== hero.lane && Math.abs(e.y - hero.y) > 98) return false;
        }
        return getDistance(hero.x, hero.y, e.x, e.y) <= hero.range;
      });

      if (candidates.length === 0) continue;

      // 저지 중인 적 > 자기 구역 적 > 사령부에 가장 가까운 적 우선
      candidates.sort((a, b) => {
        const aBlocked = a.blockedById === hero.uid ? -1 : 0;
        const bBlocked = b.blockedById === hero.uid ? -1 : 0;
        if (aBlocked !== bBlocked) return aBlocked - bBlocked;
        const aSameSide = a.side === hero.side ? -1 : 0;
        const bSameSide = b.side === hero.side ? -1 : 0;
        if (aSameSide !== bSameSide) return aSameSide - bSameSide;
        return Math.abs(a.x - CONFIG.CANVAS.hqCenterX) - Math.abs(b.x - CONFIG.CANVAS.hqCenterX);
      });

      const primary = candidates[0];
      hero.facing = primary.x >= hero.x ? 1 : -1;

      const critChance = Math.min(0.95, hero.critChance + (frenzyActive ? 0.25 : 0));
      const isCrit = Math.random() < critChance;
      const dmg = Math.round(hero.atk * (frenzyActive ? 1.55 : 1) * (isCrit ? hero.critMultiplier : 1));
      hero.attackAnim = 0.24;

      if (hero.type === 'vanguard' || hero.type === 'antitank') {
        const targets = candidates.slice(0, hero.cleaveTargets);
        if (hero.type === 'vanguard') {
          this.sound.playShotgun(isCrit);
        } else {
          this.sound.playRocket(isCrit);
        }
        for (const t of targets) {
          this.damageEnemy(t, dmg, isCrit, { armorPierce: hero.armorPierce || 0, isRanged: false });
          this.effects.push({
            type: 'blast',
            x: t.x,
            y: t.y,
            maxRadius: hero.type === 'antitank' ? 30 : 18,
            color: hero.type === 'antitank' ? '#fb923c' : '#7dd3fc',
            alpha: 0.85,
            duration: 0.2,
            elapsed: 0
          });
        }
      } else {
        this.sound.playSniper(isCrit);
        if (hero.type === 'sniper') {
          // 저격수 즉발 고속 레이저 트레이서 효과
          this.effects.push({
            type: 'beam',
            x1: hero.x + hero.facing * 14,
            y1: hero.y - 4,
            x2: primary.x,
            y2: primary.y,
            color: isCrit ? '#fde047' : '#4ade80',
            alpha: 0.8,
            duration: 0.12,
            elapsed: 0
          });
        }
        this.projectiles.push({
          kind: 'enemyHit',
          x: hero.x + hero.facing * 12,
          y: hero.y - 6,
          targetEnemyId: primary.uid,
          tx: primary.x,
          ty: primary.y,
          speed: hero.type === 'sniper' ? 760 : 460,
          value: dmg,
          isCrit,
          isRanged: hero.type === 'sniper',
          armorPierce: hero.armorPierce || 0,
          color: hero.type === 'sniper' ? '#4ade80' : '#fef08a'
        });
      }

      hero.attackCooldown = hero.baseAttackInterval;
    }
  }

  updateEnemies(dt) {
    const C = CONFIG.CANVAS;

    for (const enemy of this.enemies) {
      if (enemy.hp <= 0) continue;
      if (enemy.attackAnim > 0) enemy.attackAnim = Math.max(0, enemy.attackAnim - dt);

      if (enemy.stunTimer > 0) {
        enemy.stunTimer = Math.max(0, enemy.stunTimer - dt);
        continue;
      }
      if (enemy.slowTimer > 0) {
        enemy.slowTimer = Math.max(0, enemy.slowTimer - dt);
      }

      // 보스 고유 전술 패턴
      if (enemy.skillType) {
        enemy.skillTimer -= dt;
        if (enemy.skillTimer <= 0) {
          enemy.skillTimer = enemy.skillInterval;
          this.executeBossSkill(enemy);
        }
      }

      // 1. 현재 저지 중인 아군 유효성 확인
      let blocker = enemy.blockedById
        ? this.heroes.find((h) => h.uid === enemy.blockedById && h.hp > 0)
        : null;

      if (!blocker) {
        enemy.blockedById = null;
        // 같은 차선 · 같은 구역(서부/동부) 전방 아군 탐색
        const laneHeroes = this.heroes
          .filter((h) => h.lane === enemy.lane && h.side === enemy.side && h.hp > 0)
          .sort((a, b) => (enemy.side === 'west' ? a.x - b.x : b.x - a.x));

        for (const h of laneHeroes) {
          const distAhead = (h.x - enemy.x) * enemy.dir;
          if (distAhead >= -14 && distAhead <= 38) {
            const cap = this.getHeroBlockCapacity(h);
            const load = this.getHeroCurrentBlockLoad(h.uid);
            if (load + enemy.blockWeight <= cap) {
              enemy.blockedById = h.uid;
              blocker = h;
              enemy.x = h.x - enemy.dir * 30;
              break;
            }
          }
        }
      }

      // 2. 공격 대상 탐색 (저지 중이거나 원거리 적의 사거리 내 같은 구역 전방 아군)
      let attackTarget = blocker;
      if (!attackTarget && enemy.range > 60) {
        const sameLaneHeroes = this.heroes
          .filter(
            (h) =>
              h.hp > 0 &&
              h.side === enemy.side &&
              h.lane === enemy.lane &&
              (h.x - enemy.x) * enemy.dir > 0 &&
              Math.abs(h.x - enemy.x) <= enemy.range
          )
          .sort((a, b) => (enemy.side === 'west' ? a.x - b.x : b.x - a.x));

        if (sameLaneHeroes.length > 0) {
          attackTarget = sameLaneHeroes[0];
        } else {
          const nearHeroes = this.heroes
            .filter(
              (h) =>
                h.hp > 0 &&
                h.side === enemy.side &&
                (h.x - enemy.x) * enemy.dir > 0 &&
                getDistance(enemy.x, enemy.y, h.x, h.y) <= enemy.range
            )
            .sort((a, b) => (enemy.side === 'west' ? a.x - b.x : b.x - a.x));
          if (nearHeroes.length > 0) {
            attackTarget = nearHeroes[0];
          }
        }
      }

      if (attackTarget) {
        enemy.attackCooldown -= dt;
        if (enemy.attackCooldown <= 0) {
          enemy.attackAnim = 0.24;
          if (enemy.range > 60 && !blocker) {
            this.projectiles.push({
              kind: 'heroHit',
              side: enemy.side,
              lane: enemy.lane,
              x: enemy.x + enemy.dir * 12,
              y: enemy.y - 6,
              targetHeroId: attackTarget.uid,
              tx: attackTarget.x,
              ty: attackTarget.y,
              speed: 370,
              value: enemy.atk,
              isRocket: enemy.type === 'artillery' || enemy.type === 'rpg_trooper',
              color: '#f87171'
            });
          } else {
            this.damageHero(attackTarget, enemy.atk);
          }
          enemy.attackCooldown = enemy.attackInterval;
        }
      }

      // 3. 저지되지 않은 적은 중앙 도시 사령부를 향해 전진
      if (!blocker && (!attackTarget || (enemy.range > 60 && enemy.attackAnim <= 0))) {
        const advanceFactor = attackTarget ? 0.55 : 1;
        const speed = enemy.speed * advanceFactor * (enemy.slowTimer > 0 ? 1 - enemy.slowRatio : 1);
        enemy.x += enemy.dir * speed * dt;

        const breached =
          (enemy.side === 'west' && enemy.x >= C.westBaseLineX) ||
          (enemy.side === 'east' && enemy.x <= C.eastBaseLineX);

        if (breached) {
          const impactX = enemy.side === 'west' ? C.westBaseLineX : C.eastBaseLineX;
          const isInvincible = this.potionBuffs.invincibleTimer > 0;
          enemy.hp = 0;
          enemy.breached = true;

          if (isInvincible) {
            this.addFloatingText(impactX, enemy.y - 18, '🛡️ APS 방어!', '#fde047');
            this.effects.push({
              type: 'ring',
              x: impactX,
              y: enemy.y,
              radius: 10,
              maxRadius: 48,
              color: '#facc15',
              alpha: 0.9,
              duration: 0.35,
              elapsed: 0
            });
          } else {
            this.baseHp = Math.max(0, this.baseHp - enemy.baseDamage);
            this.addFloatingText(impactX, enemy.y - 18, `🏢 -${enemy.baseDamage}`, '#ef4444');
            this.sound.playBaseHit();
            this.effects.push({
              type: 'blast',
              x: impactX,
              y: enemy.y,
              maxRadius: 42,
              color: '#ef4444',
              alpha: 0.92,
              duration: 0.38,
              elapsed: 0
            });
          }
        }
      }
    }
  }

  executeBossSkill(boss) {
    const scfg = boss.skillCfg;
    const scale = boss.atkScale || 1;
    this.sound.playBossShockwave();

    if (scfg.skillType === 'repairPulse') {
      const healAmt = Math.round(boss.maxHp * scfg.selfHealRatio);
      boss.hp = Math.min(boss.maxHp, boss.hp + healAmt);
      const dmg = Math.round(scfg.skillDamage * scale);
      this.effects.push({
        type: 'shockwave',
        x: boss.x,
        y: boss.y,
        radius: 18,
        maxRadius: scfg.skillRadius,
        color: '#10b981',
        alpha: 0.88,
        duration: 0.55,
        elapsed: 0
      });
      for (const h of this.heroes) {
        if (getDistance(boss.x, boss.y, h.x, h.y) <= scfg.skillRadius) {
          this.damageHero(h, dmg);
        }
      }
      this.addFloatingText(boss.x, boss.y - 40, `🔧 나노수리 +${healAmt}!`, '#34d399');
    } else if (scfg.skillType === 'droneSwarm') {
      for (const ally of this.enemies) {
        if (ally.hp > 0 && getDistance(boss.x, boss.y, ally.x, ally.y) <= scfg.skillRadius) {
          ally.hp = Math.min(ally.maxHp, ally.hp + Math.round(ally.maxHp * scfg.allyHealRatio));
        }
      }
      this.effects.push({
        type: 'shockwave',
        x: boss.x,
        y: boss.y,
        radius: 16,
        maxRadius: scfg.skillRadius,
        color: '#a855f7',
        alpha: 0.85,
        duration: 0.52,
        elapsed: 0
      });
      for (const sType of scfg.summonList) {
        const lane = clamp(boss.lane + (Math.random() < 0.5 ? 0 : Math.random() < 0.5 ? -1 : 1), 0, CONFIG.CANVAS.lanes - 1);
        this.spawnNextEnemy(sType, lane, boss.side, boss.x - boss.dir * 26);
      }
      this.addFloatingText(boss.x, boss.y - 40, '📡 무인 드론 사출!', '#c084fc');
    } else if (scfg.skillType === 'thermobaric' || scfg.skillType === 'cryoBarrage') {
      const dmg = Math.round(scfg.skillDamage * scale);
      const isCryo = scfg.skillType === 'cryoBarrage';
      this.effects.push({
        type: 'shockwave',
        x: boss.x,
        y: boss.y,
        radius: 20,
        maxRadius: scfg.skillRadius,
        color: isCryo ? '#06b6d4' : '#f97316',
        alpha: 0.92,
        duration: 0.55,
        elapsed: 0
      });
      for (const h of this.heroes) {
        if (getDistance(boss.x, boss.y, h.x, h.y) <= scfg.skillRadius) {
          this.damageHero(h, dmg);
        }
      }
      this.addFloatingText(boss.x, boss.y - 40, isCryo ? '❄️ 극저온 미사일!' : '🔥 열압력 폭발!', isCryo ? '#22d3ee' : '#fb923c');
    } else if (scfg.skillType === 'cruiseStrike') {
      const dmg = Math.round(scfg.skillDamage * scale);
      this.effects.push({
        type: 'shockwave',
        x: boss.x,
        y: boss.y,
        radius: 20,
        maxRadius: scfg.skillRadius,
        color: '#dc2626',
        alpha: 0.92,
        duration: 0.58,
        elapsed: 0
      });
      for (const h of this.heroes) {
        if (getDistance(boss.x, boss.y, h.x, h.y) <= scfg.skillRadius) {
          this.damageHero(h, dmg);
        }
      }
      // 유도 순항 미사일 3발 낙하 (양측 전선 랜덤 아군 타격)
      const targets = [...this.heroes].sort(() => Math.random() - 0.5).slice(0, scfg.missileCount || 3);
      const mDmg = Math.round((scfg.missileDamage || 85) * scale);
      for (const t of targets) {
        this.damageHero(t, mDmg);
        this.effects.push({
          type: 'blast',
          x: t.x,
          y: t.y,
          maxRadius: 42,
          color: '#ef4444',
          alpha: 0.92,
          duration: 0.4,
          elapsed: 0
        });
      }
      this.addFloatingText(boss.x, boss.y - 44, '🚀 순항 미사일 폭격!', '#f87171');
    }
  }

  damageEnemy(enemy, rawDamage, isCrit = false, options = {}) {
    if (enemy.hp <= 0) return;
    const pierce = options.armorPierce || 0;
    const effectiveDef = enemy.def * (1 - pierce);
    let dmg = Math.max(4, Math.round(rawDamage - effectiveDef));
    if (options.isRanged && enemy.rangedResist > 0) {
      dmg = Math.max(3, Math.round(dmg * (1 - enemy.rangedResist)));
    }
    enemy.hp -= dmg;
    this.addFloatingText(
      enemy.x + (Math.random() * 14 - 7),
      enemy.y - enemy.radius - 6,
      isCrit ? `💥${dmg}` : `${dmg}`,
      isCrit ? '#fde047' : '#f8fafc'
    );
  }

  damageHero(hero, rawDamage) {
    if (hero.hp <= 0) return;
    if (this.potionBuffs.invincibleTimer > 0) {
      this.addFloatingText(hero.x, hero.y - 18, '🛡️ 무적', '#fde047');
      return;
    }
    let dmg = Math.max(3, rawDamage - hero.def);
    if (hero.shieldBuffTimer > 0) {
      dmg = Math.max(2, Math.round(dmg * (1 - CONFIG.SKILLS[0].damageReduction)));
    }
    hero.hp -= dmg;
    this.addFloatingText(hero.x, hero.y - 16, `-${dmg}`, '#f87171');
  }

  updateProjectiles(dt) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      let target = null;

      if (p.kind === 'enemyHit') {
        target = this.enemies.find((e) => e.uid === p.targetEnemyId && e.hp > 0);
      } else {
        target = this.heroes.find((h) => h.uid === p.targetHeroId && h.hp > 0);
      }

      if (target) {
        p.tx = target.x;
        p.ty = target.y;
      }

      const dx = p.tx - p.x;
      const dy = p.ty - p.y;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;

      if (dist <= step + 8) {
        if (p.kind === 'heal' && target) {
          target.hp = Math.min(target.maxHp, target.hp + p.value);
          this.addFloatingText(target.x, target.y - 20, `+${p.value}`, '#4ade80');
        } else if (p.kind === 'enemyHit' && target) {
          this.damageEnemy(target, p.value, p.isCrit, {
            armorPierce: p.armorPierce || 0,
            isRanged: p.isRanged
          });
        } else if (p.kind === 'heroHit' && target) {
          // 같은 차선 전열 기갑방패병이 대신 탄환 차단
          let victim = target;
          if (target.type !== 'vanguard') {
            const shielder = this.heroes.find(
              (h) =>
                h.type === 'vanguard' &&
                h.hp > 0 &&
                h.side === target.side &&
                h.lane === target.lane &&
                (target.side === 'west' ? h.x < target.x : h.x > target.x)
            );
            if (shielder) victim = shielder;
          }
          this.damageHero(victim, p.value);
        }
        this.projectiles.splice(i, 1);
      } else {
        p.x += (dx / dist) * step;
        p.y += (dy / dist) * step;
      }
    }
  }

  updateEffects(dt) {
    for (let i = this.effects.length - 1; i >= 0; i--) {
      this.effects[i].elapsed += dt;
      if (this.effects[i].elapsed >= this.effects[i].duration) {
        this.effects.splice(i, 1);
      }
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      this.floatingTexts[i].elapsed += dt;
      if (this.floatingTexts[i].elapsed >= this.floatingTexts[i].duration) {
        this.floatingTexts.splice(i, 1);
      }
    }
  }

  addFloatingText(x, y, text, color) {
    if (this.floatingTexts.length > 60) this.floatingTexts.shift();
    this.floatingTexts.push({ x, y, text, color, elapsed: 0, duration: 0.72 });
  }

  cleanupEntities() {
    let heroDied = false;
    for (let i = this.heroes.length - 1; i >= 0; i--) {
      if (this.heroes[i].hp <= 0) {
        this.releaseBlockedEnemies(this.heroes[i].uid);
        this.effects.push({
          type: 'blast',
          x: this.heroes[i].x,
          y: this.heroes[i].y,
          maxRadius: 28,
          color: '#ef4444',
          alpha: 0.85,
          duration: 0.3,
          elapsed: 0
        });
        this.heroes.splice(i, 1);
        heroDied = true;
      }
    }
    if (heroDied) {
      this.refreshAllHeroStats(false);
    }

    const goldMult = this.potionBuffs.goldRushTimer > 0 ? 2 : 1;
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      if (e.hp <= 0) {
        if (!e.breached) {
          const reward = e.goldReward * goldMult;
          this.gold += reward;
          this.stats.goldEarned += reward;
          this.stats.kills++;
          this.cost = Math.min(this.maxCost, this.cost + e.costReward);
          this.effects.push({
            type: 'blast',
            x: e.x,
            y: e.y,
            maxRadius: e.isBoss ? 68 : 26,
            color: e.isBoss ? '#f97316' : '#fbbf24',
            alpha: 0.9,
            duration: e.isBoss ? 0.5 : 0.25,
            elapsed: 0
          });
        }
        this.enemies.splice(i, 1);
      }
    }
  }

  onWaveCleared() {
    const waveCfg = CONFIG.WAVES[this.waveIndex];
    this.phase = 'between';
    this.sound.playWaveClear();

    const bonusGold = waveCfg.clearGold;
    this.gold += bonusGold;
    this.stats.goldEarned += bonusGold;

    // 웨이브 클리어 시 생존 아군 자동 정비 회복
    for (const h of this.heroes) {
      h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * CONFIG.ECONOMY.waveClearHealRatio));
    }

    if (this.waveIndex + 1 >= CONFIG.WAVES.length) {
      this.finishGame(true);
      return;
    }

    this.openUpgradeModal(true, bonusGold);
  }

  /**
   * ============================================================================
   * 업그레이드 · 보급 상점 · 책갈피 · 도감 모달
   * ============================================================================
   */
  computeBaseMaxHp(baseLv) {
    return CONFIG.BASE.initialMaxHp + (baseLv - 1) * CONFIG.BASE.upgradeHpBonus;
  }

  getUpgradeCost(targetKey, lvOverride = null) {
    const lv = lvOverride !== null ? lvOverride : this.levels[targetKey];
    const u = CONFIG.UPGRADES;
    if (targetKey === 'base') {
      return Math.round(u.baseUpgradeCost + (lv - 1) * u.baseCostStep + Math.pow(lv - 1, 1.55) * 4.2);
    }
    return Math.round(u.heroBaseCost + (lv - 1) * u.heroCostStep + Math.pow(lv - 1, 1.55) * 4.0);
  }

  getBulkUpgradeInfo(targetKey, maxSteps = 5) {
    let lv = this.levels[targetKey];
    let totalCost = 0;
    let steps = 0;
    while (steps < maxSteps && lv < CONFIG.UPGRADES.maxLevel) {
      totalCost += this.getUpgradeCost(targetKey, lv);
      lv++;
      steps++;
    }
    return { steps, totalCost };
  }

  buyUpgrade(targetKey, count = 1) {
    let upgraded = 0;
    for (let i = 0; i < count; i++) {
      if (this.levels[targetKey] >= CONFIG.UPGRADES.maxLevel) break;
      const cost = this.getUpgradeCost(targetKey);
      if (this.gold < cost) break;
      this.gold -= cost;
      this.levels[targetKey]++;
      upgraded++;

      if (targetKey === 'base') {
        const newMax = this.computeBaseMaxHp(this.levels.base);
        const healAmt = Math.round(newMax * CONFIG.BASE.upgradeHealRatio);
        this.baseMaxHp = newMax;
        this.baseHp = Math.min(this.baseMaxHp, this.baseHp + healAmt);
        this.maxCost = CONFIG.ECONOMY.maxCost + (this.levels.base - 1) * CONFIG.BASE.upgradeMaxCostBonus;
      }
    }

    if (upgraded > 0) {
      this.refreshAllHeroStats(true);
      this.sound.playUpgrade();
      this.renderUpgradeCards();
      this.updateDynamicUI();
    } else {
      this.sound.playError();
    }
  }

  openUpgradeModal(justCleared, bonusGold = 0) {
    const waveCfg = CONFIG.WAVES[this.waveIndex];
    this.dom.upgradeModalTitle.textContent = justCleared
      ? `🎖️ WAVE ${waveCfg.wave} 방어 성공!`
      : `🔧 작전 정비 (다음: WAVE ${waveCfg.wave + 1})`;
    this.dom.upgradeModalReward.textContent = justCleared
      ? `클리어 보상으로 작전 자금 $${bonusGold}을 확보했습니다! 좌·우 방어 병력과 사령부를 강화하세요.`
      : '병과 장비를 업그레이드하거나 전술 보급품을 준비한 뒤 출격하세요.';
    this.renderUpgradeCards();
    this.dom.upgradeModal.classList.remove('hidden');
  }

  renderUpgradeCards() {
    this.dom.modalGoldText.textContent = `$${this.gold}`;
    const targets = [
      ...HERO_ORDER.map((id) => ({
        key: id,
        title: `${CONFIG.HEROES[id].emoji} ${CONFIG.HEROES[id].name}`,
        desc: `Lv.${this.levels[id]} → 화력·체력·장갑 강화 (25/50/75 외형 진화)`
      })),
      {
        key: 'base',
        title: '🏢 도시 사령부',
        desc: `내구도 +${CONFIG.BASE.upgradeHpBonus}, 긴급 수리, 보급 가속 · ${CONFIG.BASE.unitCapStepLevels}Lv마다 최대 병력 +1`
      }
    ];

    this.dom.upgradeList.innerHTML = targets
      .map((t) => {
        const lv = this.levels[t.key];
        const isMax = lv >= CONFIG.UPGRADES.maxLevel;
        const cost1 = this.getUpgradeCost(t.key);
        const bulk = this.getBulkUpgradeInfo(t.key, 5);
        return `
          <div class="upgrade-card">
            <div class="upgrade-card-head">
              <span class="upgrade-card-title">${t.title}</span>
              <span class="upgrade-lv-pill">Lv.${lv}</span>
            </div>
            <div class="upgrade-card-desc">${t.desc}</div>
            <div class="upgrade-btn-row">
              <button class="upgrade-buy-btn" type="button" data-key="${t.key}" data-step="1" ${isMax || this.gold < cost1 ? 'disabled' : ''}>
                ${isMax ? 'MAX' : `+1 ($${cost1})`}
              </button>
              <button class="upgrade-buy-btn bulk" type="button" data-key="${t.key}" data-step="${bulk.steps}" ${isMax || bulk.steps < 2 || this.gold < bulk.totalCost ? 'disabled' : ''}>
                ${isMax ? 'MAX' : `+${bulk.steps} ($${bulk.totalCost})`}
              </button>
            </div>
          </div>
        `;
      })
      .join('');

    this.dom.upgradeList.querySelectorAll('.upgrade-buy-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.buyUpgrade(btn.dataset.key, Number(btn.dataset.step));
      });
    });
  }

  getShopItemPrice(item) {
    return Math.round(item.basePrice * (1 + this.waveIndex * 0.085));
  }

  openShopModal() {
    if (!this.paused && this.phase === 'combat') {
      this.paused = true;
      this.pausedByModal = true;
    }
    this.renderShopItems();
    this.dom.shopModal.classList.remove('hidden');
  }

  closeShopModal() {
    this.dom.shopModal.classList.add('hidden');
    if (this.pausedByModal) {
      this.paused = false;
      this.pausedByModal = false;
    }
    this.updateDynamicUI();
  }

  renderShopItems() {
    this.dom.shopGoldText.textContent = `$${this.gold}`;
    this.dom.shopItemList.innerHTML = SHOP_ITEMS.map((item) => {
      const stock = this.potions[item.id] || 0;
      const price = this.getShopItemPrice(item);
      const canBuy = stock < item.maxStack && this.gold >= price;
      return `
        <div class="shop-item-card">
          <div class="shop-item-top">
            <span class="shop-item-name">${item.icon} ${item.name}</span>
            <span class="shop-item-stock ${stock > 0 ? 'has-stock' : ''}">${stock} / ${item.maxStack}</span>
          </div>
          <div class="shop-item-desc">${item.desc}</div>
          <div class="shop-item-meta">단축키 [${item.key}] · 지속 ${item.duration}초</div>
          <div class="shop-item-actions">
            <button class="shop-buy-btn" type="button" data-buy="${item.id}" ${canBuy ? '' : 'disabled'}>
              ${stock >= item.maxStack ? '최대 보유' : `보급 구매 ($${price})`}
            </button>
            <button class="shop-use-btn" type="button" data-use="${item.id}" ${stock > 0 && this.phase !== 'ended' ? '' : 'disabled'}>
              사용
            </button>
          </div>
        </div>
      `;
    }).join('');

    this.dom.shopItemList.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => this.buyShopItem(btn.dataset.buy));
    });
    this.dom.shopItemList.querySelectorAll('[data-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.usePotion(btn.dataset.use);
        this.renderShopItems();
      });
    });
  }

  buyShopItem(itemId) {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return;
    const price = this.getShopItemPrice(item);
    if ((this.potions[itemId] || 0) >= item.maxStack || this.gold < price) {
      this.sound.playError();
      return;
    }
    this.gold -= price;
    this.potions[itemId] = (this.potions[itemId] || 0) + 1;
    this.sound.playUpgrade();
    this.renderShopItems();
    this.updateDynamicUI();
  }

  usePotion(itemId) {
    if (this.phase === 'ended') return;
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item || (this.potions[itemId] || 0) <= 0) {
      this.sound.playError();
      return;
    }

    this.potions[itemId]--;
    this.stats.itemsUsed++;

    if (itemId === 'hpBoost') {
      this.potionBuffs.hpBoostTimer = Math.max(this.potionBuffs.hpBoostTimer, item.duration);
      this.refreshAllHeroStats(true);
      for (const h of this.heroes) {
        h.hp = Math.min(h.maxHp, h.hp + Math.round(h.maxHp * 0.6));
      }
      this.baseHp = Math.min(this.baseMaxHp, this.baseHp + Math.round(this.baseMaxHp * 0.25));
      this.sound.playSkill('4');
      this.showToast('🧰 야전 긴급 수리 키트 발동! 전군 회복 + 최대체력 35% 증폭!');
    } else if (itemId === 'invincible') {
      this.potionBuffs.invincibleTimer = Math.max(this.potionBuffs.invincibleTimer, item.duration);
      this.sound.playSkill('1');
      this.showToast('🛡️ 전술 능동방어막(APS) 가동! 6초간 모든 피해 완전 차단!');
    } else if (itemId === 'frenzy') {
      this.potionBuffs.frenzyTimer = Math.max(this.potionBuffs.frenzyTimer, item.duration);
      this.sound.playSkill('3');
      this.showToast('🔥 화력 오버드라이브! 8초간 공격력·연사·치명 폭발 강화!');
    } else if (itemId === 'freeze') {
      this.sound.playEmp();
      for (const e of this.enemies) {
        e.stunTimer = Math.max(e.stunTimer, item.duration);
        e.slowTimer = Math.max(e.slowTimer, item.duration + 4);
        e.slowRatio = 0.4;
      }
      this.effects.push({
        type: 'shockwave',
        x: CONFIG.CANVAS.hqCenterX,
        y: 275,
        radius: 30,
        maxRadius: 640,
        color: '#38bdf8',
        alpha: 0.9,
        duration: 0.6,
        elapsed: 0
      });
      this.showToast('⚡ 광역 EMP 충격탄 작렬! 양쪽 고속도로 적군 4.5초 마비!');
    } else if (itemId === 'manaSurge') {
      this.cost = Math.min(this.maxCost, this.cost + 25);
      this.potionBuffs.manaSurgeTimer = Math.max(this.potionBuffs.manaSurgeTimer, item.duration);
      this.sound.playDeploy();
      this.showToast('🪂 긴급 공수 보급 완료! 보급 포인트 +25 및 10초간 2배 회복!');
    } else if (itemId === 'goldRush') {
      this.potionBuffs.goldRushTimer = Math.max(this.potionBuffs.goldRushTimer, item.duration);
      for (const k of ['1', '2', '3', '4']) {
        this.skillCooldowns[k] *= 0.5;
      }
      this.sound.playUpgrade();
      this.showToast('💵 전시 특별 예산 승인! 15초간 자금 2배 + 스킬 쿨타임 50% 단축!');
    }

    this.updateDynamicUI();
  }

  /**
   * ============================================================================
   * 책갈피 (3슬롯 영구 체크포인트 저장 / 회귀)
   * ============================================================================
   */
  loadBookmarksFromStorage() {
    try {
      const raw = localStorage.getItem(BOOKMARK_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.from({ length: BOOKMARK_SLOT_COUNT }, (_, i) => parsed[i] || null);
    } catch (_) {
      return Array.from({ length: BOOKMARK_SLOT_COUNT }, () => null);
    }
  }

  saveBookmarksToStorage() {
    try {
      localStorage.setItem(BOOKMARK_STORAGE_KEY, JSON.stringify(this.bookmarks));
    } catch (_) {}
  }

  getLatestBookmarkSlot() {
    let bestIdx = null;
    let bestTs = 0;
    this.bookmarks.forEach((b, idx) => {
      if (b && b.savedAt > bestTs) {
        bestTs = b.savedAt;
        bestIdx = idx;
      }
    });
    return bestIdx;
  }

  syncBookmarkButtons() {
    const hasAny = this.getLatestBookmarkSlot() !== null;
    this.dom.menuResumeBookmarkBtn.classList.toggle('hidden', !hasAny);
    this.dom.endReturnBookmarkBtn.classList.toggle('hidden', !hasAny);
    this.dom.endOpenBookmarksBtn.classList.toggle('hidden', !hasAny);
  }

  openBookmarkModal() {
    if (!this.paused && this.phase === 'combat') {
      this.paused = true;
      this.pausedByModal = true;
    }
    this.renderBookmarkSlots();
    this.dom.bookmarkModal.classList.remove('hidden');
  }

  closeBookmarkModal() {
    this.dom.bookmarkModal.classList.add('hidden');
    if (this.pausedByModal) {
      this.paused = false;
      this.pausedByModal = false;
    }
  }

  saveBookmark(slotIdx) {
    const saveWave = this.phase === 'between' ? Math.min(CONFIG.WAVES.length - 1, this.waveIndex + 1) : this.waveIndex;
    this.bookmarks[slotIdx] = {
      savedAt: Date.now(),
      waveIndex: saveWave,
      gold: this.gold,
      cost: Math.round(this.cost),
      baseHp: Math.round(this.baseHp),
      levels: { ...this.levels },
      potions: { ...this.potions },
      stats: { ...this.stats },
      heroes: this.heroes.map((h) => ({
        type: h.type,
        lane: h.lane,
        col: h.col,
        hpRatio: clamp(h.hp / Math.max(1, h.maxHp), 0.25, 1)
      }))
    };
    this.saveBookmarksToStorage();
    this.syncBookmarkButtons();
    this.renderBookmarkSlots();
    this.sound.playUpgrade();
    this.showToast(`🔖 책갈피 ${slotIdx + 1}번 슬롯에 WAVE ${saveWave + 1} 상태를 저장했습니다!`);
  }

  loadBookmark(slotIdx) {
    const data = this.bookmarks[slotIdx];
    if (!data) return;

    this.resetState();
    this.levels = { ...this.levels, ...(data.levels || {}) };
    this.baseMaxHp = this.computeBaseMaxHp(this.levels.base);
    this.baseHp = clamp(data.baseHp || this.baseMaxHp, 1, this.baseMaxHp);
    this.maxCost = CONFIG.ECONOMY.maxCost + (this.levels.base - 1) * CONFIG.BASE.upgradeMaxCostBonus;
    this.cost = clamp(data.cost || CONFIG.ECONOMY.initialCost, 0, this.maxCost);
    this.gold = data.gold || 0;
    this.potions = { ...this.potions, ...(data.potions || {}) };
    this.stats = { ...this.stats, ...(data.stats || {}) };

    for (const hData of data.heroes || []) {
      const cfg = CONFIG.HEROES[hData.type];
      if (!cfg) continue;
      const center = getTileCenter(hData.lane, hData.col);
      const base = this.computeHeroBaseStats(hData.type);
      this.heroes.push({
        uid: this.uidCounter++,
        type: hData.type,
        name: cfg.name,
        color: cfg.color,
        cost: cfg.cost,
        lane: hData.lane,
        col: hData.col,
        side: center.side,
        facing: center.side === 'west' ? -1 : 1,
        x: center.x,
        y: center.y,
        maxHp: base.maxHp,
        hp: Math.round(base.maxHp * (hData.hpRatio || 1)),
        atk: base.atk,
        def: base.def,
        heal: base.heal,
        range: base.range,
        blockCount: base.blockCount,
        cleaveTargets: base.cleaveTargets,
        critChance: base.critChance,
        critMultiplier: base.critMultiplier,
        armorPierce: base.armorPierce,
        baseAttackInterval: base.attackInterval,
        healTargets: base.healTargets,
        attackCooldown: 0.15,
        attackAnim: 0,
        shieldBuffTimer: 0
      });
    }

    this.refreshAllHeroStats(false);
    this.dom.bookmarkModal.classList.add('hidden');
    this.paused = false;
    this.pausedByModal = false;
    this.startWave(clamp(data.waveIndex || 0, 0, CONFIG.WAVES.length - 1));
    this.showToast(`🔖 책갈피 ${slotIdx + 1}번 시점(WAVE ${(data.waveIndex || 0) + 1})으로 복귀했습니다!`);
  }

  deleteBookmark(slotIdx) {
    this.bookmarks[slotIdx] = null;
    this.saveBookmarksToStorage();
    this.syncBookmarkButtons();
    this.renderBookmarkSlots();
  }

  renderBookmarkSlots() {
    this.dom.bookmarkSlotList.innerHTML = this.bookmarks
      .map((slot, idx) => {
        if (!slot) {
          return `
            <div class="bookmark-slot-card">
              <div class="bookmark-slot-info">
                <div class="bookmark-slot-title">슬롯 ${idx + 1} · 비어 있음</div>
                <div class="bookmark-slot-meta">현재 작전 상태를 체크포인트로 저장할 수 있습니다.</div>
              </div>
              <div class="bookmark-slot-actions">
                <button class="primary-btn" type="button" data-bm-save="${idx}">💾 현재 상태 저장</button>
              </div>
            </div>
          `;
        }
        const timeStr = new Date(slot.savedAt).toLocaleString('ko-KR');
        const lvSummary = `방패 Lv.${slot.levels.vanguard} · 대전차 Lv.${slot.levels.antitank} · 저격 Lv.${slot.levels.sniper} · 의무 Lv.${slot.levels.medic} · HQ Lv.${slot.levels.base}`;
        return `
          <div class="bookmark-slot-card is-filled">
            <div class="bookmark-slot-info">
              <div class="bookmark-slot-title">슬롯 ${idx + 1} · WAVE ${slot.waveIndex + 1} · 💵 $${slot.gold} · 🪖 ${(slot.heroes || []).length}기</div>
              <div class="bookmark-slot-meta">${lvSummary}</div>
              <div class="bookmark-slot-time">저장 시각: ${escapeHtml(timeStr)}</div>
            </div>
            <div class="bookmark-slot-actions">
              <button class="primary-btn" type="button" data-bm-load="${idx}">⏮️ 회귀</button>
              <button class="secondary-btn" type="button" data-bm-save="${idx}">💾 덮어쓰기</button>
              <button class="danger-btn" type="button" data-bm-del="${idx}">삭제</button>
            </div>
          </div>
        `;
      })
      .join('');

    this.dom.bookmarkSlotList.querySelectorAll('[data-bm-save]').forEach((b) =>
      b.addEventListener('click', () => this.saveBookmark(Number(b.dataset.bmSave)))
    );
    this.dom.bookmarkSlotList.querySelectorAll('[data-bm-load]').forEach((b) =>
      b.addEventListener('click', () => this.loadBookmark(Number(b.dataset.bmLoad)))
    );
    this.dom.bookmarkSlotList.querySelectorAll('[data-bm-del]').forEach((b) =>
      b.addEventListener('click', () => this.deleteBookmark(Number(b.dataset.bmDel)))
    );
  }

  /**
   * ============================================================================
   * 작전 브리핑 / 병과 / 시너지 / 적군 병기 도감 모달
   * ============================================================================
   */
  openGameMenu(tab = 'story', isInitialLaunch = false) {
    this.menuOpenedInitial = isInitialLaunch;
    if (!this.paused && this.phase === 'combat') {
      this.paused = true;
      this.pausedByModal = true;
    }
    this.renderMenuTab(tab);
    this.dom.gameMenuModal.classList.remove('hidden');
  }

  closeGameMenu() {
    this.customizer.editingTarget = null;
    this.dom.gameMenuModal.classList.add('hidden');
    if (this.menuOpenedInitial) {
      this.menuOpenedInitial = false;
      this.sound.unlock();
      if (this.phase === 'prep') {
        this.startWave(0);
      }
    } else if (this.pausedByModal) {
      this.paused = false;
      this.pausedByModal = false;
    }
  }

  renderMenuTab(tab) {
    this.menuActiveTab = tab;
    this.dom.menuTabs.querySelectorAll('.menu-tab-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });

    const box = this.dom.menuTabContent;
    if (tab === 'story') {
      const roadmap = CONFIG.CHAPTERS.map(
        (ch) => `<div class="chapter-chip"><b>${ch.chapter}장 (${(ch.chapter - 1) * 10 + 1}~${ch.chapter * 10})</b>${escapeHtml(ch.name)}</div>`
      ).join('');
      box.innerHTML = `
        <div class="story-banner">
          <h3>${escapeHtml(CONFIG.LORE.storyTitle)}</h3>
          <p>${escapeHtml(CONFIG.LORE.storyText)}</p>
        </div>
        <div class="info-two-col">
          <div class="info-panel">
            <h4>⚔️ 양면 방어 핵심 전술</h4>
            <ul class="info-list">
              <li><strong>좌·우 동시 침공:</strong> 적 기갑 부대가 <strong>서부 고속도로(좌)</strong>와 <strong>동부 고속도로(우)</strong> 양쪽에서 중앙 <strong>도시 사령부</strong>로 진격합니다.</li>
              <li><strong>전열·후열 배치:</strong> 바깥쪽 파란 타일에는 <strong>기갑방패병·대전차병</strong>을, 사령부 인접 초록 타일에는 <strong>특임저격수·의무드론병</strong>을 배치하세요.</li>
              <li><strong>교차 지원 사격:</strong> 사령부 바로 옆 후열의 저격수와 의무드론병은 긴 사거리로 <strong>반대편 전선까지 지원</strong>할 수 있습니다!</li>
              <li><strong>더블클릭 자동 투입:</strong> 병과 카드를 더블클릭하면 병력이 부족한 취약 전선에 자동으로 투입됩니다.</li>
            </ul>
          </div>
          <div class="info-panel">
            <h4>⌨️ 조작 및 단축키 안내</h4>
            <ul class="info-list">
              <li><strong>병력 배치 / 철수:</strong> 카드 선택 후 도로 타일 클릭 · 우클릭 또는 [철수 모드]로 보급 55% 회수</li>
              <li><strong>전술 지휘 스킬 [1 ~ 4]:</strong> 반응장갑 방벽 · 전술 정밀 포격 · 전선 일제 저격 · 긴급 보급 투하</li>
              <li><strong>보급품 퀵슬롯 [Q W E R T Y]:</strong> 수리키트 · 능동방어막(무적) · 오버드라이브 · 광역 EMP 등</li>
              <li><strong>편의 기능:</strong> [S] 보급상점 · [B] 책갈피 · [H] 도감 · [F] 전체화면 · [M] 음소거 · [Space] 정지</li>
            </ul>
          </div>
        </div>
        <div class="info-panel">
          <h4>🗺️ 10장 100단계 도시 수호 작전 로드맵</h4>
          <div class="chapter-roadmap">${roadmap}</div>
        </div>
      `;
    } else if (tab === 'heroes') {
      if (this.customizer.editingTarget && this.customizer.editingTarget.kind === 'hero') {
        this.customizer.renderEditor(box, 'hero', this.customizer.editingTarget.id);
        return;
      }

      const customCount = HERO_ORDER.filter((id) => this.customizer.isCustomized('hero', id)).length;
      box.innerHTML = `
        <div class="bestiary-toolbar">
          <div class="bestiary-toolbar-note">
            🛠️ <strong>아군 병과 커스텀 저장: ${customCount} / ${HERO_ORDER.length}종</strong> · 투명 PNG 그림·외부 사진으로 캐릭터를 자유롭게 변경할 수 있습니다.
          </div>
          <div class="bestiary-toolbar-actions">
            <button type="button" class="mini-action-btn danger-btn" id="resetAllHeroesBtn">🔄 아군 전체 초기화</button>
          </div>
        </div>
        <div class="guide-hero-grid">
          ${HERO_ORDER.map((id, idx) => {
            const cfg = CONFIG.HEROES[id];
            const guide = CONFIG.LORE.heroGuides[id];
            const skill = CONFIG.SKILLS[idx];
            const st = this.computeHeroBaseStats(id);
            const isCustom = this.customizer.isCustomized('hero', id);
            const hasImg = this.customizer.hasCustomImage('hero', id);
            const badge = hasImg
              ? '<span class="custom-badge">🖼️ 커스텀 그림</span>'
              : isCustom
                ? '<span class="custom-badge">✨ 커스텀</span>'
                : '';
            return `
              <div class="guide-hero-card ${isCustom ? 'custom-modified' : ''}">
                <div class="portrait-frame">
                  <canvas class="portrait-canvas" data-hero-portrait="${id}" width="78" height="78"></canvas>
                </div>
                <div class="guide-hero-body">
                  <div class="guide-hero-head">
                    <span class="guide-hero-title">${escapeHtml(cfg.emoji)} ${escapeHtml(cfg.name)}${badge}</span>
                    <span class="guide-role-pill">${escapeHtml(cfg.role)}</span>
                  </div>
                  <div class="guide-stat-chips">
                    <span class="guide-chip">⚡보급 ${cfg.cost}</span>
                    <span class="guide-chip">❤️HP ${st.maxHp}</span>
                    <span class="guide-chip">🔥ATK ${st.atk}</span>
                    <span class="guide-chip">🛡️DEF ${st.def}</span>
                    <span class="guide-chip">📏사거리 ${Math.round(st.range)}</span>
                    <span class="guide-chip">🚧저지 ${st.blockCount}</span>
                  </div>
                  <div class="guide-desc-text">${escapeHtml(guide.bio)} ${escapeHtml(guide.mechanics)}</div>
                  <div class="guide-skill-box"><strong>[${skill.key}] ${skill.icon} ${escapeHtml(skill.name)}:</strong> ${escapeHtml(skill.desc)}</div>
                  <div class="guide-perk-text">⭐ ${escapeHtml(guide.growth)}</div>
                  <div class="bestiary-card-actions">
                    <button type="button" class="mini-action-btn edit-btn" data-hero-edit="${id}">✏️ 수정 · 그림 적용</button>
                    <button type="button" class="mini-action-btn" data-hero-export="${id}">🖼️ PNG 저장</button>
                    ${isCustom ? `<button type="button" class="mini-action-btn danger-btn" data-hero-reset="${id}">↺ 복원</button>` : ''}
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;

      const resetAllBtn = box.querySelector('#resetAllHeroesBtn');
      if (resetAllBtn) {
        resetAllBtn.addEventListener('click', async () => {
          await this.customizer.resetAllCustomHeroes();
          this.renderMenuTab('heroes');
        });
      }
      box.querySelectorAll('[data-hero-portrait]').forEach((cv) => {
        this.renderer.renderHeroPortrait(cv, cv.dataset.heroPortrait, null, this.customizer);
      });
      box.querySelectorAll('[data-hero-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.customizer.editingTarget = { kind: 'hero', id: btn.dataset.heroEdit };
          this.renderMenuTab('heroes');
        });
      });
      box.querySelectorAll('[data-hero-export]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.heroExport;
          this.customizer.exportCharacterPng('hero', id, CONFIG.HEROES[id], this.customizer.getCustomImage('hero', id));
        });
      });
      box.querySelectorAll('[data-hero-reset]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await this.customizer.resetSingleCustomHero(btn.dataset.heroReset);
          this.renderMenuTab('heroes');
        });
      });
    } else if (tab === 'synergy') {
      box.innerHTML = `
        <div class="synergy-guide-grid">
          ${CONFIG.SYNERGIES.map((syn) => {
            const active = this.synergyMods.activeIds.includes(syn.id);
            return `
              <div class="synergy-guide-card ${active ? 'active' : ''}">
                <div class="guide-hero-head">
                  <span class="guide-hero-title">${escapeHtml(syn.name)}</span>
                  <span class="guide-role-pill">${active ? '✅ 활성 중' : '미활성'}</span>
                </div>
                <div class="guide-desc-text">${escapeHtml(syn.desc)}</div>
              </div>
            `;
          }).join('')}
        </div>
        <div class="info-panel">
          <h4>🔧 장비 Lv.100 육성 &amp; 외형 진화 단계</h4>
          <ul class="info-list">
            <li><strong>Lv.25 (전술 개량형):</strong> 강화 장갑판, 2연장 대전차포, 열화상 광학 조준경 등 외형 업그레이드</li>
            <li><strong>Lv.50 (차세대 첨단형):</strong> 에너지 방벽, 전자기 레일건, 트윈 나노 드론 및 전용 발광 오라 활성화</li>
            <li><strong>Lv.75~100 (최종 결전병기):</strong> 황금 지휘 오라 + 어깨 기관포/플라즈마 화기 등 최상위 현대전 병기 진화</li>
            <li><strong>도시 사령부 강화:</strong> 레벨업마다 사령부 내구도 +200, 즉각 수리, 보급 가속 및 8레벨마다 최대 배치 병력 +1 확장!</li>
          </ul>
        </div>
      `;
    } else if (tab === 'enemies') {
      if (this.customizer.editingTarget && this.customizer.editingTarget.kind === 'enemy') {
        this.customizer.renderEditor(box, 'enemy', this.customizer.editingTarget.id);
        return;
      }

      const allEnemies = Object.values(CONFIG.ENEMIES);
      const customCount = allEnemies.filter((e) => this.customizer.isCustomized('enemy', e.id)).length;
      box.innerHTML = `
        <div class="bestiary-toolbar">
          <div class="bestiary-toolbar-note">
            🛠️ <strong>적군·보스 커스텀 저장: ${customCount} / ${allEnemies.length}종</strong> · 투명 PNG 저장 후 수정하거나 외부 사진을 불러와 즉시 적용할 수 있습니다.
          </div>
          <div class="bestiary-toolbar-actions">
            <button type="button" class="mini-action-btn danger-btn" id="resetAllEnemiesBtn">🔄 적군 전체 초기화</button>
          </div>
        </div>
        <div class="enemy-guide-grid">
          ${allEnemies
            .map((e) => {
              const g = CONFIG.LORE.enemyGuides[e.id] || { role: '적군', desc: '' };
              const isCustom = this.customizer.isCustomized('enemy', e.id);
              const hasImg = this.customizer.hasCustomImage('enemy', e.id);
              const badge = hasImg
                ? '<span class="custom-badge">🖼️ 커스텀 그림</span>'
                : isCustom
                  ? '<span class="custom-badge">✨ 커스텀</span>'
                  : '';
              return `
                <div class="enemy-guide-card ${e.isBoss ? 'is-boss' : ''} ${isCustom ? 'custom-modified' : ''}">
                  <div class="portrait-frame">
                    <canvas class="portrait-canvas" data-enemy-portrait="${e.id}" width="78" height="78"></canvas>
                  </div>
                  <div class="guide-hero-body">
                    <div class="guide-hero-head">
                      <span class="guide-hero-title">${escapeHtml(e.emoji)} ${escapeHtml(e.name)}${badge}</span>
                      <span class="guide-role-pill ${e.isBoss ? 'boss' : ''}">${escapeHtml(g.role)}</span>
                    </div>
                    <div class="guide-stat-chips">
                      <span class="guide-chip">❤️HP ${e.maxHp}</span>
                      <span class="guide-chip">🔥ATK ${e.atk}</span>
                      <span class="guide-chip">🛡️DEF ${e.def}</span>
                      <span class="guide-chip">🚧저지필요 ${e.blockWeight}</span>
                      ${e.rangedResist > 0 ? `<span class="guide-chip">🎯원거리저항 ${Math.round(e.rangedResist * 100)}%</span>` : ''}
                    </div>
                    <div class="guide-desc-text">${escapeHtml(g.desc)}</div>
                    <div class="bestiary-card-actions">
                      <button type="button" class="mini-action-btn edit-btn" data-enemy-edit="${e.id}">✏️ 수정 · 그림 적용</button>
                      <button type="button" class="mini-action-btn" data-enemy-export="${e.id}">🖼️ PNG 저장</button>
                      ${isCustom ? `<button type="button" class="mini-action-btn danger-btn" data-enemy-reset="${e.id}">↺ 복원</button>` : ''}
                    </div>
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `;

      const resetAllBtn = box.querySelector('#resetAllEnemiesBtn');
      if (resetAllBtn) {
        resetAllBtn.addEventListener('click', async () => {
          await this.customizer.resetAllCustomEnemies();
          this.renderMenuTab('enemies');
        });
      }
      box.querySelectorAll('[data-enemy-portrait]').forEach((cv) => {
        this.renderer.renderEnemyPortrait(cv, CONFIG.ENEMIES[cv.dataset.enemyPortrait], this.customizer);
      });
      box.querySelectorAll('[data-enemy-edit]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.customizer.editingTarget = { kind: 'enemy', id: btn.dataset.enemyEdit };
          this.renderMenuTab('enemies');
        });
      });
      box.querySelectorAll('[data-enemy-export]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = btn.dataset.enemyExport;
          this.customizer.exportCharacterPng('enemy', id, CONFIG.ENEMIES[id], this.customizer.getCustomImage('enemy', id));
        });
      });
      box.querySelectorAll('[data-enemy-reset]').forEach((btn) => {
        btn.addEventListener('click', async () => {
          await this.customizer.resetSingleCustomEnemy(btn.dataset.enemyReset);
          this.renderMenuTab('enemies');
        });
      });
    }
  }

  finishGame(victory) {
    this.phase = 'ended';
    this.sound.playGameEnd(victory);
    this.dom.endTitle.textContent = victory ? '🏆 100단계 도시 수호 대승리!' : '💥 도시 사령부 함락';
    this.dom.endSummary.textContent = victory
      ? '서부·동부 양대 고속도로의 모든 기갑 공세를 완벽히 격퇴하고 도시를 지켜냈습니다!'
      : `WAVE ${this.waveIndex + 1}에서 방어선이 돌파되었습니다. 책갈피로 복귀하거나 전략을 재정비하세요!`;

    this.dom.endStats.innerHTML = `
      <div>🏁 도달 웨이브: WAVE ${this.waveIndex + 1} / 100</div>
      <div>💀 적 격파 수: ${this.stats.kills}기</div>
      <div>💵 누적 작전 자금: $${this.stats.goldEarned}</div>
      <div>🎯 전술 스킬 / 보급: ${this.stats.skillsUsed}회 / ${this.stats.itemsUsed}회</div>
    `;

    this.syncBookmarkButtons();
    this.dom.gameEndModal.classList.remove('hidden');
  }

  /**
   * ============================================================================
   * 하단 카드 · 퀵바 · HUD 렌더링
   * ============================================================================
   */
  renderStaticUI() {
    this.dom.heroCardsContainer.innerHTML = HERO_ORDER.map((id) => {
      const cfg = CONFIG.HEROES[id];
      return `
        <button class="hero-card" type="button" data-hero="${id}">
          <div class="hero-card-top">
            <span class="hero-card-name">${cfg.emoji} ${cfg.name}</span>
            <span class="hero-card-cost">⚡${cfg.cost}</span>
          </div>
          <div class="hero-card-role">${cfg.role}</div>
          <div class="hero-card-stats">
            <span class="hero-card-lv" id="heroLv_${id}">Lv.1</span>
            <span>🚧${cfg.blockCount}</span>
          </div>
        </button>
      `;
    }).join('');

    this.dom.heroCardsContainer.querySelectorAll('.hero-card').forEach((card) => {
      const id = card.dataset.hero;
      card.addEventListener('click', () => {
        this.retreatMode = false;
        this.dom.retreatModeBtn.classList.remove('active');
        this.selectedHeroId = this.selectedHeroId === id ? null : id;
        this.updateDynamicUI();
      });
      card.addEventListener('dblclick', (e) => {
        e.preventDefault();
        this.autoDeployHero(id);
      });
    });

    this.dom.skillCardsContainer.innerHTML = CONFIG.SKILLS.map((s) => `
      <button class="skill-card" type="button" data-skill="${s.key}">
        <div class="skill-top">
          <span class="skill-name">${s.icon} ${s.name}</span>
          <span class="skill-key">${s.key}</span>
        </div>
        <div class="skill-desc">${s.desc}</div>
        <div class="skill-status locked" id="skillStatus_${s.key}">미배치</div>
      </button>
    `).join('');

    this.dom.skillCardsContainer.querySelectorAll('.skill-card').forEach((btn) => {
      btn.addEventListener('click', () => this.activateSkill(btn.dataset.skill));
    });

    this.dom.synergyList.innerHTML = CONFIG.SYNERGIES.map(
      (s) => `<span class="synergy-badge" id="syn_${s.id}" title="${escapeHtml(s.desc)}">${escapeHtml(s.name)}</span>`
    ).join('');

    this.dom.potionQuickBar.innerHTML = SHOP_ITEMS.map(
      (item) => `
        <button class="potion-quick-btn" type="button" id="pq_${item.id}" data-pq="${item.id}" title="${escapeHtml(item.name)}: ${escapeHtml(item.desc)}">
          <span class="potion-quick-key">${item.key}</span>
          <span>${item.icon}</span>
          <span class="potion-quick-count" id="pqc_${item.id}">0</span>
        </button>
      `
    ).join('');

    this.dom.potionQuickBar.querySelectorAll('.potion-quick-btn').forEach((btn) => {
      btn.addEventListener('click', () => this.usePotion(btn.dataset.pq));
    });
  }

  updateDynamicUI() {
    const waveCfg = CONFIG.WAVES[this.waveIndex] || CONFIG.WAVES[0];
    this.dom.waveText.textContent = `WAVE ${waveCfg.wave} / ${CONFIG.WAVES.length}`;

    const westRemain =
      this.enemies.filter((e) => e.side === 'west').length +
      this.spawnQueue.filter((q) => q.side === 'west').length;
    const eastRemain =
      this.enemies.filter((e) => e.side === 'east').length +
      this.spawnQueue.filter((q) => q.side === 'east').length;

    if (this.phase === 'combat') {
      this.dom.waveSubText.textContent = `◀ 서부 ${westRemain} · 동부 ${eastRemain} ▶`;
    } else if (this.phase === 'between') {
      this.dom.waveSubText.textContent = '정비 중 · 다음 웨이브 대기';
    } else {
      this.dom.waveSubText.textContent = '양면 방어 준비';
    }

    this.dom.baseHpText.textContent = `${Math.ceil(this.baseHp)} / ${this.baseMaxHp}`;
    this.dom.baseHpBar.style.width = `${clamp((this.baseHp / Math.max(1, this.baseMaxHp)) * 100, 0, 100)}%`;

    this.dom.costText.textContent = `${Math.floor(this.cost)} / ${this.maxCost}`;
    this.dom.costBar.style.width = `${clamp((this.cost / Math.max(1, this.maxCost)) * 100, 0, 100)}%`;

    this.dom.goldText.textContent = `$${this.gold}`;
    this.dom.unitCountText.textContent = `${this.heroes.length} / ${this.getMaxPartyUnits()}`;

    // 병과 카드 상태
    this.dom.heroCardsContainer.querySelectorAll('.hero-card').forEach((card) => {
      const id = card.dataset.hero;
      const cfg = CONFIG.HEROES[id];
      const lvEl = document.getElementById(`heroLv_${id}`);
      if (lvEl) lvEl.textContent = `Lv.${this.levels[id]}`;
      card.classList.toggle('selected', this.selectedHeroId === id);
      card.classList.toggle('insufficient', this.cost < cfg.cost || this.heroes.length >= this.getMaxPartyUnits());
    });

    // 스킬 카드 상태
    for (const s of CONFIG.SKILLS) {
      const btn = this.dom.skillCardsContainer.querySelector(`[data-skill="${s.key}"]`);
      const stEl = document.getElementById(`skillStatus_${s.key}`);
      const hasUnit = this.heroes.some((h) => h.type === s.heroId && h.hp > 0);
      const cd = this.skillCooldowns[s.key];
      if (!btn || !stEl) continue;

      if (!hasUnit) {
        btn.disabled = true;
        btn.classList.remove('ready');
        stEl.className = 'skill-status locked';
        stEl.textContent = `${CONFIG.HEROES[s.heroId].name} 미배치`;
      } else if (cd > 0) {
        btn.disabled = true;
        btn.classList.remove('ready');
        stEl.className = 'skill-status cooldown';
        stEl.textContent = `재장전 ${cd.toFixed(1)}초`;
      } else {
        btn.disabled = false;
        btn.classList.add('ready');
        stEl.className = 'skill-status';
        stEl.textContent = '사용 가능';
      }
    }

    // 시너지 뱃지
    for (const syn of CONFIG.SYNERGIES) {
      const el = document.getElementById(`syn_${syn.id}`);
      if (el) el.classList.toggle('active', this.synergyMods.activeIds.includes(syn.id));
    }

    // 보급품 퀵바 & 활성 버프 배너
    const activeBuffs = [];
    for (const item of SHOP_ITEMS) {
      const btn = document.getElementById(`pq_${item.id}`);
      const cnt = document.getElementById(`pqc_${item.id}`);
      const stock = this.potions[item.id] || 0;
      const timer = item.buffKey ? this.potionBuffs[item.buffKey] : 0;
      if (cnt) cnt.textContent = String(stock);
      if (btn) {
        btn.disabled = stock <= 0 || this.phase === 'ended';
        btn.classList.toggle('is-active-buff', timer > 0);
      }
      if (timer > 0) {
        activeBuffs.push(`${item.icon} ${item.name} ${timer.toFixed(1)}s`);
      }
    }
    if (this.globalBuffs.medicHasteTimer > 0) {
      activeBuffs.push(`🚁 연사 가속 ${this.globalBuffs.medicHasteTimer.toFixed(1)}s`);
    }

    if (activeBuffs.length > 0) {
      this.dom.activeBuffBanner.innerHTML = activeBuffs.map((b) => `<span class="buff-chip">${b}</span>`).join('');
      this.dom.activeBuffBanner.classList.remove('hidden');
    } else {
      this.dom.activeBuffBanner.classList.add('hidden');
    }
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.defenders3Game = new DefendersGame();
});
