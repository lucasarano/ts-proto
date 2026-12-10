import { Result } from "./enum";
import { Status } from "./enum";

describe("proto2-enum-no-zero", () => {
  it("encodes an optional enum set to its first value", () => {
    const encoded = Result.encode({ status: Status.SUCCESS }).finish();
    expect([...encoded]).toEqual([8, 1]);
    expect(Result.decode(encoded)).toEqual({ status: Status.SUCCESS });
  });

  it("writes an optional enum set to its first value in toJSON", () => {
    expect(Result.toJSON({ status: Status.SUCCESS })).toEqual({ status: "SUCCESS" });
  });

  it("does not encode an unset optional enum", () => {
    expect(Result.encode({}).finish().length).toEqual(0);
    expect(Result.toJSON({})).toEqual({});
  });
});
