import { once } from "node:events";
import { createServer, IncomingHttpHeaders } from "node:http";
import { AddressInfo } from "node:net";
import { text } from "node:stream/consumers";
import { RpcError, StatusCode } from "grpc-web";
import { EMPTY, firstValueFrom, lastValueFrom, toArray } from "rxjs";
import * as asyncIterable from "../grpc-web-official-async-iterable/example";
import * as observable from "../grpc-web-official-observable/example";
import { DashStateClientImpl, GrpcWebImpl, UserSettingsRequest, UserSettingsState } from "./example";

// The server answers with one message per key, and then with the status that belongs to the user id
const ok = { userId: "ok", keys: ["a"] };
const okStream = { userId: "ok", keys: ["a", "b"] };
const unknownUser = { userId: "unknown", keys: [] };
const neverEnds = { userId: "never-ends", keys: ["a"] };
const [a, b] = [{ email: "a@example.com" }, { email: "b@example.com" }];

const server = createTestServer();
let host: string;

beforeAll(async () => {
  Object.assign(globalThis, { XMLHttpRequest: FetchXMLHttpRequest });
  await once(server.listen(0, "127.0.0.1"), "listening");
  host = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(() => {
  server.closeAllConnections();
  server.close();
});

describe("grpc-web-official", () => {
  const client = () =>
    new DashStateClientImpl(new GrpcWebImpl(host, { metadata: { "x-app": "app", "x-user": "app" } }));

  it("makes unary calls", async () => {
    const call = nextCall();
    expect(await client().UserSettings(ok)).toEqual(a);
    expect(await call).toMatchObject({ path: "/rpx.DashState/UserSettings", request: ok });
  });

  it("makes server streaming calls", async () => {
    const call = nextCall();
    expect(await lastValueFrom(client().ActiveUserSettingsStream(okStream).pipe(toArray()))).toEqual([a, b]);
    expect(await call).toMatchObject({ path: "/rpx.DashState/ActiveUserSettingsStream", request: okStream });
  });

  it("sends the metadata of the client and of the call", async () => {
    const call = nextCall();
    await client().UserSettings(ok, { "x-user": "call" });
    expect((await call).headers).toMatchObject({ "x-app": "app", "x-user": "call" });
  });

  it("rejects with the status of the call", async () => {
    const error = await client()
      .UserSettings(unknownUser)
      .catch((e) => e);
    expect(error).toBeInstanceOf(RpcError);
    expect(error).toMatchObject({ code: StatusCode.NOT_FOUND, message: "no such user", metadata: { "x-id": "1" } });
  });

  it("throws on client streaming calls", () => {
    expect(() => client().ChangeUserSettingsStream(EMPTY)).toThrow("ts-proto does not yet support client streaming!");
  });
});

describe("grpc-web-official-async-iterable", () => {
  const client = () => new asyncIterable.DashStateClientImpl(new asyncIterable.GrpcWebImpl(host));

  it("makes unary calls", async () => {
    expect(await client().UserSettings(ok)).toEqual(a);
    await expect(client().UserSettings(unknownUser)).rejects.toMatchObject({ code: StatusCode.NOT_FOUND });
  });

  it("cancels a unary call when the signal aborts", async () => {
    const controller = new AbortController();
    const call = nextCall();
    const response = client().UserSettings(neverEnds, undefined, controller.signal);
    const { outcome } = await call;

    const reason = new Error("aborted");
    controller.abort(reason);

    await expect(response).rejects.toBe(reason);
    expect(await outcome).toBe("cancelled");
  });

  it("makes server streaming calls", async () => {
    const messages = [];
    for await (const message of client().ActiveUserSettingsStream(okStream)) {
      messages.push(message);
    }
    expect(messages).toEqual([a, b]);
  });

  it("throws the status of a stream after its messages", async () => {
    const stream = client()
      .ActiveUserSettingsStream({ ...unknownUser, keys: ["a"] })
      [Symbol.asyncIterator]();
    expect((await stream.next()).value).toEqual(a);
    await expect(stream.next()).rejects.toMatchObject({ code: StatusCode.NOT_FOUND, message: "no such user" });
  });

  it("cancels a stream when the consumer stops early", async () => {
    const call = nextCall();
    for await (const message of client().ActiveUserSettingsStream(neverEnds)) {
      expect(message).toEqual(a);
      break;
    }
    expect(await (await call).outcome).toBe("cancelled");
  });

  it("cancels a stream when the signal aborts", async () => {
    const controller = new AbortController();
    const call = nextCall();
    const stream = client().ActiveUserSettingsStream(neverEnds, undefined, controller.signal)[Symbol.asyncIterator]();
    await stream.next();

    const reason = new Error("aborted");
    controller.abort(reason);

    // The call ends right away, even if the consumer is still busy with the last message
    expect(await (await call).outcome).toBe("cancelled");
    await expect(stream.next()).rejects.toBe(reason);
  });
});

describe("grpc-web-official-observable", () => {
  const client = () => new observable.DashStateClientImpl(new observable.GrpcWebImpl(host));

  it("makes unary calls", async () => {
    expect(await firstValueFrom(client().UserSettings(ok))).toEqual(a);
  });

  it("waits for the status before it emits the response of a unary call", async () => {
    const response = firstValueFrom(client().UserSettings({ ...unknownUser, keys: ["a"] }));
    await expect(response).rejects.toMatchObject({ code: StatusCode.NOT_FOUND });
  });

  it("makes server streaming calls", async () => {
    expect(await lastValueFrom(client().ActiveUserSettingsStream(okStream).pipe(toArray()))).toEqual([a, b]);
  });

  it.each(["UserSettings", "ActiveUserSettingsStream"] as const)("errors with the status of %s", async (method) => {
    const error = await lastValueFrom(client()[method](unknownUser)).catch((e) => e);
    expect(error).toBeInstanceOf(RpcError);
    expect(error).toMatchObject({ code: StatusCode.NOT_FOUND, message: "no such user", metadata: { "x-id": "1" } });
  });

  it.each(["UserSettings", "ActiveUserSettingsStream"] as const)("cancels %s when unsubscribed", async (method) => {
    const call = nextCall();
    const subscription = client()[method](neverEnds).subscribe();
    const { outcome } = await call;
    subscription.unsubscribe();
    expect(await outcome).toBe("cancelled");
  });

  it.each(["UserSettings", "ActiveUserSettingsStream"] as const)(
    "cancels %s when the signal aborts",
    async (method) => {
      const controller = new AbortController();
      const call = nextCall();
      const error = jest.fn();
      client()[method](neverEnds, undefined, controller.signal).subscribe({ error });
      const { outcome } = await call;

      const reason = new Error("aborted");
      controller.abort(reason);

      expect(error).toHaveBeenCalledWith(reason);
      expect(await outcome).toBe("cancelled");
    },
  );
});

interface Call {
  path: string;
  headers: IncomingHttpHeaders;
  request: UserSettingsRequest;
  outcome: Promise<"finished" | "cancelled">;
}

/** The next call that reaches the server. */
async function nextCall(): Promise<Call> {
  const [call] = await once(server, "call");
  return call;
}

/** A server that speaks `grpc-web-text`, the base64 format that the library uses by default. */
function createTestServer() {
  return createServer(async (req, res) => {
    const request = UserSettingsRequest.decode(Buffer.from(await text(req), "base64").subarray(5));
    const outcome = once(res, "close").then(() => (res.writableFinished ? "finished" : "cancelled"));
    server.emit("call", { path: req.url, headers: req.headers, request, outcome });

    // Each frame is a flag, the length of the data and the data
    const send = (flag: number, data: Uint8Array) => {
      const header = Buffer.alloc(5);
      header.writeUInt8(flag, 0);
      header.writeUInt32BE(data.length, 1);
      res.write(Buffer.concat([header, data]).toString("base64"));
    };
    res.writeHead(200, { "content-type": "application/grpc-web-text" });
    request.keys.forEach((key) => send(0, UserSettingsState.encode({ email: `${key}@example.com` }).finish()));
    if (request.userId !== neverEnds.userId) {
      const isUnknown = request.userId === unknownUser.userId;
      const trailers = isUnknown ? "grpc-status:5\r\ngrpc-message:no%20such%20user\r\nx-id:1\r\n" : "grpc-status:0\r\n";
      send(0x80, Buffer.from(trailers));
      res.end();
    }
  });
}

/** The parts of the browser's `XMLHttpRequest` that the library needs, which Node doesn't have. */
class FetchXMLHttpRequest {
  onreadystatechange?: () => void;
  readyState = 0;
  status = 0;
  statusText = "";
  responseText = "";
  private url = "";
  private method = "";
  private requestHeaders = new Headers();
  private responseHeaders = new Headers();
  private controller = new AbortController();

  open(method: string, url: string) {
    this.method = method;
    this.url = url;
    this.changeState(1);
  }

  setRequestHeader(name: string, value: string) {
    this.requestHeaders.append(name, value);
  }

  async send(body: string) {
    const { method, requestHeaders: headers } = this;
    try {
      const response = await fetch(this.url, { method, headers, body, signal: this.controller.signal });
      this.status = response.status;
      this.responseHeaders = response.headers;
      this.changeState(2);
      const reader = response.body!.getReader();
      for (let chunk = await reader.read(); !chunk.done; chunk = await reader.read()) {
        this.responseText += Buffer.from(chunk.value).toString();
        this.changeState(3);
      }
    } catch {
      this.status = 0;
    }
    this.changeState(4);
  }

  abort() {
    this.controller.abort();
  }

  getResponseHeader(name: string) {
    return this.responseHeaders.get(name);
  }

  getAllResponseHeaders() {
    let headers = "";
    this.responseHeaders.forEach((value, name) => (headers += `${name}: ${value}\r\n`));
    return headers;
  }

  private changeState(readyState: number) {
    this.readyState = readyState;
    this.onreadystatechange?.();
  }
}
