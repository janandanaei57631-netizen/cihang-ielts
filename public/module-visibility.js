// UI-only switches. Re-enable a module here to restore its existing screens.
// Never apply these switches to quiz modes, speech playback, or stored records.
export const MODULE_VISIBILITY = Object.freeze({listening:false,speaking:false,writing:false});

const aliases = {dictation:'listening',shadowing:'speaking',output:'writing'};
export function moduleVisible(target, visibility = {}) {
  const key = aliases[target] ?? target;
  return visibility[key] !== false;
}
export function focusedLearning(visibility = {}) {
  return ['listening','speaking','writing'].some(id => !moduleVisible(id, visibility));
}
export function visibleLessonRoute(route, visibility = {}) {
  const steps = route.steps.filter(step => moduleVisible(step.id, visibility));
  return {...route,steps,next:steps.find(step => !step.done) ?? steps[0],
    done:steps.filter(step => step.done).length,total:steps.length};
}
