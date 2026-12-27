import "reflect-metadata";
import { PATTERN_METADATA } from "@nestjs/microservices/constants";
import { GetObjectRequest, Object as StorageObject, StorageServiceControllerMethods } from "./global-this-object";

describe("global-this-object", () => {
  it("creates messages from the prototype defaults", () => {
    const decoded = StorageObject.decode(StorageObject.encode({ name: "a.txt", size: 0 }).finish());
    expect(decoded.name).toBe("a.txt");
    expect(decoded.size).toBe(0);
    expect(decoded.hasOwnProperty("size")).toBe(false);

    const partial = GetObjectRequest.fromPartial({ name: "b.txt" });
    expect(partial.name).toBe("b.txt");
  });

  it("registers the controller methods", () => {
    @StorageServiceControllerMethods()
    class StorageController {
      getObject(request: GetObjectRequest): StorageObject {
        return StorageObject.fromPartial({ name: request.name });
      }
    }

    expect(Reflect.getMetadata(PATTERN_METADATA, StorageController.prototype.getObject)).toEqual([
      { service: "StorageService", rpc: "getObject", streaming: "no_stream" },
    ]);
  });
});
