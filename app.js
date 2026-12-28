'use strict';

(() => {
  const el = id => document.getElementById(id);

  // Storage keys (strictly getItem/setItem/removeItem for archive isolation).
  const LANG_KEY = 'teleprompter.language';
  const PREFS_KEY = 'teleprompter.prefs.v1';
  const SCRIPTS_KEY = 'teleprompter.scripts.v1';
  const SCHEMA_VERSION = 1;
  const CANONICAL_URL = 'https://peterkuo.github.io/teleprompter/';
  const RING_CIRCUMFERENCE = 326.73;

  const DEFAULT_PREFS = Object.freeze({
    schemaVersion: SCHEMA_VERSION,
    speed: 60,
    fontSize: 52,
    lineHeight: 1.55,
    measure: 76,
    eyeline: 35,
    guide: true,
    flipX: false,
    flipY: false,
    countdown: 3,
    theme: 'dark',
    autoDim: true,
    wakeLock: true
  });

  // Safe storage helpers (never crash on private mode, quota, or corrupt JSON).
  function readRaw(key) {
    try { return localStorage.getItem(key); } catch { return null; }
  }
  function writeRaw(key, value) {
    try { localStorage.setItem(key, value); return true; } catch { return false; }
  }
  function removeRaw(key) {
    try { localStorage.removeItem(key); } catch {}
  }
  function readJson(key) {
    const raw = readRaw(key);
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
  function writeJson(key, value) {
    try { return writeRaw(key, JSON.stringify(value)); } catch { return false; }
  }

  function clamp(num, min, max, fallback) {
    const v = Number(num);
    if (!Number.isFinite(v)) return fallback;
    return Math.min(max, Math.max(min, v));
  }

  function sanitizePrefs(raw) {
    const mobileDefaultSize = (window.innerWidth || 1280) < 520 ? 36 : DEFAULT_PREFS.fontSize;
    if (!raw || typeof raw !== 'object') return { ...DEFAULT_PREFS, fontSize: mobileDefaultSize };
    const themes = new Set(['dark', 'oled', 'light']);
    const countdowns = new Set([0, 3, 5, 10]);
    const cd = Number(raw.countdown);
    return {
      schemaVersion: SCHEMA_VERSION,
      speed: Math.round(clamp(raw.speed, 10, 240, DEFAULT_PREFS.speed)),
      fontSize: Math.round(clamp(raw.fontSize, 24, 112, mobileDefaultSize)),
      lineHeight: Number(clamp(raw.lineHeight, 1.2, 2.2, DEFAULT_PREFS.lineHeight).toFixed(2)),
      measure: Math.round(clamp(raw.measure, 45, 96, DEFAULT_PREFS.measure)),
      eyeline: Math.round(clamp(raw.eyeline, 18, 65, DEFAULT_PREFS.eyeline)),
      guide: typeof raw.guide === 'boolean' ? raw.guide : DEFAULT_PREFS.guide,
      flipX: typeof raw.flipX === 'boolean' ? raw.flipX : DEFAULT_PREFS.flipX,
      flipY: typeof raw.flipY === 'boolean' ? raw.flipY : DEFAULT_PREFS.flipY,
      countdown: countdowns.has(cd) ? cd : DEFAULT_PREFS.countdown,
      theme: themes.has(raw.theme) ? raw.theme : DEFAULT_PREFS.theme,
      autoDim: typeof raw.autoDim === 'boolean' ? raw.autoDim : DEFAULT_PREFS.autoDim,
      wakeLock: typeof raw.wakeLock === 'boolean' ? raw.wakeLock : DEFAULT_PREFS.wakeLock
    };
  }

  function currentLangCode() {
    const choice = matchLanguage(langChoice);
    return choice || detectLanguage(navigator.languages, navigator.language);
  }

  function t(key) {
    const code = currentLangCode();
    return messages[code]?.[key] ?? messages.en[key] ?? key;
  }

  function makeId() {
    return 's_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  }

  function makeSampleScript(lang) {
    const dict = messages[lang] || messages.en;
    return {
      id: 'sample-1',
      title: dict.defaultScriptTitle,
      body: dict.sampleScript,
      isSample: true,
      updatedAt: Date.now()
    };
  }

  function sanitizeScriptsState(raw, lang) {
    if (!raw || !Array.isArray(raw.items)) {
      const sample = makeSampleScript(lang);
      return { schemaVersion: SCHEMA_VERSION, activeId: sample.id, items: [sample] };
    }
    const items = [];
    const seen = new Set();
    for (const item of raw.items) {
      if (!item || typeof item !== 'object') continue;
      const id = typeof item.id === 'string' && item.id.trim() ? item.id.trim() : makeId();
      if (seen.has(id)) continue;
      seen.add(id);
      items.push({
        id,
        title: typeof item.title === 'string' && item.title.trim() ? item.title.trim().slice(0, 80) : t('untitledScript'),
        body: typeof item.body === 'string' ? item.body : '',
        isSample: Boolean(item.isSample),
        updatedAt: Number.isFinite(item.updatedAt) ? item.updatedAt : Date.now()
      });
    }
    if (!items.length) {
      const sample = makeSampleScript(lang);
      return { schemaVersion: SCHEMA_VERSION, activeId: sample.id, items: [sample] };
    }
    const activeId = items.some(s => s.id === raw.activeId) ? raw.activeId : items[0].id;
    return { schemaVersion: SCHEMA_VERSION, activeId, items };
  }

  // Initial language & state
  let langChoice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  if (!langChoice) langChoice = matchLanguage(readRaw(LANG_KEY));

  let prefs = sanitizePrefs(readJson(PREFS_KEY));
  let scriptsState = sanitizeScriptsState(readJson(SCRIPTS_KEY), currentLangCode());

  // Runtime state
  let isPlaying = false;
  let scrollPos = 0;
  let maxScroll = 0;
  let rafId = null;
  let lastFrameTs = 0;
  let dimTimer = null;
  let hudTimer = null;
  let toastTimer = null;
  let countdownTimer = null;
  let countdownDeadline = 0;
  let countdownTotalMs = 0;
  let undoAction = null;
  let editorOpenedBody = '';
  let editorOpenedId = '';
  let currentScriptUnits = 0;
  let wakeSentinel = null;
  let storageOk = true;
  let dragState = null;
  let suppressClickUntil = 0;
  let inputDebounce = null;

  // Element handles
  const stage = el('stage');
  const opticLayer = el('opticLayer');
  const guideBand = el('guideBand');
  const scriptTrack = el('scriptTrack');
  const scriptText = el('scriptText');
  const progressBar = el('progressBar');
  const topBar = el('topBar');
  const dock = el('dock');
  const languageSelect = el('language');
  const helpDialog = el('helpDialog');
  const helpBtn = el('help');
  const closeHelpBtn = el('close');
  const shareBtn = el('shareBtn');
  const shareStatus = el('shareStatus');
  const playBtn = el('playBtn');
  const playIcon = el('playIcon');
  const pauseIcon = el('pauseIcon');
  const playLabel = el('playLabel');
  const resetBtn = el('resetBtn');
  const editBtn = el('editBtn');
  const settingsBtn = el('settingsBtn');
  const settingsPanel = el('settingsPanel');
  const closeSettingsBtn = el('closeSettingsBtn');
  const speedSlider = el('speedSlider');
  const speedDownBtn = el('speedDownBtn');
  const speedUpBtn = el('speedUpBtn');
  const speedReadout = el('speedReadout');
  const timeLeftOut = el('timeLeft');
  const fontSizeInput = el('fontSizeInput');
  const fontSizeOut = el('fontSizeOut');
  const lineHeightInput = el('lineHeightInput');
  const lineHeightOut = el('lineHeightOut');
  const measureInput = el('measureInput');
  const measureOut = el('measureOut');
  const eyelineInput = el('eyelineInput');
  const eyelineOut = el('eyelineOut');
  const flipXBtn = el('flipXBtn');
  const flipYBtn = el('flipYBtn');
  const guideToggleBtn = el('guideToggleBtn');
  const themeDarkBtn = el('themeDarkBtn');
  const themeOledBtn = el('themeOledBtn');
  const themeLightBtn = el('themeLightBtn');
  const countdownSelect = el('countdownSelect');
  const fullscreenBtn = el('fullscreenBtn');
  const fullscreenLabel = el('fullscreenLabel');
  const autoDimToggle = el('autoDimToggle');
  const wakeLockToggle = el('wakeLockToggle');
  const wakeLockNote = el('wakeLockNote');
  const countdownOverlay = el('countdownOverlay');
  const countdownDigit = el('countdownDigit');
  const countdownCircle = el('countdownCircle');
  const hudPill = el('hudPill');
  const toastBar = el('toastBar');
  const toastText = el('toastText');
  const undoDeleteBtn = el('undoDeleteBtn');
  const errorBar = el('errorBar');
  const errorReloadBtn = el('errorReloadBtn');
  const errorResetBtn = el('errorResetBtn');
  const editorPanel = el('editorPanel');
  const scriptSelect = el('scriptSelect');
  const newScriptBtn = el('newScriptBtn');
  const renameScriptBtn = el('renameScriptBtn');
  const deleteScriptBtn = el('deleteScriptBtn');
  const renameRow = el('renameRow');
  const renameInput = el('renameInput');
  const saveRenameBtn = el('saveRenameBtn');
  const cancelRenameBtn = el('cancelRenameBtn');
  const scriptInput = el('scriptInput');
  const editorStats = el('editorStats');
  const saveState = el('saveState');
  const importBtn = el('importBtn');
  const importFile = el('importFile');
  const exportBtn = el('exportBtn');
  const copyScriptBtn = el('copyScriptBtn');
  const doneEditBtn = el('doneEditBtn');
  const moreAppsLink = el('moreAppsLink');

  // Populate language dropdown
  languageSelect.add(new Option('', 'auto'));
  for (const [code, dict] of Object.entries(messages)) {
    languageSelect.add(new Option(dict.name, code));
  }

  // Expose busy state so installed PWA updater never reloads mid-take.
  window.isPromptBusy = () => isPlaying || Boolean(countdownTimer) || !editorPanel.hidden;

  function activeScript() {
    return scriptsState.items.find(s => s.id === scriptsState.activeId) || scriptsState.items[0];
  }

  function savePrefs() {
    prefs.schemaVersion = SCHEMA_VERSION;
    writeJson(PREFS_KEY, prefs);
  }

  function saveScripts() {
    scriptsState.schemaVersion = SCHEMA_VERSION;
    storageOk = writeJson(SCRIPTS_KEY, scriptsState);
    if (saveState) {
      saveState.textContent = storageOk ? t('savedStatus') : t('saveFailed');
    }
  }

  // Safe rich text helper: renders **bold** markers using DOM text and strong nodes.
  function setRichText(node, text) {
    node.replaceChildren();
    const parts = String(text || '').split(/(\*\*[^*]+\*\*)/g);
    for (const part of parts) {
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        const strong = document.createElement('strong');
        strong.textContent = part.slice(2, -2);
        node.append(strong);
      } else if (part) {
        node.append(document.createTextNode(part));
      }
    }
  }

  function formatDuration(seconds) {
    const s = Math.max(0, Math.round(seconds));
    const hrs = Math.floor(s / 3600);
    const mins = Math.floor((s % 3600) / 60);
    const secs = s % 60;
    if (hrs > 0) {
      return `${String(hrs)}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    }
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function countTextUnits(text) {
    const trimmed = text.trim();
    if (!trimmed) return { cjk: 0, words: 0, total: 0 };
    const cjk = (trimmed.match(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g) || []).length;
    const latin = trimmed.replace(/[\u3400-\u9fff\uf900-\ufaff\u3040-\u30ff\uac00-\ud7af]/g, ' ');
    const words = latin.trim() ? latin.trim().split(/\s+/).length : 0;
    return { cjk, words, total: cjk + words };
  }

  function updateEditorStats() {
    const text = scriptInput.value;
    const units = countTextUnits(text);
    const estSeconds = maxScroll > 0 && editorPanel.hidden
      ? maxScroll / prefs.speed
      : Math.max(0, scriptInput.value.split('\n').length * (prefs.fontSize * prefs.lineHeight) / Math.max(10, prefs.speed));
    // Better estimate when editing: estimate rendered lines from current width
    const approxCharsPerLine = Math.max(12, Math.floor((window.innerWidth * (prefs.measure / 100)) / (prefs.fontSize * 0.65)));
    let lines = 0;
    for (const para of text.split(/\r?\n/)) {
      if (!para.trim()) { lines += 0.78; continue; }
      lines += Math.max(1, Math.ceil(para.length / approxCharsPerLine));
    }
    const approxPx = lines * prefs.fontSize * prefs.lineHeight;
    const secs = approxPx > 0 ? approxPx / Math.max(10, prefs.speed) : estSeconds;
    const unitLabel = currentLangCode() === 'zh-TW' && units.cjk >= units.words
      ? `${units.cjk + units.words} ${t('charsLabel')}`
      : `${units.total} ${t('wordsLabel')}`;
    editorStats.textContent = `${unitLabel} · ${t('estLabel')} ${formatDuration(secs)}`;
  }

  function renderCueText(node, text) {
    node.replaceChildren();
    const parts = String(text || '').split(/(\*\*[^*\n]+\*\*|\[[^\]\n]{1,24}\]|【[^】\n]{1,24}】)/g);
    for (const part of parts) {
      if (!part) continue;
      if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
        const strong = document.createElement('strong');
        strong.className = 'cue-emphasis';
        strong.textContent = part.slice(2, -2);
        node.append(strong);
      } else if (
        (part.startsWith('[') && part.endsWith(']') && part.length > 2) ||
        (part.startsWith('【') && part.endsWith('】') && part.length > 2)
      ) {
        const span = document.createElement('span');
        span.className = 'cue-marker';
        span.textContent = part;
        node.append(span);
      } else {
        node.append(document.createTextNode(part));
      }
    }
  }

  function computePaceWpm() {
    if (maxScroll <= 0 || currentScriptUnits <= 0) return 0;
    const totalSec = maxScroll / Math.max(10, prefs.speed);
    if (totalSec <= 0) return 0;
    return Math.max(1, Math.min(9999, Math.round(currentScriptUnits / (totalSec / 60))));
  }

  function updateSpeedReadout() {
    const rawSpeed = `${prefs.speed} ${t('speedUnit')}`;
    const wpm = computePaceWpm();
    speedReadout.textContent = wpm > 0 ? `~${wpm} ${t('paceUnit')}` : rawSpeed;
    speedReadout.title = rawSpeed;
  }

  function renderScriptToStage() {
    const current = activeScript();
    const raw = (current?.body || '').replaceAll('\r\n', '\n');
    currentScriptUnits = countTextUnits(raw).total;
    const blocks = raw.split(/\n{2,}/);
    scriptText.replaceChildren();
    if (!raw.trim()) {
      const p = document.createElement('p');
      p.textContent = t('scriptPlaceholder');
      p.style.opacity = '0.45';
      scriptText.append(p);
    } else {
      for (const block of blocks) {
        const p = document.createElement('p');
        renderCueText(p, block);
        scriptText.append(p);
      }
    }
    measureStage();
    applyScrollTransform();
    updateSpeedReadout();
  }

  function focusOffsetPx() {
    return (stage.clientHeight || window.innerHeight) * (prefs.eyeline / 100);
  }

  function measureStage() {
    const singleLine = Math.max(32, prefs.fontSize * prefs.lineHeight);
    maxScroll = Math.max(0, scriptText.scrollHeight - singleLine);
    if (scrollPos > maxScroll) scrollPos = maxScroll;
    if (scrollPos < 0) scrollPos = 0;
  }

  function applyScrollTransform() {
    const stageH = stage.clientHeight || window.innerHeight;
    const focusPx = focusOffsetPx();
    const anchorPx = prefs.flipY ? (stageH - focusPx) : focusPx;
    const firstLineHalf = prefs.fontSize * prefs.lineHeight * 0.52;
    const y = anchorPx - firstLineHalf - scrollPos;
    scriptTrack.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;

    const ratio = maxScroll > 0 ? Math.min(1, Math.max(0, scrollPos / maxScroll)) : 0;
    progressBar.style.transform = `scaleX(${ratio.toFixed(4)})`;

    const remainingPx = Math.max(0, maxScroll - scrollPos);
    const remainingSec = remainingPx / Math.max(10, prefs.speed);
    timeLeftOut.textContent = formatDuration(remainingSec);
  }

  function applyPrefsToDOM() {
    const root = document.documentElement;
    root.dataset.theme = prefs.theme;
    root.style.setProperty('--script-size', prefs.fontSize + 'px');
    root.style.setProperty('--script-lh', String(prefs.lineHeight));
    root.style.setProperty('--measure', prefs.measure + '%');
    root.style.setProperty('--focus-y', prefs.eyeline + '%');
    root.style.setProperty('--fx', prefs.flipX ? '-1' : '1');
    root.style.setProperty('--fy', prefs.flipY ? '-1' : '1');
    guideBand.classList.toggle('guide-hidden', !prefs.guide);

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', prefs.theme === 'light' ? '#f4f1ea' : prefs.theme === 'oled' ? '#000000' : '#0c0d10');
    }

    speedSlider.value = String(prefs.speed);
    speedReadout.textContent = `${prefs.speed} ${t('speedUnit')}`;
    fontSizeInput.value = String(prefs.fontSize);
    fontSizeOut.textContent = `${prefs.fontSize} px`;
    lineHeightInput.value = String(prefs.lineHeight);
    lineHeightOut.textContent = prefs.lineHeight.toFixed(2);
    measureInput.value = String(prefs.measure);
    measureOut.textContent = `${prefs.measure}%`;
    eyelineInput.value = String(prefs.eyeline);
    eyelineOut.textContent = `${prefs.eyeline}%`;
    flipXBtn.setAttribute('aria-pressed', String(prefs.flipX));
    flipYBtn.setAttribute('aria-pressed', String(prefs.flipY));
    guideToggleBtn.setAttribute('aria-pressed', String(prefs.guide));
    countdownSelect.value = String(prefs.countdown);
    autoDimToggle.checked = prefs.autoDim;
    wakeLockToggle.checked = prefs.wakeLock;

    for (const btn of [themeDarkBtn, themeOledBtn, themeLightBtn]) {
      btn.setAttribute('aria-pressed', String(btn.dataset.themeOpt === prefs.theme));
    }

    measureStage();
    applyScrollTransform();
    updateSpeedReadout();
    if (!editorPanel.hidden) updateEditorStats();
  }

  function populateScriptSelect() {
    scriptSelect.replaceChildren();
    for (const item of scriptsState.items) {
      scriptSelect.add(new Option(item.title || t('untitledScript'), item.id));
    }
    scriptSelect.value = scriptsState.activeId;
    deleteScriptBtn.disabled = scriptsState.items.length <= 1;
  }

  function translate() {
    const code = currentLangCode();
    const dict = messages[code];
    document.documentElement.lang = code;
    document.documentElement.dir = code === 'ar' ? 'rtl' : 'ltr';
    document.title = dict.appName;
    languageSelect.options[0].textContent = dict.auto;
    languageSelect.value = langChoice || 'auto';

    el('version').textContent = RELEASE + ' · ' + dict.betaBadge;
    languageSelect.setAttribute('aria-label', dict.language);
    helpBtn.setAttribute('aria-label', dict.help);
    closeHelpBtn.setAttribute('aria-label', dict.close);
    closeSettingsBtn.setAttribute('aria-label', dict.close);
    resetBtn.setAttribute('aria-label', dict.resetTop);
    editBtn.setAttribute('aria-label', dict.editScript);
    settingsBtn.setAttribute('aria-label', dict.displaySettings);
    speedDownBtn.setAttribute('aria-label', dict.speedSlower);
    speedUpBtn.setAttribute('aria-label', dict.speedFaster);
    speedSlider.setAttribute('aria-label', dict.speed);
    timeLeftOut.setAttribute('aria-label', dict.remainingLabel);
    scriptSelect.setAttribute('aria-label', dict.scripts);
    renameInput.setAttribute('placeholder', dict.renamePlaceholder);
    renameInput.setAttribute('aria-label', dict.renamePlaceholder);
    scriptInput.setAttribute('placeholder', dict.scriptPlaceholder);
    if (moreAppsLink) moreAppsLink.setAttribute('aria-label', dict.moreAppsAria);

    for (const node of document.querySelectorAll('[data-text]')) {
      const key = node.dataset.text;
      if (dict[key] !== undefined) node.textContent = dict[key];
    }
    for (const node of document.querySelectorAll('[data-rich]')) {
      const key = node.dataset.rich;
      if (dict[key] !== undefined) setRichText(node, dict[key]);
    }

    // Update untouched sample script text so first-time visitors see their language.
    const current = activeScript();
    if (current?.isSample) {
      current.title = dict.defaultScriptTitle;
      current.body = dict.sampleScript;
      if (!editorPanel.hidden) scriptInput.value = current.body;
    }

    populateScriptSelect();
    updatePlayUI();
    updateFullscreenUI();
    updateWakeLockNote();
    saveState.textContent = storageOk ? dict.savedStatus : dict.saveFailed;
    renderScriptToStage();
    if (!editorPanel.hidden) updateEditorStats();
  }

  function showHud(text) {
    hudPill.textContent = text;
    hudPill.hidden = false;
    clearTimeout(hudTimer);
    hudTimer = setTimeout(() => { hudPill.hidden = true; }, 1250);
  }

  function hideToast() {
    clearTimeout(toastTimer);
    if (typeof toastBar.hidePopover === 'function') {
      try { toastBar.hidePopover(); } catch {}
    }
    toastBar.hidden = true;
    undoDeleteBtn.hidden = true;
    undoAction = null;
  }

  function showToast(text, onUndo = null, durationMs = null) {
    toastText.textContent = text;
    undoAction = typeof onUndo === 'function' ? onUndo : null;
    undoDeleteBtn.hidden = !undoAction;
    toastBar.hidden = false;
    if (typeof toastBar.showPopover === 'function') {
      try { toastBar.showPopover(); } catch {}
    }
    clearTimeout(toastTimer);
    const ms = durationMs ?? (undoAction ? 6000 : 1850);
    toastTimer = setTimeout(hideToast, ms);
  }

  function resetDimTimer() {
    document.body.classList.remove('is-dimmed');
    clearTimeout(dimTimer);
    if (isPlaying && prefs.autoDim && settingsPanel.hidden && editorPanel.hidden && !helpDialog.open) {
      dimTimer = setTimeout(() => {
        if (isPlaying && prefs.autoDim && settingsPanel.hidden && editorPanel.hidden && !helpDialog.open) {
          document.body.classList.add('is-dimmed');
        }
      }, 1500);
    }
  }

  // Wake Lock API (strictly zero silent audio).
  function updateWakeLockNote() {
    const supported = 'wakeLock' in navigator && typeof navigator.wakeLock?.request === 'function';
    wakeLockNote.hidden = supported;
    if (!supported) wakeLockNote.textContent = t('wakeLockUnsupported');
  }

  async function syncWakeLock() {
    const shouldHold = isPlaying && prefs.wakeLock && document.visibilityState === 'visible';
    if (!shouldHold) {
      if (wakeSentinel) {
        const s = wakeSentinel;
        wakeSentinel = null;
        try { await s.release(); } catch {}
      }
      return;
    }
    if (wakeSentinel || !('wakeLock' in navigator) || typeof navigator.wakeLock?.request !== 'function') return;
    try {
      const sentinel = await navigator.wakeLock.request('screen');
      wakeSentinel = sentinel;
      sentinel.addEventListener('release', () => {
        if (wakeSentinel === sentinel) wakeSentinel = null;
      });
    } catch {
      wakeSentinel = null;
    }
  }

  function updatePlayUI() {
    playBtn.setAttribute('aria-pressed', String(isPlaying));
    playBtn.setAttribute('aria-label', isPlaying ? t('pause') : t('play'));
    playLabel.textContent = isPlaying ? t('pause') : t('play');
    playIcon.hidden = isPlaying;
    pauseIcon.hidden = !isPlaying;
    stage.classList.toggle('is-paused', !isPlaying);
  }

  function stopRaf() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    lastFrameTs = 0;
  }

  function stepFrame(ts) {
    if (!isPlaying) { stopRaf(); return; }
    if (!lastFrameTs) lastFrameTs = ts;
    const dt = Math.min(0.1, Math.max(0, (ts - lastFrameTs) / 1000));
    lastFrameTs = ts;

    scrollPos += prefs.speed * dt;
    if (scrollPos >= maxScroll) {
      scrollPos = maxScroll;
      applyScrollTransform();
      setPlaying(false);
      showHud(t('reachedEnd'));
      return;
    }
    applyScrollTransform();
    rafId = requestAnimationFrame(stepFrame);
  }

  function setPlaying(next) {
    if (next) {
      if (scrollPos >= maxScroll && maxScroll > 0) scrollPos = 0;
      if (maxScroll <= 0) measureStage();
      isPlaying = true;
      updatePlayUI();
      settingsPanel.hidden = true;
      settingsBtn.setAttribute('aria-expanded', 'false');
      resetDimTimer();
      syncWakeLock();
      stopRaf();
      rafId = requestAnimationFrame(stepFrame);
    } else {
      isPlaying = false;
      stopRaf();
      updatePlayUI();
      resetDimTimer();
      syncWakeLock();
    }
  }

  function cancelCountdown() {
    if (countdownTimer) {
      clearInterval(countdownTimer);
      countdownTimer = null;
    }
    countdownOverlay.hidden = true;
  }

  function startPlaybackWithCountdown() {
    if (countdownTimer) { cancelCountdown(); return; }
    if (isPlaying) { setPlaying(false); return; }
    if (!(activeScript()?.body || '').trim()) {
      openEditor();
      showToast(t('emptyScriptHint'));
      return;
    }
    if (prefs.countdown <= 0) {
      setPlaying(true);
      return;
    }
    if (scrollPos >= maxScroll && maxScroll > 0) {
      scrollPos = 0;
      applyScrollTransform();
    }
    countdownTotalMs = prefs.countdown * 1000;
    countdownDeadline = Date.now() + countdownTotalMs;
    countdownOverlay.hidden = false;
    settingsPanel.hidden = true;
    settingsBtn.setAttribute('aria-expanded', 'false');
    resetDimTimer();

    const tick = () => {
      const rem = countdownDeadline - Date.now();
      if (rem <= 0) {
        cancelCountdown();
        setPlaying(true);
        return;
      }
      const sec = Math.ceil(rem / 1000);
      countdownDigit.textContent = String(sec);
      const frac = 1 - rem / countdownTotalMs;
      countdownCircle.style.strokeDashoffset = (RING_CIRCUMFERENCE * frac).toFixed(2);
    };
    tick();
    countdownTimer = setInterval(tick, 80);
  }

  function resetToTop() {
    cancelCountdown();
    setPlaying(false);
    const prevPos = scrollPos;
    scrollPos = 0;
    applyScrollTransform();
    if (prevPos > 80) {
      showToast(t('resetUndoToast'), () => {
        scrollPos = Math.min(prevPos, maxScroll);
        applyScrollTransform();
      }, 4500);
    } else {
      showHud(t('hudReset'));
    }
  }

  function adjustSpeed(delta, showFeedback = true) {
    const next = Math.round(clamp(prefs.speed + delta, 10, 240, prefs.speed));
    if (next === prefs.speed && !showFeedback) return;
    prefs.speed = next;
    speedSlider.value = String(next);
    applyScrollTransform();
    updateSpeedReadout();
    savePrefs();
    if (showFeedback) {
      const wpm = computePaceWpm();
      const rawSpeed = `${next} ${t('speedUnit')}`;
      showHud(wpm > 0 ? `${rawSpeed} · ~${wpm} ${t('paceUnit')}` : rawSpeed);
    }
  }

  function jumpByFraction(fraction) {
    const delta = (stage.clientHeight || window.innerHeight) * fraction;
    scrollPos = clamp(scrollPos + delta, 0, maxScroll, scrollPos);
    applyScrollTransform();
    resetDimTimer();
  }

  function toggleSettings(force) {
    const show = typeof force === 'boolean' ? force : settingsPanel.hidden;
    settingsPanel.hidden = !show;
    settingsBtn.setAttribute('aria-expanded', String(show));
    resetDimTimer();
  }

  function updateFullscreenUI() {
    const canFs = Boolean(document.fullscreenEnabled && document.documentElement.requestFullscreen);
    fullscreenBtn.disabled = !canFs;
    const isFs = Boolean(document.fullscreenElement);
    fullscreenLabel.textContent = isFs ? t('exitFullscreen') : t('fullscreen');
    if (!canFs) fullscreenBtn.title = t('fullscreenUnsupported');
  }

  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (document.documentElement.requestFullscreen) await document.documentElement.requestFullscreen();
    } catch {
      showToast(t('fullscreenUnsupported'));
    }
    updateFullscreenUI();
  }

  function openEditor() {
    cancelCountdown();
    setPlaying(false);
    toggleSettings(false);
    const current = activeScript();
    editorOpenedBody = current.body;
    editorOpenedId = current.id;
    populateScriptSelect();
    scriptInput.value = current.body;
    renameRow.hidden = true;
    editorPanel.hidden = false;
    updateEditorStats();
    scriptInput.focus({ preventScroll: true });
  }

  function closeEditor() {
    const pending = inputDebounce !== null;
    clearTimeout(inputDebounce);
    inputDebounce = null;
    const current = activeScript();
    let shouldResetScroll = false;
    const changed = current && scriptInput.value !== current.body;
    if (changed) {
      const wasSample = current.isSample;
      const oldBody = current.id === editorOpenedId ? editorOpenedBody : current.body;
      const newBody = scriptInput.value;
      const headChanged = oldBody.trim().slice(0, 40) !== newBody.trim().slice(0, 40);
      const lenDelta = Math.abs(newBody.length - oldBody.length) > Math.max(40, oldBody.length * 0.3);
      shouldResetScroll = wasSample || headChanged || lenDelta || (maxScroll > 0 && scrollPos >= maxScroll);
      current.body = newBody;
      current.isSample = false;
      current.updatedAt = Date.now();
    } else if (current && current.id === editorOpenedId && current.body !== editorOpenedBody) {
      const headChanged = editorOpenedBody.trim().slice(0, 40) !== current.body.trim().slice(0, 40);
      const lenDelta = Math.abs(current.body.length - editorOpenedBody.length) > Math.max(40, editorOpenedBody.length * 0.3);
      shouldResetScroll = headChanged || lenDelta || (maxScroll > 0 && scrollPos >= maxScroll);
    }
    if (pending || changed) saveScripts();
    if (shouldResetScroll) scrollPos = 0;
    editorPanel.hidden = true;
    renderScriptToStage();
    resetDimTimer();
  }

  // Event bindings: header & controls
  languageSelect.onchange = () => {
    langChoice = matchLanguage(languageSelect.value);
    if (langChoice) writeRaw(LANG_KEY, langChoice);
    else removeRaw(LANG_KEY);
    if (location.protocol !== 'file:') {
      try {
        const url = new URL(location.href);
        url.searchParams.delete('lang');
        history.replaceState(null, '', url);
      } catch {}
    }
    translate();
  };
  window.addEventListener('languagechange', () => { if (!langChoice) translate(); });

  helpBtn.onclick = () => {
    cancelCountdown();
    if (isPlaying) setPlaying(false);
    shareStatus.textContent = '';
    helpDialog.showModal();
  };

  shareBtn.onclick = async () => {
    const shareData = { title: t('appName'), url: CANONICAL_URL };
    if (navigator.share) {
      try {
        await navigator.share(shareData);
        return;
      } catch (err) {
        if (err?.name === 'AbortError') return;
      }
    }
    try {
      await navigator.clipboard.writeText(CANONICAL_URL);
      shareStatus.textContent = t('shareCopied');
      showToast(t('shareCopied'));
    } catch {
      shareStatus.textContent = `${t('shareFailed')} ${CANONICAL_URL}`;
    }
  };

  playBtn.onclick = () => startPlaybackWithCountdown();
  resetBtn.onclick = () => resetToTop();
  editBtn.onclick = () => openEditor();
  settingsBtn.onclick = () => toggleSettings();
  closeSettingsBtn.onclick = () => toggleSettings(false);
  countdownOverlay.onclick = () => cancelCountdown();

  speedSlider.oninput = () => {
    prefs.speed = Math.round(clamp(speedSlider.value, 10, 240, prefs.speed));
    applyScrollTransform();
    updateSpeedReadout();
    resetDimTimer();
  };
  speedSlider.onchange = () => savePrefs();
  speedDownBtn.onclick = () => adjustSpeed(-5);
  speedUpBtn.onclick = () => adjustSpeed(5);

  fontSizeInput.oninput = () => {
    prefs.fontSize = Math.round(clamp(fontSizeInput.value, 24, 112, prefs.fontSize));
    applyPrefsToDOM();
  };
  fontSizeInput.onchange = () => savePrefs();

  lineHeightInput.oninput = () => {
    prefs.lineHeight = Number(clamp(lineHeightInput.value, 1.2, 2.2, prefs.lineHeight).toFixed(2));
    applyPrefsToDOM();
  };
  lineHeightInput.onchange = () => savePrefs();

  measureInput.oninput = () => {
    prefs.measure = Math.round(clamp(measureInput.value, 45, 96, prefs.measure));
    applyPrefsToDOM();
  };
  measureInput.onchange = () => savePrefs();

  eyelineInput.oninput = () => {
    prefs.eyeline = Math.round(clamp(eyelineInput.value, 18, 65, prefs.eyeline));
    applyPrefsToDOM();
  };
  eyelineInput.onchange = () => savePrefs();

  // Transparent peek preview while dragging tuning sliders
  const clearSliderPeek = () => {
    settingsPanel.classList.remove('is-peeking');
    for (const node of settingsPanel.querySelectorAll('.is-active-slider')) {
      node.classList.remove('is-active-slider');
    }
  };
  for (const slider of [fontSizeInput, lineHeightInput, measureInput, eyelineInput]) {
    slider.addEventListener('pointerdown', () => {
      clearSliderPeek();
      settingsPanel.classList.add('is-peeking');
      slider.closest('.field')?.classList.add('is-active-slider');
    });
  }
  window.addEventListener('pointerup', clearSliderPeek);
  window.addEventListener('pointercancel', clearSliderPeek);

  flipXBtn.onclick = () => {
    prefs.flipX = !prefs.flipX;
    applyPrefsToDOM();
    savePrefs();
    showHud(prefs.flipX ? t('hudMirrorHOn') : t('hudMirrorHOff'));
  };
  flipYBtn.onclick = () => {
    prefs.flipY = !prefs.flipY;
    applyPrefsToDOM();
    savePrefs();
    showHud(prefs.flipY ? t('hudMirrorVOn') : t('hudMirrorVOff'));
  };
  guideToggleBtn.onclick = () => {
    prefs.guide = !prefs.guide;
    applyPrefsToDOM();
    savePrefs();
    showHud(prefs.guide ? t('hudGuideOn') : t('hudGuideOff'));
  };

  for (const btn of [themeDarkBtn, themeOledBtn, themeLightBtn]) {
    btn.onclick = () => {
      prefs.theme = btn.dataset.themeOpt;
      applyPrefsToDOM();
      savePrefs();
    };
  }

  countdownSelect.onchange = () => {
    prefs.countdown = Number(countdownSelect.value) || 0;
    savePrefs();
  };
  autoDimToggle.onchange = () => {
    prefs.autoDim = autoDimToggle.checked;
    savePrefs();
    resetDimTimer();
  };
  wakeLockToggle.onchange = () => {
    prefs.wakeLock = wakeLockToggle.checked;
    savePrefs();
    syncWakeLock();
  };
  fullscreenBtn.onclick = () => toggleFullscreen();
  document.addEventListener('fullscreenchange', updateFullscreenUI);

  // Stage pointer/touch/wheel interactions
  stage.addEventListener('wheel', event => {
    if (helpDialog.open || !editorPanel.hidden) return;
    event.preventDefault();
    const dir = prefs.flipY ? -1 : 1;
    scrollPos = clamp(scrollPos + event.deltaY * dir, 0, maxScroll, scrollPos);
    applyScrollTransform();
    resetDimTimer();
  }, { passive: false });

  stage.addEventListener('pointerdown', event => {
    if (event.button && event.button !== 0) return;
    resetDimTimer();
    if (!settingsPanel.hidden) return;
    dragState = {
      id: event.pointerId,
      type: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      lastY: event.clientY,
      moved: 0
    };
  });

  stage.addEventListener('pointermove', event => {
    resetDimTimer();
    if (!dragState || dragState.id !== event.pointerId) return;
    const dx = event.clientX - dragState.startX;
    const dy = event.clientY - dragState.lastY;
    const total = Math.hypot(dx, event.clientY - dragState.startY);
    dragState.moved = Math.max(dragState.moved, total);
    if (dragState.type === 'touch' || dragState.type === 'pen') {
      if (total > 8) {
        const dir = prefs.flipY ? 1 : -1;
        scrollPos = clamp(scrollPos + dy * dir, 0, maxScroll, scrollPos);
        applyScrollTransform();
      }
    }
    dragState.lastY = event.clientY;
  });

  stage.addEventListener('pointerup', event => {
    if (!dragState || dragState.id !== event.pointerId) return;
    const wasTap = dragState.moved < 8;
    dragState = null;
    if (!wasTap) {
      suppressClickUntil = Date.now() + 260;
    }
  });

  stage.addEventListener('pointercancel', () => { dragState = null; });

  stage.addEventListener('click', () => {
    if (Date.now() < suppressClickUntil) return;
    const sel = window.getSelection?.()?.toString() || '';
    if (sel.trim().length > 0) return;
    if (helpDialog.open || !editorPanel.hidden) return;
    if (!settingsPanel.hidden) {
      toggleSettings(false);
      return;
    }
    startPlaybackWithCountdown();
  });

  document.addEventListener('pointermove', () => { if (isPlaying) resetDimTimer(); }, { passive: true });

  // Editor events
  scriptSelect.onchange = () => {
    const prev = activeScript();
    if (prev && scriptInput.value !== prev.body) {
      prev.body = scriptInput.value;
      prev.isSample = false;
      prev.updatedAt = Date.now();
    }
    scriptsState.activeId = scriptSelect.value;
    saveScripts();
    scriptInput.value = activeScript().body;
    scrollPos = 0;
    updateEditorStats();
    renderScriptToStage();
  };

  scriptInput.oninput = () => {
    const current = activeScript();
    current.body = scriptInput.value;
    current.isSample = false;
    current.updatedAt = Date.now();
    updateEditorStats();
    clearTimeout(inputDebounce);
    inputDebounce = setTimeout(() => { inputDebounce = null; saveScripts(); }, 250);
  };

  newScriptBtn.onclick = () => {
    const count = scriptsState.items.length + 1;
    const item = {
      id: makeId(),
      title: `${t('untitledScript')} ${count}`,
      body: '',
      isSample: false,
      updatedAt: Date.now()
    };
    scriptsState.items.push(item);
    scriptsState.activeId = item.id;
    saveScripts();
    populateScriptSelect();
    scriptInput.value = '';
    scrollPos = 0;
    updateEditorStats();
    scriptInput.focus({ preventScroll: true });
  };

  renameScriptBtn.onclick = () => {
    renameInput.value = activeScript().title;
    renameRow.hidden = false;
    renameInput.focus({ preventScroll: true });
    renameInput.select();
  };

  function commitRename() {
    const nextTitle = renameInput.value.trim().slice(0, 80);
    if (nextTitle) {
      const current = activeScript();
      current.title = nextTitle;
      current.isSample = false;
      current.updatedAt = Date.now();
      saveScripts();
      populateScriptSelect();
    }
    renameRow.hidden = true;
  }
  saveRenameBtn.onclick = () => commitRename();
  cancelRenameBtn.onclick = () => { renameRow.hidden = true; };
  renameInput.addEventListener('keydown', event => {
    if (event.key === 'Enter') { event.preventDefault(); commitRename(); }
    if (event.key === 'Escape') { event.preventDefault(); renameRow.hidden = true; }
  });

  deleteScriptBtn.onclick = () => {
    if (scriptsState.items.length <= 1) {
      showToast(t('needOneScript'));
      return;
    }
    const idx = scriptsState.items.findIndex(s => s.id === scriptsState.activeId);
    if (idx < 0) return;
    const backup = { item: scriptsState.items[idx], index: idx };
    scriptsState.items.splice(idx, 1);
    scriptsState.activeId = scriptsState.items[Math.max(0, idx - 1)].id;
    saveScripts();
    populateScriptSelect();
    scriptInput.value = activeScript().body;
    scrollPos = 0;
    updateEditorStats();
    renderScriptToStage();
    showToast(t('deletedToast'), () => {
      const insertAt = Math.min(backup.index, scriptsState.items.length);
      scriptsState.items.splice(insertAt, 0, backup.item);
      scriptsState.activeId = backup.item.id;
      saveScripts();
      populateScriptSelect();
      scriptInput.value = activeScript().body;
      updateEditorStats();
      renderScriptToStage();
    }, 6000);
  };

  undoDeleteBtn.onclick = () => {
    const fn = undoAction;
    hideToast();
    if (fn) fn();
  };

  importBtn.onclick = () => importFile.click();
  importFile.onchange = async () => {
    const file = importFile.files?.[0];
    importFile.value = '';
    if (!file) return;
    try {
      const content = await file.text();
      const title = file.name.replace(/\.(?:txt|md|markdown)$/i, '').trim().slice(0, 80) || t('untitledScript');
      const item = { id: makeId(), title, body: content, isSample: false, updatedAt: Date.now() };
      scriptsState.items.push(item);
      scriptsState.activeId = item.id;
      saveScripts();
      populateScriptSelect();
      scriptInput.value = content;
      scrollPos = 0;
      updateEditorStats();
      renderScriptToStage();
      showToast(t('imported'));
    } catch {
      showToast(t('importError'));
    }
  };

  exportBtn.onclick = () => {
    const current = activeScript();
    const text = scriptInput.value;
    const safeName = (current.title || 'script').replace(/[\\/:*?"<>|]+/g, '-').slice(0, 60) || 'script';
    const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.setAttribute('download', safeName + '.txt');
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  copyScriptBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(scriptInput.value);
      showToast(t('copied'));
    } catch {
      scriptInput.select();
      showToast(t('shareFailed'));
    }
  };

  doneEditBtn.onclick = () => closeEditor();

  // Keyboard / Bluetooth remote / USB foot-pedal shortcuts
  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const tag = event.target?.tagName;
    const typing = tag === 'TEXTAREA' || tag === 'INPUT' || tag === 'SELECT' || event.target?.isContentEditable;

    if (event.key === 'Escape') {
      if (helpDialog.open) return; // native dialog handles Esc
      if (!editorPanel.hidden && renameRow.hidden) { event.preventDefault(); closeEditor(); return; }
      if (!settingsPanel.hidden) { event.preventDefault(); toggleSettings(false); return; }
      if (countdownTimer) { event.preventDefault(); cancelCountdown(); return; }
      if (isPlaying) { event.preventDefault(); setPlaying(false); return; }
      return;
    }

    if (typing || helpDialog.open) return;
    if (!editorPanel.hidden) return;

    const key = event.key;
    if (key === '?') {
      event.preventDefault();
      helpBtn.click();
      return;
    }
    if (key === ' ' || key === 'k' || key === 'K' || key === 'MediaPlayPause') {
      if (tag === 'BUTTON' && key === ' ') return; // allow activating focused button naturally
      event.preventDefault();
      startPlaybackWithCountdown();
      return;
    }
    if (key === 'ArrowUp' || key === ']' || key === '+' || key === '=') {
      event.preventDefault();
      adjustSpeed(event.shiftKey ? 15 : 5);
      return;
    }
    if (key === 'ArrowDown' || key === '[' || key === '-') {
      event.preventDefault();
      adjustSpeed(event.shiftKey ? -15 : -5);
      return;
    }
    if (key === 'ArrowLeft' || key === 'PageUp') {
      event.preventDefault();
      jumpByFraction(-0.18);
      return;
    }
    if (key === 'ArrowRight' || key === 'PageDown') {
      event.preventDefault();
      jumpByFraction(0.18);
      return;
    }
    if (key === 'Home' || key === 'r' || key === 'R') {
      event.preventDefault();
      resetToTop();
      return;
    }
    if (key === 'End') {
      event.preventDefault();
      scrollPos = maxScroll;
      applyScrollTransform();
      return;
    }
    if (key === 'h' || key === 'H') {
      event.preventDefault();
      flipXBtn.click();
      return;
    }
    if (key === 'v' || key === 'V') {
      event.preventDefault();
      flipYBtn.click();
      return;
    }
    if (key === 'g' || key === 'G') {
      event.preventDefault();
      guideToggleBtn.click();
      return;
    }
    if (key === 'e' || key === 'E') {
      event.preventDefault();
      openEditor();
      return;
    }
    if (key === 'f' || key === 'F') {
      event.preventDefault();
      toggleFullscreen();
    }
  });

  // Visibility & resize lifecycle
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      stopRaf();
      syncWakeLock();
    } else {
      if (isPlaying) {
        lastFrameTs = 0;
        rafId = requestAnimationFrame(stepFrame);
      }
      syncWakeLock();
    }
  });

  window.addEventListener('resize', () => {
    measureStage();
    applyScrollTransform();
    updateSpeedReadout();
    if (!editorPanel.hidden) updateEditorStats();
  });

  // Global error escape hatch
  function showErrorBar() {
    errorBar.hidden = false;
  }
  window.addEventListener('error', showErrorBar);
  window.addEventListener('unhandledrejection', showErrorBar);
  errorReloadBtn.onclick = () => window.location.replace(location.href);
  errorResetBtn.onclick = () => {
    prefs = { ...DEFAULT_PREFS };
    removeRaw(PREFS_KEY);
    applyPrefsToDOM();
    errorBar.hidden = true;
    showToast(t('prefsReset'));
  };

  // Initial render
  translate();
  applyPrefsToDOM();
  renderScriptToStage();
  saveScripts();
})();
