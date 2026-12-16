async function siapkanSimulasi() {
  const paket = paketDariAlamat();
  const questions = await muatSoalPaket(paket);
  const durationMinutes = paket?.duration ?? 0;
  const aksesPublik = window.dataSKDLokal?.publik === true;
  const kunciPeserta = 'belajar-mandiri-skd.peserta';
  let pesertaLatihan = aksesPublik ? bacaPeserta() : window.dataSKDLokal?.peserta;
  let ubahPeserta = aksesPublik && !pesertaLatihan;

  const byId = (id) => document.getElementById(id);
  const stages = ['login', 'profile', 'exam', 'questionnaire', 'result'];
  const loginForm = byId('login-form');
  const namaPeserta = byId('participant-name');
  const surveyForm = byId('questionnaire-form');
  const confirmation = byId('confirmation');
  const optionsBox = byId('options');
  const answers = new Map();
  let stage = 'login';
  let current = 0;
  let deadline = 0;
  let clock;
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
      avatar.hidden = active;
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

  function bacaPeserta() {
    try {
      const profil = JSON.parse(localStorage.getItem(kunciPeserta));
      if (typeof profil?.nama === 'string' && profil.nama.trim() &&
          typeof profil.nik === 'string' && /^[0-9]{16}$/.test(profil.nik) &&
          typeof profil.nomorPeserta === 'string' && /^[0-9]{16}$/.test(profil.nomorPeserta)) {
        return profil;
      }
    } catch {
      return null;
    }
    return null;
  }

  function tampilkanFormPeserta() {
    byId('participant-setup').hidden = !ubahPeserta;
    namaPeserta.disabled = !ubahPeserta;
    namaPeserta.required = ubahPeserta;
    byId('edit-participant').hidden = !aksesPublik || !pesertaLatihan || ubahPeserta;
  }

  byId('edit-participant').addEventListener('click', () => {
    ubahPeserta = true;
    tampilkanFormPeserta();
    byId('login-error').hidden = true;
    namaPeserta.value = pesertaLatihan.nama;
    byId('nik').value = pesertaLatihan.nik;
    byId('participant-number').value = pesertaLatihan.nomorPeserta;
    namaPeserta.focus();
  });

  loginForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const nik = byId('nik').value.trim();
    const number = byId('participant-number').value.trim();
    const error = byId('login-error');
    const profil = ubahPeserta ? { nama: namaPeserta.value.trim(), nik, nomorPeserta: number } : pesertaLatihan;
    const fields = [
      ['participant-name', profil.nama, 'Masukkan nama lengkap.'],
      ['nik', nik === profil.nik, 'NIK latihan belum terdaftar.'],
      ['participant-number', number === profil.nomorPeserta, 'Nomor peserta tidak sesuai dengan NIK latihan.'],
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
    if (ubahPeserta) {
      try {
        localStorage.setItem(kunciPeserta, JSON.stringify(profil));
      } catch {
        error.textContent = 'Browser tidak dapat menyimpan data peserta. Izinkan penyimpanan situs, lalu coba lagi.';
        error.hidden = false;
        return;
      }
      pesertaLatihan = profil;
      ubahPeserta = false;
      tampilkanFormPeserta();
    }
    byId('profile-name').textContent = ` ${pesertaLatihan.nama}`;
    byId('profile-nik').textContent = ` ${pesertaLatihan.nik}`;
    byId('profile-number').textContent = ` ${number}`;
    byId('exam-heading').textContent = `${pesertaLatihan.nama} (${number})`;
    loginForm.reset();
    showStage('profile');
  });

  function reset() {
    const fromResult = stage === 'result';
    loginForm.reset();
    surveyForm.reset();
    answers.clear();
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
    questions.forEach(({ category, scores: points }, index) => {
      scores[category] += points[answers.get(index)] ?? 0;
    });
    const total = scores.TWK + scores.TIU + scores.TKP;
    const rows = [...Object.entries(scores), ['Total', total], ['Dijawab', `${answers.size} dari ${questions.length}`]];
    byId('scores').replaceChildren(...rows.map(([name, value]) => {
      const row = document.createElement('div');
      const label = document.createElement('dt');
      const entry = document.createElement('dd');
      label.textContent = name;
      entry.textContent = value;
      row.append(label, entry);
      return row;
    }));
    surveyForm.reset();
    showStage('result');
  });
  cameraPreviews.forEach(({ button }) => button.addEventListener('click', startCamera));
  window.addEventListener('pagehide', () => stopCamera());
  window.addEventListener('pageshow', (event) => {
    if (event.persisted && (stage === 'login' || stage === 'profile' || stage === 'exam')) startCamera();
  });
  if (questions.length && (pesertaLatihan || aksesPublik)) {
    byId('login').hidden = false;
    byId('login-package').textContent = paket.name;
    byId('profile-package').textContent = ` ${paket.name} · ${durationMinutes} menit`;
    tampilkanFormPeserta();
    startCamera();
  } else {
    byId('login').hidden = true;
    byId('missing').hidden = false;
  }
}

siapkanSimulasi();
