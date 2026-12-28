import { PrefixListValueSuffix, PrefixStructSuffix } from "./google/protobuf/struct";

describe("nestjs-affixes-test", () => {
  it("unwraps Struct fields with typePrefix and typeSuffix", () => {
    const message = PrefixStructSuffix.wrap({ name: "hero", power: 9, tags: ["a", "b"], nested: { ok: true } });

    expect(PrefixStructSuffix.unwrap(message)).toEqual({
      name: "hero",
      power: 9,
      tags: ["a", "b"],
      nested: { ok: true },
    });
  });

  it("unwraps ListValue values with typePrefix and typeSuffix", () => {
    const message = PrefixListValueSuffix.wrap([1, "two", null]);

    expect(PrefixListValueSuffix.unwrap(message)).toEqual([1, "two", null]);
  });
});
