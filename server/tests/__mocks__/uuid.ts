// uuid@14 ships ESM-only output that ts-jest's CommonJS transform can't parse.
// Tests never assert on the actual UUID value, so a deterministic counter-based
// stand-in is a faithful substitute.
let counter = 0;
export const v4 = (): string => `test-uuid-${++counter}`;
