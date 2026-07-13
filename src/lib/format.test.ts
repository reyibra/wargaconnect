import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { rupiah, tanggalSingkat, exportCsv } from "@/lib/format";

/**
 * Unit tests for formatting helpers (R14 / Property 13).
 * exportCsv triggers a browser download, so the DOM/URL APIs it touches are
 * mocked in the node environment to capture and assert the generated CSV.
 */

describe("rupiah", () => {
  it("formats a positive amount as IDR without decimals", () => {
    const out = rupiah(1500000);
    expect(out).toContain("Rp");
    // id-ID groups thousands with dots.
    expect(out).toContain("1.500.000");
    // No fractional part rendered.
    expect(out).not.toMatch(/,\d/);
  });

  it("formats zero", () => {
    const out = rupiah(0);
    expect(out).toContain("Rp");
    expect(out).toContain("0");
  });

  it("treats NaN/falsy input as zero (n || 0)", () => {
    expect(rupiah(Number.NaN)).toBe(rupiah(0));
  });
});

describe("tanggalSingkat", () => {
  it("formats a Date with short month in Indonesian locale", () => {
    // Use a local Date to avoid timezone-shift on the day component.
    const out = tanggalSingkat(new Date(2024, 0, 15)); // 15 Jan 2024
    expect(out).toContain("2024");
    expect(out).toContain("15");
    expect(out).toContain("Jan");
  });

  it("accepts an ISO date string", () => {
    const out = tanggalSingkat("2024-12-25T00:00:00");
    expect(out).toContain("2024");
    expect(out).toContain("Des"); // December -> "Des" in id-ID short
  });
});

describe("exportCsv", () => {
  let capturedBlob: Blob | null;
  let clickSpy: ReturnType<typeof vi.fn>;
  let createObjectURL: ReturnType<typeof vi.fn>;
  let revokeObjectURL: ReturnType<typeof vi.fn>;
  const originalDocument = (globalThis as Record<string, unknown>).document;
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  beforeEach(() => {
    capturedBlob = null;
    clickSpy = vi.fn();
    createObjectURL = vi.fn((blob: Blob) => {
      capturedBlob = blob;
      return "blob:mock-url";
    });
    revokeObjectURL = vi.fn();

    URL.createObjectURL = createObjectURL as unknown as typeof URL.createObjectURL;
    URL.revokeObjectURL = revokeObjectURL as unknown as typeof URL.revokeObjectURL;
    (globalThis as Record<string, unknown>).document = {
      createElement: vi.fn(() => ({
        href: "",
        download: "",
        click: clickSpy,
      })),
    };
  });

  afterEach(() => {
    (globalThis as Record<string, unknown>).document = originalDocument;
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    vi.restoreAllMocks();
  });

  async function csvContent(): Promise<string> {
    expect(capturedBlob).not.toBeNull();
    return await capturedBlob!.text();
  }

  it("builds CSV with BOM, header row and data rows separated by CRLF", async () => {
    exportCsv(
      "out.csv",
      ["Nama", "Nominal"],
      [
        ["Budi", 1000],
        ["Ani", 2000],
      ],
    );
    // BOM is emitted as raw UTF-8 bytes EF BB BF (TextDecoder strips it from text()).
    expect(capturedBlob).not.toBeNull();
    const bytes = new Uint8Array(await capturedBlob!.arrayBuffer());
    expect([bytes[0], bytes[1], bytes[2]]).toEqual([0xef, 0xbb, 0xbf]);
    const csv = await csvContent();
    expect(csv).toContain("Nama,Nominal");
    expect(csv).toContain("Budi,1000");
    expect(csv).toContain("Ani,2000");
    // Rows joined by CRLF.
    expect(csv).toContain("\r\n");
  });

  it("quotes and escapes fields containing commas, quotes, or newlines", async () => {
    exportCsv("out.csv", ["Field"], [["a,b"], ['has "quote"'], ["line1\nline2"], ["plain"]]);
    const csv = await csvContent();
    // Comma -> wrapped in quotes.
    expect(csv).toContain('"a,b"');
    // Embedded quotes are doubled and wrapped.
    expect(csv).toContain('"has ""quote"""');
    // Newline -> wrapped in quotes.
    expect(csv).toContain('"line1\nline2"');
    // Plain value stays unquoted.
    expect(csv).toContain("plain");
    expect(csv).not.toContain('"plain"');
  });

  it("triggers a download via an anchor click and revokes the object URL", async () => {
    exportCsv("report.csv", ["A"], [["x"]]);
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:mock-url");
  });

  it("renders null/undefined cells as empty strings", async () => {
    exportCsv("out.csv", ["A", "B"], [[null as unknown as string, undefined as unknown as string]]);
    const csv = await csvContent();
    const lines = csv.split("\r\n");
    // Second line is the data row: empty,empty
    expect(lines[1]).toBe(",");
  });
});
