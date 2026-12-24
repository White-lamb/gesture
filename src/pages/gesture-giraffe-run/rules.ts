export type Side = -1 | 1;
export type Obstacle = { id: number; at: number } & (
  { kind: 'branch'; side: Side } | { kind: 'overhead'; side: 0 }
);
export type Run = {
  distance: number;
  headX: number;
  duck: number;
  obstacles: Obstacle[];
  dodged: number;
  elapsed: number;
  crashed: boolean;
};

export const headHeight = 3.55;
export const duckDrop = 1.22;
export const overheadClearance = 3.31;
const side = (random: () => number): Side => random() < 0.5 ? -1 : 1;
const previewDistance = 38;
const crossDepth = 0.7;
const safeX = 0.50; // 0.18 branch overhang + 0.32 neck clearance.


export function difficulty(elapsed: number, score: number) {
  const progress = Math.min(1, elapsed / 95 + score / 45);
  return { speed: 7.5 + 5.5 * progress, gap: 16 - 4 * progress };
}

function fillAhead(run: Run, random: () => number) {
  const last = run.obstacles[run.obstacles.length - 1];
  const gap = difficulty(run.elapsed, run.dodged).gap;
  let at = last ? last.at + gap : run.distance + 17;
  let id = last ? last.id + 1 : 0;
  while (at < run.distance + previewDistance) {
    const overhead = id === 1 || (id > 1 && random() < 0.3);
    run.obstacles.push(overhead ? { id, at, kind: 'overhead', side: 0 } : { id, at, kind: 'branch', side: side(random) });
    id++;
    at += gap;
  }
}

export function newRun(random = Math.random): Run {
  const run: Run = { distance: 0, headX: 0, duck: 0, obstacles: [], dodged: 0, elapsed: 0, crashed: false };
  fillAhead(run, random);
  return run;
}

export function advance(run: Run, seconds: number, target: number, random = Math.random, duck = 0) {
  if (run.crashed) return;
  const before = run.distance;
  run.elapsed += seconds;
  run.headX = target;
  run.duck = duck;
  run.distance += seconds * difficulty(run.elapsed, run.dodged).speed;
  while (run.obstacles.length) {
    const obstacle = run.obstacles[0];
    const blocked = obstacle.kind === 'overhead' ? !run.duck : -obstacle.side * run.headX < safeX;
    if (before <= obstacle.at + crossDepth && run.distance >= obstacle.at - crossDepth && blocked) {
      run.distance = Math.max(before, obstacle.at - crossDepth);
      run.crashed = true;
      return;
    }
    if (run.distance <= obstacle.at + crossDepth) break;
    run.obstacles.shift();
    run.dodged++;
  }
  fillAhead(run, random);
}