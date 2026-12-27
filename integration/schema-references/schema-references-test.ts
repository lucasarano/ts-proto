import {
  DateMessage,
  FooBar,
  Lookup_ServiceClientImpl,
  Outer,
  OuterInner,
  OuterKind,
  protoMetadata,
  TopKind,
} from "./schema-references";

describe("schema-references", () => {
  it("keys references by the proto type name", () => {
    expect(protoMetadata.references).toEqual({
      ".refs.Foo_Bar": FooBar,
      ".refs.Date": DateMessage,
      ".refs.Outer": Outer,
      ".refs.Outer.Inner": OuterInner,
      ".refs.Outer.Kind": OuterKind,
      ".refs.Top_Kind": TopKind,
      ".refs.Lookup_Service": Lookup_ServiceClientImpl,
    });
  });
});
