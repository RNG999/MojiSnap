/**
 * Coeffect (Petricek, Orchard & Mycroft, ICFP 2014):
 * 計算が実行環境から必要とするリソース・能力（時間予算・中断シグナル・ストレージ等）を
 * 環境 Env からの射影として明示する型。
 */
export interface Coeffect<in Env, out Slice> {
  readonly keys: readonly (keyof Env)[];
  readonly project: (env: Env) => Slice;
}

export function needing<Env>(): <Key extends keyof Env, Out>(
  keys: readonly Key[],
  project: (slice: Pick<Env, Key>) => Out,
) => Coeffect<Pick<Env, Key>, Out> {
  return (keys, project) => ({ keys, project });
}
