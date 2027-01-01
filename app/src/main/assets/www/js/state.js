/**
 * Oil Empire AI - Shared Game State & Catalogs
 * Single source of truth used by engine.js, agents.js, ui.js, and main.js
 */
(function (global) {
  'use strict';

  const SAVE_KEY = 'oil_empire_ai_save_v1';

  const UPGRADE_CATALOG = [
    {
      id: 'drillSpeed',
      maxLevel: 5,
      baseCost: 900,
      costMult: 1.75,
      icon: 'drill',
      nameKey: 'upg_drill_speed',
      descKey: 'upg_drill_speed_desc'
    },
    {
      id: 'pipeWidth',
      maxLevel: 5,
      baseCost: 1100,
      costMult: 1.8,
      icon: 'pipe',
      nameKey: 'upg_pipe_width',
      descKey: 'upg_pipe_width_desc'
    },
    {
      id: 'seismicDepth',
      maxLevel: 5,
      baseCost: 850,
      costMult: 1.7,
      icon: 'dowser',
      nameKey: 'upg_seismic',
      descKey: 'upg_seismic_desc'
    },
    {
      id: 'siloCapacity',
      maxLevel: 5,
      baseCost: 1000,
      costMult: 1.7,
      icon: 'silo',
      nameKey: 'upg_silo',
      descKey: 'upg_silo_desc'
    },
    {
      id: 'refineryTech',
      maxLevel: 5,
      baseCost: 1800,
      costMult: 1.85,
      icon: 'refinery',
      nameKey: 'upg_refinery',
      descKey: 'upg_refinery_desc'
    },
    {
      id: 'tankerFleet',
      maxLevel: 5,
      baseCost: 1200,
      costMult: 1.75,
      icon: 'wagon',
      nameKey: 'upg_tanker',
      descKey: 'upg_tanker_desc'
    },
    {
      id: 'ecoFilters',
      maxLevel: 5,
      baseCost: 1300,
      costMult: 1.7,
      icon: 'leaf',
      nameKey: 'upg_eco',
      descKey: 'upg_eco_desc'
    }
  ];

  const REGION_PARCELS = [
    {
      id: 'arabian_sands',
      nameKey: 'reg_arabian_sands',
      biome: 'desert',
      baseBid: 1800,
      richness: 1.0,
      rockDensity: 0.18,
      gasRatio: 0.25,
      depthScale: 1.0,
      durationDays: 120,
      unlockSeason: 1,
      color: '#c98a38'
    },
    {
      id: 'emerald_coast',
      nameKey: 'reg_emerald_coast',
      biome: 'coast',
      baseBid: 2600,
      richness: 1.28,
      rockDensity: 0.26,
      gasRatio: 0.35,
      depthScale: 1.1,
      durationDays: 130,
      unlockSeason: 1,
      color: '#2d7885'
    },
    {
      id: 'basalt_canyon',
      nameKey: 'reg_basalt_canyon',
      biome: 'canyon',
      baseBid: 3400,
      richness: 1.55,
      rockDensity: 0.42,
      gasRatio: 0.4,
      depthScale: 1.2,
      durationDays: 140,
      unlockSeason: 2,
      color: '#a84732'
    },
    {
      id: 'ancient_salt_dome',
      nameKey: 'reg_salt_dome',
      biome: 'dome',
      baseBid: 4500,
      richness: 1.9,
      rockDensity: 0.35,
      gasRatio: 0.55,
      depthScale: 1.3,
      durationDays: 150,
      unlockSeason: 3,
      color: '#6e588c'
    }
  ];

  const RIVAL_DEFS = [
    {
      id: 'goldenFalcon',
      nameKey: 'rival_golden_falcon',
      avatar: 'falcon',
      color: '#c88a28',
      personality: 'aggressive',
      startingCash: 9500,
      startingShares: 12,
      ecoFocus: 0.45
    },
    {
      id: 'ecoPetro',
      nameKey: 'rival_eco_petro',
      avatar: 'leaf',
      color: '#3e7c4d',
      personality: 'eco',
      startingCash: 9200,
      startingShares: 10,
      ecoFocus: 0.9
    },
    {
      id: 'blackStorm',
      nameKey: 'rival_black_storm',
      avatar: 'storm',
      color: '#b84a32',
      personality: 'gambler',
      startingCash: 9800,
      startingShares: 8,
      ecoFocus: 0.3
    }
  ];

  function createInitialState() {
    return {
      version: 3,
      lang: 'ar', // 'ar' | 'en'
      soundEnabled: true,
      hapticsEnabled: true,
      screen: 'menu', // 'menu' | 'hub' | 'auction' | 'field' | 'report'
      season: 1,
      townShares: 15, // Player ownership toward Mayor (51%)
      companyName: 'شركة النجم للنفط',
      cash: 10000,
      totalRevenue: 0,
      totalExpenses: 0,
      totalBarrelsExtracted: 0,
      totalBarrelsRefined: 0,
      totalSpills: 0,

      // Values & ESG Metrics (القيم)
      values: {
        ecoScore: 78,      // 0..100 (affects tax & VIP contracts)
        reputation: 72,    // 0..100 (affects contract rewards & loans)
        workerMorale: 82,  // 0..100 (affects drill & tanker speed)
        efficiency: 75     // 0..100 (calculated from extraction vs waste)
      },

      // Workshop Upgrades
      upgrades: {
        drillSpeed: 1,
        pipeWidth: 1,
        seismicDepth: 1,
        siloCapacity: 1,
        refineryTech: 1,
        tankerFleet: 1,
        ecoFilters: 1
      },

      // Player's 3 AI Agents (الوكلاء الأذكياء)
      agents: {
        geoScout: {
          id: 'geoScout',
          enabled: true,
          level: 1,
          strategy: 'balanced', // 'aggressive' | 'balanced' | 'eco'
          cooldown: 0,
          actionsCount: 0,
          lastActionKey: 'agent_idle',
          lastActionArgs: {}
        },
        marketTrader: {
          id: 'marketTrader',
          enabled: true,
          level: 1,
          strategy: 'balanced',
          cooldown: 0,
          actionsCount: 0,
          lastActionKey: 'agent_idle',
          lastActionArgs: {}
        },
        opsEco: {
          id: 'opsEco',
          enabled: true,
          level: 1,
          strategy: 'eco',
          cooldown: 0,
          actionsCount: 0,
          lastActionKey: 'agent_idle',
          lastActionArgs: {}
        }
      },

      agentLogs: [],

      // Competitor AI Corporations
      rivals: RIVAL_DEFS.map(def => ({
        id: def.id,
        nameKey: def.nameKey,
        avatar: def.avatar,
        color: def.color,
        personality: def.personality,
        cash: def.startingCash,
        netWorth: def.startingCash,
        shares: def.startingShares || 10,
        barrels: 0,
        ecoScore: Math.round(def.ecoFocus * 100),
        reputation: Math.round(50 + def.ecoFocus * 40),
        wonParcels: 0
      })),

      // Global Market Prices (per barrel)
      market: {
        eastPrice: 28,
        westPrice: 31,
        gasPrice: 18,
        refinedMult: 1.85,
        eastTrend: 1,
        westTrend: -1,
        historyEast: [26, 27, 29, 28, 30, 29, 28],
        historyWest: [29, 30, 32, 31, 33, 30, 31],
        activeEvent: null // { id, titleKey, descKey, timer }
      },

      // Active Supply Contracts
      contracts: [],

      // Current Auction / Field Session
      currentParcel: null,
      fieldStats: null,
      lastSeasonReport: null
    };
  }

  function getUpgradeCost(upgradeId, currentLevel) {
    const def = UPGRADE_CATALOG.find(u => u.id === upgradeId);
    if (!def) return 999999;
    return Math.round(def.baseCost * Math.pow(def.costMult, currentLevel - 1) / 50) * 50;
  }

  function getAgentUpgradeCost(currentLevel) {
    return Math.round(1400 * Math.pow(1.85, currentLevel - 1) / 50) * 50;
  }

  function saveGame(state) {
    try {
      const payload = JSON.stringify({
        version: state.version,
        lang: state.lang,
        soundEnabled: state.soundEnabled,
        hapticsEnabled: state.hapticsEnabled,
        season: state.season,
        townShares: state.townShares || 15,
        companyName: state.companyName,
        cash: state.cash,
        totalRevenue: state.totalRevenue,
        totalExpenses: state.totalExpenses,
        totalBarrelsExtracted: state.totalBarrelsExtracted,
        totalBarrelsRefined: state.totalBarrelsRefined,
        totalSpills: state.totalSpills,
        values: state.values,
        upgrades: state.upgrades,
        agents: state.agents,
        rivals: state.rivals,
        market: state.market,
        contracts: state.contracts
      });
      if (global.AndroidBridge && typeof global.AndroidBridge.saveGame === 'function') {
        global.AndroidBridge.saveGame(payload);
      }
      localStorage.setItem(SAVE_KEY, payload);
      return true;
    } catch (e) {
      return false;
    }
  }

  function loadGame() {
    try {
      let raw = null;
      if (global.AndroidBridge && typeof global.AndroidBridge.loadGame === 'function') {
        raw = global.AndroidBridge.loadGame();
      }
      if (!raw) {
        raw = localStorage.getItem(SAVE_KEY);
      }
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      const base = createInitialState();
      return Object.assign(base, parsed, {
        values: Object.assign(base.values, parsed.values || {}),
        upgrades: Object.assign(base.upgrades, parsed.upgrades || {}),
        agents: Object.assign(base.agents, parsed.agents || {}),
        market: Object.assign(base.market, parsed.market || {}),
        screen: 'hub'
      });
    } catch (e) {
      return null;
    }
  }

  function clearSave() {
    try {
      if (global.AndroidBridge && typeof global.AndroidBridge.saveGame === 'function') {
        global.AndroidBridge.saveGame('');
      }
      localStorage.removeItem(SAVE_KEY);
    } catch (e) {
      // ignore
    }
  }

  global.OilState = {
    SAVE_KEY,
    UPGRADE_CATALOG,
    REGION_PARCELS,
    RIVAL_DEFS,
    createInitialState,
    getUpgradeCost,
    getAgentUpgradeCost,
    saveGame,
    loadGame,
    clearSave
  };
})(window);
