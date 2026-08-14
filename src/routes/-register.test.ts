// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  useNavigate: () => vi.fn(),
  Link: ({ children, ...rest }: { children?: React.ReactNode }) =>
    React.createElement("a", rest as Record<string, unknown>, children),
}));

import { RegisterPage } from "./register";
import { mapSignUpError } from "@/lib/signup-helpers";

describe("Register page — Centralized NIK Registration Info", () => {
  it("renders centralized registration guidance", () => {
    render(React.createElement(RegisterPage));
    expect(screen.getByText("Pendaftaran Warga Terpusat")).toBeTruthy();
    expect(screen.getAllByText(/Ketua RT 008\/001/i).length).toBeGreaterThan(0);
  });

  it("maps sign up error messages correctly", () => {
    expect(mapSignUpError("User already registered")).toContain("Email sudah terdaftar");
    expect(mapSignUpError("email rate limit exceeded")).toContain("Terlalu banyak percobaan");
  });
});
