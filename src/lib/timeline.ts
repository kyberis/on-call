import { nextHandoff } from "./rotation";

// Position of a time along a timeline, as a percentage of its width.
export function percentAt(t: number, from: number, until: number): number {
  return ((t - from) / (until - from)) * 100;
}

// Every weekly handoff boundary inside [from, until).
export function handoffTicks(from: number, until: number): number[] {
  const ticks: number[] = [];
  for (let t = nextHandoff(from - 1); t < until; t = nextHandoff(t)) ticks.push(t);
  return ticks;
}
