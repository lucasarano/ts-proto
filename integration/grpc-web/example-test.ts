import {
  DashStateActiveUserSettingsStreamDesc,
  DashStateClientImpl,
  DashUserSettingsState,
  GrpcWebError,
  GrpcWebImpl,
} from './example';
import { EMPTY } from 'rxjs';
import { grpc } from '@improbable-eng/grpc-web';
import { NodeHttpTransport } from '@improbable-eng/grpc-web-node-http-transport';

type InvokeProps = Parameters<typeof grpc.invoke>[1];

describe('grpc-web', () => {
  afterEach(() => jest.restoreAllMocks());

  it('emits each streamed message as the decoded message', () => {
    const calls: InvokeProps[] = [];
    jest.spyOn(grpc, 'invoke').mockImplementation((_desc, props) => {
      calls.push(props as InvokeProps);
      return { close: jest.fn() };
    });
    const client = new DashStateClientImpl(new GrpcWebImpl('http://localhost', {}));
    const next = jest.fn();
    client.ActiveUserSettingsStream({}).subscribe({ next });

    // grpc-web hands over what the method's `responseType.deserializeBinary` returns
    const message = DashUserSettingsState.fromPartial({ email: 'a@example.com' });
    const bytes = DashUserSettingsState.encode(message).finish();
    calls[0].onMessage!(DashStateActiveUserSettingsStreamDesc.responseType.deserializeBinary(bytes));

    expect(next).toHaveBeenCalledWith(message);
  });

  it('at least compiles', () => {
    // TODO move the hand-run `client-ts` integration into here, but for now
    // at least check that things compile
    const rpc = {
      unary: jest.fn(),
      invoke: jest.fn(),
    };
    const client = new DashStateClientImpl(rpc);
    client.UserSettings({});
  });
  it('binds rpc function', () => {
    const rpc = {
      unary: jest.fn(),
      invoke: jest.fn(),
    };
    const client = new DashStateClientImpl(rpc);
    const userSettings = client.UserSettings;
    userSettings({});
  });
  it('throws on client streaming call', () => {
    const rpc = {
      unary: jest.fn(),
      invoke: jest.fn(),
    };
    const client = new DashStateClientImpl(rpc);
    const call = () => client.ChangeUserSettingsStream(EMPTY);
    expect(call).toThrow('ts-proto does not yet support client streaming!');
  });

  it('throws error of type GrpcWebError', async () => {
    const client = new DashStateClientImpl(
      new GrpcWebImpl('', {
        transport: NodeHttpTransport(),
      })
    );

    try {
      await client.UserSettings({});
    } catch (e) {
      expect(e).toBeInstanceOf(GrpcWebError);

      if (e instanceof GrpcWebError) {
        expect(e.code).toBeDefined();
        expect(e.metadata).toBeDefined();
      }
    }
  });
});
