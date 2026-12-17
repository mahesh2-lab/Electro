import type { ComponentSimOutput } from "../../types/circuit";

function sameRecord(a: object, b: object, equal: (x: unknown, y: unknown) => boolean): boolean {
  if (a === b) return true;
  let countA = 0;
  for (const key in a) {
    if (!Object.prototype.hasOwnProperty.call(a, key)) continue;
    countA++;
    if (
      !Object.prototype.hasOwnProperty.call(b, key) ||
      !equal(Reflect.get(a, key), Reflect.get(b, key))
    ) {
      return false;
    }
  }
  let countB = 0;
  for (const key in b) {
    if (Object.prototype.hasOwnProperty.call(b, key)) countB++;
  }
  return countA === countB;
}

// Output fields are scalars or flat records/arrays. Compare exactly so small
// voltage changes and individual display pixels remain observable.
function sameField(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length && a.every((v, i) => Object.is(v, b[i]));
  }
  if (Array.isArray(b)) return false;
  return sameRecord(a, b, Object.is);
}

export function sameComponentOutput(a: ComponentSimOutput, b: ComponentSimOutput): boolean {
  return sameRecord(a, b, sameField);
}
