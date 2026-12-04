export type $InferMapValue<T> = T extends { get(key: never): (infer V) | undefined } ? V : never;

export interface CacheMapLike {
  has(key: never): boolean;
}
