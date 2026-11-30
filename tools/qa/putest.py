import time, json
from playwright.sync_api import sync_playwright
JS = r"""(async () => {
  const G = window.__game.scene.getScene('game'); const R = window.__run; const out = {};
  const reset = () => { const s = R.s; s.powerups = []; s.hp = s.maxHp = 6; s.armor = s.maxArmor = 4; s.maxEnergy = s.energy = 180; s.revived = false; G.shield = 0; G.player.invuln = 0; G.player.dead = false; G.player.slowT = 0; G.paused = false; };
  const W = (id) => window.__weaponIds.find(w => w.includes(id));
  const melee = { id: W('melee'), cat: 'melee', bullet: 'bullet' }, laser = { id: 'x', cat: 'pistol', bullet: 'laser' };
  const probe = () => ({ hp: R.s.maxHp, ar: R.s.maxArmor, en: R.s.maxEnergy, spd: G.speedMul(), rate: G.fireRateMul(), crit: G.bonus('crit'), pierce: G.bonus('pierce'),
     bounce: G.bonus('bounce'), pellets: G.bonus('pellets'), magnet: G.bonus('magnet'), heal: G.bonus('heal'), acc: G.accuracyMul(), bspd: G.bulletSpeedMul(),
     ebspd: G.enemyBulletSpeedMul(), coin: G.coinMul(), energy: G.energyMul(), lb: G.laserBounce(), maxw: G.maxWeapons(), dmgMelee: G.damageMul(melee), dmgLaser: G.damageMul(laser) });
  const hurtTest = (fn) => { const s = R.s; s.hp = 6; s.armor = 0; G.player.invuln = 0; G.shield = 0; fn(); const lost = 6 - s.hp; G.player.invuln = 0; return lost; };
  reset(); const base = probe();
  const ids = R.s ? (await import('/src/data/powerups.ts').catch(() => null)) : null;
  return { base };
})()"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375})
    errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/?play'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game')", timeout=60000); time.sleep(3)
    ids = ['max_health_points','max_armor','get_more_energy','energy_cells_get_more_energy','incresate_the_speed','less_time_to_reload_the_shot','increase_acuraci_and_critical','your_bullets_get_more_speed','bullets_can_pierce','bullets_can_bounche','laser_can_bounche','laser_weapons_more_demange','melee_weapons_make_more_demange','more_bullets_for_shotguns','enemy_bullets_more_slower','gat_more_money','medikit_get_more_hp','helmet_of_ressurection','if_get_hit_can_teleport','energy_barrier_when_armor_get_broke','fire_bullets_when_armor_get_broke','frost_bullets_when_armor_get_broke','poison_bullets_when_armor_get_broke','water_bullets_when_armor_get_broke','fire_chance_for_fire_bullets','frost_chance_for_frost_bullets','poison_chance_for_poison_bullets','water_chance_for_water_bullets','fire_immunity','frost_immunity','poison_immunity','water_immunity','protected_by_traps','extra_weapons']
    res = pg.evaluate("""(ids) => {
      const G = window.__game.scene.getScene('game'); const R = window.__run;
      G.waves = []; G.enemies.forEach(e => e.alive = false); G.enemies = []; G.paused = false;
      const reset = () => { const s = R.s; s.powerups = []; s.hp = s.maxHp = 6; s.armor = s.maxArmor = 4; s.maxEnergy = s.energy = 180; s.revived = false; G.shield = 0; G.player.invuln = 0; G.player.dead = false; G.player.slowT = 0; };
      const melee = { id: 'm', cat: 'melee', bullet: 'bullet' }, laser = { id: 'l', cat: 'pistol', bullet: 'laser' };
      const probe = () => ({ hp: R.s.maxHp, ar: R.s.maxArmor, en: R.s.maxEnergy, spd: +G.speedMul().toFixed(3), rate: +G.fireRateMul().toFixed(3), crit: +G.bonus('crit').toFixed(3), pierce: G.bonus('pierce'),
         bounce: G.bonus('bounce'), pellets: G.bonus('pellets'), magnet: G.bonus('magnet'), heal: G.bonus('heal'), acc: +G.accuracyMul().toFixed(3), bspd: +G.bulletSpeedMul().toFixed(3),
         ebspd: +G.enemyBulletSpeedMul().toFixed(3), coin: +G.coinMul().toFixed(3), energy: +G.energyMul().toFixed(3), lb: G.laserBounce(), maxw: G.maxWeapons(), dmgMelee: +G.damageMul(melee).toFixed(3), dmgLaser: +G.damageMul(laser).toFixed(3) });
      const lostTo = (fn) => { const s = R.s; s.hp = 6; s.armor = 0; G.player.invuln = 0; G.shield = 0; G.player.dead = false; fn(); const l = 6 - s.hp; G.player.invuln = 0; return l; };
      reset(); const base = probe(); const out = {};
      for (const id of ids) {
        reset(); G.applyPowerup(id); const pr = probe(); const diff = {};
        for (const k in pr) if (pr[k] !== base[k]) diff[k] = [base[k], pr[k]];
        // behaviour probes
        if (id.endsWith('_chance_for_' + id.split('_')[0] + '_bullets')) { let n = 0; for (let i = 0; i < 2000; i++) if (G.rollElement('normal') !== 'normal') n++; diff.procRate = n / 2000; }
        if (id === 'fire_immunity') diff.fireDmg = lostTo(() => G.hazardHurt(1, 'fire', 0));
        if (id === 'frost_immunity') { diff.frostDmg = lostTo(() => G.hazardHurt(1, 'frost', 0)); G.player.slowT = 0; G.chillPlayer('frost'); diff.chilled = G.player.slowT > 0; }
        if (id === 'poison_immunity') diff.poisonDmg = lostTo(() => G.hurtPlayer(1, 0, true));
        if (id === 'water_immunity') { G.player.slowT = 0; G.chillPlayer('water'); diff.soaked = G.player.slowT > 0; }
        if (id === 'protected_by_traps') diff.trapDmg = lostTo(() => G.hazardHurt(1, 'normal', 0));
        if (id === 'helmet_of_ressurection') { R.s.hp = 1; R.s.armor = 0; G.player.invuln = 0; G.hurtPlayer(3, 0); diff.revived = R.s.revived && !G.player.dead && R.s.hp > 0; G.player.invuln = 0; }
        if (id === 'if_get_hit_can_teleport') { let jumps = 0; for (let i = 0; i < 200; i++) { R.s.hp = 6; R.s.armor = 0; G.player.invuln = 0; const x = G.player.x, y = G.player.y; G.hurtPlayer(1, 0); if (Math.hypot(G.player.x - x, G.player.y - y) > 20) jumps++; G.player.x = x; G.player.y = y; } diff.blinkRate = jumps / 200; }
        if (id.endsWith('_when_armor_get_broke')) { const before = G.bullets.list ? G.bullets.list.length : 0; R.s.armor = 1; G.player.invuln = 0; G.shield = 0; G.hurtPlayer(1, 0); diff.shield = G.shield > 0; diff.nova = (G.bullets.list ? G.bullets.list.length : 0) - before; }
        out[id] = diff;
      }
      // control: without immunities
      reset(); const ctrl = { fire: lostTo(() => G.hazardHurt(1, 'fire', 0)), frost: lostTo(() => G.hazardHurt(1, 'frost', 0)), poison: lostTo(() => G.hurtPlayer(1, 0, true)), trap: lostTo(() => G.hazardHurt(1, 'normal', 0)) };
      G.player.slowT = 0; G.chillPlayer('water'); ctrl.soak = G.player.slowT > 0; let n = 0; for (let i = 0; i < 2000; i++) if (G.rollElement('normal') !== 'normal') n++; ctrl.procRate = n / 2000;
      return { ctrl, out };
    }""", ids)
    print('control (no power-ups):', res['ctrl'])
    for k, v in res['out'].items(): print(f'{k:40s} {json.dumps(v)}')
    print(errs or 'no errors')
