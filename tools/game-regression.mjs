import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let startup;
const context = vm.createContext({ runOnStartup: fn => { startup = fn; } });
const modules = new Map();
for (const name of await fs.readdir(path.join(root, 'game/scripts'))) {
  if (!name.endsWith('.js')) continue;
  modules.set(name, new vm.SourceTextModule(await fs.readFile(path.join(root, 'game/scripts', name), 'utf8'), { context, identifier: name }));
}
await modules.get('main.js').link((specifier, parent) => modules.get(path.posix.join(path.posix.dirname(parent.identifier), specifier)));
await modules.get('main.js').evaluate();
const health = modules.get('health.js').namespace;
const state = modules.get('entityState.js').namespace;
const controller = modules.get('player.js').namespace;
const timers = modules.get('timers.js').namespace;
const combat = modules.get('combat.js').namespace;
const ui = modules.get('ui.js').namespace;
const lifecycle = modules.get('lifecycle.js').namespace;
const registry = modules.get('enemyRegistry.js').namespace;
let passed = 0;
function test(name, fn) { fn(); passed++; console.log('PASS ' + name); }

// Small strict stand-in for the Construct APIs, not a rendering/physics engine.
function runtimeFixture() {
  let nextUid = 1, z = 0;
  const instances = new Map(), types = new Map(), handlers = new Map(), keys = new Set();
  const runtime = {
    gameTime: 0, dt: 1 / 60, objects: {}, requests: [], keys,
    keyboard: { isKeyDown: key => keys.has(key) },
    mouse: { getMouseX: () => 600, getMouseY: () => 100 },
    getInstanceByUid: uid => instances.get(uid) ?? null,
    goToLayout(name) { this.requests.push(name); },
    addEventListener(name, fn) { handlers.set(name, fn); },
    advance(dt = 1 / 60) {
      this.dt = dt; this.gameTime += dt;
      handlers.get('pretick')?.();
      handlers.get('tick2')?.();
    }
  };
  function makeMover() {
    return {
      isEnabled: true, vectorX: 0, vectorY: 0, maxSpeed: 400,
      get speed() { return Math.hypot(this.vectorX, this.vectorY); },
      stop() { this.vectorX = this.vectorY = 0; },
      setVector(x, y) { this.vectorX = x; this.vectorY = y; },
      simulateControl(control) {
        if (control === 'right') this.vectorX = this.maxSpeed;
        if (control === 'left') this.vectorX = -this.maxSpeed;
        if (control === 'up') this.vectorY = -this.maxSpeed;
        if (control === 'down') this.vectorY = this.maxSpeed;
      }
    };
  }
  function create(type, x = 100, y = 100) {
    const vars = type === 'Player' ? { HP: 100, State: 'idle' }
      : type === 'collisionbox' ? { State: 'idle', last_move_angle: 0 }
      : (type === 'EnemyBody' || type.endsWith('_cb')) ? { SpriteType: 'enemy_ogre', HP: 100, State: 'idle', SpriteUid: 0, HBUid: 0, PathCooldown: 0, PrevX: 0 } : {};
    const object = {
      uid: nextUid++, type, x, y, width: 120, height: 18, imageWidth: 120, imageHeight: 18,
      opacity: 1, isVisible: true, isCollisionEnabled: true, behaviors: {}, animations: [], mesh: {},
      instVars: new Proxy(vars, { set(target, key, value) { assert.ok(key in target, 'Undeclared instVar: ' + String(key)); target[key] = value; return true; } }),
      animationName: "Default",
      getAnimation(name) { return type === "enemy_blob" ? null : { name }; },
      setAnimation(name) {
        this.animationName = name; this.animations.push(name);
        [this.imageWidth, this.imageHeight] = [64, 64];
      },
      moveToTop() { this.z = ++z; },
      createMesh() {},
      setMeshPoint(col, row, options) { this.mesh[col + ':' + row] = options; },
      testOverlapSolid() { return null; },
      testOverlap(other) { return this.isCollisionEnabled && other.isCollisionEnabled; },
      destroy() { instances.delete(this.uid); types.get(type).splice(types.get(type).indexOf(this), 1); }
    };
    if (type === 'collisionbox') object.behaviors = { '8Направлений': makeMover(), 'НастраиваемоеДвижение': { isEnabled: false }, camera: { isEnabled: true } };
    if ((type === 'EnemyBody' || type.endsWith('_cb'))) object.behaviors.Solid = { isEnabled: false };
    if ((type === 'EnemyBody' || type.endsWith('_cb'))) object.behaviors.Pathfinding = { isEnabled: true, stop() {}, findPath: async () => true, startMoving() {} };
    if (!types.has(type)) types.set(type, []);
    types.get(type).push(object); instances.set(object.uid, object);
    return object;
  }
  for (const name of ['Player', 'collisionbox', 'glowing', 'EnemyBody', 'enemy_ogre', 'hitbox1', 'PlayerHPbar', 'EnemyHPbar', 'HealthFill', 'Arrow', 'test_cb', 'test_sprite', 'enemy_blob', 'enemy_dummy', 'enemy_slime', 'Stairway','RunStatus','Compass','Princess','Portcullis','enemy_witch']) {
    types.set(name, []);
    runtime.objects[name] = { getAnimation: key => ({ name: key }), getAllInstances: () => [...types.get(name)], getFirstInstance: () => types.get(name)[0] ?? null, createInstance: (layer, x, y) => create(name, x, y) };
  }
  const player = create('Player'), body = create('collisionbox'), enemy = create('EnemyBody', 1000, 1000);
  create('glowing');
  runtime.layout = {name:'Gameplay',scrollX:960,scrollY:540}; create('RunStatus'); create('Compass');
  startup(runtime);
  context.initializeGameplay(runtime);
  return { runtime, player, body, enemy, create, instances };
}

test('walking animation keeps playing instead of restarting each tick', () => {
  const { runtime, player } = runtimeFixture();
  runtime.keys.add('KeyD'); runtime.advance();
  const count = player.animations.length;
  runtime.advance(); runtime.advance();
  assert.equal(player.instVars.State, 'walk');
  assert.equal(player.animations.length, count);
});

test('roll returns directly to walking and keeps the same pixel scale', () => {
  const { runtime, player, body } = runtimeFixture();
  runtime.keys.add('KeyD'); runtime.advance();
  controller.requestAction(runtime, 'roll'); runtime.advance();
  assert.equal(player.instVars.State, 'roll');
  assert.equal(player.width / player.imageWidth, 4);
  runtime.advance(0.2); runtime.advance(0.2); runtime.advance(0.1);
  assert.equal(player.instVars.State, 'walk');
  assert.equal(player.animationName, 'Анимация 2');
  assert.equal(player.width / player.imageWidth, 4);
  assert.equal(body.behaviors['8Направлений'].maxSpeed, 400);
  assert.equal(body.behaviors['8Направлений'].vectorX, 400);
});

test('late roll input is buffered; early input expires instead of firing later', () => {
  const { runtime, player } = runtimeFixture();
  controller.requestAction(runtime, 'roll'); runtime.advance();
  controller.requestAction(runtime, 'attack'); runtime.advance(0.2);
  runtime.advance(0.2); runtime.advance(0.1);
  assert.notEqual(player.instVars.State, 'attack');
  runtime.advance(1);
  controller.requestAction(runtime, 'roll'); runtime.advance(); runtime.advance(0.4);
  controller.requestAction(runtime, 'attack'); runtime.advance(0.09);
  assert.equal(player.instVars.State, 'attack');
});

test('player is above every enemy after new enemies and HP bars are spawned', () => {
  const { runtime, player, create } = runtimeFixture();
  create('EnemyBody', 1100, 1100); context.spawnEnemies(runtime);
  runtime.advance();
  for (const sprite of runtime.objects.enemy_ogre.getAllInstances()) assert.ok(player.z > (sprite.z ?? 0));
});

test('HP frame stays 120x18; fill is cropped with matching texture coordinates', () => {
  const { runtime, player } = runtimeFixture();
  runtime.advance(); health.damagePlayer(runtime, player, 50); runtime.advance(0.25);
  const transient = state.getEntityState(player);
  const frame = runtime.getInstanceByUid(transient.BarUid), fill = runtime.getInstanceByUid(transient.FillUid);
  assert.ok(frame, 'HP frame exists'); assert.ok(fill, 'HP fill exists');
  assert.equal(frame.width, 120); assert.equal(frame.height, 18);
  assert.equal(fill.width, 120); assert.equal(fill.height, 18);
  assert.ok(fill.mesh['1:0'].x > 0.4 && fill.mesh['1:0'].x < 0.6);
  assert.equal(fill.mesh['1:0'].x, fill.mesh['1:0'].u);
});

test('death during roll stops movement and respawns once on the first level', () => {
  const { runtime, player, body } = runtimeFixture();
  controller.requestAction(runtime, 'roll'); runtime.advance();
  health.damagePlayer(runtime, player, 999);
  assert.equal(player.instVars.HP, 0); assert.equal(player.animationName, 'death');
  assert.equal(body.behaviors['8Направлений'].speed, 0);
  assert.equal(body.behaviors['8Направлений'].isEnabled, false);
  assert.equal(body.behaviors.camera.isEnabled, true);
  assert.equal(body.isCollisionEnabled, false);
  runtime.advance(2.1); runtime.advance(0.2);
  assert.deepEqual(runtime.requests, ['Gameplay']);
  assert.equal(player.animationName, 'death');
  const restarted = runtimeFixture();
  assert.equal(restarted.player.instVars.HP, 100);
  assert.equal(restarted.body.behaviors['8Направлений'].isEnabled, true);
});

test('dead enemy body, sprite and hurtbox stop colliding before fade completes', () => {
  const { runtime, enemy } = runtimeFixture();
  const sprite = runtime.getInstanceByUid(enemy.instVars.SpriteUid), hitbox = runtime.getInstanceByUid(enemy.instVars.HBUid);
  health.damageEnemy(runtime, enemy, 100);
  assert.equal(enemy.isCollisionEnabled, false); assert.equal(sprite.isCollisionEnabled, false);
  assert.equal(hitbox.isCollisionEnabled, false); assert.equal(runtime.getInstanceByUid(hitbox.uid), null);
  assert.equal(enemy.behaviors.Pathfinding.isEnabled, false);
  assert.equal(enemy.instVars.State, 'dead'); assert.ok(runtime.getInstanceByUid(enemy.uid));
  runtime.advance(2.1); assert.equal(runtime.getInstanceByUid(enemy.uid), null);
});

test('melee damage automatically includes an additional registered enemy type', () => {
  const { runtime, player, create } = runtimeFixture();
  registry.ENEMY_TYPES.push({ ...registry.ENEMY_TYPES[0], id: 'test', colliderType: 'test_cb', spriteType: 'test_sprite' });
  try {
    const other = create('test_cb'); context.spawnEnemies(runtime);
    assert.ok(other.instVars.SpriteUid); assert.ok(other.instVars.HBUid);
    assert.equal(combat.tryAttack(runtime, player), true);
    assert.equal(combat.tryAttack(runtime, player), false);
    runtime.dt = 0.21; timers.updateTimers(runtime);
    assert.equal(other.instVars.HP, 75);
  } finally { registry.ENEMY_TYPES.pop(); }
});

test('death cancels a queued hit and timers respect pause and layout cleanup', () => {
  const { runtime, player, enemy } = runtimeFixture();
  combat.tryAttack(runtime, player); health.damagePlayer(runtime, player, 100);
  runtime.dt = 0.3; timers.updateTimers(runtime); assert.equal(enemy.instVars.HP, 100);
  let fired = false;
  timers.schedule(runtime, player, 0.1, () => { fired = true; });
  runtime.dt = 0; timers.updateTimers(runtime); assert.equal(fired, false);
  timers.clearTimers(runtime); runtime.dt = 1; timers.updateTimers(runtime); assert.equal(fired, false);
});

test('light triggers pursuit, melee lands once and live bodies block until death', () => {
  const { runtime, player, enemy } = runtimeFixture();
  const light = runtime.objects.glowing.getFirstInstance();
  Object.assign(light, {width:512,height:454});
  Object.assign(state.getEntityState(player), {lightWidth:512, lightHeight:454});
  enemy.x = player.x + 300; enemy.y = player.y;
  runtime.advance();
  assert.equal(enemy.instVars.State, 'idle');
  enemy.x = player.x + 180; runtime.advance();
  assert.equal(enemy.instVars.State, 'massacre');
  assert.ok(enemy.x < player.x + 180);
  const x = enemy.x;
  light.opacity = 0;
  runtime.advance(0.1);
  assert.ok(enemy.x < x);
  const blocked = enemy.x;
  enemy.testOverlapSolid = () => ({});
  runtime.advance(0.1);
  assert.equal(enemy.x, blocked);
  enemy.x = player.x + 80; runtime.advance();
  assert.equal(enemy.instVars.State, 'attack');
  runtime.advance(0.85); runtime.advance(0.1);
  assert.equal(player.instVars.HP, 85);
  assert.equal(enemy.behaviors.Solid.isEnabled, true);
  health.damageEnemy(runtime, enemy, 100);
  assert.equal(enemy.behaviors.Solid.isEnabled, false);
});
test('three hits leave a visible quarter bar and normal sprite tint', () => {
  const {runtime, enemy} = runtimeFixture();
  runtime.advance();
  for(let i=0;i<3;i++) {
    health.damageEnemy(runtime, enemy, 25); runtime.advance(0.05);
    assert.equal(runtime.getInstanceByUid(enemy.instVars.SpriteUid).colorRgb[1], 0.4);
    runtime.advance(0.55);
  }
  const data = state.getEntityState(enemy);
  assert.equal(enemy.instVars.HP,25);
  assert.equal(runtime.getInstanceByUid(enemy.instVars.SpriteUid).colorRgb[1],1);
  assert.equal(runtime.getInstanceByUid(data.BarUid).isVisible,true);
  assert.ok(Math.abs(data.DisplayHP-25)<0.1);
  assert.equal(runtime.getInstanceByUid(data.FillUid).isVisible,true);
});
// Structural checks complement the mocked runtime scenarios.
const sheet = JSON.parse(await fs.readFile(path.join(root, 'game/eventSheets/Gameplay.json'), 'utf8'));
assert.equal(sheet.events.length, 3);
assert.ok(!JSON.stringify(sheet).includes('"id":"wait"'));
for (const name of ['collisionbox', 'EnemyBody', 'hitbox1']) {
  const object = JSON.parse(await fs.readFile(path.join(root, 'game/objectTypes', name + '.json'), 'utf8'));
  assert.equal(object.animations.items[0].frames[0].collisionPoly.points.length, 16);
  assert.equal(object.animations.items[0].frames[0].originY, 0.5);
}

test('title click, credits, escape and play', () => {
  const events = {}, routes = [];
  const runtime = {layout:{name:'STARTING_MENU'}, addEventListener:(k,v)=>events[k]=v,
    objects:Object.fromEntries(['PlayButton','CreditsButton','BackButton','ControlsButton'].map((key,i)=>[key,{getFirstInstance:()=>({x:640,y:[545,663,770,781][i],width:440,height:106})}])),
    mouse:{getMouseX:()=>640,getMouseY:()=>663},goToLayout:n=>routes.push(n)};
  modules.get('menu.js').namespace.installMenu(runtime);
  events.afteranylayoutstart();
  events.mousedown({button:0});
  runtime.layout.name='Credits'; events.afteranylayoutstart(); events.keydown({code:'Escape'});
  runtime.layout.name='STARTING_MENU'; events.afteranylayoutstart(); events.keydown({code:'Enter'});
  assert.deepEqual(routes,['Credits','STARTING_MENU','Gameplay']);
});

test('controls screen opens via Up, Escape returns, and left click attacks', () => {
  const events = {}, routes = [];
  const runtime = {layout:{name:'STARTING_MENU'}, objects:{PlayButton:{getFirstInstance:()=>null},CreditsButton:{getFirstInstance:()=>null},ControlsButton:{getFirstInstance:()=>null},BackButton:{getFirstInstance:()=>null}},
    addEventListener:(k,v)=>events[k]=v, goToLayout:n=>routes.push(n)};
  modules.get('menu.js').namespace.installMenu(runtime);
  events.afteranylayoutstart();
  events.keydown({code:'ArrowUp'});
  events.keydown({code:'Enter'});
  runtime.layout.name='Controls';
  events.afteranylayoutstart();
  events.keydown({code:'Escape'});
  assert.deepEqual(routes,['Controls','STARTING_MENU']);
  const attack = sheet.events.find(e=>e.conditions.some(c=>c.id==='on-click'));
  assert.equal(attack.conditions[0].parameters['mouse-button'],'left');
  assert.match(JSON.stringify(attack.actions), /attack/);
});

test('damage rejects invalid values and a second lethal hit cannot reset death', () => {
  const { runtime, player } = runtimeFixture();
  player.instVars.HP = 70;
  for (const amount of [0, -10, NaN, Infinity]) {
    health.damagePlayer(runtime, player, amount);
    assert.equal(player.instVars.HP, 70);
  }
  health.damagePlayer(runtime, player, 100);
  runtime.advance(0.05);
  const remaining = player._deathTimer;
  health.damagePlayer(runtime, player, 10);
  assert.equal(player.instVars.HP, 0);
  assert.equal(player._deathTimer, remaining);
  assert.equal(player.instVars.State, 'dead');
});

test('timers ignore destroyed instances and leave nested actions for the next tick', () => {
  const { runtime, player, create } = runtimeFixture();
  const removed = create('Arrow');
  const calls = [];
  timers.schedule(runtime, removed, 0, () => calls.push('stale'));
  removed.destroy();
  timers.schedule(runtime, player, 0, () => {
    calls.push('first');
    timers.schedule(runtime, player, 0, () => calls.push('next'));
  });
  runtime.advance();
  assert.deepEqual(calls, ['first']);
  runtime.advance();
  assert.deepEqual(calls, ['first', 'next']);
});

test('a new sprite on EnemyBody joins combat without a registry entry', () => {
  const { runtime, enemy, player, create } = runtimeFixture();
  const other = create('EnemyBody', player.x + 70, player.y);
  other.instVars.SpriteType = 'enemy_dummy';
  runtime.advance();
  const sprite = runtime.getInstanceByUid(other.instVars.SpriteUid);
  assert.equal(sprite.type, 'enemy_dummy');
  assert.equal(other.instVars.State, 'attack');
  assert.equal(sprite.animationName, 'Attack');
  assert.equal(other.behaviors.Solid.isEnabled, true);
  assert.notEqual(other.instVars.HBUid, enemy.instVars.HBUid);
  assert.equal(runtime.getInstanceByUid(enemy.instVars.SpriteUid).type, 'enemy_ogre');
  runtime.advance(0.85);
  assert.equal(player.instVars.HP, 85);
  health.damageEnemy(runtime, other, 25);
  context.spawnEnemies(runtime);
  assert.equal(other.instVars.HP, 75);
  assert.equal(runtime.objects.enemy_dummy.getAllInstances().length, 1);
  assert.equal(runtime.objects.hitbox1.getAllInstances().length, 2);
  health.damageEnemy(runtime, other, 75);
  assert.equal(sprite.animationName, 'death');
  runtime.advance(2.1);
  assert.equal(runtime.getInstanceByUid(sprite.uid), null);
  assert.equal(runtime.objects.EnemyBody.getAllInstances().length, 1);
});

test('single-animation sprites use their original pose even on death', () => {
  const { runtime, create } = runtimeFixture();
  const blob = create('EnemyBody');
  blob.instVars.SpriteType = 'enemy_blob';
  runtime.advance();
  const sprite = runtime.getInstanceByUid(blob.instVars.SpriteUid);
  assert.equal(blob.instVars.State, 'attack');
  assert.equal(sprite.animationName, 'Default');
  health.damageEnemy(runtime, blob, 100);
  assert.equal(sprite.animationName, 'Default');
});

test('a typo cannot leave an invisible obstacle and can be corrected', () => {
  const { runtime, create } = runtimeFixture();
  const bad = create('EnemyBody');
  bad.instVars.SpriteType = 'enemy_missing';
  runtime.advance();
  assert.equal(bad.behaviors.Solid.isEnabled, false);
  assert.equal(bad.isCollisionEnabled, false);
  assert.equal(bad.instVars.SpriteUid, 0);
  bad.instVars.SpriteType = 'enemy_dummy';
  runtime.advance();
  assert.equal(bad.isCollisionEnabled, true);
  assert.equal(runtime.getInstanceByUid(bad.instVars.SpriteUid).type, 'enemy_dummy');
});

test('two presets share EnemyBody without duplicating spawns or overwriting stats', () => {
  registry.ENEMY_TYPES.push({spriteType:'enemy_dummy', maxHP:40, animations:{attack:'Jump'}});
  try {
    const { runtime, create, enemy } = runtimeFixture();
    const slime = create('EnemyBody');
    slime.instVars.SpriteType = 'enemy_dummy';
    runtime.advance();
    assert.equal(enemy.instVars.HP, 100);
    assert.equal(slime.instVars.HP, 40);
    assert.equal(runtime.getInstanceByUid(slime.instVars.SpriteUid).animationName, 'Jump');
    assert.equal(runtime.objects.hitbox1.getAllInstances().length, 2);
  } finally { registry.ENEMY_TYPES.pop(); }
});

const readProject = async file => JSON.parse(await fs.readFile(path.join(root, 'game', file), 'utf8'));
const layout = await readProject('layouts/Gameplay.json');
const bodyType = await readProject('objectTypes/EnemyBody.json');
assert.ok(bodyType.instanceVariables.some(v => v.name === 'SpriteType' && v.type === 'string'));
const placed = layout.layers.flatMap(layer => layer.instances).filter(i => i.type === 'EnemyBody');
assert.ok(placed.length);
for (const instance of placed) {
  const sprite = await readProject('objectTypes/' + instance.instanceVariables.SpriteType + '.json');
  assert.equal(sprite['plugin-id'], 'Sprite');
  assert.ok(instance.behaviors.Pathfinding && instance.behaviors.Solid);
}

test('sword connects during one active window per target, then expires', () => {
  const { runtime, player, enemy } = runtimeFixture();
  const original = runtime.objects.Arrow.createInstance;
  let active = false;
  runtime.objects.Arrow.createInstance = (...args) => {
    const hit = original(...args);
    hit.testOverlap = () => active;
    return hit;
  };
  controller.requestAction(runtime, 'attack');
  runtime.advance(0.01);
  runtime.advance(0.17);
  assert.equal(runtime.objects.Arrow.getAllInstances().length, 0);
  runtime.advance(0.03);
  active = true;
  runtime.advance(0.03);
  assert.equal(enemy.instVars.HP, 75);
  runtime.advance(0.03);
  assert.equal(enemy.instVars.HP, 75);
  runtime.advance(0.09);
  assert.equal(runtime.objects.Arrow.getAllInstances().length, 0);
  controller.requestAction(runtime, 'roll');
  runtime.advance(0.02);
  assert.equal(player.instVars.State, 'attack');
  runtime.advance(0.20);
  controller.requestAction(runtime, 'roll');
  runtime.advance(0.05);
  assert.equal(player.instVars.State, 'roll');
});

test('push stops before thin walls and corners at a low frame rate', () => {
  const { runtime, enemy, player } = runtimeFixture();
  const push = modules.get('knockback.js').namespace;
  const def = state.getEntityState(enemy).definition;
  for (const diagonal of [false, true]) {
    enemy.x = player.x + 100;
    enemy.y = player.y + (diagonal ? 100 : 0);
    const limit = enemy.x + 18;
    enemy.testOverlapSolid = () => enemy.x >= limit && enemy.x < limit + 5;
    push.pushEnemy(enemy, player, 0, def);
    runtime.advance(0.4);
    assert.ok(enemy.x < limit && enemy.x >= limit - 4);
    assert.equal(state.getEntityState(enemy).push, null);
  }
});

test('slime winds up, hops, attacks, takes two hits and releases its collider', () => {
  const { runtime, player, create } = runtimeFixture();
  const slime = create('EnemyBody', player.x + 160, player.y);
  slime.instVars.SpriteType = 'enemy_slime';
  Object.assign(state.getEntityState(player), {lightWidth:512, lightHeight:454});
  runtime.advance(0.2);
  assert.equal(slime.x, player.x + 160);
  runtime.advance(0.25);
  assert.ok(slime.x < player.x + 160);
  assert.ok(state.getEntityState(slime).lift > 0);
  runtime.advance(0.02);
  assert.equal(slime.instVars.State,'attack');
  runtime.advance(0.41);
  assert.equal(player.instVars.HP,92);
  health.damageEnemy(runtime,slime,25);
  assert.equal(slime.instVars.HP,25);
  health.damageEnemy(runtime,slime,25);
  assert.equal(slime.behaviors.Solid.isEnabled,false);
});

test('gates block until death and the witch requires three waves before rescue', () => {
  const {runtime,create,body,enemy}=runtimeFixture();
  runtime.layout.name='Floor3';
  const gate=create('Portcullis',1200,100);
  gate.behaviors.Solid={isEnabled:true};
  const boss=create('EnemyBody',2200,800);
  boss.instVars.SpriteType='enemy_witch';
  create('Princess',3000,800);
  context.initializeGameplay(runtime);
  runtime.advance();
  assert.ok(gate.isVisible && gate.behaviors.Solid.isEnabled);
  health.damageEnemy(runtime,enemy,100);
  runtime.advance();
  assert.ok(!gate.isVisible && !gate.behaviors.Solid.isEnabled);
  body.x=1900; body.y=800;
  runtime.advance();
  for(const [i,count] of [2,2,2,3].entries()){
    const hp=boss.instVars.HP;
    health.damageEnemy(runtime,boss,25);
    assert.equal(boss.instVars.HP,hp);
    const mobs=runtime.objects.EnemyBody.getAllInstances().filter(e=>e!==boss && e.instVars.State!=='dead');
    assert.equal(mobs.length,count);
    for(const e of mobs) health.damageEnemy(runtime,e,100);
    runtime.advance();
    assert.equal(runtime.objects.RunStatus.getFirstInstance().animationName,'Strike');
    if(i===0) {
      body.x=900;
      runtime.gameTime+=10;
      runtime.advance();
      health.damageEnemy(runtime,boss,25);
      assert.equal(boss.instVars.HP,hp);
      body.x=1900;
    }
    else health.damageEnemy(runtime,boss,25);
    runtime.advance();
  }
  assert.equal(boss.instVars.State,'dead');
  body.x=3000;
  runtime.advance();
  assert.equal(runtime.requests.at(-1),'Ending');
});

test('attack aims independently of movement in either direction',()=>{
  for (const side of [-1,1]) {
    const {runtime,player,body}=runtimeFixture();
    runtime.mouse.getMouseX=()=>player.x+side*100;
    runtime.keys.add(side<0?'KeyD':'KeyA');
    controller.requestAction(runtime,'attack');
    runtime.advance();
    runtime.mouse.getMouseX=()=>player.x-side*100;
    runtime.advance(.22);
    assert.equal(player.animationName,side<0?'AttackLeft':'Анимация 3');
    assert.ok(player.width>0);
    const speed = body.behaviors['8Направлений'].vectorX * -side;
    assert.ok(speed >= 304 && speed < 315);
    runtime.advance(.4);
    assert.equal(player.instVars.State,'walk');
  }
});

test('ogre follows a short retreat but misses a full dodge',()=>{
  for (const retreat of [55,160]) {
    const {runtime,body,enemy,player}=runtimeFixture();
    enemy.x=body.x+100;enemy.y=body.y;
    runtime.advance();
    body.x-=retreat;
    runtime.advance(.2);
    modules.get('knockback.js').namespace.pushEnemy(enemy,player,0,state.getEntityState(enemy).definition);
    assert.equal(enemy.instVars.State,'attack');
    runtime.advance(.18);
    assert.equal(player.instVars.HP,retreat===55?85:100);
    runtime.advance(.15);
    assert.equal(player.instVars.HP,retreat===55?85:100);
  }
});

test('closed gate prevents damage from either side even within melee range',()=>{
  const {runtime,create,body,enemy,player}=runtimeFixture();
  const gate=create('Portcullis',body.x+40,body.y);
  gate.behaviors.Solid={isEnabled:true};
  create('EnemyBody',body.x-800,body.y);
  Object.assign(enemy,{x:body.x+80,y:body.y});
  context.initializeGameplay(runtime);
  controller.requestAction(runtime,'attack');
  for(let i=0;i<12;i++) runtime.advance(.05);
  assert.equal(player.instVars.HP,100);
  assert.equal(enemy.instVars.HP,100);
});

const ending=await readProject('layouts/Ending.json');
test('ending shows the animated princess on every page and returns to menu once',()=>{
  const items=ending.layers[0].instances;
  assert.ok(items.findIndex(o=>o.type==='Princess')>items.findIndex(o=>o.type==='EndPanel'));
  const events={},routes=[],princess={},panel={setAnimation(name){this.pose=name;}};
  const runtime={layout:{name:'Ending'},dt:.6,objects:{Princess:{getFirstInstance:()=>princess},EndPanel:{getFirstInstance:()=>panel}},
    addEventListener:(k,v)=>events[k]=v,goToLayout:n=>routes.push(n)};
  modules.get('menu.js').namespace.installMenu(runtime);
  events.afteranylayoutstart();
  for(let i=1;i<=3;i++){
    events.tick();assert.equal(princess.opacity,1);
    events.keydown({code:'Enter'});
    if(i<3)assert.equal(panel.pose,'Scene'+i);
  }
  events.keydown({code:'Enter'});
  assert.deepEqual(routes,['STARTING_MENU']);
});

test('camera stops at room edges, crosses an open doorway continuously and stops at corners',()=>{
  const {runtime,body,enemy,create}=runtimeFixture();
  const gate=create('Portcullis',1664,768);
  gate.height=256;
  gate.behaviors.Solid={isEnabled:true};
  body.behaviors['СледитьЗа']={isEnabled:true};
  Object.assign(runtime.layout,{width:4992,height:1792,scrollTo(x,y){this.scrollX=x;this.scrollY=y;}});
  context.initializeGameplay(runtime);
  assert.equal(body.behaviors['СледитьЗа'].isEnabled,false);
  body.x=1500;body.y=768;runtime.advance();
  assert.equal(runtime.layout.scrollX,1024);
  body.x=1610;body.y=1550;runtime.advance();
  assert.equal(runtime.layout.scrollX,1024);
  assert.equal(runtime.layout.scrollY,1280);
  health.damageEnemy(runtime,enemy,100);
  body.y=768;
  body.x=1663;runtime.advance();
  const prev=runtime.layout.scrollX;
  body.x=1665;runtime.advance();
  assert.ok(Math.abs(runtime.layout.scrollX-prev)<3);
  body.x=1800;runtime.advance();
  assert.ok(runtime.layout.scrollX>1665);
});

test('swing slows smoothly then restores full movement',()=>{
  const {runtime,player,body}=runtimeFixture();
  runtime.keys.add('KeyD');
  controller.requestAction(runtime,'attack');runtime.advance();
  const mover=body.behaviors['8Направлений'];
  assert.equal(mover.maxSpeed,400);
  runtime.advance(.12);assert.ok(mover.maxSpeed>304 && mover.maxSpeed<400);
  runtime.advance(.12);assert.equal(mover.maxSpeed,304);
  runtime.advance(.37);assert.equal(mover.maxSpeed,400);
  assert.equal(player.instVars.State,'walk');
});

test('individual chase speed is stable and shared with pathfinding',()=>{
  const {runtime,enemy,create}=runtimeFixture();
  const second=create('EnemyBody',1250,1250);
  const slime=create('EnemyBody',1450,1250);
  slime.instVars.SpriteType='enemy_slime';runtime.advance();
  const speeds=[enemy,second,slime].map(e=>state.getEntityState(e).definition.runSpeed);
  assert.notEqual(speeds[0],speeds[1]);
  assert.ok(speeds[2]>Math.max(speeds[0],speeds[1]));
  runtime.advance();
  for(const [i,e] of [enemy,second,slime].entries()) assert.equal(e.behaviors.Pathfinding.maxSpeed,speeds[i]);
});

test('lethal hit throws enemies away, stops at walls and leaves a non-solid corpse',()=>{
  for(const wall of [true,false]){
    const {runtime,enemy,player}=runtimeFixture();
    enemy.x=player.x+80;enemy.y=player.y;
    const start=enemy.x;
    const sprite=runtime.getInstanceByUid(enemy.instVars.SpriteUid);
    if(wall) runtime.objects.invisible_wall={getAllInstances:()=>[
      {x:start+80,y:enemy.y,width:36,height:128,originX:.5,originY:.5}]};
    health.damageEnemy(runtime,enemy,100);
    runtime.advance(.15);
    assert.ok(sprite.x>start && sprite.y<player.y);
    runtime.advance(.7);
    assert.ok(wall?sprite.x<=start+26:Math.abs(sprite.x-start-90)<.01);
    assert.equal(sprite.animationName,'corpse');
    assert.equal(sprite.isCollisionEnabled,false);
    assert.equal(runtime.getInstanceByUid(enemy.uid),null);
    runtime.advance(3);
    assert.ok(runtime.getInstanceByUid(sprite.uid));
  }
});

test('stairs carry health once, expand light and reset on death', () => {
  const {runtime, player, create, body, enemy} = runtimeFixture();
  const gate = create('Stairway', body.x, body.y);
  runtime.layout = {name:'Gameplay',scrollX:960,scrollY:540};
  context.initializeGameplay(runtime);
  runtime.advance(); assert.equal(runtime.requests.length,0);
  health.damageEnemy(runtime,enemy,100);
  player.instVars.HP = 39;
  for (const name of ['Floor2','Floor3']) {
    const width = state.getEntityState(player).lightWidth;
    runtime.advance(); runtime.advance();
    assert.equal(runtime.requests.at(-1),name);
    runtime.layout.name = name;
    context.initializeGameplay(runtime);
    assert.equal(player.instVars.HP,39);
    assert.ok(state.getEntityState(player).lightWidth > width);
  }
  runtime.advance();
  assert.deepEqual(runtime.requests,['Floor2','Floor3']);
  health.damagePlayer(runtime,player,100);
  runtime.advance(2.1);
  assert.equal(runtime.requests.at(-1),'Gameplay');
  runtime.layout.name = 'Gameplay';
  context.initializeGameplay(runtime);
  assert.equal(player.instVars.HP,100);
  assert.equal(state.getEntityState(player).lightWidth,512);
});

for (const [index, name] of ['Gameplay','Floor2','Floor3'].entries()) {
  const map = await readProject('layouts/' + name + '.json');
  test(name + ': all rooms, enemies and destination reachable with player clearance', () => {
    assert.equal(map.eventSheet,'Gameplay');
    assert.equal(map.unboundedScrolling,false);
    const items = map.layers[0].instances;
    const walls = items.filter(o=>['wall_upper','invisible_wall'].includes(o.type)).map(o=>o.world);
    const open = (x,y) => x>=0 && x<map.width && y>=0 && y<map.height && walls.every(w=>{
      const left=w.x-w.width*w.originX, top=w.y-w.height*w.originY;
      return x+26<=left || x-26>=left+w.width || y+12<=top || y-12>=top+w.height;
    });
    const gates=items.filter(o=>o.type==='Portcullis');
    assert.equal(gates.length,index===2?3:2);
    for(const {world:g} of gates){
      const segments=walls.filter(w=>w.x===g.x && w.width===36);
      assert.ok(segments.some(w=>w.y+w.height/2===g.y-g.height/2));
      assert.ok(segments.some(w=>w.y-w.height/2===g.y+g.height/2));
    }
    const spawn = items.find(o=>o.type==='collisionbox').world;
    const queue=[[spawn.x,spawn.y]], visited=new Set();
    for (const [x,y] of queue) {
      if (visited.has(x+','+y) || !open(x,y)) continue;
      visited.add(x+','+y);
      queue.push([x+32,y],[x-32,y],[x,y+32],[x,y-32]);
    }
    const foes=items.filter(o=>o.type==='EnemyBody');
    assert.equal(foes.length,[6,8,7][index]);
    assert.equal(new Set(foes.map(o=>o.instanceVariables.SpriteType)).size,index===2?3:2);
    const exits=items.filter(o=>o.type==='Stairway');
    assert.equal(exits.length,index===2?0:1);
    for(const o of [...foes,...exits,...items.filter(o=>o.type==='Princess')]) assert.ok(visited.has(o.world.x+','+o.world.y));
    assert.ok(visited.has((map.width-192)+',576'));
  });
}

for (const type of ['Player','enemy_ogre','enemy_slime','enemy_witch','Princess','floor1','wall_left','wall_right','wall_low','wall_upper']) {
  const {animations,image}=await readProject('objectTypes/'+type+'.json');
  const frames=[];
  if (image) frames.push([type,image]);
  else for (const anim of [animations,...animations.subfolders].flatMap(folder=>folder.items)) {
    anim.frames.forEach((frame,i)=>frames.push([type.toLowerCase()+'-'+anim.name.toLowerCase()+'-'+String(i).padStart(3,'0'),frame]));
  }
  const files=await Promise.all(frames.map(([name])=>fs.readFile(path.join(root,'game/images',name+'.png'))));
  test(type+': texture dimensions and anchors',()=>{
    assert.ok(files.length);
    frames.forEach(([,frame],i)=>{
      assert.equal(files[i].readUInt32BE(16),frame.width);
      assert.equal(files[i].readUInt32BE(20),frame.height);
      if (!image) assert.deepEqual([frame.width*frame.originX,frame.height*frame.originY],[32,56]);
    });
  });
}

console.log('Completed ' + passed + ' regression scenarios plus JSON geometry checks. Construct Preview is still required.');
