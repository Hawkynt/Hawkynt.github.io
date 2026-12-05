/* The Voidlance title screen, laid out vertically like the game itself: the logo, a tagline and the mode menu
   (Continue, Campaign, Endless, Daily, Boss Rush, Hangar, Tech Tree, How to Play) as slanted slats down the left;
   on the right the pilot's ship climbs through enemy formations dropping in from the top and shoots them down;
   the pilot record runs along the top edge and the highlighted mode is briefed in one card at the bottom right. */
;(function() {
  'use strict';

  const SZ = window.SZ || (window.SZ = {});
  const NS = SZ.SpaceCombat || (SZ.SpaceCombat = {});
  const G = NS.state;
  const { UI } = NS.constants;
  const { MODES, MISSIONS } = NS.campaign;
  const K = NS.artKit;
  const kit = NS.kit;
  const W = NS.widgets;
  const scr = NS.screens;
  const rules = NS.rules;
  const { ctx } = NS.view;

  /* the title's palette follows the logo: void violet, magenta rim, white-hot amber */
  const PAL = { void: 'rgba(14,6,32,0.92)', voidHi: 'rgba(48,18,84,0.96)', rim: '#ff3caa', hot: '#ffb347', lilac: '#c9b8ff', dim: '#8f84b8' };
  const SLANT = 14;
  const SCENE = { x0: 640, x1: 1220, top: -60, bottom: 780 };

  const DESC = {
    campaign: 'Five sectors from the Kepler belt to the Void Citadel. Six missions each - survival, assaults, escorts, defenses, salvage - and a boss at the end. Up to three stars per mission.',
    endless: 'Wave after wave, harder every time, a boss on every fifth wave and a new sector every five. How long can you last?',
    daily: 'Today\'s seeded gauntlet: four missions and a boss under one mutator, the same for every pilot. One score per day.',
    bossRush: 'All five bosses back to back. Your hull carries over between fights, half repaired.',
    hangar: 'Buy new ships, each with its own special ability, and choose your primary and secondary weapons.',
    tree: 'Spend scrap on permanent upgrades across five branches: Weapons, Defense, Engines, Systems and Style.',
    help: 'Controls, every enemy and hazard, power-ups and how progression works.',
    continue: 'Pick up the mission you left: the clock, the objectives, the boss, your ship, score and kills are all where they were.',
  };

  /* ---------- the scene: a ship climbing through formations ---------- */
  const scene = { foes: [], bolts: [], shots: [], nextWave: 0.6, fireT: 0, x: 930, last: -1, wave: 0 };

  function spawnWave() {
    const n = 5, cx = SCENE.x0 + 120 + ((scene.wave * 173) % (SCENE.x1 - SCENE.x0 - 240));
    const type = ['fighter', 'interceptor', 'fighter', 'bomber'][scene.wave % 4];
    for (let i = 0; i < n; ++i) {
      const k = i - (n - 1) / 2;
      scene.foes.push({ x: cx + k * 58, y: SCENE.top - Math.abs(k) * 46, hp: type === 'bomber' ? 4 : 2, type: type, sway: scene.wave + i, flash: 0, fireT: 1 + i * 0.4 });
    }
    ++scene.wave;
  }

  function stepScene(dt, ship, colors) {
    if (scene.last < 0 || dt > 0.25) dt = 1 / 60;
    scene.nextWave -= dt;
    if (scene.nextWave <= 0) { spawnWave(); scene.nextWave = 3.6; }
    /* the ship drifts under the lowest live foe */
    let target = null;
    for (const f of scene.foes) if (f.y > 40 && f.y < 520 && (!target || f.y > target.y)) target = f;
    const want = target ? target.x : 930 + Math.sin(G.time * 0.7) * 120;
    scene.x += Math.max(-260 * dt, Math.min(260 * dt, want - scene.x));
    scene.x = Math.max(SCENE.x0 + 40, Math.min(SCENE.x1 - 40, scene.x));
    const sy = 450 + Math.sin(G.time * 1.7) * 10;
    scene.fireT -= dt;
    if (scene.fireT <= 0 && target) {
      scene.fireT = 0.14;
      scene.bolts.push({ x: scene.x - 15, y: sy - 40 }, { x: scene.x + 15, y: sy - 40 });
      NS.fx.muzzle(scene.x, sy - 46, -Math.PI / 2, colors.glow);
    }
    for (const f of scene.foes) {
      f.y += 64 * dt;
      f.x += Math.sin(G.time * 1.3 + f.sway) * 30 * dt;
      f.flash = Math.max(0, f.flash - dt * 6);
      f.fireT -= dt;
      if (f.fireT <= 0 && f.y > 20 && f.y < 380) { f.fireT = 1.6 + (f.sway % 3) * 0.5; scene.shots.push({ x: f.x, y: f.y + 20 }); }
    }
    for (const b of scene.bolts) {
      b.y -= 980 * dt;
      for (const f of scene.foes) {
        if (f.hp > 0 && Math.abs(b.x - f.x) < 30 && Math.abs(b.y - f.y) < 28) {
          b.y = -999; f.flash = 1;
          NS.fx.hitSpark(b.x, f.y + 14, Math.PI / 2, '#ffd27a');
          if (--f.hp <= 0) NS.fx.explode(f.x, f.y, f.type === 'bomber' ? 30 : 22, NS.fx.FIRE, { noDebris: false });
          break;
        }
      }
    }
    for (const s of scene.shots) s.y += 360 * dt;
    scene.foes = scene.foes.filter(f => f.hp > 0 && f.y < SCENE.bottom);
    scene.bolts = scene.bolts.filter(b => b.y > SCENE.top);
    scene.shots = scene.shots.filter(s => s.y < SCENE.bottom);
    return sy;
  }

  function drawScene() {
    const now = G.time;
    const dt = scene.last < 0 ? 0 : now - scene.last;
    scene.last = now;
    const save = G.save;
    const ship = NS.ships.byId(NS.ships.SHIPS, save.ship) || NS.ships.SHIPS[0];
    const skin = NS.ships.SKINS[save.style.skin];
    const colors = (skin && skin.colors) || ship.colors;
    const sy = stepScene(dt, ship, colors);
    const up = -Math.PI / 2;

    ctx.globalCompositeOperation = 'lighter';
    for (const s of scene.shots) K.blitRot(ctx, K.bolt('title-foe', NS.ships.COLORS.red, 14, 4.5), s.x, s.y, Math.PI / 2, 1);
    for (const b of scene.bolts) K.blitRot(ctx, K.bolt('title-ship', NS.ships.COLORS.cyan, 22, 4), b.x, b.y, up, 1);
    ctx.globalCompositeOperation = 'source-over';
    for (const f of scene.foes) {
      K.blitRot(ctx, NS.enemyArt.enemySprite(f.type), f.x, f.y, Math.PI / 2, 1.3);
      if (f.flash > 0) {
        ctx.globalAlpha = f.flash * 0.8;
        K.blitRot(ctx, NS.enemyArt.enemyFlash(f.type), f.x, f.y, Math.PI / 2, 1.3);
        ctx.globalAlpha = 1;
      }
    }
    /* engine plume, then the ship, banking toward where it drifts */
    NS.fx.exhaust(scene.x, sy + 40, (Math.random() - 0.5) * 30, 320, 9, colors.glow, null);
    ctx.globalCompositeOperation = 'lighter';
    K.blit(ctx, K.glow(colors.glow), scene.x, sy + 36, 1.1);
    ctx.globalCompositeOperation = 'source-over';
    NS.fxRender.draw({ x0: -400, y0: -400, x1: 1700, y1: 1100 });
    const bank = Math.max(-1, Math.min(1, Math.sin(G.time * 0.9) * 0.8));
    K.blitRot(ctx, NS.shipArt.shipSprite(ship.id, save.style.skin, colors, bank), scene.x, sy, up, 2.1);
  }

  /* ---------- the left column ---------- */
  function face(px, bold) {
    return NS.logoArt && NS.logoArt.ready ? Math.round(px) + 'px "Russo One"' : kit.font(px, bold ? 'bold' : 'normal');
  }

  function slatPath(x, y, w, h) {
    ctx.beginPath();
    ctx.moveTo(x + SLANT, y); ctx.lineTo(x + w, y); ctx.lineTo(x + w - SLANT, y + h); ctx.lineTo(x, y + h); ctx.closePath();
  }

  function slat(it, x, y, w, h, appear) {
    const hot = W.area(it.id, x, y, w, h, it.action, it.disabled);
    const accent = it.accent || UI.accent;
    const dx = (hot ? 16 : 0) - (1 - appear) * 90;
    ctx.save();
    ctx.globalAlpha = appear * (it.disabled ? 0.45 : 1);
    ctx.translate(dx, 0);
    const fill = ctx.createLinearGradient(x, 0, x + w, 0);
    fill.addColorStop(0, hot ? PAL.voidHi : PAL.void);
    fill.addColorStop(1, hot ? 'rgba(48,18,84,0.55)' : 'rgba(14,6,32,0.35)');
    slatPath(x, y, w, h); ctx.fillStyle = fill; ctx.fill();
    if (hot) {
      const edge = ctx.createLinearGradient(x, 0, x + w, 0);
      edge.addColorStop(0, PAL.rim); edge.addColorStop(1, PAL.hot);
      ctx.strokeStyle = edge; ctx.lineWidth = 2; ctx.stroke();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha *= 0.35 + Math.sin(G.time * 5) * 0.1;
      ctx.fillStyle = edge; ctx.fillRect(x + 6, y + h + 3, w - 30, 2);
      ctx.globalAlpha = appear;
      ctx.globalCompositeOperation = 'source-over';
    }
    /* the mode's colour as a slanted bar on the left */
    ctx.beginPath();
    ctx.moveTo(x + SLANT, y); ctx.lineTo(x + SLANT + 7, y); ctx.lineTo(x + 7, y + h); ctx.lineTo(x, y + h); ctx.closePath();
    ctx.fillStyle = hot ? PAL.hot : accent; ctx.fill();
    kit.icon(it.icon, x + 40, y + h / 2, Math.min(20, h * 0.44), hot ? PAL.hot : accent);
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = face(hot ? 20 : 19, true); ctx.fillStyle = hot ? '#ffffff' : UI.text;
    ctx.fillText(it.label, x + 64, y + h / 2 - (it.sub ? 8 : 0));
    if (it.sub) kit.fitText(it.sub, x + 64, y + h / 2 + 12, w - 110, 12, { color: hot ? PAL.lilac : PAL.dim });
    if (it.disabled) kit.lock(x + w - 40, y + h / 2, 9);
    else if (hot) {
      ctx.font = face(22, true); ctx.fillStyle = PAL.hot; ctx.textAlign = 'right';
      ctx.fillText('»', x + w - 24 + Math.sin(G.time * 8) * 3, y + h / 2);
    }
    ctx.restore();
    return hot;
  }

  function draw() {
    const save = G.save;
    const v = NS.view.visible();
    /* the void deepens behind the left column so the menu reads over any sector */
    const side = ctx.createLinearGradient(v.x0, 0, 700, 0);
    side.addColorStop(0, 'rgba(8,3,20,0.88)'); side.addColorStop(0.55, 'rgba(8,3,20,0.6)'); side.addColorStop(1, 'rgba(8,3,20,0)');
    ctx.fillStyle = side; ctx.fillRect(v.x0, v.y0, 700 - v.x0, v.h);
    drawScene();
    const lt = Math.min(1, G.screenT * 2);

    /* logo and tagline */
    const logo = kit.logo(), art = logo.w > 800;
    ctx.globalAlpha = lt;
    K.blit(ctx, logo, 306 - (1 - lt) * 40, 90, art ? 0.66 : 0.66);
    ctx.font = face(15, false); ctx.fillStyle = PAL.lilac; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.fillText('Thirty missions. Five sectors. One lance into the Void.', 84, 166);
    ctx.globalAlpha = 1;

    /* menu */
    const saved = NS.checkpoint.load();
    const items = [
      saved ? { id: 'continue', label: 'Continue mission', sub: saved.mode === 'campaign' ? 'Sector ' + (saved.sector + 1) + ', mission ' + (saved.index + 1) : saved.mode === 'endless' ? 'Endless wave ' + saved.wave : MODES[saved.mode].name, icon: 'target', accent: '#5cff9a', action: () => NS.checkpoint.resume() } : null,
      { id: 'campaign', label: MODES.campaign.name, sub: MODES.campaign.desc, icon: 'target', accent: MODES.campaign.color, action: () => { G.ui.mapSector = firstOpenSector(); scr.setScreen('map'); } },
      { id: 'endless', label: MODES.endless.name, sub: MODES.endless.desc, icon: 'infinity', accent: MODES.endless.color, action: () => NS.missions.startRun('endless') },
      { id: 'daily', label: MODES.daily.name, sub: MODES.daily.desc, icon: 'clock', accent: MODES.daily.color, action: () => NS.missions.startRun('daily') },
      { id: 'bossRush', label: MODES.bossRush.name, sub: rules.bossRushUnlocked(save) ? MODES.bossRush.desc : 'Beat the Warden to unlock', icon: 'skull', accent: MODES.bossRush.color, disabled: !rules.bossRushUnlocked(save), action: () => NS.missions.startRun('bossRush') },
      { id: 'hangar', label: 'Hangar', sub: 'Ships and loadouts', icon: 'engine', accent: PAL.lilac, action: () => scr.openHangar('title') },
      { id: 'tree', label: 'Tech Tree', sub: 'Permanent upgrades', icon: 'radar', accent: PAL.lilac, action: () => scr.openTree('title') },
      { id: 'help', label: 'How to Play', sub: 'Controls, enemies, hazards', icon: 'star', accent: PAL.lilac, action: () => scr.openHelp('title') },
    ].filter(Boolean);
    const h = saved ? 40 : 44, gap = saved ? 5 : 6, w = 420;
    let y = 200, hotItem = items[0];
    for (let i = 0; i < items.length; ++i) {
      const appear = Math.max(0, Math.min(1, G.screenT * 3 - i * 0.12));
      if (slat(items[i], 70, y, w - (i > (saved ? 4 : 3) ? 40 : 0), h, appear)) hotItem = items[i];
      y += h + gap + (i === (saved ? 4 : 3) ? 8 : 0);
    }

    drawRecord(save, v);
    drawBriefing(hotItem, save);
    kit.text('Arrows / Mouse to choose  -  Enter to start  -  F2 returns here', 84, 696, 12, PAL.dim);
  }

  function firstOpenSector() {
    let s = 0;
    for (let i = 0; i < MISSIONS.length; ++i)
      if (rules.sectorUnlocked(G.save, i)) s = i;
    return s;
  }

  /* the pilot record as a row of readouts under the menu */
  function drawRecord(save, v) {
    const cells = [
      ['STARS', rules.totalStars(save) + '/90'],
      ['MISSIONS', String(save.stats.missions)],
      ['ENDLESS', 'wave ' + save.best.endless.wave],
      ['BOSSES', String(save.stats.bosses)],
      ['KILLS', String(save.stats.kills)],
    ];
    const y = 628;
    let x = 70 + kit.credits(save.credits, 74, y + 20, 18) + 18;
    ctx.textBaseline = 'middle';
    for (let i = 0; i < cells.length; ++i) {
      ctx.font = face(15, true);
      const vw = ctx.measureText(cells[i][1]).width;
      ctx.font = kit.font(10, 'bold');
      const w = Math.max(vw, ctx.measureText(cells[i][0]).width) + 26;
      ctx.fillStyle = 'rgba(14,6,32,0.7)'; slatPath(x, y, w, 40); ctx.fill();
      ctx.textAlign = 'left';
      ctx.fillStyle = PAL.dim; ctx.fillText(cells[i][0], x + 15, y + 11);
      ctx.font = face(15, true); ctx.fillStyle = '#ffffff'; ctx.fillText(cells[i][1], x + 12, y + 28);
      x += w + 4;
    }
  }

  /* the highlighted mode, briefed in one slanted card at the bottom right */
  function drawBriefing(item, save) {
    const x = 690, y = 584, w = 530, h = 112;
    const accent = item.accent || UI.accent;
    ctx.save();
    slatPath(x, y, w, h);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(26,10,52,0.94)'); g.addColorStop(1, 'rgba(10,4,24,0.94)');
    ctx.fillStyle = g; ctx.fill();
    ctx.strokeStyle = 'rgba(255,60,170,0.55)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.fillStyle = accent; ctx.fillRect(x + SLANT + 4, y, 120, 3);
    ctx.restore();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
    ctx.font = kit.font(10, 'bold'); ctx.fillStyle = PAL.dim;
    ctx.fillText('BRIEFING', x + 26, y + 18);
    ctx.font = face(19, true); ctx.fillStyle = '#ffffff';
    ctx.fillText(item.label, x + 26, y + 38);
    let extra = '';
    if (item.id === 'daily') {
      const mut = NS.waves.MUTATORS[NS.waves.dailyPlan(NS.rng.dayKey()).mutator];
      extra = 'Mutator: ' + mut.name;
    } else if (item.id === 'endless') extra = 'Best wave ' + save.best.endless.wave;
    else if (item.id === 'campaign') extra = rules.totalStars(save) + ' / 90 stars';
    if (extra) kit.text(extra, x + w - 30, y + 38, 13, PAL.hot, { weight: 'bold', align: 'right' });
    kit.wrap(DESC[item.id] || "", x + 26, y + 54, w - 60, 13, 18, UI.text);
  }

  Object.assign(NS.title, {
    draw
  });
})();
