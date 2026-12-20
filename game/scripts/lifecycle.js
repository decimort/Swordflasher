import { CONFIG } from "./config.js";
import { getEntityState } from "./entityState.js";
import { hideEntityBar } from "./ui.js";
export function updatePlayerDeath(runtime, player) {
  if (!player._isDead) return false;
  const state = getEntityState(player);
  player._deathTimer = Math.max(0, player._deathTimer - runtime.dt);
  const opacity = Math.min(1, player._deathTimer / CONFIG.deathFadeSeconds);
  player.opacity = opacity;
  const light = runtime.objects.glowing.getFirstInstance();
  if (light) light.opacity = opacity;
  hideEntityBar(runtime, player);
  const hud = runtime.objects.RunStatus?.getFirstInstance();
  if (hud) {
    if (hud.animationName !== "Defeat") hud.setAnimation("Defeat", "beginning");
    hud.x = runtime.layout.scrollX;
    hud.y = runtime.layout.scrollY;
    hud.width = 820;
    hud.height = 112;
    hud.moveToTop();
    runtime.objects.Compass.getFirstInstance().isVisible = false;
  }
  if (player._deathTimer <= 0 && !state.respawnQueued) {
    state.respawnQueued = true;
    runtime.goToLayout(CONFIG.firstLevel);
  }
  return true;
}
