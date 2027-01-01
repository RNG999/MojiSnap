import { isArray, isPlainRecord, isPrimitive } from "../lib/guard";
import { just, Maybe, maybe, nothing } from "./maybe";

/**
 * A copy built here from primitives, arrays and plain records, so nothing in it runs code that
 * came with `value`: no function, no getter, no prototype of its own. `nothing` if `value` holds
 * anything else. Reading `value` may run such code; reading the copy cannot.
 */
export function copyAsData(value: unknown): Maybe<unknown> {
  if (isArray(value)) {
    const items = Array.from({ length: value.length }, (_hole, index) => value[index]);
    return Maybe.traverse(items, copyAsData);
  }
  if (isPlainRecord(value)) {
    const keys = Object.keys(value);
    return maybe(
      nothing(),
      (copies) => just(Object.fromEntries(keys.map((key, index) => [key, copies[index]]))),
      Maybe.traverse(keys, (key) => copyAsData(value[key])),
    );
  }
  return isPrimitive(value) ? just(value) : nothing();
}
