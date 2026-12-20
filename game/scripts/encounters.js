import { enemies } from "./enemyRegistry.js";
import { getEntityState } from "./entityState.js";
import { spawnEnemies } from "./enemySpawner.js";

const runs = new WeakMap();
const waves = [
  ["enemy_slime", "enemy_slime"],
  ["enemy_ogre", "enemy_slime"],
  ["enemy_slime", "enemy_ogre", "enemy_slime"]
];

function placeInRoom(run, body) {
  const state = getEntityState(body);
  // A knockback or retreat must never change which door the enemy guards.
  state.room ??= run.gates.filter(g => body.x > g.x).length;
  return state.room;
}

export function startRooms(runtime) {
  const gates = [...runtime.objects.Portcullis.getAllInstances()].sort((a,b) => a.x - b.x);
  const run = { gates, wave: 0, phase: "waiting", remaining: 0 };
  const camera = runtime.objects.collisionbox.getFirstInstance().behaviors["СледитьЗа"];
  if (camera) camera.isEnabled = false;
  runs.set(runtime, run);
  for (const { entity, definition } of enemies(runtime)) {
    placeInRoom(run, entity);
    if (definition.id === "witch") {
      run.boss = entity;
      const state = getEntityState(entity);
      state.shielded = true;
      state.lift = 68;
      entity.behaviors.Pathfinding.isEnabled = false;
    }
  }
}

function summon(runtime, run, player) {
  const boss = run.boss;
  const points = [[-340,-180],[340,180],[0,330],[0,-330],[-340,180],[340,-180]]
    .map(([dx,dy]) => ({x:boss.x+dx,y:boss.y+dy}))
    .filter(p => Math.hypot(p.x-player.x,p.y-player.y) > 160);
  const group = waves[run.wave];
  for (let i=0; i<group.length; i++) {
    const minion = runtime.objects.EnemyBody.createInstance("world", points[i].x, points[i].y);
    Object.assign(minion.instVars, {SpriteType:group[i], State:"idle", SpriteUid:0, HBUid:0});
    const state = getEntityState(minion);
    state.room = getEntityState(boss).room;
    state.summoned = true;
  }
  spawnEnemies(runtime);
  run.phase = "wave";
}

function witch(runtime, run, player, targets) {
  const boss = run.boss;
  const state = getEntityState(boss);
  const sprite = runtime.getInstanceByUid(boss.instVars.SpriteUid);
  if (run.phase === "waiting" && !targets.length) summon(runtime, run, player);
  else if (run.phase === "wave" && !targets.length) {
    run.phase = "vulnerable";
    run.hp = boss.instVars.HP;
    run.until = runtime.gameTime + 9;
    state.shielded = false;
  }
  const grounded = run.phase === "vulnerable";
  const height = grounded ? 0 : 68 + 10 * Math.sin(runtime.gameTime * 3);
  state.lift += (height - state.lift) * Math.min(1, runtime.dt * 12);
  const pose = grounded ? "Fallen" : "Idle";
  if (sprite && sprite.animationName !== pose) sprite.setAnimation(pose, "beginning");
  if (grounded) targets.push(boss);
}

const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
function followRoom(runtime, run, player, room) {
  const layout = runtime.layout;
  if (!layout.scrollTo) return;
  const left = run.gates[room-1], right = run.gates[room];
  const start = left?.x ?? 0, end = right?.x ?? layout.width;
  // Leave the bordering masonry visible. A small room stays centred.
  const half = Math.min(640, (end-start)/2);
  let x = clamp(player.x, start+half, end-half);
  for (const gate of [left,right]) {
    if (!gate || gate.isVisible) continue;
    const dx = Math.abs(player.x-gate.x), dy = Math.abs(player.y-gate.y);
    const blend = clamp(1-dx/420,0,1) * clamp(1-(dy-gate.height/2)/200,0,1);
    x += (player.x-x) * blend*blend*(3-2*blend);
  }
  layout.scrollTo(x, clamp(player.y-48,512,layout.height-512));
}

export function updateRooms(runtime, player) {
  const run = runs.get(runtime);
  if (!run || player._isDead) return;
  const room = run.gates.filter(g => player.x > g.x).length;
  const groups = Array.from({length:run.gates.length+1}, () => []);
  for (const {entity} of enemies(runtime)) {
    if (entity.instVars.State !== "dead") groups[placeInRoom(run, entity)].push(entity);
  }
  let locked = false;
  for (const [i, gate] of run.gates.entries()) {
    locked ||= groups[i].length > 0;
    gate.isVisible = locked;
    gate.isCollisionEnabled = locked;
    gate.behaviors.Solid.isEnabled = locked;
  }
  followRoom(runtime,run,player,room);
  run.remaining = groups.flat().length;
  const targets = groups[room].filter(e => e !== run.boss);
  const arena = groups[room].includes(run.boss);
  const boss = run.boss;
  if (run.phase === "vulnerable" && boss && groups.some(group => group.includes(boss))) {
    // Retreating must not extend the strike window or discard a successful hit.
    if (boss.instVars.HP < run.hp || runtime.gameTime >= run.until) {
      if (boss.instVars.HP < run.hp) run.wave++;
      const state = getEntityState(boss);
      state.shielded = true;
      if (!arena) {
        state.lift = 68;
        runtime.getInstanceByUid(boss.instVars.SpriteUid)?.setAnimation("Idle","beginning");
      }
      run.phase = "waiting";
    }
  }
  if (arena) witch(runtime, run, player, targets);
  const exit = runtime.objects.Stairway.getFirstInstance();
  if (exit) exit.isVisible = !run.remaining;
  let goal = run.gates[room] ?? exit ?? runtime.objects.Princess.getFirstInstance();
  let closest = Infinity;
  for (const e of targets) {
    const dist = Math.hypot(e.x-player.x, e.y-player.y);
    if (dist < closest) { goal = e; closest = dist; }
  }
  const marker = runtime.objects.Compass.getFirstInstance();
  marker.isVisible = !!goal && closest > 155;
  if (goal) {
    const angle = Math.atan2(goal.y-player.y, goal.x-player.x);
    marker.angle = angle;
    marker.x = player.x + 123*Math.cos(angle);
    marker.y = player.y - 48 + 123*Math.sin(angle);
    marker.colorRgb = targets.length ? [1,.42,.3] : [.55,1,.76];
    marker.moveToTop();
  }
  const hud = runtime.objects.RunStatus.getFirstInstance();
  const floor = runtime.layout.name === "Gameplay" ? 1 : Number(runtime.layout.name.slice(-1));
  const label = arena ? (run.phase === "vulnerable" ? "Strike" : "Wave"+(run.wave+1))
    : room === 3 ? "Rescue" : "F"+floor+"N"+Math.min(5,targets.length);
  if (hud.animationName !== label) hud.setAnimation(label, "beginning");
  hud.x = runtime.layout.scrollX;
  hud.y = runtime.layout.scrollY - 454;
  hud.moveToTop();
}

// Rooms are separated by a continuous wall except at the portcullis.
export function blockedByPartition(runtime, from, to) {
  for (const gate of runs.get(runtime)?.gates ?? []) {
    if (gate.x <= Math.min(from.x,to.x) || gate.x >= Math.max(from.x,to.x)) continue;
    const y = from.y + (to.y-from.y)*(gate.x-from.x)/(to.x-from.x);
    if (gate.isVisible || Math.abs(y-gate.y) >= gate.height/2) return true;
  }
  return false;
}

export function cleared(runtime) {
  return runs.get(runtime)?.remaining === 0;
}
