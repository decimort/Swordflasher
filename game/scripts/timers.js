const queues = new WeakMap();
export function schedule(runtime, entity, delay, action) {
  let queue = queues.get(runtime);
  if (!queue) { queue = []; queues.set(runtime, queue); }
  queue.push({ entity, remaining: delay, action });
}
export function updateTimers(runtime) {
  const queue = queues.get(runtime) ?? [];
  const pending = [];
  queues.set(runtime, pending);
  for (const task of queue) {
    if (runtime.getInstanceByUid(task.entity.uid) !== task.entity) continue;
    task.remaining -= runtime.dt;
    if (task.remaining <= 0) task.action(task.entity);
    else pending.push(task);
  }
}

export function clearTimers(runtime) { queues.delete(runtime); }
