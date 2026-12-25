import { Comment, Timestamp } from "./comment";

describe("own Timestamp message next to google.protobuf.Timestamp", () => {
  const position: Timestamp = { minutes: 1, seconds: 30 };
  const comment: Comment = {
    clip: { uploadedAt: new Date("2024-01-01T00:00:00.000Z") },
    position,
    createdAt: new Date("2024-01-02T00:00:00.500Z"),
  };

  it("round trips both", () => {
    expect(Comment.decode(Comment.encode(comment).finish())).toEqual(comment);
    expect(Comment.fromJSON(Comment.toJSON(comment))).toEqual(comment);
  });

  it("reads google.protobuf.Timestamp from an object in fromJSON", () => {
    const { createdAt } = Comment.fromJSON({ createdAt: { seconds: 1, nanos: 500_000_000 } });
    expect(createdAt).toEqual(new Date(1_500));
  });
});
