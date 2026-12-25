import { FileDescriptorProto, MethodDescriptorProto, ServiceDescriptorProto } from "ts-proto-descriptors";
import { Code, code, imp, joinCode } from "ts-poet";
import { Context } from "./context";
import { grpcWebMetadataType, methodDescName } from "./generate-grpc-web";
import { getMessageMethod, observableType, rawRequestType, responseType } from "./types";
import { maybePrefixPackage } from "./utils";

const GrpcWebClientBase = imp("GrpcWebClientBase@grpc-web");
const GrpcWebClientBaseOptions = imp("t:GrpcWebClientBaseOptions@grpc-web");
const MethodDescriptor = imp("MethodDescriptor@grpc-web");
const MethodType = imp("MethodType@grpc-web");
const share = imp("share@rxjs/operators");

/** Creates the method descriptor that the official `grpc-web` library needs at runtime to make a call. */
export function generateOfficialGrpcMethodDesc(
  ctx: Context,
  fileDesc: FileDescriptorProto,
  serviceDesc: ServiceDescriptorProto,
  methodDesc: MethodDescriptorProto,
): Code {
  const requestType = rawRequestType(ctx, methodDesc, { keepValueType: true });
  // The two `Object`s are where grpc-web's own codegen passes its message classes. ts-proto's messages are
  // interfaces, so there is no class to pass, and the runtime only uses the two functions after them.
  return code`
    export const ${methodDescName(serviceDesc, methodDesc)} =
      new ${MethodDescriptor}<${requestType}, ${responseType(ctx, methodDesc)}>(
        "/${maybePrefixPackage(fileDesc, serviceDesc.name)}/${methodDesc.name}",
        ${MethodType}.${methodDesc.serverStreaming ? "SERVER_STREAMING" : "UNARY"},
        Object as any,
        Object as any,
        (request: ${requestType}) => ${getMessageMethod(ctx, methodDesc.inputType, "encode")}(request).finish(),
        (response: Uint8Array) => ${getMessageMethod(ctx, methodDesc.outputType, "decode")}(response),
      );
  `;
}

/** Adds the `Rpc` interface, and the `GrpcWebImpl` that implements it with the official `grpc-web` library. */
export function addOfficialGrpcWebMisc(ctx: Context, hasStreamingMethods: boolean): Code {
  const { returnObservable, useAsyncIterable } = ctx.options;
  const createStreamMethod = useAsyncIterable ? createAsyncIterableMethod : createObservableMethod;
  const optionsType = code`${GrpcWebClientBaseOptions} & { metadata?: ${grpcWebMetadataType(ctx)} }`;

  const methods = [returnObservable ? createStreamMethod(ctx, "unary") : createPromiseMethod(ctx, "unary")];
  if (hasStreamingMethods) {
    methods.push(createStreamMethod(ctx, "invoke"));
  }

  return code`
    interface Rpc {
      ${methodSignature(ctx, "unary", returnObservable ? observableType(ctx) : "Promise")};
      ${hasStreamingMethods ? code`${methodSignature(ctx, "invoke", observableType(ctx))};` : ""}
    }

    export class GrpcWebImpl {
      private readonly host: string;
      private readonly options: ${optionsType};
      private readonly client: ${GrpcWebClientBase};

      constructor(host: string, options: ${optionsType} = {}) {
        this.host = host;
        this.options = options;
        this.client = new ${GrpcWebClientBase}(options);
      }

      ${joinCode(methods, { on: "\n\n" })}
    }
  `;
}

function methodSignature(ctx: Context, name: string, returns: Code | string): Code {
  return code`
    ${name}<Req, Res>(
      methodDesc: ${MethodDescriptor}<Req, Res>,
      request: Req,
      metadata: ${grpcWebMetadataType(ctx)} | undefined,
      ${ctx.options.useAbortSignal ? "abortSignal?: AbortSignal," : ""}
    ): ${returns}<Res>`;
}

/** The arguments that every call method of `GrpcWebClientBase` starts with. */
const callArgs = `
  this.host + methodDesc.getName(),
  request,
  { ...this.options.metadata, ...metadata },
  methodDesc,
`;

function createPromiseMethod(ctx: Context, name: string): Code {
  // `unaryCall` takes the signal as one more argument, which its type leaves out, see
  // https://github.com/grpc/grpc-web/issues/1533. `thenableCall` has the right type, but the published
  // package doesn't have the method.
  const call = ctx.options.useAbortSignal
    ? `(this.client as any).unaryCall(${callArgs} { signal: abortSignal })
        .catch((error: unknown) => { throw abortSignal?.aborted ? abortSignal.reason : error; })`
    : `this.client.unaryCall(${callArgs})`;
  return code`
    ${methodSignature(ctx, name, "Promise")} {
      return ${call};
    }
  `;
}

function createObservableMethod(ctx: Context, name: string): Code {
  const { useAbortSignal } = ctx.options;
  // Unary calls wait for the status, so that taking the response doesn't cancel the call before its end
  const startCall =
    name === "unary"
      ? `
        const call = this.client.rpcCall(${callArgs} (error, response) => {
          if (error) {
            observer.error(error);
          } else {
            observer.next(response);
            observer.complete();
          }
        });`
      : `
        const call = this.client.serverStreaming(${callArgs});
        call.on("data", (message) => observer.next(message));
        call.on("error", (error) => observer.error(error));
        call.on("end", () => observer.complete());`;
  return code`
    ${methodSignature(ctx, name, observableType(ctx))} {
      return new ${observableType(ctx)}<Res>((observer) => {
        ${useAbortSignal ? "if (abortSignal?.aborted) { return observer.error(abortSignal.reason); }" : ""}
        ${startCall}
        ${useAbortSignal ? "const abort = () => observer.error(abortSignal?.reason);" : ""}
        ${useAbortSignal ? 'abortSignal?.addEventListener("abort", abort);' : ""}
        return () => {
          ${useAbortSignal ? 'abortSignal?.removeEventListener("abort", abort);' : ""}
          call.cancel();
        };
      })${name === "invoke" ? code`.pipe(${share}())` : ""};
    }
  `;
}

function createAsyncIterableMethod(ctx: Context, name: string): Code {
  const { useAbortSignal } = ctx.options;
  return code`
    async *${methodSignature(ctx, name, "AsyncIterable")} {
      ${useAbortSignal ? "if (abortSignal?.aborted) { throw abortSignal.reason; }" : ""}
      const messages: Res[] = [];
      let done = false;
      let error: unknown;
      let wake = () => {};
      const end = (reason?: unknown) => {
        error ??= reason;
        done = true;
        wake();
      };
      const call = this.client.serverStreaming(${callArgs});
      call.on("data", (message) => {
        messages.push(message);
        wake();
      });
      call.on("error", end);
      call.on("end", end);
      ${
        useAbortSignal
          ? `
      const abort = () => {
        messages.length = 0;
        call.cancel();
        end(abortSignal?.reason);
      };
      abortSignal?.addEventListener("abort", abort);`
          : ""
      }
      try {
        while (messages.length > 0 || !done) {
          if (messages.length > 0) {
            yield messages.shift()!;
          } else {
            await new Promise<void>((resolve) => (wake = resolve));
          }
        }
        if (error !== undefined) {
          throw error;
        }
      } finally {
        ${useAbortSignal ? 'abortSignal?.removeEventListener("abort", abort);' : ""}
        call.cancel();
      }
    }
  `;
}
