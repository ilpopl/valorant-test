// ---------- Config ----------
const CANVAS_W = 960, CANVAS_H = 600;
const PLAYER_RADIUS = 14, BOT_RADIUS = 14, BULLET_RADIUS = 3;
const PLAYER_SPEED = 200, BOT_SPEED = 150;
const BOT_SIGHT_RANGE = 380, BOT_ENGAGE_RANGE = 220, BOT_TOO_CLOSE = 90;
const PLANT_TIME = 4, DEFUSE_TIME = 7, DEFUSE_RANGE = 40;
const SPIKE_TIME = 25, ROUND_TIME = 75, BUY_TIME = 12, ROUND_END_PAUSE = 3;
const MATCH_WINS = 4;
const SMOKE_RADIUS = 70, SMOKE_DURATION = 15;
const FLASH_RADIUS = 140, FLASH_DURATION = 3, MAX_THROW_DIST = 380;
const KILLFEED_DURATION = 4;
const MAX_DT = 0.05;

const ECON = { killReward: 200, plantReward: 300, roundWin: 3000, roundLoss: 1900 };

const WEAPONS = {
  classic: { name: 'Classic', cost: 0, dmg: 22, fireRate: 0.35, auto: false, magSize: 12, reloadTime: 1.5, spread: 0.03, range: 500, bulletSpeed: 900 },
  sheriff: { name: 'Sheriff', cost: 800, dmg: 55, fireRate: 0.5, auto: false, magSize: 6, reloadTime: 1.75, spread: 0.02, range: 600, bulletSpeed: 1000 },
  spectre: { name: 'Spectre', cost: 1600, dmg: 20, fireRate: 0.08, auto: true, magSize: 30, reloadTime: 2.25, spread: 0.06, range: 450, bulletSpeed: 900 },
  vandal: { name: 'Vandal', cost: 2900, dmg: 40, fireRate: 0.1, auto: true, magSize: 25, reloadTime: 2.5, spread: 0.035, range: 700, bulletSpeed: 1100 },
};
const WEAPON_ORDER = ['classic', 'sheriff', 'spectre', 'vandal'];
const BOT_WEAPON = { name: 'Bot Rifle', dmg: 16, fireRate: 0.22, spread: 0.07, range: 420, bulletSpeed: 850 };

const ABILITIES = {
  smoke: { name: 'Smoke Grenade', cost: 200 },
  flash: { name: 'Flash Grenade', cost: 200 },
};
const ABILITY_ORDER = ['smoke', 'flash'];

const SITE_ZONE = { x: 760, y: 190, w: 160, h: 220 };
const PLAYER_SPAWN = { x: 70, y: 300 };

const WALLS = [
  { x: 0, y: 0, w: 960, h: 24 },
  { x: 0, y: 576, w: 960, h: 24 },
  { x: 0, y: 0, w: 24, h: 600 },
  { x: 936, y: 0, w: 24, h: 600 },
  { x: 420, y: 120, w: 32, h: 160 },
  { x: 420, y: 360, w: 32, h: 140 },
  { x: 600, y: 60, w: 140, h: 32 },
  { x: 600, y: 470, w: 140, h: 32 },
  { x: 520, y: 260, w: 60, h: 80 },
];

const BOT_CONFIGS = [
  { a: { x: 800, y: 230 }, b: { x: 880, y: 230 } },
  { a: { x: 800, y: 300 }, b: { x: 880, y: 300 } },
  { a: { x: 800, y: 370 }, b: { x: 880, y: 370 } },
];

// ---------- Utility math ----------
function clamp(v, min, max) { return Math.max(min, Math.min(max, v)); }
function dist(x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); }
function pointInRect(px, py, r) { return px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h; }
function pointInCircle(px, py, cx, cy, radius) { const dx = px - cx, dy = py - cy; return dx * dx + dy * dy <= radius * radius; }

function circleIntersectsRect(cx, cy, radius, r) {
  const nearestX = clamp(cx, r.x, r.x + r.w);
  const nearestY = clamp(cy, r.y, r.y + r.h);
  const dx = cx - nearestX, dy = cy - nearestY;
  return (dx * dx + dy * dy) < radius * radius;
}

function moveWithCollision(entity, dx, dy, radius) {
  const newX = entity.x + dx;
  if (!WALLS.some(w => circleIntersectsRect(newX, entity.y, radius, w))) {
    entity.x = clamp(newX, radius, CANVAS_W - radius);
  }
  const newY = entity.y + dy;
  if (!WALLS.some(w => circleIntersectsRect(entity.x, newY, radius, w))) {
    entity.y = clamp(newY, radius, CANVAS_H - radius);
  }
}

function hasLineOfSight(x1, y1, x2, y2) {
  const d = dist(x1, y1, x2, y2);
  const steps = Math.max(2, Math.ceil(d / 10));
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    const px = x1 + (x2 - x1) * t, py = y1 + (y2 - y1) * t;
    for (const w of WALLS) { if (pointInRect(px, py, w)) return false; }
    for (const s of state.smokes) { if (pointInCircle(px, py, s.x, s.y, s.radius)) return false; }
  }
  return true;
}

// ---------- State ----------
const state = {
  screen: 'start', // start | buy | live | roundover | matchover
  round: 1,
  attackerScore: 0,
  defenderScore: 0,
  buyTimer: 0,
  roundTimer: 0,
  spikePlanted: false,
  spike: { x: 0, y: 0 },
  spikeTimer: 0,
  defuseProgress: 0,
  defusingBot: null,
  smokes: [],
  bullets: [],
  bots: [],
  killfeedMessages: [],
  roundEndTimer: 0,
};

const player = {
  x: PLAYER_SPAWN.x, y: PLAYER_SPAWN.y, angle: 0, hp: 100, alive: true,
  weaponKey: 'classic',
  ammo: WEAPONS.classic.magSize,
  reserve: WEAPONS.classic.magSize * 3,
  reloading: false, reloadRemaining: 0,
  shootCooldown: 0,
  credits: 800,
  ownedWeapons: { classic: true, sheriff: false, spectre: false, vandal: false },
  abilities: { smoke: 0, flash: 0 },
  isPlanting: false, plantProgress: 0,
};

const input = { keys: {}, mouseX: 0, mouseY: 0, mouseDown: false, fireQueued: false };

// ---------- Bots ----------
function createBot(id, guardA, guardB) {
  return {
    id, x: guardA.x, y: guardA.y, hp: 100, alive: true,
    state: 'patrol', patrolA: guardA, patrolB: guardB, patrolTarget: guardB,
    shootCooldown: Math.random() * 0.5,
    flashedTimer: 0,
    lastKnownPlayer: null,
  };
}

function updateBot(bot, dt) {
  if (!bot.alive) return;
  if (bot.flashedTimer > 0) { bot.flashedTimer -= dt; return; }
  bot.shootCooldown = Math.max(0, bot.shootCooldown - dt);

  const seesPlayer = player.alive
    && dist(bot.x, bot.y, player.x, player.y) <= BOT_SIGHT_RANGE
    && hasLineOfSight(bot.x, bot.y, player.x, player.y);

  if (seesPlayer) {
    bot.state = 'combat';
    bot.lastKnownPlayer = { x: player.x, y: player.y };
    const d = dist(bot.x, bot.y, player.x, player.y);
    const angleToPlayer = Math.atan2(player.y - bot.y, player.x - bot.x);
    let moveX = 0, moveY = 0;
    if (d > BOT_ENGAGE_RANGE) {
      moveX = Math.cos(angleToPlayer) * BOT_SPEED * dt;
      moveY = Math.sin(angleToPlayer) * BOT_SPEED * dt;
    } else if (d < BOT_TOO_CLOSE) {
      moveX = -Math.cos(angleToPlayer) * BOT_SPEED * dt;
      moveY = -Math.sin(angleToPlayer) * BOT_SPEED * dt;
    }
    if (moveX !== 0 || moveY !== 0) moveWithCollision(bot, moveX, moveY, BOT_RADIUS);
    if (bot.shootCooldown <= 0) {
      fireWeapon('bot', bot.x, bot.y, angleToPlayer, BOT_WEAPON);
      bot.shootCooldown = BOT_WEAPON.fireRate;
    }
    return;
  }

  if (bot.state === 'combat' && bot.lastKnownPlayer) {
    const d = dist(bot.x, bot.y, bot.lastKnownPlayer.x, bot.lastKnownPlayer.y);
    if (d < 12) {
      bot.state = 'patrol';
      bot.lastKnownPlayer = null;
    } else {
      const a = Math.atan2(bot.lastKnownPlayer.y - bot.y, bot.lastKnownPlayer.x - bot.x);
      moveWithCollision(bot, Math.cos(a) * BOT_SPEED * dt, Math.sin(a) * BOT_SPEED * dt, BOT_RADIUS);
    }
    return;
  }

  if (state.spikePlanted) {
    const dSpike = dist(bot.x, bot.y, state.spike.x, state.spike.y);
    if (dSpike > DEFUSE_RANGE) {
      const a = Math.atan2(state.spike.y - bot.y, state.spike.x - bot.x);
      moveWithCollision(bot, Math.cos(a) * BOT_SPEED * dt, Math.sin(a) * BOT_SPEED * dt, BOT_RADIUS);
      bot.state = 'patrol';
    } else {
      bot.state = 'defuse';
      if (state.defusingBot === null) state.defusingBot = bot.id;
    }
    return;
  }

  const target = bot.patrolTarget;
  const dTarget = dist(bot.x, bot.y, target.x, target.y);
  if (dTarget < 8) {
    bot.patrolTarget = (bot.patrolTarget === bot.patrolA) ? bot.patrolB : bot.patrolA;
  } else {
    const a = Math.atan2(target.y - bot.y, target.x - bot.x);
    moveWithCollision(bot, Math.cos(a) * BOT_SPEED * 0.5 * dt, Math.sin(a) * BOT_SPEED * 0.5 * dt, BOT_RADIUS);
  }
}

// ---------- Combat ----------
function fireWeapon(owner, x, y, aimAngle, weapon) {
  const spreadAngle = aimAngle + (Math.random() * 2 - 1) * weapon.spread;
  const spawnOffset = (owner === 'player' ? PLAYER_RADIUS : BOT_RADIUS) + 4;
  state.bullets.push({
    x: x + Math.cos(aimAngle) * spawnOffset,
    y: y + Math.sin(aimAngle) * spawnOffset,
    angle: spreadAngle,
    speed: weapon.bulletSpeed,
    dmg: weapon.dmg,
    range: weapon.range,
    traveled: 0,
    owner,
    dead: false,
  });
}

function updateBullet(b, dt) {
  const totalDist = b.speed * dt;
  const steps = Math.max(1, Math.ceil(totalDist / 6));
  const stepDist = totalDist / steps;
  for (let i = 0; i < steps; i++) {
    b.x += Math.cos(b.angle) * stepDist;
    b.y += Math.sin(b.angle) * stepDist;
    b.traveled += stepDist;
    if (b.traveled >= b.range) { b.dead = true; return; }
    if (WALLS.some(w => pointInRect(b.x, b.y, w))) { b.dead = true; return; }
    if (b.owner === 'player') {
      for (const bot of state.bots) {
        if (bot.alive && dist(b.x, b.y, bot.x, bot.y) <= BULLET_RADIUS + BOT_RADIUS) {
          damageBot(bot, b.dmg);
          b.dead = true;
          return;
        }
      }
    } else if (player.alive && dist(b.x, b.y, player.x, player.y) <= BULLET_RADIUS + PLAYER_RADIUS) {
      damagePlayer(b.dmg);
      b.dead = true;
      return;
    }
  }
}

function damageBot(bot, dmg) {
  if (!bot.alive) return;
  bot.hp -= dmg;
  if (bot.hp <= 0) {
    bot.hp = 0;
    bot.alive = false;
    if (state.defusingBot === bot.id) {
      state.defusingBot = null;
      state.defuseProgress = 0;
      addKillfeed('Defuse interrupted!');
    }
    player.credits += ECON.killReward;
    addKillfeed('Defender eliminated (+' + ECON.killReward + ' CR)');
  }
}

function damagePlayer(dmg) {
  if (!player.alive) return;
  player.hp -= dmg;
  if (player.hp <= 0) {
    player.hp = 0;
    player.alive = false;
    addKillfeed('You were eliminated.');
  }
}

// ---------- Abilities ----------
function useAbility(kind) {
  if (player.abilities[kind] <= 0) return;
  player.abilities[kind]--;
  const angle = Math.atan2(input.mouseY - player.y, input.mouseX - player.x);
  const throwDist = Math.min(dist(player.x, player.y, input.mouseX, input.mouseY), MAX_THROW_DIST);
  let tx = player.x, ty = player.y;
  const throwSteps = Math.max(1, Math.ceil(throwDist / 6));
  for (let i = 1; i <= throwSteps; i++) {
    const d = (throwDist * i) / throwSteps;
    const px = player.x + Math.cos(angle) * d;
    const py = player.y + Math.sin(angle) * d;
    if (WALLS.some(w => pointInRect(px, py, w))) break;
    tx = px; ty = py;
  }
  if (kind === 'smoke') {
    state.smokes.push({ x: tx, y: ty, radius: SMOKE_RADIUS, ttl: SMOKE_DURATION });
    addKillfeed('Smoke deployed.');
  } else if (kind === 'flash') {
    for (const bot of state.bots) {
      if (bot.alive && dist(bot.x, bot.y, tx, ty) <= FLASH_RADIUS && hasLineOfSight(tx, ty, bot.x, bot.y)) bot.flashedTimer = FLASH_DURATION;
    }
    addKillfeed('Flash detonated.');
  }
}

function updateSmokes(dt) {
  for (const s of state.smokes) s.ttl -= dt;
  state.smokes = state.smokes.filter(s => s.ttl > 0);
}

// ---------- Player ----------
function startReload() {
  const weapon = WEAPONS[player.weaponKey];
  if (player.reloading || player.ammo >= weapon.magSize || player.reserve <= 0) return;
  player.reloading = true;
  player.reloadRemaining = weapon.reloadTime;
}

function completePlant() {
  state.spikePlanted = true;
  state.spike.x = player.x;
  state.spike.y = player.y;
  state.spikeTimer = SPIKE_TIME;
  state.defuseProgress = 0;
  state.defusingBot = null;
  player.plantProgress = 0;
  player.isPlanting = false;
  player.credits += ECON.plantReward;
  addKillfeed('Spike planted! (+' + ECON.plantReward + ' CR)');
}

function updatePlayer(dt) {
  if (!player.alive) return;
  player.angle = Math.atan2(input.mouseY - player.y, input.mouseX - player.x);

  const inSite = pointInRect(player.x, player.y, SITE_ZONE);
  if (input.keys['KeyE'] && inSite && !state.spikePlanted) {
    player.isPlanting = true;
    player.plantProgress += dt / PLANT_TIME;
    if (player.plantProgress >= 1) completePlant();
  } else {
    player.isPlanting = false;
    player.plantProgress = 0;
  }

  if (!player.isPlanting) {
    let dx = 0, dy = 0;
    if (input.keys['KeyW']) dy -= 1;
    if (input.keys['KeyS']) dy += 1;
    if (input.keys['KeyA']) dx -= 1;
    if (input.keys['KeyD']) dx += 1;
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy);
      moveWithCollision(player, (dx / len) * PLAYER_SPEED * dt, (dy / len) * PLAYER_SPEED * dt, PLAYER_RADIUS);
    }
  }

  if (player.reloading) {
    player.reloadRemaining -= dt;
    if (player.reloadRemaining <= 0) {
      const weapon = WEAPONS[player.weaponKey];
      const need = weapon.magSize - player.ammo;
      const take = Math.min(need, player.reserve);
      player.ammo += take;
      player.reserve -= take;
      player.reloading = false;
    }
  }

  player.shootCooldown = Math.max(0, player.shootCooldown - dt);
  const weapon = WEAPONS[player.weaponKey];
  const wantsFire = weapon.auto ? input.mouseDown : input.fireQueued;
  if (wantsFire && !player.reloading && player.shootCooldown <= 0) {
    if (player.ammo > 0) {
      fireWeapon('player', player.x, player.y, player.angle, weapon);
      player.ammo--;
      player.shootCooldown = weapon.fireRate;
    } else if (!weapon.auto) {
      addKillfeed('Out of ammo — press R to reload');
    }
  }
  if (!weapon.auto) input.fireQueued = false;
}

// ---------- Killfeed ----------
function addKillfeed(text) {
  state.killfeedMessages.push({ text, ttl: KILLFEED_DURATION });
  renderKillfeed();
}

function updateKillfeed(dt) {
  const before = state.killfeedMessages.length;
  for (const m of state.killfeedMessages) m.ttl -= dt;
  state.killfeedMessages = state.killfeedMessages.filter(m => m.ttl > 0);
  if (state.killfeedMessages.length !== before) renderKillfeed();
}

function renderKillfeed() {
  const el = document.getElementById('killfeed');
  el.innerHTML = '';
  state.killfeedMessages.slice(-5).forEach(m => {
    const d = document.createElement('div');
    d.textContent = m.text;
    el.appendChild(d);
  });
}

// ---------- HUD ----------
function updateHUD() {
  document.getElementById('hp-bar').style.width = Math.max(0, player.hp) + '%';
  document.getElementById('hp-text').textContent = Math.max(0, Math.round(player.hp)) + ' HP';
  const weapon = WEAPONS[player.weaponKey];
  document.getElementById('ammo-text').textContent =
    weapon.name + ' — ' + player.ammo + ' / ' + player.reserve + (player.reloading ? ' (reloading)' : '');
  document.getElementById('ability-text').textContent =
    'Smoke: ' + player.abilities.smoke + '   Flash: ' + player.abilities.flash;
  document.getElementById('credits-text').textContent = player.credits + ' CR';
  document.getElementById('score-text').textContent = state.attackerScore + ' — ' + state.defenderScore;
  document.getElementById('phase-text').textContent = 'ROUND ' + state.round;
  let timerStr = '';
  if (state.screen === 'live') {
    timerStr = state.spikePlanted
      ? ('SPIKE ' + Math.ceil(Math.max(0, state.spikeTimer)) + 's')
      : (Math.ceil(Math.max(0, state.roundTimer)) + 's');
  }
  document.getElementById('timer-text').textContent = timerStr;
}

// ---------- Buy menu ----------
function renderBuyMenu() {
  const weaponListEl = document.getElementById('weapon-list');
  weaponListEl.innerHTML = '';
  WEAPON_ORDER.forEach(key => {
    const w = WEAPONS[key];
    const owned = player.ownedWeapons[key];
    const equipped = player.weaponKey === key;
    const canAfford = player.credits >= w.cost;
    const div = document.createElement('div');
    div.className = 'buy-item' + (equipped ? ' equipped' : '');
    const info = document.createElement('div');
    info.innerHTML = '<div class="buy-item-name">' + w.name + '</div><div class="buy-item-cost">' +
      (w.cost === 0 ? 'Free' : w.cost + ' CR') + '</div>';
    div.appendChild(info);
    const btn = document.createElement('button');
    btn.textContent = equipped ? 'Equipped' : (owned ? 'Equip' : 'Buy');
    btn.disabled = equipped || (!owned && !canAfford);
    btn.addEventListener('click', () => {
      if (!owned) {
        player.credits -= w.cost;
        player.ownedWeapons[key] = true;
      }
      player.weaponKey = key;
      renderBuyMenu();
    });
    div.appendChild(btn);
    weaponListEl.appendChild(div);
  });

  const abilityListEl = document.getElementById('ability-list');
  abilityListEl.innerHTML = '';
  ABILITY_ORDER.forEach(key => {
    const a = ABILITIES[key];
    const purchased = player.abilities[key] > 0;
    const div = document.createElement('div');
    div.className = 'buy-item' + (purchased ? ' equipped' : '');
    const info = document.createElement('div');
    info.innerHTML = '<div class="buy-item-name">' + a.name + '</div><div class="buy-item-cost">' + a.cost + ' CR</div>';
    div.appendChild(info);
    const btn = document.createElement('button');
    btn.textContent = purchased ? 'Purchased' : 'Buy';
    btn.disabled = purchased || player.credits < a.cost;
    btn.addEventListener('click', () => {
      player.credits -= a.cost;
      player.abilities[key] = 1;
      renderBuyMenu();
    });
    div.appendChild(btn);
    abilityListEl.appendChild(div);
  });

  document.getElementById('buy-credits').textContent = player.credits + ' CR';
}

function updateBuyUI() {
  document.getElementById('buy-timer').textContent = Math.ceil(Math.max(0, state.buyTimer));
}

// ---------- Screen flow ----------
function hideAllOverlays() {
  ['start-screen', 'buy-menu', 'round-banner', 'match-over'].forEach(id => {
    document.getElementById(id).classList.add('hidden');
  });
}

function startMatch() {
  state.round = 1;
  state.attackerScore = 0;
  state.defenderScore = 0;
  player.credits = 800;
  player.weaponKey = 'classic';
  player.ownedWeapons = { classic: true, sheriff: false, spectre: false, vandal: false };
  startBuyPhase();
}

function startBuyPhase() {
  state.screen = 'buy';
  state.buyTimer = BUY_TIME;
  player.abilities = { smoke: 0, flash: 0 };
  hideAllOverlays();
  document.getElementById('buy-menu').classList.remove('hidden');
  renderBuyMenu();
  updateBuyUI();
}

function startRound() {
  state.screen = 'live';
  state.spikePlanted = false;
  state.spikeTimer = 0;
  state.defuseProgress = 0;
  state.defusingBot = null;
  state.roundTimer = ROUND_TIME;
  state.bullets = [];
  state.smokes = [];

  player.x = PLAYER_SPAWN.x;
  player.y = PLAYER_SPAWN.y;
  player.hp = 100;
  player.alive = true;
  player.isPlanting = false;
  player.plantProgress = 0;
  player.reloading = false;
  const weapon = WEAPONS[player.weaponKey];
  player.ammo = weapon.magSize;
  player.reserve = weapon.magSize * 3;

  state.bots = BOT_CONFIGS.map((c, i) => createBot(i, c.a, c.b));

  hideAllOverlays();
  updateHUD();
}

function endRound(winner, message) {
  if (winner === 'attacker') state.attackerScore++; else state.defenderScore++;
  player.credits += (winner === 'attacker') ? ECON.roundWin : ECON.roundLoss;
  if (state.attackerScore < MATCH_WINS && state.defenderScore < MATCH_WINS) state.round++;
  state.screen = 'roundover';
  state.roundEndTimer = ROUND_END_PAUSE;
  addKillfeed(message);
  hideAllOverlays();
  document.getElementById('round-banner-text').textContent = message;
  document.getElementById('round-banner').classList.remove('hidden');
  updateHUD();
}

function endMatch() {
  state.screen = 'matchover';
  hideAllOverlays();
  const playerWon = state.attackerScore > state.defenderScore;
  document.getElementById('match-over-text').textContent = playerWon ? 'ATTACKERS WIN THE MATCH' : 'DEFENDERS WIN THE MATCH';
  document.getElementById('match-over-score').textContent = state.attackerScore + ' — ' + state.defenderScore;
  document.getElementById('match-over').classList.remove('hidden');
}

// ---------- Main update ----------
function update(dt) {
  if (state.screen === 'start') return;

  updateKillfeed(dt);

  if (state.screen === 'buy') {
    state.buyTimer -= dt;
    updateBuyUI();
    if (state.buyTimer <= 0) startRound();
    return;
  }

  if (state.screen === 'roundover') {
    state.roundEndTimer -= dt;
    if (state.roundEndTimer <= 0) {
      if (state.attackerScore >= MATCH_WINS || state.defenderScore >= MATCH_WINS) endMatch();
      else startBuyPhase();
    }
    return;
  }

  if (state.screen === 'matchover') return;

  // screen === 'live'
  updatePlayer(dt);
  for (const bot of state.bots) updateBot(bot, dt);
  for (const b of state.bullets) if (!b.dead) updateBullet(b, dt);
  state.bullets = state.bullets.filter(b => !b.dead);
  updateSmokes(dt);

  const allBotsDead = state.bots.every(b => !b.alive);
  if (allBotsDead) { endRound('attacker', 'All Defenders eliminated! Attackers win the round.'); return; }

  if (!player.alive && !state.spikePlanted) { endRound('defender', 'You were eliminated. Defenders win the round.'); return; }

  if (state.spikePlanted) {
    if (state.defusingBot !== null) {
      const bot = state.bots.find(b => b.id === state.defusingBot);
      const stillDefusing = bot && bot.alive && bot.state === 'defuse'
        && dist(bot.x, bot.y, state.spike.x, state.spike.y) <= DEFUSE_RANGE;
      if (stillDefusing) {
        state.defuseProgress += dt / DEFUSE_TIME;
        if (state.defuseProgress >= 1) { endRound('defender', 'Spike defused! Defenders win the round.'); return; }
      } else {
        state.defusingBot = null;
        state.defuseProgress = 0;
      }
    }
    state.spikeTimer -= dt;
    if (state.spikeTimer <= 0) { endRound('attacker', 'Spike detonated! Attackers win the round.'); return; }
  } else {
    state.roundTimer -= dt;
    if (state.roundTimer <= 0) { endRound('defender', "Time's up! Defenders win the round."); return; }
  }

  updateHUD();
}

// ---------- Render ----------
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');

function render() {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = '#1b1f24';
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

  ctx.fillStyle = 'rgba(240,192,64,0.10)';
  ctx.fillRect(SITE_ZONE.x, SITE_ZONE.y, SITE_ZONE.w, SITE_ZONE.h);
  ctx.strokeStyle = 'rgba(240,192,64,0.6)';
  ctx.strokeRect(SITE_ZONE.x, SITE_ZONE.y, SITE_ZONE.w, SITE_ZONE.h);
  ctx.fillStyle = 'rgba(240,192,64,0.8)';
  ctx.font = 'bold 14px sans-serif';
  ctx.fillText('SITE A', SITE_ZONE.x + 8, SITE_ZONE.y + 18);

  ctx.fillStyle = '#33393f';
  for (const w of WALLS) ctx.fillRect(w.x, w.y, w.w, w.h);

  for (const s of state.smokes) {
    ctx.beginPath();
    ctx.fillStyle = 'rgba(200,200,200,0.35)';
    ctx.arc(s.x, s.y, s.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  if (state.spikePlanted) {
    ctx.fillStyle = '#ff4655';
    ctx.fillRect(state.spike.x - 6, state.spike.y - 6, 12, 12);
  }

  for (const bot of state.bots) {
    if (!bot.alive) continue;
    ctx.beginPath();
    ctx.fillStyle = bot.flashedTimer > 0 ? '#f0f0a0' : '#4da6ff';
    ctx.arc(bot.x, bot.y, BOT_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3a1414';
    ctx.fillRect(bot.x - 14, bot.y - BOT_RADIUS - 10, 28, 4);
    ctx.fillStyle = '#ff4655';
    ctx.fillRect(bot.x - 14, bot.y - BOT_RADIUS - 10, 28 * Math.max(0, bot.hp) / 100, 4);
  }

  if (player.alive) {
    ctx.beginPath();
    ctx.fillStyle = '#ff4655';
    ctx.arc(player.x, player.y, PLAYER_RADIUS, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(player.x, player.y);
    ctx.lineTo(player.x + Math.cos(player.angle) * (PLAYER_RADIUS + 10), player.y + Math.sin(player.angle) * (PLAYER_RADIUS + 10));
    ctx.stroke();
    if (player.isPlanting) {
      ctx.fillStyle = 'rgba(240,192,64,0.9)';
      ctx.fillRect(player.x - 16, player.y - PLAYER_RADIUS - 16, 32 * player.plantProgress, 5);
    }
  }

  ctx.fillStyle = '#fff59d';
  for (const b of state.bullets) {
    ctx.beginPath();
    ctx.arc(b.x, b.y, BULLET_RADIUS, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---------- Input wiring ----------
canvas.addEventListener('mousemove', e => {
  const rect = canvas.getBoundingClientRect();
  const scaleX = canvas.width / rect.width;
  const scaleY = canvas.height / rect.height;
  input.mouseX = (e.clientX - rect.left) * scaleX;
  input.mouseY = (e.clientY - rect.top) * scaleY;
});

canvas.addEventListener('mousedown', e => {
  if (e.button !== 0) return;
  input.mouseDown = true;
  input.fireQueued = true;
});

canvas.addEventListener('mouseup', e => { if (e.button === 0) input.mouseDown = false; });
window.addEventListener('mouseup', e => { if (e.button === 0) input.mouseDown = false; });
canvas.addEventListener('contextmenu', e => e.preventDefault());

document.addEventListener('keydown', e => {
  input.keys[e.code] = true;
  if (e.repeat) return;
  if (state.screen === 'live' && player.alive) {
    if (e.code === 'KeyR') startReload();
    if (e.code === 'KeyQ') useAbility('smoke');
    if (e.code === 'KeyF') useAbility('flash');
  }
});
document.addEventListener('keyup', e => { input.keys[e.code] = false; });
window.addEventListener('blur', () => { input.keys = {}; input.mouseDown = false; });

document.getElementById('start-btn').addEventListener('click', startMatch);
document.getElementById('restart-btn').addEventListener('click', startMatch);
document.getElementById('ready-btn').addEventListener('click', () => { if (state.screen === 'buy') startRound(); });

// ---------- Main loop ----------
let lastTime = null;
function loop(ts) {
  if (lastTime === null) lastTime = ts;
  let dt = (ts - lastTime) / 1000;
  lastTime = ts;
  dt = Math.min(dt, MAX_DT);
  update(dt);
  render();
  requestAnimationFrame(loop);
}
requestAnimationFrame(loop);
