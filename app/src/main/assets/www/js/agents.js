/**
 * Oil Empire AI - Autonomous AI Agents, Rival Corporations & Live Market Engine
 * Exports: window.OilAgents
 */
(function (global) {
  'use strict';

  function clamp(val, min, max) {
    return Math.max(min, Math.min(max, val));
  }

  function avg(arr) {
    if (!arr || !arr.length) return 30;
    let sum = 0;
    for (let i = 0; i < arr.length; i++) sum += arr[i];
    return sum / arr.length;
  }

  function t(key, params) {
    if (global.OilI18n && typeof global.OilI18n.t === 'function') {
      return global.OilI18n.t(key, params);
    }
    return key;
  }

  function pushAgentLog(state, agent, key, params, field, engineApi) {
    if (!Array.isArray(state.agentLogs)) {
      state.agentLogs = [];
    }
    const entry = {
      id: Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      agentId: agent.id,
      agentNameKey: 'agent_' + agent.id,
      key: key,
      params: params || {},
      text: t(key, params),
      day: field ? Math.max(1, Math.floor(field.day || 1)) : 1,
      timestamp: Date.now()
    };

    agent.actionsCount = (agent.actionsCount || 0) + 1;
    agent.lastActionKey = key;
    agent.lastActionArgs = params || {};

    state.agentLogs.unshift(entry);
    if (state.agentLogs.length > 25) {
      state.agentLogs.length = 25;
    }

    if (engineApi && typeof engineApi.onAgentLog === 'function') {
      engineApi.onAgentLog(entry);
    }
  }

  /**
   * Drives the 3 player AI agents on the live drilling field:
   * - geoScout: auto seismic scans & recommendation markers
   * - marketTrader: monitors prices, routes to refinery, dispatches tankers at spikes
   * - opsEco: auto-repairs leaks & boosts ESG values
   */
  function tickFieldAgents(state, field, dt, engineApi) {
    if (!state || !state.agents || !field || dt <= 0) return;

    const agents = state.agents;

    // 1. GEO-SCOUT AGENT
    const geo = agents.geoScout;
    if (geo && geo.enabled) {
      geo.cooldown = Math.max(0, (geo.cooldown || 0) - dt);
      if (geo.cooldown <= 0) {
        const level = clamp(geo.level || 1, 1, 5);
        const strat = geo.strategy || 'balanced';

        const unrevealedOil = (field.reservoirs || []).filter(r => !r.revealed && r.amount > 0);
        const unrevealedGas = (field.gasPockets || []).filter(g => !g.revealed && g.amount > 0);
        const unrevealedGems = (field.gems || []).filter(gm => !gm.revealed && !gm.collected);
        const allHidden = unrevealedOil.concat(unrevealedGas, unrevealedGems);

        // Discounted or free scans based on level
        const baseScanCost = 180;
        const discountRatio = Math.min(1, 0.4 + (level - 1) * 0.15); // Lv1: 40% off ($108), Lv5: 100% off ($0)
        const scanCost = Math.round(baseScanCost * (1 - discountRatio));

        if (allHidden.length > 0 && state.cash >= scanCost) {
          let target = unrevealedOil[0] || allHidden[0];
          if (unrevealedOil.length > 0) {
            if (strat === 'aggressive') {
              // Pick richest deep reservoir
              target = unrevealedOil.slice().sort((a, b) => b.amount - a.amount)[0];
            } else if (strat === 'eco') {
              // Pick shallower / lower pressure reservoir
              target = unrevealedOil.slice().sort((a, b) => (a.y + a.pressure * 80) - (b.y + b.pressure * 80))[0];
            } else {
              // Balanced: best richness-to-depth ratio
              target = unrevealedOil.slice().sort((a, b) => {
                const scoreA = a.amount / Math.max(60, a.y - field.surfaceY);
                const scoreB = b.amount / Math.max(60, b.y - field.surfaceY);
                return scoreB - scoreA;
              })[0];
            }
          }

          if (target && engineApi && typeof engineApi.triggerAgentScan === 'function') {
            const revealedCount = engineApi.triggerAgentScan(target.x, target.y, scanCost);
            if (!Array.isArray(field.scoutMarkers)) field.scoutMarkers = [];
            const depthM = Math.max(10, Math.round((target.y - field.surfaceY) * 0.65));
            field.scoutMarkers.push({
              x: target.x,
              y: target.y,
              depthM: depthM,
              timer: 18,
              maxTimer: 18,
              richness: target.richness || 1
            });
            if (field.scoutMarkers.length > 6) {
              field.scoutMarkers.shift();
            }

            if (revealedCount > 0) {
              pushAgentLog(state, geo, 'agent_log_scan', {}, field, engineApi);
            } else {
              pushAgentLog(state, geo, 'agent_log_suggest', { depth: depthM }, field, engineApi);
            }
          }
        } else {
          // Everything revealed or low cash: highlight best unconnected revealed reservoir
          const revealedRich = (field.reservoirs || []).filter(r => r.revealed && r.amount > 15 && !r.connected);
          if (revealedRich.length > 0) {
            const best = revealedRich.slice().sort((a, b) => b.amount - a.amount)[0];
            const depthM = Math.max(10, Math.round((best.y - field.surfaceY) * 0.65));
            if (!Array.isArray(field.scoutMarkers)) field.scoutMarkers = [];
            const alreadyMarked = field.scoutMarkers.some(m => Math.hypot(m.x - best.x, m.y - best.y) < 30);
            if (!alreadyMarked) {
              field.scoutMarkers.push({
                x: best.x,
                y: best.y,
                depthM: depthM,
                timer: 16,
                maxTimer: 16,
                richness: best.richness || 1
              });
              pushAgentLog(state, geo, 'agent_log_suggest', { depth: depthM }, field, engineApi);
            }
          }
        }

        const baseCd = strat === 'aggressive' ? 9.5 : strat === 'eco' ? 13.5 : 11.5;
        geo.cooldown = Math.max(4.5, baseCd - (level - 1) * 1.3);
      }
    }

    // 2. MARKET TRADER AGENT
    const trader = agents.marketTrader;
    if (trader && trader.enabled) {
      trader.cooldown = Math.max(0, (trader.cooldown || 0) - dt);
      if (trader.cooldown <= 0) {
        const level = clamp(trader.level || 1, 1, 5);
        const strat = trader.strategy || 'balanced';
        const market = state.market || {};
        const eastPrice = market.eastPrice || 28;
        const westPrice = market.westPrice || 31;
        const bestMarket = eastPrice >= westPrice ? 'east' : 'west';
        const bestPrice = bestMarket === 'east' ? eastPrice : westPrice;
        const histAvg = bestMarket === 'east' ? avg(market.historyEast) : avg(market.historyWest);

        const storedCrude = field.storedCrude || 0;
        const storedRefined = field.storedRefined || 0;
        const totalStored = storedCrude + storedRefined;
        const maxStorage = Math.max(1, field.maxStorage || 120);
        const fillRatio = totalStored / maxStorage;

        // Route crude to refinery if built and beneficial
        if (
          (field.refineries && field.refineries.length > 0) &&
          !field.autoRefine &&
          storedCrude >= 8 &&
          (strat !== 'aggressive' || (market.refinedMult || 1.85) >= 1.8)
        ) {
          if (engineApi && typeof engineApi.setAutoRefine === 'function') {
            engineApi.setAutoRefine(true);
            pushAgentLog(state, trader, 'agent_log_refine', {}, field, engineApi);
            trader.cooldown = Math.max(3, 7 - level * 0.8);
          }
        } else if (totalStored >= 8) {
          // Decide whether to sell now
          let spikeMult = 1.05;
          let overflowRatio = 0.82;
          let minSellBatch = 14;

          if (strat === 'aggressive') {
            spikeMult = 0.97;
            overflowRatio = 0.55;
            minSellBatch = 10;
          } else if (strat === 'eco') {
            spikeMult = 1.08;
            overflowRatio = 0.88;
            minSellBatch = 20;
          }

          // Higher trader level spots subtler arbitrage peaks
          spikeMult -= (level - 1) * 0.015;

          const isPriceSpike = bestPrice >= histAvg * spikeMult || bestPrice >= 35;
          const waitForRefinery =
            strat === 'eco' &&
            field.refineries &&
            field.refineries.length > 0 &&
            storedRefined < 12 &&
            fillRatio < 0.88;

          if ((isPriceSpike || fillRatio >= overflowRatio) && totalStored >= minSellBatch && !waitForRefinery) {
            if (engineApi && typeof engineApi.dispatchTanker === 'function') {
              const dispatched = engineApi.dispatchTanker(bestMarket);
              if (dispatched) {
                const cap = 35 + ((state.upgrades && state.upgrades.tankerFleet ? state.upgrades.tankerFleet : 1) - 1) * 18;
                const estBarrels = Math.max(1, Math.min(Math.round(totalStored), cap));
                const marketLabel = bestMarket === 'east' ? t('east_market') : t('west_market');
                pushAgentLog(
                  state,
                  trader,
                  'agent_log_sell',
                  {
                    barrels: estBarrels,
                    price: Math.round(bestPrice),
                    market: marketLabel
                  },
                  field,
                  engineApi
                );
              }
            }
          }
        }

        const baseCd = strat === 'aggressive' ? 5.5 : strat === 'eco' ? 8.5 : 7.0;
        trader.cooldown = Math.max(2.5, baseCd - (level - 1) * 0.85);
      }
    }

    // 3. OPS & ECO AGENT
    const ops = agents.opsEco;
    if (ops && ops.enabled) {
      ops.cooldown = Math.max(0, (ops.cooldown || 0) - dt);
      ops.ecoBoostTimer = Math.max(0, (ops.ecoBoostTimer || 12) - dt);

      const level = clamp(ops.level || 1, 1, 5);
      const strat = ops.strategy || 'eco';

      // Priority 1: Seal leaks quickly before heavy eco damage
      if (field.leaks && field.leaks.length > 0 && ops.cooldown <= 0) {
        const leak = field.leaks[0];
        const repairCost = Math.max(0, 130 - level * 25); // Level 5 repairs almost free ($5)
        if (state.cash >= repairCost && engineApi && typeof engineApi.repairLeak === 'function') {
          const ok = engineApi.repairLeak(leak.id, repairCost);
          if (ok) {
            pushAgentLog(state, ops, 'agent_log_repair', {}, field, engineApi);
            ops.cooldown = Math.max(1.5, (strat === 'eco' ? 4.0 : 5.5) - (level - 1) * 0.75);
          }
        }
      } else if (ops.ecoBoostTimer <= 0) {
        // Priority 2: Periodic ESG & morale boost
        const pts = strat === 'eco' ? Math.min(4, 1 + Math.ceil(level / 2)) : Math.min(3, 1 + Math.floor(level / 2));
        if (state.values) {
          state.values.ecoScore = clamp((state.values.ecoScore || 75) + pts, 0, 100);
          if (level >= 2) {
            state.values.workerMorale = clamp((state.values.workerMorale || 80) + 1, 0, 100);
          }
        }
        pushAgentLog(state, ops, 'agent_log_eco_boost', { pts: pts }, field, engineApi);
        ops.ecoBoostTimer = Math.max(10, 22 - (level - 1) * 2.5);
      }
    }
  }

  /**
   * Simulates a rival corporation's bidding decision in the live parcel auction.
   * Returns { shouldBid: boolean, increment: number }
   */
  function simulateRivalAuctionDecision(rival, parcel, currentBid, highestBidderId, state) {
    if (!rival || !parcel) return { shouldBid: false, increment: 0 };
    if (highestBidderId === rival.id) return { shouldBid: false, increment: 0 };

    const baseBid = parcel.baseBid || 1800;
    const richness = parcel.richness || 1.0;
    const rockDensity = parcel.rockDensity || 0.2;
    const gasRatio = parcel.gasRatio || 0.25;
    const season = (state && state.season) || 1;

    // Estimated intrinsic parcel value
    const intrinsic = baseBid * (1.28 + richness * 0.62 + gasRatio * 0.35 - rockDensity * 0.18 + season * 0.05);

    let personalityMult = 1.0;
    let bidChanceBoost = 0;
    let incChoices = [200, 250, 350];

    if (rival.personality === 'aggressive') {
      personalityMult = 1.24;
      bidChanceBoost = 0.18;
      incChoices = [250, 400, 550];
    } else if (rival.personality === 'eco') {
      // Prefers cleaner, gas-rich parcels; cautious on heavy rock canyons
      personalityMult = 0.94 + gasRatio * 0.42 - rockDensity * 0.22;
      bidChanceBoost = gasRatio >= 0.35 ? 0.12 : -0.05;
      incChoices = [150, 250, 300];
    } else if (rival.personality === 'gambler') {
      // Loves high-richness or salt dome parcels, erratic jumps
      personalityMult = 1.05 + (richness >= 1.5 ? 0.28 : 0.08);
      bidChanceBoost = 0.08;
      incChoices = [250, 500, 600];
    }

    const reserveCash = 1600;
    const maxAffordable = Math.max(0, (rival.cash || 0) - reserveCash);
    const maxWilling = Math.min(maxAffordable, Math.round(intrinsic * personalityMult));

    if (currentBid + 150 > maxWilling) {
      return { shouldBid: false, increment: 0 };
    }

    const headroom = (maxWilling - currentBid) / Math.max(1, maxWilling);
    const bidProb = clamp(0.28 + headroom * 0.72 + bidChanceBoost, 0.08, 0.95);

    if (Math.random() > bidProb) {
      return { shouldBid: false, increment: 0 };
    }

    const validChoices = incChoices.filter(inc => currentBid + inc <= maxWilling);
    const increment = validChoices.length
      ? validChoices[Math.floor(Math.random() * validChoices.length)]
      : Math.max(100, Math.min(250, maxWilling - currentBid));

    return {
      shouldBid: increment > 0,
      increment: increment
    };
  }

  /**
   * Updates all 3 rival corporations realistically after a season finishes.
   */
  function simulateRivalsSeason(state, playerReport) {
    if (!state || !Array.isArray(state.rivals)) return;

    const market = state.market || {};
    const avgPrice = ((market.eastPrice || 28) + (market.westPrice || 31)) / 2;
    const season = state.season || 1;
    const playerBarrels = (playerReport && playerReport.extractedBarrels) || 180;

    state.rivals.forEach(rival => {
      let barrelsThisSeason = 0;
      let marginRate = 0.54;
      let ecoDelta = 0;
      let repDelta = 1;

      if (rival.personality === 'aggressive') {
        barrelsThisSeason = Math.round(Math.max(140, playerBarrels * (0.85 + Math.random() * 0.42)) + season * 22);
        marginRate = 0.52 + Math.random() * 0.08;
        ecoDelta = Math.random() < 0.55 ? -2 : 1;
        repDelta = Math.random() < 0.5 ? 1 : 2;
      } else if (rival.personality === 'eco') {
        barrelsThisSeason = Math.round(Math.max(115, playerBarrels * (0.72 + Math.random() * 0.34)) + season * 18);
        // EcoPetro earns green subsidies and premium contracts
        marginRate = 0.58 + Math.random() * 0.1;
        ecoDelta = 1 + Math.floor(Math.random() * 3);
        repDelta = 2 + Math.floor(Math.random() * 3);
      } else {
        // gambler
        const boom = Math.random();
        barrelsThisSeason = Math.round(Math.max(95, playerBarrels * (0.55 + boom * 0.85)) + season * 25);
        marginRate = boom > 0.65 ? 0.64 : 0.42;
        ecoDelta = boom < 0.4 ? -3 : 0;
        repDelta = boom > 0.6 ? 3 : -1;
      }

      const gross = barrelsThisSeason * avgPrice * (1 + (rival.personality === 'eco' ? 0.12 : 0.08));
      const profit = Math.round(gross * marginRate - 900);

      rival.barrels = (rival.barrels || 0) + barrelsThisSeason;
      rival.cash = Math.max(2000, Math.round((rival.cash || 8000) + profit));
      rival.ecoScore = clamp((rival.ecoScore || 60) + ecoDelta, 15, 100);
      rival.reputation = clamp((rival.reputation || 60) + repDelta, 15, 100);

      if (Math.random() < 0.55) {
        rival.wonParcels = (rival.wonParcels || 0) + 1;
      }

      rival.netWorth = Math.round(
        rival.cash +
        (rival.wonParcels || 0) * 2100 +
        rival.reputation * 35 +
        rival.ecoScore * 20
      );
    });
  }

  /**
   * Updates market prices, 24-point price history, trends, and random global events.
   */
  function tickMarketPrices(state) {
    if (!state || !state.market) return null;
    const m = state.market;

    const prevEast = m.eastPrice || 28;
    const prevWest = m.westPrice || 31;

    // Update or expire active event
    let newlyTriggeredEvent = null;
    if (m.activeEvent) {
      m.activeEvent.timer = (m.activeEvent.timer || 1) - 1;
      if (m.activeEvent.timer <= 0) {
        m.activeEvent = null;
      }
    } else if (Math.random() < 0.14) {
      const pool = ['ev_opec_boom', 'ev_gas_surge', 'ev_sandstorm', 'ev_eco_audit', 'ev_spill_alert'];
      const picked = pool[Math.floor(Math.random() * pool.length)];
      const duration = picked === 'ev_eco_audit' ? 4 : picked === 'ev_sandstorm' ? 5 : 6;
      m.activeEvent = {
        id: picked,
        titleKey: picked,
        descKey: picked,
        timer: duration
      };
      newlyTriggeredEvent = m.activeEvent;

      // Immediate eco audit settlement
      if (picked === 'ev_eco_audit' && state.values) {
        const eco = state.values.ecoScore || 70;
        if (eco >= 75) {
          const grant = Math.round(350 + eco * 5);
          state.cash = (state.cash || 0) + grant;
          state.totalRevenue = (state.totalRevenue || 0) + grant;
          state.values.reputation = clamp((state.values.reputation || 70) + 2, 0, 100);
        } else if (eco < 55) {
          const fine = Math.min(state.cash || 0, 220);
          state.cash = Math.max(0, (state.cash || 0) - fine);
          state.totalExpenses = (state.totalExpenses || 0) + fine;
        }
      }
    }

    const evId = m.activeEvent ? m.activeEvent.id : null;
    const eastAnchor = evId === 'ev_opec_boom' ? 42 : 29;
    const westAnchor = evId === 'ev_opec_boom' ? 46 : 32;
    const gasAnchor = evId === 'ev_gas_surge' ? 30 : 19;

    const eastDrift = (eastAnchor - prevEast) * 0.18 + (Math.random() * 6 - 3);
    const westDrift = (westAnchor - prevWest) * 0.18 + (Math.random() * 6.5 - 3.25);
    const gasDrift = (gasAnchor - (m.gasPrice || 18)) * 0.22 + (Math.random() * 4 - 2);

    const maxCrude = evId === 'ev_opec_boom' ? 72 : 58;
    const maxGas = evId === 'ev_gas_surge' ? 46 : 34;

    m.eastPrice = Math.round(clamp(prevEast + eastDrift, 17, maxCrude));
    m.westPrice = Math.round(clamp(prevWest + westDrift, 18, maxCrude + 4));
    m.gasPrice = Math.round(clamp((m.gasPrice || 18) + gasDrift, 11, maxGas));

    const refLv = (state.upgrades && state.upgrades.refineryTech) ? state.upgrades.refineryTech : 1;
    m.refinedMult = Number((1.85 + (refLv - 1) * 0.15).toFixed(2));

    m.eastTrend = m.eastPrice > prevEast ? 1 : m.eastPrice < prevEast ? -1 : 0;
    m.westTrend = m.westPrice > prevWest ? 1 : m.westPrice < prevWest ? -1 : 0;

    if (!Array.isArray(m.historyEast)) m.historyEast = [];
    if (!Array.isArray(m.historyWest)) m.historyWest = [];
    m.historyEast.push(m.eastPrice);
    m.historyWest.push(m.westPrice);

    while (m.historyEast.length > 24) m.historyEast.shift();
    while (m.historyWest.length > 24) m.historyWest.shift();

    return newlyTriggeredEvent;
  }

  global.OilAgents = {
    tickFieldAgents: tickFieldAgents,
    simulateRivalAuctionDecision: simulateRivalAuctionDecision,
    simulateRivalsSeason: simulateRivalsSeason,
    tickMarketPrices: tickMarketPrices
  };
})(window);
