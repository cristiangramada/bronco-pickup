import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Button } from "./button";
import { Notice } from "./feedback";
import { TextField } from "./field";

describe("TextField", () => {
  it("associates label, help and error with the input", () => {
    render(<TextField label="Game title" help="Up to 120 characters." error="Title is required." />);
    const input = screen.getByLabelText("Game title");
    expect(input).toHaveAttribute("aria-invalid", "true");
    expect(input).toHaveAccessibleDescription("Up to 120 characters. Title is required.");
  });
});

describe("Button", () => {
  it("disables and announces busy state while pending", () => {
    render(<Button pending pendingLabel="Saving…">Save</Button>);
    const btn = screen.getByRole("button", { name: "Saving…" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
  });
});

describe("Notice", () => {
  it("uses alert role for live errors and no role for static notices", () => {
    const { rerender } = render(<Notice tone="error" title="Failed" />);
    expect(screen.getByRole("alert")).toHaveTextContent("Failed");
    rerender(<Notice tone="warning" title="Static" live={false} />);
    expect(screen.queryByRole("status")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
