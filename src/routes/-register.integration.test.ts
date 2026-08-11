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
import { homeForRole } from "@/hooks/use-auth";

describe("Register page — Integration & Routing", () => {
  it("renders login redirect link", () => {
    render(React.createElement(RegisterPage));
    expect(screen.getByText("Masuk dengan NIK")).toBeTruthy();
  });

  it("routes roles correctly", () => {
    expect(homeForRole("superadmin")).toBe("/superadmin");
    expect(homeForRole("admin")).toBe("/admin");
    expect(homeForRole("bendahara")).toBe("/bendahara");
    expect(homeForRole("warga")).toBe("/warga");
  });
});
