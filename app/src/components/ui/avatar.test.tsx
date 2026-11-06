import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Avatar } from "./avatar";

const PATH = "0b1e8a4c-7d2f-4c3a-9e5b-1a2b3c4d5e6f/f47ac10b-58cc-4372-a567-0e02b2c3d479.webp";

describe("Avatar", () => {
  it("shows initials with an accessible name when there is no photo", () => {
    render(<Avatar name="Maya Rodriguez" path={null} />);
    expect(screen.getByRole("img", { name: "Maya Rodriguez (no photo)" })).toHaveTextContent("MR");
  });

  it("shows the photo from the same-origin avatar route with meaningful alt text", () => {
    render(<Avatar name="Maya Rodriguez" path={PATH} />);
    const img = screen.getByRole("img", { name: "Photo of Maya Rodriguez" });
    expect(img).toHaveAttribute("src", `/api/avatars/${PATH}`);
  });

  it("falls back to initials when the image cannot load", () => {
    render(<Avatar name="Maya Rodriguez" path={PATH} />);
    fireEvent.error(screen.getByRole("img", { name: "Photo of Maya Rodriguez" }));
    expect(screen.getByRole("img", { name: "Maya Rodriguez (no photo)" })).toHaveTextContent("MR");
  });

  it("is hidden from assistive technology when decorative", () => {
    const { container } = render(<Avatar name="Maya Rodriguez" path={PATH} decorative />);
    expect(screen.queryByRole("img")).toBeNull();
    expect(container.querySelector("img")).toHaveAttribute("alt", "");
  });

  it("never renders an unsafe path as an image URL", () => {
    render(<Avatar name="Maya" path="https://evil.example/a.webp" />);
    expect(screen.getByRole("img", { name: "Maya (no photo)" })).toBeInTheDocument();
  });

  it("prefers a local preview when given", () => {
    render(<Avatar name="Maya" path={PATH} previewUrl="blob:http://localhost/1" alt="Preview of your new photo" />);
    expect(screen.getByRole("img", { name: "Preview of your new photo" })).toHaveAttribute("src", "blob:http://localhost/1");
  });
});
