export function mapSignUpError(message: string): string {
  const m = (message ?? "").toLowerCase();
  if (m.includes("registered")) return "Email sudah terdaftar";
  if (m.includes("rate limit")) return "Terlalu banyak percobaan. Coba lagi beberapa saat.";
  if (m.includes("invalid email") || m.includes("valid email"))
    return "Alamat email tidak dapat digunakan. Periksa kembali email Anda.";
  if (m.includes("password")) return "Password tidak memenuhi syarat keamanan. " + message;

  return `Pendaftaran gagal: ${message}`;
}
