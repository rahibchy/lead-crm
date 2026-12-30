/**
 * Fresh data arrived while a form is open: take it, but keep the fields the user has changed.
 * `base` is what the form was last loaded or saved with.
 */
export function keepEdits(values: Record<string, string>, base: Record<string, string>, fresh: Record<string, string>) {
  return Object.fromEntries(Object.keys(fresh).map((k) => [k, k in base && values[k] !== base[k] ? values[k] : fresh[k]]));
}
