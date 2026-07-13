// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import fc from "fast-check";

/**
 * BUGFIX EXPLORATION TEST — warga-registration-fix (Task 1)
 *
 * Property 1: Bug Condition — Pendaftaran Warga Gagal Karena Konfirmasi Email.
 *
 * These tests ENCODE THE EXPECTED (fixed) behavior described in design.md, so on
 * the UNFIXED code they are EXPECTED TO FAIL. The failures are the counterexamples
 * that prove the bug exists:
 *   - Test A: `signUp` is still called WITH `options.emailRedirectTo` (triggers the
 *             email-confirmation flow that blocks registration).
 *   - Test B/C: legitimate Supabase failures ("Email address is invalid",
 *             "email rate limit exceeded") are shown as raw English messages
 *             instead of a friendly Bahasa Indonesia message.
 *
 * Scoped PBT approach: `isBugCondition` requires a form that passes Zod + an email
 * that is not yet registered + the email-confirmation flow being active. We scope
 * the property to randomly-generated VALID forms (so Zod passes and `signUp` is
 * reached) and mock `supabase.auth.signUp` to mimic Supabase behavior when
 * "Confirm email" is active and `emailRedirectTo` is sent.
 *
 * Validates: Requirements 1.1, 1.2, 1.3, 1.4
 */

// Hoisted mocks so the vi.mock factories can reference them safely.
const { navigateMock, signUpMock, toastErrorMock, toastSuccessMock } = vi.hoisted(() => ({
  navigateMock: vi.fn(),
  signUpMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

// Mock TanStack Router. Under Vitest the Start plugin is disabled (see
// vite.config.ts), so register.tsx keeps its plain imports and `createFileRoute`
// simply returns the route options — letting us grab the page component and
// render it directly without a RouterProvider.
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  useNavigate: () => navigateMock,
  Link: ({ children, ...rest }: { children?: React.ReactNode }) =>
    React.createElement("a", rest as Record<string, unknown>, children),
}));

// Mock the Supabase client so we control signUp's arguments and result.
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { auth: { signUp: (...args: unknown[]) => signUpMock(...args) } },
}));

// Mock sonner toasts so we can assert on the messages shown to the user.
vi.mock("sonner", () => ({
  toast: {
    error: (...args: unknown[]) => toastErrorMock(...args),
    success: (...args: unknown[]) => toastSuccessMock(...args),
  },
}));

// Import AFTER the mocks are registered. `Route` is the options object here, so
// `Route.component` is the RegisterPage component.
import { Route } from "./register";
const RegisterPage = (Route as unknown as { component: React.ComponentType }).component;

type Form = {
  nama: string;
  email: string;
  no_hp: string;
  blok_rumah: string;
  password: string;
  konfirmasi: string;
};

const VALID_FORM: Form = {
  nama: "Warga Uji",
  email: "testeer@wargaconnect.id",
  no_hp: "081234567890",
  blok_rumah: "B12",
  password: "password123",
  konfirmasi: "password123",
};

/** Renders the register page, fills every field, and submits the form. */
async function renderAndSubmit(form: Form) {
  render(React.createElement(RegisterPage));
  fireEvent.change(screen.getByLabelText("Nama Lengkap"), { target: { value: form.nama } });
  fireEvent.change(screen.getByLabelText("Email"), { target: { value: form.email } });
  fireEvent.change(screen.getByLabelText("Nomor HP"), { target: { value: form.no_hp } });
  fireEvent.change(screen.getByLabelText("Blok / Nomor Rumah"), {
    target: { value: form.blok_rumah },
  });
  fireEvent.change(screen.getByLabelText("Password"), { target: { value: form.password } });
  fireEvent.change(screen.getByLabelText("Konfirmasi Password"), {
    target: { value: form.konfirmasi },
  });
  fireEvent.click(screen.getByRole("button", { name: /Daftar Sekarang/i }));
  await waitFor(() => expect(signUpMock).toHaveBeenCalled());
}

// Generators that produce forms which always pass the Zod schema in register.tsx,
// so the handler always reaches supabase.auth.signUp (the bug condition surface).
const letters = "abcdefghijklmnopqrstuvwxyz".split("");
const alpha = (min: number, max: number) =>
  fc.array(fc.constantFrom(...letters), { minLength: min, maxLength: max }).map((a) => a.join(""));

const validFormArb: fc.Arbitrary<Form> = fc
  .record({
    nama: alpha(3, 20),
    local: alpha(1, 12),
    domain: alpha(1, 10),
    // no_hp must match /^(\+62|62|0)8[1-9][0-9]{6,11}$/
    secondDigit: fc.integer({ min: 1, max: 9 }),
    rest: fc
      .array(fc.integer({ min: 0, max: 9 }), { minLength: 6, maxLength: 11 })
      .map((a) => a.join("")),
    blok_rumah: alpha(1, 10),
    password: alpha(8, 30),
  })
  .map(({ nama, local, domain, secondDigit, rest, blok_rumah, password }) => ({
    nama,
    email: `${local}@${domain}.id`,
    no_hp: `08${secondDigit}${rest}`,
    blok_rumah,
    password,
    konfirmasi: password,
  }));

beforeEach(() => {
  cleanup();
  navigateMock.mockReset();
  signUpMock.mockReset();
  toastErrorMock.mockReset();
  toastSuccessMock.mockReset();
});

describe("Register page — Bug Condition (Property 1)", () => {
  it("A. does NOT send options.emailRedirectTo to supabase.auth.signUp (scoped PBT over valid forms)", async () => {
    await fc.assert(
      fc.asyncProperty(validFormArb, async (form) => {
        cleanup();
        signUpMock.mockReset();
        navigateMock.mockReset();
        // Mimic a project with "Confirm email" OFF: signUp succeeds.
        signUpMock.mockResolvedValue({ error: null });

        await renderAndSubmit(form);

        const callArg = signUpMock.mock.calls[0][0] as {
          options?: { emailRedirectTo?: string; data?: Record<string, unknown> };
        };
        // EXPECTED (fixed) behavior: no email-confirmation redirect is requested.
        expect(callArg.options?.emailRedirectTo).toBeUndefined();
        // The trigger metadata must still be forwarded.
        expect(callArg.options?.data).toMatchObject({
          nama: form.nama,
          no_hp: form.no_hp,
          blok_rumah: form.blok_rumah,
        });
      }),
      { numRuns: 15 },
    );
  });

  it("B. maps 'Email address is invalid' to a Bahasa Indonesia message and does not navigate", async () => {
    signUpMock.mockResolvedValue({ error: { message: "Email address is invalid" } });

    await renderAndSubmit(VALID_FORM);
    await waitFor(() => expect(toastErrorMock).toHaveBeenCalled());

    // No account was created, so we must NOT proceed to the approval page.
    expect(navigateMock).not.toHaveBeenCalledWith({ to: "/menunggu-persetujuan" });
    // EXPECTED (fixed) behavior: the raw English message is not shown to the user.
    expect(toastErrorMock).not.toHaveBeenCalledWith("Email address is invalid");
  });

  it("C. maps 'email rate limit exceeded' to a Bahasa Indonesia message and does not navigate", async () => {
    signUpMock.mockResolvedValue({ error: { message: "email rate limit exceeded" } });

    await renderAndSubmit(VALID_FORM);
    await waitFor(() => expect(toastErrorMock).toHaveBeenCalled());

    expect(navigateMock).not.toHaveBeenCalledWith({ to: "/menunggu-persetujuan" });
    // EXPECTED (fixed) behavior: the raw English message is not shown to the user.
    expect(toastErrorMock).not.toHaveBeenCalledWith("email rate limit exceeded");
  });
});
