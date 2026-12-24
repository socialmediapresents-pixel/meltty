import { expect, test } from "vitest";
import { MAX_WAITING_REQUESTS, MIN_AGE } from "@/lib/constants";
import { PRIVACY, TERMS } from "@/lib/legal";

test("規約の条番号が続いていて、書いてある数がアプリの動きと同じ", () => {
  TERMS.sections.forEach((s, i) => expect(s.title.startsWith(`第${i + 1}条（`)).toBe(true));
  PRIVACY.sections.forEach((s, i) => expect(s.title.startsWith(`${i + 1}. `)).toBe(true));
  expect(JSON.stringify([TERMS, PRIVACY])).not.toContain("【");
  const terms = JSON.stringify(TERMS);
  expect(terms).toContain(`${MIN_AGE}歳以上の方だけ`);
  expect(terms).toContain(`一度に${MAX_WAITING_REQUESTS}人まで`);
  for (const [, no] of terms.matchAll(/第(\d+)条/g)) expect(Number(no)).toBeLessThanOrEqual(TERMS.sections.length);
});
