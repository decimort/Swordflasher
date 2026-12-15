import { damagePlayer } from "./health.js";
import { getEntityState } from "./entityState.js";
function animate(sprite, name) {
  if (sprite && sprite.animationName !== name) sprite.setAnimation(name, "beginning");
}
export function updateEnemy(runtime, entity, sprite, player, definition) {
  const state = getEntityState(entity);
  const pf = entity.behaviors.Pathfinding;
  if (!pf || entity.instVars.State === "dead") return;
  if (player._isDead) {
    pf.stop();
    entity.instVars.State = "idle";
    animate(sprite, definition.animations.idle);
    return;
  }
  const distance = Math.hypot(player.x - entity.x, player.y - entity.y);
  if (entity.instVars.State === "idle") {
    animate(sprite, definition.animations.idle);
    if (distance <= definition.detectionRange) {
      entity.instVars.State = "massacre";
      entity.instVars.PathCooldown = 0;
    }
    return;
  }
  if (entity.instVars.State === "massacre") {
    if (distance <= definition.attackRange) {
      entity.instVars.State = "attack";
      state.AttackTimer = definition.attackDuration;
      state.HitTimer = definition.attackDuration * definition.hitFraction;
      state.HasHit = false;
      pf.stop();
      animate(sprite, definition.animations.attack);
      return;
    }
    animate(sprite, definition.animations.walk);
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
