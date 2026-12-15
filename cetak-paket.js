function tulis(tag, value) {
  const element = document.createElement(tag);
  element.textContent = value;
  return element;
}

function soalCetak(soal) {
  const item = tulis('article', '');
  item.className = 'question';
  item.dataset.number = soal.number;
  const label = tulis('span', `${soal.number}.`);
  label.className = 'question-number';
  const body = tulis('div', '');
  body.className = 'question-body';
  if (soal.material) {
    const material = tulis('p', `Materi · ${soal.material}`);
    material.className = 'question-material';
    body.append(material);
  }
  const stem = tulis('div', '');
  stem.className = 'question-stem';
  stem.append(isiSoal(soal.prompt));
  const list = tulis('ol', '');
  list.className = 'options';
  for (const [index, option] of soal.options.entries()) {
    const line = tulis('li', '');
    const content = tulis('div', '');
    content.append(isiSoal(option));
    line.append(tulis('span', `${'ABCDE'[index]}.`), content);
    list.append(line);
  }
  body.append(stem, list);
  item.append(label, body);
  return item;
}

function tabelKunci(title, questions, weights = false) {
  const block = tulis('section', '');
  block.className = 'key-block';
  block.append(tulis('h3', title));
  const table = tulis('table', '');
  const head = table.createTHead().insertRow();
  const headers = weights ? ['Soal', 'Kunci', 'A', 'B', 'C', 'D', 'E'] : ['Soal', 'Kunci'];
  head.append(...headers.map(label => tulis('th', label)));
  const body = table.createTBody();
  for (const item of questions) {
    const row = body.insertRow();
    row.dataset.key = item.number;
    row.append(tulis('td', item.number), tulis('td', item.answer));
    if (weights) {
      row.append(...item.scores.map(score => {
        const cell = tulis('td', score);
        if (score === 5) cell.className = 'weight-best';
        return cell;
      }));
    }
  }
  block.append(table);
  return block;
}

async function siapkanCetak() {
  const paketCetak = paketDariAlamat();
  const soalPaket = await muatSoalPaket(paketCetak);
  if (!soalPaket.length) {
    document.getElementById('summary').textContent = 'Paket yang dipilih belum tersedia.';
    document.getElementById('keys').hidden = true;
    return;
  }
  document.title = `${paketCetak.name} · Soal dan Kunci`;
  document.getElementById('title').textContent = paketCetak.name;
  document.getElementById('summary').textContent = `${paketCetak.source} · ${soalPaket.length} soal · ${paketCetak.duration} menit · Diperbarui ${formatTanggal(paketCetak.updated)}`;
  if (paketCetak.materialLabels) {
    document.querySelector('.top').append(tulis('p', 'Acuan materi · KepmenPANRB Nomor 674 Tahun 2026'));
  }
  const container = document.getElementById('questions');
  const objective = document.getElementById('objective');
  const weights = document.getElementById('weights');
  for (const section of Object.keys(paketCetak.sections)) {
    const questions = soalPaket.filter(question => question.category === section);
    const group = tulis('section', '');
    group.append(tulis('h2', `${section} · ${namaBagian[section]}`), ...questions.map(soalCetak));
    container.append(group);
    if (section === 'TKP') {
      const middle = Math.ceil(questions.length / 2);
      const first = questions.slice(0, middle);
      const second = questions.slice(middle);
      for (const block of [first, second]) {
        if (block.length) weights.append(tabelKunci(`Soal ${block[0].number}–${block.at(-1).number}`, block, true));
      }
    } else {
      objective.append(tabelKunci(section, questions));
    }
  }
  const print = document.getElementById('print');
  print.hidden = false;
  print.addEventListener('click', () => window.print());
  document.body.dataset.ready = 'true';
}

siapkanCetak();
