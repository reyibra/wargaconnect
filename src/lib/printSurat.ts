import { formatDDMMYYYY } from "./format";

export interface SuratPengantarData {
  id: string;
  nama?: string | null;
  nik?: string | null;
  no_kk?: string | null;
  no_hp?: string | null;
  blok_rumah?: string | null;
  tanggal_lahir?: string | null;
  jenis_kelamin?: string | null;
  pekerjaan?: string | null;
  emergency_contact?: string | null;
  jenis_layanan: string;
  keterangan?: string | null;
  created_at: string;
  status: string;
}

export function printSuratPengantar(data: SuratPengantarData) {
  const isApproved = data.status === "disetujui";
  const tanggalFormat = data.created_at ? formatDDMMYYYY(data.created_at.split("T")[0]) : "-";

  const blokRumahText = data.blok_rumah ? `Blok ${data.blok_rumah}, RT 008/001` : "—";

  const tglLahirText = data.tanggal_lahir ? formatDDMMYYYY(data.tanggal_lahir) : "—";

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const ttdUrl = `${origin}/ttd_rt.png`;

  const htmlContent = `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Surat Pengantar RT - ${data.nama || "Warga"}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 12mm 15mm;
    }
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      line-height: 1.5;
      font-size: 11pt;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .no-print-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      padding: 12px 20px;
      border-radius: 12px;
      margin: 20px auto;
      max-width: 750px;
      font-size: 13px;
      box-shadow: 0 1px 3px rgba(0,0,0,0.05);
    }
    .no-print-btn {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background-color: #2563eb;
      color: white;
      border: none;
      padding: 8px 18px;
      font-size: 13px;
      font-weight: 600;
      border-radius: 8px;
      cursor: pointer;
      text-decoration: none;
      transition: background-color 0.15s ease;
    }
    .no-print-btn:hover {
      background-color: #1d4ed8;
    }
    @media print {
      .no-print-bar {
        display: none !important;
      }
      body {
        background: #ffffff;
      }
      .letter-container {
        padding: 0 !important;
        margin: 0 !important;
        max-width: 100% !important;
      }
      .letter-card {
        border: none !important;
        box-shadow: none !important;
        padding: 0 !important;
        border-radius: 0 !important;
      }
    }
    .letter-container {
      max-width: 750px;
      margin: 0 auto;
      padding: 10px 10px 30px 10px;
    }
    .letter-card {
      border: 1px solid #e2e8f0;
      border-radius: 16px;
      padding: 32px;
      background: #ffffff;
    }
    .header {
      text-align: center;
      border-bottom: 2px solid #0f172a;
      padding-bottom: 14px;
      margin-bottom: 20px;
    }
    .header h1 {
      font-size: 15pt;
      font-weight: 800;
      letter-spacing: 0.05em;
      text-transform: uppercase;
      margin-bottom: 4px;
      color: #0f172a;
    }
    .header p.subtitle {
      font-size: 9pt;
      font-weight: 700;
      text-transform: uppercase;
      color: #475569;
      letter-spacing: 0.03em;
      margin-bottom: 3px;
    }
    .header p.address {
      font-size: 8.5pt;
      color: #64748b;
    }
    .doc-title {
      text-align: center;
      margin-bottom: 20px;
    }
    .doc-title h2 {
      font-size: 13pt;
      font-weight: 700;
      text-transform: uppercase;
      text-decoration: underline;
      letter-spacing: 0.02em;
      color: #0f172a;
    }
    .doc-title p {
      font-size: 9pt;
      color: #64748b;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      margin-top: 3px;
    }
    .content-body {
      font-size: 10pt;
    }
    .intro-text, .purpose-intro, .closing-text {
      margin-bottom: 14px;
      color: #1e293b;
      line-height: 1.6;
    }
    .details-box {
      background-color: rgba(241, 245, 249, 0.6);
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 14px 18px;
      margin-bottom: 16px;
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
      font-size: 9.5pt;
    }
    .details-table {
      width: 100%;
      border-collapse: collapse;
    }
    .details-table td {
      padding: 3.5px 0;
      vertical-align: top;
    }
    .details-table td.label {
      color: #64748b;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      width: 230px;
    }
    .details-table td.colon {
      width: 15px;
      font-weight: 700;
      color: #0f172a;
    }
    .details-table td.value {
      font-weight: 700;
      color: #0f172a;
    }
    .purpose-box {
      background-color: rgba(241, 245, 249, 0.6);
      border: 1px solid #e2e8f0;
      border-radius: 12px;
      padding: 12px 18px;
      margin-bottom: 16px;
    }
    .purpose-box .title {
      font-size: 9.5pt;
      font-weight: 800;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      margin-bottom: 3px;
      color: #0f172a;
    }
    .purpose-box .desc {
      font-size: 9pt;
      color: #334155;
      word-break: break-word;
    }
    .closing-text {
      font-size: 9pt;
      color: #64748b;
    }
    .signature-section {
      margin-top: 24px;
      padding-top: 16px;
      border-top: 1px solid #e2e8f0;
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
    }
    .verification-info {
      font-size: 8.5pt;
      color: #64748b;
    }
    .badge-verified {
      display: flex;
      align-items: center;
      gap: 5px;
      font-weight: 600;
      color: #1e293b;
      margin-bottom: 3px;
    }
    .doc-id-mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    .signer-block {
      text-align: center;
      min-width: 180px;
      font-size: 9pt;
    }
    .signer-block .date {
      color: #64748b;
      margin-bottom: 2px;
    }
    .signer-block .role {
      font-weight: 600;
      color: #0f172a;
    }
    .signature-img-container {
      height: 56px;
      display: flex;
      align-items: center;
      justify-content: center;
      margin: 4px 0;
    }
    .signature-img {
      height: 48px;
      object-fit: contain;
    }
    .pending-sig {
      font-size: 8pt;
      font-style: italic;
      color: #64748b;
      border: 1px dashed #cbd5e1;
      padding: 4px 8px;
      border-radius: 8px;
    }
    .signer-name {
      font-weight: 700;
      text-decoration: underline;
      color: #0f172a;
    }
  </style>
</head>
<body>
  <div class="no-print-bar">
    <div style="color: #475569;">
      Surat Pengantar RT siap dicetak / diunduh sebagai PDF. Gunakan tombol di samping atau tekan <strong>Ctrl + P</strong>.
    </div>
    <button class="no-print-btn" onclick="window.print()">
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 6 2 18 2 18 9"></polyline><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"></path><rect x="6" y="14" width="12" height="8"></rect></svg>
      Unduh / Cetak Surat
    </button>
  </div>

  <div class="letter-container">
    <div class="letter-card">
      <div class="header">
        <h1>PENGURUS RT 008 / RW 001</h1>
        <p class="subtitle">KELURAHAN CILANDAK • KECAMATAN PASAR MINGGU • KOTA JAKARTA SELATAN</p>
        <p class="address">Alamat: Jl. Lapangan Tembak Marinir RT 008/001 | Email: ketuart@wargaconnect.id</p>
      </div>

      <div class="doc-title">
        <h2>SURAT PENGANTAR RT</h2>
        <p>ID Dokumen: ${data.id}</p>
      </div>

      <div class="content-body">
        <p class="intro-text">
          Yang bertanda tangan di bawah ini Pengurus RT 008 / RW 001, Kelurahan Cilandak, Kecamatan Pasar Minggu, menerangkan bahwa:
        </p>

        <div class="details-box">
          <table class="details-table">
            <tr>
              <td class="label">Nama Pemohon (Sesuai KTP)</td>
              <td class="colon">:</td>
              <td class="value">${data.nama || "—"}</td>
            </tr>
            <tr>
              <td class="label">Nomor Induk Kependudukan (NIK)</td>
              <td class="colon">:</td>
              <td class="value">${data.nik || "—"}</td>
            </tr>
            <tr>
              <td class="label">Nomor Kartu Keluarga (KK)</td>
              <td class="colon">:</td>
              <td class="value">${data.no_kk || "—"}</td>
            </tr>
            <tr>
              <td class="label">Nomor Telepon / WhatsApp</td>
              <td class="colon">:</td>
              <td class="value">${data.no_hp || "—"}</td>
            </tr>
            <tr>
              <td class="label">Nomor Rumah</td>
              <td class="colon">:</td>
              <td class="value">${blokRumahText}</td>
            </tr>
            <tr>
              <td class="label">Tanggal Lahir</td>
              <td class="colon">:</td>
              <td class="value">${tglLahirText}</td>
            </tr>
            <tr>
              <td class="label">Jenis Kelamin</td>
              <td class="colon">:</td>
              <td class="value">${data.jenis_kelamin || "—"}</td>
            </tr>
            <tr>
              <td class="label">Pekerjaan</td>
              <td class="colon">:</td>
              <td class="value">${data.pekerjaan || "—"}</td>
            </tr>
            <tr>
              <td class="label">Kontak Darurat</td>
              <td class="colon">:</td>
              <td class="value">${data.emergency_contact || "—"}</td>
            </tr>
          </table>
        </div>

        <p class="purpose-intro">
          Bahwa nama yang bersangkutan di atas adalah benar warga RT 008/001 dan memohon diberikan Surat Pengantar untuk keperluan:
        </p>

        <div class="purpose-box">
          <div class="title">${data.jenis_layanan}</div>
          <div class="desc">${data.keterangan || "Layanan administrasi lingkungan RT 008/001"}</div>
        </div>

        <p class="closing-text">
          Demikian Surat Pengantar ini dibuat untuk dapat dipergunakan sebagaimana mestinya.
        </p>
      </div>

      <div class="signature-section">
        <div class="verification-info">
          <div class="badge-verified">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>
            Terverifikasi Sistem Digital RT
          </div>
          <div class="doc-id-mono">ID Dokumen: ${data.id}</div>
        </div>

        <div class="signer-block">
          <div class="date">Jakarta, ${tanggalFormat}</div>
          <div class="role">Ketua RT 008 / RW 001</div>
          <div class="signature-img-container">
            ${
              isApproved
                ? `<img src="${ttdUrl}" alt="Tanda Tangan RT" class="signature-img" />`
                : '<div class="pending-sig">(Draf Menunggu Tanda Tangan RT)</div>'
            }
          </div>
          <div class="signer-name">Bpk. Budi Santoso</div>
        </div>
      </div>
    </div>
  </div>

  <script>
    window.onload = function() {
      setTimeout(function() {
        window.print();
      }, 250);
    };
  </script>
</body>
</html>`;

  const printWindow = window.open("", "_blank");
  if (printWindow) {
    printWindow.document.write(htmlContent);
    printWindow.document.close();
    printWindow.focus();
  }
}
