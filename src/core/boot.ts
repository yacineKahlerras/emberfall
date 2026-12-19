/**
 * Bridge to the inline loading screen in index.html (window.__boot).
 * Building the world is one long synchronous job, so between steps we hand
 * the main thread back for a frame: the stage label repaints, and the bar is
 * told how long the next step should take so it keeps creeping forward on the
 * compositor while the main thread is busy.
 */
type BootUI = {
  stage(label: string, from: number, to: number, ms: number): void;
  done(): void;
  fail(msg: string): void;
};
const bootUi = (window as unknown as { __boot?: BootUI }).__boot;

/**
 * Each stage's share of the build, from measured timings (a mid-range laptop, ~8.6 s in total).
 * Shaders dominate: compiling every material up front takes about a third of the time.
 */
const STAGES: [label: string, ms: number][] = [
  ['Shaping the valley', 540],
  ['Raising Emberfall', 160],
  ['Building Ravenhold Keep', 60],
  ['Mapping the frontier', 470],
  ['Hiding old secrets', 90],
  ['Planting the forests', 240],
  ['Growing the meadows', 1210],
  ['Waking the townsfolk', 1220],
  ['Rousing the dead', 920],
  ['Lighting the campfires', 20],
  ['Kindling the lights', 3000],
];
/** Module start-up (physics WebAssembly, three.js) before the first stage. */
const PRELUDE_MS = 700;
const TOTAL_MS = PRELUDE_MS + STAGES.reduce((sum, [, ms]) => sum + ms, 0);
const stageSpan = new Map<string, [number, number]>();
{
  let at = PRELUDE_MS;
  for (const [label, ms] of STAGES) {
    stageSpan.set(label, [at / TOTAL_MS, (at + ms) / TOTAL_MS]);
    at += ms;
  }
}

const bootStartTime = performance.now();
let stepStartTime = bootStartTime;
let currentStep = 'modules';
const timings: [string, number][] = [];

/** Let the browser paint once (skipped when the tab is hidden: nothing to paint, and rAF would stall). */
const paint = () =>
  new Promise<void>((resolve) => {
    if (document.hidden) {
      setTimeout(resolve, 0);
      return;
    }
    requestAnimationFrame(() => setTimeout(resolve, 0));
  });

/** Start the next chunk of work: names it on the loading screen and yields one frame so it paints. */
export async function bootStep(label: string): Promise<void> {
  const now = performance.now();
  timings.push([currentStep, Math.round(now - stepStartTime)]);
  stepStartTime = now;
  currentStep = label;
  const [from, to] = stageSpan.get(label) ?? [0, 0];
  bootUi?.stage(label, from, to, (to - from) * TOTAL_MS);
  await paint();
}

/** Hand over to the title screen. */
export function bootDone(): void {
  timings.push([currentStep, Math.round(performance.now() - stepStartTime)]);
  (window as unknown as { __bootTimings?: unknown }).__bootTimings = {
    total: Math.round(performance.now() - bootStartTime),
    steps: timings,
  };
  bootUi?.done();
}
