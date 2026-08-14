// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { loginByNik, adminResetNikPassword, updateWargaProfile } from "@/lib/warga-kk.functions";

type MockFnObj = {
  _validator?: (v: unknown) => unknown;
  _handler?: (h: unknown) => unknown;
  middleware?: () => MockFnObj;
  validator?: (v: (input: unknown) => unknown) => MockFnObj;
  handler?: (h: (args: { data: unknown; context: unknown }) => unknown) => MockFnObj;
};

vi.mock("@tanstack/react-start", () => ({
  createServerFn: () => {
    const fnObj: MockFnObj = {
      middleware: () => fnObj,
      validator: (v: (input: unknown) => unknown) => {
        fnObj._validator = v;
        return fnObj;
      },
      handler: (h: (args: { data: unknown; context: unknown }) => unknown) => {
        fnObj._handler = h;
        return fnObj;
      },
    };
    return fnObj;
  },
}));

vi.mock("@/integrations/supabase/auth-middleware", () => ({
  requireSupabaseAuth: vi.fn(),
}));

vi.mock("@/integrations/supabase/client.server", () => ({
  supabaseAdmin: {
    from: vi.fn(),
    auth: {
      admin: {
        listUsers: vi.fn(),
        createUser: vi.fn(),
        updateUserById: vi.fn(),
      },
      signInWithPassword: vi.fn(),
    },
  },
}));

describe("Login & Data Warga Password Sync", () => {
  it("validates that NIK login requires a password", () => {
    const fnObj = loginByNik as unknown as { _validator: { parse: (d: unknown) => unknown } };
    const validator = fnObj._validator;
    expect(validator).toBeDefined();

    // Invalid: missing password
    expect(() => validator.parse({ nik: "3171010101010001" })).toThrow();

    // Invalid: short / invalid NIK
    expect(() => validator.parse({ nik: "123", password: "password123" })).toThrow();

    // Valid: 16 digit NIK & password provided
    const valid = validator.parse({ nik: "3171010101010001", password: "password123" });
    expect(valid).toEqual({ nik: "3171010101010001", password: "password123" });
  });

  it("validates adminResetNikPassword input schema", () => {
    const fnObj = adminResetNikPassword as unknown as {
      _validator: { parse: (d: unknown) => unknown };
    };
    const validator = fnObj._validator;
    expect(validator).toBeDefined();

    // Invalid: password too short (< 6 chars)
    expect(() => validator.parse({ nik: "3171010101010001", newPassword: "123" })).toThrow();

    // Valid: 16 digit NIK & password >= 6 chars
    const valid = validator.parse({ nik: "3171010101010001", newPassword: "newsecretpassword" });
    expect(valid).toEqual({ nik: "3171010101010001", newPassword: "newsecretpassword" });
  });

  it("validates updateWargaProfile input schema", () => {
    const fnObj = updateWargaProfile as unknown as {
      _validator: { parse: (d: unknown) => { nama: string; no_hp: string } };
    };
    const validator = fnObj._validator;
    expect(validator).toBeDefined();

    expect(() => validator.parse({ nama: "A" })).toThrow();
    const valid = validator.parse({
      nama: "Andi Rifansa",
      no_hp: "0893824982398",
      blok_rumah: "21",
    });
    expect(valid.nama).toBe("Andi Rifansa");
    expect(valid.no_hp).toBe("0893824982398");
  });
});
