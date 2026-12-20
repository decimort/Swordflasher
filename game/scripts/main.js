import { startRooms, updateRooms } from "./encounters.js";
import { enterFloor, checkExit } from "./floors.js";
import { updatePush, updateFall } from "./knockback.js";
import { installMenu } from "./menu.js";
import { CONFIG } from "./config.js";
import { getEntityState } from "./entityState.js";
import { updateTimers, clearTimers } from "./timers.js";
import { updateEntityBar, hideEntityBar, destroyEntityBar } from "./ui.js";
import { updateEnemy } from "./enemyAI.js";
import { enemies } from "./enemyRegistry.js";
import { spawnEnemies } from "./enemySpawner.js";
import { initializePlayer, updatePlayer, syncPlayerVisual, requestAction } from "./player.js";
import { updatePlayerDeath } from "./lifecycle.js";

globalThis.initializeGameplay = runtime => {
  clearTimers(runtime);
  initializePlayer(runtime);
  enterFloor(runtime);
  spawnEnemies(runtime);
  if (runtime.layout) startRooms(runtime);
};
globalThis.requestPlayerAction = requestAction;

runOnStartup(runtime => {
  installMenu(runtime);
  runtime.addEventListener("pretick", () => updatePlayer(runtime));
  runtime.addEventListener("beforeanylayoutend", () => clearTimers(runtime));
  runtime.addEventListener("tick2", () => {
    const player = runtime.objects.Player.getFirstInstance();
    if (!player) return;
    syncPlayerVisual(runtime);
    spawnEnemies(runtime);
    updateTimers(runtime);
    const dead = updatePlayerDeath(runtime, player);
    if (!dead) updateEntityBar(runtime, player, "PlayerHPbar", 0, -145);
    for (const { entity, definition } of enemies(runtime)) {
      const state = getEntityState(entity);
      const sprite = runtime.getInstanceByUid(entity.instVars.SpriteUid);
      const hurtbox = runtime.getInstanceByUid(entity.instVars.HBUid);
      if (entity.instVars.State === "dead") updateFall(runtime, entity, definition);
      else if (!updatePush(entity, runtime.dt, definition)) {
        (definition.updateAI ?? updateEnemy)(runtime, entity, sprite, player, definition);
      }
      if (sprite) {
        sprite.x = entity.x;
        sprite.y = entity.y - (state.lift ?? 0);
        sprite.width = sprite.imageWidth * definition.spriteScale * (state.facing ?? 1);
        sprite.height = sprite.imageHeight * definition.spriteScale;
      }
      if (hurtbox) { hurtbox.x = entity.x; hurtbox.y = entity.y + definition.hurtboxOffsetY; }
      if (entity.instVars.State === "dead") {
        entity._deathTimer = Math.max(0, entity._deathTimer - runtime.dt);
        if (sprite && !definition.fallTime) sprite.opacity = entity._deathTimer / CONFIG.deathFadeSeconds;
        hideEntityBar(runtime, entity);
        if (entity._deathTimer <= 0) {
          if (sprite && definition.fallTime && sprite.getAnimation("corpse")) {
            sprite.setAnimation("corpse","beginning");
            sprite.opacity = 0.82;
            const floor = runtime.objects.floor1?.getFirstInstance();
            if (floor) sprite.moveAdjacentToInstance(floor,true);
          } else if (sprite) sprite.destroy();
          if (hurtbox) hurtbox.destroy();
          destroyEntityBar(runtime, entity);
          entity.destroy();
        }
        continue;
      }
      if (sprite) sprite.colorRgb = runtime.gameTime < state.flashUntil ? [1, 0.4, 0.4] : [1, 1, 1];
      updateEntityBar(runtime, entity, "EnemyHPbar", 0, definition.barOffsetY - (state.lift ?? 0));
      const dx = entity.instVars.State === "attack" ? player.x - entity.x : entity.x - (state.PrevX ?? entity.x);
      if (Math.abs(dx) > 0.1) state.facing = (dx > 0 ? 1 : -1) * (definition.facesLeft ? -1 : 1);
      state.PrevX = entity.x;
    }
    updateRooms(runtime, player);
    checkExit(runtime, player);
    // Enemy creation and animation changes can alter Z-order. Enforce it last.
    syncPlayerVisual(runtime);
    for (const type of ["PlayerHPbar", "EnemyHPbar", "HealthFill"]) {
      for (const bar of runtime.objects[type].getAllInstances()) if (bar.isVisible) bar.moveToTop();
    }
  });
});
