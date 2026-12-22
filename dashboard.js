const el = (id) => document.getElementById(id);

function node(tag, text) {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
}

function paketRow(paket) {
  const row = el('package-row').content.cloneNode(true);
  const detail = alamatPaket('index.html', paket);
  const name = row.querySelector('.package-name');
  name.textContent = paket.name;
  name.href = detail;
  row.querySelector('.source-value').textContent = paket.source;
  const questionSource = row.querySelector('.question-source-value');
  if (questionSource) questionSource.textContent = paket.questionSource || '—';
  row.querySelector('.pin-value').textContent = paket.pin;
  row.querySelector('.session-pin-value').textContent = paket.sessionPin;
  row.querySelector('.package-total').textContent = jumlahSoal(paket);
  row.querySelector('.package-duration').textContent = `${paket.duration} menit`;
  const date = row.querySelector('time');
  date.dateTime = paket.updated;
  date.textContent = formatTanggal(paket.updated);
  row.querySelector('.launch').href = alamatPaket('simulasi.html', paket);
  row.querySelector('.detail-link').href = detail;
  return row;
}

function showCatalog() {
  const search = el('search');
  const filter = () => {
    const query = search.value.trim().toLocaleLowerCase('id-ID');
    const results = daftarPaket.filter(paket =>
      [paket.name, paket.source, paket.questionSource, paket.id].join(' ').toLocaleLowerCase('id-ID').includes(query));
    el('package-list').replaceChildren(...results.map(paketRow));
    el('package-count').textContent = `${results.length} paket`;
    el('catalog-table').hidden = results.length === 0;
    el('empty').hidden = results.length > 0;
    el('empty').textContent = daftarPaket.length ? 'Tidak ada paket yang cocok.' : 'Paket soal tersedia di workspace lokal.';
  };
  search.addEventListener('input', filter);
  filter();
}

function showDetail(paket) {
  el('catalog').hidden = true;
  if (!paket) {
    el('missing-package').hidden = false;
    return;
  }
  el('detail').hidden = false;
  document.title = `${paket.name} · Belajar Mandiri SKD`;
  el('detail-title').textContent = paket.name;
  el('detail-source').textContent = paket.source;
  el('detail-date').dateTime = paket.updated;
  el('detail-date').textContent = `Diperbarui ${formatTanggal(paket.updated)}`;
  el('detail-launch').href = alamatPaket('simulasi.html', paket);
  el('download-pdf').href = paket.pdf;
  el('download-description').textContent = `${jumlahSoal(paket)} soal dengan gambar, kunci jawaban, dan bobot setiap pilihan TKP.`
    + (paket.materialLabels ? ' Setiap soal dilengkapi label materi kisi-kisi.' : '');
  for (const [number, label] of [[jumlahSoal(paket), 'soal'], [paket.duration, 'menit'], [paket.images, 'gambar']]) {
    const item = node('span', '');
    item.append(node('strong', number), ` ${label}`);
    el('detail-stats').append(item);
  }
  for (const [section, count] of Object.entries(paket.sections)) {
    const item = node('li', '');
    item.append(node('span', namaBagian[section]), node('strong', `${count} soal`));
    el('detail-sections').append(item);
  }
}

if (new URLSearchParams(location.search).has('paket')) showDetail(paketDariAlamat());
else showCatalog();
