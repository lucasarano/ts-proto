import { BinaryWriter } from "@bufbuild/protobuf/wire";
import { WrapperValues } from "./wrapper-values";

// Other protobuf libraries leave a zero `value` out of a wrapper, so a wrapper set to zero is sent as an empty message.
function writeEmptyWrapper(writer: BinaryWriter, fieldNumber: number): BinaryWriter {
  return writer.uint32((fieldNumber << 3) | 2).bytes(new Uint8Array(0));
}

describe("wrapper types with noDefaultsForOptionals", () => {
  it("decodes a wrapper sent as an empty message as zero", () => {
    // Given every wrapper field sent with a zero value, twice for the repeated one
    const writer = new BinaryWriter();
    for (const fieldNumber of [1, 2, 3, 4, 5, 6, 6, 8]) {
      writeEmptyWrapper(writer, fieldNumber);
    }
    // and a map entry with the key "a" and a zero value
    writeEmptyWrapper(writer.uint32(58).fork().uint32(10).string("a"), 2).join();
    // When we decode it
    const message = WrapperValues.decode(writer.finish());
    // Then every field holds zero instead of undefined
    expect(message).toEqual({
      count: 0,
      total: 0,
      enabled: false,
      name: "",
      data: new Uint8Array(0),
      tags: ["", ""],
      scores: { a: 0 },
      price: 0,
    });
  });

  it("keeps a wrapper that was not sent undefined", () => {
    expect(WrapperValues.decode(new Uint8Array(0))).toStrictEqual({
      count: undefined,
      total: undefined,
      enabled: undefined,
      name: undefined,
      data: undefined,
      tags: [],
      scores: {},
      price: undefined,
    });
  });
});
