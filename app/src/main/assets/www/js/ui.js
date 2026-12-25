/**
 * Oil Empire AI - Bilingual Landscape UI Controller
 * Manages screens, Hub tabs, Live Auction, Field HUD, Modals, Sparkline Chart & Toasts.
 */
(function (global) {
  'use strict';

  let appState = null;
  let cbs = {};
  let currentHubTab = 'auction';
  let auctionTimers = { tick: null, rival: null };
  let auctionCtx = null;

  const BIOME_ICONS = {
    desert: '🏜️',
    coast: '🌊',
    canyon: '🪨',
    dome: '💎'
  };

  const AGENT_META = {
    geoScout: { icon: '📡', nameKey: 'agent_geoScout', descKey: 'agent_geoScout_desc' },
    marketTrader: { icon: '📈', nameKey: 'agent_marketTrader', descKey: 'agent_marketTrader_desc' },
    opsEco: { icon: '🛡️', nameKey: 'agent_opsEco', descKey: 'agent_opsEco_desc' }
  };

  function $(id) {
    return document.getElementById(id);
  }

  function t(key, params) {
    if (global.OilI18n && typeof global.OilI18n.t === 'function') {
      return global.OilI18n.t(key, params);
    }
    return key;
  }

  function fmtMoney(val) {
    const num = Math.round(Number(val) || 0);
    const sign = num < 0 ? '-' : '';
    return sign + '$' + Math.abs(num).toLocaleString('en-US');
  }

  function fmtNum(val) {
    return Math.round(Number(val) || 0).toLocaleString('en-US');
  }

  function playClick() {
    if (global.OilAudio) {
      global.OilAudio.playClick();
      global.OilAudio.vibrate(12);
    }
  }

  /* ==================== INIT & NAVIGATION ==================== */
  function init(state, callbacks) {
    appState = state;
    cbs = callbacks || {};
    bindStaticEvents();
    syncSoundAndHapticsIcons(state);
  }

  function bindStaticEvents() {
    // Hub sidebar tab switching
    const tabBtns = document.querySelectorAll('.hub-tab-btn[data-hub-tab]');
    tabBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        playClick();
        const tab = btn.getAttribute('data-hub-tab');
        switchHubTab(tab);
      });
    });

    // Tutorial modal open/close
    const closeTut = () => {
      playClick();
      const modal = $('modal-tutorial');
      if (modal) modal.classList.add('hidden');
    };
    if ($('btn-close-tutorial')) $('btn-close-tutorial').addEventListener('click', closeTut);
    if ($('btn-tutorial-ok')) $('btn-tutorial-ok').addEventListener('click', closeTut);
    if ($('modal-tutorial')) {
      $('modal-tutorial').addEventListener('click', (e) => {
        if (e.target === $('modal-tutorial')) closeTut();
      });
    }

    // Agents drawer modal close
    const closeAgentsModal = () => {
      playClick();
      const modal = $('modal-agents-drawer');
      if (modal) modal.classList.add('hidden');
    };
    if ($('btn-close-agents-modal')) $('btn-close-agents-modal').addEventListener('click', closeAgentsModal);
    if ($('modal-agents-drawer')) {
      $('modal-agents-drawer').addEventListener('click', (e) => {
        if (e.target === $('modal-agents-drawer')) closeAgentsModal();
      });
    }

    // Collapsible Field Agent Feed drawer
    const feedDrawer = $('field-agent-feed-drawer');
    if ($('btn-close-feed-drawer') && feedDrawer) {
      $('btn-close-feed-drawer').addEventListener('click', () => {
        playClick();
        feedDrawer.classList.add('collapsed');
      });
    }
  }

  function showScreen(name) {
    if (name !== 'auction') {
      clearAuctionTimers();
    }
    const screens = document.querySelectorAll('.screen');
    screens.forEach((s) => s.classList.remove('active'));
    const target = $('screen-' + name);
    if (target) {
      target.classList.add('active');
    }
    if (appState) {
      appState.screen = name;
    }
    if (name === 'hub' && currentHubTab === 'market' && appState) {
      requestAnimationFrame(() => drawMarketSparkline(appState));
    }
  }

  function switchHubTab(tabName) {
    currentHubTab = tabName || 'auction';
    document.querySelectorAll('.hub-tab-btn').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-hub-tab') === currentHubTab);
    });
    document.querySelectorAll('.hub-panel').forEach((p) => {
      p.classList.toggle('active', p.id === 'hub-tab-' + currentHubTab);
    });
    if (currentHubTab === 'market' && appState) {
      requestAnimationFrame(() => drawMarketSparkline(appState));
    }
  }

  function openTutorialModal() {
    const body = $('tutorial-body');
    if (body) body.textContent = t('tutorial_body');
    const modal = $('modal-tutorial');
    if (modal) modal.classList.remove('hidden');
  }

  function openAgentsModal(state) {
    appState = state || appState;
    if (appState) {
      renderAgentsCollection($('modal-agents-list'), $('modal-agent-logs'), appState);
    }
    const modal = $('modal-agents-drawer');
    if (modal) modal.classList.remove('hidden');
  }

  function syncSoundAndHapticsIcons(state) {
    if (!state) return;
    const soundIcon = state.soundEnabled ? '🔊' : '🔇';
    ['btn-menu-sound', 'btn-hub-sound', 'hud-sound-btn'].forEach((id) => {
      const el = $(id);
      if (el) {
        el.textContent = soundIcon;
        el.classList.toggle('muted', !state.soundEnabled);
      }
    });
    const hapticsBtn = $('btn-menu-haptics');
    if (hapticsBtn) {
      hapticsBtn.classList.toggle('muted', !state.hapticsEnabled);
    }
  }

  /* ==================== 1. MENU SCREEN ==================== */
  function renderMenu(state) {
    appState = state;
    syncSoundAndHapticsIcons(state);

    const hasSave = Boolean(cbs.hasSavedGame && cbs.hasSavedGame());
    const btnContinue = $('btn-continue');
    const preview = $('menu-save-preview');

    if (btnContinue) {
      btnContinue.classList.toggle('hidden', !hasSave);
      if (hasSave && preview) {
        const saved = cbs.getSavedPreview ? cbs.getSavedPreview() : null;
        if (saved) {
          preview.textContent = `${t('season')} ${saved.season} • ${fmtMoney(saved.cash)}`;
        } else {
          preview.textContent = '';
        }
      }
    }
  }

  /* ==================== 2. HUB SCREEN ==================== */
  function renderHub(state) {
    appState = state;
    syncSoundAndHapticsIcons(state);

    if ($('hub-company-name')) $('hub-company-name').textContent = state.companyName || t('auction_you');
    if ($('hub-season-badge')) $('hub-season-badge').textContent = `${t('season')} ${state.season}`;
    if ($('hub-cash')) $('hub-cash').textContent = fmtMoney(state.cash);
    if ($('hub-eco')) $('hub-eco').textContent = Math.round(state.values.ecoScore);
    if ($('hub-rep')) $('hub-rep').textContent = Math.round(state.values.reputation);

    renderHubAuctionTab(state);
    renderHubUpgradesTab(state);
    renderHubAgentsTab(state);
    renderHubMarketTab(state);
    renderHubValuesTab(state);
    renderHubRivalsTab(state);
  }

  function renderHubAuctionTab(state) {
    const grid = $('hub-parcels-grid');
    if (!grid || !global.OilState) return;

    const btnEnterField = $('btn-enter-field');
    const btnStartAuction = $('btn-start-auction');
    const btnSidebarAuction = $('btn-hub-enter-auction');

    const hasParcel = Boolean(state.currentParcel);
    if (btnEnterField) btnEnterField.classList.toggle('hidden', !hasParcel);
    if (btnStartAuction) btnStartAuction.classList.toggle('hidden', hasParcel);
    if (btnSidebarAuction) btnSidebarAuction.classList.toggle('hidden', hasParcel);

    grid.innerHTML = '';
    global.OilState.REGION_PARCELS.forEach((parcel) => {
      const unlocked = state.season >= parcel.unlockSeason;
      const isWon = state.currentParcel && state.currentParcel.id === parcel.id;
      const card = document.createElement('div');
      card.className = 'parcel-card' + (!unlocked ? ' locked' : '') + (isWon ? ' won' : '');
      card.innerHTML = `
        <div class="parcel-card-top">
          <div class="parcel-card-title">
            <span>${BIOME_ICONS[parcel.biome] || '🛢️'}</span>
            <span>${t(parcel.nameKey)}</span>
          </div>
          <span class="badge ${isWon ? 'badge-eco' : 'badge-gold'}">
            ${isWon ? '✓' : unlocked ? fmtMoney(parcel.baseBid) : `S${parcel.unlockSeason}+`}
          </span>
        </div>
        <div class="parcel-stats-grid">
          <div class="parcel-stat"><span>${t('parcel_richness')}</span><strong>${Math.round(parcel.richness * 100)}%</strong></div>
          <div class="parcel-stat"><span>${t('parcel_rock')}</span><strong>${Math.round(parcel.rockDensity * 100)}%</strong></div>
          <div class="parcel-stat"><span>${t('parcel_gas')}</span><strong>${Math.round(parcel.gasRatio * 100)}%</strong></div>
          <div class="parcel-stat"><span>${t('parcel_days')}</span><strong>${parcel.durationDays}</strong></div>
        </div>
      `;
      grid.appendChild(card);
    });
  }

  function renderHubUpgradesTab(state) {
    const grid = $('hub-upgrades-grid');
    if (!grid || !global.OilState) return;
    grid.innerHTML = '';

    global.OilState.UPGRADE_CATALOG.forEach((upg) => {
      const level = state.upgrades[upg.id] || 1;
      const isMax = level >= upg.maxLevel;
      const cost = global.OilState.getUpgradeCost(upg.id, level);
      const canAfford = state.cash >= cost && !isMax;

      let pipsHtml = '';
      for (let i = 1; i <= upg.maxLevel; i++) {
        pipsHtml += `<span class="level-pip ${i <= level ? 'filled' : ''}"></span>`;
      }

      const card = document.createElement('div');
      card.className = 'upgrade-card';
      card.innerHTML = `
        <div class="upgrade-head">
          <div class="upgrade-ico">${upg.icon}</div>
          <div>
            <div class="upgrade-title">${t(upg.nameKey)}</div>
            <div class="upgrade-desc">${t(upg.descKey)}</div>
          </div>
        </div>
        <div class="level-pips">${pipsHtml}</div>
        <div class="upgrade-foot">
          <span class="badge badge-cyan">${t('lvl')} ${level}/${upg.maxLevel}</span>
          <button class="btn btn-xs ${isMax ? 'btn-ghost' : 'btn-gold'}" ${canAfford ? '' : 'disabled'}>
            ${isMax ? t('max_lvl') : `${t('upgrade')} • ${fmtMoney(cost)}`}
          </button>
        </div>
      `;

      const buyBtn = card.querySelector('button');
      if (buyBtn && !isMax) {
        buyBtn.addEventListener('click', () => {
          if (cbs.onBuyUpgrade) {
            cbs.onBuyUpgrade(upg.id);
          }
        });
      }
      grid.appendChild(card);
    });
  }

  function renderHubAgentsTab(state) {
    renderAgentsCollection($('hub-agents-list'), $('hub-agent-logs'), state);
  }

  function formatAgentActionText(agent) {
    if (!agent || !agent.lastActionKey) return t('agent_idle');
    return t(agent.lastActionKey, agent.lastActionArgs || {});
  }

  function renderAgentsCollection(listEl, logsEl, state) {
    if (listEl && state.agents) {
      listEl.innerHTML = '';
      ['geoScout', 'marketTrader', 'opsEco'].forEach((agentId) => {
        const agent = state.agents[agentId];
        if (!agent) return;
        const meta = AGENT_META[agentId];
        const upgCost = global.OilState ? global.OilState.getAgentUpgradeCost(agent.level) : 1400;
        const isMax = agent.level >= 5;
        const canUpgrade = !isMax && state.cash >= upgCost;

        const card = document.createElement('div');
        card.className = 'agent-card' + (agent.enabled ? ' active-agent' : '');
        card.innerHTML = `
          <div class="agent-card-top">
            <div class="agent-id-wrap">
              <div class="agent-avatar">${meta.icon}</div>
              <div>
                <div class="agent-name">${t(meta.nameKey)} <span class="badge badge-cyan">${t('lvl')} ${agent.level}</span></div>
                <div class="agent-desc">${t(meta.descKey)}</div>
              </div>
            </div>
            <button class="btn btn-xs ${agent.enabled ? 'btn-eco' : 'btn-ghost'}" data-role="toggle">
              ${agent.enabled ? t('agent_active') : t('agent_paused')}
            </button>
          </div>
          <div class="agent-controls-row">
            <div class="strategy-group">
              ${['aggressive', 'balanced', 'eco'].map((s) => `
                <button type="button" class="strat-btn ${agent.strategy === s ? 'active' : ''}" data-strat="${s}">
                  ${t('strat_' + s)}
                </button>
              `).join('')}
            </div>
            <button type="button" class="btn btn-xs btn-gold" data-role="upgrade" ${canUpgrade ? '' : 'disabled'}>
              ${isMax ? t('max_lvl') : `${t('upgrade')} ${fmtMoney(upgCost)}`}
            </button>
          </div>
          <div class="agent-last-action">${formatAgentActionText(agent)}</div>
        `;

        card.querySelector('[data-role="toggle"]').addEventListener('click', () => {
          playClick();
          if (cbs.onToggleAgent) {
            cbs.onToggleAgent(agentId);
          } else {
            agent.enabled = !agent.enabled;
            renderAgentsCollection(listEl, logsEl, state);
          }
        });

        card.querySelectorAll('.strat-btn').forEach((sBtn) => {
          sBtn.addEventListener('click', () => {
            playClick();
            const strat = sBtn.getAttribute('data-strat');
            if (cbs.onAgentStrategy) {
              cbs.onAgentStrategy(agentId, strat);
            } else {
              agent.strategy = strat;
              renderAgentsCollection(listEl, logsEl, state);
            }
          });
        });

        const upgBtn = card.querySelector('[data-role="upgrade"]');
        if (upgBtn && !isMax) {
          upgBtn.addEventListener('click', () => {
            if (cbs.onUpgradeAgent) {
              cbs.onUpgradeAgent(agentId);
            }
          });
        }

        listEl.appendChild(card);
      });
    }

    renderAgentLogsInto(logsEl, state);
  }

  function renderAgentLogsInto(logsEl, state) {
    if (!logsEl) return;
    const logs = (state && state.agentLogs) || [];
    logsEl.innerHTML = '';

    if (logs.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'log-item';
      empty.textContent = t('agent_idle');
      logsEl.appendChild(empty);
      return;
    }

    logs.slice(0, 18).forEach((entry) => {
      const meta = AGENT_META[entry.agentId] || { icon: '🤖', nameKey: 'agents_title' };
      const msgKey = entry.key || entry.messageKey || 'agent_idle';
      const args = entry.args || entry.params || {};
      const dayLabel = entry.day ? `${t('day')} ${entry.day}` : (entry.time || '');

      const div = document.createElement('div');
      div.className = 'log-item';
      div.innerHTML = `
        <div class="log-item-head">
          <span>${meta.icon} ${t(meta.nameKey)}</span>
          <span>${dayLabel}</span>
        </div>
        <div>${entry.text ? entry.text : t(msgKey, args)}</div>
      `;
      logsEl.appendChild(div);
    });
  }

  function renderHubMarketTab(state) {
    const m = state.market || {};
    if ($('hub-east-price')) $('hub-east-price').textContent = fmtMoney(m.eastPrice || 28);
    if ($('hub-west-price')) $('hub-west-price').textContent = fmtMoney(m.westPrice || 31);
    const avgCrude = ((m.eastPrice || 28) + (m.westPrice || 31)) / 2;
    if ($('hub-refined-price')) $('hub-refined-price').textContent = fmtMoney(Math.round(avgCrude * (m.refinedMult || 1.85)));
    if ($('hub-gas-price')) $('hub-gas-price').textContent = fmtMoney(m.gasPrice || 18);

    const evEl = $('hub-market-event');
    if (evEl) {
      if (m.activeEvent && m.activeEvent.descKey) {
        evEl.textContent = t(m.activeEvent.descKey);
        evEl.classList.remove('hidden');
      } else {
        evEl.classList.add('hidden');
      }
    }

    drawMarketSparkline(state);
    renderContractsList(state);
  }

  function drawMarketSparkline(state) {
    const canvas = $('market-sparkline-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width > 40 ? rect.width : 420;
    const cssH = rect.height > 40 ? rect.height : 155;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const m = state.market || {};
    const east = (m.historyEast && m.historyEast.length >= 2) ? m.historyEast : [26, 27, 29, 28, 30, 29, 28];
    const west = (m.historyWest && m.historyWest.length >= 2) ? m.historyWest : [29, 30, 32, 31, 33, 30, 31];
    const allVals = east.concat(west);
    const minVal = Math.max(5, Math.floor(Math.min(...allVals) - 4));
    const maxVal = Math.ceil(Math.max(...allVals) + 4);
    const span = Math.max(1, maxVal - minVal);

    const padL = 34;
    const padR = 14;
    const padT = 14;
    const padB = 18;
    const plotW = cssW - padL - padR;
    const plotH = cssH - padT - padB;

    ctx.clearRect(0, 0, cssW, cssH);

    // Grid lines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.14)';
    ctx.lineWidth = 1;
    ctx.font = '600 10px sans-serif';
    ctx.fillStyle = '#94a3b8';
    for (let i = 0; i <= 3; i++) {
      const y = padT + (plotH * i) / 3;
      const val = Math.round(maxVal - (span * i) / 3);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(cssW - padR, y);
      ctx.stroke();
      ctx.fillText('$' + val, 4, y + 3);
    }

    function drawSeries(series, color, fillRgba) {
      const n = series.length;
      const pts = series.map((v, idx) => ({
        x: padL + (plotW * idx) / Math.max(1, n - 1),
        y: padT + plotH - ((v - minVal) / span) * plotH
      }));

      // Area fill
      ctx.beginPath();
      ctx.moveTo(pts[0].x, padT + plotH);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, padT + plotH);
      ctx.closePath();
      ctx.fillStyle = fillRgba;
      ctx.fill();

      // Line
      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Last point dot
      const last = pts[pts.length - 1];
      ctx.beginPath();
      ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    }

    drawSeries(east, '#22d3ee', 'rgba(6, 182, 212, 0.12)');
    drawSeries(west, '#fbbf24', 'rgba(251, 191, 36, 0.12)');
  }

  function renderContractsList(state) {
    const list = $('hub-contracts-list');
    if (!list) return;
    list.innerHTML = '';

    const contracts = state.contracts || [];
    contracts.forEach((c) => {
      const target = c.targetBarrels || c.barrels || 150;
      const delivered = c.deliveredBarrels || c.progress || 0;
      const reward = c.rewardCash || c.reward || 1200;
      const rep = c.rewardRep || c.rep || 6;
      const isDone = Boolean(c.completed || c.done || delivered >= target);
      const isAccepted = Boolean(c.accepted || c.active);

      const item = document.createElement('div');
      item.className = 'contract-item' + (isDone ? ' done' : isAccepted ? ' active' : '');
      item.innerHTML = `
        <div class="contract-info">
          <strong>${c.buyerName || (c.buyerKey ? t(c.buyerKey) : t('east_market'))} — ${t('contract_target', { barrels: target })}</strong>
          <span class="muted-text">${t('contract_reward', { reward: fmtNum(reward), rep })} ${isAccepted && !isDone ? `(${Math.min(delivered, target)}/${target})` : ''}</span>
        </div>
        <div>
          ${isDone
            ? `<span class="badge badge-eco">${t('contract_done')}</span>`
            : isAccepted
              ? `<span class="badge badge-cyan">${t('contract_active')}</span>`
              : `<button class="btn btn-xs btn-gold" type="button">${t('contract_accept')}</button>`
          }
        </div>
      `;

      const acceptBtn = item.querySelector('button');
      if (acceptBtn) {
        acceptBtn.addEventListener('click', () => {
          playClick();
          if (cbs.onAcceptContract) {
            cbs.onAcceptContract(c.id);
          } else {
            c.accepted = true;
            renderContractsList(state);
          }
        });
      }
      list.appendChild(item);
    });
  }

  function renderHubValuesTab(state) {
    const v = state.values || {};
    const eco = Math.round(v.ecoScore || 0);
    const taxDiscount = Math.max(0, Math.min(25, Math.round((eco - 50) * 0.4)));
    if ($('hub-tax-discount')) {
      $('hub-tax-discount').textContent = t('tax_bonus_info', { bonus: taxDiscount });
    }

    const grid = $('hub-values-grid');
    if (!grid) return;
    grid.innerHTML = '';

    const metrics = [
      { key: 'ecoScore', val: v.ecoScore, label: 'val_eco', desc: 'val_eco_desc', ico: '🌿', fill: 'eco-fill', color: '#34d399' },
      { key: 'reputation', val: v.reputation, label: 'val_reputation', desc: 'val_reputation_desc', ico: '⭐', fill: 'cyan-fill', color: '#22d3ee' },
      { key: 'workerMorale', val: v.workerMorale, label: 'val_morale', desc: 'val_morale_desc', ico: '👷', fill: 'gold-fill', color: '#fbbf24' },
      { key: 'efficiency', val: v.efficiency, label: 'val_efficiency', desc: 'val_efficiency_desc', ico: '⚡', fill: 'gold-fill', color: '#fbbf24' }
    ];

    metrics.forEach((m) => {
      const pct = Math.max(0, Math.min(100, Math.round(m.val || 0)));
      const card = document.createElement('div');
      card.className = 'value-card';
      card.innerHTML = `
        <div class="value-head">
          <span>${m.ico} ${t(m.label)}</span>
          <span class="value-score" style="color:${m.color}">${pct}/100</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill ${m.fill}" style="width:${pct}%"></div>
        </div>
        <div class="upgrade-desc">${t(m.desc)}</div>
      `;
      grid.appendChild(card);
    });
  }

  function renderRivalsInto(listEl, state) {
    if (!listEl || !state) return;
    listEl.innerHTML = '';

    const playerNetWorth = Math.round(state.cash + (state.totalBarrelsExtracted || 0) * 6);
    const entries = [
      {
        id: 'player',
        isPlayer: true,
        avatar: '👑',
        name: state.companyName || t('auction_you'),
        netWorth: playerNetWorth,
        barrels: state.totalBarrelsExtracted || 0,
        ecoScore: Math.round((state.values && state.values.ecoScore) || 75)
      }
    ].concat(
      (state.rivals || []).map((r) => ({
        id: r.id,
        isPlayer: false,
        avatar: r.avatar,
        name: t(r.nameKey),
        netWorth: Math.round(r.netWorth || r.cash || 0),
        barrels: Math.round(r.barrels || 0),
        ecoScore: Math.round(r.ecoScore || 50)
      }))
    );

    entries.sort((a, b) => b.netWorth - a.netWorth);

    entries.forEach((entry, idx) => {
      const row = document.createElement('div');
      row.className = 'rival-row' + (entry.isPlayer ? ' is-player' : '');
      row.innerHTML = `
        <div class="rival-rank-id">
          <span class="rank-num">#${idx + 1}</span>
          <span style="font-size:1.3rem">${entry.avatar}</span>
          <div>
            <div style="font-weight:800">${entry.name}</div>
            ${entry.isPlayer ? `<span class="badge badge-gold">${t('auction_you')}</span>` : ''}
          </div>
        </div>
        <div class="rival-metrics">
          <div class="rival-metric">
            <span>${t('rival_net_worth')}</span>
            <strong style="color:#fbbf24">${fmtMoney(entry.netWorth)}</strong>
          </div>
          <div class="rival-metric">
            <span>${t('rival_barrels')}</span>
            <strong>${fmtNum(entry.barrels)} ${t('barrel_unit')}</strong>
          </div>
          <div class="rival-metric">
            <span>${t('rival_eco')}</span>
            <strong style="color:#34d399">${entry.ecoScore}</strong>
          </div>
        </div>
      `;
      listEl.appendChild(row);
    });
  }

  function renderHubRivalsTab(state) {
    renderRivalsInto($('hub-rivals-list'), state);
  }

  /* ==================== 3. LIVE INTERACTIVE AUCTION ==================== */
  function clearAuctionTimers() {
    if (auctionTimers.tick) {
      clearInterval(auctionTimers.tick);
      auctionTimers.tick = null;
    }
    if (auctionTimers.rival) {
      clearInterval(auctionTimers.rival);
      auctionTimers.rival = null;
    }
  }

  function evaluateRivalBidSafe(rival, parcel, currentBid, highestBidder, state) {
    // Try OilAgents.simulateRivalAuctionDecision safely regardless of exact param order
    if (global.OilAgents && typeof global.OilAgents.simulateRivalAuctionDecision === 'function') {
      try {
        const fn = global.OilAgents.simulateRivalAuctionDecision;
        const fnHead = fn.toString().slice(0, 90);
        let res;
        if (/\(\s*state\b/.test(fnHead)) {
          res = fn(state, parcel, currentBid, highestBidder);
        } else {
          res = fn(rival, parcel, currentBid, highestBidder, state);
        }
        if (typeof res === 'number' && res > currentBid) {
          return { bid: true, amount: res - currentBid };
        }
        if (res && typeof res === 'object') {
          if (res.bid === false || res.pass === true) {
            return { bid: false };
          }
          const amt = res.increment || res.bidAmount || (res.newBid ? res.newBid - currentBid : 0) || res.amount;
          if (amt && amt > 0) {
            return { bid: true, amount: Math.round(amt), rivalId: res.rivalId };
          }
        }
      } catch (e) {
        // Fallback smoothly below
      }
    }

    // Fallback personality-driven heuristic
    const maxWilling = parcel.baseBid * (1.25 + (parcel.richness - 1) * 0.65) +
      (rival.personality === 'aggressive' ? 950 : rival.personality === 'gambler' ? 1150 : 650);
    if (currentBid >= maxWilling || rival.cash < currentBid + 250) {
      return { bid: false };
    }
    const chance = rival.personality === 'aggressive' ? 0.68 : rival.personality === 'gambler' ? 0.58 : 0.45;
    if (Math.random() < chance) {
      const inc = Math.random() < 0.35 ? 450 : 250;
      return { bid: true, amount: inc };
    }
    return { bid: false };
  }

  function startAuction(state, parcel, onComplete) {
    appState = state;
    clearAuctionTimers();
    showScreen('auction');

    if ($('auction-season-badge')) $('auction-season-badge').textContent = `${t('season')} ${state.season}`;
    if ($('auction-player-cash')) $('auction-player-cash').textContent = fmtMoney(state.cash);
    if ($('auction-parcel-biome-ico')) $('auction-parcel-biome-ico').textContent = BIOME_ICONS[parcel.biome] || '🛢️';
    if ($('auction-parcel-name')) $('auction-parcel-name').textContent = t(parcel.nameKey);

    if ($('auction-parcel-stats')) {
      $('auction-parcel-stats').innerHTML = `
        <div class="parcel-stat"><span>${t('parcel_richness')}</span><strong>${Math.round(parcel.richness * 100)}%</strong></div>
        <div class="parcel-stat"><span>${t('parcel_rock')}</span><strong>${Math.round(parcel.rockDensity * 100)}%</strong></div>
        <div class="parcel-stat"><span>${t('parcel_gas')}</span><strong>${Math.round(parcel.gasRatio * 100)}%</strong></div>
        <div class="parcel-stat"><span>${t('parcel_days')}</span><strong>${parcel.durationDays}</strong></div>
      `;
    }

    const stage = $('auction-rivals-stage');
    if (stage) {
      stage.innerHTML = '';
      (state.rivals || []).forEach((r) => {
        const card = document.createElement('div');
        card.className = 'auction-rival-card';
        card.id = 'auction-rival-card-' + r.id;
        card.innerHTML = `
          <div id="bubble-${r.id}" class="speech-bubble"></div>
          <div class="rival-avatar-lg">${r.avatar}</div>
          <div class="rival-name-sm">${t(r.nameKey)}</div>
          <div class="rival-cash-sm">${fmtMoney(r.cash)}</div>
        `;
        stage.appendChild(card);
      });
    }

    const controls = $('auction-controls');
    const resultBanner = $('auction-result-banner');
    if (controls) controls.classList.remove('hidden');
    if (resultBanner) resultBanner.classList.add('hidden');

    auctionCtx = {
      parcel,
      currentBid: parcel.baseBid,
      highestBidder: null,
      highestBidderName: '—',
      timeLeft: 10.0,
      maxTime: 10.0,
      ended: false,
      rivalIndex: 0,
      passedRivals: {}
    };

    function refreshPodium() {
      if ($('auction-current-bid')) $('auction-current-bid').textContent = fmtMoney(auctionCtx.currentBid);
      if ($('auction-highest-bidder')) $('auction-highest-bidder').textContent = auctionCtx.highestBidderName;
      const pct = Math.max(0, Math.min(100, (auctionCtx.timeLeft / auctionCtx.maxTime) * 100));
      if ($('auction-timer-bar')) $('auction-timer-bar').style.width = pct + '%';
      if ($('auction-timer-text')) $('auction-timer-text').textContent = auctionCtx.timeLeft.toFixed(1) + 's';

      const b250 = $('btn-bid-250');
      const b600 = $('btn-bid-600');
      if (b250) b250.disabled = auctionCtx.ended || state.cash < auctionCtx.currentBid + 250;
      if (b600) b600.disabled = auctionCtx.ended || state.cash < auctionCtx.currentBid + 600;
    }

    function showRivalBubble(rivalId, text, isPass) {
      const bubble = $('bubble-' + rivalId);
      const card = $('auction-rival-card-' + rivalId);
      if (!bubble) return;
      bubble.textContent = text;
      bubble.classList.toggle('pass', Boolean(isPass));
      bubble.classList.add('show');
      if (card && !isPass) card.classList.add('bidding');
      setTimeout(() => {
        bubble.classList.remove('show');
        if (card) card.classList.remove('bidding');
      }, 1350);
    }

    function finishAuction(playerPassed) {
      if (auctionCtx.ended) return;
      auctionCtx.ended = true;
      clearAuctionTimers();

      if (global.OilAudio) {
        global.OilAudio.playGavel();
        global.OilAudio.vibrate(35);
      }

      // If player passed before any bid, let a rival claim it
      if (playerPassed && !auctionCtx.highestBidder && state.rivals && state.rivals.length > 0) {
        const fallbackRival = state.rivals[0];
        auctionCtx.highestBidder = fallbackRival.id;
        auctionCtx.highestBidderName = t(fallbackRival.nameKey);
      }

      const playerWon = auctionCtx.highestBidder === 'player';
      if (controls) controls.classList.add('hidden');
      if (resultBanner) resultBanner.classList.remove('hidden');

      const resultText = $('auction-result-text');
      const continueBtn = $('btn-auction-continue');
      if (resultText) {
        resultText.textContent = playerWon
          ? t('auction_won', { parcel: t(parcel.nameKey) })
          : t('auction_lost', { rival: auctionCtx.highestBidderName });
      }
      if (continueBtn) {
        continueBtn.textContent = playerWon ? t('btn_enter_field') : t('back_to_hub');
        continueBtn.onclick = () => {
          playClick();
          if (typeof onComplete === 'function') {
            onComplete({
              won: playerWon,
              parcel,
              finalBid: auctionCtx.currentBid,
              winnerId: auctionCtx.highestBidder,
              winnerName: auctionCtx.highestBidderName
            });
          }
        };
      }
      refreshPodium();
    }

    function placePlayerBid(increment) {
      if (auctionCtx.ended) return;
      const nextBid = auctionCtx.currentBid + increment;
      if (state.cash < nextBid) {
        showToast(t('cash') + '!', 'danger');
        return;
      }
      auctionCtx.currentBid = nextBid;
      auctionCtx.highestBidder = 'player';
      auctionCtx.highestBidderName = t('auction_you');
      auctionCtx.timeLeft = Math.min(auctionCtx.maxTime, Math.max(auctionCtx.timeLeft, 4.5) + 2.0);
      if (global.OilAudio) {
        global.OilAudio.playBid();
        global.OilAudio.vibrate(15);
      }
      refreshPodium();
    }

    if ($('btn-bid-250')) $('btn-bid-250').onclick = () => placePlayerBid(250);
    if ($('btn-bid-600')) $('btn-bid-600').onclick = () => placePlayerBid(600);
    if ($('btn-auction-pass')) {
      $('btn-auction-pass').onclick = () => {
        playClick();
        if (auctionCtx.highestBidder === 'player') {
          auctionCtx.highestBidder = null;
          auctionCtx.highestBidderName = '—';
        }
        finishAuction(true);
      };
    }

    refreshPodium();

    // Countdown tick every 100ms
    auctionTimers.tick = setInterval(() => {
      if (auctionCtx.ended) return;
      auctionCtx.timeLeft = Math.max(0, auctionCtx.timeLeft - 0.1);
      refreshPodium();
      if (auctionCtx.timeLeft <= 0) {
        finishAuction(false);
      }
    }, 100);

    // Rival AI evaluation every 1.8s
    auctionTimers.rival = setInterval(() => {
      if (auctionCtx.ended) return;
      const rivals = state.rivals || [];
      if (rivals.length === 0) return;

      const rival = rivals[auctionCtx.rivalIndex % rivals.length];
      auctionCtx.rivalIndex++;

      if (auctionCtx.highestBidder === rival.id || auctionCtx.passedRivals[rival.id]) {
        return;
      }

      const decision = evaluateRivalBidSafe(
        rival,
        parcel,
        auctionCtx.currentBid,
        auctionCtx.highestBidder,
        state
      );

      const targetRival = (decision.rivalId && rivals.find((r) => r.id === decision.rivalId)) || rival;
      if (decision.bid && decision.amount > 0 && targetRival.cash >= auctionCtx.currentBid + decision.amount) {
        auctionCtx.currentBid += decision.amount;
        auctionCtx.highestBidder = targetRival.id;
        auctionCtx.highestBidderName = t(targetRival.nameKey);
        auctionCtx.timeLeft = Math.min(auctionCtx.maxTime, Math.max(auctionCtx.timeLeft, 4.5) + 1.8);
        showRivalBubble(targetRival.id, `+$${decision.amount}`, false);
        if (global.OilAudio) global.OilAudio.playBid();
        refreshPodium();
      } else {
        auctionCtx.passedRivals[targetRival.id] = true;
        showRivalBubble(targetRival.id, 'Pass', true);
        if (
          auctionCtx.highestBidder === 'player' &&
          Object.keys(auctionCtx.passedRivals).length >= rivals.length
        ) {
          setTimeout(() => finishAuction(false), 650);
        }
      }
    }, 1800);
  }

  /* ==================== 4. FIELD HUD ==================== */
  function updateFieldHud(hudData, state) {
    const d = hudData || {};
    const st = state || appState;

    const day = Math.max(1, Math.round(d.day || 1));
    const maxDays = Math.max(1, Math.round(d.maxDays || d.durationDays || (st && st.currentParcel && st.currentParcel.durationDays) || 120));
    if ($('hud-day')) $('hud-day').textContent = `${day}/${maxDays}`;
    if ($('hud-day-bar')) $('hud-day-bar').style.width = Math.min(100, (day / maxDays) * 100) + '%';

    const cashVal = d.cash !== undefined ? d.cash : (st ? st.cash : 0);
    if ($('hud-cash')) $('hud-cash').textContent = fmtMoney(cashVal);

    const crude = Math.round(d.crude !== undefined ? d.crude : (d.crudeOil !== undefined ? d.crudeOil : (d.oilStored || 0)));
    const maxCrude = Math.max(1, Math.round(d.maxCrude || d.siloCapacity || d.storageCap || 200));
    if ($('hud-crude-text')) $('hud-crude-text').textContent = `${crude}/${maxCrude}`;
    if ($('hud-crude-bar')) $('hud-crude-bar').style.width = Math.min(100, (crude / maxCrude) * 100) + '%';

    const refined = Math.round(d.refined !== undefined ? d.refined : (d.refinedOil !== undefined ? d.refinedOil : (d.refinedStored || 0)));
    const maxRefined = Math.max(1, Math.round(d.maxRefined || d.refinedCap || 100));
    if ($('hud-refined-text')) $('hud-refined-text').textContent = `${refined}/${maxRefined}`;
    if ($('hud-refined-bar')) $('hud-refined-bar').style.width = Math.min(100, (refined / maxRefined) * 100) + '%';

    const market = (st && st.market) || {};
    const eastP = Math.round(d.eastPrice !== undefined ? d.eastPrice : (market.eastPrice || 28));
    const westP = Math.round(d.westPrice !== undefined ? d.westPrice : (market.westPrice || 31));
    if ($('hud-east-price')) $('hud-east-price').textContent = '$' + eastP;
    if ($('hud-west-price')) $('hud-west-price').textContent = '$' + westP;

    const activeTool = d.activeTool || d.tool || 'rig';
    document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-tool') === activeTool);
    });

    const hintPill = $('hud-hint-pill');
    if (hintPill) {
      const hintKey = 'field_hint_' + activeTool;
      hintPill.textContent = t(hintKey);
    }

    const speedBtn = $('hud-speed-btn');
    if (speedBtn && d.speed !== undefined) {
      speedBtn.textContent = d.speed + 'x';
      speedBtn.classList.toggle('active', Number(d.speed) > 1);
    }

    const pauseBtn = $('hud-pause-btn');
    if (pauseBtn && d.paused !== undefined) {
      pauseBtn.textContent = d.paused ? '▶' : '⏸';
      pauseBtn.classList.toggle('active', Boolean(d.paused));
    }

    const refineBtn = $('hud-refine-toggle');
    if (refineBtn && d.autoRefine !== undefined) {
      refineBtn.classList.toggle('active', Boolean(d.autoRefine));
    }

    const evBanner = $('hud-event-banner');
    const ev = d.activeEvent || market.activeEvent;
    if (evBanner) {
      if (ev && (ev.descKey || ev.text)) {
        evBanner.textContent = ev.text || t(ev.descKey);
        evBanner.classList.remove('hidden');
      } else {
        evBanner.classList.add('hidden');
      }
    }

    // Update Agent Status Pills & Collapsible Field Agent Feed Drawer
    if (st && st.agents) {
      const pillsWrap = $('hud-agent-pills');
      if (pillsWrap) {
        const feedBtn = $('btn-toggle-feed-drawer');
        // Keep the AI feed toggle button, update compact agent status dots
        let statusChips = pillsWrap.querySelectorAll('.mini-agent-status');
        if (statusChips.length === 0) {
          ['geoScout', 'marketTrader', 'opsEco'].forEach((id) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'agent-pill mini-agent-status';
            chip.setAttribute('data-agent-pill', id);
            chip.textContent = AGENT_META[id].icon;
            chip.addEventListener('click', () => {
              playClick();
              openAgentsModal(st);
            });
            pillsWrap.insertBefore(chip, feedBtn || null);
          });
        }
        ['geoScout', 'marketTrader', 'opsEco'].forEach((id) => {
          const chip = pillsWrap.querySelector(`[data-agent-pill="${id}"]`);
          if (chip && st.agents[id]) {
            chip.classList.toggle('paused', !st.agents[id].enabled);
          }
        });
      }

      renderAgentLogsInto($('field-agent-feed-list'), st);
      if ($('modal-agents-drawer') && !$('modal-agents-drawer').classList.contains('hidden')) {
        renderAgentsCollection($('modal-agents-list'), $('modal-agent-logs'), st);
      }
    }
  }

  /* ==================== 5. SEASON REPORT ==================== */
  function renderReport(state, summary, onNextSeason) {
    appState = state;
    showScreen('report');

    const s = summary || {};
    if ($('report-title')) $('report-title').textContent = t('report_title', { season: state.season });

    const profit = s.netProfit !== undefined ? s.netProfit : (s.profit || 0);
    const extracted = s.barrelsExtracted !== undefined ? s.barrelsExtracted : (s.extracted || 0);
    const refined = s.barrelsRefined !== undefined ? s.barrelsRefined : (s.refined || 0);
    const ecoBonus = s.ecoBonus !== undefined ? s.ecoBonus : 0;
    const taxPaid = s.taxPaid !== undefined ? s.taxPaid : (s.tax || 0);

    if ($('report-profit')) $('report-profit').textContent = fmtMoney(profit);
    if ($('report-extracted')) $('report-extracted').textContent = `${fmtNum(extracted)} ${t('barrel_unit')}`;
    if ($('report-refined')) $('report-refined').textContent = `${fmtNum(refined)} ${t('barrel_unit')}`;
    if ($('report-eco-bonus')) $('report-eco-bonus').textContent = '+' + fmtMoney(ecoBonus);
    if ($('report-tax')) $('report-tax').textContent = '-' + fmtMoney(taxPaid);

    const pills = $('report-values-pills');
    if (pills && state.values) {
      pills.innerHTML = `
        <span class="badge badge-eco">🌿 ${t('val_eco')}: ${Math.round(state.values.ecoScore)}</span>
        <span class="badge badge-cyan">⭐ ${t('val_reputation')}: ${Math.round(state.values.reputation)}</span>
        <span class="badge badge-gold">👷 ${t('val_morale')}: ${Math.round(state.values.workerMorale)}</span>
      `;
    }

    renderRivalsInto($('report-rivals-list'), state);

    const nextBtn = $('btn-next-season');
    if (nextBtn) {
      nextBtn.onclick = () => {
        playClick();
        if (typeof onNextSeason === 'function') {
          onNextSeason();
        }
      };
    }
  }

  /* ==================== 6. TOAST NOTIFICATIONS ==================== */
  function showToast(message, type) {
    const container = $('toast-container');
    if (!container || !message) return;

    const banner = document.createElement('div');
    banner.className = 'toast-banner ' + (type || 'info');
    banner.textContent = message;
    container.appendChild(banner);

    // Keep max 3 stacked toasts
    while (container.children.length > 3) {
      container.removeChild(container.firstChild);
    }

    setTimeout(() => {
      banner.classList.add('fade-out');
      setTimeout(() => {
        if (banner.parentNode) banner.parentNode.removeChild(banner);
      }, 260);
    }, 2800);
  }

  global.OilUI = {
    init,
    showScreen,
    switchHubTab,
    renderMenu,
    renderHub,
    startAuction,
    updateFieldHud,
    renderReport,
    showToast,
    openTutorialModal,
    openAgentsModal,
    syncSoundAndHapticsIcons
  };
})(window);
