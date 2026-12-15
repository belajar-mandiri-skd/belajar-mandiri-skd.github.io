const daftarPaket = window.dataSKDLokal?.paket ?? [];
window.bankSoal ??= {};

const namaBagian = {
  TWK: 'Tes Wawasan Kebangsaan',
  TIU: 'Tes Intelegensia Umum',
  TKP: 'Tes Karakteristik Pribadi'
};

function paketDariAlamat() {
  const id = new URLSearchParams(location.search).get('paket');
  return id ? daftarPaket.find(paket => paket.id === id) : daftarPaket[0];
}

function muatSoalPaket(paket) {
  const tersedia = window.bankSoal[paket?.id];
  if (Array.isArray(tersedia)) return Promise.resolve(tersedia);
  if (!paket || !/^bank-soal(?:-[a-z0-9-]+)?\.js$/i.test(paket.bank ?? '')) {
    return Promise.resolve([]);
  }
  return new Promise(resolve => {
    const source = document.createElement('script');
    const selesai = () => {
      const soal = window.bankSoal[paket.id];
      resolve(Array.isArray(soal) ? soal : []);
    };
    source.src = paket.bank;
    source.addEventListener('load', selesai, { once: true });
    source.addEventListener('error', selesai, { once: true });
    document.head.append(source);
  });
}

function alamatPaket(halaman, paket) {
  return `${halaman}?paket=${encodeURIComponent(paket.id)}`;
}

function jumlahSoal(paket) {
  return Object.values(paket.sections).reduce((total, jumlah) => total + jumlah, 0);
}

function formatTanggal(tanggal) {
  return new Intl.DateTimeFormat('id-ID', { dateStyle: 'long', timeZone: 'UTC' })
    .format(new Date(`${tanggal}T00:00:00Z`));
}

function isiSoal(isi) {
  const template = document.createElement('template');
  template.innerHTML = isi.html;
  template.content.querySelectorAll('.katex-html, annotation, script, style, iframe, object, embed').forEach(node => node.remove());
  const allowedTags = new Set(['p', 'div', 'span', 'strong', 'b', 'em', 'i', 'br', 'img', 'sub', 'sup',
    'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'math', 'semantics', 'mrow', 'mi',
    'mn', 'mo', 'msup', 'msub', 'msubsup', 'mfrac', 'msqrt', 'mroot', 'mtext']);
  template.content.querySelectorAll('*').forEach(node => {
    if (!allowedTags.has(node.localName)) {
      node.replaceWith(...node.childNodes);
      return;
    }
    const source = node.getAttribute('src');
    const alternative = node.getAttribute('alt');
    for (const attribute of [...node.attributes]) node.removeAttribute(attribute.name);
    if (node.localName === 'img') {
      if (!/^[\w-]+\/[\w.-]+\.(png|jpe?g|webp)$/i.test(source ?? '')) {
        node.remove();
        return;
      }
      node.setAttribute('src', source);
      node.setAttribute('alt', alternative || 'Gambar soal');
    }
  });
  return template.content.childNodes.length ? template.content : document.createTextNode(isi.text);
}
