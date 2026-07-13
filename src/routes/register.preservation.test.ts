// @vitest-environment jsdom
import React from "react";
import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import fc from "fast-check";

/**
 * BUGFIX PRESERVATION TESTS — warga-registration-fix (Task 2)
 *
 * Property 2: Preservation — Perilaku Non-Bug Tidak Berubah.
 *
 * Observation-first methodology: these tests CAPTURE the behavior of the UNFIXED
 * code for inputs where the bug condition does NOT hold, so they are EXPECTED TO
 * PASS on the current (unfixed) code. They establish the baseline that must remain
 * identical after the fix in Task 3.
 *
 * Covered non-bug domain:
 *   - Client validation (Requirement 3.1): for every form that is invalid
 *     (bad email / password < 8 / mismatched konfirmasi / invalid no_hp), the
 *     submission is blocked client-side and `supabase.auth.signUp` is NEVER
 *     called. For fields gated by Zod (no_hp, password, konfirmasi) the exact
 *     existing Zod message is shown; the invalid-email case is additionally
 *     blocked by the browser's native <input type="email"> validation before
 *     onSubmit runs (so no toast fires, but signUp is still never reached).
 *   - Duplicate email (Requirement 3.2): when `signUp` returns an error whose
 *     message contains "registered", the toast shows "Email sudah terdaftar".
 *
 * Login flow (3.3) and the `handle_new_user` trigger (3.4) live on other
 * routes / the database and are deferred to the integration task (Task 4).
 *
 * Validates: Requirements 3.1, 3.2
 */

// Hoisted mocks so the vi.mock factories can reference them safely.
const { navigateMock, signUpMock, toastErrorMock, toastSuccessMock } = vi.hoisted(() => ({
  navigateMock: vi.fn(),
  signUpMock: vi.fn(),
  toastErrorMock: vi.fn(),
  toastSuccessMock: vi.fn(),
}));

// Mock TanStack Router (same setup as the exploration test in register.test.ts).
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (opts: unknown) => opts,
  useNavigate: () => navigateMock,
  Link: ({ children, ...rest }: { children?: React.ReactNode }) =>
    React.createElement("a", rest as Record<string, unknown>, children),
}));

// Mock the Supabase client so we can observe whether signUp is called.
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

/**
 * Renders the register page, fills every field, and submits. Returns the render
 * result so each property run can `unmount()` its own tree — keeping runs fully
 * isolated (important when many runs execute back-to-back under fast-check).
 */
function renderFillSubmit(form: Form) {
  const utils = render(React.createElement(RegisterPage));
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
  return utils;
}

function resetMocks() {
  navigateMock.mockReset();
  signUpMock.mockReset();
  toastErrorMock.mockReset();
  toastSuccessMock.mockReset();
}

// ---- Generators -----------------------------------------------------------
const letters = "abcdefghijklmnopqrstuvwxyz".split("");
const alpha = (min: number, max: number) =>
  fc.array(fc.constantFrom(...letters), { minLength: min, maxLength: max }).map((a) => a.join(""));

// Valid building blocks (each independently passes the Zod schema).
const validNama = alpha(3, 20);
const validEmail = fc
  .record({ local: alpha(1, 12), domain: alpha(1, 10) })
  .map(({ local, domain }) => `${local}@${domain}.id`);
const validNoHp = fc
  .record({
    secondDigit: fc.integer({ min: 1, max: 9 }),
    rest: fc
      .array(fc.integer({ min: 0, max: 9 }), { minLength: 6, maxLength: 11 })
      .map((a) => a.join("")),
  })
  .map(({ secondDigit, rest }) => `08${secondDigit}${rest}`);
const validBlok = alpha(1, 10);
const validPassword = alpha(8, 30);

// A fully valid form generator, used as the base for single-field mutations and
// for the duplicate-email property.
const validFormArb: fc.Arbitrary<Form> = fc
  .record({
    nama: validNama,
    email: validEmail,
    no_hp: validNoHp,
    blok_rumah: validBlok,
    password: validPassword,
  })
  .map((r) => ({ ...r, konfirmasi: r.password }));

// Each generator mutates exactly ONE field.
//
// `zodMessage` is the exact existing Zod message that reaches the toast WHEN the
// submit actually runs `onSubmit`. It is `null` for the invalid-email case: the
// Email <input type="email"> is subject to the browser's native HTML5 constraint
// validation, which blocks form submission for a malformed address (no "@")
// BEFORE `onSubmit` (and thus Zod) ever runs. That is the real unfixed behavior we
// must preserve — no toast, but crucially the submission never reaches Supabase.
//
// For non-email fields there is no native constraint, so submission proceeds and
// the FIRST Zod issue is shown. `issues[0]` follows schema declaration order:
// nama, email, no_hp, blok_rumah, password, then the password/konfirmasi
// refinement last.
type InvalidCase = { form: Form; zodMessage: string | null };

// Invalid email: an alphabetic string with no "@" — rejected by BOTH the native
// email input and z.email(). Native validation blocks submit first, so no toast
// appears; the key preserved guarantee is that signUp is never called.
const invalidEmailArb: fc.Arbitrary<InvalidCase> = fc
  .record({ base: validFormArb, badEmail: alpha(1, 15) })
  .map(({ base, badEmail }) => ({
    form: { ...base, email: badEmail },
    zodMessage: null,
  }));

// Invalid no_hp: letters never match the Indonesian phone regex; email is a valid
// address so native validation passes and Zod is the gate. no_hp is the first
// failing field.
const invalidNoHpArb: fc.Arbitrary<InvalidCase> = fc
  .record({ base: validFormArb, badHp: alpha(3, 12) })
  .map(({ base, badHp }) => ({
    form: { ...base, no_hp: badHp },
    zodMessage: "Nomor HP Indonesia tidak valid",
  }));

// Password shorter than 8 chars: nama/email/no_hp/blok are valid, so password is
// the first failing field. konfirmasi mirrors password so it isn't a second error.
const shortPasswordArb: fc.Arbitrary<InvalidCase> = fc
  .record({ base: validFormArb, shortPw: alpha(1, 7) })
  .map(({ base, shortPw }) => ({
    form: { ...base, password: shortPw, konfirmasi: shortPw },
    zodMessage: "Password minimal 8 karakter",
  }));

// Mismatched konfirmasi: every field is valid so the object parse succeeds and the
// only failure is the refinement comparing password to konfirmasi.
const mismatchArb: fc.Arbitrary<InvalidCase> = fc
  .record({ base: validFormArb, suffix: alpha(1, 5) })
  .map(({ base, suffix }) => ({
    form: { ...base, konfirmasi: `${base.password}${suffix}` },
    zodMessage: "Konfirmasi password tidak sama",
  }));

const invalidCaseArb: fc.Arbitrary<InvalidCase> = fc.oneof(
  invalidEmailArb,
  invalidNoHpArb,
  shortPasswordArb,
  mismatchArb,
);

beforeEach(() => {
  cleanup();
  resetMocks();
});

describe("Register page — Preservation (Property 2)", () => {
  it("3.1 blocks every invalid form client-side (Zod message where applicable) and never calls supabase.auth.signUp", async () => {
    await fc.assert(
      fc.asyncProperty(invalidCaseArb, async ({ form, zodMessage }) => {
        // Clean up at the START so a run that threw previously cannot leave a
        // stale tree behind (which would cause duplicate-element lookups).
        cleanup();
        resetMocks();
        renderFillSubmit(form);

        if (zodMessage !== null) {
          // Fields gated by Zod: the exact existing message for the violated
          // field is shown to the user.
          await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith(zodMessage));
        } else {
          // Invalid email: native HTML5 validation blocks the submit before
          // onSubmit runs. Give any handler a chance to (not) run, then confirm
          // nothing was triggered.
          await new Promise((r) => setTimeout(r, 40));
          expect(toastErrorMock).not.toHaveBeenCalled();
        }

        // The universal preserved guarantee for EVERY invalid input: it is
        // rejected client-side, so Supabase is never touched and there is no
        // navigation to the approval page.
        expect(signUpMock).not.toHaveBeenCalled();
        expect(navigateMock).not.toHaveBeenCalled();
      }),
      { numRuns: 16 },
    );
  }, 30000);

  it("3.2 shows 'Email sudah terdaftar' when signUp reports the email is already registered", async () => {
    const registeredMessageArb = fc.constantFrom(
      "User already registered",
      "already registered",
      "A user with this email address has already been registered",
    );

    await fc.assert(
      fc.asyncProperty(validFormArb, registeredMessageArb, async (form, message) => {
        // Clean up at the START so a prior run cannot leave a stale tree behind.
        cleanup();
        resetMocks();
        signUpMock.mockResolvedValue({ error: { message } });

        renderFillSubmit(form);

        // Wait on the terminal condition: the friendly Bahasa Indonesia duplicate
        // message is shown.
        await waitFor(() => expect(toastErrorMock).toHaveBeenCalledWith("Email sudah terdaftar"));

        // Duplicate registration does not reach the success path.
        expect(toastSuccessMock).not.toHaveBeenCalled();
        expect(navigateMock).not.toHaveBeenCalledWith({ to: "/menunggu-persetujuan" });
      }),
      { numRuns: 15 },
    );
  }, 20000);
});
