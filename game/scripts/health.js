import { CONFIG } from "./config.js";
import { getEntityState } from "./entityState.js";
import { schedule } from "./timers.js";

export function disableAllBehaviors(entity) {
  for (const behavior of Object.values(entity.behaviors)) {
    if (behavior && typeof behavior.isEnabled !== "undefined") behavior.isEnabled = false;
  }
}

export function applyDamage(runtime, entity, damage) {
  if (entity._isDead || entity.instVars.State === "dead") return false;
  if (!Number.isFinite(damage) || damage <= 0) return false;
  entity.instVars.HP = Math.max(0, (entity.instVars.HP ?? 100) - damage);
  getEntityState(entity).LastDamageTime = runtime.gameTime;
  return true;
}

function flash(runtime, entity, isDead) {
  entity.colorRgb = [1, 0.4, 0.4];
  schedule(runtime, entity, 0.1, live => {
    if (!isDead()) live.colorRgb = [1, 1, 1];
  });
}

export function damagePlayer(runtime, player, damage) {
  if (!applyDamage(runtime, player, damage)) return;
  flash(runtime, player, () => player._isDead);
  if (player.instVars.HP > 0) return;
  player._isDead = true;
  player._deathTimer = CONFIG.deathFadeSeconds;
  player.instVars.State = "dead";
  disableAllBehaviors(player);
  getEntityState(player).pendingAction = null;
  getEntityState(player).actionSequence = (getEntityState(player).actionSequence ?? 0) + 1;
  const body = runtime.objects.collisionbox.getFirstInstance();
  if (body) {
    body.isCollisionEnabled = false;
    body.behaviors["8Направлений"].stop();
    for (const name of ["8Направлений", "НастраиваемоеДвижение"]) {
      const behavior = body.behaviors[name];
      if (behavior) behavior.isEnabled = false;
    }
  }
  player.setAnimation("death", "beginning");
  player.colorRgb = [1, 1, 1];
}

export function damageEnemy(runtime, entity, damage) {
  if (getEntityState(entity).shielded || !applyDamage(runtime, entity, damage)) return;
  const sprite = entity.instVars.SpriteUid ? runtime.getInstanceByUid(entity.instVars.SpriteUid) : null;
  getEntityState(entity).flashUntil = runtime.gameTime + 0.1;
  if (entity.instVars.HP > 0) return;
  entity.instVars.State = "dead";
  const state = getEntityState(entity);
  const def = state.definition;
  entity._deathTimer = def?.fallTime ?? CONFIG.deathFadeSeconds;
  if (def?.deathDistance) {
    const player = runtime.objects.Player.getFirstInstance();
    const angle = Math.atan2(entity.y-player.y, entity.x-player.x);
    state.fall = { x: Math.cos(angle), y: Math.sin(angle), elapsed: 0, lift: state.lift ?? 0 };
  }
  disableAllBehaviors(entity);
  if (entity.behaviors.Solid) entity.behaviors.Solid.isEnabled = false;
  entity.isCollisionEnabled = false;
  if (sprite) {
    sprite.isCollisionEnabled = false;
    disableAllBehaviors(sprite);
    sprite.setAnimation(getEntityState(entity).definition?.animations.dead ?? "death", "beginning");
    sprite.colorRgb = [1, 1, 1];
  }
  const hitbox = entity.instVars.HBUid ? runtime.getInstanceByUid(entity.instVars.HBUid) : null;
  if (hitbox && hitbox !== entity) { hitbox.isCollisionEnabled = false; hitbox.destroy(); }
  entity.instVars.HBUid = 0;
}
