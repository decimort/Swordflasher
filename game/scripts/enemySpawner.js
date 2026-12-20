import { enemyBodies, resolveEnemy } from "./enemyRegistry.js";
import { getEntityState } from "./entityState.js";

function bindAnimations(sprite, animations) {
  const idle = sprite.getAnimation(animations.idle) ? animations.idle : sprite.animationName;
  for (const key of Object.keys(animations)) {
    if (!sprite.getAnimation(animations[key])) animations[key] = idle;
  }
  sprite.setAnimation(idle, "beginning");
}

export function spawnEnemies(runtime) {
  for (const { entity, name } of enemyBodies(runtime)) {
    const state = getEntityState(entity);
    if (state.definition || entity.instVars.State === "dead") continue;
    const selected = entity.instVars.SpriteType;
    if (state.invalidSprite === selected && state.invalidSprite != null) continue;
    const def = resolveEnemy(entity, name);
    const visual = def && runtime.objects[def.spriteType];
    const target = def && runtime.objects[def.hitboxType];
    if (!visual?.getAnimation || !target?.createInstance || def.spriteType === name) {
      entity.isVisible = false;
      entity.isCollisionEnabled = false;
      if (entity.behaviors.Solid) entity.behaviors.Solid.isEnabled = false;
      state.invalidSprite = selected;
      console.warn("EnemyBody #" + entity.uid + ": check SpriteType " + selected);
      continue;
    }
    const sprite = visual.createInstance("world", entity.x, entity.y);
    const hitbox = target.createInstance("world", entity.x, entity.y + def.hurtboxOffsetY);
    bindAnimations(sprite, def.animations);
    entity.instVars.SpriteUid = sprite.uid;
    entity.instVars.HBUid = hitbox.uid;
    entity.instVars.HP = def.maxHP;
    entity.instVars.State = "idle";
    entity.instVars.PathCooldown = 0;
    Object.assign(state, { definition: def, MaxHP: def.maxHP, DisplayHP: def.maxHP, PrevX: entity.x });
    // Stable variation per spawn keeps pursuers from moving in lockstep.
    const pf = entity.behaviors.Pathfinding;
    if (def.id === "ogre" || def.id === "slime") {
      def.runSpeed = Math.round(def.runSpeed * (1 + ((entity.uid * 7) % 17 - 8) / 100));
      if (pf) pf.maxSpeed = def.runSpeed;
    }
    entity.width = def.colliderWidth;
    entity.height = def.colliderHeight;
    entity.isVisible = false;
    entity.isCollisionEnabled = true;
    if (entity.behaviors.Solid) entity.behaviors.Solid.isEnabled = true;
    sprite.isVisible = true;
    sprite.isCollisionEnabled = false;
    hitbox.isVisible = false;
    hitbox.isCollisionEnabled = true;
    hitbox.width = def.hurtboxWidth;
    hitbox.height = def.hurtboxHeight;
  }
}
globalThis.spawnEnemies = spawnEnemies;
