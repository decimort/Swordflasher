import fs from 'node:fs/promises';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const context = vm.createContext({ runOnStartup: () => {} });
const modules = new Map();
async function load(name) {
  if (modules.has(name)) return modules.get(name);
  const module = new vm.SourceTextModule(await fs.readFile(path.join(root, 'game/scripts', name), 'utf8'), { context, identifier: name });
  modules.set(name, module);
  await module.link(specifier => load(path.posix.join(path.posix.dirname(name), specifier)));
  return module;
}
await (await load('main.js')).evaluate();
const health = modules.get('health.js').namespace;
const timers = modules.get('timers.js').namespace;
const state = modules.get('entityState.js').namespace;
const ai = modules.get('enemyAI.js').namespace;
const combat = modules.get('combat.js').namespace;
const ui = modules.get('ui.js').namespace;
const instances = new Map();
const body = { behaviors: { '8Направлений': { isEnabled: true }, 'НастраиваемоеДвижение': { isEnabled: true }, camera: { isEnabled: true } } };
const runtime = { dt: 0.1, gameTime: 1, objects: { collisionbox: { getFirstInstance: () => body } }, getInstanceByUid: uid => instances.get(uid) };
// Reject undeclared writes, as Construct instance variables are not arbitrary JS state.
function variables(values) {
  return new Proxy(values, { set(target, key, value) { assert.ok(key in target, `Undeclared variable ${String(key)}`); target[key] = value; return true; } });
}
const player = { uid: 1, x: 0, y: 0, width: 10, instVars: variables({ HP: 30, State: 'idle' }), behaviors: {}, setAnimation(name) { this.animationName = name; } };
instances.set(1, player);
health.damagePlayer(runtime, player, 15);
assert.equal(player.instVars.HP, 15);
assert.equal(state.getEntityState(player).LastDamageTime, 1);
health.damagePlayer(runtime, player, 50);
assert.equal(player.instVars.HP, 0);
assert.equal(player.animationName, 'death');
assert.equal(body.behaviors['8Направлений'].isEnabled, false);
assert.equal(body.behaviors.camera.isEnabled, true);
assert.equal(health.applyDamage(runtime, player, 15), false);
timers.updateTimers(runtime);
assert.equal(player.animationName, 'death');

let destroyed = 0;
const sprite = { uid: 3, setAnimation(name) { this.animationName = name; } };
const hitbox = { uid: 4, destroy() { destroyed++; instances.delete(4); } };
instances.set(3, sprite); instances.set(4, hitbox);
const enemy = { uid: 2, x: 0, y: 0, instVars: variables({ HP: 25, State: 'idle', SpriteUid: 3, HBUid: 4, PathCooldown: 0 }), behaviors: { Pathfinding: { isEnabled: true, stop() {} } } };
instances.set(2, enemy);
health.damageEnemy(runtime, enemy, 25);
assert.equal(enemy.instVars.HP, 0);
assert.equal(enemy.instVars.State, 'dead');
assert.equal(enemy.behaviors.Pathfinding.isEnabled, false);
assert.equal(sprite.animationName, 'death');
health.damageEnemy(runtime, enemy, 25);
assert.equal(destroyed, 1);

let fired = false;
timers.schedule(runtime, sprite, 0.2, () => { fired = true; });
runtime.dt = 0; timers.updateTimers(runtime); assert.equal(fired, false);
instances.delete(3); runtime.dt = 1; timers.updateTimers(runtime); assert.equal(fired, false);

let stopped = 0;
const idleEnemy = { instVars: { State: 'massacre' }, behaviors: { Pathfinding: { stop() { stopped++; } } } };
ai.updateEnemy(runtime, idleEnemy, null, player, null);
assert.equal(stopped, 1); assert.equal(idleEnemy.instVars.State, 'idle');

let attacks = 0;
runtime.objects.Arrow = { createInstance() { attacks++; return { uid: 10, testOverlap: () => false }; } };
runtime.objects.enemy_ogre_cb = { getAllInstances: () => [] };
runtime.mouse = { getMouseX: () => 100, getMouseY: () => 0 };
combat.tryAttack(runtime, player); assert.equal(attacks, 0);
const alivePlayer = { x: 0, y: 0, width: 10 };
combat.tryAttack(runtime, alivePlayer); combat.tryAttack(runtime, alivePlayer); assert.equal(attacks, 1);

const bar = { opacity: 0 };
instances.set(8, bar);
const barOwner = { x: 0, y: 0, instVars: variables({ HP: 0 }) };
Object.assign(state.getEntityState(barOwner), { BarUid: 8, MaxHP: 100, DisplayHP: 100 });
runtime.dt = 1; ui.updateEntityBar(runtime, barOwner, 'EnemyHPbar', 0, 0);
assert.equal(bar.width, 0); assert.ok(bar.opacity >= 0 && bar.opacity <= 1);
console.log('PASS: module graph; declared variables; damage and death; movement stop; dead-target AI; pause and destroyed-instance timers; attack cooldown; HP smoothing.');
