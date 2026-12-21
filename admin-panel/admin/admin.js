/**
 * Chami Admin Panel — frontend logic (vanilla JS SPA)
 * Talks to the Express backend (/api/...) with a JWT from /api/auth/login.
 *
 * Optional: override the backend base URL with ?api=https://your-backend-url
 * (stored in localStorage) if the panel is ever hosted separately.
 */

(() => {
  'use strict';

  /* ============================== config ============================== */

  const TOKEN_KEY = 'adminToken';
  const API_BASE_KEY = 'adminApiBase';
  const REPLY_SUBJECT = 'Re: Message from your portfolio inquiry';

  const API_BASE = (() => {
    const fromQuery = new URLSearchParams(location.search).get('api');
    if (fromQuery) {
      localStorage.setItem(API_BASE_KEY, fromQuery.replace(/\/+$/, ''));
      return fromQuery.replace(/\/+$/, '');
    }
    return (localStorage.getItem(API_BASE_KEY) || '').replace(/\/+$/, '');
  })();

  /* ============================== state ============================== */

  const state = {
    token: localStorage.getItem(TOKEN_KEY) || null,
    adminEmail: localStorage.getItem('adminEmail') || '',
    messages: [],
    stats: { total: 0, unread: 0, read: 0, replied: 0 },
    filter: 'all',
    query: '',
    selectedId: null,
    searchTimer: null,
  };

  /* ============================== elements ============================== */

  const $ = (sel) => document.querySelector(sel);

  const els = {
    loginView: $('#loginView'),
    loginForm: $('#loginForm'),
    loginEmail: $('#loginEmail'),
    loginPassword: $('#loginPassword'),
    loginError: $('#loginError'),
    loginBtn: $('#loginBtn'),
    appView: $('#appView'),
    adminChip: $('#adminChip'),
    logoutBtn: $('#logoutBtn'),
    refreshBtn: $('#refreshBtn'),
    lastRefresh: $('#lastRefresh'),
    statTotal: $('#statTotal'),
    statUnread: $('#statUnread'),
    statReplied: $('#statReplied'),
    badgeUnread: $('#badgeUnread'),
    searchInput: $('#searchInput'),
    filterTabs: $('#filterTabs'),
    inbox: $('#inbox'),
    messageList: $('#messageList'),
    detailPane: $('#detailPane'),
    detailEmpty: $('#detailEmpty'),
    detailContent: $('#detailContent'),
    replyModal: $('#replyModal'),
    replyModalTo: $('#replyModalTo'),
    replyTextarea: $('#replyTextarea'),
    sendReplyBtn: $('#sendReplyBtn'),
    confirmModal: $('#confirmModal'),
    confirmDeleteBtn: $('#confirmDeleteBtn'),
    toast: $('#toast'),
  };

  /* ============================== helpers ============================== */

  const escapeHtml = (value) =>
    String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    })[ch]);

  function fmtDateTime(iso) {
    if (!iso) return 'unknown date';
    return new Date(iso).toLocaleString(undefined, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  function fmtRelative(iso) {
    if (!iso) return '';
    const diffMin = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (diffMin < 1) return 'just now';
    if (diffMin < 60) return `${diffMin} min ago`;
    const hr = Math.floor(diffMin / 60);
    if (hr < 24) return `${hr} hr ago`;
    const day = Math.floor(hr / 24);
    if (day < 7) return `${day} day${day > 1 ? 's' : ''} ago`;
    return new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
  }

  let toastTimer = null;
  function toast(text, isError = false) {
    els.toast.textContent = text;
    els.toast.classList.toggle('error', isError);
    els.toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      els.toast.hidden = true;
    }, 3200);
  }

  function openModal(modal) {
    modal.hidden = false;
    document.body.classList.add('modal-open');
  }

  function closeModal(modal) {
    modal.hidden = true;
    document.body.classList.remove('modal-open');
  }

  /* ============================== auth ============================== */

  async function authedFetch(path, options = {}) {
    const res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${state.token}`,
        ...(options.headers || {}),
      },
    });

    if (res.status === 401) {
      showLogin('Your session expired. Please sign in again.');
      throw new Error('Unauthorized');
    }
    return res;
  }

  function showLoginError(text) {
    els.loginError.textContent = text;
    els.loginError.hidden = false;
  }

  function showLogin(message) {
    state.token = null;
    localStorage.removeItem(TOKEN_KEY);
    els.appView.hidden = true;
    els.loginView.hidden = false;
    if (message) showLoginError(message);
  }

  function enterApp() {
    els.loginView.hidden = true;
    els.appView.hidden = false;
    els.adminChip.textContent = state.adminEmail || 'Admin';
    loadMessages();
  }

  function logout(message) {
    state.token = null;
    localStorage.removeItem(TOKEN_KEY);
    showLogin(message);
  }

  els.loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    els.loginError.hidden = true;

    const email = els.loginEmail.value.trim();
    const password = els.loginPassword.value;

    if (!email || !password) {
      showLoginError('Please enter both email and password.');
      return;
    }

    els.loginBtn.disabled = true;
    els.loginBtn.textContent = 'Signing in…';

    try {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Login failed. Please try again.');

      state.token = json.token;
      state.adminEmail = email;
      localStorage.setItem(TOKEN_KEY, json.token);
      localStorage.setItem('adminEmail', email);
      enterApp();
    } catch (err) {
      showLoginError(err.message || 'Network error. Please try again.');
    } finally {
      els.loginBtn.disabled = false;
      els.loginBtn.textContent = 'Sign in';
    }
  });

  els.logoutBtn.addEventListener('click', () => logout());

  /* ============================== messages ============================== */

  async function loadMessages() {
    els.messageList.innerHTML = '<li class="list-loading">Loading messages…</li>';

    try {
      const params = new URLSearchParams();
      if (state.filter !== 'all') params.set('status', state.filter);
      if (state.query) params.set('q', state.query);
      const qs = params.toString() ? `?${params.toString()}` : '';

      const res = await authedFetch(`/api/messages${qs}`);
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to load messages.');

      state.messages = Array.isArray(json.messages) ? json.messages : [];
      if (json.stats) state.stats = json.stats;

      renderStats();
      renderList();

      // Drop selection if the selected message is no longer in the list.
      if (state.selectedId && !state.messages.some((m) => m.id === state.selectedId)) {
        state.selectedId = null;
        els.inbox.classList.remove('show-detail');
        renderDetail();
      }

      els.lastRefresh.textContent =
        'Updated ' +
        new Date().toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    } catch (err) {
      if (err.message === 'Unauthorized') return;
      els.messageList.innerHTML = `<li class="list-loading">⚠ ${escapeHtml(err.message)}</li>`;
    }
  }

  function renderStats() {
    els.statTotal.textContent = state.stats.total ?? 0;
    els.statUnread.textContent = state.stats.unread ?? 0;
    els.statReplied.textContent = state.stats.replied ?? 0;
    els.badgeUnread.textContent = state.stats.unread > 0 ? String(state.stats.unread) : '';
  }

  function renderList() {
    if (!state.messages.length) {
      els.messageList.innerHTML =
        '<li class="list-empty">No messages found.<br>Try another filter or search term.</li>';
      return;
    }

    els.messageList.innerHTML = state.messages
      .map(
        (m) => `
        <li class="msg-item ${m.status === 'unread' ? 'unread' : ''} ${
          m.id === state.selectedId ? 'selected' : ''
        }" data-id="${escapeHtml(m.id)}">
          <div class="msg-top">
            <strong class="msg-name">${escapeHtml(m.name)}</strong>
            <time title="${escapeHtml(fmtDateTime(m.createdAt))}">${escapeHtml(
          fmtRelative(m.createdAt)
        )}</time>
          </div>
          <span class="msg-email">${escapeHtml(m.email)}</span>
          <p class="msg-preview">${escapeHtml(String(m.message).slice(0, 110))}</p>
          <span class="chip chip-${escapeHtml(m.status)}">${escapeHtml(m.status)}</span>
        </li>`
      )
      .join('');
  }

  els.messageList.addEventListener('click', (event) => {
    const item = event.target.closest('.msg-item');
    if (item) selectMessage(item.dataset.id);
  });

  async function selectMessage(id) {
    state.selectedId = id;
    renderList();
    renderDetail();
    els.inbox.classList.add('show-detail');

    // Standard inbox behavior: opening an unread message marks it as read.
    const msg = state.messages.find((m) => m.id === id);
    if (msg && msg.status === 'unread') {
      await patchStatus(id, 'read', { silent: true });
    }
  }

  /* ============================== detail pane ============================== */

  function selectedMessage() {
    return state.messages.find((m) => m.id === state.selectedId) || null;
  }

  function renderDetail() {
    const msg = selectedMessage();

    if (!msg) {
      els.detailContent.hidden = true;
      els.detailEmpty.hidden = false;
      return;
    }

    els.detailEmpty.hidden = true;
    els.detailContent.hidden = false;

    // Quoted original for the Gmail / mail-app compose windows.
    const quoted = String(msg.message)
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n');
    const draftBody = [
      `Hi ${String(msg.name).split(' ')[0]},`,
      '',
      '',
      '----------',
      `On ${fmtDateTime(msg.createdAt)}, ${msg.name} <${msg.email}> wrote:`,
      quoted,
    ].join('\n');

    const gmailUrl =
      'https://mail.google.com/mail/?view=cm&fs=1' +
      `&to=${encodeURIComponent(msg.email)}` +
      `&su=${encodeURIComponent(REPLY_SUBJECT)}` +
      `&body=${encodeURIComponent(draftBody)}`;
    const mailtoUrl = `mailto:${encodeURIComponent(msg.email)}?subject=${encodeURIComponent(
      REPLY_SUBJECT
    )}&body=${encodeURIComponent(draftBody)}`;

    els.detailContent.innerHTML = `
      <div class="detail-head">
        <button class="back-btn" id="backBtn" type="button" aria-label="Back to list">&larr;</button>
        <div class="detail-who">
          <h3>${escapeHtml(msg.name)}</h3>
          <a href="mailto:${escapeHtml(msg.email)}">${escapeHtml(msg.email)}</a>
        </div>
        <span class="chip chip-${escapeHtml(msg.status)}">${escapeHtml(msg.status)}</span>
      </div>

      <p class="detail-date">Received ${escapeHtml(fmtDateTime(msg.createdAt))} · ${escapeHtml(
      fmtRelative(msg.createdAt)
    )}</p>

      <div class="detail-body">${escapeHtml(msg.message)}</div>

      ${
        msg.replyText
          ? `
        <div class="reply-log">
          <p class="reply-log-title">Your reply · ${escapeHtml(fmtDateTime(msg.repliedAt))}</p>
          <p class="reply-log-text">${escapeHtml(msg.replyText)}</p>
        </div>`
          : ''
      }

      <div class="detail-actions">
        <button class="btn btn-dark" data-act="reply-site" type="button">✈ Reply through site</button>
        <a class="btn btn-ghost" href="${escapeHtml(gmailUrl)}" target="_blank" rel="noopener">Gmail (web)</a>
        <a class="btn btn-ghost" href="${escapeHtml(mailtoUrl)}">Mail app</a>
        <button class="btn btn-ghost" data-act="toggle-read" type="button">${
          msg.status === 'unread' ? 'Mark as read' : 'Mark as unread'
        }</button>
        <button class="btn btn-danger" data-act="delete" type="button">Delete</button>
      </div>
    `;

    $('#backBtn').addEventListener('click', () => {
      els.inbox.classList.remove('show-detail');
    });
  }

  els.detailPane.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-act]');
    if (!btn) return;

    const msg = selectedMessage();
    if (!msg) return;

    const act = btn.dataset.act;

    if (act === 'reply-site') {
      openReplyModal(msg);
    } else if (act === 'toggle-read') {
      patchStatus(msg.id, msg.status === 'unread' ? 'read' : 'unread');
    } else if (act === 'delete') {
      pendingDeleteId = msg.id;
      openModal(els.confirmModal);
    }
    // 'gmail (web)' and 'mail app' are plain <a> links — no JS needed.
  });

  /* ==================== local (surgical) state updates ==================== */

  function applyLocalUpdate(updated, prevStatus) {
    const idx = state.messages.findIndex((m) => m.id === updated.id);
    if (idx !== -1) state.messages[idx] = updated;

    if (prevStatus && prevStatus !== updated.status) {
      state.stats[prevStatus] = Math.max(0, (state.stats[prevStatus] || 0) - 1);
      state.stats[updated.status] = (state.stats[updated.status] || 0) + 1;
    }
    renderStats();
    renderList();
    if (state.selectedId === updated.id) renderDetail();
  }

  async function patchStatus(id, status, { silent = false } = {}) {
    const prev = state.messages.find((m) => m.id === id);

    try {
      const res = await authedFetch(
        `/api/messages/${encodeURIComponent(id)}/status`,
        { method: 'PATCH', body: JSON.stringify({ status }) }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to update status.');

      applyLocalUpdate(json.message, prev?.status);
      if (!silent) toast(`Marked as ${status}.`);
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        toast(err.message || 'Failed to update status.', true);
      }
    }
  }

  /* ============================== reply flow ============================== */

  let replyTargetId = null;

  function openReplyModal(msg) {
    replyTargetId = msg.id;
    els.replyModalTo.textContent = `To: ${msg.name} <${msg.email}>`;
    els.replyTextarea.value = `Hi ${String(msg.name).split(' ')[0]},\n\n`;
    openModal(els.replyModal);
    els.replyTextarea.focus();
  }

  els.sendReplyBtn.addEventListener('click', async () => {
    const replyText = els.replyTextarea.value.trim();

    if (!replyText) {
      toast('Write a reply first.', true);
      return;
    }

    els.sendReplyBtn.disabled = true;
    els.sendReplyBtn.textContent = 'Sending…';

    try {
      const res = await authedFetch(
        `/api/messages/${encodeURIComponent(replyTargetId)}/reply`,
        { method: 'POST', body: JSON.stringify({ replyText }) }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Reply could not be sent.');

      const prev = state.messages.find((m) => m.id === replyTargetId);
      closeModal(els.replyModal);
      toast('Reply sent — message marked as replied.');
      applyLocalUpdate(json.message, prev?.status);
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        toast(err.message || 'Reply could not be sent.', true);
      }
    } finally {
      els.sendReplyBtn.disabled = false;
      els.sendReplyBtn.textContent = 'Send reply';
    }
  });

  /* ============================== delete flow ============================== */

  let pendingDeleteId = null;

  els.confirmDeleteBtn.addEventListener('click', async () => {
    if (!pendingDeleteId) return;

    els.confirmDeleteBtn.disabled = true;
    els.confirmDeleteBtn.textContent = 'Deleting…';

    try {
      const res = await authedFetch(`/api/messages/${encodeURIComponent(pendingDeleteId)}`, {
        method: 'DELETE',
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || 'Failed to delete message.');

      const prev = state.messages.find((m) => m.id === pendingDeleteId);
      state.messages = state.messages.filter((m) => m.id !== pendingDeleteId);
      state.stats.total = Math.max(0, (state.stats.total || 0) - 1);
      if (prev) {
        state.stats[prev.status] = Math.max(0, (state.stats[prev.status] || 0) - 1);
      }

      renderStats();
      renderList();

      if (state.selectedId === pendingDeleteId) {
        state.selectedId = null;
        els.inbox.classList.remove('show-detail');
        renderDetail();
      }

      closeModal(els.confirmModal);
      toast('Message deleted.');
    } catch (err) {
      if (err.message !== 'Unauthorized') {
        toast(err.message || 'Failed to delete message.', true);
      }
    } finally {
      els.confirmDeleteBtn.disabled = false;
      els.confirmDeleteBtn.textContent = 'Delete';
      pendingDeleteId = null;
    }
  });

  /* ============================== toolbar ============================== */

  els.filterTabs.addEventListener('click', (event) => {
    const tab = event.target.closest('.tab');
    if (!tab) return;

    els.filterTabs.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t === tab));
    state.filter = tab.dataset.status;
    state.selectedId = null;
    els.inbox.classList.remove('show-detail');
    renderDetail();
    loadMessages();
  });

  els.searchInput.addEventListener('input', () => {
    clearTimeout(state.searchTimer);
    state.searchTimer = setTimeout(() => {
      state.query = els.searchInput.value.trim();
      loadMessages();
    }, 300);
  });

  els.refreshBtn.addEventListener('click', () => loadMessages());

  /* ============================== modals (global) ============================== */

  document.querySelectorAll('.modal-overlay').forEach((overlay) => {
    overlay.addEventListener('click', (event) => {
      if (event.target === overlay) closeModal(overlay);
    });
  });

  document.querySelectorAll('[data-close-modal]').forEach((btn) => {
    btn.addEventListener('click', () => closeModal(btn.closest('.modal-overlay')));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeModal(els.replyModal);
      closeModal(els.confirmModal);
    }
  });

  /* ============================== init ============================== */

  if (state.token) {
    enterApp(); // a stale token triggers a clean logout on the first 401
  } else {
    showLogin();
  }
})();
