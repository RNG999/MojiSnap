import { isArray, isPlainRecord, isPrimitive } from "../lib/guard";
import { just, Maybe, maybe, nothing } from "./maybe";

function copy(value: unknown): Maybe<unknown> {
  if (isArray(value)) {
    const items = Array.from({ length: value.length }, (_hole, index) => value[index]);
    return Maybe.traverse(items, copy);
  }
  if (isPlainRecord(value)) {
    const keys = Object.keys(value);
    return maybe(
      Maybe.traverse(keys, (key) => copy(value[key])),
      nothing(),
      (copies) => just(Object.fromEntries(keys.map((key, index) => [key, copies[index]]))),
    );
  }
  return isPrimitive(value) ? just(value) : nothing();
}

/**
 * A copy built here from primitives, arrays and plain records, so nothing in it runs code that
 * came with `value`: no function, no getter, no prototype of its own. `nothing` if `value` holds
 * anything else. Reading `value` may run such code; reading the copy cannot. A copy is equal to
 * what it is a copy of, so it keeps its type.
 */
export function copyAsData<T>(value: T): Maybe<T> {
  return copy(value) as Maybe<T>;
}
