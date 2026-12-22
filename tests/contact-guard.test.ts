import { describe, expect, it } from "vitest";
import { findContact, findSplitPhone } from "@/lib/contact-guard";
import { CONTACTS, HARMLESS } from "./contact-samples";

describe("連絡先の判定", () => {
  it.each([...CONTACTS, "らいん交換しない？", "連絡先を教えてくれない？", "電話番号を交換しよう"])("止める: %s", (text) => expect(findContact(text)).toBeTruthy());
  it.each([...HARMLESS, "連絡先は教えられません", "連絡先の交換は禁止ですよ"])("通す: %s", (text) => expect(findContact(text)).toBeNull());

  it("分けて送られた電話番号を止め、普通の数字は通す", () => {
    expect(findSplitPhone(["こんにちは", "090", "1234"], "5678")).toBe("電話番号");
    expect(findSplitPhone(["090", "こんにちは"], "12345678")).toBeNull();
    expect(findSplitPhone(["3"], "5")).toBeNull();
  });
});
