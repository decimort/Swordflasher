import { cleared } from "./encounters.js";
import { getEntityState } from "./entityState.js";

export const FLOORS = ["Gameplay", "Floor2", "Floor3"];
const transfers = new WeakMap();

export function enterFloor(runtime) {
  const player = runtime.objects.Player.getFirstInstance();
  if (!player) return;
  const index = FLOORS.indexOf(runtime.layout?.name);
  const transfer = transfers.get(runtime);
  transfers.delete(runtime);
  if (index < 0) return;
  const state = getEntityState(player);
  if (transfer?.target === FLOORS[index]) {
    player.instVars.HP = transfer.hp;
    state.DisplayHP = transfer.hp;
  }
  state.lightWidth = 512 * (1 + index * 0.2);
  state.lightHeight = 453.12 * (1 + index * 0.2);
}

export function checkExit(runtime, player) {
  const index = FLOORS.indexOf(runtime.layout?.name);
  const next = FLOORS[index + 1] ?? "Ending";
  if (index < 0 || !next || player._isDead || transfers.has(runtime)) return;
  if (!cleared(runtime)) return;
  const gate = (next === "Ending" ? runtime.objects.Princess : runtime.objects.Stairway).getFirstInstance();
  if (!gate || Math.abs(player.x - gate.x) > 54 || Math.abs(player.y - gate.y) > 48) return;
  transfers.set(runtime, { target: next, hp: player.instVars.HP });
  runtime.goToLayout(next);
}
