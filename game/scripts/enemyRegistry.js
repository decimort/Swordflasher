import { getEntityState } from "./entityState.js";

// Add a descriptor to reuse spawning, health, melee hits, UI and cleanup.
// Supply updateAI for a different behavior; the default is melee chase.
export const ENEMY_TYPES = [{
  id: "ogre", colliderType: "enemy_ogre_cb", spriteType: "enemy_ogre", hitboxType: "hitbox1",
  maxHP: 100, spriteScale: 3, facesLeft: true, colliderWidth: 72, colliderHeight: 36,
  hurtboxWidth: 100, hurtboxHeight: 130, hurtboxOffsetY: -62, barOffsetY: -175,
  damage: 15, attackDuration: 1.4, hitFraction: 0.6, attackRange: 96,
  detectionRange: 500, pathInterval: 0.25,
  animations: { idle: "Idle", walk: "Massacre", attack: "Attack", dead: "death" }
}];

export function* enemies(runtime) {
  for (const definition of ENEMY_TYPES) {
    const type = runtime.objects[definition.colliderType];
    if (!type) continue;
    for (const entity of type.getAllInstances()) {
      getEntityState(entity).definition = definition;
      yield { entity, definition };
    }
  }
}
