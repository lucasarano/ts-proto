import * as path from "path";
import { loadSync } from "@grpc/proto-loader";
import { User } from "./field-names";

// NestJS loads the .proto file with @grpc/proto-loader, which names the fields with protobufjs' camelCase,
// so the objects it hands to and takes from a controller have to use the same names as the generated types.
describe("nestjs-field-names", () => {
  const definition = loadSync(path.join(__dirname, "field-names.proto"));
  const getUser = (definition["fieldNames.UserService"] as any).GetUser;

  it("keeps every field of a message that goes through proto-loader", () => {
    const user: User = { user_ID: "u1", MAX_COUNT: 3, displayName: "John" };
    const bytes = getUser.responseSerialize(user);
    expect(getUser.responseDeserialize(bytes)).toEqual(user);
  });
});
