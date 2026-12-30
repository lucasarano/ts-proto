import { EchoerClientImpl, EchoerServiceName, EchoMsg } from "./simple";

type Rpc = ConstructorParameters<typeof EchoerClientImpl>[0];

async function* stream(...messages: Uint8Array[]): AsyncIterable<Uint8Array> {
  yield* messages;
}

async function* failingStream(error: Error, ...messages: Uint8Array[]): AsyncIterable<Uint8Array> {
  yield* messages;
  throw error;
}

async function collect<T>(source: AsyncIterable<T>, received: T[] = []): Promise<T[]> {
  for await (const value of source) {
    received.push(value);
  }
  return received;
}

const encode = (body: string) => EchoMsg.encode({ body }).finish();

function makeRpc(rpc: Partial<Rpc>): Rpc {
  return {
    request: () => Promise.reject(new Error("unused")),
    clientStreamingRequest: () => Promise.reject(new Error("unused")),
    serverStreamingRequest: () => stream(encode("a"), encode("b")),
    bidirectionalStreamingRequest: (_service, _method, data) => data,
    ...rpc,
  };
}

describe("async-iterable-services-after-response", () => {
  it("calls afterResponse for each message of a server stream", async () => {
    const afterResponse = jest.fn();
    const client = new EchoerClientImpl(makeRpc({ afterResponse }));
    expect(await collect(client.EchoServerStream({ body: "hi" }))).toEqual([{ body: "a" }, { body: "b" }]);
    expect(afterResponse.mock.calls).toEqual([
      [EchoerServiceName, "EchoServerStream", { body: "a" }],
      [EchoerServiceName, "EchoServerStream", { body: "b" }],
    ]);
  });

  it("calls afterResponse for each message of a bidirectional stream with the client's service", async () => {
    const afterResponse = jest.fn();
    const client = new EchoerClientImpl(makeRpc({ afterResponse }), { service: "other.Echoer" });
    const responses = client.EchoBidiStream(
      (async function* () {
        yield { body: "a" };
        yield { body: "b" };
      })(),
    );
    expect(await collect(responses)).toEqual([{ body: "a" }, { body: "b" }]);
    expect(afterResponse.mock.calls).toEqual([
      ["other.Echoer", "EchoBidiStream", { body: "a" }],
      ["other.Echoer", "EchoBidiStream", { body: "b" }],
    ]);
  });

  it("calls handleError once if the stream fails", async () => {
    const error = new Error("error");
    const modifiedError = new Error("modified error");
    const handleError = jest.fn(() => modifiedError);
    const client = new EchoerClientImpl(
      makeRpc({ serverStreamingRequest: () => failingStream(error, encode("a")), handleError }),
    );
    const received: EchoMsg[] = [];
    await expect(collect(client.EchoServerStream({ body: "hi" }), received)).rejects.toBe(modifiedError);
    expect(received).toEqual([{ body: "a" }]);
    expect(handleError.mock.calls).toEqual([[EchoerServiceName, "EchoServerStream", error]]);
  });

  it("calls handleError if a message can't be decoded", async () => {
    const handleError = jest.fn((_service: string, _method: string, error: Error) => error);
    // A string field that says it has 5 bytes, but has none
    const client = new EchoerClientImpl(
      makeRpc({ serverStreamingRequest: () => stream(new Uint8Array([0x0a, 0x05])), handleError }),
    );
    await expect(collect(client.EchoServerStream({ body: "hi" }))).rejects.toThrow();
    expect(handleError).toHaveBeenCalledTimes(1);
  });

  it("calls handleError if afterResponse throws", async () => {
    const error = new Error("error");
    const modifiedError = new Error("modified error");
    const handleError = jest.fn(() => modifiedError);
    const afterResponse = jest.fn(() => {
      throw error;
    });
    const client = new EchoerClientImpl(makeRpc({ afterResponse, handleError }));
    await expect(collect(client.EchoServerStream({ body: "hi" }))).rejects.toBe(modifiedError);
    expect(handleError.mock.calls).toEqual([[EchoerServiceName, "EchoServerStream", error]]);
  });

  it("passes on the error without handleError", async () => {
    const error = new Error("error");
    const client = new EchoerClientImpl(makeRpc({ serverStreamingRequest: () => failingStream(error) }));
    await expect(collect(client.EchoServerStream({ body: "hi" }))).rejects.toBe(error);
  });
});
