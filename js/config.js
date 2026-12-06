'use strict';

/**
 * ============================================================================
 * Defenders 3 - 현대전 도시 수호전 (좌·우 양면 고속도로 방어)
 * CONFIG: 전장 레이아웃, 현대 병과, 스킬, 시너지, 적군 병기, 100단계 웨이브 설정
 * ============================================================================
 */
const CONFIG = {
  CANVAS: {
    width: 1280,
    height: 480,
    lanes: 3,
    cols: 8,
    westCols: 4,
    eastCols: 4,
    westGridStartX: 128,
    eastGridStartX: 720,
    colWidth: 108,
    laneTopY: 108,
    laneHeight: 112,
    hqLeftX: 560,
    hqRightX: 720,
    hqCenterX: 640,
    westBaseLineX: 566,
    eastBaseLineX: 714,
    westSpawnX: 30,
    eastSpawnX: 1250
  },

  ECONOMY: {
    initialCost: 26,
    maxCost: 55,
    costRegenPerSec: 2.15,
    initialGold: 80,
    maxPartyUnits: 12,
    retreatRefundRatio: 0.55,
    waveClearHealRatio: 0.28
  },

  BASE: {
    initialMaxHp: 600,
    upgradeHpBonus: 200,
    upgradeHealRatio: 0.42,
    upgradeCostRegenBonus: 0.09,
    upgradeMaxCostBonus: 2,
    unitCapStepLevels: 8,
    maxExtraUnits: 10
  },

  HEROES: {
    vanguard: {
      id: 'vanguard',
      name: '기갑방패병',
      role: '저지·중장갑',
      emoji: '🛡️',
      color: '#38bdf8',
      cost: 11,
      maxHp: 580,
      atk: 29,
      def: 17,
      heal: 0,
      attackInterval: 1.08,
      range: 92,
      blockCount: 3,
      cleaveTargets: 1,
      armorPierce: 0.15,
      critChance: 0.08,
      critMultiplier: 1.5,
      preferFrontline: true
    },
    antitank: {
      id: 'antitank',
      name: '대전차병',
      role: '관통·폭발딜',
      emoji: '🚀',
      color: '#f97316',
      cost: 13,
      maxHp: 400,
      atk: 60,
      def: 10,
      heal: 0,
      attackInterval: 0.96,
      range: 168,
      blockCount: 2,
      cleaveTargets: 2,
      armorPierce: 0.4,
      critChance: 0.16,
      critMultiplier: 1.6,
      preferFrontline: true
    },
    sniper: {
      id: 'sniper',
      name: '특임저격수',
      role: '장거리·치명',
      emoji: '🎯',
      color: '#22c55e',
      cost: 15,
      maxHp: 145,
      atk: 28,
      def: 2,
      heal: 0,
      attackInterval: 0.9,
      range: 385,
      blockCount: 1,
      cleaveTargets: 1,
      armorPierce: 0.12,
      critChance: 0.24,
      critMultiplier: 1.65,
      preferFrontline: false
    },
    medic: {
      id: 'medic',
      name: '의무드론병',
      role: '치료·수리지원',
      emoji: '✚',
      color: '#facc15',
      cost: 12,
      maxHp: 225,
      atk: 22,
      def: 4,
      heal: 56,
      attackInterval: 1.12,
      range: 320,
      blockCount: 1,
      cleaveTargets: 1,
      armorPierce: 0.25,
      critChance: 0.06,
      critMultiplier: 1.4,
      preferFrontline: false
    }
  },

  SKILLS: [
    {
      key: '1',
      heroId: 'vanguard',
      name: '반응장갑 방벽',
      icon: '🛡️',
      cooldown: 14,
      duration: 6,
      damageReduction: 0.55,
      bonusBlock: 2,
      instantHealRatio: 0.3,
      desc: '기갑방패병 체력 회복 + 6초간 피해 55% 감소 · 저지+2'
    },
    {
      key: '2',
      heroId: 'antitank',
      name: '전술 정밀 포격',
      icon: '💥',
      cooldown: 12,
      radius: 220,
      damageMultiplier: 3.15,
      stunDuration: 1.8,
      desc: '대전차병 전방 광역 JDAM 폭발 + 1.8초 EMP 기절'
    },
    {
      key: '3',
      heroId: 'sniper',
      name: '전선 일제 저격',
      icon: '🎯',
      cooldown: 13,
      rangeBonus: 155,
      damageMultiplier: 2.65,
      slowDuration: 3.5,
      slowRatio: 0.45,
      maxTargetsPerSniper: 6,
      desc: '양측 전선 사거리 확장 정밀 저격 + 제압 둔화'
    },
    {
      key: '4',
      heroId: 'medic',
      name: '긴급 보급 투하',
      icon: '🚁',
      cooldown: 16,
      healMultiplier: 3.3,
      baseRepair: 75,
      buffDuration: 5,
      atkSpeedBonus: 0.28,
      desc: '전군 대규모 회복 + 도시 사령부 수리 + 연사속도 +28%'
    }
  ],

  SYNERGIES: [
    {
      id: 'spearhead',
      name: '🛡️🚀 기갑 돌파진',
      required: ['vanguard', 'antitank'],
      bonuses: { meleeHpMult: 0.2, meleeDefAdd: 5 },
      desc: '기갑방패병+대전차병: 전열 병과 최대체력 +20%, 장갑 +5'
    },
    {
      id: 'firenet',
      name: '🚀🎯 합동 화력망',
      required: ['antitank', 'sniper'],
      bonuses: { globalAtkMult: 0.18 },
      desc: '대전차병+특임저격수: 모든 아군 화력 +18%'
    },
    {
      id: 'triage',
      name: '🛡️✚ 철벽 의무지원',
      required: ['vanguard', 'medic'],
      bonuses: { healMult: 0.25, vanguardBlockAdd: 1 },
      desc: '기갑방패병+의무드론병: 치료량 +25%, 방패병 저지 수 +1'
    },
    {
      id: 'datalink',
      name: '🎯✚ 정찰 드론 링크',
      required: ['sniper', 'medic'],
      bonuses: { globalAtkSpeedMult: 0.15, cooldownHaste: 0.15 },
      desc: '특임저격수+의무드론병: 연사속도 +15%, 스킬 쿨타임 가속 +15%'
    },
    {
      id: 'taskforce',
      name: '⭐ 통합 사령부 편제',
      required: ['vanguard', 'antitank', 'sniper', 'medic'],
      bonuses: { globalAtkMult: 0.15, globalHpMult: 0.15, costRegenMult: 0.25 },
      desc: '4병과 모두 배치: 공/체 +15%, 보급 포인트 회복 +25%'
    }
  ],

  UPGRADES: {
    maxLevel: 100,
    heroBaseCost: 75,
    heroCostStep: 32,
    quadFactor: 0.025,
    hpGrowthPerLv: 0.16,
    atkGrowthPerLv: 0.16,
    healGrowthPerLv: 0.19,
    defGrowthPerLv: 2.2,
    baseUpgradeCost: 80,
    baseCostStep: 34
  },

  ENEMIES: {
    militia: {
      id: 'militia',
      name: '무장 돌격병',
      emoji: '🪖',
      color: '#4ade80',
      radius: 17,
      maxHp: 175,
      atk: 24,
      def: 2,
      speed: 78,
      range: 28,
      attackInterval: 0.9,
      blockWeight: 1,
      rangedResist: 0,
      baseDamage: 30,
      goldReward: 12,
      costReward: 1.05
    },
    humvee: {
      id: 'humvee',
      name: '경장갑 전술차',
      emoji: '🚙',
      color: '#f59e0b',
      radius: 21,
      maxHp: 420,
      atk: 38,
      def: 8,
      speed: 56,
      range: 32,
      attackInterval: 1.15,
      blockWeight: 1,
      rangedResist: 0.22,
      baseDamage: 45,
      goldReward: 17,
      costReward: 1.45
    },
    rpg_trooper: {
      id: 'rpg_trooper',
      name: '적 저격·RPG 분대',
      emoji: '🔫',
      color: '#cbd5e1',
      radius: 18,
      maxHp: 255,
      atk: 35,
      def: 4,
      speed: 52,
      range: 280,
      attackInterval: 1.28,
      blockWeight: 1,
      rangedResist: 0.1,
      baseDamage: 35,
      goldReward: 16,
      costReward: 1.35
    },
    drone: {
      id: 'drone',
      name: '자폭 FPV 드론',
      emoji: '🛸',
      color: '#38bdf8',
      radius: 15,
      maxHp: 210,
      atk: 32,
      def: 2,
      speed: 108,
      range: 26,
      attackInterval: 0.8,
      blockWeight: 1,
      rangedResist: 0.1,
      baseDamage: 32,
      goldReward: 15,
      costReward: 1.15
    },
    apc: {
      id: 'apc',
      name: '장갑 보병수송차 (IFV)',
      emoji: '🚐',
      color: '#a855f7',
      radius: 25,
      maxHp: 1120,
      atk: 60,
      def: 16,
      speed: 37,
      range: 36,
      attackInterval: 1.5,
      blockWeight: 2,
      rangedResist: 0.45,
      baseDamage: 85,
      goldReward: 34,
      costReward: 2.55
    },
    artillery: {
      id: 'artillery',
      name: '자주 다연장 로켓 (MLRS)',
      emoji: '🚚',
      color: '#c084fc',
      radius: 21,
      maxHp: 410,
      atk: 56,
      def: 6,
      speed: 44,
      range: 310,
      attackInterval: 1.38,
      blockWeight: 1,
      rangedResist: 0.15,
      baseDamage: 50,
      goldReward: 26,
      costReward: 1.85
    },
    specops: {
      id: 'specops',
      name: '특수 강습 기동대',
      emoji: '🥷',
      color: '#fb7185',
      radius: 20,
      maxHp: 710,
      atk: 76,
      def: 10,
      speed: 82,
      range: 32,
      attackInterval: 0.88,
      blockWeight: 1,
      rangedResist: 0.2,
      baseDamage: 65,
      goldReward: 30,
      costReward: 2.1
    },
    mbt: {
      id: 'mbt',
      name: '주력 중전차 (MBT)',
      emoji: '🚜',
      color: '#94a3b8',
      radius: 26,
      maxHp: 1480,
      atk: 72,
      def: 28,
      speed: 40,
      range: 38,
      attackInterval: 1.4,
      blockWeight: 2,
      rangedResist: 0.55,
      baseDamage: 95,
      goldReward: 40,
      costReward: 2.9
    },
    boss_juggernaut: {
      id: 'boss_juggernaut',
      isBoss: true,
      name: '중무장 기갑차 타이탄',
      emoji: '🚛',
      color: '#10b981',
      radius: 31,
      maxHp: 2800,
      atk: 66,
      def: 14,
      speed: 31,
      range: 44,
      attackInterval: 1.35,
      skillType: 'repairPulse',
      skillInterval: 6.2,
      skillRadius: 185,
      skillDamage: 46,
      selfHealRatio: 0.08,
      blockWeight: 3,
      rangedResist: 0.35,
      baseDamage: 200,
      goldReward: 160,
      costReward: 5.5
    },
    boss_carrier: {
      id: 'boss_carrier',
      isBoss: true,
      name: '무인 드론 모함 하이브',
      emoji: '📡',
      color: '#8b5cf6',
      radius: 31,
      maxHp: 3800,
      atk: 74,
      def: 16,
      speed: 28,
      range: 280,
      attackInterval: 1.32,
      skillType: 'droneSwarm',
      skillInterval: 7.0,
      skillRadius: 235,
      allyHealRatio: 0.14,
      summonList: ['drone', 'rpg_trooper'],
      blockWeight: 3,
      rangedResist: 0.3,
      baseDamage: 240,
      goldReward: 230,
      costReward: 6.5
    },
    boss_thermobaric: {
      id: 'boss_thermobaric',
      isBoss: true,
      name: '열압력 화염전차 인페르노',
      emoji: '🔥',
      color: '#f97316',
      radius: 33,
      maxHp: 5400,
      atk: 92,
      def: 22,
      speed: 30,
      range: 48,
      attackInterval: 1.35,
      skillType: 'thermobaric',
      skillInterval: 5.8,
      skillRadius: 220,
      skillDamage: 80,
      blockWeight: 3,
      rangedResist: 0.4,
      baseDamage: 300,
      goldReward: 320,
      costReward: 7.5
    },
    boss_gunship: {
      id: 'boss_gunship',
      isBoss: true,
      name: '스텔스 공격헬기 아파치-X',
      emoji: '🚁',
      color: '#06b6d4',
      radius: 34,
      maxHp: 6800,
      atk: 102,
      def: 25,
      speed: 32,
      range: 280,
      attackInterval: 1.3,
      skillType: 'cryoBarrage',
      skillInterval: 5.5,
      skillRadius: 245,
      skillDamage: 90,
      blockWeight: 3,
      rangedResist: 0.35,
      baseDamage: 360,
      goldReward: 430,
      costReward: 9.0
    },
    boss_railmech: {
      id: 'boss_railmech',
      isBoss: true,
      name: '전략 레일건 전차 오메가',
      emoji: '🤖',
      color: '#dc2626',
      radius: 35,
      maxHp: 8500,
      atk: 116,
      def: 30,
      speed: 28,
      range: 52,
      attackInterval: 1.25,
      skillType: 'cruiseStrike',
      skillInterval: 5.2,
      skillRadius: 230,
      skillDamage: 102,
      missileCount: 3,
      missileDamage: 88,
      blockWeight: 4,
      rangedResist: 0.42,
      baseDamage: 450,
      goldReward: 580,
      costReward: 11.0
    }
  },

  CHAPTERS: [
    { chapter: 1, name: '외곽 고속도로 봉쇄', midBoss: 'boss_juggernaut', finalBoss: 'boss_juggernaut' },
    { chapter: 2, name: '도심 진입 교차로', midBoss: 'boss_juggernaut', finalBoss: 'boss_carrier' },
    { chapter: 3, name: '산업단지 물류 도로', midBoss: 'boss_carrier', finalBoss: 'boss_thermobaric' },
    { chapter: 4, name: '강변 대교 쌍방 방어', midBoss: 'boss_thermobaric', finalBoss: 'boss_gunship' },
    { chapter: 5, name: '중앙역 환승구 사수', midBoss: 'boss_gunship', finalBoss: 'boss_railmech' },
    { chapter: 6, name: '국제공항 활주로 진입로', midBoss: 'boss_carrier', finalBoss: 'boss_thermobaric' },
    { chapter: 7, name: '금융지구 마천루 대로', midBoss: 'boss_thermobaric', finalBoss: 'boss_gunship' },
    { chapter: 8, name: '야간 정전 양면 방어선', midBoss: 'boss_gunship', finalBoss: 'boss_railmech' },
    { chapter: 9, name: '행정구역 최종 바리케이드', midBoss: 'boss_thermobaric', finalBoss: 'boss_gunship' },
    { chapter: 10, name: '도시 중앙 사령부 최종 결전', midBoss: 'boss_gunship', finalBoss: 'boss_railmech' }
  ],

  WAVES: [],

  AUDIO: {
    masterVolume: 0.52,
    bgmVolume: 0.14,
    sfxVolume: 0.4,
    normalBpm: 126,
    bossBpm: 148,
    calmBpm: 90,
    minHitSfxIntervalMs: 65
  },

  LORE: {
    storyTitle: '🗺️ Defenders 3 : 현대전 메트로폴리스 양면 방어 작전',
    storyText:
      '정체불명의 초국가적 기갑 군단 「아이언 신디케이트」가 대도시의 서부·동부 양대 고속도로를 동시에 봉쇄하고 도심 한가운데 위치한 「도시 중앙 사령부(CITY HQ)」를 향해 협공을 개시했습니다. 당신은 도시 방위 사령관으로서 기갑방패병·대전차병·특임저격수·의무드론병 4대 현대 병과를 좌우 양면 방어선에 균형 있게 배치하고 육성하여 총 100단계의 기갑 공세를 막아내야 합니다!',
    heroGuides: {
      vanguard: {
        title: '특수기동 방패 분대 · 기갑방패병',
        bio: '방탄 진압 방패와 근접 전술 산탄총으로 고속도로 최전선을 틀어막는 강철 탱커입니다.',
        mechanics:
          '높은 체력·장갑과 기본 저지 수 3을 보유하며, 같은 차선 후방 아군에게 날아오는 적 저격탄·로켓을 방탄 방패로 대신 막아냅니다.',
        growth: '15레벨마다 저지 수 +1 (최대 9기 저지) · 25/50/75레벨 외골격·에너지 방패·파워 아머 진화'
      },
      antitank: {
        title: '중화기 로켓 분대 · 대전차병',
        bio: '재블린·RPG 대전차 로켓으로 장갑차와 주력 전차의 복합장갑을 뚫어버리는 핵심 화력입니다.',
        mechanics:
          '방패병 바로 뒤 타일에서도 사격 가능한 사거리(168)와 다중 폭발(기본 2기), 장갑 40% 관통 능력으로 IFV·중전차 격파에 필수적입니다.',
        growth: '20레벨마다 동시 폭발 대상 +1 (최대 6기) · 25/50/75레벨 2연장 ATGM·레일런처·플라즈마포 진화'
      },
      sniper: {
        title: '정찰 지정사수 · 특임저격수',
        bio: '대구경 대물 저격총과 레이저 조준기로 양측 도로의 적을 원거리에서 제압합니다.',
        mechanics:
          '매우 긴 사거리(385) 덕분에 사령부 인접 후열에 배치하면 반대편 도로의 적까지 교차 지원 사격할 수 있습니다. 중장갑 저항(🛡️)에 약하므로 대전차병과 조합하세요.',
        growth: '레벨업 시 사거리·치명타 지속 증가 · 25/50/75레벨 열화상 광학·전자기 레일건·위성 조준 진화'
      },
      medic: {
        title: '전술 의무·드론 기술병 · 의무드론병',
        bio: '자율 수리·치료 나노 드론을 띄워 좌·우 전선의 부상 병력을 실시간 회복시킵니다.',
        mechanics:
          '사거리 내 체력 비율이 가장 낮은 아군(사령부 반대편 포함)을 자동 치유하며, 아군이 안전할 때는 장갑 25% 관통 EMP 카빈으로 지원 사격합니다.',
        growth: '30/60/90레벨 달성 시 동시 치료 대상 +1명 (최대 4명 동시 회복) · 지휘 드론 링 진화'
      }
    },
    enemyGuides: {
      militia: {
        role: '고속 보병 돌격대',
        desc: '빠른 속도로 좌·우 도로에서 동시에 진입하는 보병입니다. 빈 전선을 방치하면 빠르게 사령부에 도달합니다.'
      },
      humvee: {
        role: '기동 장갑차 · 탄환저항 22%',
        desc: '소화기 탄환을 일부 경감하는 경장갑 전술차량입니다. 방패병 저지 후 대전차병 화력으로 제압하세요.'
      },
      rpg_trooper: {
        role: '전진 원거리 화력 분대',
        desc: '사거리 280에서 아군을 사격하며 전진합니다. 최전선 기갑방패병이 앞을 막아야 후열 저격수가 안전합니다.'
      },
      drone: {
        role: '초고속 자폭 드론',
        desc: '매우 빠른 속도로 날아와 전열 저지 수를 소모시킵니다. 특임저격수 일제 저격이나 대전차 폭발이 효과적입니다.'
      },
      apc: {
        role: '중장갑 보병수송차 · 탄환저항 45%',
        desc: '저지 수 2를 차지하고 저격 피해를 45% 줄입니다. 장갑 관통 40%를 지닌 대전차병과 [2] 정밀 포격이 핵심입니다.'
      },
      artillery: {
        role: '장거리 로켓 포격차',
        desc: '사거리 310에서 로켓을 발사하며 접근합니다. 의무드론병 치료와 저격수 집중 사격으로 빠르게 파괴하세요.'
      },
      specops: {
        role: '고화력 특수 기동대',
        desc: '빠른 속도와 강한 근접 화력으로 방패병을 강하게 압박합니다. [1] 반응장갑 방벽 타이밍이 중요합니다.'
      },
      mbt: {
        role: '복합장갑 주력전차 · 탄환저항 55%',
        desc: '높은 장갑(28+)과 55% 원거리 저항을 가진 중전차입니다. 대전차병 화력과 EMP 포격으로 관통하세요.'
      },
      boss_juggernaut: {
        role: '1장 보스 · 나노수리 & 충격파',
        desc: '주기적으로 최대 체력 8%를 자가 수리하고 주변 전열에 충격파를 방출합니다. [2] 정밀 포격 기절로 차단하세요.'
      },
      boss_carrier: {
        role: '2장 보스 · 무인 드론 사출',
        desc: '원거리 공격과 함께 주변 적 차량을 수리하고 FPV 드론과 RPG 분대를 즉시 사출합니다.'
      },
      boss_thermobaric: {
        role: '3장 보스 · 열압력 화염 폭발',
        desc: '반경 220에 강력한 열압력 폭발을 일으킵니다. 의무드론병 [4] 긴급 보급 투하로 전군 체력을 유지하세요.'
      },
      boss_gunship: {
        role: '4장 보스 · 장거리 빙결·EMP 미사일',
        desc: '공중 원거리 사격과 광역 냉각 미사일 폭격을 퍼붓습니다. 4병과 통합 시너지와 분산 배치가 유리합니다.'
      },
      boss_railmech: {
        role: '최종 보스 · 순항 미사일 폭격',
        desc: '저지 수 4가 필요하며 광역 레일건 충격파와 아군 머리 위 유도 순항 미사일(3발)을 발사합니다.'
      }
    }
  }
};

// 100단계(10장 x 10웨이브) 좌·우 양면 도로 캠페인 생성
(function initHundredWaves() {
  const tacticNames = [
    '선봉 정찰 돌파',
    '양면 견제 사격',
    '기갑 종대 진격',
    '드론 기습 공세',
    '중간 보스전',
    '장거리 포격 지원',
    '특수부대 양면 협공',
    '중전차 포위망',
    '친위 기갑 총공세',
    '챕터 대보스전'
  ];

  for (let w = 1; w <= 100; w++) {
    const idx = w - 1;
    const chIdx = Math.floor(idx / 10);
    const stageInCh = idx % 10;
    const chapter = CONFIG.CHAPTERS[chIdx];
    const isMidBoss = w % 10 === 5;
    const isMajorBoss = w % 10 === 0;
    const isBossWave = isMidBoss || isMajorBoss;

    let pool;
    if (w === 1) {
      pool = ['militia', 'humvee', 'militia', 'rpg_trooper', 'humvee'];
    } else if (w <= 3) {
      pool = ['militia', 'humvee', 'rpg_trooper', 'drone', 'humvee', 'apc'];
    } else if (w <= 8) {
      pool = ['humvee', 'rpg_trooper', 'drone', 'apc', 'artillery', 'humvee'];
    } else if (w <= 18) {
      pool = ['drone', 'rpg_trooper', 'apc', 'artillery', 'specops', 'mbt'];
    } else if (w <= 35) {
      pool = ['drone', 'artillery', 'specops', 'apc', 'mbt', 'specops', 'artillery'];
    } else {
      pool = ['drone', 'artillery', 'specops', 'mbt', 'artillery', 'mbt', 'specops', 'apc'];
    }

    const totalCount = Math.min(50, 12 + Math.floor(idx * 0.35) + (isBossWave ? 4 : 0));
    const enemies = [];
    for (let i = 0; i < totalCount; i++) {
      const type = pool[(i * 3 + w) % pool.length];
      // 1웨이브: 전반부는 서부 도로, 후반부는 동부 도로로 자연스럽게 양면 방어 학습
      // 2웨이브 이후: 서부/동부 양면 교차·동시 침공
      let side;
      if (w === 1) {
        side = i < Math.floor(totalCount * 0.5) ? 'west' : 'east';
      } else {
        side = (i + w) % 2 === 0 ? 'west' : 'east';
      }
      enemies.push({ type, side });
    }

    let title = `${chapter.chapter}장(${w}단계) · ${chapter.name} - ${tacticNames[stageInCh]}`;
    const mainBossSide = w % 20 === 5 || w % 20 === 10 ? 'west' : 'east';
    const altBossSide = mainBossSide === 'west' ? 'east' : 'west';

    if (isMidBoss) {
      const bId = chapter.midBoss;
      enemies.splice(Math.floor(enemies.length * 0.45), 0, { type: bId, side: mainBossSide });
      if (w >= 55) {
        enemies.splice(Math.floor(enemies.length * 0.72), 0, { type: 'boss_juggernaut', side: altBossSide });
      }
      title = `⚠️ ${chapter.chapter}장 중간보스 · ${CONFIG.ENEMIES[bId].name}`;
    } else if (isMajorBoss) {
      const bId = chapter.finalBoss;
      enemies.splice(Math.floor(enemies.length * 0.5), 0, { type: bId, side: mainBossSide });
      if (w >= 40) {
        enemies.splice(Math.floor(enemies.length * 0.3), 0, { type: chapter.midBoss, side: altBossSide });
      }
      if (w === 100) {
        enemies.splice(Math.floor(enemies.length * 0.2), 0, { type: 'boss_carrier', side: 'west' });
        enemies.splice(Math.floor(enemies.length * 0.4), 0, { type: 'boss_thermobaric', side: 'east' });
        enemies.splice(Math.floor(enemies.length * 0.65), 0, { type: 'boss_gunship', side: 'west' });
        title = '🔥 제100단계 최종 결전 · 전략 레일건 오메가 양면 총공세';
      } else {
        title = `🚨 ${chapter.chapter}장 대보스 · ${CONFIG.ENEMIES[bId].name}`;
      }
    }

    const spawnInterval = Math.max(0.44, Number((1.28 - idx * 0.0085).toFixed(2)));
    const squadSize = w >= 12 ? 3 : w >= 2 ? 2 : 1;
    const baseClear = Math.round(100 + idx * 44 + Math.pow(idx, 1.56) * 5.8);
    const clearGold = isMajorBoss ? Math.round(baseClear * 1.45) : isMidBoss ? Math.round(baseClear * 1.22) : baseClear;

    CONFIG.WAVES.push({
      wave: w,
      isBossWave,
      title,
      spawnInterval,
      squadSize,
      clearGold,
      enemies
    });
  }
})();

const HERO_ORDER = ['vanguard', 'antitank', 'sniper', 'medic'];
const BOOKMARK_STORAGE_KEY = 'defenders3_bookmarks_v1';
const BOOKMARK_SLOT_COUNT = 3;

const ENEMY_CUSTOM_STORAGE_KEY = 'defenders3_custom_enemies_v1';
const HERO_CUSTOM_STORAGE_KEY = 'defenders3_custom_heroes_v1';
const CUSTOM_IMAGE_DB_NAME = 'defenders3_custom_images_db';
const CUSTOM_IMAGE_STORE_NAME = 'characterSprites';
const CUSTOM_IMAGE_FALLBACK_KEY = 'defenders3_custom_images_fallback_v1';
const CUSTOM_IMAGE_EXPORT_SIZE = 256;
const CUSTOM_IMAGE_MAX_RAW_BYTES = 20 * 1024 * 1024;

const ENEMY_VISUAL_OPTIONS = [
  { id: 'militia', label: '🪖 무장 돌격병형' },
  { id: 'humvee', label: '🚙 경장갑 전술차형' },
  { id: 'rpg_trooper', label: '🔫 저격·RPG 분대형' },
  { id: 'drone', label: '🛸 자폭 FPV 드론형' },
  { id: 'apc', label: '🚐 장갑 수송차(IFV)형' },
  { id: 'artillery', label: '🚚 다연장 로켓(MLRS)형' },
  { id: 'specops', label: '🥷 특수 강습 기동대형' },
  { id: 'mbt', label: '🚜 주력 중전차(MBT)형' },
  { id: 'boss_juggernaut', label: '👑 보스: 기갑차 타이탄형' },
  { id: 'boss_carrier', label: '👑 보스: 드론 모함 하이브형' },
  { id: 'boss_thermobaric', label: '👑 보스: 화염전차 인페르노형' },
  { id: 'boss_gunship', label: '👑 보스: 공격헬기 아파치-X형' },
  { id: 'boss_railmech', label: '👑 보스: 레일건 오메가형' }
];

const HERO_VISUAL_OPTIONS = [
  { id: 'vanguard', label: '🛡️ 기갑방패병형' },
  { id: 'antitank', label: '🚀 대전차병형' },
  { id: 'sniper', label: '🎯 특임저격수형' },
  { id: 'medic', label: '✚ 의무드론병형' }
];

const CHARACTER_ACCESSORY_OPTIONS = [
  { id: 'none', label: '없음 (기본 외형)' },
  { id: 'crown', label: '👑 사령관 황금 왕관' },
  { id: 'radar', label: '📡 전술 레이더 링' },
  { id: 'fireAura', label: '🔥 열압력 화염 오라' },
  { id: 'empAura', label: '⚡ EMP 플라즈마 오라' },
  { id: 'halo', label: '✨ 황금 지휘 후광' }
];

const DEFAULT_ENEMIES = JSON.parse(JSON.stringify(CONFIG.ENEMIES));
const DEFAULT_ENEMY_GUIDES = JSON.parse(JSON.stringify(CONFIG.LORE.enemyGuides));
const DEFAULT_HEROES = JSON.parse(JSON.stringify(CONFIG.HEROES));
const DEFAULT_HERO_GUIDES = JSON.parse(JSON.stringify(CONFIG.LORE.heroGuides));

function isValidHexColor(value) {
  return typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value.trim());
}

const SHOP_ITEMS = [
  {
    id: 'hpBoost',
    key: 'Q',
    icon: '🧰',
    name: '야전 긴급 수리 키트',
    basePrice: 80,
    maxStack: 5,
    duration: 15,
    buffKey: 'hpBoostTimer',
    desc: '전군 체력 60% 즉시 회복 + 도시 사령부 25% 수리 + 15초간 전군 최대체력 +35% 강화'
  },
  {
    id: 'invincible',
    key: 'W',
    icon: '🛡️',
    name: '전술 능동방어막 (APS)',
    basePrice: 140,
    maxStack: 5,
    duration: 6,
    buffKey: 'invincibleTimer',
    desc: '6초간 좌·우 전선 아군과 도시 사령부가 완전 무적 상태가 되어 모든 피해를 차단합니다'
  },
  {
    id: 'frenzy',
    key: 'E',
    icon: '🔥',
    name: '화력 오버드라이브',
    basePrice: 110,
    maxStack: 5,
    duration: 8,
    buffKey: 'frenzyTimer',
    desc: '8초간 전군 공격력 +55%, 연사속도 +45%, 치명타 확률 +25% 폭발적 강화'
  },
  {
    id: 'freeze',
    key: 'R',
    icon: '⚡',
    name: '광역 EMP 충격탄',
    basePrice: 120,
    maxStack: 5,
    duration: 4.5,
    buffKey: null,
    desc: '좌·우 고속도로의 모든 적군·기갑·보스를 4.5초간 EMP 마비(기절) + 8.5초간 이동속도 40% 둔화'
  },
  {
    id: 'manaSurge',
    key: 'T',
    icon: '🪂',
    name: '긴급 공수 보급품',
    basePrice: 70,
    maxStack: 5,
    duration: 10,
    buffKey: 'manaSurgeTimer',
    desc: '즉시 작전 보급 포인트 +25 확보 + 10초간 보급 포인트 회복 속도 2배 가속'
  },
  {
    id: 'goldRush',
    key: 'Y',
    icon: '💵',
    name: '전시 특별 예산 승인',
    basePrice: 95,
    maxStack: 5,
    duration: 15,
    buffKey: 'goldRushTimer',
    desc: '15초간 적 격파 작전 자금 2배 획득 + 모든 지휘 스킬 쿨타임 즉시 50% 단축'
  }
];

function escapeHtml(value) {
  return String(value == null ? '' : value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getDistance(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function getColSide(col) {
  return col < CONFIG.CANVAS.westCols ? 'west' : 'east';
}

function isFrontlineCol(col) {
  return col <= 1 || col >= 6;
}

function getTileRect(lane, col) {
  const { westCols, westGridStartX, eastGridStartX, colWidth, laneTopY, laneHeight } = CONFIG.CANVAS;
  const side = col < westCols ? 'west' : 'east';
  const localCol = side === 'west' ? col : col - westCols;
  const baseStartX = side === 'west' ? westGridStartX : eastGridStartX;
  return {
    x: baseStartX + localCol * colWidth,
    y: laneTopY + lane * laneHeight,
    w: colWidth,
    h: laneHeight,
    side
  };
}

function getTileCenter(lane, col) {
  const r = getTileRect(lane, col);
  return {
    x: r.x + r.w * 0.5,
    y: r.y + r.h * 0.5,
    side: r.side
  };
}

function getTileFromPos(x, y) {
  const { lanes, westCols, eastCols, westGridStartX, eastGridStartX, colWidth, laneTopY, laneHeight } = CONFIG.CANVAS;
  const lane = Math.floor((y - laneTopY) / laneHeight);
  if (lane < 0 || lane >= lanes) return null;

  if (x >= westGridStartX && x < westGridStartX + westCols * colWidth) {
    const col = Math.floor((x - westGridStartX) / colWidth);
    return { lane, col, side: 'west' };
  }
  if (x >= eastGridStartX && x < eastGridStartX + eastCols * colWidth) {
    const localCol = Math.floor((x - eastGridStartX) / colWidth);
    return { lane, col: westCols + localCol, side: 'east' };
  }
  return null;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CONFIG,
    HERO_ORDER,
    SHOP_ITEMS,
    BOOKMARK_STORAGE_KEY,
    BOOKMARK_SLOT_COUNT,
    DEFAULT_ENEMIES,
    DEFAULT_HEROES,
    ENEMY_VISUAL_OPTIONS,
    HERO_VISUAL_OPTIONS,
    CHARACTER_ACCESSORY_OPTIONS,
    isValidHexColor,
    clamp,
    getDistance,
    getColSide,
    isFrontlineCol,
    getTileRect,
    getTileCenter,
    getTileFromPos
  };
}
