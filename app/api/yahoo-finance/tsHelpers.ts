// Based on http://stackoverflow.com/a/74209026/1839099

export type ParametersOverloaded<Function> = Function extends {
  (...args: infer P1): unknown;
  (...args: infer P2): unknown;
}
  ? P1 | P2
  : Function extends {
        (...args: infer P1): unknown;
        (...args: infer P2): unknown;
        (...args: infer P3): unknown;
      }
    ? P1 | P2 | P3
    : Function extends {
          (...args: infer P1): unknown;
          (...args: infer P2): unknown;
          (...args: infer P3): unknown;
          (...args: infer P4): unknown;
        }
      ? P1 | P2 | P3 | P4
      : Function extends {
            (...args: infer P1): unknown;
            (...args: infer P2): unknown;
            (...args: infer P3): unknown;
            (...args: infer P4): unknown;
            (...args: infer P5): unknown;
          }
        ? P1 | P2 | P3 | P4 | P5
        : Function extends {
              (...args: infer P1): unknown;
              (...args: infer P2): unknown;
              (...args: infer P3): unknown;
              (...args: infer P4): unknown;
              (...args: infer P5): unknown;
              (...args: infer P6): unknown;
            }
          ? P1 | P2 | P3 | P4 | P5 | P6
          : never;

// https://stackoverflow.com/a/74098874/1839099; need to add a few more.
type _Overloads<T> = T extends {
  (...args: infer A1): infer R1;
  (...args: infer A2): infer R2;
  (...args: infer A3): infer R3;
  (...args: infer A4): infer R4;
}
  ? [[A1, R1], [A2, R2], [A3, R3], [A4, R4]]
  : T extends {
        (...args: infer A1): infer R1;
        (...args: infer A2): infer R2;
        (...args: infer A3): infer R3;
      }
    ? [[A1, R1], [A2, R2], [A3, R3]]
    : T extends { (...args: infer A1): infer R1; (...args: infer A2): infer R2 }
      ? [[A1, R1], [A2, R2]]
      : T extends (...args: infer A) => infer R
        ? [[A, R]]
        : unknown;
type _OverloadsReturnType<O extends [unknown, unknown][], A> = O extends [
  [A, infer R],
  ...unknown[],
]
  ? R
  : O extends [unknown, ...infer S extends [unknown, unknown][]]
    ? _OverloadsReturnType<S, A>
    : unknown;

export type ReturnTypeOverloaded<T, A> = _OverloadsReturnType<
  _Overloads<T> & [unknown, unknown][],
  A
>;
