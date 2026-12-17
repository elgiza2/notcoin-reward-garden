import { describe, expect, it } from "vitest";
import { broadcastChunkMeta, parseBroadcastChunk } from "./contest-offer";

describe("contest broadcast chunking", () => {
  it("defaults to offset 0 limit 150", () => {
    expect(parseBroadcastChunk(new URLSearchParams(), null)).toEqual({ offset: 0, limit: 150 });
  });
  it("query wins over body, clamps limit", () => {
    expect(parseBroadcastChunk(new URLSearchParams("offset=300&limit=9999"), { offset: 1, limit: 1 }))
      .toEqual({ offset: 300, limit: 500 });
    expect(parseBroadcastChunk(new URLSearchParams(), { offset: -5, limit: 0 })).toEqual({ offset: 0, limit: 1 });
  });
  it("walks nextOffset until done", () => {
    expect(broadcastChunkMeta(190, 0, 150)).toEqual({ nextOffset: 150, done: false });
    expect(broadcastChunkMeta(190, 150, 40)).toEqual({ nextOffset: null, done: true });
  });
});
