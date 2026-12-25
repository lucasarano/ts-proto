import { Client, credentials, Server, ServerCredentials } from "@grpc/grpc-js";
import { Int64Value, StringValue } from "./google/protobuf/wrappers";
import { WrapperServiceClient, WrapperServiceService, Wrappers } from "./use-wrapper-types-false";

const wrappers: Wrappers = {
  bool: { value: true },
  bytes: { value: new Uint8Array([1, 2]) },
  double: { value: Infinity },
  float: { value: 1.5 },
  int32: { value: -5 },
  int64: { value: BigInt("-9007199254740993") },
  string: { value: "foo" },
  uint32: { value: 5 },
  uint64: { value: BigInt("18446744073709551615") },
  strings: [{ value: "a" }, { value: "" }],
  uint64Map: { a: { value: BigInt("18446744073709551615") }, b: { value: BigInt(0) } },
  name: { value: "bar" },
  data: undefined,
};

const json = {
  bool: true,
  bytes: "AQI=",
  double: "Infinity",
  float: 1.5,
  int32: -5,
  int64: "-9007199254740993",
  string: "foo",
  uint32: 5,
  uint64: "18446744073709551615",
  strings: ["a", ""],
  uint64Map: { a: "18446744073709551615", b: "0" },
  name: "bar",
};

const defaults: Wrappers = {
  bool: { value: false },
  bytes: { value: new Uint8Array(0) },
  double: { value: 0 },
  float: { value: 0 },
  int32: { value: 0 },
  int64: { value: BigInt(0) },
  string: { value: "" },
  uint32: { value: 0 },
  uint64: { value: BigInt(0) },
  strings: [],
  uint64Map: {},
  name: undefined,
  data: { value: new Uint8Array(0) },
};

const defaultsJson = {
  bool: false,
  bytes: "",
  double: 0,
  float: 0,
  int32: 0,
  int64: "0",
  string: "",
  uint32: 0,
  uint64: "0",
  data: "",
};

describe("useWrapperTypes=false", () => {
  it("encodes and decodes wrapper fields as messages", () => {
    expect(Wrappers.decode(Wrappers.encode(wrappers).finish())).toEqual(wrappers);
    expect(Wrappers.decode(Wrappers.encode(defaults).finish())).toEqual(defaults);
  });

  it("uses the plain value in JSON", () => {
    expect(Wrappers.toJSON(wrappers)).toEqual(json);
    expect(Wrappers.fromJSON(json)).toEqual(wrappers);
  });

  it("tells default values from unset fields in JSON", () => {
    expect(Wrappers.toJSON(defaults)).toEqual(defaultsJson);
    expect(Wrappers.fromJSON(defaultsJson)).toEqual(defaults);

    const unset = Wrappers.create();
    expect(unset.string).toBeUndefined();
    expect(Wrappers.toJSON(unset)).toEqual({});
    expect(Wrappers.fromJSON({})).toEqual(unset);
    expect(Wrappers.fromJSON({ string: null, int64: null, bytes: null, name: null })).toEqual(unset);
  });

  it("also reads the messages in fromJSON", () => {
    const message = { bool: { value: false }, string: { value: "foo" }, name: {}, strings: [{ value: "a" }, {}] };
    expect(Wrappers.fromJSON(JSON.parse(JSON.stringify(message)))).toEqual(Wrappers.fromPartial(message));
  });

  it("reads null in a list or map as the default value", () => {
    const message = Wrappers.fromJSON({ strings: ["a", null], uint64Map: { a: null } });
    expect(message.strings).toEqual([{ value: "a" }, { value: "" }]);
    expect(message.uint64Map).toEqual({ a: { value: BigInt(0) } });
  });

  it("fills in missing values in fromPartial", () => {
    const message = Wrappers.fromPartial({ string: {}, int64: { value: "5" }, strings: [{}], uint64Map: { a: {} } });
    expect(message.string).toEqual({ value: "" });
    expect(message.int64).toEqual({ value: BigInt(5) });
    expect(message.strings).toEqual([{ value: "" }]);
    expect(message.uint64Map).toEqual({ a: { value: BigInt(0) } });
    expect(message.bool).toBeUndefined();
  });

  it("uses the message for grpc-js requests and responses", async () => {
    const server = new Server();
    server.addService(WrapperServiceService, {
      parseId(call: { request: StringValue }, callback: (err: null, response: Int64Value) => void) {
        callback(null, { value: BigInt(call.request.value) });
      },
    });
    const port = await new Promise<number>((resolve, reject) => {
      server.bindAsync("localhost:0", ServerCredentials.createInsecure(), (err, port) =>
        err ? reject(err) : resolve(port),
      );
    });
    const client = new WrapperServiceClient(`localhost:${port}`, credentials.createInsecure());
    try {
      const response = await new Promise<Int64Value>((resolve, reject) => {
        client.parseId({ value: "-9007199254740993" }, (err, response) => (err ? reject(err) : resolve(response)));
      });
      expect(response).toEqual({ value: BigInt("-9007199254740993") });
    } finally {
      (client as Client).close();
      server.forceShutdown();
    }
  });
});
