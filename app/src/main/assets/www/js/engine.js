/**
 * Oil Empire AI - HTML5 Canvas 2D Drilling Simulation Engine
 * Exports: window.OilEngine
 */
(function (global) {
  'use strict';

  const LOGICAL_W = 1000;
  const LOGICAL_H = 640;
  const SURFACE_Y = 180; // ~28.1% height

  const COSTS = {
    scan: 140,
    dowser: 140,
    mole: 220,
    rig: 450,
    pipePerMeter: 10,
    silo: 350,
    refinery: 1200,
    repair: 150
  };

  const BIOMES = {
    desert: {
      skyTop: '#2b4560',
      skyMid: '#d97b3e',
      skyBot: '#f5bd75',
      sunColor: '#fde68a',
      hillBack: '#b87234',
      hillFront: '#d49542',
      road: '#785a3c',
      roadLine: '#e7cba9',
      strata: ['#c88a4b', '#9e6234', '#6b4226', '#332524']
    },
    coast: {
      skyTop: '#163854',
      skyMid: '#247482',
      skyBot: '#86d6c9',
      sunColor: '#fef3c7',
      hillBack: '#1d7874',
      hillFront: '#2d9d92',
      road: '#475569',
      roadLine: '#cbd5e1',
      strata: ['#94a88b', '#5e766b', '#394f56', '#1e293b']
    },
    canyon: {
      skyTop: '#361724',
      skyMid: '#94352f',
      skyBot: '#e3814c',
      sunColor: '#fdba74',
      hillBack: '#7c2d12',
      hillFront: '#b4533c',
      road: '#57362b',
      roadLine: '#d6a48f',
      strata: ['#a44e38', '#783529', '#4a2525', '#23171b']
    },
    dome: {
      skyTop: '#1e163b',
      skyMid: '#4c3480',
      skyBot: '#9b7cdb',
      sunColor: '#e9d5ff',
      hillBack: '#4c3575',
      hillFront: '#6e52a3',
      road: '#3f3859',
      roadLine: '#c4b5fd',
      strata: ['#8e7ea8', '#5b4b75', '#392e52', '#1d172e']
    }
  };

  let canvas = null;
  let ctx = null;
  let bgCacheCanvas = null;
  let bgCacheDirty = true;
  let cssW = 800;
  let cssH = 520;
  let dpr = 1;
  let resizeObserver = null;
  let rafId = null;
  let lastFrameTime = 0;
  let lastRenderTime = 0;
  const FRAME_MIN_MS = 33; // ~30 FPS cap to keep mobile cool

  let gameState = null;
  let currentParcel = null;
  let callbacks = {};
  let field = null;

  // Pointer & pipe drawing state
  let dragPipe = null;
  let selectedPipeNode = null;
  let pointerPos = { x: 0, y: 0, active: false };
  let hudSyncAccum = 0;
  let alarmCooldown = 0;

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function audioCall(method, arg) {
    try {
      if (global.OilAudio && typeof global.OilAudio[method] === 'function') {
        global.OilAudio[method](arg);
      }
    } catch (_) {
      // Safe optional audio guard
    }
  }

  function t(key, params) {
    if (global.OilI18n && typeof global.OilI18n.t === 'function') {
      return global.OilI18n.t(key, params);
    }
    return key;
  }

  function toast(msg) {
    if (callbacks && typeof callbacks.onToast === 'function') {
      callbacks.onToast(msg);
    }
  }

  function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) return Math.hypot(px - x1, py - y1);
    const u = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
    const projX = x1 + u * dx;
    const projY = y1 + u * dy;
    return Math.hypot(px - projX, py - projY);
  }

  function toCanvasX(lx) {
    return (lx / LOGICAL_W) * cssW;
  }

  function toCanvasY(ly) {
    return (ly / LOGICAL_H) * cssH;
  }

  function toLogical(px, py) {
    return {
      x: clamp((px / cssW) * LOGICAL_W, 0, LOGICAL_W),
      y: clamp((py / cssH) * LOGICAL_H, 0, LOGICAL_H)
    };
  }

  function getUnitScale() {
    return Math.min(cssW / LOGICAL_W, cssH / LOGICAL_H);
  }

  function resizeCanvas() {
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const parent = canvas.parentElement;
    cssW = Math.max(280, rect.width || (parent ? parent.clientWidth : window.innerWidth));
    cssH = Math.max(220, rect.height || (parent ? parent.clientHeight : window.innerHeight * 0.65));
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    bgCacheDirty = true;
  }

  function createOrganicBlobOffsets(pointsCount, variance) {
    const arr = [];
    for (let i = 0; i < pointsCount; i++) {
      arr.push(1 - variance * 0.5 + Math.random() * variance);
    }
    return arr;
  }

  function generateField(state, parcel) {
    const p = parcel || {
      id: 'arabian_sands',
      biome: 'desert',
      richness: 1.0,
      rockDensity: 0.2,
      gasRatio: 0.25,
      depthScale: 1.0,
      durationDays: 120
    };

    const richness = p.richness || 1.0;
    const rockDensity = p.rockDensity || 0.2;
    const gasRatio = p.gasRatio || 0.25;
    const maxDays = p.durationDays || 120;

    const reservoirs = [];
    const resCount = 6 + Math.floor(Math.random() * 4); // 6..9 pockets
    for (let i = 0; i < resCount; i++) {
      let placed = false;
      for (let tries = 0; tries < 25 && !placed; tries++) {
        const x = 90 + Math.random() * (LOGICAL_W - 180);
        const y = SURFACE_Y + 72 + Math.random() * (LOGICAL_H - SURFACE_Y - 115);
        const depthNorm = (y - SURFACE_Y) / (LOGICAL_H - SURFACE_Y);
        const radius = 26 + Math.random() * 20 + depthNorm * 10;
        const tooClose = reservoirs.some(r => Math.hypot(r.x - x, r.y - y) < r.radius + radius + 36);
        if (!tooClose) {
          const amount = Math.round((150 + depthNorm * 280) * richness * (0.85 + Math.random() * 0.35));
          reservoirs.push({
            id: 'res_' + i,
            x: x,
            y: y,
            radius: radius,
            amount: amount,
            initialAmount: amount,
            richness: richness * (0.85 + depthNorm * 0.45),
            pressure: Number((0.65 + depthNorm * 1.1).toFixed(2)),
            revealed: false,
            connected: false,
            offsets: createOrganicBlobOffsets(12, 0.34)
          });
          placed = true;
        }
      }
    }

    const gasPockets = [];
    const gasCount = 2 + Math.floor(Math.random() * 3); // 2..4 pockets
    for (let i = 0; i < gasCount; i++) {
      const x = 100 + Math.random() * (LOGICAL_W - 200);
      const y = SURFACE_Y + 95 + Math.random() * (LOGICAL_H - SURFACE_Y - 140);
      const radius = 22 + Math.random() * 12;
      const amount = Math.round((85 + Math.random() * 90) * (0.8 + gasRatio));
      gasPockets.push({
        id: 'gas_' + i,
        x: x,
        y: y,
        radius: radius,
        amount: amount,
        initialAmount: amount,
        revealed: false,
        connected: false,
        offsets: createOrganicBlobOffsets(10, 0.3)
      });
    }

    const rocks = [];
    const rockCount = Math.round(4 + rockDensity * 14);
    for (let i = 0; i < rockCount; i++) {
      const x = 85 + Math.random() * (LOGICAL_W - 170);
      const y = SURFACE_Y + 55 + Math.random() * (LOGICAL_H - SURFACE_Y - 95);
      const radius = 16 + Math.random() * 16;
      const conflict = reservoirs.some(r => Math.hypot(r.x - x, r.y - y) < r.radius + radius + 10);
      if (!conflict) {
        rocks.push({
          id: 'rock_' + i,
          x: x,
          y: y,
          radius: radius,
          revealed: false,
          offsets: createOrganicBlobOffsets(7, 0.42)
        });
      }
    }

    const gems = [];
    const gemCount = 2 + Math.floor(Math.random() * 3);
    for (let i = 0; i < gemCount; i++) {
      const x = 95 + Math.random() * (LOGICAL_W - 190);
      const y = SURFACE_Y + 80 + Math.random() * (LOGICAL_H - SURFACE_Y - 120);
      gems.push({
        id: 'gem_' + i,
        x: x,
        y: y,
        radius: 14,
        bonus: 450 + Math.floor(Math.random() * 401), // $450 - $850
        revealed: false,
        collected: false
      });
    }

    // Procedural geological speckles (precomputed once for 60 FPS)
    const speckles = [];
    for (let i = 0; i < 160; i++) {
      speckles.push({
        x: Math.random() * LOGICAL_W,
        y: SURFACE_Y + 8 + Math.random() * (LOGICAL_H - SURFACE_Y - 12),
        r: 1 + Math.random() * 2.4,
        alpha: 0.08 + Math.random() * 0.16,
        light: Math.random() > 0.5
      });
    }

    // Moving sky clouds
    const clouds = [];
    for (let i = 0; i < 5; i++) {
      clouds.push({
        x: Math.random() * LOGICAL_W,
        y: 26 + Math.random() * 72,
        scale: 0.7 + Math.random() * 0.65,
        speed: 6 + Math.random() * 8
      });
    }

    const siloLv = (state.upgrades && state.upgrades.siloCapacity) ? state.upgrades.siloCapacity : 1;

    return {
      biome: p.biome || 'desert',
      surfaceY: SURFACE_Y,
      day: 1,
      maxDays: maxDays,
      marketTickAccum: 0,
      tool: 'rig',
      speed: 1,
      paused: false,
      autoRefine: false,

      storedCrude: 0,
      storedRefined: 0,
      baseStorage: 80 + (siloLv - 1) * 25,
      maxStorage: 80 + (siloLv - 1) * 25,

      extractedBarrels: 0,
      refinedBarrels: 0,
      soldBarrels: 0,
      revenue: 0,
      expenses: 0,
      spillsCount: 0,
      ended: false,

      rigs: [],
      silos: [],
      refineries: [],
      nodes: [],      // { id, x, y, rigId, isRoot }
      pipes: [],      // { id, fromId, toId, rigId, progress, pumping, hitRocks }
      leaks: [],      // { id, x, y, nodeId, severity, timer }
      tankers: [],    // { id, x, targetX, market, dir, state, barrelsCrude, barrelsRefined, revenue, speed }
      sonarWaves: [], // { x, y, radius, maxRadius, alpha }
      dowsers: [],    // { x, targetX, dir, state, timer }
      surveyFlags: [],// { x, y, timer }
      moles: [],      // { x, y, vx, vy, life }
      tunnels: [],    // { x1, y1, x2, y2 }
      scoutMarkers: [],
      particles: [],
      floatingTexts: [],

      reservoirs: reservoirs,
      gasPockets: gasPockets,
      rocks: rocks,
      gems: gems,
      speckles: speckles,
      clouds: clouds,
      leakCheckTimer: 4
    };
  }

  function recalcStorage() {
    if (!field || !gameState) return;
    const siloLv = (gameState.upgrades && gameState.upgrades.siloCapacity) ? gameState.upgrades.siloCapacity : 1;
    const perSilo = 130 + (siloLv - 1) * 55;
    field.maxStorage = field.baseStorage + field.silos.length * perSilo;
  }

  function spawnParticle(x, y, vx, vy, color, size, life, gravity) {
    if (!field || field.particles.length > 70) return;
    field.particles.push({
      x: x,
      y: y,
      vx: vx,
      vy: vy,
      color: color,
      size: size,
      life: life,
      maxLife: life,
      gravity: gravity || 0
    });
  }

  function spawnFloatingText(x, y, text, color) {
    if (!field) return;
    field.floatingTexts.push({
      x: x,
      y: y,
      text: text,
      color: color || '#fde047',
      life: 1.6,
      maxLife: 1.6
    });
  }

  function spendCash(amount) {
    if (!gameState || !field) return false;
    if (gameState.cash < amount) return false;
    gameState.cash -= amount;
    gameState.totalExpenses = (gameState.totalExpenses || 0) + amount;
    field.expenses += amount;
    return true;
  }

  function performSeismicScan(x, y, customCost) {
    if (!field || !gameState) return 0;
    const cost = customCost !== undefined ? customCost : COSTS.scan;
    if (!spendCash(cost)) {
      if (customCost === undefined) toast('Not enough cash ($' + cost + ')');
      return 0;
    }

    const seismicLv = (gameState.upgrades && gameState.upgrades.seismicDepth) ? gameState.upgrades.seismicDepth : 1;
    const maxRadius = 115 + (seismicLv - 1) * 28;

    field.sonarWaves.push({
      x: x,
      y: y,
      radius: 8,
      maxRadius: maxRadius,
      alpha: 1
    });

    audioCall('playScan');
    audioCall('vibrate', 25);

    let revealedCount = 0;
    field.reservoirs.forEach(r => {
      if (!r.revealed && Math.hypot(r.x - x, r.y - y) <= maxRadius + r.radius * 0.5) {
        r.revealed = true;
        revealedCount++;
      }
    });
    field.gasPockets.forEach(g => {
      if (!g.revealed && Math.hypot(g.x - x, g.y - y) <= maxRadius + g.radius * 0.5) {
        g.revealed = true;
        revealedCount++;
      }
    });
    field.gems.forEach(gm => {
      if (!gm.revealed && !gm.collected && Math.hypot(gm.x - x, gm.y - y) <= maxRadius) {
        gm.revealed = true;
        revealedCount++;
      }
    });
    field.rocks.forEach(rk => {
      if (!rk.revealed && Math.hypot(rk.x - x, rk.y - y) <= maxRadius) {
        rk.revealed = true;
      }
    });

    if (revealedCount > 0) {
      audioCall('playOilFound');
    }
    return revealedCount;
  }

  function sendDowser(targetX) {
    if (!field || !gameState) return false;
    if (!spendCash(COSTS.dowser)) {
      toast('Not enough cash ($' + COSTS.dowser + ')');
      return false;
    }
    const tx = clamp(targetX, 75, LOGICAL_W - 75);
    const startX = tx < LOGICAL_W * 0.5 ? 55 : LOGICAL_W - 55;
    field.dowsers.push({
      x: startX,
      targetX: tx,
      dir: tx >= startX ? 1 : -1,
      state: 'walking',
      timer: 0,
      stepPhase: 0
    });
    audioCall('playClick');
    audioCall('vibrate', 20);
    return true;
  }

  function sendMole(x, y) {
    if (!field || !gameState) return false;
    if (!spendCash(COSTS.mole)) {
      toast('Not enough cash ($' + COSTS.mole + ')');
      return false;
    }
    const startX = clamp(x, 60, LOGICAL_W - 60);
    const startY = clamp(y, SURFACE_Y + 25, LOGICAL_H - 35);
    // Aim toward nearest hidden reservoir/gem or random direction
    let vx = (Math.random() < 0.5 ? 1 : -1) * 58;
    let vy = (Math.random() - 0.3) * 35;
    const hidden = [].concat(
      field.reservoirs.filter(r => !r.revealed && r.amount > 0),
      field.gems.filter(g => !g.revealed && !g.collected)
    );
    if (hidden.length > 0) {
      hidden.sort((a, b) => Math.hypot(a.x - startX, a.y - startY) - Math.hypot(b.x - startX, b.y - startY));
      const nearest = hidden[0];
      const dist = Math.max(1, Math.hypot(nearest.x - startX, nearest.y - startY));
      vx = ((nearest.x - startX) / dist) * 68;
      vy = ((nearest.y - startY) / dist) * 68;
    }
    field.moles.push({
      x: startX,
      y: startY,
      lastX: startX,
      lastY: startY,
      vx: vx,
      vy: vy,
      life: 3.6
    });
    audioCall('playDrill');
    audioCall('vibrate', 25);
    return true;
  }

  function hasSurfaceBuildingNear(x, minGap) {
    const all = [].concat(field.rigs, field.silos, field.refineries);
    return all.some(b => Math.abs(b.x - x) < minGap);
  }

  function buildRig(x) {
    const clampedX = clamp(x, 85, LOGICAL_W - 85);
    if (hasSurfaceBuildingNear(clampedX, 42)) {
      toast('Too close to another building');
      return false;
    }
    if (!spendCash(COSTS.rig)) {
      toast('Need $' + COSTS.rig);
      return false;
    }

    const rigId = 'rig_' + (field.rigs.length + 1) + '_' + Date.now().toString(36);
    const rig = {
      id: rigId,
      x: clampedX,
      y: SURFACE_Y,
      pumpPhase: Math.random() * Math.PI * 2,
      active: false,
      gasBoost: 0
    };
    field.rigs.push(rig);

    const topNode = {
      id: 'node_top_' + rigId,
      x: clampedX,
      y: SURFACE_Y + 4,
      rigId: rigId,
      isRoot: false
    };
    const starterNode = {
      id: 'node_root_' + rigId,
      x: clampedX,
      y: SURFACE_Y + 46,
      rigId: rigId,
      isRoot: true
    };
    field.nodes.push(topNode, starterNode);
    field.pipes.push({
      id: 'pipe_start_' + rigId,
      fromId: topNode.id,
      toId: starterNode.id,
      rigId: rigId,
      progress: 1,
      pumping: false,
      hitRocks: []
    });

    selectedPipeNode = starterNode;
    audioCall('playDrill');
    audioCall('vibrate', 30);
    spawnFloatingText(clampedX, SURFACE_Y - 35, '-$' + COSTS.rig, '#fca5a5');
    for (let i = 0; i < 10; i++) {
      spawnParticle(clampedX, SURFACE_Y + 10, (Math.random() - 0.5) * 70, -Math.random() * 50, '#d97706', 3, 0.5, 140);
    }
    return true;
  }

  function buildSilo(x) {
    const clampedX = clamp(x, 85, LOGICAL_W - 85);
    if (hasSurfaceBuildingNear(clampedX, 40)) {
      toast('Too close to another building');
      return false;
    }
    if (!spendCash(COSTS.silo)) {
      toast('Need $' + COSTS.silo);
      return false;
    }

    field.silos.push({
      id: 'silo_' + (field.silos.length + 1),
      x: clampedX,
      y: SURFACE_Y
    });
    recalcStorage();
    audioCall('playDrill');
    audioCall('vibrate', 20);
    spawnFloatingText(clampedX, SURFACE_Y - 32, '-$' + COSTS.silo, '#fca5a5');
    return true;
  }

  function buildRefinery(x) {
    const clampedX = clamp(x, 95, LOGICAL_W - 95);
    if (hasSurfaceBuildingNear(clampedX, 50)) {
      toast('Too close to another building');
      return false;
    }
    if (!spendCash(COSTS.refinery)) {
      toast('Need $' + COSTS.refinery);
      return false;
    }

    field.refineries.push({
      id: 'ref_' + (field.refineries.length + 1),
      x: clampedX,
      y: SURFACE_Y,
      smokeTimer: 0
    });
    field.autoRefine = true;
    audioCall('playDrill');
    audioCall('vibrate', 35);
    spawnFloatingText(clampedX, SURFACE_Y - 40, '-$' + COSTS.refinery, '#fca5a5');
    return true;
  }

  function computePipeCost(x1, y1, x2, y2) {
    const dist = Math.hypot(x2 - x1, y2 - y1);
    const meters = Math.max(2, Math.round(dist / 10));
    let cost = meters * COSTS.pipePerMeter;

    const drillLv = (gameState && gameState.upgrades && gameState.upgrades.drillSpeed) ? gameState.upgrades.drillSpeed : 1;
    const rockFee = Math.max(8, 26 - (drillLv - 1) * 4);
    const hitRocks = [];

    if (field && field.rocks) {
      field.rocks.forEach(rk => {
        if (distToSegment(rk.x, rk.y, x1, y1, x2, y2) <= rk.radius + 4) {
          hitRocks.push(rk);
          cost += rockFee;
        }
      });
    }
    return { cost: cost, meters: meters, hitRocks: hitRocks, dist: dist };
  }

  function checkPipeDiscoveries(x1, y1, x2, y2) {
    let foundOil = false;

    field.reservoirs.forEach(res => {
      if (res.amount <= 0) return;
      if (distToSegment(res.x, res.y, x1, y1, x2, y2) <= res.radius + 8) {
        if (!res.revealed) {
          res.revealed = true;
          foundOil = true;
        }
        if (!res.connected) {
          res.connected = true;
          foundOil = true;
        }
      }
    });

    field.gasPockets.forEach(gas => {
      if (gas.amount <= 0) return;
      if (distToSegment(gas.x, gas.y, x1, y1, x2, y2) <= gas.radius + 8) {
        if (!gas.revealed) gas.revealed = true;
        if (!gas.connected) {
          gas.connected = true;
          audioCall('playOilFound');
        }
      }
    });

    field.gems.forEach(gem => {
      if (gem.collected) return;
      if (distToSegment(gem.x, gem.y, x1, y1, x2, y2) <= gem.radius + 10) {
        gem.revealed = true;
        gem.collected = true;
        gameState.cash += gem.bonus;
        gameState.totalRevenue = (gameState.totalRevenue || 0) + gem.bonus;
        field.revenue += gem.bonus;
        audioCall('playCash');
        audioCall('vibrate', 40);
        spawnFloatingText(gem.x, gem.y - 12, '+$' + gem.bonus + ' GEM', '#89d4e0');
        for (let i = 0; i < 16; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spd = 30 + Math.random() * 80;
          spawnParticle(gem.x, gem.y, Math.cos(ang) * spd, Math.sin(ang) * spd, '#38bdf8', 3.2, 0.7, 40);
        }
      }
    });

    if (foundOil) {
      audioCall('playOilFound');
      audioCall('vibrate', 35);
    }
  }

  function layPipeSegment(fromNode, targetX, targetY) {
    const tx = clamp(targetX, 30, LOGICAL_W - 30);
    const ty = clamp(targetY, SURFACE_Y + 8, LOGICAL_H - 18);
    const info = computePipeCost(fromNode.x, fromNode.y, tx, ty);
    if (info.dist < 14) return null;

    if (!spendCash(info.cost)) {
      toast('Need $' + info.cost);
      return null;
    }

    const newNode = {
      id: 'node_' + (field.nodes.length + 1) + '_' + Date.now().toString(36),
      x: tx,
      y: ty,
      rigId: fromNode.rigId,
      isRoot: false
    };
    field.nodes.push(newNode);

    const pipe = {
      id: 'pipe_' + (field.pipes.length + 1),
      fromId: fromNode.id,
      toId: newNode.id,
      rigId: fromNode.rigId,
      progress: 0,
      dist: info.dist,
      pumping: false,
      hitRocks: info.hitRocks.map(r => r.id)
    };
    field.pipes.push(pipe);

    // Reveal boulders struck
    info.hitRocks.forEach(rk => { rk.revealed = true; });

    audioCall('playDrill');
    audioCall('vibrate', 15);
    spawnFloatingText(tx, ty - 10, '-$' + info.cost, '#fca5a5');

    return newNode;
  }

  function repairLeakById(leakId, customCost) {
    if (!field || !field.leaks.length) return false;
    const idx = field.leaks.findIndex(l => l.id === leakId);
    if (idx === -1) return false;

    const cost = customCost !== undefined ? customCost : COSTS.repair;
    if (!spendCash(cost)) {
      if (customCost === undefined) toast('Need $' + cost);
      return false;
    }

    const leak = field.leaks[idx];
    field.leaks.splice(idx, 1);

    for (let i = 0; i < 14; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 25 + Math.random() * 65;
      spawnParticle(leak.x, leak.y, Math.cos(ang) * spd, Math.sin(ang) * spd, '#34d399', 3, 0.55, 50);
    }
    spawnFloatingText(leak.x, leak.y - 14, 'SEALED', '#76bf82');
    audioCall('playCash');
    return true;
  }

  function findNearestNode(lx, ly, maxRadius) {
    let best = null;
    let bestDist = maxRadius;
    for (let i = 0; i < field.nodes.length; i++) {
      const n = field.nodes[i];
      if (n.y <= SURFACE_Y + 6) continue;
      const d = Math.hypot(n.x - lx, n.y - ly);
      if (d < bestDist) {
        bestDist = d;
        best = n;
      }
    }
    return best;
  }

  function handlePointerDown(e) {
    if (!field || field.ended || !canvas) return;
    if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;

    const rect = canvas.getBoundingClientRect();
    const pos = toLogical(e.clientX - rect.left, e.clientY - rect.top);
    pointerPos = { x: pos.x, y: pos.y, active: true };

    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (_) {}

    if (field.tool === 'scan' || field.tool === 'dowser') {
      sendDowser(pos.x);
      return;
    }

    if (field.tool === 'mole') {
      if (pos.y > SURFACE_Y + 10) {
        sendMole(pos.x, pos.y);
      } else {
        toast(t('field_hint_mole'));
      }
      return;
    }

    if (field.tool === 'rig') {
      if (pos.y <= SURFACE_Y + 55) {
        buildRig(pos.x);
      } else {
        toast(t('field_hint_rig'));
      }
      return;
    }

    if (field.tool === 'silo') {
      if (pos.y <= SURFACE_Y + 55) {
        buildSilo(pos.x);
      } else {
        toast(t('field_hint_silo'));
      }
      return;
    }

    if (field.tool === 'refinery') {
      if (pos.y <= SURFACE_Y + 55) {
        buildRefinery(pos.x);
      } else {
        toast(t('field_hint_refinery'));
      }
      return;
    }

    if (field.tool === 'repair') {
      let closest = null;
      let minD = 50;
      field.leaks.forEach(lk => {
        const d = Math.hypot(lk.x - pos.x, lk.y - pos.y);
        if (d < minD) {
          minD = d;
          closest = lk;
        }
      });
      if (closest) {
        repairLeakById(closest.id);
      } else {
        const hitNode = findNearestNode(pos.x, pos.y, 32);
        if (hitNode && !hitNode.isRoot) {
          hitNode.valveClosed = !hitNode.valveClosed;
          audioCall('playClick');
          spawnFloatingText(hitNode.x, hitNode.y - 12, hitNode.valveClosed ? 'VALVE OFF' : 'VALVE ON', hitNode.valveClosed ? '#ef4444' : '#10b981');
        } else {
          toast(t('field_hint_repair'));
        }
      }
      return;
    }

    if (field.tool === 'pipe') {
      const hitNode = findNearestNode(pos.x, pos.y, 38);
      if (hitNode) {
        dragPipe = { fromNode: hitNode, curX: pos.x, curY: pos.y, moved: false };
        selectedPipeNode = hitNode;
      } else if (selectedPipeNode && pos.y > SURFACE_Y + 8) {
        // Mobile tap-node then tap-target support
        const created = layPipeSegment(selectedPipeNode, pos.x, pos.y);
        if (created) {
          selectedPipeNode = created;
        }
      } else {
        toast(t('field_hint_pipe'));
      }
    }
  }

  function handlePointerMove(e) {
    if (!field || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const pos = toLogical(e.clientX - rect.left, e.clientY - rect.top);
    pointerPos.x = pos.x;
    pointerPos.y = pos.y;
    if (dragPipe) {
      dragPipe.curX = pos.x;
      dragPipe.curY = clamp(pos.y, SURFACE_Y + 8, LOGICAL_H - 18);
      if (Math.hypot(dragPipe.curX - dragPipe.fromNode.x, dragPipe.curY - dragPipe.fromNode.y) > 16) {
        dragPipe.moved = true;
      }
    }
  }

  function handlePointerUp(e) {
    if (canvas) {
      try {
        canvas.releasePointerCapture(e.pointerId);
      } catch (_) {}
    }
    if (!field || !dragPipe) return;
    const d = Math.hypot(dragPipe.curX - dragPipe.fromNode.x, dragPipe.curY - dragPipe.fromNode.y);
    if (dragPipe.moved && d >= 16 && dragPipe.curY > SURFACE_Y + 6) {
      const created = layPipeSegment(dragPipe.fromNode, dragPipe.curX, dragPipe.curY);
      if (created) {
        selectedPipeNode = created;
      }
    }
    dragPipe = null;
  }

  function updateContractsProgress(barrelsSold) {
    if (!gameState || !Array.isArray(gameState.contracts) || barrelsSold <= 0) return;

    gameState.contracts.forEach(c => {
      const isActive = (c.status === 'active' || c.accepted === true) && !c.completed && c.status !== 'done' && c.status !== 'completed';
      if (!isActive) return;

      const target = c.targetBarrels || c.barrels || c.target || 100;
      c.delivered = (c.delivered || 0) + barrelsSold;
      if (typeof c.progress === 'number') {
        c.progress = c.delivered;
      }

      if (c.delivered >= target) {
        c.completed = true;
        c.status = 'done';
        const reward = c.reward || c.bonus || 1200;
        const rep = c.rep || c.reputation || 5;
        gameState.cash += reward;
        gameState.totalRevenue = (gameState.totalRevenue || 0) + reward;
        field.revenue += reward;
        if (gameState.values) {
          gameState.values.reputation = clamp((gameState.values.reputation || 70) + rep, 0, 100);
        }
        audioCall('playCash');
        spawnFloatingText(LOGICAL_W * 0.5, SURFACE_Y - 50, '+$' + reward, '#edb453');
        toast(t('contract_done') + ' +$' + reward);
      }
    });
  }

  function dispatchTanker(market) {
    if (!field || !gameState || field.ended) return false;
    const mkt = market === 'west' ? 'west' : 'east';
    const fleetLv = (gameState.upgrades && gameState.upgrades.tankerFleet) ? gameState.upgrades.tankerFleet : 1;
    const maxActive = 2 + fleetLv;
    if (field.tankers.length >= maxActive) {
      return false;
    }

    const totalAvail = field.storedCrude + field.storedRefined;
    if (totalAvail < 1) {
      return false;
    }

    const cap = 35 + (fleetLv - 1) * 18;
    let loadRefined = Math.min(field.storedRefined, cap);
    let loadCrude = Math.min(field.storedCrude, cap - loadRefined);

    if (loadRefined + loadCrude < 1) return false;

    field.storedRefined -= loadRefined;
    field.storedCrude -= loadCrude;

    const unitPrice = mkt === 'east' ? (gameState.market.eastPrice || 28) : (gameState.market.westPrice || 31);
    const refMult = gameState.market.refinedMult || 1.85;
    const expectedRev = Math.round(loadCrude * unitPrice + loadRefined * unitPrice * refMult);

    const startX = field.silos.length ? field.silos[0].x : (field.rigs.length ? field.rigs[0].x : LOGICAL_W * 0.5);
    const targetX = mkt === 'east' ? LOGICAL_W - 48 : 48;
    const moraleFactor = gameState.values ? (0.85 + (gameState.values.workerMorale / 100) * 0.3) : 1;
    const stormFactor = (gameState.market.activeEvent && gameState.market.activeEvent.id === 'ev_sandstorm') ? 0.75 : 1;

    field.tankers.push({
      id: 'trk_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
      x: startX,
      homeX: startX,
      targetX: targetX,
      market: mkt,
      phase: 'outbound', // 'outbound' | 'returning'
      barrelsCrude: loadCrude,
      barrelsRefined: loadRefined,
      revenue: expectedRev,
      speed: (145 + (fleetLv - 1) * 28) * moraleFactor * stormFactor
    });

    return true;
  }

  function stepSimulation(dt) {
    if (!field || !gameState || field.paused || field.ended) return;

    const simDt = dt * field.speed;
    alarmCooldown = Math.max(0, alarmCooldown - dt);

    // Advance clouds gently
    field.clouds.forEach(c => {
      c.x += c.speed * simDt * 0.4;
      if (c.x > LOGICAL_W + 90) c.x = -90;
    });

    // Day counter (~1.15s per day at 1x)
    field.day += simDt * 0.87;
    field.marketTickAccum += simDt;
    if (field.marketTickAccum >= 6.5) {
      field.marketTickAccum = 0;
      if (global.OilAgents && typeof global.OilAgents.tickMarketPrices === 'function') {
        const triggered = global.OilAgents.tickMarketPrices(gameState);
        if (triggered) {
          toast(t(triggered.titleKey));
        }
      }
    }

    // Update sonar rings
    for (let i = field.sonarWaves.length - 1; i >= 0; i--) {
      const w = field.sonarWaves[i];
      w.radius += 260 * dt;
      w.alpha = clamp(1 - w.radius / w.maxRadius, 0, 1);
      if (w.radius >= w.maxRadius) {
        field.sonarWaves.splice(i, 1);
      }
    }

    // Update scout markers
    for (let i = field.scoutMarkers.length - 1; i >= 0; i--) {
      field.scoutMarkers[i].timer -= simDt;
      if (field.scoutMarkers[i].timer <= 0) {
        field.scoutMarkers.splice(i, 1);
      }
    }

    // Update Turmoil Dowsers walking on surface
    const seismicLv = (gameState.upgrades && gameState.upgrades.seismicDepth) ? gameState.upgrades.seismicDepth : 1;
    const dowserRange = 140 + (seismicLv - 1) * 35;
    for (let i = field.dowsers.length - 1; i >= 0; i--) {
      const dw = field.dowsers[i];
      dw.stepPhase += simDt * 9;
      if (dw.state === 'walking') {
        const dx = dw.targetX - dw.x;
        if (Math.abs(dx) <= 6) {
          dw.x = dw.targetX;
          dw.state = 'dowsing';
          dw.timer = 0.9;
        } else {
          dw.x += Math.sign(dx) * 95 * simDt;
        }
      } else {
        dw.timer -= simDt;
        if (dw.timer <= 0) {
          // Reveal nearest unrevealed reservoir within horizontal range
          let bestRes = null;
          let bestDist = Infinity;
          field.reservoirs.forEach(r => {
            if (!r.revealed && r.amount > 0) {
              const d = Math.abs(r.x - dw.x);
              if (d <= dowserRange && d < bestDist) {
                bestDist = d;
                bestRes = r;
              }
            }
          });
          if (bestRes) {
            bestRes.revealed = true;
            field.surveyFlags.push({ x: bestRes.x, y: SURFACE_Y, timer: 24 });
            audioCall('playOilFound');
            spawnFloatingText(bestRes.x, SURFACE_Y - 26, 'OIL!', '#fbbf24');
          } else {
            spawnFloatingText(dw.x, SURFACE_Y - 22, '?', '#cbd5e1');
          }
          field.dowsers.splice(i, 1);
        }
      }
    }

    for (let i = field.surveyFlags.length - 1; i >= 0; i--) {
      field.surveyFlags[i].timer -= simDt;
      if (field.surveyFlags[i].timer <= 0) field.surveyFlags.splice(i, 1);
    }

    // Update Turmoil Moles burrowing underground
    for (let i = field.moles.length - 1; i >= 0; i--) {
      const m = field.moles[i];
      m.life -= simDt;
      m.x = clamp(m.x + m.vx * simDt, 35, LOGICAL_W - 35);
      m.y = clamp(m.y + m.vy * simDt, SURFACE_Y + 18, LOGICAL_H - 22);
      if (Math.hypot(m.x - m.lastX, m.y - m.lastY) >= 14) {
        field.tunnels.push({ x1: m.lastX, y1: m.lastY, x2: m.x, y2: m.y });
        if (field.tunnels.length > 160) field.tunnels.shift();
        m.lastX = m.x;
        m.lastY = m.y;
      }
      // Reveal nearby pockets along tunnel
      const revealR = 54 + (seismicLv - 1) * 10;
      let foundNow = false;
      field.reservoirs.forEach(r => {
        if (!r.revealed && Math.hypot(r.x - m.x, r.y - m.y) <= revealR + r.radius * 0.4) {
          r.revealed = true;
          foundNow = true;
        }
      });
      field.gasPockets.forEach(g => {
        if (!g.revealed && Math.hypot(g.x - m.x, g.y - m.y) <= revealR + g.radius * 0.4) {
          g.revealed = true;
          foundNow = true;
        }
      });
      field.gems.forEach(gm => {
        if (!gm.revealed && !gm.collected && Math.hypot(gm.x - m.x, gm.y - m.y) <= revealR) {
          gm.revealed = true;
          foundNow = true;
        }
      });
      if (foundNow) audioCall('playOilFound');
      if (m.life <= 0) {
        field.moles.splice(i, 1);
      }
    }

    // Drill pipe animation progression
    const drillLv = (gameState.upgrades && gameState.upgrades.drillSpeed) ? gameState.upgrades.drillSpeed : 1;
    const morale = (gameState.values && gameState.values.workerMorale) ? gameState.values.workerMorale : 80;
    const drillSpeedPx = (165 + (drillLv - 1) * 45) * (0.85 + (morale / 100) * 0.3);

    const nodeMap = {};
    field.nodes.forEach(n => { nodeMap[n.id] = n; });

    field.pipes.forEach(p => {
      if (p.progress < 1) {
        const n1 = nodeMap[p.fromId];
        const n2 = nodeMap[p.toId];
        if (!n1 || !n2) {
          p.progress = 1;
          return;
        }
        const rockPenalty = (p.hitRocks && p.hitRocks.length) ? Math.max(0.35, 1 - p.hitRocks.length * 0.22) : 1;
        const step = (drillSpeedPx * rockPenalty * simDt) / Math.max(10, p.dist || 40);
        p.progress = Math.min(1, p.progress + step);

        // Drill sparks at active bit tip
        const tipX = n1.x + (n2.x - n1.x) * p.progress;
        const tipY = n1.y + (n2.y - n1.y) * p.progress;
        if (Math.random() < 0.45) {
          spawnParticle(tipX, tipY, (Math.random() - 0.5) * 45, (Math.random() - 0.5) * 45, '#fbbf24', 2.2, 0.3, 60);
        }

        if (p.progress >= 1) {
          checkPipeDiscoveries(n1.x, n1.y, n2.x, n2.y);
        }
      }
    });

    // Reset rig active flags & compute pumping from connected reservoirs/gas
    const rigMap = {};
    field.rigs.forEach(r => {
      r.active = false;
      r.gasBoost = 0;
      rigMap[r.id] = r;
    });

    // Determine connected gas pockets (once per pocket) and apply boost to connected rigs
    const pipeWidthLv = (gameState.upgrades && gameState.upgrades.pipeWidth) ? gameState.upgrades.pipeWidth : 1;
    const pipeMult = 1 + (pipeWidthLv - 1) * 0.22;
    const gasEventMult = (gameState.market.activeEvent && gameState.market.activeEvent.id === 'ev_gas_surge') ? 1.55 : 1;

    const completedPipes = field.pipes.filter(p => p.progress >= 1);
    const parentPipeByNode = {};
    field.pipes.forEach(p => {
      p.pumping = false;
      parentPipeByNode[p.toId] = p;
    });

    function markChainPumping(pipe) {
      let cur = pipe;
      let guard = 0;
      while (cur && guard < 40) {
        cur.pumping = true;
        cur = parentPipeByNode[cur.fromId];
        guard++;
      }
    }

    field.gasPockets.forEach(gas => {
      if (gas.amount <= 0) return;
      const touchingPipes = completedPipes.filter(p => {
        const n1 = nodeMap[p.fromId];
        const n2 = nodeMap[p.toId];
        return n1 && n2 && distToSegment(gas.x, gas.y, n1.x, n1.y, n2.x, n2.y) <= gas.radius + 8;
      });
      if (touchingPipes.length > 0) {
        gas.connected = true;
        gas.revealed = true;
        const boostedRigs = {};
        touchingPipes.forEach(p => {
          markChainPumping(p);
          if (!boostedRigs[p.rigId] && rigMap[p.rigId]) {
            boostedRigs[p.rigId] = true;
            rigMap[p.rigId].gasBoost += 0.35;
          }
        });

        const gasExtracted = Math.min(gas.amount, 2.2 * pipeMult * simDt);
        gas.amount -= gasExtracted;
        const gasCash = gasExtracted * (gameState.market.gasPrice || 18) * 0.38 * gasEventMult;
        gameState.cash += gasCash;
        gameState.totalRevenue = (gameState.totalRevenue || 0) + gasCash;
        field.revenue += gasCash;
      }
    });

    const storageAvail = Math.max(0, field.maxStorage - (field.storedCrude + field.storedRefined));
    let totalPumpedThisStep = 0;
    let maxActivePressure = 0;

    field.reservoirs.forEach(res => {
      if (res.amount <= 0) return;
      const touchingPipes = completedPipes.filter(p => {
        const n1 = nodeMap[p.fromId];
        const n2 = nodeMap[p.toId];
        return n1 && n2 && distToSegment(res.x, res.y, n1.x, n1.y, n2.x, n2.y) <= res.radius + 8;
      });
      if (touchingPipes.length > 0) {
        res.connected = true;
        res.revealed = true;
        maxActivePressure = Math.max(maxActivePressure, res.pressure || 1);

        if (storageAvail - totalPumpedThisStep > 0.05) {
          let maxBoost = 1;
          touchingPipes.forEach(p => {
            const rig = rigMap[p.rigId];
            if (rig) maxBoost = Math.max(maxBoost, 1 + rig.gasBoost);
          });
          const rate = 5.2 * res.pressure * pipeMult * maxBoost * (0.85 + (morale / 100) * 0.3);
          const amount = Math.min(res.amount, rate * simDt, Math.max(0, storageAvail - totalPumpedThisStep));
          if (amount > 0) {
            res.amount -= amount;
            totalPumpedThisStep += amount;
            touchingPipes.forEach(p => {
              markChainPumping(p);
              if (rigMap[p.rigId]) rigMap[p.rigId].active = true;
            });
          }
        }
      }
    });

    if (totalPumpedThisStep > 0) {
      field.storedCrude += totalPumpedThisStep;
      field.extractedBarrels += totalPumpedThisStep;
      gameState.totalBarrelsExtracted = (gameState.totalBarrelsExtracted || 0) + totalPumpedThisStep;
    }

    // Animate Rigs
    field.rigs.forEach(r => {
      r.pumpPhase += simDt * (r.active ? 5.2 : 1.1);
    });

    // Auto-Refinery processing
    if (field.autoRefine && field.refineries.length > 0 && field.storedCrude > 0.05) {
      const refLv = (gameState.upgrades && gameState.upgrades.refineryTech) ? gameState.upgrades.refineryTech : 1;
      const refRate = (3.8 + (refLv - 1) * 1.5) * field.refineries.length;
      const converted = Math.min(field.storedCrude, refRate * simDt);
      field.storedCrude -= converted;
      field.storedRefined += converted;
      field.refinedBarrels += converted;
      gameState.totalBarrelsRefined = (gameState.totalBarrelsRefined || 0) + converted;
    }

    // Refinery smoke & flame particles
    field.refineries.forEach(ref => {
      ref.smokeTimer -= simDt;
      if (ref.smokeTimer <= 0) {
        ref.smokeTimer = (field.autoRefine && field.storedCrude > 0.5) ? 0.16 : 0.45;
        const activeSmoke = field.autoRefine && field.storedCrude > 0.5;
        spawnParticle(
          ref.x + 14,
          ref.y - 44,
          8 + Math.random() * 14,
          -18 - Math.random() * 16,
          activeSmoke ? 'rgba(203, 213, 225, 0.55)' : 'rgba(148, 163, 184, 0.35)',
          activeSmoke ? 6 : 4,
          1.4,
          -4
        );
      }
    });

    // Pressure & Pipe Leaks
    const ecoLv = (gameState.upgrades && gameState.upgrades.ecoFilters) ? gameState.upgrades.ecoFilters : 1;
    const spillAlertBoost = (gameState.market.activeEvent && gameState.market.activeEvent.id === 'ev_spill_alert') ? 1.8 : 1.0;

    field.leakCheckTimer -= simDt;
    if (field.leakCheckTimer <= 0) {
      field.leakCheckTimer = 6.0;
      const completedUndergroundNodes = field.nodes.filter(n => n.y > SURFACE_Y + 30);
      if (completedUndergroundNodes.length > 0 && maxActivePressure > 0.7 && field.leaks.length < 3) {
        const overflowPressure = storageAvail < 2 && totalPumpedThisStep === 0 ? 0.08 : 0;
        const baseChance = (0.09 * maxActivePressure * spillAlertBoost + overflowPressure) *
          Math.max(0.25, 1 - (ecoLv - 1) * 0.14 - (pipeWidthLv - 1) * 0.08);
        if (Math.random() < baseChance) {
          const targetNode = completedUndergroundNodes[Math.floor(Math.random() * completedUndergroundNodes.length)];
          const already = field.leaks.some(l => l.nodeId === targetNode.id);
          if (!already) {
            field.leaks.push({
              id: 'leak_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5),
              nodeId: targetNode.id,
              x: targetNode.x,
              y: targetNode.y,
              severity: maxActivePressure
            });
            field.spillsCount++;
            gameState.totalSpills = (gameState.totalSpills || 0) + 1;
            if (alarmCooldown <= 0) {
              audioCall('playAlarm');
              audioCall('vibrate', 60);
              alarmCooldown = 4.5;
            }
            toast(t('ev_spill_alert'));
          }
        }
      }
    }

    // Active leaks drain Eco Score & spray oil particles
    field.leaks.forEach(lk => {
      const ecoMitigation = Math.max(0.35, 1 - (ecoLv - 1) * 0.12);
      if (gameState.values) {
        gameState.values.ecoScore = clamp((gameState.values.ecoScore || 75) - 0.55 * ecoMitigation * simDt, 0, 100);
      }
      if (field.storedCrude > 0) {
        field.storedCrude = Math.max(0, field.storedCrude - 0.45 * simDt);
      }
      if (Math.random() < 0.5) {
        spawnParticle(lk.x, lk.y, (Math.random() - 0.5) * 55, -20 - Math.random() * 45, '#18181b', 3.4, 0.75, 130);
      }
    });

    // Update Tanker Trucks
    for (let i = field.tankers.length - 1; i >= 0; i--) {
      const trk = field.tankers[i];
      if (trk.phase === 'outbound') {
        const dir = trk.targetX >= trk.x ? 1 : -1;
        trk.x += dir * trk.speed * simDt;
        if ((dir === 1 && trk.x >= trk.targetX) || (dir === -1 && trk.x <= trk.targetX)) {
          // Arrived at market station!
          const soldBarrels = Math.round(trk.barrelsCrude + trk.barrelsRefined);
          gameState.cash += trk.revenue;
          gameState.totalRevenue = (gameState.totalRevenue || 0) + trk.revenue;
          field.revenue += trk.revenue;
          field.soldBarrels += soldBarrels;

          updateContractsProgress(soldBarrels);
          audioCall('playCash');
          spawnFloatingText(trk.targetX, SURFACE_Y - 36, '+$' + trk.revenue, '#fde047');

          trk.phase = 'returning';
        }
      } else {
        const dir = trk.homeX >= trk.x ? 1 : -1;
        trk.x += dir * trk.speed * 1.25 * simDt;
        if ((dir === 1 && trk.x >= trk.homeX) || (dir === -1 && trk.x <= trk.homeX)) {
          field.tankers.splice(i, 1);
        }
      }
    }

    // Update particles & floating texts
    for (let i = field.particles.length - 1; i >= 0; i--) {
      const pt = field.particles[i];
      pt.life -= dt;
      pt.vy += pt.gravity * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      if (pt.life <= 0) field.particles.splice(i, 1);
    }

    for (let i = field.floatingTexts.length - 1; i >= 0; i--) {
      const ft = field.floatingTexts[i];
      ft.life -= dt;
      ft.y -= 26 * dt;
      if (ft.life <= 0) field.floatingTexts.splice(i, 1);
    }

    // Run AI Agents
    if (global.OilAgents && typeof global.OilAgents.tickFieldAgents === 'function') {
      global.OilAgents.tickFieldAgents(gameState, field, simDt, {
        onAgentLog: callbacks.onAgentLog,
        triggerAgentScan: function (x, y, cost) {
          return performSeismicScan(x, y, cost);
        },
        dispatchTanker: dispatchTanker,
        setAutoRefine: function (val) {
          field.autoRefine = !!val;
        },
        repairLeak: repairLeakById,
        getFieldHudData: getFieldHudData
      });
    }

    // Season completion check
    if (field.day >= field.maxDays) {
      finishSeason();
    }
  }

  function finishSeason() {
    if (!field || field.ended) return;
    field.ended = true;

    // Liquidate remaining stored oil at current best market rate
    const bestPrice = Math.max(gameState.market.eastPrice || 28, gameState.market.westPrice || 31);
    const refMult = gameState.market.refinedMult || 1.85;
    const leftoverValue = Math.round(field.storedCrude * bestPrice + field.storedRefined * bestPrice * refMult);
    const leftoverBarrels = Math.round(field.storedCrude + field.storedRefined);

    if (leftoverValue > 0) {
      gameState.cash += leftoverValue;
      gameState.totalRevenue = (gameState.totalRevenue || 0) + leftoverValue;
      field.revenue += leftoverValue;
      field.soldBarrels += leftoverBarrels;
      updateContractsProgress(leftoverBarrels);
      field.storedCrude = 0;
      field.storedRefined = 0;
    }

    const grossRevenue = Math.round(field.revenue);
    const expenses = Math.round(field.expenses);
    const rawProfit = grossRevenue - expenses;

    const ecoScore = gameState.values ? gameState.values.ecoScore : 75;
    const rep = gameState.values ? gameState.values.reputation : 70;
    const taxDiscountPct = Math.round((ecoScore / 100) * 15); // up to 15% discount
    const effectiveTaxRate = Math.max(5, 22 - taxDiscountPct);
    const taxPaid = rawProfit > 0 ? Math.round(rawProfit * (effectiveTaxRate / 100)) : 0;

    const ecoBonus = ecoScore >= 65 ? Math.round((ecoScore - 60) * 28 + rep * 6) : 0;
    const allDepleted = field.reservoirs.length > 0 && field.reservoirs.every(r => r.amount <= 1);
    const depletionBonus = allDepleted ? 1000 : 0;
    const daysLeft = Math.max(0, Math.floor(field.maxDays - field.day));
    const earlyBonus = (allDepleted && daysLeft >= 10) ? Math.min(1000, daysLeft * 12) : 0;

    gameState.cash = Math.max(0, Math.round(gameState.cash - taxPaid + ecoBonus + depletionBonus + earlyBonus));
    gameState.totalRevenue = (gameState.totalRevenue || 0) + ecoBonus + depletionBonus + earlyBonus;
    gameState.totalExpenses = (gameState.totalExpenses || 0) + taxPaid;

    if (gameState.values) {
      const extracted = Math.max(1, field.extractedBarrels);
      const eff = clamp(Math.round(((extracted - field.spillsCount * 14) / extracted) * 100), 25, 100);
      gameState.values.efficiency = eff;
    }

    const summary = {
      season: gameState.season || 1,
      parcelId: currentParcel ? currentParcel.id : '',
      parcelNameKey: currentParcel ? currentParcel.nameKey : '',
      extractedBarrels: Math.round(field.extractedBarrels),
      refinedBarrels: Math.round(field.refinedBarrels),
      barrelsExtracted: Math.round(field.extractedBarrels),
      barrelsRefined: Math.round(field.refinedBarrels),
      soldBarrels: Math.round(field.soldBarrels),
      grossRevenue: grossRevenue,
      expenses: expenses,
      taxPaid: taxPaid,
      taxDiscountPct: taxDiscountPct,
      ecoBonus: ecoBonus,
      depletionBonus: depletionBonus,
      earlyBonus: earlyBonus,
      netProfit: rawProfit - taxPaid + ecoBonus + depletionBonus + earlyBonus,
      spillsCount: field.spillsCount,
      endingCash: gameState.cash,
      rivalsSimulated: false
    };

    if (global.OilAgents && typeof global.OilAgents.simulateRivalsSeason === 'function') {
      global.OilAgents.simulateRivalsSeason(gameState, summary);
      summary.rivalsSimulated = true;
    }

    gameState.lastSeasonReport = summary;
    const onEnd = callbacks && callbacks.onSeasonEnd;
    stopField();
    if (typeof onEnd === 'function') {
      onEnd(summary);
    }
  }

  // ======================== RENDERING ========================

  function drawCloud(cx, cy, scale) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.arc(18, -4, 22, 0, Math.PI * 2);
    ctx.arc(38, 2, 16, 0, Math.PI * 2);
    ctx.arc(-16, 4, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawOrganicBlob(cx, cy, radius, offsets, unit) {
    const n = offsets.length;
    ctx.beginPath();
    for (let i = 0; i <= n; i++) {
      const idx = i % n;
      const angle = (idx / n) * Math.PI * 2;
      const r = radius * offsets[idx] * unit;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r * 0.82;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawStation(x, y, label, accentColor, unit) {
    ctx.save();
    ctx.translate(x, y);
    const s = unit;
    // Wooden platform
    ctx.fillStyle = '#5c3b23';
    ctx.strokeStyle = '#24160d';
    ctx.lineWidth = 1.6 * s;
    ctx.fillRect(-28 * s, -6 * s, 56 * s, 7 * s);
    ctx.strokeRect(-28 * s, -6 * s, 56 * s, 7 * s);
    // Brick & plaster depot house
    ctx.fillStyle = '#e6d3ac';
    ctx.fillRect(-22 * s, -32 * s, 44 * s, 26 * s);
    ctx.strokeRect(-22 * s, -32 * s, 44 * s, 26 * s);
    // Pitched painted roof / awning
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(-26 * s, -32 * s);
    ctx.lineTo(0, -44 * s);
    ctx.lineTo(26 * s, -32 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wooden loading door
    ctx.fillStyle = '#4a2e1a';
    ctx.fillRect(-8 * s, -22 * s, 16 * s, 16 * s);
    ctx.strokeRect(-8 * s, -22 * s, 16 * s, 16 * s);
    // Pennant flagpole
    ctx.beginPath();
    ctx.moveTo(18 * s, -36 * s);
    ctx.lineTo(18 * s, -54 * s);
    ctx.stroke();
    const wave = Math.sin(performance.now() * 0.006) * 2.2 * s;
    ctx.fillStyle = accentColor;
    ctx.beginPath();
    ctx.moveTo(18 * s, -54 * s);
    ctx.lineTo(30 * s, -50 * s + wave);
    ctx.lineTo(18 * s, -46 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wooden sign plaque
    ctx.fillStyle = '#2d1c11';
    ctx.fillRect(-40 * s, -70 * s, 80 * s, 14 * s);
    ctx.strokeStyle = '#c88b32';
    ctx.lineWidth = 1.2 * s;
    ctx.strokeRect(-40 * s, -70 * s, 80 * s, 14 * s);
    ctx.fillStyle = '#faf0d7';
    ctx.font = 'bold ' + Math.max(8, Math.round(9 * s)) + 'px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText(label, 0, -60 * s);
    ctx.restore();
  }

  function drawRig(rig, unit) {
    const px = toCanvasX(rig.x);
    const py = toCanvasY(rig.y);
    const s = unit;

    ctx.save();
    ctx.translate(px, py);

    // Timber base planks
    ctx.fillStyle = '#5a3820';
    ctx.strokeStyle = '#24160d';
    ctx.lineWidth = 1.5 * s;
    ctx.fillRect(-20 * s, -6 * s, 40 * s, 7 * s);
    ctx.strokeRect(-20 * s, -6 * s, 40 * s, 7 * s);

    // Wooden A-Frame Derrick Tower with cross-bracing
    ctx.strokeStyle = '#24160d';
    ctx.lineWidth = 4.2 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-14 * s, -6 * s);
    ctx.lineTo(-4 * s, -48 * s);
    ctx.lineTo(4 * s, -48 * s);
    ctx.lineTo(14 * s, -6 * s);
    ctx.stroke();

    ctx.strokeStyle = rig.active ? '#b07139' : '#8a592e';
    ctx.lineWidth = 2.6 * s;
    ctx.beginPath();
    ctx.moveTo(-14 * s, -6 * s);
    ctx.lineTo(-4 * s, -48 * s);
    ctx.lineTo(4 * s, -48 * s);
    ctx.lineTo(14 * s, -6 * s);
    // Horizontal girts & X-bracing
    ctx.moveTo(-11 * s, -19 * s); ctx.lineTo(11 * s, -19 * s);
    ctx.moveTo(-8 * s, -32 * s);  ctx.lineTo(8 * s, -32 * s);
    ctx.moveTo(-13 * s, -6 * s);  ctx.lineTo(11 * s, -19 * s);
    ctx.moveTo(13 * s, -6 * s);   ctx.lineTo(-11 * s, -19 * s);
    ctx.moveTo(-11 * s, -19 * s); ctx.lineTo(8 * s, -32 * s);
    ctx.moveTo(11 * s, -19 * s);  ctx.lineTo(-8 * s, -32 * s);
    ctx.stroke();

    // Crown block cap
    ctx.fillStyle = '#3a2315';
    ctx.strokeStyle = '#24160d';
    ctx.lineWidth = 1.4 * s;
    ctx.fillRect(-7 * s, -52 * s, 14 * s, 5 * s);
    ctx.strokeRect(-7 * s, -52 * s, 14 * s, 5 * s);

    // Nodding painted wooden walking beam & cast-iron horsehead
    const tilt = Math.sin(rig.pumpPhase) * 0.28;
    ctx.save();
    ctx.translate(0, -25 * s);
    ctx.rotate(tilt);
    ctx.fillStyle = '#c88b32';
    ctx.strokeStyle = '#24160d';
    ctx.lineWidth = 1.4 * s;
    ctx.fillRect(-18 * s, -3 * s, 36 * s, 6 * s);
    ctx.strokeRect(-18 * s, -3 * s, 36 * s, 6 * s);
    ctx.beginPath();
    ctx.arc(17 * s, 0, 5.8 * s, -Math.PI * 0.5, Math.PI * 0.5);
    ctx.fillStyle = '#2b1e16';
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Spinning flywheel at base
    const wheelAng = rig.pumpPhase;
    ctx.save();
    ctx.translate(-12 * s, -12 * s);
    ctx.rotate(wheelAng);
    ctx.fillStyle = '#4f3829';
    ctx.strokeStyle = '#24160d';
    ctx.lineWidth = 1.4 * s;
    ctx.beginPath();
    ctx.arc(0, 0, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-4 * s, 0); ctx.lineTo(4 * s, 0);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawSilo(silo, unit) {
    const px = toCanvasX(silo.x);
    const py = toCanvasY(silo.y);
    const s = unit;
    const fillRatio = clamp((field.storedCrude + field.storedRefined) / Math.max(1, field.maxStorage), 0, 1);

    ctx.save();
    ctx.translate(px, py);

    // Oak stave barrel body
    ctx.fillStyle = '#7e5028';
    ctx.strokeStyle = '#24160d';
    ctx.lineWidth = 1.6 * s;
    ctx.fillRect(-16 * s, -33 * s, 32 * s, 33 * s);
    // Vertical oak stave lines
    ctx.strokeStyle = 'rgba(36, 22, 13, 0.35)';
    ctx.lineWidth = 1 * s;
    [-8, 0, 8].forEach(ox => {
      ctx.beginPath(); ctx.moveTo(ox * s, -33 * s); ctx.lineTo(ox * s, 0); ctx.stroke();
    });
    // Wrought-iron hoops
    ctx.fillStyle = '#2e221b';
    ctx.fillRect(-16.5 * s, -27 * s, 33 * s, 2.8 * s);
    ctx.fillRect(-16.5 * s, -16 * s, 33 * s, 2.8 * s);
    ctx.fillRect(-16.5 * s, -5 * s, 33 * s, 2.8 * s);

    // Shingled pitched roof
    ctx.fillStyle = '#4f301b';
    ctx.strokeStyle = '#24160d';
    ctx.lineWidth = 1.6 * s;
    ctx.beginPath();
    ctx.moveTo(-20 * s, -33 * s);
    ctx.lineTo(0, -45 * s);
    ctx.lineTo(20 * s, -33 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Brass-framed sight-glass oil level gauge
    ctx.fillStyle = '#1b110b';
    ctx.fillRect(-5 * s, -28 * s, 10 * s, 22 * s);
    const fillH = 20 * s * fillRatio;
    ctx.fillStyle = '#d4922a';
    ctx.fillRect(-3.8 * s, -7 * s - fillH, 7.6 * s, fillH);
    ctx.strokeStyle = '#c88b32';
    ctx.lineWidth = 1.5 * s;
    ctx.strokeRect(-5 * s, -28 * s, 10 * s, 22 * s);

    ctx.strokeStyle = '#24160d';
    ctx.lineWidth = 1.6 * s;
    ctx.strokeRect(-16 * s, -33 * s, 32 * s, 33 * s);
    ctx.restore();
  }

  function drawRefinery(ref, unit) {
    const px = toCanvasX(ref.x);
    const py = toCanvasY(ref.y);
    const s = unit;
    const running = field.autoRefine && field.storedCrude > 0.2;

    ctx.save();
    ctx.translate(px, py);

    // Red-brick smokehouse body
    ctx.fillStyle = '#8f3f2c';
    ctx.strokeStyle = '#24160d';
    ctx.lineWidth = 1.6 * s;
    ctx.fillRect(-25 * s, -28 * s, 35 * s, 28 * s);
    ctx.strokeRect(-25 * s, -28 * s, 35 * s, 28 * s);
    // Slate gable roof
    ctx.fillStyle = '#3b2618';
    ctx.fillRect(-28 * s, -32 * s, 41 * s, 5 * s);
    ctx.strokeRect(-28 * s, -32 * s, 41 * s, 5 * s);

    // Riveted copper distillation vat
    ctx.fillStyle = '#b06d35';
    ctx.fillRect(-22 * s, -41 * s, 14 * s, 9 * s);
    ctx.strokeRect(-22 * s, -41 * s, 14 * s, 9 * s);

    // Tall brick chimney stack
    ctx.fillStyle = '#6d3123';
    ctx.fillRect(10 * s, -48 * s, 10 * s, 48 * s);
    ctx.strokeRect(10 * s, -48 * s, 10 * s, 48 * s);
    ctx.fillStyle = '#2c1911';
    ctx.fillRect(8 * s, -51 * s, 14 * s, 4 * s);

    // Arched glowing firebox window
    ctx.fillStyle = running ? '#f09432' : '#3a261a';
    ctx.beginPath();
    ctx.arc(-8 * s, -11 * s, 6.5 * s, Math.PI, 0);
    ctx.lineTo(-1.5 * s, -4 * s);
    ctx.lineTo(-14.5 * s, -4 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Animated smoke puffs when refining
    if (running) {
      const tNow = performance.now() * 0.0025;
      for (let i = 0; i < 3; i++) {
        const phase = (tNow + i * 0.33) % 1;
        ctx.fillStyle = 'rgba(245, 232, 204,' + (0.48 * (1 - phase)).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc((15 + phase * 14) * s, (-55 - phase * 24) * s, (4 + phase * 6) * s, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawTanker(trk, unit) {
    const px = toCanvasX(trk.x);
    const py = toCanvasY(SURFACE_Y - 4);
    const s = unit;
    const dir = (trk.phase === 'outbound' ? (trk.targetX >= trk.x ? 1 : -1) : (trk.homeX >= trk.x ? 1 : -1));
    const isRefined = trk.barrelsRefined > trk.barrelsCrude;

    ctx.save();
    ctx.translate(px, py);
    ctx.scale(dir, 1);

    // Wooden wagon bed
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(-18 * s, -9 * s, 22 * s, 4 * s);

    // Oil barrel tank on wagon
    ctx.fillStyle = trk.phase === 'outbound' ? (isRefined ? '#3a8f9e' : '#261a12') : '#8b6a4b';
    ctx.beginPath();
    ctx.roundRect ? ctx.roundRect(-16 * s, -17 * s, 18 * s, 9 * s, 3 * s) : ctx.fillRect(-16 * s, -17 * s, 18 * s, 9 * s);
    ctx.fill();
    ctx.strokeStyle = '#d9922b';
    ctx.lineWidth = 1.2 * s;
    ctx.strokeRect(-12 * s, -17 * s, 3 * s, 9 * s);
    ctx.strokeRect(-5 * s, -17 * s, 3 * s, 9 * s);

    // Harness & Horse silhouette
    ctx.strokeStyle = '#3b2414';
    ctx.lineWidth = 1.5 * s;
    ctx.beginPath();
    ctx.moveTo(4 * s, -8 * s);
    ctx.lineTo(12 * s, -9 * s);
    ctx.stroke();

    // Horse body + neck + head
    ctx.fillStyle = '#6f4226';
    ctx.fillRect(10 * s, -12 * s, 10 * s, 5 * s);
    ctx.fillRect(17 * s, -17 * s, 3.5 * s, 6 * s);
    ctx.fillRect(18 * s, -18 * s, 5 * s, 3 * s);
    // Horse legs
    const trot = Math.sin(performance.now() * 0.02 + trk.x) * 1.8 * s;
    ctx.fillRect(11 * s + trot * 0.4, -7 * s, 2 * s, 6 * s);
    ctx.fillRect(17 * s - trot * 0.4, -7 * s, 2 * s, 6 * s);

    // Spoked wooden wheels
    ctx.strokeStyle = '#3b2414';
    ctx.fillStyle = '#8b5a2b';
    ctx.lineWidth = 1.6 * s;
    [-13 * s, 0].forEach(wx => {
      ctx.beginPath();
      ctx.arc(wx, -3.5 * s, 3.8 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    });

    ctx.restore();
  }

  function rebuildBackgroundCache() {
    if (!field || cssW <= 0 || cssH <= 0) return;
    if (!bgCacheCanvas) {
      bgCacheCanvas = document.createElement('canvas');
    }
    bgCacheCanvas.width = Math.round(cssW * dpr);
    bgCacheCanvas.height = Math.round(cssH * dpr);
    const bctx = bgCacheCanvas.getContext('2d');
    if (!bctx) return;

    bctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const palette = BIOMES[field.biome] || BIOMES.desert;
    const unit = getUnitScale();
    const surfY = toCanvasY(SURFACE_Y);

    // 1. Sky Gradient
    const skyGrad = bctx.createLinearGradient(0, 0, 0, surfY);
    skyGrad.addColorStop(0, palette.skyTop);
    skyGrad.addColorStop(0.6, palette.skyMid);
    skyGrad.addColorStop(1, palette.skyBot);
    bctx.fillStyle = skyGrad;
    bctx.fillRect(0, 0, cssW, surfY);

    // Sun / Glow
    const sunX = cssW * 0.78;
    const sunY = surfY * 0.34;
    const sunGlow = bctx.createRadialGradient(sunX, sunY, 4 * unit, sunX, sunY, 55 * unit);
    sunGlow.addColorStop(0, palette.sunColor);
    sunGlow.addColorStop(1, 'rgba(255,255,255,0)');
    bctx.fillStyle = sunGlow;
    bctx.beginPath();
    bctx.arc(sunX, sunY, 55 * unit, 0, Math.PI * 2);
    bctx.fill();

    // Distant biome hills
    bctx.fillStyle = palette.hillBack;
    bctx.beginPath();
    bctx.moveTo(0, surfY);
    for (let x = 0; x <= cssW; x += 24) {
      const wave = Math.sin(x * 0.012 + 1) * 16 * unit + Math.cos(x * 0.025) * 8 * unit;
      bctx.lineTo(x, surfY - 18 * unit + wave);
    }
    bctx.lineTo(cssW, surfY);
    bctx.closePath();
    bctx.fill();

    bctx.fillStyle = palette.hillFront;
    bctx.beginPath();
    bctx.moveTo(0, surfY);
    for (let x = 0; x <= cssW; x += 20) {
      const wave = Math.sin(x * 0.018 + 3) * 10 * unit;
      bctx.lineTo(x, surfY - 8 * unit + wave);
    }
    bctx.lineTo(cssW, surfY);
    bctx.closePath();
    bctx.fill();

    // 2. Underground Strata Layers
    const ugH = cssH - surfY;
    const layerH = ugH / 4;
    for (let i = 0; i < 4; i++) {
      bctx.fillStyle = palette.strata[i];
      bctx.fillRect(0, surfY + i * layerH, cssW, layerH + 2);

      if (i > 0) {
        bctx.strokeStyle = 'rgba(0,0,0,0.22)';
        bctx.lineWidth = 2;
        bctx.beginPath();
        for (let x = 0; x <= cssW; x += 30) {
          const yOff = Math.sin(x * 0.02 + i * 2) * 4;
          if (x === 0) bctx.moveTo(x, surfY + i * layerH + yOff);
          else bctx.lineTo(x, surfY + i * layerH + yOff);
        }
        bctx.stroke();
      }
    }

    bgCacheDirty = false;
  }

  function render() {
    if (!ctx || !field) return;

    if (bgCacheDirty || !bgCacheCanvas) {
      rebuildBackgroundCache();
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.direction = 'ltr';
    ctx.clearRect(0, 0, cssW, cssH);

    if (bgCacheCanvas) {
      ctx.drawImage(bgCacheCanvas, 0, 0, cssW, cssH);
    }

    const palette = BIOMES[field.biome] || BIOMES.desert;
    const unit = getUnitScale();
    const surfY = toCanvasY(SURFACE_Y);
    const now = performance.now();

    // Clouds (dynamic)
    field.clouds.forEach(c => {
      drawCloud(toCanvasX(c.x), toCanvasY(c.y), c.scale * unit);
    });

    // Geological speckles
    field.speckles.forEach(sp => {
      ctx.fillStyle = sp.light
        ? 'rgba(255,255,255,' + sp.alpha + ')'
        : 'rgba(0,0,0,' + (sp.alpha * 1.4) + ')';
      ctx.beginPath();
      ctx.arc(toCanvasX(sp.x), toCanvasY(sp.y), sp.r * unit, 0, Math.PI * 2);
      ctx.fill();
    });

    // Dirt Main Roadbed with Wooden Fence
    ctx.fillStyle = '#754e2b';
    ctx.fillRect(0, surfY - 8 * unit, cssW, 12 * unit);
    ctx.fillStyle = '#52341b';
    ctx.fillRect(0, surfY - 8 * unit, cssW, 2 * unit);
    ctx.strokeStyle = 'rgba(242, 211, 162, 0.35)';
    ctx.setLineDash([14 * unit, 12 * unit]);
    ctx.lineWidth = 1.4 * unit;
    ctx.beginPath();
    ctx.moveTo(0, surfY - 2 * unit);
    ctx.lineTo(cssW, surfY - 2 * unit);
    ctx.stroke();
    ctx.setLineDash([]);

    // 3. Underground Elements (Faceted Rocks, Gas Pockets, Tar Oil Pools, Cut Diamonds)
    field.rocks.forEach(rk => {
      const px = toCanvasX(rk.x);
      const py = toCanvasY(rk.y);
      ctx.save();
      ctx.globalAlpha = rk.revealed ? 0.96 : 0.25;
      drawOrganicBlob(px, py, rk.radius, rk.offsets, unit);
      ctx.fillStyle = '#6c5a49';
      ctx.fill();
      ctx.strokeStyle = '#24160d';
      ctx.lineWidth = 1.8 * unit;
      ctx.stroke();
      // Top bevel highlight
      drawOrganicBlob(px - 2 * unit, py - 2.5 * unit, rk.radius * 0.56, rk.offsets, unit);
      ctx.fillStyle = 'rgba(222, 200, 172, 0.28)';
      ctx.fill();
      ctx.restore();
    });

    field.gasPockets.forEach(gas => {
      if (!gas.revealed || gas.amount <= 0) return;
      const px = toCanvasX(gas.x);
      const py = toCanvasY(gas.y);
      const scale = clamp(0.45 + 0.55 * (gas.amount / gas.initialAmount), 0.35, 1);
      ctx.save();
      drawOrganicBlob(px, py, gas.radius * scale, gas.offsets, unit);
      ctx.fillStyle = 'rgba(58, 143, 158, 0.58)';
      ctx.fill();
      ctx.strokeStyle = '#1b4750';
      ctx.lineWidth = 2 * unit;
      ctx.stroke();

      ctx.fillStyle = '#e7f8fa';
      ctx.font = 'bold ' + Math.max(9, Math.round(9 * unit)) + 'px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText('GAS', px, py + 3 * unit);
      ctx.restore();
    });

    field.reservoirs.forEach(res => {
      if (!res.revealed || res.amount <= 0) return;
      const px = toCanvasX(res.x);
      const py = toCanvasY(res.y);
      const ratio = clamp(res.amount / res.initialAmount, 0.15, 1);
      const curRad = res.radius * (0.45 + 0.55 * ratio);

      ctx.save();
      // Amber rim aura
      drawOrganicBlob(px, py, curRad + 3.5, res.offsets, unit);
      ctx.fillStyle = 'rgba(200, 139, 50, 0.32)';
      ctx.fill();

      // Rich tar-black oil pool
      drawOrganicBlob(px, py, curRad, res.offsets, unit);
      ctx.fillStyle = '#17110d';
      ctx.fill();
      ctx.strokeStyle = res.connected ? '#edb453' : '#8e5d19';
      ctx.lineWidth = 2.2 * unit;
      ctx.stroke();

      // Glossy crude highlight crescent
      ctx.fillStyle = 'rgba(235, 180, 90, 0.18)';
      ctx.beginPath();
      ctx.ellipse(px - curRad * 0.25 * unit, py - curRad * 0.28 * unit, curRad * 0.36 * unit, curRad * 0.18 * unit, -0.35, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#f7e1ad';
      ctx.font = 'bold ' + Math.max(9, Math.round(10 * unit)) + 'px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(Math.round(res.amount) + ' bbl', px, py + 3.5 * unit);
      ctx.restore();
    });

    field.gems.forEach(gm => {
      if (!gm.revealed || gm.collected) return;
      const px = toCanvasX(gm.x);
      const py = toCanvasY(gm.y);
      const s = unit * (1 + 0.06 * Math.sin(now * 0.006));
      ctx.save();
      ctx.translate(px, py);
      ctx.fillStyle = '#89d4e0';
      ctx.beginPath();
      ctx.moveTo(0, -11 * s);
      ctx.lineTo(10 * s, 0);
      ctx.lineTo(0, 11 * s);
      ctx.lineTo(-10 * s, 0);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#24160d';
      ctx.lineWidth = 1.6 * s;
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-5 * s, 0); ctx.lineTo(0, -6 * s); ctx.lineTo(5 * s, 0);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2 * s;
      ctx.stroke();
      ctx.restore();
    });

    // 4. Iron Pipes & Brass Rotating Pressure Valves
    const nodeMap = {};
    field.nodes.forEach(n => { nodeMap[n.id] = n; });

    field.pipes.forEach(p => {
      const n1 = nodeMap[p.fromId];
      const n2 = nodeMap[p.toId];
      if (!n1 || !n2) return;
      const x1 = toCanvasX(n1.x);
      const y1 = toCanvasY(n1.y);
      const x2 = x1 + (toCanvasX(n2.x) - x1) * p.progress;
      const y2 = y1 + (toCanvasY(n2.y) - y1) * p.progress;

      // Dark iron outer casing
      ctx.strokeStyle = '#1b120c';
      ctx.lineWidth = 8 * unit;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Inner cast-iron pipe
      ctx.strokeStyle = p.pumping ? '#9c661c' : '#574232';
      ctx.lineWidth = 3.8 * unit;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      // Animated crude oil flow beads
      if (p.pumping) {
        ctx.save();
        ctx.strokeStyle = '#f4be5e';
        ctx.lineWidth = 2.4 * unit;
        ctx.setLineDash([5 * unit, 11 * unit]);
        ctx.lineDashOffset = (now * 0.036) % 32;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.restore();
      }
    });

    // Pipe Joint Handles & Rotating Brass Pressure Valves
    field.nodes.forEach(n => {
      if (n.y <= SURFACE_Y + 6) return;
      const px = toCanvasX(n.x);
      const py = toCanvasY(n.y);
      const isSelected = selectedPipeNode && selectedPipeNode.id === n.id && field.tool === 'pipe';

      if (isSelected) {
        ctx.strokeStyle = '#f4be5e';
        ctx.lineWidth = 2.2 * unit;
        ctx.beginPath();
        ctx.arc(px, py, 10 * unit, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = n.valveClosed ? '#a9442f' : (n.isRoot ? '#c88b32' : '#d49a3a');
      ctx.beginPath();
      ctx.arc(px, py, 5.5 * unit, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#24160d';
      ctx.lineWidth = 1.6 * unit;
      ctx.stroke();
      // Valve crossbar
      ctx.strokeStyle = n.valveClosed ? '#faf0d7' : '#24160d';
      ctx.lineWidth = 1.3 * unit;
      ctx.beginPath();
      if (n.valveClosed) {
        ctx.moveTo(px - 3 * unit, py - 3 * unit); ctx.lineTo(px + 3 * unit, py + 3 * unit);
        ctx.moveTo(px + 3 * unit, py - 3 * unit); ctx.lineTo(px - 3 * unit, py + 3 * unit);
      } else {
        ctx.moveTo(px - 3.5 * unit, py); ctx.lineTo(px + 3.5 * unit, py);
      }
      ctx.stroke();
    });

    // Live Pipe Drag Preview + Parchment $Cost Badge (zero emoji)
    if (dragPipe && dragPipe.moved) {
      const x1 = toCanvasX(dragPipe.fromNode.x);
      const y1 = toCanvasY(dragPipe.fromNode.y);
      const x2 = toCanvasX(dragPipe.curX);
      const y2 = toCanvasY(dragPipe.curY);
      const info = computePipeCost(dragPipe.fromNode.x, dragPipe.fromNode.y, dragPipe.curX, dragPipe.curY);
      const canAfford = gameState.cash >= info.cost;

      ctx.save();
      ctx.strokeStyle = canAfford ? '#f4be5e' : '#c44536';
      ctx.lineWidth = 3 * unit;
      ctx.setLineDash([7 * unit, 6 * unit]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      const badgeText = '$' + info.cost + (info.hitRocks.length ? ' [ROCK]' : '');
      const bw = info.hitRocks.length ? 86 * unit : 54 * unit;
      ctx.fillStyle = canAfford ? '#2a1a10' : '#5e1e15';
      ctx.fillRect(x2 + 8 * unit, y2 - 22 * unit, bw, 20 * unit);
      ctx.strokeStyle = canAfford ? '#c88b32' : '#d96c52';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(x2 + 8 * unit, y2 - 22 * unit, bw, 20 * unit);
      ctx.fillStyle = '#faf0d7';
      ctx.font = 'bold ' + Math.max(10, Math.round(11 * unit)) + 'px Georgia, serif';
      ctx.textAlign = 'left';
      ctx.fillText(badgeText, x2 + 13 * unit, y2 - 8 * unit);
      ctx.restore();
    }

    // 5. Surface Brick Depots & Timber Buildings
    drawStation(toCanvasX(42), surfY, t('west_market'), '#a9442f', unit);
    drawStation(toCanvasX(LOGICAL_W - 42), surfY, t('east_market'), '#2b7380', unit);

    field.silos.forEach(s => drawSilo(s, unit));
    field.refineries.forEach(r => drawRefinery(r, unit));
    field.rigs.forEach(r => drawRig(r, unit));
    field.tankers.forEach(trk => drawTanker(trk, unit));

    // 6. Scout Pin Markers (hand-inked brass flag)
    field.scoutMarkers.forEach(m => {
      const px = toCanvasX(m.x);
      const py = toCanvasY(m.y);
      const pulse = 10 + Math.sin(now * 0.008) * 3;
      ctx.save();
      ctx.globalAlpha = clamp(m.timer / 4, 0.3, 1);
      ctx.strokeStyle = '#edb453';
      ctx.lineWidth = 2 * unit;
      ctx.beginPath();
      ctx.arc(px, py, pulse * unit, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#2a1a10';
      ctx.fillRect(px - 22 * unit, py - 42 * unit, 44 * unit, 15 * unit);
      ctx.strokeStyle = '#c88b32';
      ctx.lineWidth = 1;
      ctx.strokeRect(px - 22 * unit, py - 42 * unit, 44 * unit, 15 * unit);
      ctx.fillStyle = '#f7e1ad';
      ctx.font = 'bold ' + Math.max(9, Math.round(9.5 * unit)) + 'px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillText(m.depthM + 'm', px, py - 31 * unit);
      ctx.restore();
    });

    // 7. Seismic / Dowser Sonar Rings
    field.sonarWaves.forEach(w => {
      const px = toCanvasX(w.x);
      const py = toCanvasY(w.y);
      ctx.save();
      ctx.strokeStyle = 'rgba(237, 180, 83, ' + w.alpha + ')';
      ctx.lineWidth = 2.8 * unit;
      ctx.beginPath();
      ctx.arc(px, py, w.radius * unit, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    });

    // 8. Pipe Leaks (Vector hazard diamond — zero emoji)
    field.leaks.forEach(lk => {
      const px = toCanvasX(lk.x);
      const py = toCanvasY(lk.y);
      const pulse = 12 + Math.sin(now * 0.015) * 3.5;
      ctx.save();
      ctx.strokeStyle = '#c44536';
      ctx.lineWidth = 2.4 * unit;
      ctx.beginPath();
      ctx.arc(px, py, pulse * unit, 0, Math.PI * 2);
      ctx.stroke();

      // Red warning diamond
      ctx.fillStyle = '#c44536';
      ctx.beginPath();
      ctx.moveTo(px, py - 24 * unit);
      ctx.lineTo(px + 9 * unit, py - 15 * unit);
      ctx.lineTo(px, py - 6 * unit);
      ctx.lineTo(px - 9 * unit, py - 15 * unit);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#faf0d7';
      ctx.lineWidth = 1.4 * unit;
      ctx.stroke();
      ctx.fillStyle = '#faf0d7';
      ctx.font = 'bold ' + Math.max(9, Math.round(10 * unit)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('!', px, py - 11.5 * unit);
      ctx.restore();
    });

    // 8b. Turmoil Tunnels, Moles, Dowsers & Survey Flags
    if (field.tunnels && field.tunnels.length) {
      ctx.save();
      ctx.strokeStyle = 'rgba(18, 11, 6, 0.72)';
      ctx.lineWidth = 9 * unit;
      ctx.lineCap = 'round';
      ctx.beginPath();
      field.tunnels.forEach(tn => {
        ctx.moveTo(toCanvasX(tn.x1), toCanvasY(tn.y1));
        ctx.lineTo(toCanvasX(tn.x2), toCanvasY(tn.y2));
      });
      ctx.stroke();
      ctx.restore();
    }

    if (field.moles && field.moles.length) {
      field.moles.forEach(m => {
        const mx = toCanvasX(m.x);
        const my = toCanvasY(m.y);
        ctx.save();
        ctx.fillStyle = '#4a3222';
        ctx.beginPath();
        ctx.ellipse(mx, my, 8 * unit, 6 * unit, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#f4be5e';
        ctx.beginPath();
        ctx.arc(mx + Math.sign(m.vx || 1) * 4 * unit, my - 1 * unit, 2 * unit, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });
    }

    if (field.surveyFlags && field.surveyFlags.length) {
      field.surveyFlags.forEach(fl => {
        const fx = toCanvasX(fl.x);
        const fy = toCanvasY(fl.y);
        ctx.save();
        ctx.strokeStyle = '#e7cba9';
        ctx.lineWidth = 2 * unit;
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx, fy - 24 * unit);
        ctx.stroke();
        ctx.fillStyle = '#d9922b';
        ctx.beginPath();
        ctx.moveTo(fx, fy - 24 * unit);
        ctx.lineTo(fx + 12 * unit, fy - 19 * unit);
        ctx.lineTo(fx, fy - 14 * unit);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      });
    }

    if (field.dowsers && field.dowsers.length) {
      field.dowsers.forEach(dw => {
        const dx = toCanvasX(dw.x);
        const dy = toCanvasY(SURFACE_Y - 2);
        const bob = Math.abs(Math.sin(dw.stepPhase)) * 2 * unit;
        ctx.save();
        // Body
        ctx.fillStyle = '#3a271a';
        ctx.fillRect(dx - 3 * unit, dy - 16 * unit - bob, 6 * unit, 11 * unit);
        // Hat & Head
        ctx.fillStyle = '#f4be5e';
        ctx.beginPath();
        ctx.arc(dx, dy - 19 * unit - bob, 3.5 * unit, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#2a1d14';
        ctx.fillRect(dx - 6 * unit, dy - 22 * unit - bob, 12 * unit, 2 * unit);
        // Dowsing rod
        ctx.strokeStyle = '#d9922b';
        ctx.lineWidth = 1.6 * unit;
        ctx.beginPath();
        ctx.moveTo(dx, dy - 13 * unit - bob);
        ctx.lineTo(dx + dw.dir * 10 * unit, dw.state === 'dowsing' ? dy - 4 * unit : dy - 14 * unit - bob);
        ctx.stroke();
        ctx.restore();
      });
    }

    // 9. Particles & Floating Texts
    field.particles.forEach(pt => {
      ctx.save();
      ctx.globalAlpha = clamp(pt.life / pt.maxLife, 0, 1);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(toCanvasX(pt.x), toCanvasY(pt.y), pt.size * unit, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    });

    field.floatingTexts.forEach(ft => {
      ctx.save();
      ctx.globalAlpha = clamp(ft.life / ft.maxLife, 0, 1);
      ctx.fillStyle = ft.color;
      ctx.font = 'bold ' + Math.max(11, Math.round(13 * unit)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, toCanvasX(ft.x), toCanvasY(ft.y));
      ctx.restore();
    });
  }

  function loop(ts) {
    if (!field || field.ended) return;

    if (document.hidden) {
      lastFrameTime = ts;
      rafId = requestAnimationFrame(loop);
      return;
    }

    if (lastRenderTime && (ts - lastRenderTime) < FRAME_MIN_MS) {
      rafId = requestAnimationFrame(loop);
      return;
    }
    lastRenderTime = ts;

    if (!lastFrameTime) lastFrameTime = ts;
    const dt = Math.min(0.06, Math.max(0.001, (ts - lastFrameTime) / 1000));
    lastFrameTime = ts;

    stepSimulation(dt);
    render();

    hudSyncAccum += dt;
    if (hudSyncAccum >= 0.16) {
      hudSyncAccum = 0;
      if (callbacks && typeof callbacks.onUpdateHud === 'function') {
        callbacks.onUpdateHud(getFieldHudData());
      }
    }

    if (field && !field.ended) {
      rafId = requestAnimationFrame(loop);
    }
  }

  function startField(state, parcel, cbs) {
    stopField();

    gameState = state;
    currentParcel = parcel;
    callbacks = cbs || {};
    field = generateField(state, parcel);
    dragPipe = null;
    selectedPipeNode = null;
    hudSyncAccum = 0;
    lastFrameTime = 0;

    canvas = document.getElementById('field-canvas');
    if (canvas) {
      ctx = canvas.getContext('2d');
      canvas.style.touchAction = 'none';
      resizeCanvas();

      canvas.addEventListener('pointerdown', handlePointerDown);
      canvas.addEventListener('pointermove', handlePointerMove);
      canvas.addEventListener('pointerup', handlePointerUp);
      canvas.addEventListener('pointercancel', handlePointerUp);

      if (typeof ResizeObserver === 'function') {
        resizeObserver = new ResizeObserver(resizeCanvas);
        resizeObserver.observe(canvas.parentElement || canvas);
      }
      window.addEventListener('resize', resizeCanvas);
    }

    if (callbacks && typeof callbacks.onUpdateHud === 'function') {
      callbacks.onUpdateHud(getFieldHudData());
    }

    rafId = requestAnimationFrame(loop);
  }

  function stopField() {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (canvas) {
      canvas.removeEventListener('pointerdown', handlePointerDown);
      canvas.removeEventListener('pointermove', handlePointerMove);
      canvas.removeEventListener('pointerup', handlePointerUp);
      canvas.removeEventListener('pointercancel', handlePointerUp);
    }
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    window.removeEventListener('resize', resizeCanvas);
    dragPipe = null;
    selectedPipeNode = null;
    field = null;
  }

  function setTool(tool) {
    if (!field) return;
    const valid = ['scan', 'dowser', 'mole', 'rig', 'pipe', 'silo', 'refinery', 'repair'];
    if (valid.indexOf(tool) !== -1) {
      field.tool = tool;
      dragPipe = null;
      if (callbacks && typeof callbacks.onUpdateHud === 'function') {
        callbacks.onUpdateHud(getFieldHudData());
      }
    }
  }

  function setSpeed(mult) {
    if (!field) return;
    field.speed = (mult === 2 || mult === 3) ? mult : 1;
    if (callbacks && typeof callbacks.onUpdateHud === 'function') {
      callbacks.onUpdateHud(getFieldHudData());
    }
  }

  function togglePause() {
    if (!field) return false;
    field.paused = !field.paused;
    if (callbacks && typeof callbacks.onUpdateHud === 'function') {
      callbacks.onUpdateHud(getFieldHudData());
    }
    return field.paused;
  }

  function toggleAutoRefine() {
    if (!field) return false;
    field.autoRefine = !field.autoRefine;
    if (callbacks && typeof callbacks.onUpdateHud === 'function') {
      callbacks.onUpdateHud(getFieldHudData());
    }
    return field.autoRefine;
  }

  function endSeasonEarly() {
    if (!field || field.ended) return;
    finishSeason();
  }

  function getFieldHudData() {
    if (!field || !gameState) return null;
    return {
      day: Math.min(field.maxDays, Math.max(1, Math.floor(field.day))),
      maxDays: field.maxDays,
      cash: Math.round(gameState.cash),
      storedCrude: Math.round(field.storedCrude * 10) / 10,
      storedRefined: Math.round(field.storedRefined * 10) / 10,
      maxStorage: field.maxStorage,
      crude: Math.round(field.storedCrude * 10) / 10,
      maxCrude: field.maxStorage,
      refined: Math.round(field.storedRefined * 10) / 10,
      maxRefined: field.maxStorage,
      eastPrice: gameState.market.eastPrice,
      westPrice: gameState.market.westPrice,
      gasPrice: gameState.market.gasPrice,
      refinedMult: gameState.market.refinedMult,
      tool: field.tool,
      activeTool: field.tool,
      speed: field.speed,
      paused: field.paused,
      autoRefine: field.autoRefine,
      rigsCount: field.rigs.length,
      silosCount: field.silos.length,
      refineriesCount: field.refineries.length,
      leaksCount: field.leaks.length,
      activeTankers: field.tankers.length,
      extractedBarrels: Math.round(field.extractedBarrels),
      refinedBarrels: Math.round(field.refinedBarrels),
      soldBarrels: Math.round(field.soldBarrels),
      revenue: Math.round(field.revenue),
      expenses: Math.round(field.expenses),
      ecoScore: Math.round(gameState.values ? gameState.values.ecoScore : 75),
      reputation: Math.round(gameState.values ? gameState.values.reputation : 70),
      workerMorale: Math.round(gameState.values ? gameState.values.workerMorale : 80),
      activeEvent: gameState.market.activeEvent || null
    };
  }

  global.OilEngine = {
    startField: startField,
    stopField: stopField,
    stop: stopField,
    setTool: setTool,
    setSpeed: setSpeed,
    togglePause: togglePause,
    toggleAutoRefine: toggleAutoRefine,
    dispatchTanker: dispatchTanker,
    sellOil: dispatchTanker,
    endSeasonEarly: endSeasonEarly,
    endSeason: endSeasonEarly,
    resize: resizeCanvas,
    getFieldHudData: getFieldHudData
  };
})(window);
