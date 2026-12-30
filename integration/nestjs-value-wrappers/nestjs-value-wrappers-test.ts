import * as path from "path";
import * as protobuf from "protobufjs";
// Importing the generated file registers the protobufjs wrappers, like a NestJS app does.
import "./value";

describe("nestjs-value-wrappers", () => {
  const root = new protobuf.Root().loadSync(path.join(__dirname, "value.proto"), { keepCase: true });
  const Request = root.lookupType("value.Request");
  const Response = root.lookupType("value.Response");

  it("converts a ListValue field from and to an array", () => {
    const ids = [1, "two", null, true, { three: [3] }];
    const bytes = Request.encode(Request.fromObject({ ids })).finish();
    expect(Request.toObject(Request.decode(bytes))).toEqual({ ids });
  });

  it("converts a Value field from and to its value", () => {
    const data = { name: "john", tags: ["a", "b"] };
    const bytes = Response.encode(Response.fromObject({ data, items: [] })).finish();
    expect(Response.toObject(Response.decode(bytes))).toEqual({ data, items: [] });
  });
});
