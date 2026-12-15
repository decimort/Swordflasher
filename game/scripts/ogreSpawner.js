function ogre_spawn(runtime) {
  for (const cb of runtime.objects.enemy_ogre_cb.getAllInstances()) {
    const existingSprite = cb.instVars.SpriteUid
      ? runtime.getInstanceByUid(cb.instVars.SpriteUid)
      : null;
    const existingHitbox = cb.instVars.HBUid
      ? runtime.getInstanceByUid(cb.instVars.HBUid)
      : null;
    if (existingSprite && existingHitbox) continue;
    if (cb.instVars.State === "dead") continue;

    const ogre = existingSprite ?? runtime.objects.enemy_ogre.createInstance("world", cb.x, cb.y);
    const hbox = existingHitbox ?? runtime.objects.hitbox1.createInstance("world", cb.x, cb.y);

    cb.instVars.SpriteUid = ogre.uid;
    cb.instVars.HBUid = hbox.uid;

    if ("BoxUid" in ogre.instVars) {
      ogre.instVars.BoxUid = cb.uid;
    }

    const startAnim = cb.instVars.State === "massacre" ? "Massacre" : "Idle";
    ogre.setAnimation(startAnim, "beginning");
  }
}

globalThis.ogre_spawn = ogre_spawn;