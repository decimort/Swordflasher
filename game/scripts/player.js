import { CONFIG } from "./config.js";
import { getEntityState } from "./entityState.js";
import { tryAttack } from "./combat.js";

const ANIMATIONS = { idle: "Анимация 1", walk: "Анимация 2", roll: "Анимация 4", attack: "Анимация 3", dead: "death" };

export function requestAction(runtime, action) {
  const player = runtime.objects.Player.getFirstInstance();
  if (!player || player._isDead) return;
  getEntityState(player).pendingAction = { action, expires: runtime.gameTime + CONFIG.inputBufferSeconds };
}

function transition(player, next) {
  const state = getEntityState(player);
  if (player.instVars.State === next) return;
  player.instVars.State = next;
  state.elapsed = 0;
  state.actionSequence = (state.actionSequence ?? 0) + 1;
  const animation = next === "attack" && state.facing < 0 ? "AttackLeft" : ANIMATIONS[next];
  if (player.animationName !== animation) player.setAnimation(animation, "beginning");
}

function input(runtime) {
  const down = code => runtime.keyboard.isKeyDown(code);
  let x = Number(down("KeyD")) - Number(down("KeyA"));
  let y = Number(down("KeyS")) - Number(down("KeyW"));
  const length = Math.hypot(x, y);
  if (length) { x /= length; y /= length; }
  return { x, y, moving: length > 0 };
}

export function initializePlayer(runtime) {
  const player = runtime.objects.Player.getFirstInstance();
  const body = runtime.objects.collisionbox.getFirstInstance();
  if (!player || !body) return;
  const state = getEntityState(player);
  Object.assign(state, { MaxHP: CONFIG.playerMaxHP, DisplayHP: CONFIG.playerMaxHP, elapsed: 0, facing: 1, lastDirection: { x: 1, y: 0 }, actionSequence: 0, nextRollTime: 0 });
  player._isDead = false;
  player.instVars.HP = CONFIG.playerMaxHP;
  player.instVars.State = "idle";
  player.opacity = 1;
  player.isCollisionEnabled = false;
  player.setAnimation(ANIMATIONS.idle, "beginning");
  const mover = body.behaviors["8Направлений"];
  mover.isEnabled = true;
  mover.isDefaultControls = false;
  mover.isAllowSliding = true;
  mover.maxSpeed = CONFIG.walkSpeed;
  mover.acceleration = CONFIG.walkAcceleration;
  mover.deceleration = CONFIG.walkDeceleration;
  mover.stop();
  body.width = 52;
  body.height = 24;
  body.isVisible = false;
  body.isCollisionEnabled = true;
  syncPlayerVisual(runtime);
}

// Runs before the engine advances EightDir, so input affects this tick.
export function updatePlayer(runtime) {
  const player = runtime.objects.Player.getFirstInstance();
  const body = runtime.objects.collisionbox.getFirstInstance();
  if (!player || !body || player._isDead || runtime.dt <= 0) return;
  const state = getEntityState(player);
  const mover = body.behaviors["8Направлений"];
  const direction = input(runtime);
  state.elapsed = (state.elapsed ?? 0) + runtime.dt;
  if (direction.moving) state.lastDirection = direction;
  if (state.pendingAction && state.pendingAction.expires < runtime.gameTime) state.pendingAction = null;

  if (player.instVars.State === "roll" && state.elapsed >= CONFIG.rollDuration) {
    mover.maxSpeed = CONFIG.walkSpeed;
    mover.acceleration = CONFIG.walkAcceleration;
    mover.deceleration = CONFIG.walkDeceleration;
    mover.setVector(direction.x * CONFIG.walkSpeed, direction.y * CONFIG.walkSpeed);
    transition(player, direction.moving ? "walk" : "idle");
  }
  if (player.instVars.State === "attack" && state.elapsed >= CONFIG.attackDuration) transition(player, direction.moving ? "walk" : "idle");
  const free = player.instVars.State === "idle" || player.instVars.State === "walk";
  if (free && state.pendingAction) {
    const action = state.pendingAction.action;
    state.pendingAction = null;
    if (action === "roll" && runtime.gameTime >= state.nextRollTime) {
      state.rollDirection = direction.moving ? direction : state.lastDirection;
      state.nextRollTime = runtime.gameTime + CONFIG.rollCooldown;
      transition(player, "roll");
    } else if (action === "attack" && runtime.gameTime >= (state.nextAttackTime ?? 0)) {
      state.facing = runtime.mouse.getMouseX("world") < player.x ? -1 : 1;
      transition(player, "attack");
      tryAttack(runtime, player);
    }
  }

  if (player.instVars.State === "roll") {
    const blend = Math.min(1, Math.max(0, (state.elapsed / CONFIG.rollDuration - 0.65) / 0.35));
    const speed = CONFIG.rollSpeed + (CONFIG.walkSpeed - CONFIG.rollSpeed) * blend * blend * (3 - 2 * blend);
    mover.maxSpeed = CONFIG.rollSpeed;
    mover.acceleration = 0;
    mover.deceleration = 0;
    mover.setVector(state.rollDirection.x * speed, state.rollDirection.y * speed);
    if (state.rollDirection.x) state.facing = Math.sign(state.rollDirection.x);
    return;
  }
  const swing = player.instVars.State === "attack" ? state.elapsed / CONFIG.attackDuration : 0;
  // Peak resistance coincides with the sword’s active frame, then eases out.
  const phase = swing < 0.4 ? swing / 0.4 : (1 - swing) / 0.6;
  const weight = Math.sin(phase * Math.PI / 2);
  mover.maxSpeed = CONFIG.walkSpeed * (1 - CONFIG.swingSlowdown * weight);
  if (direction.x) mover.simulateControl(direction.x > 0 ? "right" : "left");
  if (direction.y) mover.simulateControl(direction.y > 0 ? "down" : "up");
  if (player.instVars.State === "attack") return;
  if (direction.x) state.facing = Math.sign(direction.x);
  transition(player, direction.moving || mover.speed > 15 ? "walk" : "idle");
}

export function syncPlayerVisual(runtime) {
  const player = runtime.objects.Player.getFirstInstance();
  const body = runtime.objects.collisionbox.getFirstInstance();
  if (!player || !body) return;
  player.x = body.x;
  player.y = body.y;
  // The left swing is already mirrored in the animation frames.
  const flip = player.instVars.State === "attack" ? 1 : (getEntityState(player).facing ?? 1);
  player.width = player.imageWidth * CONFIG.playerScale * flip;
  player.height = player.imageHeight * CONFIG.playerScale;
  const glowing = runtime.objects.glowing.getFirstInstance();
  if (glowing) {
    glowing.x = body.x;
    glowing.y = body.y - 55;
    const state = getEntityState(player);
    state.lightWidth ??= glowing.width;
    state.lightHeight ??= glowing.height;
    const pulse = player.instVars.State === "attack" ? Math.sin(Math.min(1, state.elapsed / CONFIG.attackDuration) * Math.PI) : 0;
    glowing.width = state.lightWidth * (1 + pulse * 1.1);
    glowing.height = state.lightHeight * (1 + pulse * 1.1);
  }
  player.moveToTop();
}
