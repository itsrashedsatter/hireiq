// F16: Hiring Team Collaboration — shared team-member switcher, request
// identity, notification bell and @mention autocomplete.
// Load this BEFORE the page's own scripts: it tags every /api request with
// the chosen team member (X-User-Id header).
// Author: M M Tariqul Islam Siam (23101118)
(function () {
  const STORAGE_KEY = 'hireiq.currentUserId';
  const DEFAULT_USER = 'USR-2';
  const listeners = [];
  let users = [];
  let currentId = DEFAULT_USER;

  try {
    currentId = localStorage.getItem(STORAGE_KEY) || DEFAULT_USER;
  } catch (e) { /* storage unavailable: use the default */ }

  // Tag every same-origin API request with the current team member.
  const nativeFetch = window.fetch.bind(window);
  window.fetch = (input, init = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    if (/^\/api\//.test(url) || url.startsWith(`${location.origin}/api/`)) {
      const headers = new Headers(init.headers || {});
      if (currentId) headers.set('X-User-Id', currentId);
      init = { ...init, headers };
    }
    return nativeFetch(input, init);
  };

  const esc = s => String(s === null || s === undefined ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  function current() {
    return users.find(u => u.id === currentId) || null;
  }

  function setUser(id) {
    currentId = id;
    try { localStorage.setItem(STORAGE_KEY, id); } catch (e) { /* ignore */ }
    renderSwitcher();
    refreshBell();
    listeners.forEach(fn => fn(current()));
  }

  /* ---------------- Navbar: who am I + bell ---------------- */

  function renderSwitcher() {
    const slot = document.querySelector('.navbar .user-profile');
    if (!slot) return;
    const me = current();
    slot.classList.add('team-switcher');
    slot.innerHTML = `
      <div class="bell-wrap">
        <button type="button" id="bellBtn" class="bell-btn" aria-label="Notifications" aria-expanded="false">🔔<span id="bellCount" class="bell-count" hidden>0</span></button>
        <div id="bellPanel" class="bell-panel" hidden>
          <div class="bell-head"><strong>Notifications</strong><button type="button" id="bellReadAll" class="link-btn">Mark all read</button></div>
          <div id="bellList" class="bell-list"></div>
        </div>
      </div>
      <div class="user-avatar">${esc(me ? me.initials : '?')}</div>
      <div class="user-info">
        <label class="sr-only" for="userSelect">Acting as</label>
        <select id="userSelect" class="user-select" title="Demo: choose which team member you are">
          ${users.map(u => `<option value="${esc(u.id)}" ${u.id === currentId ? 'selected' : ''}>${esc(u.name)}</option>`).join('')}
        </select>
        <span class="user-role">${esc(me ? `@${me.username} • ${me.role}` : 'Choose a team member')}</span>
      </div>`;
    document.getElementById('userSelect').addEventListener('change', e => setUser(e.target.value));
    const btn = document.getElementById('bellBtn');
    const panel = document.getElementById('bellPanel');
    btn.addEventListener('click', e => {
      e.stopPropagation();
      panel.hidden = !panel.hidden;
      btn.setAttribute('aria-expanded', String(!panel.hidden));
      if (!panel.hidden) refreshBell();
    });
    document.addEventListener('click', e => {
      if (!panel.hidden && !e.target.closest('.bell-wrap')) {
        panel.hidden = true;
        btn.setAttribute('aria-expanded', 'false');
      }
    });
    document.getElementById('bellReadAll').addEventListener('click', async () => {
      await fetch('/api/notifications/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
      refreshBell();
    });
  }

  function timeAgo(iso) {
    const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins} min ago`;
    const h = Math.floor(mins / 60);
    if (h < 24) return `${h} h ago`;
    return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }

  async function refreshBell() {
    const count = document.getElementById('bellCount');
    const list = document.getElementById('bellList');
    if (!count) return;
    try {
      const res = await (await fetch('/api/notifications')).json();
      if (!res.success) return;
      count.hidden = !res.unread;
      count.textContent = res.unread > 9 ? '9+' : res.unread;
      list.innerHTML = res.data.length
        ? res.data.map(n => `
            <button type="button" class="bell-item ${n.read ? '' : 'unread'}" data-ntf="${esc(n.id)}" data-candidate="${esc(n.candidate_id)}">
              <span class="bell-icon">${n.type === 'mention' ? '@' : '↩'}</span>
              <span class="bell-text">
                <span>${esc(n.message)}</span>
                <span class="bell-meta">${esc(n.candidate_name || n.candidate_id)} · ${esc(timeAgo(n.created_at))}</span>
              </span>
            </button>`).join('')
        : '<div class="bell-empty">No notifications yet. You will see @mentions and replies here.</div>';
      list.querySelectorAll('[data-ntf]').forEach(item => item.addEventListener('click', async () => {
        await fetch('/api/notifications/read', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ids: [item.dataset.ntf] }) });
        document.getElementById('bellPanel').hidden = true;
        const target = `/candidates.html#${item.dataset.candidate}-notes`;
        if (location.pathname.endsWith('/candidates.html')) {
          location.hash = `${item.dataset.candidate}-notes`;
        } else {
          location.href = target;
        }
        refreshBell();
      }));
    } catch (e) {
      console.error(e);
    }
  }

  /* ---------------- @mention autocomplete ---------------- */

  function attachMentions(textarea) {
    const box = document.createElement('div');
    box.className = 'mention-box';
    box.hidden = true;
    textarea.parentNode.style.position = 'relative';
    textarea.insertAdjacentElement('afterend', box);
    let matches = [];
    let active = 0;
    let start = -1;

    const close = () => { box.hidden = true; matches = []; };
    const choose = user => {
      const before = textarea.value.slice(0, start);
      const after = textarea.value.slice(textarea.selectionStart);
      textarea.value = `${before}@${user.username} ${after}`;
      const caret = before.length + user.username.length + 2;
      textarea.setSelectionRange(caret, caret);
      textarea.focus();
      close();
      textarea.dispatchEvent(new Event('input'));
    };
    const render = () => {
      box.innerHTML = matches.map((u, i) => `
        <button type="button" class="mention-option ${i === active ? 'active' : ''}" data-i="${i}">
          <span class="mention-avatar">${esc(u.initials)}</span>
          <span><strong>${esc(u.name)}</strong> <span class="muted">@${esc(u.username)} · ${esc(u.role)}</span></span>
        </button>`).join('');
      box.hidden = !matches.length;
    };

    textarea.addEventListener('input', () => {
      const upto = textarea.value.slice(0, textarea.selectionStart);
      const m = upto.match(/(^|[\s(])@([A-Za-z0-9_.-]{0,20})$/);
      if (!m) return close();
      start = upto.length - m[2].length - 1;
      const q = m[2].toLowerCase();
      matches = users.filter(u => u.id !== currentId && (u.username.startsWith(q) || u.name.toLowerCase().includes(q))).slice(0, 5);
      active = 0;
      render();
    });
    textarea.addEventListener('keydown', e => {
      if (box.hidden) return;
      if (e.key === 'ArrowDown') { e.preventDefault(); active = (active + 1) % matches.length; render(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); active = (active - 1 + matches.length) % matches.length; render(); }
      else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); choose(matches[active]); }
      else if (e.key === 'Escape') { e.stopPropagation(); close(); }
    });
    box.addEventListener('mousedown', e => {
      const opt = e.target.closest('[data-i]');
      if (opt) { e.preventDefault(); choose(matches[+opt.dataset.i]); }
    });
    textarea.addEventListener('blur', () => setTimeout(close, 150));
  }

  /** Escapes text and highlights @mentions of real team members. */
  function formatBody(text) {
    return esc(text)
      .replace(/(^|[^A-Za-z0-9_.@])@([A-Za-z0-9_.-]{2,30})/g, (all, pre, name) => {
        const clean = name.replace(/[.-]+$/, '');
        const u = users.find(x => x.username.toLowerCase() === clean.toLowerCase());
        return u ? `${pre}<span class="mention" title="${esc(u.name)} · ${esc(u.role)}">@${esc(clean)}</span>${esc(name.slice(clean.length))}` : all;
      })
      .replace(/\n/g, '<br>');
  }

  const ready = (async () => {
    try {
      const res = await (await nativeFetch('/api/users')).json();
      users = res.success ? res.data : [];
    } catch (e) {
      users = [];
    }
    if (!users.some(u => u.id === currentId) && users.length) currentId = users[0].id;
    if (document.readyState === 'loading') {
      await new Promise(r => document.addEventListener('DOMContentLoaded', r, { once: true }));
    }
    renderSwitcher();
    refreshBell();
    setInterval(refreshBell, 30000);
  })();

  window.HireIQTeam = {
    ready,
    get users() { return users; },
    current,
    onChange: fn => listeners.push(fn),
    attachMentions,
    formatBody,
    refreshBell
  };
})();
