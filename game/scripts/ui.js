import { getEntityState } from "./entityState.js";
export function updateEntityBar(runtime, entity, barType, offsetX, offsetY) {
  const state = getEntityState(entity);
  let frame = (state.BarUid != null ? runtime.getInstanceByUid(state.BarUid) : null);
  let fill = (state.FillUid != null ? runtime.getInstanceByUid(state.FillUid) : null);
  if (!frame) {
    frame = runtime.objects[barType].createInstance("HealthUI", entity.x, entity.y);
    state.BarUid = frame.uid;
    frame.width = 120;
    frame.height = 18;
    frame.isVisible = true;
    frame.isCollisionEnabled = false;
    state.MaxHP ??= Math.max(1, entity.instVars.HP ?? 100);
    state.DisplayHP = entity.instVars.HP ?? state.MaxHP;
  }
  if (!fill) {
    fill = runtime.objects.HealthFill.createInstance("HealthUI", entity.x, entity.y);
    state.FillUid = fill.uid;
    fill.width = 120;
    fill.height = 18;
    fill.isCollisionEnabled = false;
    fill.createMesh(2, 2);
  }
  frame.isVisible = true;
  frame.x = fill.x = entity.x + offsetX;
  frame.y = fill.y = entity.y + offsetY;
  const hp = Math.max(0, entity.instVars.HP ?? state.MaxHP);
  state.DisplayHP += (hp - state.DisplayHP) * (1 - Math.exp(-12 * runtime.dt));
  const percent = Math.min(1, Math.max(0, state.DisplayHP / state.MaxHP));
  // Match geometry and UVs: crop the fill texture instead of squeezing its artwork.
  const edge = (6 + 104 * percent) / 120;
  fill.setMeshPoint(1, 0, { x: edge, y: 0, u: edge, v: 0 });
  fill.setMeshPoint(1, 1, { x: edge, y: 1, u: edge, v: 1 });
  fill.isVisible = percent > 0.001;
  const target = barType === "EnemyHPbar" ? 1 : runtime.gameTime - (state.LastDamageTime ?? 0) > 3 ? 0.65 : 1;
  frame.opacity += (target - frame.opacity) * (1 - Math.exp(-5 * runtime.dt));
  fill.opacity = frame.opacity;
}
export function hideEntityBar(runtime, entity) {
  const state = getEntityState(entity);
  for (const uid of [state.BarUid, state.FillUid]) {
    const instance = (uid != null ? runtime.getInstanceByUid(uid) : null);
    if (instance) instance.isVisible = false;
  }
}
export function destroyEntityBar(runtime, entity) {
  const state = getEntityState(entity);
  for (const uid of [state.BarUid, state.FillUid]) {
    const instance = (uid != null ? runtime.getInstanceByUid(uid) : null);
    if (instance) instance.destroy();
  }
  state.BarUid = state.FillUid = 0;
}
