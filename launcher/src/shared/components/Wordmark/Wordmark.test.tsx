import { render, screen } from "@testing-library/preact";
import { expect, test } from "vitest";

import { Wordmark } from "./Wordmark";

test("wordmark announces the product name and inherits theme ink", () => {
  const { container } = render(<Wordmark />);
  expect(screen.getByRole("img", { name: "AeroTizen" })).toBeTruthy();
  expect(container.querySelector('path[fill="currentColor"]')).toBeTruthy();
});
