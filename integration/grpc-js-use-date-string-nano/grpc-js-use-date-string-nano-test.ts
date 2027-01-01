/**
 * @jest-environment node
 */
import { TestService, TimestampMessage } from "./grpc-js-use-date-string-nano";
import { Timestamp } from "./google/protobuf/timestamp";

const jan1 = "1970-01-01T14:27:59.987654321Z";

describe("grpc-js-use-date-nano", () => {
  it("compiles", () => {
    expect(TestService).not.toBeUndefined();
  });

  it("returns simple date string", async () => {
    const encoded = TestService.simpleNow.requestSerialize(jan1);
    const decoded = TestService.simpleNow.responseDeserialize(encoded);
    expect(decoded).toStrictEqual(jan1);
  });

  it("returns wrapped date string", async () => {
    const data: TimestampMessage = { timestamp: jan1 };
    const encoded = TestService.wrappedNow.requestSerialize(data);
    const decoded = TestService.wrappedNow.responseDeserialize(encoded);
    expect(decoded).toStrictEqual(data);
  });

  it.each([
    "1960-06-15T12:34:56.123456789Z",
    "1969-12-31T23:59:59.999999999Z",
    "1969-12-31T23:59:59.500000000Z",
    "0001-01-01T00:00:00.000000001Z",
    "9999-12-31T23:59:59.999999999Z",
  ])("round trips %s", (date) => {
    const encoded = TestService.simpleNow.requestSerialize(date);
    const decoded = TestService.simpleNow.responseDeserialize(encoded);
    expect(decoded).toStrictEqual(date);
  });

  it("encodes dates before 1970 and at the edges of the year range", () => {
    const toSecondsAndNanos = (date: string) => {
      const encoded = TestService.simpleNow.requestSerialize(date);
      return Timestamp.decode(encoded);
    };
    expect(toSecondsAndNanos("1960-06-15T12:34:56.123456789Z")).toEqual({ seconds: -301231504, nanos: 123456789 });
    expect(toSecondsAndNanos("1969-12-31T23:59:59.999999999Z")).toEqual({ seconds: -1, nanos: 999999999 });
    expect(toSecondsAndNanos("0001-01-01T00:00:00Z")).toEqual({ seconds: -62135596800, nanos: 0 });
    expect(toSecondsAndNanos("9999-12-31T23:59:59.999999999Z")).toEqual({ seconds: 253402300799, nanos: 999999999 });
  });
});
