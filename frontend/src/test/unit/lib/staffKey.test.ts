import { describe, expect, it } from "vitest";
import { parseStaffKeyFromHash } from "@/lib/staffKey";

const HEX_KEY = "0123456789abcdef".repeat(4);

describe("parseStaffKeyFromHash", () => {
  it("reads hex and base64 keys unchanged", () => {
    expect(parseStaffKeyFromHash(`#key=${HEX_KEY}`)).toBe(HEX_KEY);
    const base64Key = `${"aB3+/".repeat(8)}==`;
    expect(parseStaffKeyFromHash(`#key=${base64Key}`)).toBe(base64Key);
  });

  it.each(["", "#", "#key=", "#key=short", `#other=${HEX_KEY}`, `#key=${HEX_KEY} `, `#key=${HEX_KEY}ñ`])(
    "returns null for %j",
    (hash) => {
      expect(parseStaffKeyFromHash(hash)).toBeNull();
    },
  );
});
