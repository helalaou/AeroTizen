import { expect, test } from "vitest";

import { createProgrammeMemory } from "./programmeMemory";

const programmes = ["continue:one", "continue:two", "continue:three"];

test("recalls the last programme that had the focus", () => {
  const memory = createProgrammeMemory();
  expect(memory.recall(programmes)).toBeUndefined();

  memory.remember("continue:two");
  memory.remember("app:youtube");
  memory.remember("input:hdmi:1");
  expect(memory.recall(programmes)).toBe("continue:two");

  memory.remember("continue:three");
  expect(memory.recall(programmes)).toBe("continue:three");
});

test("recalls nothing once the programme has left the row", () => {
  const memory = createProgrammeMemory();
  memory.remember("continue:two");
  expect(memory.recall(["continue:one", "continue:three"])).toBeUndefined();
  expect(memory.recall(["app:youtube"])).toBeUndefined();
});
