import { getEntityState } from "./entityState.js";
import { updateTimers } from "./timers.js";
import { CONFIG } from "./config.js";
import { updateEntityBar } from "./ui.js";
import { updateEnemy } from "./enemyAI.js";
import { tryAttack } from "./combat.js";

// Compatibility bridge for existing Construct event sheets.
globalThis.tryAttack = tryAttack;

runOnStartup(runtime => {
  runtime.addEventListener("tick", () => {
    updateTimers(runtime);
    const player = runtime.objects.Player.getFirstInstance();
    const glowing = runtime.objects.glowing.getFirstInstance();
    if (!player) return;

    if (player._isDead) {
      player._deathTimer -= runtime.dt;
      player.opacity = Math.max(0, player._deathTimer / CONFIG.deathFadeSeconds);
      if (glowing) glowing.opacity = Math.max(0, player._deathTimer / CONFIG.deathFadeSeconds);

      const pBar = getEntityState(player).BarUid ? runtime.getInstanceByUid(getEntityState(player).BarUid) : null;
      if (pBar) pBar.opacity = 0;
    } else {
      updateEntityBar(runtime, player, "PlayerHPbar", 0, -70);
    }

    for (const cb of runtime.objects.enemy_ogre_cb.getAllInstances()) {
      const sprite = cb.instVars.SpriteUid ? runtime.getInstanceByUid(cb.instVars.SpriteUid) : null;
      const hitbox = cb.instVars.HBUid ? runtime.getInstanceByUid(cb.instVars.HBUid) : null;

      if (cb.instVars.State === "dead") {
        cb._deathTimer -= runtime.dt;

        if (sprite) {
          sprite.x = cb.x;
          sprite.y = cb.y;
          sprite.opacity = Math.max(0, cb._deathTimer / CONFIG.deathFadeSeconds);
        }
        if (hitbox) hitbox.opacity = 0;

        const bar = getEntityState(cb).BarUid ? runtime.getInstanceByUid(getEntityState(cb).BarUid) : null;
        if (bar) bar.opacity = 0;

        if (cb._deathTimer <= 0) {
          if (sprite) sprite.destroy();
          if (hitbox) hitbox.destroy();
          if (bar) bar.destroy();
          cb.destroy();
        }
        continue;
      }

      if (cb.instVars.PrevX === undefined) cb.instVars.PrevX = cb.x;

      updateEnemy(runtime, cb, sprite, player, hitbox);
      updateEntityBar(runtime, cb, "EnemyHPbar", 0, -100);

      if (sprite) {
        sprite.x = cb.x;
        sprite.y = cb.y;

        if (hitbox) {
          hitbox.x = cb.x;
          hitbox.y = cb.y;
        }

        let dx = cb.x - cb.instVars.PrevX;
        if (cb.instVars.State === "attack") {
          dx = player.x - cb.x;
        }

        if (dx > 0.1) sprite.width = -Math.abs(sprite.width);
        else if (dx < -0.1) sprite.width = Math.abs(sprite.width);

        cb.instVars.PrevX = cb.x;
      }
    }
  });
});

