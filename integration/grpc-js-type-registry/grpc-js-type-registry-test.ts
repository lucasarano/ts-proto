/**
 * @jest-environment node
 */
import { TestService } from "./grpc-js-type-registry";
import { ListValue } from "./google/protobuf/struct";
import { StringValue } from "./google/protobuf/wrappers";

const { string, int32, double, int64, bool, bytes, list } = TestService;

describe("grpc-js-type-registry", () => {
  it("sends wrapper types as their plain values", () => {
    expect(string.requestSerialize("hi")).toEqual(
      Buffer.from(StringValue.encode(StringValue.create({ value: "hi" })).finish()),
    );
    expect(list.requestSerialize([1, "a"])).toEqual(Buffer.from(ListValue.encode(ListValue.wrap([1, "a"])).finish()));

    expect(string.requestDeserialize(string.requestSerialize("hi"))).toEqual("hi");
    expect(string.responseDeserialize(string.responseSerialize("hi"))).toEqual("hi");
    expect(int32.requestDeserialize(int32.requestSerialize(-5))).toEqual(-5);
    expect(int32.responseDeserialize(int32.responseSerialize(5))).toEqual(5);
    expect(double.requestDeserialize(double.requestSerialize(1.5))).toEqual(1.5);
    expect(double.responseDeserialize(double.responseSerialize(1.5))).toEqual(1.5);
    expect(int64.requestDeserialize(int64.requestSerialize(-7))).toEqual(-7);
    expect(int64.responseDeserialize(int64.responseSerialize(7))).toEqual(7);
    expect(bool.requestDeserialize(bool.requestSerialize(true))).toEqual(true);
    expect(bool.responseDeserialize(bool.responseSerialize(true))).toEqual(true);
    expect(bytes.requestDeserialize(bytes.requestSerialize(new Uint8Array([1, 2])))).toEqual(new Uint8Array([1, 2]));
    expect(bytes.responseDeserialize(bytes.responseSerialize(new Uint8Array([1, 2])))).toEqual(new Uint8Array([1, 2]));
    expect(list.requestDeserialize(list.requestSerialize([1, "a", true]))).toEqual([1, "a", true]);
    expect(list.responseDeserialize(list.responseSerialize([1, "a", true]))).toEqual([1, "a", true]);
  });

  it("sends undefined as an empty message", () => {
    for (const method of [string, int32, double, int64, bool, bytes, list]) {
      expect(method.requestSerialize(undefined)).toHaveLength(0);
    }
  });
});
