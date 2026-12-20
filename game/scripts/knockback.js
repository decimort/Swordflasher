import { getEntityState } from "./entityState.js";

// Small steps prevent tunnelling. Stop at a solid, including another enemy.
export function displace(entity, dx, dy) {
  const steps = Math.ceil(Math.hypot(dx, dy) / 4);
  for (let i = 0; i < steps; i++) {
    const { x, y } = entity;
    entity.x += dx / steps;
    entity.y += dy / steps;
    if (entity.testOverlapSolid()) {
      entity.x = x;
      entity.y = y;
      return false;
    }
  }
  return true;
}

export function pushEnemy(entity, player, angle, definition) {
  if (entity.instVars.State === "dead" || !definition.knockback) return;
  const state = getEntityState(entity);
  // A committed strike can still be dodged or stopped with a killing blow.
  if (entity.instVars.State === "attack" && state.HitTimer > 0 && state.HitTimer <= 0.18) return;
  const dx = entity.x - player.x, dy = entity.y - player.y;
  const direction = dx || dy ? Math.atan2(dy, dx) : angle;
  entity.behaviors.Pathfinding?.stop();
  entity.instVars.State = "idle";
  state.hopTime = 0;
  state.lift = 0;
  state.push = { x: Math.cos(direction), y: Math.sin(direction), elapsed: 0 };
}

// Dead bodies have no collisions. Sweep their landing point against scenery only.
export function updateFall(runtime, entity, definition) {
  const state = getEntityState(entity);
  const fall = state.fall;
  if (!fall || fall.elapsed >= 1) return;
  const prev = fall.elapsed;
  fall.elapsed = Math.min(1, prev + runtime.dt / 0.34);
  state.lift = fall.lift * (1-fall.elapsed) + 22*Math.sin(Math.PI*fall.elapsed);
  if (fall.blocked) return;
  const distance = definition.deathDistance * ((1-prev)**2 - (1-fall.elapsed)**2);
  const walls = ["wall_upper","invisible_wall","Portcullis"].flatMap(name =>
    runtime.objects[name]?.getAllInstances() ?? []);
  const steps = Math.ceil(distance/4);
  for (let i=0; i<steps; i++) {
    const x = entity.x + fall.x*distance/steps, y = entity.y + fall.y*distance/steps;
    if (walls.some(w => w.isCollisionEnabled !== false &&
      Math.abs(x-w.x-(0.5-w.originX)*w.width) < (entity.width+w.width)/2 &&
      Math.abs(y-w.y-(0.5-w.originY)*w.height) < (entity.height+w.height)/2)) {
      fall.blocked = true;
      return;
    }
    entity.x = x;
    entity.y = y;
  }
}

export function updatePush(entity, dt, definition) {
  const state = getEntityState(entity);
  const push = state.push;
  if (!push) return false;
  const prev = push.elapsed;
  push.elapsed = Math.min(1, prev + dt / definition.pushDuration);
  const step = definition.knockback * ((1 - prev) ** 2 - (1 - push.elapsed) ** 2);
  if (!displace(entity, push.x * step, push.y * step) || push.elapsed >= 1) state.push = null;
  return true;
}
