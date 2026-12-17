function teksRumus(node) {
  const anak = [...node.children].map(teksRumus);
  switch (node.localName) {
    case 'mfrac': return `(${anak[0]})/(${anak[1]})`;
    case 'msup': return `${anak[0]}^(${anak[1]})`;
    case 'msub': return `${anak[0]}_(${anak[1]})`;
    case 'msubsup': return `${anak[0]}_(${anak[1]})^(${anak[2]})`;
    case 'msqrt': return `akar(${anak.join('')})`;
    case 'mroot': return `akar ke-${anak[1]}(${anak[0]})`;
    default: return anak.length ? anak.join('') : node.textContent;
  }
}

function blokLaporan(isi) {
  const fragmen = isiSoal(isi);
  const blok = [];
  let ruas = [];
  function tambah(teks, gaya) {
    if (!teks) return;
    const bersih = teks.replaceAll('−', '-').replaceAll('≤', '<=').replaceAll('≥', '>=').replaceAll('≠', '!=');
    const akhir = ruas.at(-1);
    if (akhir?.gaya === gaya) akhir.teks += bersih;
    else ruas.push({ teks: bersih, gaya });
  }
  function simpanTeks() {
    while (ruas.length && !ruas.at(-1).teks.trim()) ruas.pop();
    if (ruas.length) {
      ruas.at(-1).teks = ruas.at(-1).teks.trimEnd();
      blok.push({ ruas });
    }
    ruas = [];
  }
  function baca(node, tebal = false, miring = false) {
    const tag = node.localName;
    tebal ||= tag === 'strong' || tag === 'b';
    miring ||= tag === 'em' || tag === 'i';
    const gaya = tebal ? (miring ? 'bolditalic' : 'bold') : (miring ? 'italic' : 'normal');
    if (node.nodeType === Node.TEXT_NODE) {
      tambah(node.textContent.replace(/\s+/g, ' '), gaya);
      return;
    }
    if (tag === 'img') {
      simpanTeks();
      blok.push({ gambar: node.getAttribute('src') });
    } else if (tag === 'math') {
      tambah(teksRumus(node), gaya);
    } else {
      if (tag === 'li') tambah('\n- ', gaya);
      node.childNodes.forEach(anak => baca(anak, tebal, miring));
      if (['p', 'div', 'li', 'br', 'tr'].includes(tag)) tambah('\n', gaya);
      if (tag === 'td' || tag === 'th') tambah(' | ', gaya);
    }
  }
  fragmen.childNodes.forEach(node => baca(node));
  simpanTeks();
  return blok;
}

function beriLabelOpsi(blok, huruf, bobot) {
  const awalan = { teks: `${huruf}. `, gaya: 'bold' };
  if (blok[0]?.ruas) blok[0].ruas.unshift(awalan);
  else blok.unshift({ ruas: [awalan] });

  if (bobot === undefined) return;
  const akhiran = { teks: ` (Bobot ${bobot})`, gaya: 'normal' };
  if (blok.at(-1).ruas) blok.at(-1).ruas.push(akhiran);
  else blok.push({ ruas: [akhiran] });
}

async function unduhLaporanHasil({ peserta, paket, selesaiPada, status, hasilAmbang, lulus, ringkasan, rincian }) {
  const { jsPDF } = window.jspdf;
  const pdf = new jsPDF({ format: 'a4', unit: 'mm', compress: true });
  const lebar = pdf.internal.pageSize.getWidth();
  const tinggi = pdf.internal.pageSize.getHeight();
  const margin = 16;
  const batas = lebar - margin;
  const lebarIsi = batas - margin;
  const batasBawah = tinggi - 20;
  const warnaBenar = { teks: [22, 95, 68], latar: [232, 248, 237] };
  const warnaBerbeda = { teks: [185, 28, 28], latar: [254, 238, 238] };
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
  if (hasilAmbang) pdf.setTextColor(...(lulus ? warnaBenar : warnaBerbeda).teks);
  pdf.text(hasilAmbang ?? 'Nilai', margin, y);
  pdf.setTextColor(0);
  y += 6;
  pdf.setFont('helvetica', 'normal');
  if (hasilAmbang) {
    pdf.setFontSize(10);
    pdf.text('Ambang kebutuhan umum TA 2026 - KepmenPANRB No. 674 Tahun 2026', margin, y);
    pdf.setFontSize(11);
    y += 6;
  }
  for (const [label, nilai, memenuhi] of ringkasan) {
    pdf.text(label, margin, y);
    if (memenuhi !== undefined) pdf.setTextColor(...(memenuhi ? warnaBenar : warnaBerbeda).teks);
    pdf.text(String(nilai), margin + 28, y);
    pdf.setTextColor(0);
    y += 5;
  }

  const soal = rincian.map(item => ({
    ...item,
    soal: blokLaporan(item.prompt),
    opsi: item.options.map(blokLaporan)
  }));
  const sumber = new Set(soal.flatMap(item => [item.soal, ...item.opsi].flatMap(blok =>
    blok.filter(bagian => bagian.gambar).map(bagian => bagian.gambar))));
  const gambar = new Map(await Promise.all([...sumber].map(async (src) => {
    const respons = await fetch(src);
    if (!respons.ok) throw new Error('Gambar soal tidak tersedia.');
    const data = new Uint8Array(await respons.arrayBuffer());
    const { width, height, fileType } = pdf.getImageProperties(data);
    return [src, { data, width, height, fileType }];
  })));

  let aktif;
  function pastikanRuang(ruang) {
    if (y + ruang <= batasBawah) return;
    pdf.addPage();
    y = 21;
    if (!aktif) return;
    const font = pdf.getFont();
    const ukuran = pdf.getFontSize();
    const warna = pdf.getTextColor();
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.setTextColor(73, 84, 94);
    pdf.text(`Soal ${aktif.number} - ${aktif.category} (lanjutan)`, margin, y);
    pdf.setFont(font.fontName, font.fontStyle);
    pdf.setFontSize(ukuran);
    pdf.setTextColor(warna);
    y += 8;
  }

  function ukuranGambar(src, lebarBlok) {
    const aset = gambar.get(src);
    const skala = Math.min(lebarBlok / aset.width, 95 / aset.height, 0.34);
    return { ...aset, w: aset.width * skala, h: aset.height * skala };
  }

  function isiLatarOpsi(warna, tinggiBlok) {
    if (!warna) return;
    pdf.setFillColor(...warna.latar);
    pdf.rect(margin, y - 4, lebarIsi, tinggiBlok, 'F');
  }

  function tulisRuas(ruas, x, lebarBlok, warna) {
    let baris = [];
    let lebarBaris = 0;
    let spasi = '';
    function cetakBaris() {
      if (!baris.length) return;
      pastikanRuang(4.5);
      isiLatarOpsi(warna, 4.5);
      let posisi = x;
      for (const bagian of baris) {
        pdf.setFont('helvetica', bagian.gaya);
        pdf.text(bagian.teks, posisi, y);
        posisi += bagian.lebar;
      }
      y += 4.5;
      baris = [];
      lebarBaris = 0;
      spasi = '';
    }
    for (const { teks, gaya } of ruas) {
      for (const kata of teks.match(/\n|[^\S\n]+|\(Bobot [1-5]\)|\S+/g) ?? []) {
        if (kata === '\n') {
          cetakBaris();
          continue;
        }
        if (!kata.trim()) {
          if (baris.length) spasi = ' ';
          continue;
        }
        pdf.setFont('helvetica', gaya);
        for (const potongan of pdf.splitTextToSize(kata, lebarBlok)) {
          pdf.setFont('helvetica', gaya);
          const lebarKata = pdf.getTextWidth(potongan);
          if (lebarBaris + pdf.getTextWidth(spasi) + lebarKata > lebarBlok) cetakBaris();
          pdf.setFont('helvetica', gaya);
          const teksUtuh = spasi + potongan;
          const lebar = pdf.getTextWidth(teksUtuh);
          const akhir = baris.at(-1);
          if (akhir?.gaya === gaya) {
            akhir.teks += teksUtuh;
            akhir.lebar += lebar;
          } else {
            baris.push({ teks: teksUtuh, gaya, lebar });
          }
          lebarBaris += lebar;
          spasi = '';
        }
      }
    }
    cetakBaris();
  }

  function tulisIsi(blok, x, warna) {
    const lebarBlok = batas - x - (warna ? 3 : 0);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    for (const bagian of blok) {
      if (bagian.gambar) {
        const aset = ukuranGambar(bagian.gambar, lebarBlok);
        pastikanRuang(aset.h + 4);
        isiLatarOpsi(warna, aset.h + 3);
        pdf.addImage(aset.data, aset.fileType, x, y - 2, aset.w, aset.h, bagian.gambar);
        y += aset.h + 3;
      } else {
        tulisRuas(bagian.ruas, x, lebarBlok, warna);
      }
    }
  }

  y += 8;
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(14);
  pdf.text('Soal dan Rincian Jawaban', margin, y);
  y += 9;
  for (const item of soal) {
    const { number, category, dipilih, answer, poin, bobot } = item;
    const awalSoal = item.soal[0]?.gambar;
    pastikanRuang(16 + (awalSoal ? ukuranGambar(awalSoal, lebarIsi).h : 0));
    aktif = item;
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.setFillColor(224, 234, 240);
    pdf.rect(margin, y - 4, lebarIsi, 6, 'F');
    pdf.text(`Soal ${number} - ${category}`, margin + 2, y);
    y += 8;
    tulisIsi(item.soal, margin);
    for (const [index, opsi] of item.opsi.entries()) {
      const huruf = 'ABCDE'[index];
      const warna = huruf === answer ? warnaBenar : huruf === dipilih ? warnaBerbeda : null;
      const awalOpsi = opsi[0]?.gambar;
      pastikanRuang(10 + (awalOpsi ? ukuranGambar(awalOpsi, lebarIsi - 6).h : 0));
      beriLabelOpsi(opsi, huruf, category === 'TKP' ? bobot[index] : undefined);
      if (warna) pdf.setTextColor(...warna.teks);
      tulisIsi(opsi, margin + 2, warna);
      pdf.setTextColor(0);
      y += 1;
    }
    pastikanRuang(7);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.text(`Poin: ${poin}`, margin, y);
    y += 10;
    aktif = undefined;
  }

  const halaman = pdf.getNumberOfPages();
  for (let nomor = 1; nomor <= halaman; nomor++) {
    pdf.setPage(nomor);
    pdf.setFontSize(9);
    pdf.text(`${nomor} / ${halaman}`, batas, tinggi - 10, { align: 'right' });
  }
  pdf.save(namaFile);
}
