import { CONFIG } from "./config.js";
import { damageEnemy } from "./health.js";
import { schedule } from "./timers.js";

export function tryAttack(runtime, player) {
  if (!player || player._isDead) return;

  const now = runtime.gameTime;
  if (now < (player.lastAttackTime ?? 0)) return;
  player.lastAttackTime = now + CONFIG.playerAttackCooldown;

  const mx = runtime.mouse.getMouseX("world");
  const my = runtime.mouse.getMouseY("world");
  const angle = Math.atan2(my - player.y, mx - player.x);

  player.width = (mx < player.x) ? -Math.abs(player.width) : Math.abs(player.width);

  const OFFSET = CONFIG.attackOffset;
  const arrow = runtime.objects.Arrow.createInstance(
    "world",
    player.x + Math.cos(angle) * OFFSET,
    player.y + Math.sin(angle) * OFFSET
  );

  arrow.angle = angle;

  schedule(runtime, arrow, 0.2, live => live.destroy());

  applyMeleeHit(runtime, arrow);
}

function applyMeleeHit(runtime, attackSprite) {
  const DAMAGE = CONFIG.playerDamage;

  for (const cb of runtime.objects.enemy_ogre_cb.getAllInstances()) {
    if (cb.instVars.State === "dead") continue;

    const hb = cb.instVars.HBUid ? runtime.getInstanceByUid(cb.instVars.HBUid) : cb;
    if (!hb) continue;
    if (!attackSprite.testOverlap(hb)) continue;

    damageEnemy(runtime, cb, DAMAGE);
  }
}
