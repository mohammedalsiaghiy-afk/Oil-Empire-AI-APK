/**
 * Oil Empire AI - Application Bootstrapper & Screen Coordinator
 * Connects OilState, OilI18n, OilAudio, OilAgents, OilEngine, and OilUI.
 */
(function (global) {
  'use strict';

  let state = null;
  let fieldSpeed = 1;
  let fieldPaused = false;
  let fieldAutoRefine = false;
  let activeTool = 'rig';

  function $(id) {
    return document.getElementById(id);
  }

  function t(key, params) {
    return global.OilI18n ? global.OilI18n.t(key, params) : key;
  }

  function saveCurrentGame() {
    if (state && global.OilState) {
      global.OilState.saveGame(state);
    }
  }

  function ensureSeasonContracts() {
    if (!state) return;
    if (global.OilAgents && typeof global.OilAgents.generateContracts === 'function') {
      try {
        if (!state.contracts || state.contracts.length === 0) {
          state.contracts = global.OilAgents.generateContracts(state);
        }
        return;
      } catch (e) {
        // fallback below
      }
    }
    if (!state.contracts || state.contracts.length === 0) {
      const s = state.season || 1;
      state.contracts = [
        {
          id: 'c_east_' + s,
          buyerKey: 'east_market',
          targetBarrels: 90 + s * 35,
          deliveredBarrels: 0,
          rewardCash: 950 + s * 350,
          rewardRep: 5,
          accepted: false,
          completed: false
        },
        {
          id: 'c_west_' + s,
          buyerKey: 'west_market',
          targetBarrels: 140 + s * 45,
          deliveredBarrels: 0,
          rewardCash: 1600 + s * 480,
          rewardRep: 8,
          accepted: false,
          completed: false
        }
      ];
    }
  }

  function enterMenu() {
    if (global.OilEngine && typeof global.OilEngine.stop === 'function') {
      try { global.OilEngine.stop(); } catch (e) {}
    }
    OilUI.showScreen('menu');
    OilUI.renderMenu(state);
  }

  function enterHub() {
    if (global.OilEngine && typeof global.OilEngine.stop === 'function') {
      try { global.OilEngine.stop(); } catch (e) {}
    }
    ensureSeasonContracts();
    OilUI.showScreen('hub');
    OilUI.renderHub(state);
    saveCurrentGame();
  }

  function pickSeasonParcel() {
    const parcels = (global.OilState && global.OilState.REGION_PARCELS) || [];
    const unlocked = parcels.filter((p) => (state.season || 1) >= (p.unlockSeason || 1));
    const pool = unlocked.length > 0 ? unlocked : parcels;
    const idx = ((state.season || 1) - 1) % pool.length;
    return Object.assign({}, pool[idx]);
  }

  function startSeasonAuction() {
    const parcel = pickSeasonParcel();
    OilUI.startAuction(state, parcel, (result) => {
      if (!result) {
        enterHub();
        return;
      }
      if (result.won) {
        state.cash = Math.max(0, state.cash - result.finalBid);
        state.totalExpenses = (state.totalExpenses || 0) + result.finalBid;
        state.currentParcel = result.parcel;
        saveCurrentGame();
        OilUI.showToast(t('auction_won', { parcel: t(result.parcel.nameKey) }), 'gold');
        startFieldSession(result.parcel);
      } else {
        const winner = (state.rivals || []).find((r) => r.id === result.winnerId);
        if (winner) {
          winner.wonParcels = (winner.wonParcels || 0) + 1;
          winner.cash = Math.max(500, (winner.cash || 0) - result.finalBid);
        }
        saveCurrentGame();
        OilUI.showToast(t('auction_lost', { rival: result.winnerName }), 'warning');
        enterHub();
      }
    });
  }

  function handleEngineSound(sfxName) {
    if (!global.OilAudio) return;
    switch (sfxName) {
      case 'drill': global.OilAudio.playDrill(); break;
      case 'scan': global.OilAudio.playScan(); break;
      case 'oil':
      case 'oilFound': global.OilAudio.playOilFound(); break;
      case 'cash': global.OilAudio.playCash(); break;
      case 'alarm': global.OilAudio.playAlarm(); break;
      case 'upgrade': global.OilAudio.playUpgrade(); break;
      case 'bid': global.OilAudio.playBid(); break;
      case 'gavel': global.OilAudio.playGavel(); break;
      default: global.OilAudio.playClick(); break;
    }
  }

  function startFieldSession(parcel) {
    const targetParcel = parcel || state.currentParcel || pickSeasonParcel();
    state.currentParcel = targetParcel;
    fieldSpeed = 1;
    fieldPaused = false;
    fieldAutoRefine = false;
    activeTool = 'rig';

    OilUI.showScreen('field');
    const canvas = $('field-canvas');

    const engineCallbacks = {
      onUpdateHud: (hudData) => {
        if (hudData && (hudData.activeTool || hudData.tool)) activeTool = hudData.activeTool || hudData.tool;
        if (hudData && hudData.speed !== undefined) fieldSpeed = hudData.speed;
        if (hudData && hudData.paused !== undefined) fieldPaused = hudData.paused;
        if (hudData && hudData.autoRefine !== undefined) fieldAutoRefine = hudData.autoRefine;
        OilUI.updateFieldHud(hudData, state);
      },
      onHudUpdate: (hudData) => {
        if (hudData && (hudData.activeTool || hudData.tool)) activeTool = hudData.activeTool || hudData.tool;
        if (hudData && hudData.speed !== undefined) fieldSpeed = hudData.speed;
        if (hudData && hudData.paused !== undefined) fieldPaused = hudData.paused;
        if (hudData && hudData.autoRefine !== undefined) fieldAutoRefine = hudData.autoRefine;
        OilUI.updateFieldHud(hudData, state);
      },
      onToast: (msg, type) => OilUI.showToast(msg, type),
      onSound: (sfx) => handleEngineSound(sfx),
      onVibrate: (ms) => global.OilAudio && global.OilAudio.vibrate(ms),
      onAgentLog: (entry) => {
        OilUI.updateFieldHud(global.OilEngine ? global.OilEngine.getFieldHudData() : null, state);
      },
      onAgentAction: (entry) => {
        OilUI.updateFieldHud(global.OilEngine ? global.OilEngine.getFieldHudData() : null, state);
      },
      onSeasonEnd: (summary) => handleSeasonComplete(summary)
    };

    if (global.OilEngine) {
      if (typeof global.OilEngine.startField === 'function') {
        global.OilEngine.startField(state, targetParcel, engineCallbacks);
      } else if (typeof global.OilEngine.start === 'function') {
        global.OilEngine.start(state, targetParcel, engineCallbacks);
      }
    }

    OilUI.updateFieldHud({
      day: 1,
      maxDays: targetParcel.durationDays || 120,
      cash: state.cash,
      crude: 0,
      maxCrude: 200 + ((state.upgrades.siloCapacity || 1) - 1) * 120,
      refined: 0,
      maxRefined: 120,
      eastPrice: state.market.eastPrice,
      westPrice: state.market.westPrice,
      activeTool,
      speed: fieldSpeed,
      paused: fieldPaused,
      autoRefine: fieldAutoRefine
    }, state);
  }

  function handleSeasonComplete(summary) {
    const sum = summary || {
      netProfit: 0,
      barrelsExtracted: 0,
      barrelsRefined: 0,
      ecoBonus: Math.round((state.values.ecoScore || 75) * 8),
      taxPaid: 0
    };

    // engine.js already calls simulateRivalsSeason(state, summary); only fallback if missing
    if (!sum.rivalsSimulated && state.rivals) {
      if (global.OilAgents && typeof global.OilAgents.simulateRivalsSeason === 'function') {
        try {
          global.OilAgents.simulateRivalsSeason(state, sum);
        } catch (e) {}
      } else {
        state.rivals.forEach((r) => {
          const gain = Math.round(1400 + Math.random() * 2400 + (state.season || 1) * 450);
          const bbl = Math.round(110 + Math.random() * 190);
          r.cash += gain;
          r.barrels = (r.barrels || 0) + bbl;
          r.netWorth = Math.round(r.cash + r.barrels * 6);
        });
      }
    }

    state.currentParcel = null;
    state.lastSeasonReport = sum;
    saveCurrentGame();

    OilUI.renderReport(state, sum, () => {
      state.season = (state.season || 1) + 1;
      state.contracts = [];
      ensureSeasonContracts();
      saveCurrentGame();
      enterHub();
    });
  }

  function toggleLanguage() {
    if (!state || !global.OilI18n) return;
    if (global.OilAudio) global.OilAudio.playClick();
    state.lang = state.lang === 'ar' ? 'en' : 'ar';
    global.OilI18n.setLang(state.lang);
    saveCurrentGame();

    if (state.screen === 'menu') {
      OilUI.renderMenu(state);
    } else if (state.screen === 'hub') {
      OilUI.renderHub(state);
    } else if (state.screen === 'field') {
      OilUI.updateFieldHud({
        activeTool,
        speed: fieldSpeed,
        paused: fieldPaused,
        autoRefine: fieldAutoRefine
      }, state);
    } else if (state.screen === 'report') {
      OilUI.renderReport(state, state.lastSeasonReport, () => {
        state.season = (state.season || 1) + 1;
        state.contracts = [];
        ensureSeasonContracts();
        saveCurrentGame();
        enterHub();
      });
    }
  }

  function toggleSound() {
    if (!state) return;
    state.soundEnabled = !state.soundEnabled;
    if (global.OilAudio) {
      global.OilAudio.setEnabled(state.soundEnabled);
      if (state.soundEnabled) global.OilAudio.playClick();
    }
    OilUI.syncSoundAndHapticsIcons(state);
    saveCurrentGame();
  }

  function toggleHaptics() {
    if (!state) return;
    state.hapticsEnabled = !state.hapticsEnabled;
    if (global.OilAudio) {
      global.OilAudio.setHapticsEnabled(state.hapticsEnabled);
      if (state.hapticsEnabled) global.OilAudio.vibrate(20);
      global.OilAudio.playClick();
    }
    OilUI.syncSoundAndHapticsIcons(state);
    saveCurrentGame();
  }

  function bindGlobalButtons() {
    // Unlock WebAudio on first user gesture
    document.addEventListener('pointerdown', () => {
      if (global.OilAudio) global.OilAudio.init();
    }, { once: true });

    // Menu buttons
    if ($('btn-menu-lang')) $('btn-menu-lang').addEventListener('click', toggleLanguage);
    if ($('btn-hub-lang')) $('btn-hub-lang').addEventListener('click', toggleLanguage);
    if ($('btn-menu-sound')) $('btn-menu-sound').addEventListener('click', toggleSound);
    if ($('btn-hub-sound')) $('btn-hub-sound').addEventListener('click', toggleSound);
    if ($('hud-sound-btn')) $('hud-sound-btn').addEventListener('click', toggleSound);
    if ($('btn-menu-haptics')) $('btn-menu-haptics').addEventListener('click', toggleHaptics);

    if ($('btn-continue')) {
      $('btn-continue').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        const loaded = global.OilState ? global.OilState.loadGame() : null;
        if (loaded) {
          state = loaded;
          if (global.OilI18n) global.OilI18n.setLang(state.lang);
          if (global.OilAudio) {
            global.OilAudio.setEnabled(state.soundEnabled);
            global.OilAudio.setHapticsEnabled(state.hapticsEnabled);
          }
        }
        enterHub();
      });
    }

    if ($('btn-new-game')) {
      $('btn-new-game').addEventListener('click', () => {
        if (global.OilAudio) {
          global.OilAudio.playClick();
          global.OilAudio.vibrate(18);
        }
        const prevLang = state ? state.lang : 'ar';
        const prevSound = state ? state.soundEnabled : true;
        const prevHaptics = state ? state.hapticsEnabled : true;

        if (global.OilState) {
          global.OilState.clearSave();
          state = global.OilState.createInitialState();
        }
        state.lang = prevLang;
        state.soundEnabled = prevSound;
        state.hapticsEnabled = prevHaptics;
        ensureSeasonContracts();
        enterHub();
      });
    }

    if ($('btn-how-to-play')) {
      $('btn-how-to-play').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        OilUI.openTutorialModal();
      });
    }

    if ($('btn-hub-tutorial')) {
      $('btn-hub-tutorial').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        OilUI.openTutorialModal();
      });
    }

    // Hub navigation buttons
    if ($('btn-hub-menu')) {
      $('btn-hub-menu').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        enterMenu();
      });
    }

    if ($('btn-start-auction')) {
      $('btn-start-auction').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        startSeasonAuction();
      });
    }

    if ($('btn-hub-enter-auction')) {
      $('btn-hub-enter-auction').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        startSeasonAuction();
      });
    }

    if ($('btn-enter-field')) {
      $('btn-enter-field').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        startFieldSession(state.currentParcel);
      });
    }
    if ($('btn-hub-enter-field')) {
      $('btn-hub-enter-field').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        startFieldSession(state.currentParcel);
      });
    }

    if ($('btn-auction-back')) {
      $('btn-auction-back').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        enterHub();
      });
    }

    // Field Tool Dock & Controls
    document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (global.OilAudio) {
          global.OilAudio.playClick();
          global.OilAudio.vibrate(10);
        }
        activeTool = btn.getAttribute('data-tool');
        if (global.OilEngine && typeof global.OilEngine.setTool === 'function') {
          global.OilEngine.setTool(activeTool);
        }
        OilUI.updateFieldHud({ activeTool }, state);
      });
    });

    if ($('hud-speed-btn')) {
      $('hud-speed-btn').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        fieldSpeed = fieldSpeed === 1 ? 2 : fieldSpeed === 2 ? 3 : 1;
        if (global.OilEngine && typeof global.OilEngine.setSpeed === 'function') {
          global.OilEngine.setSpeed(fieldSpeed);
        }
        OilUI.updateFieldHud({ speed: fieldSpeed }, state);
      });
    }

    if ($('hud-pause-btn')) {
      $('hud-pause-btn').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        if (global.OilEngine && typeof global.OilEngine.togglePause === 'function') {
          fieldPaused = Boolean(global.OilEngine.togglePause());
        } else {
          fieldPaused = !fieldPaused;
        }
        OilUI.updateFieldHud({ paused: fieldPaused }, state);
      });
    }

    if ($('hud-refine-toggle')) {
      $('hud-refine-toggle').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        if (global.OilEngine && typeof global.OilEngine.toggleAutoRefine === 'function') {
          fieldAutoRefine = Boolean(global.OilEngine.toggleAutoRefine());
        } else {
          fieldAutoRefine = !fieldAutoRefine;
        }
        OilUI.updateFieldHud({ autoRefine: fieldAutoRefine }, state);
      });
    }

    const sellEast = () => {
      if (global.OilAudio) global.OilAudio.playClick();
      if (global.OilEngine && typeof global.OilEngine.sellOil === 'function') {
        global.OilEngine.sellOil('east');
      }
    };
    const sellWest = () => {
      if (global.OilAudio) global.OilAudio.playClick();
      if (global.OilEngine && typeof global.OilEngine.sellOil === 'function') {
        global.OilEngine.sellOil('west');
      }
    };

    if ($('hud-sell-east-btn')) $('hud-sell-east-btn').addEventListener('click', sellEast);
    if ($('btn-field-sell-east')) $('btn-field-sell-east').addEventListener('click', sellEast);
    if ($('hud-sell-west-btn')) $('hud-sell-west-btn').addEventListener('click', sellWest);
    if ($('btn-field-sell-west')) $('btn-field-sell-west').addEventListener('click', sellWest);

    if ($('hud-agents-btn')) {
      $('hud-agents-btn').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        OilUI.openAgentsModal(state);
      });
    }

    if ($('btn-toggle-feed-drawer')) {
      $('btn-toggle-feed-drawer').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        const drawer = $('field-agent-feed-drawer');
        if (drawer) drawer.classList.toggle('collapsed');
      });
    }

    if ($('hud-end-season-btn')) {
      $('hud-end-season-btn').addEventListener('click', () => {
        if (global.OilAudio) global.OilAudio.playClick();
        if (global.OilEngine && typeof global.OilEngine.endSeason === 'function') {
          global.OilEngine.endSeason();
        } else {
          handleSeasonComplete({
            netProfit: 0,
            barrelsExtracted: 0,
            barrelsRefined: 0,
            ecoBonus: Math.round((state.values.ecoScore || 75) * 6),
            taxPaid: 0
          });
        }
      });
    }

    window.addEventListener('resize', () => {
      if (global.OilEngine && typeof global.OilEngine.resize === 'function') {
        global.OilEngine.resize();
      }
      if (state && state.screen === 'hub') {
        OilUI.renderHub(state);
      }
    });
  }

  function bootstrap() {
    if (!global.OilState || !global.OilUI) return;

    const saved = global.OilState.loadGame();
    state = saved || global.OilState.createInitialState();
    ensureSeasonContracts();

    if (global.OilI18n) {
      global.OilI18n.setLang(state.lang || 'ar');
    }

    if (global.OilAudio) {
      global.OilAudio.setEnabled(state.soundEnabled !== false);
      global.OilAudio.setHapticsEnabled(state.hapticsEnabled !== false);
    }

    OilUI.init(state, {
      hasSavedGame: () => Boolean(global.OilState.loadGame()),
      getSavedPreview: () => global.OilState.loadGame(),
      onBuyUpgrade: (upgradeId) => {
        const def = global.OilState.UPGRADE_CATALOG.find((u) => u.id === upgradeId);
        if (!def) return;
        const lvl = state.upgrades[upgradeId] || 1;
        if (lvl >= def.maxLevel) return;
        const cost = global.OilState.getUpgradeCost(upgradeId, lvl);
        if (state.cash < cost) {
          OilUI.showToast(t('cash') + '!', 'danger');
          return;
        }
        state.cash -= cost;
        state.totalExpenses = (state.totalExpenses || 0) + cost;
        state.upgrades[upgradeId] = lvl + 1;
        if (global.OilAudio) {
          global.OilAudio.playUpgrade();
          global.OilAudio.vibrate(22);
        }
        saveCurrentGame();
        OilUI.renderHub(state);
        OilUI.showToast(`${t(def.nameKey)} (${t('lvl')} ${lvl + 1})`, 'gold');
      },
      onBuyShare: () => {
        const sharePrice = 1600 + ((state.season || 1) - 1) * 450;
        if ((state.townShares || 15) >= 100) return;
        if (state.cash < sharePrice) {
          OilUI.showToast(t('cash') + ' ($' + sharePrice + ')', 'danger');
          return;
        }
        state.cash -= sharePrice;
        state.totalExpenses = (state.totalExpenses || 0) + sharePrice;
        state.townShares = Math.min(100, (state.townShares || 15) + 2);
        if (global.OilAudio) {
          global.OilAudio.playCash();
          global.OilAudio.vibrate(25);
        }
        saveCurrentGame();
        OilUI.renderHub(state);
        if (state.townShares >= 51) {
          OilUI.showToast(t('mayor_crowned'), 'gold');
        } else {
          OilUI.showToast(`${t('shares_label')}: ${state.townShares}%`, 'gold');
        }
      },
      onToggleAgent: (agentId) => {
        if (!state.agents || !state.agents[agentId]) return;
        state.agents[agentId].enabled = !state.agents[agentId].enabled;
        saveCurrentGame();
        if (state.screen === 'hub') OilUI.renderHub(state);
        if (state.screen === 'field') OilUI.updateFieldHud({}, state);
      },
      onAgentStrategy: (agentId, strat) => {
        if (!state.agents || !state.agents[agentId]) return;
        state.agents[agentId].strategy = strat;
        saveCurrentGame();
        if (state.screen === 'hub') OilUI.renderHub(state);
        if (state.screen === 'field') OilUI.updateFieldHud({}, state);
      },
      onUpgradeAgent: (agentId) => {
        if (!state.agents || !state.agents[agentId]) return;
        const agent = state.agents[agentId];
        if (agent.level >= 5) return;
        const cost = global.OilState.getAgentUpgradeCost(agent.level);
        if (state.cash < cost) {
          OilUI.showToast(t('cash') + '!', 'danger');
          return;
        }
        state.cash -= cost;
        state.totalExpenses = (state.totalExpenses || 0) + cost;
        agent.level += 1;
        if (global.OilAudio) {
          global.OilAudio.playUpgrade();
          global.OilAudio.vibrate(22);
        }
        saveCurrentGame();
        OilUI.renderHub(state);
        if (state.screen === 'field') OilUI.updateFieldHud({}, state);
      },
      onAcceptContract: (contractId) => {
        const c = (state.contracts || []).find((item) => item.id === contractId);
        if (!c) return;
        c.accepted = true;
        saveCurrentGame();
        OilUI.renderHub(state);
        OilUI.showToast(t('contract_active'), 'info');
      }
    });

    bindGlobalButtons();
    enterMenu();
  }

  document.addEventListener('DOMContentLoaded', bootstrap);

  global.OilMain = {
    bootstrap,
    getState: () => state,
    enterMenu,
    enterHub,
    startSeasonAuction,
    startFieldSession,
    handleSeasonComplete
  };
})(window);
