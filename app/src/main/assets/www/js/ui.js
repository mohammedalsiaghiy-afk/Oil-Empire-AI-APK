/**
 * Oil Empire 1899 — Bilingual Landscape UI Controller (Zero Emojis)
 * Manages 1899 Town Street, Parchment Ledgers, Auction Hall, Field HUD, Report & Toasts.
 */
(function (global) {
  'use strict';

  let appState = null;
  let cbs = {};
  let currentHubTab = 'auction';
  let auctionTimers = { tick: null, rival: null };
  let auctionCtx = null;

  /* ==================== HANDCRAFTED INLINE SVG ICON REGISTRY ==================== */
  const ICON_PATHS = {
    drill: '<path d="M5 21L10 4h4l5 17M3 21h18M7.5 14h9M9 9h6"/>',
    pipe: '<path d="M4 6h7v12h9"/><circle cx="11" cy="12" r="2.5" fill="currentColor"/>',
    dowser: '<path d="M12 3v7l-5 9m5-9l5 9"/><circle cx="12" cy="3" r="1.5" fill="currentColor"/>',
    silo: '<rect x="6" y="5" width="12" height="15" rx="2"/><path d="M6 10h12M6 15h12"/>',
    refinery: '<path d="M3 21V10l5 3V10l5 3V7h4v14H3z"/><path d="M17 7V4m2 3V3"/>',
    wagon: '<rect x="3" y="8" width="13" height="8" rx="1"/><path d="M16 11h4l1 3v2h-5"/><circle cx="7" cy="18" r="2"/><circle cx="18" cy="18" r="2"/>',
    leaf: '<path d="M12 22V12M12 12C7 12 4 8 4 3c5 0 8 3 8 9zm0 0c5 0 8-4 8-9-5 0-8 3-8 9z"/>',
    star: '<polygon points="12,2 15,8.5 22,9.3 17,14 18.3,21 12,17.5 5.7,21 7,14 2,9.3 9,8.5"/>',
    morale: '<circle cx="12" cy="8" r="4"/><path d="M5 20a7 7 0 0114 0"/>',
    efficiency: '<polygon points="13,2 4,14 12,14 11,22 20,10 12,10"/>',
    market: '<path d="M3 20h18M5 16l4-5 4 3 6-8"/>',
    shield: '<path d="M12 3l7 3v6c0 5-3.5 8-7 9-3.5-1-7-4-7-9V6l7-3z"/><path d="M9 12l2 2 4-4"/>',
    crown: '<path d="M3 18h18l-2-10-4.5 4L12 5l-2.5 7L5 8l-2 10z"/>',
    falcon: '<path d="M4 12l6-5 2 2 4-3 4 4-6 3-3 5-3-4-4-2z"/>',
    storm: '<polygon points="13,2 4,14 12,14 11,22 20,10 12,10"/>',
    desert: '<path d="M2 18c4-5 8-5 12 0 3-3 5-3 8 0"/><circle cx="17" cy="7" r="3"/>',
    coast: '<path d="M2 14c3-2 6 2 9 0s6 2 9 0M2 18c3-2 6 2 9 0s6 2 9 0"/><circle cx="12" cy="7" r="2.5"/>',
    canyon: '<path d="M2 20l5-10 4 5 5-9 6 14H2z"/>',
    dome: '<polygon points="12,3 20,10 12,21 4,10"/>',
    soundOn: '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.5 8.5a5 5 0 010 7"/>',
    soundOff: '<path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M16 9l5 6m0-6l-5 6"/>',
    pause: '<rect x="6" y="4" width="4" height="16"/><rect x="14" y="4" width="4" height="16"/>',
    play: '<polygon points="6,4 20,12 6,20" fill="currentColor"/>'
  };

  function iconSvg(name, size) {
    const sz = size || 16;
    const body = ICON_PATHS[name] || ICON_PATHS.drill;
    return `<svg class="svg-ico" viewBox="0 0 24 24" width="${sz}" height="${sz}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  }

  const AGENT_META = {
    geoScout: { icon: 'dowser', nameKey: 'agent_geoScout', descKey: 'agent_geoScout_desc' },
    marketTrader: { icon: 'market', nameKey: 'agent_marketTrader', descKey: 'agent_marketTrader_desc' },
    opsEco: { icon: 'shield', nameKey: 'agent_opsEco', descKey: 'agent_opsEco_desc' }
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

  function openLedgerTab(tabName) {
    switchHubTab(tabName);
    const backdrop = $('hub-ledger-backdrop');
    if (backdrop) backdrop.classList.remove('hidden');
  }

  function closeLedger() {
    const backdrop = $('hub-ledger-backdrop');
    if (backdrop) backdrop.classList.add('hidden');
  }

  function bindStaticEvents() {
    // Illustrated Town Street buildings open the Parchment Ledger overlay
    document.querySelectorAll('.town-building[data-hub-building]').forEach((bldg) => {
      bldg.addEventListener('click', () => {
        playClick();
        const targetTab = bldg.getAttribute('data-hub-building');
        openLedgerTab(targetTab);
      });
    });

    // Ledger mini tabs
    document.querySelectorAll('.hub-tab-btn[data-hub-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        playClick();
        switchHubTab(btn.getAttribute('data-hub-tab'));
      });
    });

    // Close ledger overlay
    if ($('btn-close-ledger')) {
      $('btn-close-ledger').addEventListener('click', () => {
        playClick();
        closeLedger();
      });
    }
    if ($('hub-ledger-backdrop')) {
      $('hub-ledger-backdrop').addEventListener('click', (e) => {
        if (e.target === $('hub-ledger-backdrop')) {
          playClick();
          closeLedger();
        }
      });
    }

    // Buy town share buttons
    ['btn-buy-share', 'btn-buy-share-rivals'].forEach((id) => {
      if ($(id)) {
        $(id).addEventListener('click', () => {
          playClick();
          if (cbs.onBuyShare) cbs.onBuyShare();
        });
      }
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
    if (name !== 'hub') {
      closeLedger();
    }
    document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
    const target = $('screen-' + name);
    if (target) target.classList.add('active');
    if (appState) appState.screen = name;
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
    const svg = iconSvg(state.soundEnabled ? 'soundOn' : 'soundOff', 16);
    ['btn-menu-sound', 'btn-hub-sound', 'hud-sound-btn'].forEach((id) => {
      const el = $(id);
      if (el) {
        el.innerHTML = svg;
        el.classList.toggle('muted', !state.soundEnabled);
      }
    });
    const hapticsBtn = $('btn-menu-haptics');
    if (hapticsBtn) hapticsBtn.classList.toggle('muted', !state.hapticsEnabled);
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
        preview.textContent = saved ? `${t('season')} ${saved.season} • ${fmtMoney(saved.cash)}` : '';
      }
    }
  }

  /* ==================== 2. TOWN STREET HUB ==================== */
  function renderHub(state) {
    appState = state;
    syncSoundAndHapticsIcons(state);

    if ($('hub-company-name')) $('hub-company-name').textContent = state.companyName || t('auction_you');
    if ($('hub-season-badge')) $('hub-season-badge').textContent = `${t('season')} ${state.season}`;
    if ($('hub-cash')) $('hub-cash').textContent = fmtMoney(state.cash);
    if ($('hub-shares')) $('hub-shares').textContent = `${Math.round(state.townShares || 15)}%`;
    if ($('hub-eco')) $('hub-eco').textContent = Math.round(state.values.ecoScore);
    if ($('hub-rep')) $('hub-rep').textContent = Math.round(state.values.reputation);

    const sharePrice = 1600 + ((state.season || 1) - 1) * 450;
    ['btn-buy-share', 'btn-buy-share-rivals'].forEach((id) => {
      const btn = $(id);
      if (btn) {
        btn.textContent = `${t('btn_buy_share')} (${fmtMoney(sharePrice)})`;
        btn.disabled = (state.townShares || 15) >= 100 || state.cash < sharePrice;
      }
    });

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

    const hasParcel = Boolean(state.currentParcel);
    ['btn-enter-field', 'btn-hub-enter-field'].forEach((id) => {
      if ($(id)) $(id).classList.toggle('hidden', !hasParcel);
    });
    ['btn-start-auction', 'btn-hub-enter-auction'].forEach((id) => {
      if ($(id)) $(id).classList.toggle('hidden', hasParcel);
    });

    grid.innerHTML = '';
    global.OilState.REGION_PARCELS.forEach((parcel) => {
      const unlocked = state.season >= parcel.unlockSeason;
      const isWon = state.currentParcel && state.currentParcel.id === parcel.id;
      const card = document.createElement('div');
      card.className = 'parcel-card' + (!unlocked ? ' locked' : '') + (isWon ? ' won' : '');
      card.innerHTML = `
        <div class="parcel-card-top">
          <div class="parcel-card-title">
            <span style="color:${parcel.color}">${iconSvg(parcel.biome, 18)}</span>
            <span>${t(parcel.nameKey)}</span>
          </div>
          <span class="badge ${isWon ? 'badge-eco' : 'badge-gold'}">
            ${isWon ? t('contract_active') : unlocked ? fmtMoney(parcel.baseBid) : `S${parcel.unlockSeason}+`}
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
          <div class="upgrade-ico">${iconSvg(upg.icon, 20)}</div>
          <div>
            <div class="upgrade-title">${t(upg.nameKey)}</div>
            <div class="upgrade-desc">${t(upg.descKey)}</div>
          </div>
        </div>
        <div class="level-pips">${pipsHtml}</div>
        <div class="upgrade-foot">
          <span class="badge badge-cyan">${t('lvl')} ${level}/${upg.maxLevel}</span>
          <button class="btn btn-xs ${isMax ? 'btn-outline-dark' : 'btn-gold'}" ${canAfford ? '' : 'disabled'}>
            ${isMax ? t('max_lvl') : `${t('upgrade')} • ${fmtMoney(cost)}`}
          </button>
        </div>
      `;

      const buyBtn = card.querySelector('button');
      if (buyBtn && !isMax) {
        buyBtn.addEventListener('click', () => {
          if (cbs.onBuyUpgrade) cbs.onBuyUpgrade(upg.id);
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
              <div class="agent-avatar">${iconSvg(meta.icon, 18)}</div>
              <div>
                <div class="agent-name">${t(meta.nameKey)} <span class="badge badge-cyan">${t('lvl')} ${agent.level}</span></div>
                <div class="agent-desc">${t(meta.descKey)}</div>
              </div>
            </div>
            <button class="btn btn-xs ${agent.enabled ? 'btn-eco' : 'btn-outline-dark'}" data-role="toggle">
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
          if (cbs.onToggleAgent) cbs.onToggleAgent(agentId);
          else {
            agent.enabled = !agent.enabled;
            renderAgentsCollection(listEl, logsEl, state);
          }
        });

        card.querySelectorAll('.strat-btn').forEach((sBtn) => {
          sBtn.addEventListener('click', () => {
            playClick();
            const strat = sBtn.getAttribute('data-strat');
            if (cbs.onAgentStrategy) cbs.onAgentStrategy(agentId, strat);
            else {
              agent.strategy = strat;
              renderAgentsCollection(listEl, logsEl, state);
            }
          });
        });

        const upgBtn = card.querySelector('[data-role="upgrade"]');
        if (upgBtn && !isMax) {
          upgBtn.addEventListener('click', () => {
            if (cbs.onUpgradeAgent) cbs.onUpgradeAgent(agentId);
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
      const meta = AGENT_META[entry.agentId] || { icon: 'dowser', nameKey: 'agents_title' };
      const msgKey = entry.key || entry.messageKey || 'agent_idle';
      const args = entry.args || entry.params || {};
      const dayLabel = entry.day ? `${t('day')} ${entry.day}` : (entry.time || '');

      const div = document.createElement('div');
      div.className = 'log-item';
      div.innerHTML = `
        <div class="log-item-head">
          <span style="display:inline-flex;align-items:center;gap:4px">${iconSvg(meta.icon, 12)} ${t(meta.nameKey)}</span>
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

  /* Vintage 1899 parchment ink chart (DPR capped to 1.5) */
  function drawMarketSparkline(state) {
    const canvas = $('market-sparkline-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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

    const padL = 40, padR = 14, padT = 14, padB = 18;
    const plotW = cssW - padL - padR;
    const plotH = cssH - padT - padB;

    ctx.direction = 'ltr';
    ctx.textAlign = 'left';
    ctx.fillStyle = '#efe0bd';
    ctx.fillRect(0, 0, cssW, cssH);

    // Sepia grid lines
    ctx.strokeStyle = 'rgba(92, 67, 43, 0.24)';
    ctx.lineWidth = 1;
    ctx.font = '700 10px Georgia, serif';
    ctx.fillStyle = '#5c432b';
    for (let i = 0; i <= 3; i++) {
      const y = padT + (plotH * i) / 3;
      const val = Math.round(maxVal - (span * i) / 3);
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(cssW - padR, y);
      ctx.stroke();
      ctx.fillText('$' + val, 5, y + 3);
    }

    function drawSeries(series, color, fillRgba) {
      const n = series.length;
      const pts = series.map((v, idx) => ({
        x: padL + (plotW * idx) / Math.max(1, n - 1),
        y: padT + plotH - ((v - minVal) / span) * plotH
      }));

      ctx.beginPath();
      ctx.moveTo(pts[0].x, padT + plotH);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, padT + plotH);
      ctx.closePath();
      ctx.fillStyle = fillRgba;
      ctx.fill();

      ctx.beginPath();
      pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.lineJoin = 'round';
      ctx.stroke();

      const last = pts[pts.length - 1];
      ctx.beginPath();
      ctx.arc(last.x, last.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.strokeStyle = '#2a1a10';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    drawSeries(east, '#2b7380', 'rgba(43, 115, 128, 0.16)');
    drawSeries(west, '#a9442f', 'rgba(169, 68, 47, 0.14)');
  }

  function renderContractsList(state) {
    const list = $('hub-contracts-list');
    if (!list) return;
    list.innerHTML = '';

    (state.contracts || []).forEach((c) => {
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
          if (cbs.onAcceptContract) cbs.onAcceptContract(c.id);
          else {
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
      { key: 'ecoScore', val: v.ecoScore, label: 'val_eco', desc: 'val_eco_desc', ico: 'leaf', fill: 'eco-fill', color: '#2d6139' },
      { key: 'reputation', val: v.reputation, label: 'val_reputation', desc: 'val_reputation_desc', ico: 'star', fill: 'cyan-fill', color: '#1f5560' },
      { key: 'workerMorale', val: v.workerMorale, label: 'val_morale', desc: 'val_morale_desc', ico: 'morale', fill: 'gold-fill', color: '#8e5d19' },
      { key: 'efficiency', val: v.efficiency, label: 'val_efficiency', desc: 'val_efficiency_desc', ico: 'efficiency', fill: 'gold-fill', color: '#8e5d19' }
    ];

    metrics.forEach((m) => {
      const pct = Math.max(0, Math.min(100, Math.round(m.val || 0)));
      const card = document.createElement('div');
      card.className = 'value-card';
      card.innerHTML = `
        <div class="value-head">
          <span style="display:inline-flex;align-items:center;gap:6px;color:${m.color}">${iconSvg(m.ico, 16)} ${t(m.label)}</span>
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
        avatar: 'crown',
        color: '#b5731a',
        name: state.companyName || t('auction_you'),
        netWorth: playerNetWorth,
        shares: Math.round(state.townShares || 15),
        barrels: state.totalBarrelsExtracted || 0,
        ecoScore: Math.round((state.values && state.values.ecoScore) || 75)
      }
    ].concat(
      (state.rivals || []).map((r) => ({
        id: r.id,
        isPlayer: false,
        avatar: r.avatar || 'falcon',
        color: r.color || '#5c3b23',
        name: t(r.nameKey),
        netWorth: Math.round(r.netWorth || r.cash || 0),
        shares: Math.round(r.shares || 10),
        barrels: Math.round(r.barrels || 0),
        ecoScore: Math.round(r.ecoScore || 50)
      }))
    );

    entries.sort((a, b) => (b.shares - a.shares) || (b.netWorth - a.netWorth));

    entries.forEach((entry, idx) => {
      const row = document.createElement('div');
      row.className = 'rival-row' + (entry.isPlayer ? ' is-player' : '');
      row.innerHTML = `
        <div class="rival-rank-id">
          <span class="rank-num">#${idx + 1}</span>
          <span class="rival-avatar-crest" style="background:${entry.color}">${iconSvg(entry.avatar, 18)}</span>
          <div>
            <div style="font-weight:900">${entry.name}</div>
            ${entry.isPlayer ? `<span class="badge badge-gold">${t('auction_you')}</span>` : ''}
          </div>
        </div>
        <div class="rival-metrics">
          <div class="rival-metric">
            <span>${t('rival_shares')}</span>
            <strong style="color:#8e5d19">${entry.shares}%</strong>
          </div>
          <div class="rival-metric">
            <span>${t('rival_net_worth')}</span>
            <strong>${fmtMoney(entry.netWorth)}</strong>
          </div>
          <div class="rival-metric">
            <span>${t('rival_barrels')}</span>
            <strong>${fmtNum(entry.barrels)} ${t('barrel_unit')}</strong>
          </div>
          <div class="rival-metric">
            <span>${t('rival_eco')}</span>
            <strong style="color:#2d6139">${entry.ecoScore}</strong>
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
    if (global.OilAgents && typeof global.OilAgents.simulateRivalAuctionDecision === 'function') {
      try {
        const res = global.OilAgents.simulateRivalAuctionDecision(rival, parcel, currentBid, highestBidder, state);
        if (typeof res === 'number' && res > currentBid) {
          return { bid: true, amount: res - currentBid };
        }
        if (res && typeof res === 'object') {
          if (res.shouldBid === false || res.bid === false || res.pass === true) {
            return { bid: false };
          }
          const amt = res.increment || res.bidAmount || (res.newBid ? res.newBid - currentBid : 0) || res.amount;
          if (amt && amt > 0) return { bid: true, amount: Math.round(amt), rivalId: res.rivalId };
        }
      } catch (e) {}
    }

    const maxWilling = parcel.baseBid * (1.25 + (parcel.richness - 1) * 0.65) +
      (rival.personality === 'aggressive' ? 950 : rival.personality === 'gambler' ? 1150 : 650);
    if (currentBid >= maxWilling || rival.cash < currentBid + 250) return { bid: false };
    const chance = rival.personality === 'aggressive' ? 0.68 : rival.personality === 'gambler' ? 0.58 : 0.45;
    return Math.random() < chance ? { bid: true, amount: Math.random() < 0.35 ? 450 : 250 } : { bid: false };
  }

  function startAuction(state, parcel, onComplete) {
    appState = state;
    clearAuctionTimers();
    showScreen('auction');

    if ($('auction-season-badge')) $('auction-season-badge').textContent = `${t('season')} ${state.season}`;
    if ($('auction-player-cash')) $('auction-player-cash').textContent = fmtMoney(state.cash);
    if ($('auction-parcel-biome-ico')) $('auction-parcel-biome-ico').innerHTML = iconSvg(parcel.biome || 'desert', 24);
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
          <div class="rival-avatar-lg" style="background:${r.color || '#5c3b23'}">${iconSvg(r.avatar || 'falcon', 20)}</div>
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

      if ($('btn-bid-250')) $('btn-bid-250').disabled = auctionCtx.ended || state.cash < auctionCtx.currentBid + 250;
      if ($('btn-bid-600')) $('btn-bid-600').disabled = auctionCtx.ended || state.cash < auctionCtx.currentBid + 600;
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

      if (playerPassed && !auctionCtx.highestBidder && state.rivals && state.rivals.length > 0) {
        const fallbackRival = state.rivals[0];
        auctionCtx.highestBidder = fallbackRival.id;
        auctionCtx.highestBidderName = t(fallbackRival.nameKey);
      }

      const playerWon = auctionCtx.highestBidder === 'player';
      if (controls) controls.classList.add('hidden');
      if (resultBanner) resultBanner.classList.remove('hidden');

      if ($('auction-result-text')) {
        $('auction-result-text').textContent = playerWon
          ? t('auction_won', { parcel: t(parcel.nameKey) })
          : t('auction_lost', { rival: auctionCtx.highestBidderName });
      }
      if ($('btn-auction-continue')) {
        $('btn-auction-continue').textContent = playerWon ? t('btn_enter_field') : t('back_to_hub');
        $('btn-auction-continue').onclick = () => {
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

    auctionTimers.tick = setInterval(() => {
      if (auctionCtx.ended) return;
      auctionCtx.timeLeft = Math.max(0, auctionCtx.timeLeft - 0.1);
      refreshPodium();
      if (auctionCtx.timeLeft <= 0) finishAuction(false);
    }, 100);

    auctionTimers.rival = setInterval(() => {
      if (auctionCtx.ended) return;
      const rivals = state.rivals || [];
      if (rivals.length === 0) return;

      const rival = rivals[auctionCtx.rivalIndex % rivals.length];
      auctionCtx.rivalIndex++;
      if (auctionCtx.highestBidder === rival.id || auctionCtx.passedRivals[rival.id]) return;

      const decision = evaluateRivalBidSafe(rival, parcel, auctionCtx.currentBid, auctionCtx.highestBidder, state);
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
        if (auctionCtx.highestBidder === 'player' && Object.keys(auctionCtx.passedRivals).length >= rivals.length) {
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

    const crude = Math.round(d.crude !== undefined ? d.crude : (d.storedCrude || 0));
    const maxCrude = Math.max(1, Math.round(d.maxCrude || d.maxStorage || 200));
    if ($('hud-crude-text')) $('hud-crude-text').textContent = `${crude}/${maxCrude}`;
    if ($('hud-crude-bar')) $('hud-crude-bar').style.width = Math.min(100, (crude / maxCrude) * 100) + '%';

    const refined = Math.round(d.refined !== undefined ? d.refined : (d.storedRefined || 0));
    const maxRefined = Math.max(1, Math.round(d.maxRefined || d.maxStorage || 120));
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

    if ($('hud-hint-pill')) $('hud-hint-pill').textContent = t('field_hint_' + activeTool);

    const speedBtn = $('hud-speed-btn');
    if (speedBtn && d.speed !== undefined) {
      speedBtn.textContent = d.speed + 'x';
      speedBtn.classList.toggle('active', Number(d.speed) > 1);
    }

    const pauseBtn = $('hud-pause-btn');
    if (pauseBtn) {
      const paused = d.paused !== undefined ? Boolean(d.paused) : false;
      pauseBtn.innerHTML = iconSvg(paused ? 'play' : 'pause', 13);
      pauseBtn.classList.toggle('active', paused);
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

    if (st && st.agents) {
      const pillsWrap = $('hud-agent-pills');
      if (pillsWrap) {
        const feedBtn = $('btn-toggle-feed-drawer');
        let statusChips = pillsWrap.querySelectorAll('.mini-agent-status');
        if (statusChips.length === 0) {
          ['geoScout', 'marketTrader', 'opsEco'].forEach((id) => {
            const chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'agent-pill mini-agent-status';
            chip.setAttribute('data-agent-pill', id);
            chip.innerHTML = iconSvg(AGENT_META[id].icon, 13);
            chip.addEventListener('click', () => {
              playClick();
              openAgentsModal(st);
            });
            pillsWrap.insertBefore(chip, feedBtn || null);
          });
        }
        ['geoScout', 'marketTrader', 'opsEco'].forEach((id) => {
          const chip = pillsWrap.querySelector(`[data-agent-pill="${id}"]`);
          if (chip && st.agents[id]) chip.classList.toggle('paused', !st.agents[id].enabled);
        });
      }

      renderAgentLogsInto($('field-agent-feed-list'), st);
      if ($('modal-agents-drawer') && !$('modal-agents-drawer').classList.contains('hidden')) {
        renderAgentsCollection($('modal-agents-list'), $('modal-agent-logs'), st);
      }
    }
  }

  /* ==================== 5. SEASON LEDGER REPORT ==================== */
  function renderReport(state, summary, onNextSeason) {
    appState = state;
    showScreen('report');

    const s = summary || {};
    if ($('report-title')) $('report-title').textContent = t('report_title', { season: state.season });

    const profit = s.netProfit !== undefined ? s.netProfit : (s.profit || 0);
    const extracted = s.barrelsExtracted !== undefined ? s.barrelsExtracted : (s.extractedBarrels || 0);
    const refined = s.barrelsRefined !== undefined ? s.barrelsRefined : (s.refinedBarrels || 0);
    const ecoBonus = s.ecoBonus || 0;
    const depletionBonus = s.depletionBonus || 0;
    const earlyBonus = s.earlyBonus || 0;
    const taxPaid = s.taxPaid || 0;

    if ($('report-profit')) $('report-profit').textContent = fmtMoney(profit);
    if ($('report-extracted')) $('report-extracted').textContent = `${fmtNum(extracted)} ${t('barrel_unit')}`;
    if ($('report-refined')) $('report-refined').textContent = `${fmtNum(refined)} ${t('barrel_unit')}`;
    if ($('report-eco-bonus')) $('report-eco-bonus').textContent = '+' + fmtMoney(ecoBonus);
    if ($('report-tax')) $('report-tax').textContent = '-' + fmtMoney(taxPaid);

    if ($('report-depletion-row')) {
      $('report-depletion-row').classList.toggle('hidden', depletionBonus <= 0);
      if ($('report-depletion-bonus')) $('report-depletion-bonus').textContent = '+' + fmtMoney(depletionBonus);
    }
    if ($('report-early-row')) {
      $('report-early-row').classList.toggle('hidden', earlyBonus <= 0);
      if ($('report-early-bonus')) $('report-early-bonus').textContent = '+' + fmtMoney(earlyBonus);
    }

    const pills = $('report-values-pills');
    if (pills && state.values) {
      pills.innerHTML = `
        <span class="badge badge-eco">${iconSvg('leaf', 13)} ${t('val_eco')}: ${Math.round(state.values.ecoScore)}</span>
        <span class="badge badge-cyan">${iconSvg('star', 13)} ${t('val_reputation')}: ${Math.round(state.values.reputation)}</span>
        <span class="badge badge-gold">${iconSvg('morale', 13)} ${t('val_morale')}: ${Math.round(state.values.workerMorale)}</span>
      `;
    }

    renderRivalsInto($('report-rivals-list'), state);

    const nextBtn = $('btn-next-season');
    if (nextBtn) {
      nextBtn.onclick = () => {
        playClick();
        if (typeof onNextSeason === 'function') onNextSeason();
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
    openLedgerTab,
    closeLedger,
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
