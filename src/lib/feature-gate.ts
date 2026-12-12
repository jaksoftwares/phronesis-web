/**
 * Which released modules a page or link needs: one feature flag key, several that must all be released, or
 * `{ anyOf }` when any one of them is enough (e.g. orders, which both plans and the exam papers store use).
 */
export type FeatureGate = string | readonly string[] | { readonly anyOf: readonly string[] };

export function isReleasedBy(
  gate: FeatureGate | undefined,
  released: (feature: string) => boolean
): boolean {
  if (gate === undefined) return true;
  if (typeof gate === 'string') return released(gate);
  if ('anyOf' in gate) return gate.anyOf.some(released);
  return gate.every(released);
}
