import { blockedByPartition } from "./encounters.js";
import { pushEnemy } from "./knockback.js";
import { CONFIG } from "./config.js";
import { damageEnemy } from "./health.js";
import { schedule } from "./timers.js";
import { enemies } from "./enemyRegistry.js";
import { getEntityState } from "./entityState.js";
export function tryAttack(runtime, player) {
  if (!player || player._isDead) return false;
  const state = getEntityState(player);
  if (runtime.gameTime < (state.nextAttackTime ?? 0)) return false;
  state.nextAttackTime = runtime.gameTime + CONFIG.playerAttackCooldown;
  const mx = runtime.mouse.getMouseX("world");
  const my = runtime.mouse.getMouseY("world");
  const angle = Math.atan2(my - (player.y - 55), mx - player.x);
  state.facing = mx < player.x ? -1 : 1;
  const sequence = state.actionSequence;
  schedule(runtime, player, CONFIG.attackHitTime, live => {
    if (live._isDead || getEntityState(live).actionSequence !== sequence) return;
    const hit = runtime.objects.Arrow.createInstance("world", live.x + Math.cos(angle) * CONFIG.attackOffset, live.y - 55 + Math.sin(angle) * CONFIG.attackOffset);
    hit.width = CONFIG.attackWidth;
    hit.height = CONFIG.attackHeight;
    hit.angle = angle;
    hit.isVisible = false;
    hit.isCollisionEnabled = true;
    const struck = new Set();
    const end = runtime.gameTime + CONFIG.attackWindow;
    function sample() {
      if (live._isDead || getEntityState(live).actionSequence !== sequence || runtime.gameTime >= end) {
        hit.destroy();
        return;
      }
      for (const { entity, definition } of enemies(runtime)) {
        if (entity.instVars.State === "dead" || struck.has(entity) || blockedByPartition(runtime, live, entity)) continue;
        const hurtbox = runtime.getInstanceByUid(entity.instVars.HBUid);
        if (hurtbox && hit.testOverlap(hurtbox)) {
          struck.add(entity);
          damageEnemy(runtime, entity, CONFIG.playerDamage);
          pushEnemy(entity, live, angle, definition);
        }
      }
      schedule(runtime, hit, 0, sample);
    }
    sample();
  });
  return true;
}
