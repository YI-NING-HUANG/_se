(() => {
  'use strict';

  const seed = window.MSG_BOARD_SEED;
  if (!seed) return;

  const STORAGE_KEY = 'hw08-msgboard-demo-v1';
  const DWELL_MS = 15000;

  const elements = {
    app: document.getElementById('app'),
    liveClock: document.getElementById('liveClock'),
    contrastToggle: document.getElementById('contrastToggle'),
    soundToggle: document.getElementById('soundToggle'),
    voiceToggle: document.getElementById('voiceToggle'),
    simulateBtn: document.getElementById('simulateBtn'),
    fullscreenBtn: document.getElementById('fullscreenBtn'),
    lockToggle: document.getElementById('lockToggle'),
    resetBtn: document.getElementById('resetBtn'),
    summaryText: document.getElementById('summaryText'),
    toast: document.getElementById('toast'),
    mainCard: document.getElementById('mainCard'),
    mainCount: document.getElementById('mainCount'),
    mainStage: document.getElementById('mainCard'),
    prevBtn: document.getElementById('prevBtn'),
    pauseBtn: document.getElementById('pauseBtn'),
    nextBtn: document.getElementById('nextBtn'),
    dots: document.getElementById('dots'),
    progress: document.getElementById('progress'),
    urgentCount: document.getElementById('urgentCount'),
    urgentList: document.getElementById('urgentList'),
    todoCount: document.getElementById('todoCount'),
    todoSummary: document.getElementById('todoSummary'),
    todoList: document.getElementById('todoList'),
    chatSummary: document.getElementById('chatSummary'),
    announcer: document.getElementById('announcer'),
  };

  function parseClock(value) {
    const parts = String(value || '12:00').split(':');
    return {
      hours: Number(parts[0]) || 0,
      minutes: Number(parts[1]) || 0,
    };
  }

  function loadSaved() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
      return {};
    }
  }

  const saved = loadSaved();
  const savedSettings = saved.settings && typeof saved.settings === 'object' ? saved.settings : {};
  const state = {
    acks: saved.acks && typeof saved.acks === 'object' ? saved.acks : {},
    customUrgent: Array.isArray(saved.customUrgent)
      ? saved.customUrgent.filter((card) => card && card.id && card.category === 'urgent')
      : [],
    settings: {
      theme: savedSettings.theme === 'dark' ? 'dark' : 'light',
      sound: Boolean(savedSettings.sound),
      voice: Boolean(savedSettings.voice),
      locked: false,
    },
    index: 0,
    paused: false,
    hoverPaused: false,
    alerted: new Set(),
  };

  const taskSeed = seed.messages.filter((card) => card.category === 'task');
  const urgentSeed = seed.messages.filter((card) => card.category === 'urgent');
  const referenceClock = parseClock(seed.reference_time);
  const referenceDateParts = String(seed.reference_date || '2000-01-01')
    .split('-')
    .map((part) => Number(part));

  const ESCAPE_MAP = {
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  };

  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, (character) => ESCAPE_MAP[character]);
  }

  function activeTasks() {
    return taskSeed.filter((card) => !state.acks[card.id]);
  }

  function activeUrgent() {
    return state.customUrgent.concat(urgentSeed).filter((card) => !state.acks[card.id]);
  }

  function doneTaskCount() {
    return taskSeed.filter((card) => state.acks[card.id]).length;
  }

  function confirmedUrgentCount() {
    return state.customUrgent.concat(urgentSeed).filter((card) => state.acks[card.id]).length;
  }

  function dueDeltaMinutes(card) {
    if (!card.due_at) return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/.exec(card.due_at);
    if (!match) return null;
    const due = Date.UTC(
      Number(match[1]),
      Number(match[2]) - 1,
      Number(match[3]),
      Number(match[4]),
      Number(match[5])
    );
    const reference = Date.UTC(
      referenceDateParts[0],
      referenceDateParts[1] - 1,
      referenceDateParts[2],
      referenceClock.hours,
      referenceClock.minutes
    );
    return Math.round((due - reference) / 60000);
  }

  function deadlineTone(card) {
    const delta = dueDeltaMinutes(card);
    if (delta === null) return '';
    if (delta < 0) return 'overdue';
    if (delta <= 10) return 'soon';
    return '';
  }

  function statusClass(card) {
    return card.status === 'modified' ? 'status-modified' : 'status-new';
  }

  function statusLabel(card) {
    return card.status_label || (card.status === 'modified' ? '已修改' : '新');
  }

  function saveState() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          acks: state.acks,
          customUrgent: state.customUrgent,
          settings: {
            theme: state.settings.theme,
            sound: state.settings.sound,
            voice: state.settings.voice,
          },
        })
      );
    } catch (error) {
      return;
    }
  }

  function announce(message) {
    elements.announcer.textContent = '';
    window.setTimeout(() => {
      elements.announcer.textContent = message;
    }, 30);
  }

  let toastTimer = null;

  function showToast(message) {
    elements.toast.textContent = message;
    elements.toast.classList.add('show');
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      elements.toast.classList.remove('show');
    }, 5200);
    announce(message);
  }

  function updateFullscreenLabel() {
    const active = Boolean(document.fullscreenElement) || elements.app.classList.contains('is-faux-fullscreen');
    elements.fullscreenBtn.textContent = active ? '離開全螢幕' : '全螢幕';
  }

  function applySettings() {
    document.documentElement.dataset.theme = state.settings.theme;
    document.body.classList.toggle('is-locked', state.settings.locked);
    elements.liveClock.textContent = seed.reference_time || '12:00';

    elements.contrastToggle.textContent = state.settings.theme === 'dark' ? '高對比淺色' : '高對比深色';
    elements.contrastToggle.setAttribute('aria-pressed', String(state.settings.theme === 'dark'));

    elements.soundToggle.textContent = `提示音：${state.settings.sound ? '開' : '關'}`;
    elements.soundToggle.setAttribute('aria-pressed', String(state.settings.sound));

    elements.voiceToggle.textContent = `語音：${state.settings.voice ? '開' : '關'}`;
    elements.voiceToggle.setAttribute('aria-pressed', String(state.settings.voice));

    elements.lockToggle.textContent = state.settings.locked ? '解除鎖定' : '鎖定操作';
    elements.lockToggle.setAttribute('aria-pressed', String(state.settings.locked));

    elements.pauseBtn.textContent = state.paused ? '繼續輪播' : '暫停輪播';
    elements.pauseBtn.setAttribute('aria-pressed', String(state.paused));

    updateFullscreenLabel();
  }

  function updateControlsDisabled() {
    const locked = state.settings.locked;
    const tasks = activeTasks();
    [
      elements.contrastToggle,
      elements.soundToggle,
      elements.voiceToggle,
      elements.simulateBtn,
      elements.fullscreenBtn,
      elements.resetBtn,
    ].forEach((button) => {
      button.disabled = locked;
    });
    elements.prevBtn.disabled = locked || tasks.length <= 1;
    elements.nextBtn.disabled = locked || tasks.length <= 1;
    elements.pauseBtn.disabled = locked || tasks.length <= 1;
    elements.mainCard.querySelectorAll('button').forEach((button) => {
      button.disabled = locked;
    });
    elements.todoList.querySelectorAll('button').forEach((button) => {
      button.disabled = locked;
    });
  }

  function renderSummary(tasks, urgent) {
    const total = seed.summary.total_messages + state.customUrgent.length;
    const lockPrefix = state.settings.locked ? '【已鎖定：僅保留紅標確認與解除鎖定】' : '';
    elements.summaryText.textContent =
      `${lockPrefix}過去 24 小時 ${total} 則訊息 → ${tasks.length} 張主卡・` +
      `${urgent.length} 則紅標・${seed.summary.chat_filtered} 則閒聊已過濾`;
  }

  function renderMain(tasks) {
    if (!tasks.length) {
      state.index = 0;
      elements.mainCount.textContent = '0 張';
      elements.mainCard.innerHTML =
        '<div class="empty-state"><h3>目前沒有待辦主卡</h3><p>已完成所有任務，或目前沒有新的任務交代。</p></div>';
      elements.dots.innerHTML = '';
      elements.progress.style.width = '0%';
      return;
    }

    if (state.index < 0 || state.index >= tasks.length) state.index = 0;
    const card = tasks[state.index];
    const tone = deadlineTone(card);
    const cardClass = ['main-card', tone ? `is-${tone}` : ''].filter(Boolean).join(' ');
    const privacy = card.redacted ? '<span class="pill tag-privacy">個資已隱藏</span>' : '';
    const edited = card.edited_time ? `・${escapeHtml(card.edited_time)} 修改` : '';
    const source = `${escapeHtml(card.sender)}（群組原文 ${escapeHtml(card.original_time)}${edited}）`;
    let deadlineFlag = '';
    if (tone === 'overdue') {
      deadlineFlag = '<span class="deadline-flag overdue">已逾時，請優先處理</span>';
    } else if (tone === 'soon') {
      deadlineFlag = '<span class="deadline-flag soon">10 分鐘內到期</span>';
    }

    elements.mainCard.innerHTML = `
      <article class="${cardClass}">
        <div class="card-body">
          <div class="card-top">
            <span class="pill category-task">主卡</span>
            <span class="pill ${statusClass(card)}">${escapeHtml(statusLabel(card))}</span>
            ${privacy}
            <span class="card-source">${source}</span>
          </div>
          <p class="card-eyebrow">${escapeHtml(card.reason || '任務交代')}・對象：${escapeHtml(card.who || '團隊')}</p>
          <h3 class="main-action">${escapeHtml(card.action)}</h3>
        </div>
        <div class="card-bottom">
          <dl class="meta-grid">
            <div><dt>期限</dt><dd>${escapeHtml(card.deadline || '未指定')}</dd></div>
            <div><dt>對象</dt><dd>${escapeHtml(card.who || '團隊')}</dd></div>
            <div><dt>來源</dt><dd>${escapeHtml(card.sender)}</dd></div>
          </dl>
          <div class="card-actions">
            <button type="button" class="primary-btn task-action lock-disabled" data-done="${escapeHtml(card.id)}">完成這項</button>
            ${deadlineFlag}
          </div>
        </div>
      </article>`;

    elements.mainCount.textContent = `${tasks.length} 張`;
    elements.dots.innerHTML = tasks
      .map((_, index) => `<span class="dot${index === state.index ? ' active' : ''}"></span>`)
      .join('');
  }

  function renderUrgent(urgent) {
    elements.urgentCount.textContent = `${urgent.length} 則`;
    if (!urgent.length) {
      const confirmed = confirmedUrgentCount();
      const detail = confirmed ? `已人工確認 ${confirmed} 則。` : '有新異動時會出現在這裡。';
      elements.urgentList.innerHTML =
        `<div class="empty-state small"><h3>目前沒有未確認紅標</h3><p>${detail}</p></div>`;
      return;
    }

    elements.urgentList.innerHTML = urgent
      .map((card) => {
        const tone = deadlineTone(card);
        const privacy = card.redacted ? '<span class="pill tag-privacy">個資已隱藏</span>' : '';
        const edited = card.edited_time ? `・${escapeHtml(card.edited_time)} 修改` : '';
        const deadline = card.deadline ? `・期限 ${escapeHtml(card.deadline)}` : '';
        const dueFlag =
          tone === 'soon'
            ? ' <span class="deadline-flag soon">10 分鐘內到期</span>'
            : tone === 'overdue'
              ? ' <span class="deadline-flag overdue">已逾時</span>'
              : '';
        return `
          <article class="urgent-card${tone === 'overdue' ? ' is-overdue' : ''}">
            <div class="card-top">
              <span class="pill tag-urgent">${escapeHtml(card.reason || '緊急')}</span>
              <span class="pill ${statusClass(card)}">${escapeHtml(statusLabel(card))}</span>
              ${privacy}
            </div>
            <p class="urgent-meta">群組原文 ${escapeHtml(card.original_time)}${edited}・來源 ${escapeHtml(card.sender)}</p>
            <h3 class="urgent-action">${escapeHtml(card.action)}</h3>
            <p class="urgent-meta">對象：${escapeHtml(card.who || '團隊')}${deadline}${dueFlag}</p>
            <button type="button" class="urgent-confirm" data-confirm="${escapeHtml(card.id)}">我知道了</button>
          </article>`;
      })
      .join('');
  }

  function renderTodo(tasks) {
    const totalTasks = taskSeed.length;
    const done = doneTaskCount();
    const percent = totalTasks ? Math.round((done / totalTasks) * 100) : 0;
    elements.todoCount.textContent = `${tasks.length} 待辦`;
    elements.todoSummary.innerHTML = `
      <div class="todo-summary-row">
        <span>已完成</span>
        <span><strong>${done}</strong> / ${totalTasks}</span>
      </div>
      <div class="mini-progress" aria-hidden="true"><span style="width:${percent}%"></span></div>`;

    if (!tasks.length) {
      elements.todoList.innerHTML =
        '<div class="empty-state small"><h3>目前待辦都完成了</h3><p>新的任務交代會補進來。</p></div>';
    } else {
      elements.todoList.innerHTML = tasks
        .map((card) => {
          const tone = deadlineTone(card);
          const flag =
            tone === 'overdue' ? '・已逾時' : tone === 'soon' ? '・10 分鐘內' : '';
          const timeLabel = card.deadline || card.original_time;
          return `
            <div class="todo-row${tone ? ` is-${tone}` : ''}">
              <div class="todo-row-top">
                <span class="todo-time">${escapeHtml(timeLabel)}${flag}</span>
                <span class="todo-who">${escapeHtml(card.who || '團隊')}・${escapeHtml(card.sender)}</span>
              </div>
              <p class="todo-action">${escapeHtml(card.action)}</p>
              <button type="button" class="todo-btn lock-disabled" data-done="${escapeHtml(card.id)}">完成</button>
            </div>`;
        })
        .join('');
    }

    elements.chatSummary.innerHTML =
      `<strong>${seed.summary.chat_filtered} 則閒聊／貼圖已過濾</strong>` +
      '<span>寒暄、貼圖、「收到」與「謝謝」不進看板；需要時只留每日摘要。</span>';
  }

  let animationFrame = null;
  let rotateTimer = null;
  let dwellStart = 0;

  function canRotate() {
    return (
      activeTasks().length > 1 &&
      !state.paused &&
      !state.hoverPaused &&
      !state.settings.locked
    );
  }

  function stopCarousel(resetProgress) {
    if (animationFrame !== null) {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = null;
    }
    if (rotateTimer !== null) {
      window.clearTimeout(rotateTimer);
      rotateTimer = null;
    }
    if (resetProgress) elements.progress.style.width = '0%';
  }

  function startCarousel() {
    stopCarousel(false);
    elements.progress.style.width = '0%';
    if (!canRotate()) return;

    dwellStart = window.performance.now();
    const tick = (now) => {
      const percent = Math.min(100, ((now - dwellStart) / DWELL_MS) * 100);
      elements.progress.style.width = `${percent}%`;
      if (percent < 100) {
        animationFrame = window.requestAnimationFrame(tick);
      }
    };
    animationFrame = window.requestAnimationFrame(tick);
    rotateTimer = window.setTimeout(() => {
      const tasks = activeTasks();
      if (!tasks.length) {
        stopCarousel(true);
        return;
      }
      state.index = (state.index + 1) % tasks.length;
      renderMain(tasks);
      updateControlsDisabled();
      startCarousel();
    }, DWELL_MS);
  }

  function refreshCarousel() {
    if (canRotate()) {
      startCarousel();
    } else {
      stopCarousel(true);
    }
  }

  function renderApp(options = {}) {
    const restartCarousel = options.restartCarousel !== false;
    const tasks = activeTasks();
    const urgent = activeUrgent();
    applySettings();
    renderSummary(tasks, urgent);
    renderMain(tasks);
    renderUrgent(urgent);
    renderTodo(tasks);
    updateControlsDisabled();
    if (restartCarousel) {
      startCarousel();
    } else if (!canRotate()) {
      stopCarousel(true);
    }
  }

  function moveCarousel(step) {
    if (state.settings.locked) return;
    const tasks = activeTasks();
    if (tasks.length <= 1) return;
    state.index = (state.index + step + tasks.length) % tasks.length;
    renderMain(tasks);
    updateControlsDisabled();
    refreshCarousel();
  }

  function togglePause() {
    if (state.settings.locked) return;
    state.paused = !state.paused;
    applySettings();
    refreshCarousel();
    showToast(state.paused ? '已暫停自動輪播，可用按鈕切換主卡。' : '已恢復自動輪播，每張停留 15 秒。');
  }

  function completeTask(id) {
    if (state.settings.locked) return;
    const card = taskSeed.find((item) => item.id === id);
    if (!card || state.acks[id]) return;
    state.acks[id] = 'done';
    saveState();
    renderApp({ restartCarousel: true });
    showToast(`已完成：${card.action}`);
  }

  function confirmUrgent(id) {
    const card = state.customUrgent.concat(urgentSeed).find((item) => item.id === id);
    if (!card || state.acks[id]) return;
    state.acks[id] = 'confirmed';
    saveState();
    renderApp({ restartCarousel: false });
    showToast(`已人工確認紅標，移除：${card.action}`);
  }

  let audioContext = null;

  function playChime() {
    const AudioCtor = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtor) return;
    try {
      if (!audioContext) audioContext = new AudioCtor();
      if (audioContext.state === 'suspended') audioContext.resume();
      const now = audioContext.currentTime;
      [660, 880].forEach((frequency, index) => {
        const start = now + index * 0.18;
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.type = 'sine';
        oscillator.frequency.value = frequency;
        gain.gain.setValueAtTime(0.0001, start);
        gain.gain.exponentialRampToValueAtTime(0.16, start + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
        oscillator.connect(gain);
        gain.connect(audioContext.destination);
        oscillator.start(start);
        oscillator.stop(start + 0.18);
      });
    } catch (error) {
      return;
    }
  }

  function speak(text) {
    if (!('speechSynthesis' in window) || typeof window.SpeechSynthesisUtterance !== 'function') return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new window.SpeechSynthesisUtterance(text);
      utterance.lang = 'zh-TW';
      utterance.rate = 0.95;
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      return;
    }
  }

  function triggerAlert(card, kind) {
    const useSound = state.settings.sound;
    const useVoice = state.settings.voice;
    if (!useSound && !useVoice) return false;
    if (useSound) playChime();
    if (useVoice) {
      const prefix = kind === 'urgent' ? '緊急訊息。' : '待辦即將到期。';
      speak(`${prefix}${card.action}`);
    }
    const label = kind === 'urgent' ? '新緊急／異動已提示' : '10 分鐘內到期已提示';
    showToast(`${label}：${card.action}`);
    return true;
  }

  function maybeAlertDueSoon() {
    if (!state.settings.sound && !state.settings.voice) return;
    const dueSoon = activeTasks().find(
      (card) => deadlineTone(card) === 'soon' && !state.alerted.has(card.id)
    );
    if (dueSoon) {
      state.alerted.add(dueSoon.id);
      triggerAlert(dueSoon, 'due');
    } else {
      showToast('提示已開啟：只有新緊急／異動或 10 分鐘內到期才會提示。');
    }
  }

  function toggleSetting(key) {
    if (state.settings.locked) return;
    state.settings[key] = !state.settings[key];
    if (key === 'voice' && !state.settings.voice && 'speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch (error) {
        void error;
      }
    }
    applySettings();
    saveState();
    if (state.settings[key]) {
      maybeAlertDueSoon();
    } else if (!state.settings.sound && !state.settings.voice) {
      showToast('提示音與語音皆已關閉，視覺提醒仍會保留。');
    } else {
      showToast(key === 'sound' ? '提示音已關閉。' : '語音已關閉。');
    }
  }

  function toggleContrast() {
    if (state.settings.locked) return;
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    applySettings();
    saveState();
    showToast(state.settings.theme === 'dark' ? '已切換為深色高對比。' : '已切換為淺色高對比。');
  }

  function simulateUrgent() {
    if (state.settings.locked) return;
    const card = {
      id: `sim-${Date.now()}`,
      sender: '值班主管',
      category: 'urgent',
      urgency: 'high',
      action: '模擬新快訊：三樓會議室改到五樓，請先帶走個人物品',
      who: '全體同仁',
      deadline: '今天下午1點',
      due_at: null,
      reason: '緊急異動',
      is_change: true,
      redacted: false,
      sent_at: '',
      edited_at: null,
      status: 'new',
      status_label: '新',
      ack_state: null,
      original_time: seed.reference_time || '12:30',
      edited_time: null,
    };
    state.customUrgent.unshift(card);
    state.alerted.delete(card.id);
    saveState();
    renderApp({ restartCarousel: false });
    const alerted = triggerAlert(card, 'urgent');
    if (!alerted) showToast('已加入新紅標快訊；提示音與語音目前關閉。');
  }

  function toggleLock() {
    state.settings.locked = !state.settings.locked;
    applySettings();
    updateControlsDisabled();
    renderSummary(activeTasks(), activeUrgent());
    if (state.settings.locked) {
      stopCarousel(true);
      showToast('螢幕已鎖定：只保留紅標「我知道了」與「解除鎖定」。');
    } else {
      refreshCarousel();
      showToast('已解除鎖定。');
    }
  }

  function resetDemo() {
    if (state.settings.locked) return;
    state.acks = {};
    state.customUrgent = [];
    state.alerted.clear();
    state.index = 0;
    state.paused = false;
    saveState();
    renderApp({ restartCarousel: true });
    showToast('已重設示範資料；顯示與提示設定保留。');
  }

  async function toggleFullscreen() {
    if (state.settings.locked) return;
    if (document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch (error) {
        void error;
      }
      return;
    }
    if (elements.app.classList.contains('is-faux-fullscreen')) {
      elements.app.classList.remove('is-faux-fullscreen');
      updateFullscreenLabel();
      return;
    }
    try {
      if (!document.documentElement.requestFullscreen) throw new Error('unsupported');
      await document.documentElement.requestFullscreen();
    } catch (error) {
      elements.app.classList.add('is-faux-fullscreen');
      showToast('此環境未允許原生全螢幕，已改用頁面全螢幕。');
    }
    updateFullscreenLabel();
  }

  elements.contrastToggle.addEventListener('click', toggleContrast);
  elements.soundToggle.addEventListener('click', () => toggleSetting('sound'));
  elements.voiceToggle.addEventListener('click', () => toggleSetting('voice'));
  elements.simulateBtn.addEventListener('click', simulateUrgent);
  elements.fullscreenBtn.addEventListener('click', toggleFullscreen);
  elements.lockToggle.addEventListener('click', toggleLock);
  elements.resetBtn.addEventListener('click', resetDemo);
  elements.prevBtn.addEventListener('click', () => moveCarousel(-1));
  elements.nextBtn.addEventListener('click', () => moveCarousel(1));
  elements.pauseBtn.addEventListener('click', togglePause);

  elements.mainCard.addEventListener('click', (event) => {
    const button = event.target.closest('[data-done]');
    if (!button || state.settings.locked) return;
    completeTask(button.dataset.done);
  });

  elements.todoList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-done]');
    if (!button || state.settings.locked) return;
    completeTask(button.dataset.done);
  });

  elements.urgentList.addEventListener('click', (event) => {
    const button = event.target.closest('[data-confirm]');
    if (!button) return;
    confirmUrgent(button.dataset.confirm);
  });

  document.addEventListener('fullscreenchange', updateFullscreenLabel);

  const pauseOnHover = () => {
    state.hoverPaused = true;
    refreshCarousel();
  };
  const resumeOnLeave = () => {
    state.hoverPaused = false;
    refreshCarousel();
  };

  elements.mainCard.addEventListener('mouseenter', pauseOnHover);
  elements.mainCard.addEventListener('mouseleave', resumeOnLeave);
  elements.mainCard.addEventListener('focusin', pauseOnHover);
  elements.mainCard.addEventListener('focusout', (event) => {
    if (!elements.mainCard.contains(event.relatedTarget)) resumeOnLeave();
  });

  renderApp({ restartCarousel: true });
})();
