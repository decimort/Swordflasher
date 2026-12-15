import { getEntityState } from "./entityState.js";
export function updateEntityBar(runtime, entity, barObjName, offsetX, offsetY) {
  if (!getEntityState(entity).BarUid || getEntityState(entity).BarUid === 0) {
    const bar = runtime.objects[barObjName].createInstance("world", entity.x + offsetX, entity.y + offsetY);
    getEntityState(entity).BarUid = bar.uid;
    getEntityState(entity).MaxHP = getEntityState(entity).MaxHP ?? 100;
    getEntityState(entity).DisplayHP = entity.instVars.HP ?? 100;
  }

  const bar = runtime.getInstanceByUid(getEntityState(entity).BarUid);
  if (!bar) return;

  bar.x = entity.x + offsetX;
  bar.y = entity.y + offsetY;

  const realHP = entity.instVars.HP ?? 100;
  const displayHP = getEntityState(entity).DisplayHP ?? realHP;
  getEntityState(entity).DisplayHP = displayHP + (realHP - displayHP) * Math.min(1, 10 * runtime.dt);

  const baseWidth = 100;
  let hpPercent = Math.min(1, Math.max(0, getEntityState(entity).DisplayHP / Math.max(1, getEntityState(entity).MaxHP)));

  bar.width = baseWidth * hpPercent;
  bar.colorRgb = [1, 0.2, 0.2];

  const lastHit = getEntityState(entity).LastDamageTime ?? 0;
  let targetOpacity = (runtime.gameTime - lastHit > 3) ? 0.3 : 1.0;
  bar.opacity += (targetOpacity - bar.opacity) * Math.min(1, 5 * runtime.dt);
}

