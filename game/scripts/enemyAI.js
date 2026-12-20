import { damagePlayer } from "./health.js";
import { getEntityState } from "./entityState.js";
function animate(sprite, name) {
  if (sprite && sprite.animationName !== name) sprite.setAnimation(name, "beginning");
}
export function updateEnemy(runtime, entity, sprite, player, definition) {
  const state = getEntityState(entity);
  const pf = entity.behaviors.Pathfinding;
  if (!pf || entity.instVars.State === "dead") return;
  state.lift = 0;
  if (player._isDead) {
    pf.stop();
    entity.instVars.State = "idle";
    animate(sprite, definition.animations.idle);
    return;
  }
  const light = runtime.objects.glowing.getFirstInstance();
  // Detect the centre of the torso, not the feet. Follow the attack pulse.
  const lit = state.summoned || light && light.opacity > 0 && Math.hypot(
    (entity.x - light.x) / Math.max(1, Math.abs(light.width) / 2),
    (entity.y + definition.hurtboxOffsetY - light.y) / Math.max(1, Math.abs(light.height) / 2)
  ) <= 1;
  if (lit) state.alertUntil = runtime.gameTime + 2.5;
  const distance = Math.hypot(player.x - entity.x, player.y - entity.y);
  if (entity.instVars.State === "idle") {
    animate(sprite, definition.animations.idle);
    if (lit || distance <= definition.attackRange) {
      entity.instVars.State = "massacre";
      entity.instVars.PathCooldown = 0;
    } else return;
  }
  if (entity.instVars.State === "massacre") {
    if (distance <= definition.attackRange) {
      entity.instVars.State = "attack";
      state.AttackTimer = definition.attackDuration;
      state.HitTimer = definition.attackDuration * definition.hitFraction;
      state.HasHit = false;
      pf.stop();
      if (sprite) sprite.setAnimation(definition.animations.attack, "beginning");
      return;
    }
    if (!lit && runtime.gameTime >= (state.alertUntil ?? 0)) {
      pf.stop();
      entity.instVars.State = "idle";
      animate(sprite, definition.animations.idle);
      return;
    }
    if (definition.hopDuration) {
      const cycle = definition.hopDuration + definition.hopDelay;
      state.hopTime = ((state.hopTime ?? 0) + runtime.dt) % cycle;
      if (state.hopTime < definition.hopDelay) {
        pf.stop();
        animate(sprite, definition.animations.idle);
        return;
      }
      state.lift = 22 * Math.sin(Math.PI * (state.hopTime - definition.hopDelay) / definition.hopDuration);
    }
    animate(sprite, definition.animations.walk);
    // Move immediately in clear space. Keep pathfinding for blocked routes.
    if (!pf.isMoving && runtime.dt > 0) {
      const travel = Math.min(distance - definition.attackRange, definition.runSpeed * runtime.dt);
      const dx = (player.x - entity.x) / distance;
      const dy = (player.y - entity.y) / distance;
      let remaining = travel;
      while (remaining > 0) {
        const step = Math.min(remaining, 6);
        const x = entity.x, y = entity.y;
        entity.x += dx * step;
        entity.y += dy * step;
        if (entity.testOverlapSolid()) {
          entity.x = x;
          entity.y = y;
          break;
        }
        remaining -= step;
      }
      if (remaining <= 0) return;
    }
    entity.instVars.PathCooldown -= runtime.dt;
    if (entity.instVars.PathCooldown <= 0 && !state.pathPending) {
      entity.instVars.PathCooldown = definition.pathInterval;
      state.pathPending = true;
      pf.findPath(player.x, player.y).then(found => {
        if (runtime.getInstanceByUid(entity.uid) === entity && !player._isDead && entity.instVars.State === "massacre" && found) pf.startMoving();
      }).catch(() => {
        // Retry on the next interval.
      }).finally(() => { state.pathPending = false; });
    }
    return;
  }
  if (entity.instVars.State === "attack") {
    state.AttackTimer -= runtime.dt;
    state.HitTimer -= runtime.dt;
    if (!state.HasHit && state.HitTimer <= 0) {
      state.HasHit = true;
      if (distance <= definition.attackRange + 20) damagePlayer(runtime, player, definition.damage);
    }
    if (state.AttackTimer <= 0) {
      entity.instVars.State = "massacre";
      entity.instVars.PathCooldown = 0;
    }
  }
}
