import { enemies } from "./enemyRegistry.js";
import { getEntityState } from "./entityState.js";
export function spawnEnemies(runtime) {
  for (const { entity, definition } of enemies(runtime)) {
    if (entity.instVars.State === "dead") continue;
    const state = getEntityState(entity);
    if (!state.initialized) {
      entity.instVars.HP = definition.maxHP;
      state.initialized = true;
    }
    const oldSprite = entity.instVars.SpriteUid ? runtime.getInstanceByUid(entity.instVars.SpriteUid) : null;
    const oldHitbox = entity.instVars.HBUid ? runtime.getInstanceByUid(entity.instVars.HBUid) : null;
    const sprite = oldSprite ?? runtime.objects[definition.spriteType].createInstance("world", entity.x, entity.y);
    const hitbox = oldHitbox ?? runtime.objects[definition.hitboxType].createInstance("world", entity.x, entity.y + definition.hurtboxOffsetY);
    entity.instVars.SpriteUid = sprite.uid;
    entity.instVars.HBUid = hitbox.uid;
    state.MaxHP = definition.maxHP;
    state.DisplayHP = entity.instVars.HP;
    state.PrevX = entity.x;
    entity.width = definition.colliderWidth;
    entity.height = definition.colliderHeight;
    entity.isVisible = false;
    entity.isCollisionEnabled = true;
    if (entity.behaviors.Solid) entity.behaviors.Solid.isEnabled = true;
    sprite.isVisible = true;
    sprite.isCollisionEnabled = false;
    hitbox.isVisible = false;
    hitbox.isCollisionEnabled = true;
    hitbox.width = definition.hurtboxWidth;
    hitbox.height = definition.hurtboxHeight;
    if (!oldSprite) sprite.setAnimation(definition.animations.idle, "beginning");
  }
}
globalThis.ogre_spawn = spawnEnemies;
