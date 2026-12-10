(() => {
  const page = document.body.dataset.page;
  const $ = (s) => document.querySelector(s);

  async function api(url, method = 'GET', data) {
    const res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: data ? { 'Content-Type': 'application/json' } : undefined,
      body: data ? JSON.stringify(data) : undefined
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) { const err = new Error(json.error || 'Request failed.'); err.status = res.status; throw err; }
    return json;
  }

  function showError(msg) { const a = $('#alert'); if (!a) return; a.textContent = msg; a.classList.add('show'); }
  const clearError = () => { const a = $('#alert'); if (a) a.classList.remove('show'); };
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

  async function adaptNav() {
    try {
      await api('/api/me');
      const nav = $('#nav'); if (!nav) return;
      nav.innerHTML = '<a class="btn" href="dashboard.html">Open dashboard</a>';
    } catch { /* not logged in */ }
  }

  function bindAuth(formId, endpoint, validate) {
    const form = $(formId); if (!form) return;
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); clearError();
      const data = Object.fromEntries(new FormData(form));
      const problem = validate(data);
      if (problem) return showError(problem);
      const btn = form.querySelector('button[type=submit]'); btn.disabled = true;
      try { await api(endpoint, 'POST', data); location.href = 'dashboard.html'; }
      catch (err) { showError(err.message); btn.disabled = false; }
    });
  }

  if (page === 'login') {
    bindAuth('#login-form', '/api/login', (d) =>
      !emailOk(d.email) ? 'Enter a valid email address.' : !d.password ? 'Enter your password.' : '');
  }

  if (page === 'signup') {
    bindAuth('#signup-form', '/api/signup', (d) =>
      d.name.trim().length < 2 ? 'Enter your name (at least 2 characters).' :
      !emailOk(d.email) ? 'Enter a valid email address.' :
      d.password.length < 8 ? 'Password must be at least 8 characters.' :
      d.password !== d.confirm ? 'Passwords do not match.' : '');
  }

  if (page === 'home') adaptNav();

  if (page === 'dashboard') {
    const list = $('#notes');

    function render(notes) {
      list.replaceChildren();
      $('#meta').textContent = notes.length === 1 ? '1 note saved' : `${notes.length} notes saved`;
      if (!notes.length) {
        const d = document.createElement('div'); d.className = 'empty';
        d.textContent = 'No notes yet. Write your first one on the left.';
        list.append(d); return;
      }
      notes.forEach((n) => {
        const el = document.createElement('article'); el.className = 'note';
        const head = document.createElement('header');
        const h = document.createElement('h3'); h.textContent = n.title;
        const del = document.createElement('button');
        del.className = 'btn btn-danger'; del.type = 'button'; del.textContent = 'Delete';
        del.addEventListener('click', async () => {
          try { await api(`/api/notes/${n.id}`, 'DELETE'); load(); } catch (err) { showError(err.message); }
        });
        head.append(h, del);
        const t = document.createElement('time');
        t.textContent = new Date(n.created_at).toLocaleString();
        el.append(head, t);
        if (n.body) { const p = document.createElement('p'); p.textContent = n.body; el.append(p); }
        list.append(el);
      });
    }

    async function load() {
      try { render(await api('/api/notes')); }
      catch (err) { if (err.status === 401) location.href = 'login.html'; else showError(err.message); }
    }

    api('/api/me').then((u) => { $('#greeting').textContent = `Hi, ${u.name.split(' ')[0]}`; load(); })
      .catch(() => { location.href = 'login.html'; });

    $('#note-form').addEventListener('submit', async (e) => {
      e.preventDefault(); clearError();
      const title = $('#title').value.trim();
      if (!title) return showError('Give your note a title.');
      try { await api('/api/notes', 'POST', { title, body: $('#body').value }); e.target.reset(); load(); }
      catch (err) { showError(err.message); }
    });

    $('#logout').addEventListener('click', async () => {
      await api('/api/logout', 'POST').catch(() => {});
      location.href = 'login.html';
    });
  }
})();
