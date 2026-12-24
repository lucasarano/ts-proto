import { StructMessage } from "./use-null-as-optional-struct";

describe("useNullAsOptional with google.protobuf.Value", () => {
  it("round-trips number, bool, struct and list values", () => {
    const values = [42, true, "x", { a: 1 }, [1, "two"]];
    for (const value of values) {
      const decoded = StructMessage.decode(StructMessage.encode({ value, data: null, list: null }).finish());
      expect(decoded.value).toEqual(value);
    }
  });

  it("keeps non-string entries of a Struct and elements of a ListValue", () => {
    const message = { value: null, data: { count: 1, ok: false, name: "x", nested: { n: 2 } }, list: [1, true, "a"] };
    const decoded = StructMessage.decode(StructMessage.encode(message).finish());
    expect(decoded).toEqual(message);
  });
});
