import { getEntityState } from "./entityState.js";
import { CONFIG } from "./config.js";
import { damagePlayer } from "./health.js";

export function updateEnemy(runtime, cb, sprite, player, hitbox) {
  const pf = cb.behaviors.Pathfinding;
  if (player._isDead) {
    pf.stop();
    if (cb.instVars.State !== "idle") {
      cb.instVars.State = "idle";
      if (sprite) sprite.setAnimation("Idle", "beginning");
    }
    return;
  }
  const dist = Math.hypot(player.x - cb.x, player.y - cb.y);

  const ATTACK_DURATION = getEntityState(cb).AttackDuration ?? CONFIG.ogreAttackDuration;
  const HIT_TIME_PERCENT = CONFIG.ogreHitFraction;
  const ATTACK_RANGE = CONFIG.ogreAttackRange;

  if (cb.instVars.State === "idle") {
    if (sprite && sprite.animationName !== "Idle") sprite.setAnimation("Idle", "beginning");
    if (dist <= CONFIG.ogreDetectionRange) {
      cb.instVars.State = "massacre";
      cb.instVars.PathCooldown = 0;
      if (sprite) sprite.setAnimation("Massacre", "beginning");
    }
    return;
  }

  if (cb.instVars.State === "massacre") {
    if (dist <= ATTACK_RANGE) {
      cb.instVars.State = "attack";
      getEntityState(cb).AttackTimer = ATTACK_DURATION;
      getEntityState(cb).HitTimer = ATTACK_DURATION * HIT_TIME_PERCENT;
      getEntityState(cb).HasHit = false;
      pf.stop();
      if (sprite) sprite.setAnimation("Attack", "beginning");
      return;
    }

    if (sprite && sprite.animationName !== "Massacre") sprite.setAnimation("Massacre", "beginning");

    cb.instVars.PathCooldown -= runtime.dt;
    if (cb.instVars.PathCooldown <= 0) {
      cb.instVars.PathCooldown = CONFIG.ogrePathInterval;
      if (getEntityState(cb).pathPending) return;
      getEntityState(cb).pathPending = true;
      pf.findPath(player.x, player.y).then((result) => {
        if (runtime.getInstanceByUid(cb.uid) === cb && !player._isDead && cb.instVars.State === "massacre" && result) pf.startMoving();
      }).catch(() => {
        // Retry on the next path interval.
      }).finally(() => { getEntityState(cb).pathPending = false; });
    }
  }

  if (cb.instVars.State === "attack") {
    getEntityState(cb).AttackTimer -= runtime.dt;
    getEntityState(cb).HitTimer -= runtime.dt;

    if (!getEntityState(cb).HasHit && getEntityState(cb).HitTimer <= 0) {
      getEntityState(cb).HasHit = true;
      if (Math.hypot(player.x - cb.x, player.y - cb.y) <= ATTACK_RANGE + 20) {
        damagePlayer(runtime, player, CONFIG.ogreDamage);
      }
    }

    if (getEntityState(cb).AttackTimer <= 0) {
      cb.instVars.State = "massacre";
      cb.instVars.PathCooldown = 0.5;
    }
    return;
  }
}

