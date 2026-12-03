import { describe, expect, it } from "vitest";
import { passColorForRank } from "./BoardingPassCard";

describe("passColorForRank", () => {
  it("attribue les couleurs par rang, en boucle", () => {
    expect([0, 1, 2, 3, 4, 5, 6].map(passColorForRank)).toEqual([
      "lime", "violet", "pink", "sky", "sand", "lime", "violet",
    ]);
  });
  it("tolère un rang négatif", () => {
    expect(passColorForRank(-1)).toBe("sand");
  });
});
