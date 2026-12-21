import { expect, test } from "vitest";
import { cn } from "@/lib/utils";

test("同じ種類のクラスが重なったら、後ろのものだけを残す", () => {
  expect(cn("px-2 text-sm", "px-4")).toBe("text-sm px-4");
});
