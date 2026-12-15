// Transient state belongs to JavaScript, not undeclared Construct instance variables.
const states = new WeakMap();
export function getEntityState(entity) {
  let state = states.get(entity);
  if (!state) { state = {}; states.set(entity, state); }
  return state;
}
