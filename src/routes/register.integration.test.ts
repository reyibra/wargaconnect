// @vitest-environment jsdom
import React from "react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

/**
 * BUGFIX INTEGRATION TESTS — warga-registration-fix (Task 4, OPTIONAL)
 *
 * Covers the full end-to-end registration flow at the component level using the
 * same vitest + mocked-Supabase harness established in register.test.ts /
 * register.preservation.test.ts, plus static/structural verification for the two
 * preservation concerns that live outside register.tsx (the database trigger and
 * the login route).
 *
 * What is verified LIVE (mocked Supabase):
 *   - Full flow (Req 2.4): valid form → signUp succeeds (no emailRedirectTo) →
 *     success toast "Pendaftaran terkirim. Tunggu persetujuan admin RT." →
 *     navigate to /menunggu-persetujuan. The trigger metadata (options.data) is
 *     still forwarded so handle_new_user can populate profiles + warga role.
 *   - Duplicate flow (Req 3.2): already-registered email → "Email sudah
 *     terdaftar", no success toast, no navigation (no new account).
 *
 * What is verified STATICALLY (no live Supabase available in CI):
 *   - handle_new_user trigger preservation (Req 3.4): the migration SQL is
 *     inspected to confirm the trigger reads raw_user_meta_data (nama, no_hp,
 *     blok_rumah) and creates a profiles row (status 'pending_verification',
 *     profile_completed false) plus a 'warga' role — and that register.tsx still
 *     passes options.data so the trigger's inputs are preserved by the fix.
 *   - Login-flow preservation (Req 3.3): homeForRole routing by role is asserted
 *     directly, and register.tsx is confirmed NOT to touch the login path
 *     (no signInWithPassword), so the register fix is isolated from login.
 *
 * Validates: Requirements 2.4, 3.3, 3.4
 */

// Hoisted mocks so the vi.mock factories can reference them safely.
const { navigateMock, signUpMock, toastErrorMock, toastSuccessMock } = vi.hoisted(() => ({
  navigateMock: vi.fn(),
  signUpMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

// Mock TanStack Router (same setup as the other register tests).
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

// Import AFTER the mocks are registered. `Route` is the options object here.
import { Route } from "./register";
// homeForRole is a pure routing helper used by the login route (login.tsx).
import { homeForRole } from "@/hooks/use-auth";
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

// Source files inspected for the static/structural checks (paths relative to the
// project root, which is process.cwd() when Vitest runs).
const MIGRATION_SQL = readFileSync(
  resolve(process.cwd(), "supabase/migrations/20260628000000_final_schema.sql"),
  "utf8",
);
const REGISTER_SRC = readFileSync(resolve(process.cwd(), "src/routes/register.tsx"), "utf8");

beforeEach(() => {
  cleanup();
  navigateMock.mockReset();
  signUpMock.mockReset();
  toastErrorMock.mockReset();
  toastSuccessMock.mockReset();
});

describe("Register integration — full happy-path flow (Req 2.4)", () => {
  it("submits a valid form, calls signUp WITHOUT emailRedirectTo (with trigger metadata), shows the success toast, and navigates to /menunggu-persetujuan", async () => {
    // Mimic a project with "Confirm email" OFF: signUp succeeds, no email step.
    signUpMock.mockResolvedValue({ error: null });

    await renderAndSubmit(VALID_FORM);

    // signUp is invoked without the email-confirmation redirect...
    const callArg = signUpMock.mock.calls[0][0] as {
      email?: string;
      options?: { emailRedirectTo?: string; data?: Record<string, unknown> };
    };
    expect(callArg.email).toBe(VALID_FORM.email);
    expect(callArg.options?.emailRedirectTo).toBeUndefined();
    // ...but the trigger metadata (consumed by handle_new_user) is still forwarded.
    expect(callArg.options?.data).toMatchObject({
      nama: VALID_FORM.nama,
      no_hp: VALID_FORM.no_hp,
      blok_rumah: VALID_FORM.blok_rumah,
    });

    // Success toast text is preserved exactly.
    await waitFor(() =>
      expect(toastSuccessMock).toHaveBeenCalledWith(
        "Pendaftaran terkirim. Tunggu persetujuan admin RT.",
      ),
    );
    // And the user is routed to the approval-waiting page.
    await waitFor(() => expect(navigateMock).toHaveBeenCalledWith({ to: "/menunggu-persetujuan" }));
    // A successful registration never surfaces an error toast.
    expect(toastErrorMock).not.toHaveBeenCalled();
  });
});

describe("Register integration — duplicate email flow (Req 3.2 / no new account)", () => {
  it("shows 'Email sudah terdaftar' and does NOT navigate or show success when the email is already registered", async () => {
    signUpMock.mockResolvedValue({ error: { message: "User already registered" } });

    await renderAndSubmit(VALID_FORM);

    await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith("Email sudah terdaftar"));
    // No account was created → no success toast and no navigation to approval.
    expect(toastSuccessMock).not.toHaveBeenCalled();
    expect(navigateMock).not.toHaveBeenCalledWith({ to: "/menunggu-persetujuan" });
  });
});

describe("handle_new_user trigger preservation — static SQL verification (Req 3.4)", () => {
  it("migration defines handle_new_user reading raw_user_meta_data (nama, no_hp, blok_rumah)", () => {
    expect(MIGRATION_SQL).toMatch(/FUNCTION\s+public\.handle_new_user\s*\(/);
    expect(MIGRATION_SQL).toMatch(/raw_user_meta_data->>'nama'/);
    expect(MIGRATION_SQL).toMatch(/raw_user_meta_data->>'no_hp'/);
    expect(MIGRATION_SQL).toMatch(/raw_user_meta_data->>'blok_rumah'/);
  });

  it("migration creates a profiles row with status 'pending_verification' and profile_completed false, plus a 'warga' role", () => {
    expect(MIGRATION_SQL).toMatch(/INSERT INTO public\.profiles/);
    expect(MIGRATION_SQL).toMatch(/'pending_verification'/);
    expect(MIGRATION_SQL).toMatch(/INSERT INTO public\.user_roles[\s\S]*'warga'/);
    // Trigger is wired to fire AFTER INSERT on auth.users.
    expect(MIGRATION_SQL).toMatch(/AFTER INSERT ON auth\.users[\s\S]*handle_new_user/);
  });

  it("the register.tsx fix still forwards options.data so the trigger inputs are preserved", () => {
    // The fix removed emailRedirectTo but MUST keep options.data for the trigger.
    expect(REGISTER_SRC).not.toMatch(/emailRedirectTo/);
    expect(REGISTER_SRC).toMatch(/data:\s*{[\s\S]*nama:[\s\S]*no_hp:[\s\S]*blok_rumah:/);
  });
});

describe("Login-flow preservation — routing helper + isolation (Req 3.3)", () => {
  it("homeForRole routes each role to its home unchanged", () => {
    expect(homeForRole("superadmin")).toBe("/superadmin");
    expect(homeForRole("admin")).toBe("/admin");
    expect(homeForRole("bendahara")).toBe("/bendahara");
    expect(homeForRole("warga")).toBe("/warga");
  });

  it("the register fix is isolated from the login path (register.tsx never calls signInWithPassword)", () => {
    // register.tsx only calls signUp; it does not touch the login/auth path,
    // so login routing by role/status is unaffected by this change.
    expect(REGISTER_SRC).not.toMatch(/signInWithPassword/);
    expect(REGISTER_SRC).toMatch(/supabase\.auth\.signUp/);
  });
});
