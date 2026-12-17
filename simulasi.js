async function siapkanSimulasi() {
  const paket = paketDariAlamat();
  const questions = await muatSoalPaket(paket);
  const durationMinutes = paket?.duration ?? 0;
  const ambangUmum = { TWK: 65, TIU: 80, TKP: 166 };
  const aksesPublik = window.dataSKDLokal?.publik === true;
  const pesertaLokal = window.dataSKDLokal?.peserta;

  const byId = (id) => document.getElementById(id);
  const stages = ['login', 'profile', 'exam', 'questionnaire', 'result'];
  const loginForm = byId('login-form');
  const surveyForm = byId('questionnaire-form');
  const confirmation = byId('confirmation');
  const optionsBox = byId('options');
  const answers = new Map();
  let stage = 'login';
  let current = 0;
  let deadline = 0;
  let clock;
  let selesaiPada;
  let laporan;
  const cameraPreviews = [...document.querySelectorAll('[data-camera]')].map((preview) => ({
    video: preview.querySelector('video'),
    avatar: preview.querySelector('svg'),
    button: preview.querySelector('button'),
    status: preview.querySelector('.camera-status')
  }));
  let cameraStream = null;
  let cameraPending = false;
  let cameraGeneration = 0;

  function updateCamera(message = '') {
    const active = Boolean(cameraStream);
    cameraPreviews.forEach(({ video, avatar, button, status }) => {
      video.srcObject = cameraStream;
      video.hidden = !active;
      avatar.toggleAttribute('hidden', active);
      button.hidden = active;
      button.disabled = cameraPending;
      status.textContent = message;
      status.hidden = !message;
    });
  }

  function stopCamera(message = '') {
    cameraGeneration++;
    cameraPending = false;
    cameraStream?.getTracks().forEach((track) => track.stop());
    cameraStream = null;
    updateCamera(message);
  }

  async function startCamera() {
    if (cameraStream || cameraPending) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      updateCamera('Kamera tidak tersedia di browser ini.');
      return;
    }

    const request = ++cameraGeneration;
    cameraPending = true;
    updateCamera('Menunggu izin kamera…');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { width: { ideal: 640 }, height: { ideal: 480 } }
      });
      if (request !== cameraGeneration) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      cameraStream = stream;
      cameraPending = false;
      stream.getVideoTracks().forEach((track) => {
        track.addEventListener('ended', () => {
          if (cameraStream === stream) stopCamera('Kamera terputus.');
        });
      });
      updateCamera();
    } catch (error) {
      if (request !== cameraGeneration) return;
      const messages = {
        NotAllowedError: 'Izinkan kamera di browser.',
        NotFoundError: 'Kamera tidak ditemukan.',
        NotReadableError: 'Kamera sedang dipakai atau tidak bisa dibuka.'
      };
      stopCamera(messages[error.name] ?? 'Kamera gagal dibuka.');
    }
  }

  function showStage(next) {
    stage = next;
    document.body.dataset.screen = next;
    stages.forEach((id) => { byId(id).hidden = id !== next; });
    byId(`${next}-heading`).focus();
  }

  const loginButton = loginForm.querySelector('[type="submit"]');
  let daftarPeserta;

  async function cariPesertaPublik(nik, nomorPeserta) {
    const data = new TextEncoder().encode(`${nik}/${nomorPeserta}`);
    const digest = await crypto.subtle.digest('SHA-256', data);
    const kode = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
    if (!daftarPeserta) {
      const respons = await fetch(window.dataSKDLokal.daftarPesertaUrl);
      if (!respons.ok) throw new Error('Daftar peserta tidak tersedia.');
      daftarPeserta = await respons.json();
    }
    const nama = daftarPeserta[kode];
    return typeof nama === 'string' ? { nik, nomorPeserta, nama } : null;
  }

  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (loginButton.disabled) return;
    const nik = byId('nik').value.trim();
    const number = byId('participant-number').value.trim();
    const error = byId('login-error');
    let profil = pesertaLokal;
    if (aksesPublik) {
      loginButton.disabled = true;
      try {
        profil = await cariPesertaPublik(nik, number);
      } catch {
        error.textContent = 'Daftar peserta belum bisa dimuat. Coba login lagi.';
        error.hidden = false;
        return;
      } finally {
        loginButton.disabled = false;
      }
    }
    const fields = [
      ['nik', nik === profil?.nik, aksesPublik ? 'Pasangan NIK dan nomor peserta belum terdaftar.' : 'NIK latihan belum terdaftar.'],
      ['participant-number', number === profil?.nomorPeserta, 'Nomor peserta tidak sesuai dengan NIK latihan.'],
      ['registration-pin', byId('registration-pin').value === paket?.pin, 'PIN untuk paket ini tidak sesuai.'],
      ['session-pin', byId('session-pin').value === paket?.sessionPin, 'PIN Sesi untuk paket ini tidak sesuai.']
    ];
    const invalid = fields.find(([, valid]) => !valid);
    error.hidden = !invalid;
    if (invalid) {
      const [id, , message] = invalid;
      error.textContent = message;
      byId(id).focus();
      return;
    }
    byId('profile-name-row').hidden = !profil.nama;
    byId('profile-name').textContent = ` ${profil.nama}`;
    byId('profile-nik').textContent = ` ${profil.nik}`;
    byId('profile-number').textContent = ` ${number}`;
    byId('exam-heading').textContent = profil.nama ? `${profil.nama} (${number})` : number;
    loginForm.reset();
    showStage('profile');
  });

  function reset() {
    const fromResult = stage === 'result';
    loginForm.reset();
    surveyForm.reset();
    answers.clear();
    selesaiPada = undefined;
    laporan = undefined;
    byId('download-error')?.setAttribute('hidden', '');
    ['profile-name', 'profile-nik', 'profile-number', 'exam-heading', 'scores'].forEach((id) => byId(id).replaceChildren());
    showStage('login');
    if (fromResult) startCamera();
  }

  const numberButtons = questions.map((_, index) => {
    const button = document.createElement('button');
    button.className = 'number';
    button.type = 'button';
    button.textContent = index + 1;
    button.addEventListener('click', () => openQuestion(index));
    byId('numbers').append(button);
    return button;
  });

  function updateProgress() {
    const percent = Math.floor(answers.size * 100 / questions.length);
    byId('progress-fill').style.width = `${percent}%`;
    byId('progress-label').textContent = `${percent}%`;
    byId('progress-track').setAttribute('aria-valuenow', percent);
    byId('finish').hidden = answers.size < questions.length;
    numberButtons.forEach((button, index) => {
      const saved = answers.has(index);
      button.classList.toggle('answered', saved);
      button.setAttribute('aria-label', `Soal ${index + 1}, ${saved ? 'sudah dijawab' : 'belum dijawab'}`);
      if (index === current) button.setAttribute('aria-current', 'true');
      else button.removeAttribute('aria-current');
    });
  }

  function renderQuestion() {
    const { category, prompt, options } = questions[current];
    const saved = answers.get(current);
    byId('category').textContent = category;
    const number = document.createElement('span');
    number.textContent = `${current + 1}.`;
    const body = document.createElement('span');
    body.className = 'rich-content';
    body.append(isiSoal(prompt));
    byId('prompt').replaceChildren(number, body);
    const choices = options.map((option, index) => {
      const label = document.createElement('label');
      label.className = 'option';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'answer';
      radio.value = index;
      radio.checked = index === saved;
      const copy = document.createElement('span');
      copy.className = 'rich-content option-copy';
      copy.append(isiSoal(option));
      label.append(`${String.fromCharCode(65 + index)}.`, radio, copy);
      return label;
    });
    optionsBox.replaceChildren(...choices);
    byId('save').hidden = saved === undefined;
    updateProgress();
  }

  function openQuestion(index) {
    if (!checkTime()) return;
    current = index % questions.length;
    renderQuestion();
    byId('prompt').focus({ preventScroll: true });
    document.querySelector('.exam-view').scrollTop = 0;
    numberButtons[current].scrollIntoView({ block: 'nearest' });
  }

  function setLayout(horizontal) {
    optionsBox.classList.toggle('horizontal', horizontal);
    byId('vertical').setAttribute('aria-pressed', String(!horizontal));
    byId('horizontal').setAttribute('aria-pressed', String(horizontal));
    byId('vertical').textContent = horizontal ? '1' : '1*';
    byId('horizontal').textContent = horizontal ? '2*' : '2';
  }

  function checkTime() {
    if (stage !== 'exam') return false;
    const remaining = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
    const hours = Math.floor(remaining / 3600);
    const minutes = String(Math.floor(remaining / 60) % 60).padStart(2, '0');
    const seconds = String(remaining % 60).padStart(2, '0');
    byId('timer').textContent = `${hours}:${minutes}:${seconds}`;
    if (remaining === 0) endExam(true);
    return remaining > 0;
  }

  function endExam(timedOut) {
    if (stage !== 'exam') return;
    clearInterval(clock);
    stopCamera();
    if (confirmation.open) confirmation.close();
    selesaiPada = new Date();
    byId('result-message').textContent = timedOut ? 'Waktu pengerjaan habis.' : 'Ujian selesai.';
    showStage('questionnaire');
  }

  byId('cancel-profile').addEventListener('click', reset);
  byId('restart').addEventListener('click', reset);
  byId('start').addEventListener('click', () => {
    if (stage !== 'profile') return;
    current = 0;
    deadline = Date.now() + durationMinutes * 60_000;
    setLayout(false);
    renderQuestion();
    showStage('exam');
    byId('numbers').parentElement.scrollTop = 0;
    document.querySelector('.exam-view').scrollTop = 0;
    checkTime();
    clock = setInterval(checkTime, 250);
  });
  byId('vertical').addEventListener('click', () => setLayout(false));
  byId('horizontal').addEventListener('click', () => setLayout(true));
  optionsBox.addEventListener('change', () => { byId('save').hidden = false; });
  byId('skip').addEventListener('click', () => openQuestion(current + 1));
  byId('save').addEventListener('click', () => {
    if (!checkTime()) return;
    const selected = optionsBox.querySelector('input:checked');
    if (!selected) return;
    answers.set(current, Number(selected.value));
    openQuestion(current + 1);
  });
  byId('finish').addEventListener('click', () => {
    if (checkTime() && answers.size === questions.length) confirmation.showModal();
  });
  byId('confirm-finish').addEventListener('click', () => {
    if (checkTime()) endExam(false);
  });

  const survey = [
    ['Bagaimana pendapat Saudara tentang penerapan tata tertib seleksi?', ['Sangat tidak sesuai', 'Tidak sesuai', 'Sesuai', 'Sangat sesuai']],
    ['Bagaimana pendapat Saudara tentang kecukupan waktu pengerjaan?', ['Sangat tidak cukup', 'Tidak cukup', 'Cukup', 'Sangat cukup']],
    ['Bagaimana pendapat Saudara tentang kemudahan pengoperasian aplikasi?', ['Sangat tidak mudah', 'Tidak mudah', 'Mudah', 'Sangat mudah']],
    ['Bagaimana pendapat Saudara tentang penyajian hasil seleksi?', ['Sangat tidak baik', 'Tidak baik', 'Baik', 'Sangat baik']]
  ];
  survey.forEach(([question, options], index) => {
    const item = document.createElement('fieldset');
    item.className = 'survey-item';
    const legend = document.createElement('legend');
    legend.textContent = `${index + 1} ${question}`;
    item.append(legend, ...options.map((option, position) => {
      const label = document.createElement('label');
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = `survey-${index}`;
      radio.value = position + 1;
      radio.required = true;
      label.append(radio, option);
      return label;
    }));
    byId('survey-items').append(item);
  });
  surveyForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (stage !== 'questionnaire') return;
    const scores = { TWK: 0, TIU: 0, TKP: 0 };
    const rincian = questions.map(({ number, category, prompt, options, answer, scores: points }, index) => {
      const pilihan = answers.get(index);
      const dipilih = 'ABCDE'[pilihan] ?? 'Kosong';
      const poin = category === 'TKP' ? (points[pilihan] ?? 0) : (dipilih === answer ? 5 : 0);
      scores[category] += poin;
      return { number, category, prompt, options, answer, dipilih, poin, bobot: points };
    });
    const total = scores.TWK + scores.TIU + scores.TKP;
    const bagian = Object.entries(scores).map(([nama, nilai]) => {
      const ambang = ambangUmum[nama];
      const memenuhi = nilai >= ambang;
      const ket = memenuhi ? 'Memenuhi' : `Kurang ${ambang - nilai} poin`;
      return [nama, `${nilai} (min. ${ambang}) · ${ket}`, memenuhi];
    });
    const lulus = bagian.every(([, , memenuhi]) => memenuhi);
    const hasilAmbang = lulus ? 'Lulus ambang batas SKD' : 'Tidak lulus ambang batas SKD';
    const rows = [...bagian, ['Total', total], ['Dijawab', `${answers.size} dari ${questions.length}`]];
    laporan = {
      peserta: byId('profile-name').textContent.trim() || 'Peserta latihan',
      paket,
      selesaiPada,
      status: byId('result-message').textContent,
      hasilAmbang,
      lulus,
      ringkasan: rows,
      rincian
    };
    const statusAmbang = byId('result-threshold');
    if (statusAmbang) {
      statusAmbang.textContent = hasilAmbang;
      statusAmbang.dataset.passed = lulus;
      statusAmbang.hidden = false;
      byId('threshold-source').hidden = false;
    }
    byId('scores').replaceChildren(...rows.map(([name, value, memenuhi]) => {
      const row = document.createElement('div');
      const label = document.createElement('dt');
      const entry = document.createElement('dd');
      label.textContent = name;
      entry.textContent = value;
      if (memenuhi !== undefined) entry.dataset.passed = memenuhi;
      row.append(label, entry);
      return row;
    }));
    surveyForm.reset();
    showStage('result');
  });
  byId('download-result')?.addEventListener('click', async (event) => {
    if (stage !== 'result' || !laporan) return;
    const tombol = event.currentTarget;
    const label = tombol.textContent;
    const error = byId('download-error');
    error.hidden = true;
    tombol.disabled = true;
    tombol.textContent = 'Menyiapkan PDF…';
    byId('restart').disabled = true;
    try {
      await unduhLaporanHasil(laporan);
    } catch {
      error.textContent = 'PDF gagal dibuat. Coba unduh lagi sebelum meninggalkan halaman ini.';
      error.hidden = false;
    } finally {
      tombol.textContent = label;
      tombol.disabled = false;
      byId('restart').disabled = false;
    }
  });
  cameraPreviews.forEach(({ button }) => button.addEventListener('click', startCamera));
  window.addEventListener('pagehide', () => stopCamera());
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && (stage === 'login' || stage === 'profile' || stage === 'exam')) startCamera();
  });
  if (questions.length && (pesertaLokal || aksesPublik)) {
    byId('login').hidden = false;
    byId('login-package').textContent = paket.name;
    byId('profile-package').textContent = ` ${paket.name} · ${durationMinutes} menit`;
    startCamera();
  } else {
    byId('login').hidden = true;
    byId('missing').hidden = false;
  }
}

siapkanSimulasi();
