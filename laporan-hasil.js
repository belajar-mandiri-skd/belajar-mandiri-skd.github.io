function unduhLaporanHasil({ peserta, paket, selesaiPada, status, ringkasan, rincian }) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true });
  const lebar = pdf.internal.pageSize.getWidth();
  const tinggi = pdf.internal.pageSize.getHeight();
  const margin = 16;
  const batas = lebar - margin;
  const lebarIsi = batas - margin;
  const tanggal = new Intl.DateTimeFormat('id-ID', {
    day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZoneName: 'short'
  }).format(selesaiPada);
  const namaFile = `hasil-tryout-${paket.id}-${selesaiPada.toISOString().slice(0, 10)}.pdf`;
  pdf.setProperties({ title: `Hasil Tryout - ${paket.name}` });

  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(20);
  pdf.text('Laporan Hasil Tryout SKD', margin, 23);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(11);
  let y = 33;
  for (const detail of [`Peserta: ${peserta}`, `Paket: ${paket.name}`, `Selesai: ${tanggal}`, status]) {
    const baris = pdf.splitTextToSize(detail, lebarIsi);
    pdf.text(baris, margin, y);
    y += baris.length * 5;
  }

  y += 6;
  pdf.setFont('helvetica', 'bold');
  pdf.text('Nilai', margin, y);
  pdf.setFont('helvetica', 'normal');
  y += 6;
  for (const [label, nilai] of ringkasan) {
    pdf.text(label, margin, y);
    pdf.text(String(nilai), margin + 28, y);
    y += 5;
  }

  const kolom = [margin + 4, margin + 24, margin + 53, margin + 104, batas - 4];
  const judul = ['No.', 'Bagian', 'Pilihan peserta', 'Kunci', 'Poin'];
  const tinggiBaris = 6;
  function tulisBaris(data, posisi) {
    data.forEach((nilai, index) => {
      pdf.text(String(nilai), kolom[index], posisi, { align: index === 4 ? 'right' : 'left' });
    });
  }

  function judulRincian(lanjutan = false) {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(12);
    pdf.text(lanjutan ? 'Rincian Jawaban (lanjutan)' : 'Rincian Jawaban', margin, y);
    y += 6;
    pdf.setFillColor(224, 234, 240);
    pdf.rect(margin, y - 4, lebarIsi, tinggiBaris, 'F');
    pdf.setFontSize(10);
    tulisBaris(judul, y);
    pdf.setFont('helvetica', 'normal');
    y += tinggiBaris;
  }

  y += 7;
  judulRincian();
  rincian.forEach(({ number, category, dipilih, answer, poin }, index) => {
    if (y > tinggi - 20) {
      pdf.addPage();
      y = 21;
      judulRincian(true);
    }
    if (index % 2 === 0) {
      pdf.setFillColor(245, 248, 250);
      pdf.rect(margin, y - 4, lebarIsi, tinggiBaris, 'F');
    }
    tulisBaris([number, category, dipilih, answer, poin], y);
    y += tinggiBaris;
  });

  const halaman = pdf.getNumberOfPages();
  for (let nomor = 1; nomor <= halaman; nomor++) {
    pdf.setPage(nomor);
    pdf.setFontSize(9);
    pdf.text(`${nomor} / ${halaman}`, batas, tinggi - 10, { align: 'right' });
  }
  pdf.save(namaFile);
}
