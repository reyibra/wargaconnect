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
import { getRoleLabel } from "@/hooks/use-auth";

describe("Register page — Preservation Tests", () => {
  it("renders page without crashing", () => {
    render(React.createElement(RegisterPage));
    expect(screen.getByText("Kembali ke Beranda")).toBeTruthy();
  });

  it("formats new standardized role labels", () => {
    expect(getRoleLabel("superadmin")).toBe("Admin RT 008/001");
    expect(getRoleLabel("admin")).toBe("Ketua RT 008/001");
    expect(getRoleLabel("bendahara")).toBe("Bendahara RT 008/001");
    expect(getRoleLabel("warga")).toBe("Warga RT 008/001");
  });
});
