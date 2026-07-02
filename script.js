(() => {
  const timeDisplay = document.getElementById('timeDisplay');
  const statusLabel = document.getElementById('statusLabel');
  const ringProgress = document.querySelector('.ring-progress');
  const presetBtns = document.querySelectorAll('.preset-btn[data-minutes]');
  const customMinutesInput = document.getElementById('customMinutes');
  const customStartBtn = document.getElementById('customStartBtn');
  const startPauseBtn = document.getElementById('startPauseBtn');
  const resetBtn = document.getElementById('resetBtn');
  const rainToggle = document.getElementById('rainToggle');
  const rainToggleLabel = document.getElementById('rainToggleLabel');
  const rainVolume = document.getElementById('rainVolume');

  const CIRCUMFERENCE = 2 * Math.PI * 108;
  ringProgress.style.strokeDasharray = `${CIRCUMFERENCE}`;

  let totalSeconds = 0;
  let remainingSeconds = 0;
  let isRunning = false;
  let intervalId = null;

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = Math.floor(seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  }

  function updateDisplay() {
    timeDisplay.textContent = formatTime(remainingSeconds);
    const ratio = totalSeconds === 0 ? 0 : remainingSeconds / totalSeconds;
    ringProgress.style.strokeDashoffset = `${CIRCUMFERENCE * (1 - ratio)}`;
    document.title = isRunning
      ? `${formatTime(remainingSeconds)} · 집중 타이머`
      : '집중 타이머';
  }

  function setStatus(text) {
    statusLabel.textContent = text;
  }

  function setActivePreset(minutes) {
    presetBtns.forEach((btn) => {
      btn.classList.toggle('active', Number(btn.dataset.minutes) === minutes);
    });
  }

  function loadTimer(minutes) {
    stopInterval();
    isRunning = false;
    totalSeconds = Math.round(minutes * 60);
    remainingSeconds = totalSeconds;
    startPauseBtn.disabled = false;
    startPauseBtn.textContent = '시작';
    resetBtn.disabled = false;
    setStatus('준비됨');
    updateDisplay();
  }

  function stopInterval() {
    if (intervalId) {
      clearInterval(intervalId);
      intervalId = null;
    }
  }

  function startTimer() {
    if (remainingSeconds <= 0) return;
    isRunning = true;
    startPauseBtn.textContent = '일시정지';
    setStatus('진행 중');
    intervalId = setInterval(() => {
      remainingSeconds -= 1;
      if (remainingSeconds <= 0) {
        remainingSeconds = 0;
        updateDisplay();
        completeTimer();
        return;
      }
      updateDisplay();
    }, 1000);
    updateDisplay();
  }

  function pauseTimer() {
    isRunning = false;
    stopInterval();
    startPauseBtn.textContent = '재개';
    setStatus('일시정지됨');
    updateDisplay();
  }

  function completeTimer() {
    isRunning = false;
    stopInterval();
    startPauseBtn.disabled = true;
    startPauseBtn.textContent = '시작';
    setStatus('완료! 잘하셨어요');
    document.title = '완료! · 집중 타이머';
    playChime();
    showCompletionNotification();
  }

  function resetTimer() {
    stopInterval();
    isRunning = false;
    remainingSeconds = totalSeconds;
    startPauseBtn.disabled = totalSeconds === 0;
    startPauseBtn.textContent = '시작';
    setStatus(totalSeconds === 0 ? '준비됨' : '준비됨');
    updateDisplay();
  }

  presetBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const minutes = Number(btn.dataset.minutes);
      setActivePreset(minutes);
      loadTimer(minutes);
      startTimer();
    });
  });

  customStartBtn.addEventListener('click', () => {
    const minutes = Number(customMinutesInput.value);
    if (!minutes || minutes <= 0) {
      customMinutesInput.focus();
      return;
    }
    setActivePreset(-1);
    loadTimer(minutes);
    startTimer();
  });

  startPauseBtn.addEventListener('click', () => {
    if (isRunning) {
      pauseTimer();
    } else {
      startTimer();
    }
  });

  resetBtn.addEventListener('click', () => {
    resetTimer();
  });

  function showCompletionNotification() {
    if ('Notification' in window && Notification.permission === 'granted') {
      new Notification('집중 타이머 완료', {
        body: '설정한 시간이 끝났습니다. 잠시 쉬어가세요.',
      });
    }
  }

  // ---------- Audio: synthesized rain + completion chime ----------
  let audioCtx = null;
  let rainSource = null;
  let rainGain = null;
  let rainDropIntervalId = null;
  let rainOn = false;

  function ensureAudioContext() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume();
    }
    return audioCtx;
  }

  function createNoiseBuffer(ctx) {
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    return buffer;
  }

  function startRain() {
    const ctx = ensureAudioContext();

    const noiseSource = ctx.createBufferSource();
    noiseSource.buffer = createNoiseBuffer(ctx);
    noiseSource.loop = true;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 900;

    const highpass = ctx.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = 220;

    rainGain = ctx.createGain();
    rainGain.gain.value = Number(rainVolume.value) / 100 * 0.35;

    noiseSource.connect(lowpass);
    lowpass.connect(highpass);
    highpass.connect(rainGain);
    rainGain.connect(ctx.destination);

    noiseSource.start();
    rainSource = noiseSource;

    rainDropIntervalId = setInterval(() => {
      spawnDrop(ctx);
    }, 180);
  }

  function spawnDrop(ctx) {
    if (Math.random() > 0.6) return;
    const dropGain = ctx.createGain();
    const dropFilter = ctx.createBiquadFilter();
    dropFilter.type = 'bandpass';
    dropFilter.frequency.value = 1200 + Math.random() * 2200;
    dropFilter.Q.value = 6;

    const dropSource = ctx.createBufferSource();
    dropSource.buffer = createNoiseBuffer(ctx);

    const baseVolume = Number(rainVolume.value) / 100;
    const now = ctx.currentTime;
    dropGain.gain.setValueAtTime(0, now);
    dropGain.gain.linearRampToValueAtTime(0.12 * baseVolume, now + 0.005);
    dropGain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    dropSource.connect(dropFilter);
    dropFilter.connect(dropGain);
    dropGain.connect(ctx.destination);

    dropSource.start(now);
    dropSource.stop(now + 0.15);
  }

  function stopRain() {
    if (rainDropIntervalId) {
      clearInterval(rainDropIntervalId);
      rainDropIntervalId = null;
    }
    if (rainSource) {
      rainSource.stop();
      rainSource.disconnect();
      rainSource = null;
    }
    if (rainGain) {
      rainGain.disconnect();
      rainGain = null;
    }
  }

  rainToggle.addEventListener('click', () => {
    rainOn = !rainOn;
    rainToggle.setAttribute('aria-pressed', String(rainOn));
    rainToggleLabel.textContent = rainOn ? '빗소리 켜짐' : '빗소리 꺼짐';
    if (rainOn) {
      startRain();
    } else {
      stopRain();
    }
  });

  rainVolume.addEventListener('input', () => {
    if (rainGain) {
      rainGain.gain.value = Number(rainVolume.value) / 100 * 0.35;
    }
  });

  function playChime() {
    const ctx = ensureAudioContext();
    const now = ctx.currentTime;
    const notes = [880, 1108.73, 1318.51];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + i * 0.18;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.25, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.95);
    });
  }

  // initial state
  ringProgress.style.strokeDashoffset = `${CIRCUMFERENCE}`;
  setStatus('준비됨');
})();
