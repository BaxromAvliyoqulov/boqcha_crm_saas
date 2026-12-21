import { expect, it } from "vitest";
import { quotaStatus } from "../src/lib/quota-status";

it.each([
  [79, 100, false, false], [24, 30, true, false], [4, 5, true, false],
  [2, 3, false, false], [3, 3, true, true], [40, 30, true, true],
  [0, 0, true, true], [200, null, false, false],
] as const)("quota %i of %s", (used, limit, warning, full) => {
  expect(quotaStatus({ used, limit })).toMatchObject({ warning, full });
});
