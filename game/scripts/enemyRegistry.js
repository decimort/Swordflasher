import { getEntityState } from "./entityState.js";

export const MELEE = {
  colliderType: "EnemyBody", hitboxType: "hitbox1",
  maxHP: 100, spriteScale: 4, facesLeft: true, colliderWidth: 72, colliderHeight: 36,
  hurtboxWidth: 100, hurtboxHeight: 130, hurtboxOffsetY: -62, barOffsetY: -175,
  knockback: 62, pushDuration: 0.16, damage: 15, attackDuration: 7/8, hitFraction: 3/7, attackRange: 106, lunge: 48,
  runSpeed: 320, pathInterval: 0.25,
  animations: { idle: "Idle", walk: "Walk", attack: "Attack", dead: "death" }
};

// Optional per-sprite overrides. Multiple sprites can share one collider type.
export const ENEMY_TYPES = [{
  id: "ogre", spriteType: "enemy_ogre", deathDistance: 90, fallTime: 0.75,
  animations: { walk: "Massacre" }
}, {
  id: "slime", deathDistance: 132, fallTime: 0.5, spriteType: "enemy_slime", maxHP: 50, damage: 8,
  colliderWidth: 48, colliderHeight: 24, hurtboxWidth: 66, hurtboxHeight: 56,
  hurtboxOffsetY: -28, barOffsetY: -92, attackRange: 74,
  runSpeed: 510, lunge: 38, attackDuration: 8/12, hitFraction: 0.5,
  knockback: 96, hopDuration: 0.28, hopDelay: 0.31
}, {
  id: "witch", deathDistance: 64, fallTime: 4/7, spriteType: "enemy_witch", maxHP: 75, knockback: 0,
  colliderWidth: 60, colliderHeight: 34, hurtboxHeight: 126, barOffsetY: -152,
  updateAI() {} // The arena controller drives the three phases.
}];

export function* enemyBodies(runtime) {
  const types = new Set([MELEE.colliderType]);
  for (const entry of ENEMY_TYPES) if (entry.colliderType) types.add(entry.colliderType);
  for (const name of types) {
    const type = runtime.objects[name];
    if (!type) continue;
    for (const entity of type.getAllInstances()) yield { entity, name };
  }
}

export function resolveEnemy(entity, name) {
  const shared = name === MELEE.colliderType;
  const selected = entity.instVars.SpriteType?.trim() || "enemy_ogre";
  const entry = ENEMY_TYPES.find(d => shared
    ? (d.colliderType ?? MELEE.colliderType) === name && d.spriteType === selected
    : d.colliderType === name);
  const spriteType = shared ? selected : entry.spriteType;
  if (!entry && !spriteType.startsWith("enemy_")) return null;
  return { ...MELEE, id: spriteType, ...entry, spriteType,
    animations: { ...MELEE.animations, ...entry?.animations } };
}

export function* enemies(runtime) {
  for (const { entity } of enemyBodies(runtime)) {
    const { definition } = getEntityState(entity);
    if (definition) yield { entity, definition };
  }
}
