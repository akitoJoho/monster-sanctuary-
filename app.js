const STORAGE_KEYS = {
    records: 'ms_damage_calc_records_v1',
    presets: 'ms_damage_calc_presets_v1',
    defenders: 'ms_damage_calc_defenders_v1'
};

const ELEM_LABELS = {
    neutral: '無',
    fire: '火',
    water: '水',
    wind: '風',
    earth: '地'
};

const ATK_BUFF_IDS = [
    'might', 'sorcery', 'glory', 'sidekick', 'channel',
    'regen', 'barrier', 'agility', 'spellShield'
];

const ATK_STACK_IDS = ['charge', 'growth'];

const DEF_BUFF_IDS = [
    'defBarrier', 'defChannel', 'defMight', 'defSorcery',
    'defGlory', 'defSidekick', 'defRegen', 'defAgility', 'defSpellShield'
];

const DEF_STACK_IDS = ['defCharge', 'defGrowth'];

const ATTACK_DYNAMIC_IDS = [...ATK_BUFF_IDS, ...ATK_STACK_IDS];
const DYNAMIC_IDS = [...ATTACK_DYNAMIC_IDS, ...DEF_BUFF_IDS, ...DEF_STACK_IDS];

const STEPPER_LABELS = {
    might: 'マイト',
    sorcery: 'ソーサリー',
    glory: 'グローリー',
    sidekick: 'サイドキック',
    channel: 'チャンネル',
    regen: '再生',
    barrier: 'バリア',
    agility: 'アジリティ',
    spellShield: 'スペルシールド',
    charge: 'チャージ',
    growth: '成長',
    defBarrier: 'バリア',
    defChannel: 'チャンネル',
    defMight: 'マイト',
    defSorcery: 'ソーサリー',
    defGlory: 'グローリー',
    defSidekick: 'サイドキック',
    defRegen: '再生',
    defAgility: 'アジリティ',
    defSpellShield: 'スペルシールド',
    defCharge: 'チャージ',
    defGrowth: '成長'
};

const GROWTH_SERIES_COLORS = [
    '#38bdf8',
    '#4ade80',
    '#f472b6',
    '#fde047',
    '#d8b4fe',
    '#fb923c'
];

const GROWTH_MAX_COUNT = 10;

const DEFENDER_SAVE_IDS = [
    'defHp', 'defShield', 'defBaseRedRate', 'defCritDmgRate', 'defMana', 'defCoins',
    'defWeakPhys', 'defWeakMag', 'defResistPhys', 'defResistMag', 'defEnemyMultiHit',
    ...DEF_BUFF_IDS, ...DEF_STACK_IDS,
    'defBuffCatalyst', 'defHourglass',
    'defBarrierEx', 'defBarrierExCount',
    'defChannelBalance', 'defChannelBalanceCount',
    'defChargeUp', 'defChargeUpCount',
    'defLightIntuition', 'defLightIntuitionCount',
    'defManaPotential', 'defManaPotentialCount',
    'defGlitter', 'defGlitterCount',
    'defProtector', 'defProtectorCount',
    'defMassProtector', 'defMassProtectorCount',
    'defCritDefense', 'defCritDefenseCount',
    'defHeroDefense', 'defHeroDefenseCount',
    'defShelter', 'defShelterCount'
];

const EXCLUDED_FROM_SAVE = new Set([
    'recordName', 'recordTag', 'recordSearchInput', 'recordTypeFilter', 'recordSortSelect',
    'presetName', 'presetSelect', 'defPresetSelect',
    'defSaveName', 'defSaveTag', 'defenderSearchInput', 'defenderSortSelect',
    'quickBarrierInput',
    'battleDefenderSelect', 'battleDynamicMode', 'battleActionCount',
    'growthTargetSelect',
    'editItemName', 'editItemTag', 'editOverwriteInputs',
    ...DYNAMIC_IDS
]);

const selectedCompareIds = new Set();
const growthKindByKey = {};
const dynamicState = DYNAMIC_IDS.reduce((acc, id) => ({ ...acc, [id]: 0 }), {});
const battleCustomValues = ATTACK_DYNAMIC_IDS.reduce((acc, id) => ({ ...acc, [id]: 0 }), {});

let initialAttackSnapshot = null;
let initialDefenderSnapshot = null;
let editingTarget = null;
let isRecordListCollapsed = false;
let isDefenderListCollapsed = false;

function formatInt(num) {
    return Math.round(num).toLocaleString();
}

function parseFormattedInt(str) {
    return parseFloat(String(str || '0').replace(/,/g, '')) || 0;
}

function createUid() {
    return `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function formatTimestamp(date = new Date()) {
    const mm = String(date.getHours()).padStart(2, '0');
    const ss = String(date.getMinutes()).padStart(2, '0');
    return `${date.getMonth() + 1}/${date.getDate()} ${mm}:${ss}`;
}

function escapeHtml(str) {
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

function readStorage(key) {
    try {
        const raw = localStorage.getItem(key);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

function writeStorage(key, list) {
    try {
        localStorage.setItem(key, JSON.stringify(list));
    } catch {
        alert('保存容量の上限に達したか、ブラウザで保存が制限されています。');
    }
}

function getBuffWeight(count) {
    if (count <= 0) return 0;
    return 1 + (count - 1) * 0.5;
}

function applyRepeatedMultiplier(baseMul, enabled, count, factorPerItem) {
    if (!enabled) return baseMul;
    const repeat = Math.max(0, count);
    let next = baseMul;
    for (let i = 0; i < repeat; i++) {
        next *= factorPerItem;
    }
    return next;
}

function ensureDynamicInputs() {
    const groups = [
        ['atkBuffStepperGrid', ATK_BUFF_IDS],
        ['atkStackStepperGrid', ATK_STACK_IDS],
        ['defBuffStepperGrid', DEF_BUFF_IDS],
        ['defStackStepperGrid', DEF_STACK_IDS]
    ];

    groups.forEach(([containerId, ids]) => {
        const container = document.getElementById(containerId);
        if (!container) return;
        ids.forEach((id) => {
            if (document.getElementById(id)) return;
            const hiddenInput = document.createElement('input');
            hiddenInput.type = 'number';
            hiddenInput.id = id;
            hiddenInput.value = String(dynamicState[id] || 0);
            hiddenInput.min = '0';
            hiddenInput.className = 'hidden';
            container.appendChild(hiddenInput);
        });
    });
}

function capturePageDefaults(pageId) {
    const pageEl = document.getElementById(pageId);
    const snapshot = {
        fields: {},
        checkboxGroups: {},
        dynamic: { ...dynamicState }
    };
    if (!pageEl) return snapshot;

    pageEl.querySelectorAll('input, select').forEach((el) => {
        if (!el.id || EXCLUDED_FROM_SAVE.has(el.id)) return;
        snapshot.fields[el.id] = el.type === 'checkbox' ? el.checked : el.value;
    });

    ['atk-elem-check', 'def-weak-check', 'def-resist-check'].forEach((cls) => {
        const items = pageEl.querySelectorAll(`.${cls}`);
        if (items.length > 0) {
            snapshot.checkboxGroups[cls] = Array.from(items)
                .filter((e) => e.checked)
                .map((e) => e.value);
        }
    });

    return snapshot;
}

function restorePageDefaults(pageId, snapshot) {
    const pageEl = document.getElementById(pageId);
    if (!pageEl || !snapshot) return;

    pageEl.querySelectorAll('input, select').forEach((el) => {
        if (!el.id || !(el.id in snapshot.fields)) return;
        const val = snapshot.fields[el.id];
        if (el.type === 'checkbox') {
            el.checked = Boolean(val);
        } else {
            el.value = val;
        }
    });

    Object.keys(snapshot.checkboxGroups || {}).forEach((cls) => {
        const checkedVals = snapshot.checkboxGroups[cls];
        pageEl.querySelectorAll(`.${cls}`).forEach((el) => {
            el.checked = checkedVals.includes(el.value);
        });
    });

    if (snapshot.dynamic) {
        const targetIds = pageId === 'calcPage'
            ? ATTACK_DYNAMIC_IDS
            : [...DEF_BUFF_IDS, ...DEF_STACK_IDS];
        targetIds.forEach((id) => {
            if (id in snapshot.dynamic) {
                setDynamicValue(id, snapshot.dynamic[id], false);
            }
        });
    }
}

function resetAttackInputs() {
    restorePageDefaults('calcPage', initialAttackSnapshot);
    syncAllStepperDisplays();
    calculate();
}

function resetDefenderInputs() {
    restorePageDefaults('defenderPage', initialDefenderSnapshot);
    syncAllStepperDisplays();
    updateDefenderUI();
}

function switchPage(pageId) {
    document.querySelectorAll('.page').forEach((p) => p.classList.remove('active'));
    document.querySelectorAll('.nav-tab').forEach((t) => t.classList.remove('active'));

    const targetPage = document.getElementById(pageId);
    const targetTab = document.querySelector(`.nav-tab[data-page="${pageId}"]`);
    if (targetPage) targetPage.classList.add('active');
    if (targetTab) targetTab.classList.add('active');

    if (pageId === 'defenderPage') {
        updateDefenderUI();
        renderDefenders();
    } else if (pageId === 'battlePage') {
        renderBattleAndCompare();
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function clampDefenderShieldInput(syncDom = true) {
    const hpEl = document.getElementById('defHp');
    const shieldEl = document.getElementById('defShield');
    const hp = Math.max(1, parseFloat(hpEl && hpEl.value) || 5000);
    let shield = Math.max(0, parseFloat(shieldEl && shieldEl.value) || 0);
    if (shield > hp) {
        shield = hp;
        if (syncDom && shieldEl) {
            shieldEl.value = String(hp);
        }
    }
    return { hp, shield };
}

function getCheckedValuesFromMap(valuesMap, selectorClass) {
    if (valuesMap && Array.isArray(valuesMap[selectorClass])) {
        return valuesMap[selectorClass];
    }
    return Array.from(document.querySelectorAll(`.${selectorClass}:checked`)).map((el) => el.value);
}

function makeValueReaders(valuesMap, dynamicOverrides) {
    const num = (id, fallback = 0) => {
        if (dynamicOverrides && id in dynamicOverrides) return parseFloat(dynamicOverrides[id]) || 0;
        if (id in dynamicState && (!valuesMap || !(id in valuesMap))) return parseFloat(dynamicState[id]) || 0;
        const parsed = valuesMap ? parseFloat(valuesMap[id]) : NaN;
        return Number.isNaN(parsed) ? fallback : parsed;
    };
    const int = (id, fallback = 0) => {
        if (dynamicOverrides && id in dynamicOverrides) return parseInt(dynamicOverrides[id], 10) || 0;
        if (id in dynamicState && (!valuesMap || !(id in valuesMap))) return parseInt(dynamicState[id], 10) || 0;
        const parsed = valuesMap ? parseInt(valuesMap[id], 10) : NaN;
        return Number.isNaN(parsed) ? fallback : parsed;
    };
    const bool = (id) => Boolean(valuesMap && valuesMap[id]);
    return { num, int, bool };
}

function computeAttackFromValues(valuesMap, dynamicOverrides) {
    const { num, int, bool } = makeValueReaders(valuesMap, dynamicOverrides);

    const atk = num('atk', 0);
    const matk = num('matk', 0);
    const baseCritBonusPercent = num('critDmg', 0);

    const moveType = valuesMap && valuesMap.moveType === 'magic' ? 'magic' : 'physical';
    const hits = Math.max(1, int('hits', 1));
    const hitRatio = num('hitRatio', 0) / 100;
    const moveCritBonusPercent = num('moveCritDmg', 0);
    const moveIgnoreDefPct = Math.min(100, Math.max(0, num('moveIgnoreDef', 0)));
    const combo = num('combo', 100) / 100;
    const isAoE = bool('isAoE');

    const atkElements = getCheckedValuesFromMap(valuesMap, 'atk-elem-check');

    const might = Math.max(0, int('might', 0));
    const sorcery = Math.max(0, int('sorcery', 0));
    const glory = Math.max(0, int('glory', 0));
    const sidekick = Math.max(0, int('sidekick', 0));
    const channel = Math.max(0, int('channel', 0));
    const regen = Math.max(0, int('regen', 0));
    const barrier = Math.max(0, int('barrier', 0));
    const agility = Math.max(0, int('agility', 0));
    const spellShield = Math.max(0, int('spellShield', 0));

    const catalystMultiplier = bool('buffCatalyst') ? 1.2 : 1.0;

    const mightWeight = getBuffWeight(might);
    const sorceryWeight = getBuffWeight(sorcery);
    const gloryWeight = getBuffWeight(glory);
    const channelWeight = getBuffWeight(channel);

    const totalBuffWeight =
        mightWeight + sorceryWeight + gloryWeight +
        getBuffWeight(sidekick) + channelWeight +
        getBuffWeight(regen) + getBuffWeight(barrier) +
        getBuffWeight(agility) + getBuffWeight(spellShield);

    const mightBuff = might > 0 ? 1.0 + (0.2 + 0.1 * (might - 1)) * catalystMultiplier : 1.0;
    const sorceryBuff = sorcery > 0 ? 1.0 + (0.2 + 0.1 * (sorcery - 1)) * catalystMultiplier : 1.0;
    const gloryCritBonusPercent = glory > 0 ? (20 + 10 * (glory - 1)) * catalystMultiplier : 0;

    let ignoreDefMul = Math.max(0, 1 - moveIgnoreDefPct / 100);
    if (bool('mightPiercer') && might > 0) {
        ignoreDefMul *= (1 - Math.min(1, mightWeight * 0.10));
    }
    if (bool('sorceryPiercer') && sorcery > 0) {
        ignoreDefMul *= (1 - Math.min(1, sorceryWeight * 0.10));
    }
    ignoreDefMul = applyRepeatedMultiplier(ignoreDefMul, bool('armorBypass'), int('armorBypassCount', 1), 0.80);
    ignoreDefMul = applyRepeatedMultiplier(ignoreDefMul, bool('magicPenetration'), int('magicPenetrationCount', 1), 0.80);

    let passiveMultiplier = 1.0;
    let extraBuffMultiplier = 1.0;
    let extraNonCritMultiplier = 1.0;
    let extraCritBonusPercent = 0;

    passiveMultiplier = applyRepeatedMultiplier(
        passiveMultiplier,
        bool('heroism'),
        int('heroismCount', 1),
        1 + totalBuffWeight * 0.02
    );

    if (bool('heroParty')) {
        const hpCount = Math.max(0, int('heroPartyCount', 1));
        const pCount = int('partyBuffCount', 0);
        const pTypes = int('partyBuffTypes', 0);
        const partyBuffWeight = (pCount > 0 && pTypes > 0) ? pTypes + (pCount - pTypes) * 0.5 : 0;
        passiveMultiplier = applyRepeatedMultiplier(passiveMultiplier, true, hpCount, 1 + partyBuffWeight * 0.01);
    }

    if (bool('gloriousSpark') && glory > 0) extraBuffMultiplier *= (1 + gloryWeight * 0.40);
    if (bool('channelBalance') && channel > 0) extraBuffMultiplier *= (1 + channelWeight * 0.075);
    if (bool('gloryEx') && glory > 0) extraCritBonusPercent += gloryWeight * 20;
    if (bool('assaultEx')) extraBuffMultiplier *= (1 + (mightWeight + gloryWeight + sorceryWeight) * 0.03);
    if (bool('immutableGlory') && glory > 0) extraNonCritMultiplier *= (1 + gloryWeight * 0.15);

    let generalPassiveMul = 1.0;
    let sureStrikeNonCrit = 1.0;

    const totalCritBonusPercent = baseCritBonusPercent + moveCritBonusPercent + gloryCritBonusPercent + extraCritBonusPercent;
    const totalCritBonusDecimal = totalCritBonusPercent / 100;

    extraNonCritMultiplier = applyRepeatedMultiplier(
        extraNonCritMultiplier,
        bool('powerBoost'),
        int('powerBoostCount', 1),
        1 + totalCritBonusDecimal * 0.10
    );
    extraNonCritMultiplier = applyRepeatedMultiplier(extraNonCritMultiplier, bool('immovable'), int('immovableCount', 1), 1.2);
    sureStrikeNonCrit = applyRepeatedMultiplier(sureStrikeNonCrit, bool('sureStrike'), int('sureStrikeCount', 1), 1.5);

    generalPassiveMul = applyRepeatedMultiplier(
        generalPassiveMul,
        bool('firstImpact'),
        int('firstImpactCount', 1),
        isAoE ? 1.20 : 1.40
    );

    const flatPassives = [
        ['elemPowerUp', 'elemPowerUpCount', 1.10],
        ['darkIntuition', 'darkIntuitionCount', 1.20],
        ['justKillingNormal', 'justKillingNormalCount', 1.05],
        ['justKillingHp7', 'justKillingHp7Count', 1.20],
        ['variety', 'varietyCount', 1.15],
        ['powerCord', 'powerCordCount', 1.10],
        ['singleStrike', 'singleStrikeCount', 1.25],
        ['backstab', 'backstabCount', 1.35],
        ['defenseless', 'defenselessCount', 1.15],
        ['overcast', 'overcastCount', 1.15],
        ['protectOffense', 'protectOffenseCount', 1.10],
        ['fortify', 'fortifyCount', 1.05],
        ['natureWrath', 'natureWrathCount', 1.15]
    ];

    flatPassives.forEach(([flagId, countId, factor]) => {
        generalPassiveMul = applyRepeatedMultiplier(generalPassiveMul, bool(flagId), int(countId, 1), factor);
    });

    generalPassiveMul = applyRepeatedMultiplier(
        generalPassiveMul,
        bool('centerOfGravity') && isAoE,
        int('centerOfGravityCount', 1),
        1.30
    );

    if (bool('deadlyStrike')) {
        const dCount = int('debuffCount', 0);
        const dTypes = int('debuffTypes', 0);
        const debuffWeight = (dCount > 0 && dTypes > 0) ? dTypes + (dCount - dTypes) * 0.5 : 0;
        generalPassiveMul *= (1 + debuffWeight * 0.05);
    }

    const critMultiplier = Math.max(1, 1 + totalCritBonusDecimal);

    const charge = Math.max(0, int('charge', 0));
    const chargeAmp = Math.max(0, int('chargeAmp', 0));
    const growth = Math.max(0, int('growth', 0));
    const primalRage = Math.max(0, int('primalRage', 0));

    const chargeEffectPerStack = 0.03 * Math.pow(1.33, chargeAmp);
    const chargeMul = 1 + chargeEffectPerStack * charge;

    const growthPerStack = bool('hourglass') ? 0.0399 : 0.03;
    let growthBaseVal = growthPerStack;
    if (primalRage > 0) {
        for (let i = 0; i < primalRage; i++) {
            generalPassiveMul *= 1.05;
            growthBaseVal += 0.05;
        }
    }
    const growthMul = 1 + growthBaseVal * growth;

    let nonCritEquipMul = 1.0;
    if (bool('summondSword')) nonCritEquipMul *= 1.15;
    if (bool('heavyMace')) nonCritEquipMul *= 1.15;
    if (bool('swallow')) nonCritEquipMul *= 1.15;

    const commonEquipMul =
        (bool('torch') ? 1.05 : 1.0) *
        (bool('fan') ? 1.05 : 1.0) *
        (bool('warriorFlask') ? 1.05 : 1.0) *
        (bool('wizardFlask') ? 1.05 : 1.0);

    const critEquipMul = commonEquipMul;
    nonCritEquipMul *= commonEquipMul;

    const cookieCount = Math.min(3, Math.max(0, int('cookie', 0)));
    const cookieMul = 1 + 0.03 * cookieCount;

    const baseStat = moveType === 'physical' ? atk : matk;
    const typeBuff = moveType === 'physical' ? mightBuff : sorceryBuff;
    const totalTypeBuff = typeBuff * extraBuffMultiplier * passiveMultiplier * generalPassiveMul;

    const singleNonCritRaw =
        baseStat * hitRatio * totalTypeBuff * extraNonCritMultiplier *
        sureStrikeNonCrit * chargeMul * growthMul * nonCritEquipMul * cookieMul * combo;

    const singleCritRaw =
        baseStat * hitRatio * totalTypeBuff *
        chargeMul * growthMul * critEquipMul * cookieMul * critMultiplier * combo;

    return {
        moveType,
        moveTypeLabel: moveType === 'physical' ? '物理' : '魔法',
        atkElements,
        isMultiAttack: isAoE || hits > 1,
        hits,
        hitRatioVal: hits * (hitRatio * 100),
        totalCritBonusPercent,
        critMultiplier,
        ignoreDefMul,
        buffMul: typeBuff * extraBuffMultiplier,
        passiveMul: passiveMultiplier * generalPassiveMul,
        chargeMul,
        growthMul,
        singleCritRaw,
        singleNonCritRaw,
        totalCritRaw: singleCritRaw * hits,
        totalNonCritRaw: singleNonCritRaw * hits
    };
}

function computeDefenderFromValues(valuesMap, dynamicOverrides, opponentMulti) {
    const { num, int, bool } = makeValueReaders(valuesMap, dynamicOverrides);

    const hp = Math.max(1, num('defHp', 5000));
    const shield = Math.min(hp, Math.max(0, num('defShield', 0)));
    const baseRedRate = Math.min(99, Math.max(0, num('defBaseRedRate', 0)));
    const baseCritBonusRate = Math.max(0, num('defCritDmgRate', 150));
    const mana = Math.max(0, num('defMana', 0));
    const coins = Math.max(0, int('defCoins', 0));

    const barrier = Math.max(0, int('defBarrier', 0));
    const channel = Math.max(0, int('defChannel', 0));
    const might = Math.max(0, int('defMight', 0));
    const sorcery = Math.max(0, int('defSorcery', 0));
    const glory = Math.max(0, int('defGlory', 0));
    const sidekick = Math.max(0, int('defSidekick', 0));
    const regen = Math.max(0, int('defRegen', 0));
    const agility = Math.max(0, int('defAgility', 0));
    const spellShield = Math.max(0, int('defSpellShield', 0));

    const charge = Math.max(0, int('defCharge', 0));
    const growth = Math.max(0, int('defGrowth', 0));
    const catalystMul = bool('defBuffCatalyst') ? 1.2 : 1.0;
    const growthPerStack = bool('defHourglass') ? 0.0399 : 0.03;
    const gloryCritBonusRate = glory > 0 ? (20 + 10 * (glory - 1)) * catalystMul : 0;
    const finalCritDmgRate = baseCritBonusRate + gloryCritBonusRate;

    const barrierWeight = getBuffWeight(barrier);
    const channelWeight = getBuffWeight(channel);
    const totalBuffWeight =
        barrierWeight + channelWeight +
        getBuffWeight(might) + getBuffWeight(sorcery) +
        getBuffWeight(glory) + getBuffWeight(sidekick) +
        getBuffWeight(regen) + getBuffWeight(agility) +
        getBuffWeight(spellShield);

    const inputRedMul = Math.max(0.01, 1 - baseRedRate / 100);

    const barrierRedRatio = Math.min(0.95, barrierWeight * 0.20 * catalystMul);
    const buffRedMul = Math.max(0.01, 1 - barrierRedRatio);

    const growthRedRatio = Math.min(0.95, growth * growthPerStack);
    const growthRedMul = Math.max(0.01, 1 - growthRedRatio);

    let passiveRedRatio = 0;
    if (bool('defBarrierEx') && barrier > 0) {
        passiveRedRatio += barrierWeight * 0.075 * Math.max(0, int('defBarrierExCount', 1));
    }
    if (bool('defChannelBalance') && channel > 0) {
        passiveRedRatio += channelWeight * 0.075 * Math.max(0, int('defChannelBalanceCount', 1));
    }
    if (bool('defChargeUp') && charge > 0) {
        passiveRedRatio += charge * 0.01 * Math.max(0, int('defChargeUpCount', 1));
    }
    if (bool('defLightIntuition')) {
        passiveRedRatio += 0.15 * Math.max(0, int('defLightIntuitionCount', 1));
    }
    if (bool('defManaPotential') && mana > 0) {
        passiveRedRatio += Math.floor(mana / 20) * 0.01 * Math.max(0, int('defManaPotentialCount', 1));
    }
    if (bool('defGlitter') && coins > 0) {
        passiveRedRatio += coins * 0.06 * Math.max(0, int('defGlitterCount', 1));
    }
    if (bool('defProtector')) {
        passiveRedRatio += 0.075 * Math.max(0, int('defProtectorCount', 1));
    }

    const isMulti = opponentMulti !== undefined ? Boolean(opponentMulti) : bool('defEnemyMultiHit');
    if (bool('defMassProtector') && isMulti) {
        passiveRedRatio += 0.15 * Math.max(0, int('defMassProtectorCount', 1));
    }
    if (bool('defHeroDefense')) {
        passiveRedRatio += totalBuffWeight * 0.02 * Math.max(0, int('defHeroDefenseCount', 1));
    }
    if (bool('defShelter')) {
        passiveRedRatio += 0.15 * Math.max(0, int('defShelterCount', 1));
    }

    const critDefenseRatio = bool('defCritDefense')
        ? (finalCritDmgRate / 100) * 0.10 * Math.max(0, int('defCritDefenseCount', 1))
        : 0;

    const passiveNonCritRedMul = Math.max(0.01, 1 - passiveRedRatio);
    const passiveCritRedMul = Math.max(0.01, 1 - (passiveRedRatio + critDefenseRatio));

    const otherElementsNonCritMul = Math.max(0.01, buffRedMul * growthRedMul * passiveNonCritRedMul);
    const otherElementsCritMul = Math.max(0.01, buffRedMul * growthRedMul * passiveCritRedMul);

    const totalNonCritRedMul = Math.max(0.01, inputRedMul * otherElementsNonCritMul);
    const totalCritRedMul = Math.max(0.01, inputRedMul * otherElementsCritMul);

    const weakList = getCheckedValuesFromMap(valuesMap, 'def-weak-check').filter((v) => v !== 'none');
    const resistList = getCheckedValuesFromMap(valuesMap, 'def-resist-check');

    return {
        hp,
        shield,
        barrier,
        effectiveHp: hp + shield,
        baseRedRate,
        critBonusRate: finalCritDmgRate,
        inputRedMul,
        buffRedMul,
        growthRedMul,
        passiveNonCritRedMul,
        passiveCritRedMul,
        otherElementsNonCritMul,
        otherElementsCritMul,
        totalNonCritRedMul,
        totalCritRedMul,
        weakList,
        resistList,
        weakPhys: bool('defWeakPhys'),
        weakMag: bool('defWeakMag'),
        resistPhys: bool('defResistPhys'),
        resistMag: bool('defResistMag')
    };
}

function getAffinityMultiplier(attackRes, defRes) {
    let mul = 1.0;
    const matchedWeaks = [];
    const matchedResists = [];

    if (attackRes.moveType === 'physical') {
        if (defRes.weakPhys) {
            mul *= 1.5;
            matchedWeaks.push('物理');
        }
        if (defRes.resistPhys) {
            mul *= 0.5;
            matchedResists.push('物理');
        }
    }

    if (attackRes.moveType === 'magic') {
        if (defRes.weakMag) {
            mul *= 1.5;
            matchedWeaks.push('魔法');
        }
        if (defRes.resistMag) {
            mul *= 0.5;
            matchedResists.push('魔法');
        }
    }

    (attackRes.atkElements || []).forEach((el) => {
        if (defRes.weakList.includes(el)) {
            mul *= 1.5;
            matchedWeaks.push(ELEM_LABELS[el] || el);
        }
        if (defRes.resistList.includes(el)) {
            mul *= 0.5;
            matchedResists.push(ELEM_LABELS[el] || el);
        }
    });

    return { mul, matchedWeaks, matchedResists };
}

function evaluateShieldAndHp(dmgVal, defRes) {
    const hp = Math.max(1, defRes.hp || 5000);
    const shield = Math.min(hp, Math.max(0, defRes.shield || 0));
    const effectiveHp = hp + shield;
    const totalPct = effectiveHp > 0 ? Math.round((dmgVal / effectiveHp) * 100) : 0;

    if (dmgVal >= effectiveHp) {
        return {
            canKo: true,
            cellClass: 'dmg-ko',
            tagClass: 'ko-yes',
            label: `本体撃破 (${totalPct}%)`
        };
    }

    if (shield > 0 && dmgVal >= shield) {
        const remHp = Math.max(0, effectiveHp - dmgVal);
        return {
            canKo: false,
            cellClass: 'dmg-shield-break',
            tagClass: 'ko-shield-break',
            label: `盾割・残HP ${formatInt(remHp)} (${totalPct}%)`
        };
    }

    if (shield > 0) {
        const remShield = Math.max(0, shield - dmgVal);
        return {
            canKo: false,
            cellClass: 'dmg-survive',
            tagClass: 'ko-no',
            label: `残盾 ${formatInt(remShield)} (${totalPct}%)`
        };
    }

    const remHp = Math.max(0, hp - dmgVal);
    return {
        canKo: false,
        cellClass: 'dmg-survive',
        tagClass: 'ko-no',
        label: `残HP ${formatInt(remHp)} (${totalPct}%)`
    };
}

function getFinalDamageAgainstDefender(attackRes, defRes, actionMultiplier = 1) {
    const aff = getAffinityMultiplier(attackRes, defRes);
    const effNonCritRedMul = defRes.totalNonCritRedMul + (1 - defRes.totalNonCritRedMul) * (1 - attackRes.ignoreDefMul);
    const effCritRedMul = defRes.totalCritRedMul + (1 - defRes.totalCritRedMul) * (1 - attackRes.ignoreDefMul);

    const nonCritFinalSingle = attackRes.singleNonCritRaw * effNonCritRedMul * aff.mul;
    const critFinalSingle = attackRes.singleCritRaw * effCritRedMul * aff.mul;
    const totalCrit = critFinalSingle * attackRes.hits * actionMultiplier;
    const totalNonCrit = nonCritFinalSingle * attackRes.hits * actionMultiplier;

    const critEval = evaluateShieldAndHp(totalCrit, defRes);
    const nonCritEval = evaluateShieldAndHp(totalNonCrit, defRes);

    return {
        singleCrit: critFinalSingle,
        singleNonCrit: nonCritFinalSingle,
        totalCrit,
        totalNonCrit,
        defHp: defRes.hp,
        defShield: defRes.shield,
        effectiveHp: defRes.effectiveHp,
        critEval,
        nonCritEval,
        effNonCritRedMul,
        effCritRedMul,
        aff
    };
}

function formatKoCellHtml(dmgVal, evalInfo) {
    return `
        <td class="${evalInfo.cellClass}">
            ${formatInt(dmgVal)}<br>
            <span class="ko-status-tag ${evalInfo.tagClass}">${escapeHtml(evalInfo.label)}</span>
        </td>
    `;
}

function getCurrentFormValues() {
    clampDefenderShieldInput(true);
    const map = { ...dynamicState };
    document.querySelectorAll('input, select').forEach((el) => {
        if (!el.id) return;
        map[el.id] = el.type === 'checkbox' ? el.checked : el.value;
    });
    map['atk-elem-check'] = Array.from(document.querySelectorAll('.atk-elem-check:checked')).map((e) => e.value);
    map['def-weak-check'] = Array.from(document.querySelectorAll('.def-weak-check:checked')).map((e) => e.value);
    map['def-resist-check'] = Array.from(document.querySelectorAll('.def-resist-check:checked')).map((e) => e.value);
    return map;
}

function calculate() {
    const vals = getCurrentFormValues();
    const res = computeAttackFromValues(vals, null);

    document.getElementById('totalRatio').value = `${res.hitRatioVal.toFixed(1)}%`;
    document.getElementById('totalCritDamage').innerText = formatInt(res.totalCritRaw);
    document.getElementById('totalNonCritDamage').innerText = formatInt(res.totalNonCritRaw);
    document.getElementById('critDamage').innerText = formatInt(res.singleCritRaw);
    document.getElementById('nonCritDamage').innerText = formatInt(res.singleNonCritRaw);

    const sign = res.totalCritBonusPercent >= 0 ? '+' : '';
    document.getElementById('finalCritDmgDisp').innerText =
        `${sign}${res.totalCritBonusPercent.toFixed(1)}% (${res.critMultiplier.toFixed(2)}倍)`;
    document.getElementById('dispIgnoreDefMul').innerText = res.ignoreDefMul.toFixed(2);
    document.getElementById('dispBuffMul').innerText = res.buffMul.toFixed(2);
    document.getElementById('dispPassiveMul').innerText = res.passiveMul.toFixed(2);
    document.getElementById('dispChargeMul').innerText = res.chargeMul.toFixed(2);
    document.getElementById('dispGrowthMul').innerText = res.growthMul.toFixed(2);

    updateDefenderUI();

    return {
        totalCrit: formatInt(res.totalCritRaw),
        totalNonCrit: formatInt(res.totalNonCritRaw),
        moveType: res.moveType,
        moveTypeLabel: res.moveTypeLabel,
        hits: res.hits
    };
}

function updateDefenderUI() {
    clampDefenderShieldInput(true);
    const vals = getCurrentFormValues();
    const defRes = computeDefenderFromValues(vals, null);

    const useCritSide = Boolean(vals.defCritDefense);
    const otherMul = useCritSide ? defRes.otherElementsCritMul : defRes.otherElementsNonCritMul;
    const passiveMul = useCritSide ? defRes.passiveCritRedMul : defRes.passiveNonCritRedMul;
    const totalMul = useCritSide ? defRes.totalCritRedMul : defRes.totalNonCritRedMul;

    document.getElementById('defInputRedMulDisp').innerText = defRes.inputRedMul.toFixed(2);
    document.getElementById('defOtherElementsMulDisp').innerText = otherMul.toFixed(2);
    document.getElementById('defHpDisp').innerText = formatInt(defRes.hp);
    document.getElementById('defShieldDisp').innerText = formatInt(defRes.shield);
    const barrierDisp = document.getElementById('defBarrierDisp');
    if (barrierDisp) barrierDisp.innerText = `${defRes.barrier}個`;
    const quickBarrierInput = document.getElementById('quickBarrierInput');
    if (quickBarrierInput && document.activeElement !== quickBarrierInput) {
        quickBarrierInput.value = String(defRes.barrier);
    }

    const weakParts = [];
    if (defRes.weakPhys) weakParts.push('物理');
    if (defRes.weakMag) weakParts.push('魔法');
    defRes.weakList.forEach((k) => weakParts.push(ELEM_LABELS[k] || k));

    const resistParts = [];
    if (defRes.resistPhys) resistParts.push('物理');
    if (defRes.resistMag) resistParts.push('魔法');
    defRes.resistList.forEach((k) => resistParts.push(ELEM_LABELS[k] || k));

    document.getElementById('defWeakDisp').innerText = weakParts.length > 0 ? weakParts.join('・') : '弱点無し';
    document.getElementById('defResistDisp').innerText = resistParts.length > 0 ? resistParts.join('・') : 'なし';
    document.getElementById('defBuffRedMulDisp').innerText = defRes.buffRedMul.toFixed(2);
    document.getElementById('defGrowthRedMulDisp').innerText = defRes.growthRedMul.toFixed(2);
    document.getElementById('defPassiveRedMulDisp').innerText = passiveMul.toFixed(2);
    document.getElementById('defTotalRedMulDisp').innerText = totalMul.toFixed(2);
}

function setDynamicValue(id, rawVal, syncBox = true) {
    if (!(id in dynamicState)) return;
    const next = Math.max(0, parseInt(rawVal, 10) || 0);
    dynamicState[id] = next;
    const hidden = document.getElementById(id);
    if (hidden) hidden.value = String(next);
    const fstep = document.getElementById(`fstep_${id}`);
    if (fstep && syncBox) {
        fstep.value = String(next);
    }
    if (id === 'defBarrier') {
        const qb = document.getElementById('quickBarrierInput');
        if (qb && syncBox) qb.value = String(next);
    }
}

function stepFormField(id, delta) {
    if (!(id in dynamicState)) return;
    const next = Math.max(0, (parseInt(dynamicState[id], 10) || 0) + delta);
    setDynamicValue(id, next, true);
    calculate();
}

function setFormField(id, rawVal) {
    if (!(id in dynamicState)) return;
    const next = Math.max(0, parseInt(rawVal, 10) || 0);
    setDynamicValue(id, next, false);
    calculate();
}

function buildFormStepperCards(containerId, fieldIds) {
    const container = document.getElementById(containerId);
    if (!container) return;
    container.innerHTML = fieldIds.map((id) => {
        const val = Math.max(0, parseInt(dynamicState[id], 10) || 0);
        return `
            <div class="stepper-card">
                <span class="stepper-name">${escapeHtml(STEPPER_LABELS[id] || id)}</span>
                <div class="stepper-controls">
                    <button type="button" class="step-btn" data-step-target="${id}" data-step-delta="-1">-</button>
                    <input type="number" inputmode="numeric" min="0" class="step-val-input" id="fstep_${id}" data-step-input="${id}" value="${val}">
                    <button type="button" class="step-btn" data-step-target="${id}" data-step-delta="1">+</button>
                </div>
            </div>
        `;
    }).join('');
}

function syncAllStepperDisplays() {
    DYNAMIC_IDS.forEach((id) => {
        const next = Math.max(0, parseInt(dynamicState[id], 10) || 0);
        dynamicState[id] = next;
        const hidden = document.getElementById(id);
        if (hidden) hidden.value = String(next);
        const fstep = document.getElementById(`fstep_${id}`);
        if (fstep) fstep.value = String(next);
    });
    const qb = document.getElementById('quickBarrierInput');
    if (qb) qb.value = String(Math.max(0, parseInt(dynamicState.defBarrier, 10) || 0));
    ATTACK_DYNAMIC_IDS.forEach((id) => {
        const bstep = document.getElementById(`bstep_${id}`);
        if (bstep) {
            bstep.value = String(Math.max(0, parseInt(battleCustomValues[id], 10) || 0));
        }
    });
}

function initAllSteppers() {
    ensureDynamicInputs();
    buildFormStepperCards('atkBuffStepperGrid', ATK_BUFF_IDS);
    buildFormStepperCards('atkStackStepperGrid', ATK_STACK_IDS);
    buildFormStepperCards('defBuffStepperGrid', DEF_BUFF_IDS);
    buildFormStepperCards('defStackStepperGrid', DEF_STACK_IDS);
    buildBattleStepperGrids();
}

function collectFixedInputs() {
    const data = {};
    document.querySelectorAll('input, select').forEach((el) => {
        if (!el.id || EXCLUDED_FROM_SAVE.has(el.id)) return;
        data[el.id] = el.type === 'checkbox' ? el.checked : el.value;
    });
    data['atk-elem-check'] = Array.from(document.querySelectorAll('.atk-elem-check:checked')).map((e) => e.value);
    return data;
}

function applyFixedInputs(data) {
    if (!data) return;
    document.querySelectorAll('input, select').forEach((el) => {
        if (!el.id || EXCLUDED_FROM_SAVE.has(el.id) || !(el.id in data)) return;
        if (el.type === 'checkbox') {
            el.checked = Boolean(data[el.id]);
        } else {
            el.value = data[el.id];
        }
    });
    if (Array.isArray(data['atk-elem-check'])) {
        document.querySelectorAll('.atk-elem-check').forEach((el) => {
            el.checked = data['atk-elem-check'].includes(el.value);
        });
    }
}

function togglePin(kind, id) {
    const key = kind === 'record' ? STORAGE_KEYS.records : STORAGE_KEYS.defenders;
    const list = readStorage(key);
    const idx = list.findIndex((item) => item.id === id);
    if (idx === -1) return;
    list[idx].pinned = !Boolean(list[idx].pinned);
    writeStorage(key, list);
    if (kind === 'record') {
        renderRecords();
        if (document.getElementById('battlePage').classList.contains('active')) {
            renderBattleAndCompare();
        }
    } else {
        renderDefenders();
    }
}

function toggleRecordListCollapse() {
    isRecordListCollapsed = !isRecordListCollapsed;
    const btn = document.getElementById('toggleRecordListBtn');
    const listEl = document.getElementById('savedList');
    if (btn) btn.innerText = isRecordListCollapsed ? 'リスト展開' : 'リスト収納';
    if (listEl) listEl.classList.toggle('hidden', isRecordListCollapsed);
}

function clearRecordFilters() {
    const searchEl = document.getElementById('recordSearchInput');
    const filterEl = document.getElementById('recordTypeFilter');
    const sortEl = document.getElementById('recordSortSelect');
    if (searchEl) searchEl.value = '';
    if (filterEl) filterEl.value = 'all';
    if (sortEl) sortEl.value = 'pin_newest';
    isRecordListCollapsed = false;
    const toggleBtn = document.getElementById('toggleRecordListBtn');
    if (toggleBtn) toggleBtn.innerText = 'リスト収納';
    const listEl = document.getElementById('savedList');
    if (listEl) listEl.classList.remove('hidden');
    renderRecords();
}

function saveRecord() {
    const nameInput = document.getElementById('recordName');
    const tagInput = document.getElementById('recordTag');
    const summary = calculate();
    const timestamp = formatTimestamp();
    const name = nameInput.value.trim() || `構成 (${timestamp})`;
    const tag = tagInput ? tagInput.value.trim() : '';

    const record = {
        id: createUid(),
        name,
        tag,
        pinned: false,
        moveType: summary.moveType,
        savedAt: timestamp,
        inputs: collectFixedInputs(),
        result: {
            totalCrit: summary.totalCrit,
            totalNonCrit: summary.totalNonCrit
        }
    };

    const records = readStorage(STORAGE_KEYS.records);
    records.unshift(record);
    writeStorage(STORAGE_KEYS.records, records);
    nameInput.value = '';
    if (tagInput) tagInput.value = '';
    isRecordListCollapsed = false;
    const toggleBtn = document.getElementById('toggleRecordListBtn');
    if (toggleBtn) toggleBtn.innerText = 'リスト収納';
    const listEl = document.getElementById('savedList');
    if (listEl) listEl.classList.remove('hidden');
    renderRecords();
}

function applyRecord(id) {
    const target = readStorage(STORAGE_KEYS.records).find((r) => r.id === id);
    if (!target) return;
    applyFixedInputs(target.inputs);
    document.getElementById('recordName').value = target.name;
    const tagInput = document.getElementById('recordTag');
    if (tagInput) tagInput.value = target.tag || '';
    calculate();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteRecord(id) {
    const next = readStorage(STORAGE_KEYS.records).filter((r) => r.id !== id);
    writeStorage(STORAGE_KEYS.records, next);
    selectedCompareIds.delete(id);
    delete growthKindByKey[id];
    renderRecords();
}

function sortRecords(list, sortMode) {
    const arr = [...list];
    arr.sort((a, b) => {
        const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;

        if (sortMode === 'pin_name') {
            return String(a.name || '').localeCompare(String(b.name || ''), 'ja');
        }
        if (sortMode === 'pin_crit') {
            const critA = parseFormattedInt(a.result && a.result.totalCrit);
            const critB = parseFormattedInt(b.result && b.result.totalCrit);
            return critB - critA;
        }
        return 0;
    });
    return arr;
}

function renderRecords() {
    const listEl = document.getElementById('savedList');
    if (!listEl) return;
    listEl.classList.toggle('hidden', isRecordListCollapsed);
    if (isRecordListCollapsed) return;

    const searchEl = document.getElementById('recordSearchInput');
    const filterEl = document.getElementById('recordTypeFilter');
    const sortEl = document.getElementById('recordSortSelect');
    const query = searchEl ? searchEl.value.trim().toLowerCase() : '';
    const typeFilter = filterEl ? filterEl.value : 'all';
    const sortMode = sortEl ? sortEl.value : 'pin_newest';

    const records = readStorage(STORAGE_KEYS.records);
    const filtered = records.filter((r) => {
        const moveType = r.moveType || (r.inputs && r.inputs.moveType) || 'physical';
        if (typeFilter !== 'all' && moveType !== typeFilter) return false;
        if (!query) return true;
        const hay = `${r.name || ''} ${r.tag || ''} ${moveType === 'magic' ? '魔法' : '物理'}`.toLowerCase();
        return hay.includes(query);
    });

    if (records.length === 0) {
        listEl.innerHTML = '<div class="empty-msg">保存された構成はありません。</div>';
        return;
    }

    if (filtered.length === 0) {
        listEl.innerHTML = '<div class="empty-msg">条件に一致する構成がありません。</div>';
        return;
    }

    const sorted = sortRecords(filtered, sortMode);

    listEl.innerHTML = sorted.map((r) => {
        const moveType = r.moveType || (r.inputs && r.inputs.moveType) || 'physical';
        const typeLabel = moveType === 'magic' ? '魔法' : '物理';
        const tagHtml = r.tag ? `<span class="saved-tag-pill">${escapeHtml(r.tag)}</span>` : '';
        const pinActiveClass = r.pinned ? 'active' : '';
        const pinLabel = r.pinned ? '★' : '☆';
        return `
            <div class="saved-item ${r.pinned ? 'pinned' : ''}">
                <div class="saved-info">
                    <div class="saved-name-row">
                        <span class="saved-name">${escapeHtml(r.name)}</span>
                        <span class="badge">${escapeHtml(typeLabel)}</span>
                        ${tagHtml}
                    </div>
                    <div class="saved-sub">総会心 ${escapeHtml(r.result.totalCrit)} / 総非会心 ${escapeHtml(r.result.totalNonCrit)} (${escapeHtml(r.savedAt)})</div>
                </div>
                <div class="saved-actions">
                    <button type="button" class="btn btn-pin ${pinActiveClass}" data-action="pin-record" data-id="${escapeHtml(r.id)}" title="お気に入り固定">${pinLabel}</button>
                    <button type="button" class="btn btn-load" data-action="load-record" data-id="${escapeHtml(r.id)}">呼出</button>
                    <button type="button" class="btn btn-edit" data-action="edit-record" data-id="${escapeHtml(r.id)}">編集</button>
                    <button type="button" class="btn btn-delete" data-action="delete-record" data-id="${escapeHtml(r.id)}">削除</button>
                </div>
            </div>
        `;
    }).join('');
}

function collectDynamicValues() {
    return DYNAMIC_IDS.reduce((acc, id) => {
        acc[id] = Math.max(0, parseInt(dynamicState[id], 10) || 0);
        return acc;
    }, {});
}

function applyDynamicValues(vals) {
    if (!vals) return;
    DYNAMIC_IDS.forEach((id) => {
        if (id in vals) {
            setDynamicValue(id, vals[id], true);
        }
    });
    syncAllStepperDisplays();
}

function formatPresetSummary(vals) {
    const parts = [];
    if ((vals.might || 0) > 0) parts.push(`M${vals.might}`);
    if ((vals.sorcery || 0) > 0) parts.push(`S${vals.sorcery}`);
    if ((vals.glory || 0) > 0) parts.push(`G${vals.glory}`);
    if ((vals.barrier || 0) > 0) parts.push(`B${vals.barrier}`);
    if ((vals.defBarrier || 0) > 0) parts.push(`受B${vals.defBarrier}`);
    if ((vals.channel || 0) > 0) parts.push(`CH${vals.channel}`);
    parts.push(`C:${vals.charge || 0}`);
    parts.push(`成長:${vals.growth || 0}`);
    return parts.join(' ');
}

function savePreset() {
    const nameInput = document.getElementById('presetName');
    const fallback = `プリセット (${formatTimestamp()})`;
    const name = nameInput.value.trim() || fallback;

    const preset = {
        id: createUid(),
        name,
        values: collectDynamicValues()
    };

    const presets = readStorage(STORAGE_KEYS.presets);
    presets.unshift(preset);
    writeStorage(STORAGE_KEYS.presets, presets);
    nameInput.value = '';
    renderPresets(preset.id);
}

function applySelectedPreset(source) {
    const selectId = source === 'def' ? 'defPresetSelect' : 'presetSelect';
    const id = document.getElementById(selectId).value;
    if (!id) return;
    const target = readStorage(STORAGE_KEYS.presets).find((p) => p.id === id);
    if (!target) return;
    applyDynamicValues(target.values);
    calculate();
}

function deleteSelectedPreset() {
    const id = document.getElementById('presetSelect').value;
    if (!id) return;
    const next = readStorage(STORAGE_KEYS.presets).filter((p) => p.id !== id);
    writeStorage(STORAGE_KEYS.presets, next);
    renderPresets('');
}

function renderPresets(selectedId) {
    const presets = readStorage(STORAGE_KEYS.presets);
    const selects = [document.getElementById('presetSelect'), document.getElementById('defPresetSelect')];

    selects.forEach((select) => {
        if (!select) return;
        const current = selectedId !== undefined ? selectedId : select.value;
        if (presets.length === 0) {
            select.innerHTML = '<option value="">プリセット未登録</option>';
            return;
        }
        select.innerHTML = '<option value="">プリセットを選択...</option>' + presets.map((p) =>
            `<option value="${escapeHtml(p.id)}">${escapeHtml(p.name)} (${escapeHtml(formatPresetSummary(p.values))})</option>`
        ).join('');
        if (current && presets.some((p) => p.id === current)) {
            select.value = current;
        }
    });
}

function collectDefenderInputs() {
    clampDefenderShieldInput(true);
    const data = { ...dynamicState };
    DEFENDER_SAVE_IDS.forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        data[id] = el.type === 'checkbox' ? el.checked : el.value;
    });
    data['def-weak-check'] = Array.from(document.querySelectorAll('.def-weak-check:checked')).map((e) => e.value);
    data['def-resist-check'] = Array.from(document.querySelectorAll('.def-resist-check:checked')).map((e) => e.value);
    return data;
}

function applyDefenderInputs(data) {
    if (!data) return;
    Object.keys(data).forEach((key) => {
        if (key === 'def-weak-check') {
            document.querySelectorAll('.def-weak-check').forEach((el) => {
                el.checked = data[key].includes(el.value);
            });
            return;
        }
        if (key === 'def-resist-check') {
            document.querySelectorAll('.def-resist-check').forEach((el) => {
                el.checked = data[key].includes(el.value);
            });
            return;
        }
        if (key in dynamicState) {
            setDynamicValue(key, data[key], true);
            return;
        }
        const el = document.getElementById(key);
        if (!el) return;
        if (el.type === 'checkbox') {
            el.checked = Boolean(data[key]);
        } else {
            el.value = data[key];
        }
    });
    clampDefenderShieldInput(true);
    syncAllStepperDisplays();
}

function toggleDefenderListCollapse() {
    isDefenderListCollapsed = !isDefenderListCollapsed;
    const btn = document.getElementById('toggleDefenderListBtn');
    const listEl = document.getElementById('defenderList');
    if (btn) btn.innerText = isDefenderListCollapsed ? 'リスト展開' : 'リスト収納';
    if (listEl) listEl.classList.toggle('hidden', isDefenderListCollapsed);
}

function clearDefenderFilters() {
    const searchEl = document.getElementById('defenderSearchInput');
    const sortEl = document.getElementById('defenderSortSelect');
    if (searchEl) searchEl.value = '';
    if (sortEl) sortEl.value = 'pin_newest';
    isDefenderListCollapsed = false;
    const toggleBtn = document.getElementById('toggleDefenderListBtn');
    if (toggleBtn) toggleBtn.innerText = 'リスト収納';
    const listEl = document.getElementById('defenderList');
    if (listEl) listEl.classList.remove('hidden');
    renderDefenders();
}

function saveDefender() {
    const nameInput = document.getElementById('defSaveName');
    const tagInput = document.getElementById('defSaveTag');
    const name = nameInput.value.trim() || `受けモンスター (${formatTimestamp()})`;
    const tag = tagInput ? tagInput.value.trim() : '';
    const inputs = collectDefenderInputs();
    const hp = Math.max(1, parseFloat(inputs.defHp) || 5000);
    const shield = Math.min(hp, Math.max(0, parseFloat(inputs.defShield) || 0));

    const defender = {
        id: createUid(),
        name,
        tag,
        pinned: false,
        savedAt: formatTimestamp(),
        inputs,
        hp,
        shield,
        baseRedRate: parseFloat(inputs.defBaseRedRate) || 0,
        critDmgRate: parseFloat(inputs.defCritDmgRate) || 150
    };

    const list = readStorage(STORAGE_KEYS.defenders);
    list.unshift(defender);
    writeStorage(STORAGE_KEYS.defenders, list);
    nameInput.value = '';
    if (tagInput) tagInput.value = '';
    isDefenderListCollapsed = false;
    const toggleBtn = document.getElementById('toggleDefenderListBtn');
    if (toggleBtn) toggleBtn.innerText = 'リスト収納';
    const listEl = document.getElementById('defenderList');
    if (listEl) listEl.classList.remove('hidden');
    renderDefenders();
}

function loadDefender(id) {
    const target = readStorage(STORAGE_KEYS.defenders).find((d) => d.id === id);
    if (!target) return;
    applyDefenderInputs(target.inputs);
    document.getElementById('defSaveName').value = target.name;
    const tagInput = document.getElementById('defSaveTag');
    if (tagInput) tagInput.value = target.tag || '';
    updateDefenderUI();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function deleteDefender(id) {
    const next = readStorage(STORAGE_KEYS.defenders).filter((d) => d.id !== id);
    writeStorage(STORAGE_KEYS.defenders, next);
    renderDefenders();
}

function sortDefenders(list, sortMode) {
    const arr = [...list];
    arr.sort((a, b) => {
        const pinDiff = (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0);
        if (pinDiff !== 0) return pinDiff;

        if (sortMode === 'pin_name') {
            return String(a.name || '').localeCompare(String(b.name || ''), 'ja');
        }
        if (sortMode === 'pin_hp') {
            const hpA = (Math.max(1, parseFloat(a.hp) || 5000)) + Math.max(0, parseFloat(a.shield) || 0);
            const hpB = (Math.max(1, parseFloat(b.hp) || 5000)) + Math.max(0, parseFloat(b.shield) || 0);
            return hpB - hpA;
        }
        return 0;
    });
    return arr;
}

function renderDefenders() {
    const listEl = document.getElementById('defenderList');
    if (!listEl) return;
    listEl.classList.toggle('hidden', isDefenderListCollapsed);
    if (isDefenderListCollapsed) return;

    const searchEl = document.getElementById('defenderSearchInput');
    const sortEl = document.getElementById('defenderSortSelect');
    const query = searchEl ? searchEl.value.trim().toLowerCase() : '';
    const sortMode = sortEl ? sortEl.value : 'pin_newest';

    const defenders = readStorage(STORAGE_KEYS.defenders);
    const filtered = defenders.filter((d) => {
        if (!query) return true;
        const hpVal = d.hp ?? (d.inputs && d.inputs.defHp) ?? 5000;
        const shVal = d.shield ?? (d.inputs && d.inputs.defShield) ?? 0;
        const hay = `${d.name || ''} ${d.tag || ''} HP${hpVal} 盾${shVal}`.toLowerCase();
        return hay.includes(query);
    });

    if (defenders.length === 0) {
        listEl.innerHTML = '<div class="empty-msg">保存された受けモンスターはありません。</div>';
        return;
    }

    if (filtered.length === 0) {
        listEl.innerHTML = '<div class="empty-msg">条件に一致する受けモンスターがありません。</div>';
        return;
    }

    const sorted = sortDefenders(filtered, sortMode);

    listEl.innerHTML = sorted.map((d) => {
        const hpVal = Math.max(1, parseFloat(d.hp ?? (d.inputs && d.inputs.defHp) ?? 5000) || 5000);
        const shVal = Math.min(hpVal, Math.max(0, parseFloat(d.shield ?? (d.inputs && d.inputs.defShield) ?? 0) || 0));
        const tagHtml = d.tag ? `<span class="saved-tag-pill">${escapeHtml(d.tag)}</span>` : '';
        const shieldText = shVal > 0 ? ` / 盾:${formatInt(shVal)}` : '';
        const pinActiveClass = d.pinned ? 'active' : '';
        const pinLabel = d.pinned ? '★' : '☆';
        return `
            <div class="saved-item ${d.pinned ? 'pinned' : ''}">
                <div class="saved-info">
                    <div class="saved-name-row">
                        <span class="saved-name">${escapeHtml(d.name)}</span>
                        ${tagHtml}
                    </div>
                    <div class="saved-sub">HP:${formatInt(hpVal)}${shieldText} / 減少率:${d.baseRedRate}% / 会心DMG:+${d.critDmgRate}%</div>
                </div>
                <div class="saved-actions">
                    <button type="button" class="btn btn-pin ${pinActiveClass}" data-action="pin-defender" data-id="${escapeHtml(d.id)}" title="お気に入り固定">${pinLabel}</button>
                    <button type="button" class="btn btn-load" data-action="load-defender" data-id="${escapeHtml(d.id)}">呼出</button>
                    <button type="button" class="btn btn-edit" data-action="edit-defender" data-id="${escapeHtml(d.id)}">編集</button>
                    <button type="button" class="btn btn-delete" data-action="delete-defender" data-id="${escapeHtml(d.id)}">削除</button>
                </div>
            </div>
        `;
    }).join('');
}

function openEditModal(kind, id) {
    const key = kind === 'record' ? STORAGE_KEYS.records : STORAGE_KEYS.defenders;
    const item = readStorage(key).find((x) => x.id === id);
    if (!item) return;

    editingTarget = { kind, id };
    document.getElementById('editModalTitle').innerText =
        kind === 'record' ? '攻撃構成の編集' : '受けモンスターの編集';
    document.getElementById('editItemName').value = item.name || '';
    document.getElementById('editItemTag').value = item.tag || '';
    document.getElementById('editOverwriteInputs').checked = false;
    document.getElementById('editModalHint').innerText =
        kind === 'record'
            ? '「上書き更新」にチェックを入れると、現在「1. 攻撃・保存」に入力中のステータス・技・パッシブ・装備で中身を更新します。'
            : '「上書き更新」にチェックを入れると、現在「2. 受け側」に入力中の体力・シールド・バリア・減少率・弱点/耐性・パッシブで中身を更新します。';

    document.getElementById('editModal').classList.remove('hidden');
}

function closeEditModal() {
    editingTarget = null;
    document.getElementById('editModal').classList.add('hidden');
}

function saveEditModal() {
    if (!editingTarget) return;
    const { kind, id } = editingTarget;
    const newName = document.getElementById('editItemName').value.trim();
    const newTag = document.getElementById('editItemTag').value.trim();
    const overwrite = document.getElementById('editOverwriteInputs').checked;

    if (kind === 'record') {
        const list = readStorage(STORAGE_KEYS.records);
        const idx = list.findIndex((r) => r.id === id);
        if (idx !== -1) {
            const current = list[idx];
            current.name = newName || current.name;
            current.tag = newTag;
            current.savedAt = formatTimestamp();
            if (overwrite) {
                const summary = calculate();
                current.inputs = collectFixedInputs();
                current.moveType = summary.moveType;
                current.result = {
                    totalCrit: summary.totalCrit,
                    totalNonCrit: summary.totalNonCrit
                };
            }
            list[idx] = current;
            writeStorage(STORAGE_KEYS.records, list);
            renderRecords();
            if (document.getElementById('battlePage').classList.contains('active')) {
                renderBattleAndCompare();
            }
        }
    } else {
        const list = readStorage(STORAGE_KEYS.defenders);
        const idx = list.findIndex((d) => d.id === id);
        if (idx !== -1) {
            const current = list[idx];
            current.name = newName || current.name;
            current.tag = newTag;
            current.savedAt = formatTimestamp();
            if (overwrite) {
                const inputs = collectDefenderInputs();
                const hp = Math.max(1, parseFloat(inputs.defHp) || 5000);
                const shield = Math.min(hp, Math.max(0, parseFloat(inputs.defShield) || 0));
                current.inputs = inputs;
                current.hp = hp;
                current.shield = shield;
                current.baseRedRate = parseFloat(inputs.defBaseRedRate) || 0;
                current.critDmgRate = parseFloat(inputs.defCritDmgRate) || 150;
            }
            list[idx] = current;
            writeStorage(STORAGE_KEYS.defenders, list);
            renderDefenders();
            if (document.getElementById('battlePage').classList.contains('active')) {
                renderBattleAndCompare();
            }
        }
    }

    closeEditModal();
}

function onBattleModeChange() {
    const mode = document.getElementById('battleDynamicMode').value;
    const panel = document.getElementById('battleCustomPanel');
    if (panel) {
        panel.classList.toggle('hidden', mode !== 'custom');
    }
    if (mode === 'custom') {
        buildBattleStepperGrids();
    }
    renderBattleAndCompare();
}

function renderBattleCardsHtml(ids) {
    return ids.map((id) => {
        const val = Math.max(0, parseInt(battleCustomValues[id], 10) || 0);
        return `
            <div class="stepper-card">
                <span class="stepper-name">${escapeHtml(STEPPER_LABELS[id] || id)}</span>
                <div class="stepper-controls">
                    <button type="button" class="step-btn" data-bstep-target="${id}" data-step-delta="-1">-</button>
                    <input type="number" inputmode="numeric" min="0" class="step-val-input" id="bstep_${id}" data-bstep-input="${id}" value="${val}">
                    <button type="button" class="step-btn" data-bstep-target="${id}" data-step-delta="1">+</button>
                </div>
            </div>
        `;
    }).join('');
}

function buildBattleStepperGrids() {
    const buffGrid = document.getElementById('battleBuffStepperGrid');
    const stackGrid = document.getElementById('battleStackStepperGrid');
    if (buffGrid) buffGrid.innerHTML = renderBattleCardsHtml(ATK_BUFF_IDS);
    if (stackGrid) stackGrid.innerHTML = renderBattleCardsHtml(ATK_STACK_IDS);
}

function stepBattleValue(id, delta) {
    const next = Math.max(0, (parseInt(battleCustomValues[id], 10) || 0) + delta);
    battleCustomValues[id] = next;
    const input = document.getElementById(`bstep_${id}`);
    if (input) input.value = String(next);
    renderBattleAndCompare();
}

function setBattleValue(id, rawVal) {
    const next = Math.max(0, parseInt(rawVal, 10) || 0);
    battleCustomValues[id] = next;
    const input = document.getElementById(`bstep_${id}`);
    if (input && String(next) !== String(rawVal)) {
        input.value = String(next);
    }
    renderBattleAndCompare();
}

function syncBattleCustomFromCurrent() {
    ATTACK_DYNAMIC_IDS.forEach((id) => {
        battleCustomValues[id] = Math.max(0, parseInt(dynamicState[id], 10) || 0);
    });
    buildBattleStepperGrids();
    renderBattleAndCompare();
}

function clearBattleCustomValues() {
    ATTACK_DYNAMIC_IDS.forEach((id) => {
        battleCustomValues[id] = 0;
    });
    buildBattleStepperGrids();
    renderBattleAndCompare();
}

function toggleCompareId(id, checked) {
    if (checked) {
        selectedCompareIds.add(id);
    } else {
        selectedCompareIds.delete(id);
    }
    renderCompareTable();
    renderGrowthAnalysis();
}

function getBattleActionCount() {
    const el = document.getElementById('battleActionCount');
    return Math.max(1, parseInt(el && el.value, 10) || 1);
}

function getActiveDefenderRes(dynamicMode, opponentMulti) {
    const defenders = readStorage(STORAGE_KEYS.defenders);
    const defId = document.getElementById('battleDefenderSelect').value;
    const savedDef = defenders.find((d) => d.id === defId);
    const defValues = savedDef ? savedDef.inputs : getCurrentFormValues();

    let defOverrides = null;
    if (dynamicMode === 'zero') {
        defOverrides = {
            defBarrier: 0, defChannel: 0, defMight: 0, defSorcery: 0,
            defGlory: 0, defSidekick: 0, defRegen: 0, defAgility: 0,
            defSpellShield: 0, defCharge: 0, defGrowth: 0
        };
    } else if (!savedDef) {
        defOverrides = {
            defBarrier: Math.max(0, parseInt(dynamicState.defBarrier, 10) || 0)
        };
    }

    return {
        label: savedDef ? savedDef.name : '現在の受け側入力値',
        res: computeDefenderFromValues(defValues, defOverrides, opponentMulti)
    };
}

function getAttackDynamicOverrides(dynamicMode) {
    if (dynamicMode === 'zero') {
        return ATTACK_DYNAMIC_IDS.reduce((acc, k) => ({ ...acc, [k]: 0 }), {});
    }
    if (dynamicMode === 'custom') {
        return { ...battleCustomValues };
    }
    return null;
}

function renderBattleAndCompare() {
    const defenders = readStorage(STORAGE_KEYS.defenders);
    const defSelect = document.getElementById('battleDefenderSelect');
    const prevDefId = defSelect.value;

    defSelect.innerHTML = '<option value="">現在の受け側入力値を使用</option>' + defenders.map((d) => {
        const hpVal = Math.max(1, parseFloat(d.hp ?? (d.inputs && d.inputs.defHp) ?? 5000) || 5000);
        const shVal = Math.min(hpVal, Math.max(0, parseFloat(d.shield ?? (d.inputs && d.inputs.defShield) ?? 0) || 0));
        const shLabel = shVal > 0 ? `+盾${formatInt(shVal)}` : '';
        return `<option value="${escapeHtml(d.id)}">${escapeHtml(d.name)} (HP:${formatInt(hpVal)}${shLabel} / 減少${d.baseRedRate}%)</option>`;
    }).join('');

    if (prevDefId && defenders.some((d) => d.id === prevDefId)) {
        defSelect.value = prevDefId;
    }

    const dynamicMode = document.getElementById('battleDynamicMode').value;
    const actionCount = getBattleActionCount();
    const panel = document.getElementById('battleCustomPanel');
    if (panel) {
        panel.classList.toggle('hidden', dynamicMode !== 'custom');
    }
    if (dynamicMode === 'custom') {
        buildBattleStepperGrids();
    }

    const sampleDefInfo = getActiveDefenderRes(dynamicMode, null);
    const hpSummaryEl = document.getElementById('battleTargetHpSummary');
    if (hpSummaryEl) {
        const shStr = sampleDefInfo.res.shield > 0
            ? ` + シールド ${formatInt(sampleDefInfo.res.shield)}（計 ${formatInt(sampleDefInfo.res.effectiveHp)}）`
            : '';
        const barStr = sampleDefInfo.res.barrier > 0 ? ` / バリア ${sampleDefInfo.res.barrier}個` : '';
        hpSummaryEl.innerText = `受けHP: ${formatInt(sampleDefInfo.res.hp)}${shStr}${barStr}`;
    }

    const atkOverrides = getAttackDynamicOverrides(dynamicMode);
    const records = readStorage(STORAGE_KEYS.records);
    const battleArea = document.getElementById('battleResultArea');

    if (records.length === 0) {
        battleArea.innerHTML = '<div class="empty-msg">保存された攻撃モンスター構成がありません。「1. 攻撃・保存」画面で構成を保存してください。</div>';
    } else {
        const rowsHtml = records.map((r) => {
            const atkRes = computeAttackFromValues(r.inputs, atkOverrides);
            const defInfo = getActiveDefenderRes(dynamicMode, atkRes.isMultiAttack);
            const finalDmg = getFinalDamageAgainstDefender(atkRes, defInfo.res, actionCount);

            const elemsText = (atkRes.atkElements || []).map((k) => ELEM_LABELS[k] || k).join('/');
            const affNotes = [];
            if (finalDmg.aff.matchedWeaks.length > 0) affNotes.push(`弱点(${finalDmg.aff.matchedWeaks.join(',')})×1.5`);
            if (finalDmg.aff.matchedResists.length > 0) affNotes.push(`耐性(${finalDmg.aff.matchedResists.join(',')})×0.5`);

            const redInfo = `被ダメ:${finalDmg.effNonCritRedMul.toFixed(2)}(会心${finalDmg.effCritRedMul.toFixed(2)})`;
            const noteSuffix = affNotes.length > 0 ? ` / ${affNotes.join(' ')}` : '';
            const tagBadge = r.tag ? `<span class="saved-tag-pill">${escapeHtml(r.tag)}</span>` : '';

            return `
                <tr>
                    <td>
                        ${escapeHtml(r.name)}<span class="badge">${escapeHtml(atkRes.moveTypeLabel)}/${escapeHtml(elemsText || '無')}</span>${tagBadge}
                        <div class="table-sub-note">${escapeHtml(redInfo + noteSuffix)}</div>
                    </td>
                    <td>${formatInt(finalDmg.singleCrit)}</td>
                    ${formatKoCellHtml(finalDmg.totalCrit, finalDmg.critEval)}
                    <td>${formatInt(finalDmg.singleNonCrit)}</td>
                    ${formatKoCellHtml(finalDmg.totalNonCrit, finalDmg.nonCritEval)}
                </tr>
            `;
        }).join('');

        const shHead = sampleDefInfo.res.shield > 0
            ? ` + シールド ${formatInt(sampleDefInfo.res.shield)}（計 ${formatInt(sampleDefInfo.res.effectiveHp)}）`
            : '';
        const actionNote = actionCount > 1 ? ` / ${actionCount}行動累計` : '';
        const totalColLabel = actionCount > 1 ? `総会心(${actionCount}回)` : '総会心 / 判定';
        const nonCritColLabel = actionCount > 1 ? `総非会心(${actionCount}回)` : '総非会心 / 判定';

        battleArea.innerHTML = `
            <div class="saved-sub">受け対象: <strong>${escapeHtml(sampleDefInfo.label)}</strong>（HP ${formatInt(sampleDefInfo.res.hp)}${shHead}${actionNote}）</div>
            <table class="compare-table">
                <thead>
                    <tr>
                        <th>攻撃構成</th>
                        <th>単発会心</th>
                        <th>${totalColLabel}</th>
                        <th>単発非会心</th>
                        <th>${nonCritColLabel}</th>
                    </tr>
                </thead>
                <tbody>${rowsHtml}</tbody>
            </table>
        `;
    }

    renderCompareCheckboxes();
    renderCompareTable();
    renderGrowthAnalysis();
}

function renderCompareCheckboxes() {
    const boxEl = document.getElementById('compareCheckboxes');
    const records = readStorage(STORAGE_KEYS.records);

    if (records.length === 0) {
        boxEl.innerHTML = '<div class="empty-msg">比較できる構成がありません。</div>';
        return;
    }

    boxEl.innerHTML = records.map((r) => {
        const checked = selectedCompareIds.has(r.id) ? 'checked' : '';
        return `
            <label class="compare-chip">
                <input type="checkbox" class="compare-target-check" data-compare-id="${escapeHtml(r.id)}" ${checked}>
                <span>${escapeHtml(r.name)}</span>
            </label>
        `;
    }).join('');
}

function renderCompareTable() {
    const areaEl = document.getElementById('compareTableArea');
    const records = readStorage(STORAGE_KEYS.records);
    const dynamicMode = document.getElementById('battleDynamicMode').value;
    const actionCount = getBattleActionCount();
    const atkOverrides = getAttackDynamicOverrides(dynamicMode);

    const targetRecords = selectedCompareIds.size > 0
        ? records.filter((r) => selectedCompareIds.has(r.id))
        : records;

    if (targetRecords.length === 0) {
        areaEl.innerHTML = '<div class="empty-msg">比較対象の構成がありません。</div>';
        return;
    }

    const items = targetRecords.map((r) => {
        const atkRes = computeAttackFromValues(r.inputs, atkOverrides);
        const defInfo = getActiveDefenderRes(dynamicMode, atkRes.isMultiAttack);
        const finalDmg = getFinalDamageAgainstDefender(atkRes, defInfo.res, actionCount);
        return { name: r.name, atkRes, finalDmg };
    });

    const maxTotalCrit = Math.max(...items.map((i) => i.finalDmg.totalCrit));
    const maxTotalNonCrit = Math.max(...items.map((i) => i.finalDmg.totalNonCrit));
    const baseSample = items[0].finalDmg;
    const defSummaryText = baseSample.defShield > 0
        ? `HP ${formatInt(baseSample.defHp)} + 盾 ${formatInt(baseSample.defShield)}（計 ${formatInt(baseSample.effectiveHp)}）`
        : `HP ${formatInt(baseSample.defHp)}`;

    const headers = items.map((i) => `<th>${escapeHtml(i.name)}</th>`).join('');
    const rowType = items.map((i) => {
        const elemsText = (i.atkRes.atkElements || []).map((k) => ELEM_LABELS[k] || k).join('/');
        return `<td>${escapeHtml(i.atkRes.moveTypeLabel)} / ${escapeHtml(elemsText || '無')} / ${i.atkRes.hits}h</td>`;
    }).join('');
    const rowIgnoreMul = items.map((i) => `<td>${i.atkRes.ignoreDefMul.toFixed(2)}倍</td>`).join('');
    const rowRedMul = items.map((i) => `<td>${i.finalDmg.effNonCritRedMul.toFixed(2)}倍</td>`).join('');
    const rowAffMul = items.map((i) => `<td>${i.finalDmg.aff.mul.toFixed(2)}倍</td>`).join('');
    const rowSingleCrit = items.map((i) => `<td>${formatInt(i.finalDmg.singleCrit)}</td>`).join('');
    const rowTotalCrit = items.map((i) => {
        const diff = maxTotalCrit > 0 ? Math.round((i.finalDmg.totalCrit / maxTotalCrit) * 100) : 100;
        const ev = i.finalDmg.critEval;
        return `
            <td class="${ev.cellClass}">
                <strong>${formatInt(i.finalDmg.totalCrit)}</strong><br>
                <span class="ko-status-tag ${ev.tagClass}">${escapeHtml(ev.label)}</span>
                <span class="table-ratio-note"> (最大比${diff}%)</span>
            </td>
        `;
    }).join('');
    const rowSingleNonCrit = items.map((i) => `<td>${formatInt(i.finalDmg.singleNonCrit)}</td>`).join('');
    const rowTotalNonCrit = items.map((i) => {
        const diff = maxTotalNonCrit > 0 ? Math.round((i.finalDmg.totalNonCrit / maxTotalNonCrit) * 100) : 100;
        const ev = i.finalDmg.nonCritEval;
        return `
            <td class="${ev.cellClass}">
                <strong>${formatInt(i.finalDmg.totalNonCrit)}</strong><br>
                <span class="ko-status-tag ${ev.tagClass}">${escapeHtml(ev.label)}</span>
                <span class="table-ratio-note"> (最大比${diff}%)</span>
            </td>
        `;
    }).join('');

    areaEl.innerHTML = `
        <div class="saved-sub">比較基準: <strong>${defSummaryText}</strong>${actionCount > 1 ? ` / ${actionCount}行動累計` : ''}</div>
        <table class="compare-table">
            <thead>
                <tr>
                    <th>比較項目</th>
                    ${headers}
                </tr>
            </thead>
            <tbody>
                <tr><td>タイプ / 属性 / hit</td>${rowType}</tr>
                <tr><td>防御無視倍率</td>${rowIgnoreMul}</tr>
                <tr><td>軽減適用倍率</td>${rowRedMul}</tr>
                <tr><td>弱点・耐性倍率</td>${rowAffMul}</tr>
                <tr><td>単発会心ダメ</td>${rowSingleCrit}</tr>
                <tr><td>総会心ダメ (判定/最大比)</td>${rowTotalCrit}</tr>
                <tr><td>単発非会心ダメ</td>${rowSingleNonCrit}</tr>
                <tr><td>総非会心ダメ (判定/最大比)</td>${rowTotalNonCrit}</tr>
            </tbody>
        </table>
    `;
}

function inferDefaultDamageKind(inputsMap, dynamicMode) {
    const overrides = getAttackDynamicOverrides(dynamicMode);
    const atkRes = computeAttackFromValues(inputsMap, overrides);
    const defInfo = getActiveDefenderRes(dynamicMode, atkRes.isMultiAttack);
    const finalDmg = getFinalDamageAgainstDefender(atkRes, defInfo.res, 1);

    const hasNonCritSpecial = Boolean(
        inputsMap && (
            inputsMap.immovable ||
            inputsMap.sureStrike ||
            inputsMap.powerBoost ||
            inputsMap.immutableGlory ||
            inputsMap.summondSword ||
            inputsMap.heavyMace ||
            inputsMap.swallow
        )
    );

    if (hasNonCritSpecial && finalDmg.totalNonCrit >= finalDmg.totalCrit * 0.9) {
        return 'nonCrit';
    }
    return finalDmg.totalCrit >= finalDmg.totalNonCrit ? 'crit' : 'nonCrit';
}

function getEffectiveDamageKind(key, inputsMap, dynamicMode) {
    if (key in growthKindByKey && (growthKindByKey[key] === 'crit' || growthKindByKey[key] === 'nonCrit')) {
        return growthKindByKey[key];
    }
    return inferDefaultDamageKind(inputsMap, dynamicMode);
}

function setCharacterGrowthKind(key, kind) {
    if (kind !== 'crit' && kind !== 'nonCrit') return;
    growthKindByKey[key] = kind;
    renderGrowthAnalysis();
}

function resetCharacterGrowthKinds() {
    Object.keys(growthKindByKey).forEach((k) => {
        delete growthKindByKey[k];
    });
    renderGrowthAnalysis();
}

function buildGrowthSeriesForSource(name, inputsMap, baseOverrides, targetField, damageKind, dynamicMode) {
    const counts = Array.from({ length: GROWTH_MAX_COUNT + 1 }, (_, idx) => idx);
    const damages = counts.map((count) => {
        const overrides = {
            ...(baseOverrides || {}),
            [targetField]: count
        };
        const atkRes = computeAttackFromValues(inputsMap, overrides);
        const defInfo = getActiveDefenderRes(dynamicMode, atkRes.isMultiAttack);
        const finalDmg = getFinalDamageAgainstDefender(atkRes, defInfo.res, 1);
        return damageKind === 'nonCrit' ? finalDmg.totalNonCrit : finalDmg.totalCrit;
    });

    const baseDmg = damages[0];
    return counts.map((count, idx) => {
        const dmg = damages[idx];
        const prevDmg = idx > 0 ? damages[idx - 1] : dmg;

        const baselineMul = baseDmg > 0 ? dmg / baseDmg : 1;
        const baselinePct = baseDmg > 0 ? ((dmg - baseDmg) / baseDmg) * 100 : 0;
        const stepPct = idx === 0
            ? 0
            : (prevDmg > 0 ? ((dmg - prevDmg) / prevDmg) * 100 : 0);

        return {
            name,
            damageKind,
            count,
            dmg,
            baselineMul,
            baselinePct,
            stepPct
        };
    });
}

function formatPctSign(val) {
    const sign = val > 0 ? '+' : '';
    return `${sign}${val.toFixed(1)}%`;
}

function drawGrowthChart(seriesList, targetLabel) {
    const canvas = document.getElementById('growthChartCanvas');
    if (!canvas) return;

    const dpr = window.devicePixelRatio || 1;
    const cssWidth = canvas.clientWidth || 600;
    const cssHeight = canvas.clientHeight || 260;
    canvas.width = Math.round(cssWidth * dpr);
    canvas.height = Math.round(cssHeight * dpr);

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssWidth, cssHeight);

    const padLeft = 64;
    const padRight = 16;
    const padTop = 28;
    const padBottom = 34;
    const plotW = Math.max(40, cssWidth - padLeft - padRight);
    const plotH = Math.max(40, cssHeight - padTop - padBottom);

    const allDmgs = seriesList.flatMap((s) => s.points.map((p) => p.dmg));
    let minVal = allDmgs.length > 0 ? Math.min(...allDmgs, 0) : 0;
    let maxVal = allDmgs.length > 0 ? Math.max(...allDmgs, 100) : 100;

    if (Math.abs(maxVal - minVal) < 1e-6) {
        maxVal = minVal + 100;
    } else {
        const margin = (maxVal - minVal) * 0.16;
        minVal = Math.max(0, minVal - margin * 0.4);
        maxVal += margin;
    }

    const xForCount = (count) => padLeft + (count / GROWTH_MAX_COUNT) * plotW;
    const yForVal = (val) => padTop + ((maxVal - val) / (maxVal - minVal)) * plotH;

    ctx.font = '11px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';

    const ticks = 4;
    for (let i = 0; i <= ticks; i++) {
        const ratio = i / ticks;
        const val = maxVal - ratio * (maxVal - minVal);
        const y = padTop + ratio * plotH;

        ctx.strokeStyle = 'rgba(148, 163, 184, 0.16)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padLeft, y);
        ctx.lineTo(padLeft + plotW, y);
        ctx.stroke();

        ctx.fillStyle = '#94a3b8';
        ctx.fillText(formatInt(val), padLeft - 6, y);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    for (let c = 0; c <= GROWTH_MAX_COUNT; c++) {
        const x = xForCount(c);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillText(`${c}個`, x, padTop + plotH + 8);
    }

    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillStyle = '#93c5fd';
    ctx.fillText(`${targetLabel} (0〜10個) 追加ごとのダメージ推移`, padLeft, 6);

    seriesList.forEach((s, idx) => {
        const color = GROWTH_SERIES_COLORS[idx % GROWTH_SERIES_COLORS.length];
        ctx.strokeStyle = color;
        ctx.fillStyle = color;
        ctx.lineWidth = 2.2;

        ctx.beginPath();
        s.points.forEach((p, pIdx) => {
            const x = xForCount(p.count);
            const y = yForVal(p.dmg);
            if (pIdx === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        });
        ctx.stroke();

        ctx.font = '9px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
        ctx.textAlign = 'center';

        s.points.forEach((p) => {
            const x = xForCount(p.count);
            const y = yForVal(p.dmg);

            ctx.beginPath();
            ctx.arc(x, y, 3.2, 0, Math.PI * 2);
            ctx.fill();

            const dir = idx % 2 === 0 ? -1 : 1;
            const dmgLabel = formatInt(p.dmg);
            const rateLabel = p.count === 0 ? '基準' : formatPctSign(p.baselinePct);
            const labelText = `${dmgLabel}(${rateLabel})`;

            const rawY = y + dir * 12;
            const labelY = Math.min(padTop + plotH - 6, Math.max(padTop + 10, rawY));
            ctx.fillStyle = '#f8fafc';
            ctx.fillText(labelText, x, labelY);
            ctx.fillStyle = color;
        });
    });
}

function renderGrowthTable(seriesList, targetLabel) {
    const tableArea = document.getElementById('growthTableArea');
    if (!tableArea) return;

    if (seriesList.length === 0) {
        tableArea.innerHTML = '<div class="empty-msg">表示するデータがありません。</div>';
        return;
    }

    const rowsHtml = Array.from({ length: GROWTH_MAX_COUNT + 1 }, (_, countIdx) => {
        const cells = seriesList.map((s) => {
            const pt = s.points[countIdx];
            const baseText = countIdx === 0 ? '基準' : `${formatPctSign(pt.baselinePct)} (${pt.baselineMul.toFixed(2)}倍)`;
            const stepText = countIdx === 0 ? '-' : formatPctSign(pt.stepPct);
            return `
                <td>
                    <strong>${formatInt(pt.dmg)}</strong><br>
                    <span class="table-sub-note">0比:${escapeHtml(baseText)} / 前回:${escapeHtml(stepText)}</span>
                </td>
            `;
        }).join('');

        return `<tr><td>${escapeHtml(targetLabel)} ${countIdx}個</td>${cells}</tr>`;
    }).join('');

    const headers = seriesList.map((s, idx) => {
        const color = GROWTH_SERIES_COLORS[idx % GROWTH_SERIES_COLORS.length];
        const kindTag = s.damageKind === 'nonCrit' ? '非会心' : '会心';
        return `<th><span class="growth-swatch" style="background:${color};display:inline-block;margin-right:4px;vertical-align:middle;"></span>${escapeHtml(s.name)} <span class="table-ratio-note">[${kindTag}]</span></th>`;
    }).join('');

    tableArea.innerHTML = `
        <table class="compare-table">
            <thead>
                <tr>
                    <th>個数</th>
                    ${headers}
                </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
        </table>
    `;
}

function renderGrowthPerCharKindBar(sources, dynamicMode) {
    const barEl = document.getElementById('growthPerCharKindBar');
    if (!barEl) return;

    barEl.innerHTML = sources.map((src, idx) => {
        const color = GROWTH_SERIES_COLORS[idx % GROWTH_SERIES_COLORS.length];
        const activeKind = getEffectiveDamageKind(src.key, src.inputs, dynamicMode);
        return `
            <div class="growth-kind-chip">
                <span class="growth-swatch" style="background:${color};"></span>
                <span>${escapeHtml(src.name)}</span>
                <select class="growth-kind-select" data-growth-kind-key="${escapeHtml(src.key)}" aria-label="${escapeHtml(src.name)}のダメージ種別">
                    <option value="crit" ${activeKind === 'crit' ? 'selected' : ''}>会心</option>
                    <option value="nonCrit" ${activeKind === 'nonCrit' ? 'selected' : ''}>非会心</option>
                </select>
            </div>
        `;
    }).join('');
}

function renderGrowthAnalysis() {
    const legendEl = document.getElementById('growthLegend');
    if (!legendEl) return;

    const targetField = document.getElementById('growthTargetSelect').value || 'might';
    const dynamicMode = document.getElementById('battleDynamicMode').value || 'current';
    const baseOverrides = getAttackDynamicOverrides(dynamicMode);

    const records = readStorage(STORAGE_KEYS.records);
    const chosenRecords = selectedCompareIds.size > 0
        ? records.filter((r) => selectedCompareIds.has(r.id))
        : records;

    const sources = chosenRecords.length > 0
        ? chosenRecords.map((r) => ({ key: r.id, name: r.name, inputs: r.inputs }))
        : [{ key: '__current__', name: '現在の攻撃入力値', inputs: getCurrentFormValues() }];

    renderGrowthPerCharKindBar(sources, dynamicMode);

    const seriesList = sources.map((src) => {
        const kind = getEffectiveDamageKind(src.key, src.inputs, dynamicMode);
        return {
            key: src.key,
            name: src.name,
            damageKind: kind,
            points: buildGrowthSeriesForSource(src.name, src.inputs, baseOverrides, targetField, kind, dynamicMode)
        };
    });

    legendEl.innerHTML = seriesList.map((s, idx) => {
        const color = GROWTH_SERIES_COLORS[idx % GROWTH_SERIES_COLORS.length];
        const maxPt = s.points[s.points.length - 1];
        const kindLabel = s.damageKind === 'nonCrit' ? '非会心' : '会心';
        const growthBadge = formatPctSign(maxPt.baselinePct);

        return `
            <span class="growth-legend-item">
                <span class="growth-swatch" style="background:${color};"></span>
                <span>${escapeHtml(s.name)} (${kindLabel})</span>
                <span class="text-accent">${formatInt(maxPt.dmg)} (${escapeHtml(growthBadge)})</span>
            </span>
        `;
    }).join('');

    const targetLabel = STEPPER_LABELS[targetField] || targetField;

    drawGrowthChart(seriesList, targetLabel);
    renderGrowthTable(seriesList, targetLabel);
}

function bindEvents() {
    document.querySelectorAll('.nav-tab[data-page]').forEach((tab) => {
        tab.addEventListener('click', () => switchPage(tab.getAttribute('data-page')));
    });

    document.getElementById('toggleRecordListBtn').addEventListener('click', toggleRecordListCollapse);
    document.getElementById('resetAttackBtn').addEventListener('click', resetAttackInputs);
    document.getElementById('saveRecordBtn').addEventListener('click', saveRecord);
    document.getElementById('recordSearchInput').addEventListener('input', renderRecords);
    document.getElementById('recordTypeFilter').addEventListener('change', renderRecords);
    document.getElementById('recordSortSelect').addEventListener('change', renderRecords);
    document.getElementById('clearRecordFilterBtn').addEventListener('click', clearRecordFilters);

    document.getElementById('savePresetBtn').addEventListener('click', savePreset);
    document.getElementById('applyPresetCalcBtn').addEventListener('click', () => applySelectedPreset('calc'));
    document.getElementById('deletePresetBtn').addEventListener('click', deleteSelectedPreset);

    document.getElementById('toggleDefenderListBtn').addEventListener('click', toggleDefenderListCollapse);
    document.getElementById('resetDefenderBtn').addEventListener('click', resetDefenderInputs);
    document.getElementById('saveDefenderBtn').addEventListener('click', saveDefender);
    document.getElementById('defenderSearchInput').addEventListener('input', renderDefenders);
    document.getElementById('defenderSortSelect').addEventListener('change', renderDefenders);
    document.getElementById('clearDefenderFilterBtn').addEventListener('click', clearDefenderFilters);
    document.getElementById('applyPresetDefBtn').addEventListener('click', () => applySelectedPreset('def'));

    document.getElementById('quickBarrierMinusBtn').addEventListener('click', () => {
        stepFormField('defBarrier', -1);
        if (document.getElementById('battlePage').classList.contains('active')) {
            renderBattleAndCompare();
        }
    });
    document.getElementById('quickBarrierPlusBtn').addEventListener('click', () => {
        stepFormField('defBarrier', 1);
        if (document.getElementById('battlePage').classList.contains('active')) {
            renderBattleAndCompare();
        }
    });
    document.getElementById('quickBarrierInput').addEventListener('input', (e) => {
        setFormField('defBarrier', e.target.value);
        if (document.getElementById('battlePage').classList.contains('active')) {
            renderBattleAndCompare();
        }
    });
    document.getElementById('quickBarrierInput').addEventListener('change', (e) => {
        setDynamicValue('defBarrier', e.target.value, true);
        calculate();
        if (document.getElementById('battlePage').classList.contains('active')) {
            renderBattleAndCompare();
        }
    });

    document.getElementById('closeEditModalBtn').addEventListener('click', closeEditModal);
    document.getElementById('cancelEditModalBtn').addEventListener('click', closeEditModal);
    document.getElementById('saveEditModalBtn').addEventListener('click', saveEditModal);
    document.getElementById('editModal').addEventListener('click', (e) => {
        if (e.target.id === 'editModal') closeEditModal();
    });

    document.getElementById('battleDefenderSelect').addEventListener('change', renderBattleAndCompare);
    document.getElementById('battleDynamicMode').addEventListener('change', onBattleModeChange);
    document.getElementById('battleActionCount').addEventListener('change', renderBattleAndCompare);
    document.getElementById('syncBattleCustomBtn').addEventListener('click', syncBattleCustomFromCurrent);
    document.getElementById('clearBattleCustomBtn').addEventListener('click', clearBattleCustomValues);

    document.getElementById('growthTargetSelect').addEventListener('change', renderGrowthAnalysis);
    document.getElementById('resetGrowthKindsBtn').addEventListener('click', resetCharacterGrowthKinds);

    window.addEventListener('resize', () => {
        if (document.getElementById('battlePage').classList.contains('active')) {
            renderGrowthAnalysis();
        }
    });

    let lastTouchEnd = 0;
    document.addEventListener('touchend', (e) => {
        if (e.target.closest('input, textarea, select')) return;
        const now = Date.now();
        if (now - lastTouchEnd <= 300) {
            e.preventDefault();
        }
        lastTouchEnd = now;
    }, { passive: false });

    document.addEventListener('click', (e) => {
        const stepBtn = e.target.closest('button[data-step-target]');
        if (stepBtn) {
            const targetId = stepBtn.getAttribute('data-step-target');
            const delta = parseInt(stepBtn.getAttribute('data-step-delta'), 10) || 0;
            stepFormField(targetId, delta);
            return;
        }

        const bstepBtn = e.target.closest('button[data-bstep-target]');
        if (bstepBtn) {
            const targetId = bstepBtn.getAttribute('data-bstep-target');
            const delta = parseInt(bstepBtn.getAttribute('data-step-delta'), 10) || 0;
            stepBattleValue(targetId, delta);
            return;
        }

        const actionBtn = e.target.closest('button[data-action][data-id]');
        if (actionBtn) {
            const action = actionBtn.getAttribute('data-action');
            const id = actionBtn.getAttribute('data-id');
            if (action === 'pin-record') togglePin('record', id);
            else if (action === 'load-record') applyRecord(id);
            else if (action === 'edit-record') openEditModal('record', id);
            else if (action === 'delete-record') deleteRecord(id);
            else if (action === 'pin-defender') togglePin('defender', id);
            else if (action === 'load-defender') loadDefender(id);
            else if (action === 'edit-defender') openEditModal('defender', id);
            else if (action === 'delete-defender') deleteDefender(id);
        }
    });

    document.addEventListener('input', (e) => {
        const el = e.target;
        if (el.matches('input[data-step-input]')) {
            setFormField(el.getAttribute('data-step-input'), el.value);
            return;
        }
        if (el.matches('input[data-bstep-input]')) {
            setBattleValue(el.getAttribute('data-bstep-input'), el.value);
            return;
        }
        if (
            el.id === 'battleDefenderSelect' ||
            el.id === 'battleDynamicMode' ||
            el.id === 'battleActionCount' ||
            el.id === 'growthTargetSelect' ||
            el.id === 'recordSearchInput' ||
            el.id === 'defenderSearchInput' ||
            el.id === 'quickBarrierInput' ||
            el.id === 'editItemName' ||
            el.id === 'editItemTag' ||
            el.matches('select.growth-kind-select[data-growth-kind-key]')
        ) return;
        calculate();
    });

    document.addEventListener('change', (e) => {
        const el = e.target;
        if (el.matches('input.compare-target-check[data-compare-id]')) {
            toggleCompareId(el.getAttribute('data-compare-id'), el.checked);
            return;
        }
        if (el.matches('select.growth-kind-select[data-growth-kind-key]')) {
            setCharacterGrowthKind(el.getAttribute('data-growth-kind-key'), el.value);
            return;
        }
        if (el.matches('input[data-step-input]')) {
            setDynamicValue(el.getAttribute('data-step-input'), el.value, true);
            calculate();
            return;
        }
        if (el.matches('input[data-bstep-input]')) {
            setBattleValue(el.getAttribute('data-bstep-input'), el.value);
            return;
        }
        if (
            el.id === 'battleDefenderSelect' ||
            el.id === 'battleDynamicMode' ||
            el.id === 'battleActionCount' ||
            el.id === 'growthTargetSelect' ||
            el.id === 'recordTypeFilter' ||
            el.id === 'recordSortSelect' ||
            el.id === 'defenderSortSelect' ||
            el.id === 'quickBarrierInput' ||
            el.id === 'editOverwriteInputs'
        ) return;
        calculate();
    });
}

document.addEventListener('DOMContentLoaded', () => {
    initAllSteppers();
    initialAttackSnapshot = capturePageDefaults('calcPage');
    initialDefenderSnapshot = capturePageDefaults('defenderPage');
    bindEvents();
    calculate();
    renderRecords();
    renderPresets();
    renderDefenders();
    renderBattleAndCompare();
});