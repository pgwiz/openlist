"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const api = async (path, options = {}) => {
  const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
};

function BrandMark({ size = 24 }) {
  const dots = [[16,5.5,2.3],[23.4,8.6,1.9],[26.5,16,2.2],[23.4,23.4,1.8],[16,26.5,2.3],[8.6,23.4,1.9],[5.5,16,2.1],[8.6,8.6,1.8]];
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      {dots.map(([cx, cy, r], i) => <circle key={i} cx={cx} cy={cy} r={r} fill="#3B1E7A" />)}
    </svg>
  );
}

export default function Home() {
  const [user, setUser] = useState(undefined); // undefined = loading
  const [lists, setLists] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [items, setItems] = useState([]);
  const [filter, setFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [toast, setToast] = useState("");
  const [admin, setAdmin] = useState(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(null); // item being edited
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const activeList = lists.find((l) => l.id === activeId) || null;
  const say = (msg) => { setToast(msg); setTimeout(() => setToast(""), 2600); };

  const loadLists = useCallback(async (keepId) => {
    const { lists: fresh } = await api("/api/lists");
    setLists(fresh);
    setActiveId((prev) => {
      const wanted = keepId || prev;
      return fresh.some((l) => l.id === wanted) ? wanted : fresh[0]?.id || null;
    });
    return fresh;
  }, []);

  const loadItems = useCallback(async (listId) => {
    if (!listId) { setItems([]); return; }
    const { items: fresh } = await api(`/api/items?listId=${listId}`);
    setItems(fresh);
  }, []);

  useEffect(() => {
    api("/api/auth/me")
      .then(async ({ user }) => { setUser(user); await loadLists(); })
      .catch(() => setUser(null));
  }, [loadLists]);

  useEffect(() => { if (user && activeId) loadItems(activeId).catch((e) => say(e.message)); }, [user, activeId, loadItems]);

  useEffect(() => {
    if (user?.role === "admin") api("/api/admin").then(setAdmin).catch(() => {});
  }, [user]);

  const refresh = async () => { await loadLists(activeId); await loadItems(activeId); };

  if (user === undefined) {
    return (
      <main className="app-frame"><section className="auth-shell">
        <div className="auth-card loading-card">
          <div className="auth-icon-tile"><BrandMark size={26} /></div>
          <h2 className="auth-title">Preparing your workspace</h2>
          <p className="auth-subtitle">Syncing your private lists securely…</p>
          <div className="spinner-ring" />
        </div>
      </section></main>
    );
  }

  if (!user) return <AuthScreen onSignedIn={async (u) => { setUser(u); await loadLists(); }} />;

  const openItems = items.filter((i) => !i.done);
  const doneItems = items.filter((i) => i.done);
  const pct = items.length ? Math.round((doneItems.length / items.length) * 100) : 0;
  const visible = items.filter((i) =>
    (filter === "all" || (filter === "open" ? !i.done : i.done)) &&
    i.text.toLowerCase().includes(search.toLowerCase()));
  const firstName = (user.name || user.email).split(" ")[0];

  return (
    <main className="app-frame">
      <header className="app-header">
        <div className="header-left">
          <button className="icon-btn mobile-menu-btn" onClick={() => setSidebarOpen(!sidebarOpen)} aria-label="Toggle lists menu">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
          </button>
          <span className="brand-lockup"><BrandMark /><span className="brand-wordmark">Openlist</span></span>
        </div>
        <nav className="header-nav" aria-label="Primary">
          <button className="nav-link active">Workspace</button>
        </nav>
        <div className="user-menu-wrap">
          <button className="user-pill" onClick={() => setMenuOpen(!menuOpen)} aria-haspopup="true" aria-expanded={menuOpen}>
            <span className="user-avatar"><BrandMark size={16} /></span>
            <span className="user-meta">
              <span className="user-name">{user.name} {user.role === "admin" && <span className="role-tag">Admin</span>}</span>
              <span className="user-email">{user.email}</span>
            </span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#8E92A4" strokeWidth="2"><polyline points="6 9 12 15 18 9"/></svg>
          </button>
          {menuOpen && (
            <div className="user-dropdown">
              <div className="dropdown-info"><strong>{user.name}</strong><span>{user.email}{user.isMainAdmin ? " · main admin" : ""}</span></div>
              <button className="dropdown-item danger" onClick={async () => { await api("/api/auth/logout", { method: "POST" }); setUser(null); setLists([]); setItems([]); }}>
                Log out
              </button>
            </div>
          )}
        </div>
      </header>

      {user.role === "admin" && admin && (
        <div className="admin-strip" role="status">
          <strong>Admin overview</strong> — {admin.stats.users} users · {admin.stats.lists} lists · {admin.stats.items} items ({admin.stats.openItems} open)
          {admin.recentUsers?.length > 0 && <> · newest: {admin.recentUsers.slice(0, 3).map((u) => u.email).join(", ")}</>}
        </div>
      )}

      <div className={`workspace-grid ${editing || renaming ? "drawer-open" : ""}`}>
        <aside className={`sidebar ${sidebarOpen ? "mobile-open" : ""}`}>
          <div className="sidebar-heading">My Lists</div>
          <div className="sidebar-section-label"><span>Private Workspace</span><span>{lists.reduce((n, l) => n + l.openCount, 0)} open</span></div>
          <div className="list-nav">
            {lists.map((list) => (
              <button key={list.id} className={`list-nav-item ${list.id === activeId ? "active" : ""}`}
                onClick={() => { setActiveId(list.id); setSidebarOpen(false); setEditing(null); }}>
                <span className="list-nav-left"><span className="list-nav-name">{list.name}</span></span>
                <span className="open-count-badge" aria-label={`${list.openCount} open items`}>{list.openCount}</span>
              </button>
            ))}
            {lists.length === 0 && <p style={{ padding: "0 10px", fontSize: 13, color: "var(--ink-muted)" }}>No lists yet — create your first one below.</p>}
          </div>
          <NewListBox onCreated={async (list) => { await loadLists(list.id); say("List created"); }} />
        </aside>

        <section className="main-stream">
          <div className="editorial-greeting">Hi, {firstName}</div>
          {activeList ? (
            <>
              <div className="list-header-row">
                <h1 className="list-title-hero">Focus on <span className="list-title-accent">“{activeList.name}”</span></h1>
                <div className="list-header-actions">
                  <button className="btn-secondary" style={{ padding: "7px 12px", fontSize: 12.5 }} onClick={() => { setRenaming(true); setEditing(null); }}>Rename</button>
                  <button className="btn-secondary" style={{ padding: "7px 12px", fontSize: 12.5, color: "var(--danger-ink)" }} onClick={() => setConfirmDelete(true)}>Delete list</button>
                </div>
              </div>

              <div className="telemetry-card">
                <span className="telemetry-label">List completion</span>
                <div className="progress-track"><div className="progress-fill" style={{ width: `${pct}%` }} /></div>
                <span className="progress-pct-pill">{pct}%</span>
              </div>

              <QuickAdd listId={activeList.id} onAdded={async () => { await refresh(); }} onError={say} />

              <div className="utility-toolbar">
                <div className="toolbar-left">
                  <span className="item-count-text">{openItems.length} open item{openItems.length === 1 ? "" : "s"}</span>
                  <div className="filter-pills" role="group" aria-label="Filter items">
                    {["all", "open", "done"].map((f) => (
                      <button key={f} className={`filter-pill ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>
                        {f[0].toUpperCase() + f.slice(1)}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="toolbar-right">
                  <span className="search-wrap">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><line x1="21" y1="21" x2="16.5" y2="16.5"/></svg>
                    <input className="search-input" placeholder="Search items" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search items" />
                  </span>
                  {doneItems.length > 0 && (
                    <button className="clear-done-btn" onClick={async () => { await api(`/api/items?listId=${activeList.id}`, { method: "DELETE" }); await refresh(); say("Completed items cleared"); }}>
                      Clear completed
                    </button>
                  )}
                </div>
              </div>

              {visible.length === 0 ? (
                <div className="empty-state">
                  <EmptyArt />
                  <div className="empty-title">{items.length ? "Nothing matches" : "A clear page"}</div>
                  <p className="empty-copy">{items.length ? "Try a different filter or search." : "Add your first item in the box above — it will be here on every device you sign in on."}</p>
                </div>
              ) : (
                <div className="task-list">
                  {visible.filter((i) => !i.done).map((item) => (
                    <TaskRow key={item.id} item={item} selected={editing?.id === item.id}
                      onToggle={async () => { await api(`/api/items/${item.id}`, { method: "PATCH", body: JSON.stringify({ done: !item.done }) }); await refresh(); }}
                      onEdit={() => { setEditing(item); setRenaming(false); }}
                      onDelete={async () => { await api(`/api/items/${item.id}`, { method: "DELETE" }); await refresh(); say("Item deleted"); }} />
                  ))}
                  {visible.some((i) => i.done) && <div className="done-divider">Done</div>}
                  {visible.filter((i) => i.done).map((item) => (
                    <TaskRow key={item.id} item={item} selected={editing?.id === item.id}
                      onToggle={async () => { await api(`/api/items/${item.id}`, { method: "PATCH", body: JSON.stringify({ done: !item.done }) }); await refresh(); }}
                      onEdit={() => { setEditing(item); setRenaming(false); }}
                      onDelete={async () => { await api(`/api/items/${item.id}`, { method: "DELETE" }); await refresh(); say("Item deleted"); }} />
                  ))}
                </div>
              )}
            </>
          ) : (
            <div className="empty-state">
              <EmptyArt />
              <div className="empty-title">Start with a list</div>
              <p className="empty-copy">Create a list on the left — shopping, work, the week ahead — and add items as they come to mind.</p>
            </div>
          )}
        </section>

        {(editing || renaming) && (
          <aside className="edit-drawer">
            {editing ? (
              <EditItem item={editing} onClose={() => setEditing(null)}
                onSave={async (patch) => { await api(`/api/items/${editing.id}`, { method: "PATCH", body: JSON.stringify(patch) }); setEditing(null); await refresh(); say("Item saved"); }} />
            ) : (
              <RenameList list={activeList} onClose={() => setRenaming(false)}
                onSave={async (name) => { await api(`/api/lists/${activeList.id}`, { method: "PATCH", body: JSON.stringify({ name }) }); setRenaming(false); await loadLists(activeList.id); say("List renamed"); }} />
            )}
          </aside>
        )}
      </div>

      {confirmDelete && activeList && (
        <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Delete list">
          <div className="modal-card">
            <div className="modal-title">Delete “{activeList.name}”?</div>
            <p className="modal-body">This permanently deletes the list and all {items.length} item{items.length === 1 ? "" : "s"} in it. This cannot be undone.</p>
            <div className="modal-actions">
              <button className="btn-secondary" onClick={() => setConfirmDelete(false)}>Keep list</button>
              <button className="btn-danger" onClick={async () => {
                await api(`/api/lists/${activeList.id}`, { method: "DELETE" });
                setConfirmDelete(false); setEditing(null);
                await loadLists(); say("List deleted");
              }}>Delete list</button>
            </div>
          </div>
        </div>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}

function AuthScreen({ onSignedIn }) {
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError("");
    if (!email.trim() || !password) { setError("Email and password are required."); return; }
    setBusy(true);
    try {
      const { user } = await api(`/api/auth/${mode === "login" ? "login" : "signup"}`, {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      await onSignedIn(user);
    } catch (err) {
      setError(err.message);
    } finally { setBusy(false); }
  };

  return (
    <main className="app-frame"><section className="auth-shell">
      <div className="auth-card">
        <div className="auth-icon-tile"><BrandMark size={26} /></div>
        <h1 className="auth-title">Welcome to Openlist</h1>
        <p className="auth-subtitle">{mode === "login" ? "Sign in to access your private lists across every device." : "Create an account — your lists stay private and follow you anywhere."}</p>
        <div className="auth-tabs">
          <button type="button" className={`auth-tab ${mode === "login" ? "active" : ""}`} onClick={() => { setMode("login"); setError(""); }}>Log in</button>
          <button type="button" className={`auth-tab ${mode === "signup" ? "active" : ""}`} onClick={() => { setMode("signup"); setError(""); }}>Create account</button>
        </div>
        {error && <div className="inline-alert" role="alert"><span>{error}</span></div>}
        <form className="auth-form" onSubmit={submit} noValidate>
          {mode === "signup" && (
            <div className="field-group">
              <label className="field-label" htmlFor="authName">Full name</label>
              <input className="field-input" id="authName" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" autoComplete="name" />
            </div>
          )}
          <div className="field-group">
            <label className="field-label" htmlFor="authEmail">Email address</label>
            <input className="field-input" id="authEmail" type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@organization.org" autoComplete="email" />
          </div>
          <div className="field-group">
            <label className="field-label" htmlFor="authPassword">Password</label>
            <input className="field-input" id="authPassword" type="password" value={password} onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === "signup" ? "At least 8 characters" : "Enter your password"}
              autoComplete={mode === "signup" ? "new-password" : "current-password"} />
          </div>
          <button type="submit" className="btn-primary auth-submit" disabled={busy}>
            {busy ? "Please wait…" : mode === "login" ? "Log in to workspace" : "Create my account"}
          </button>
        </form>
      </div>
    </section></main>
  );
}

function NewListBox({ onCreated }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const inputRef = useRef(null);
  useEffect(() => { if (open) inputRef.current?.focus(); }, [open ]);
  if (!open) return (
    <div className="new-list-box">
      <button className="new-list-trigger" onClick={() => setOpen(true)}>+ New list</button>
    </div>
  );
  return (
    <div className="new-list-box">
      <form className="inline-new-list-form" onSubmit={async (e) => {
        e.preventDefault();
        if (!name.trim()) return;
        const { list } = await api("/api/lists", { method: "POST", body: JSON.stringify({ name }) });
        setName(""); setOpen(false); onCreated(list);
      }}>
        <input ref={inputRef} className="field-input" value={name} onChange={(e) => setName(e.target.value)}
          placeholder="List name…" maxLength={48} style={{ height: 36, fontSize: 13 }} aria-label="New list name" />
        <div className="inline-new-list-actions">
          <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
          <button type="submit" className="btn-primary">Create</button>
        </div>
      </form>
    </div>
  );
}

function QuickAdd({ listId, onAdded, onError }) {
  const [text, setText] = useState("");
  const [dueDate, setDueDate] = useState("");
  const submit = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      await api("/api/items", { method: "POST", body: JSON.stringify({ listId, text, dueDate: dueDate || null }) });
      setText(""); setDueDate(""); await onAdded();
    } catch (err) { onError(err.message); }
  };
  return (
    <form className="quick-add-card" onSubmit={submit}>
      <div className="quick-add-top">
        <input className="quick-add-input" value={text} onChange={(e) => setText(e.target.value)}
          placeholder="Add an item and press Enter…" aria-label="New item" maxLength={500} />
        <button type="submit" className="send-arrow-btn" aria-label="Add item">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><line x1="4" y1="12" x2="20" y2="12"/><polyline points="13 5 20 12 13 19"/></svg>
        </button>
      </div>
      <div className="quick-add-footer">
        <span className="quick-add-meta">
          <label style={{ fontSize: 11.5, color: "var(--ink-muted)" }}>Due
            <input type="date" className="meta-pill-input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} aria-label="Due date (optional)" style={{ marginLeft: 6 }} />
          </label>
        </span>
        <span className="quick-add-hint">Saved on the server — same lists on any device</span>
      </div>
    </form>
  );
}

function TaskRow({ item, selected, onToggle, onEdit, onDelete }) {
  const overdue = item.dueDate && !item.done && new Date(item.dueDate) < new Date(new Date().toDateString());
  return (
    <div className={`task-row ${item.done ? "done" : ""} ${selected ? "selected" : ""}`}>
      <button className={`task-checkbox ${item.done ? "checked" : ""}`} onClick={onToggle}
        aria-label={item.done ? `Mark “${item.text}” as not done` : `Mark “${item.text}” as done`} aria-pressed={item.done}>
        {item.done && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><polyline points="4 12.5 9.5 18 20 6"/></svg>}
      </button>
      <div className="task-body">
        {item.dueDate && (
          <div className="task-meta-line">
            <span className={`due-tag ${overdue ? "overdue" : ""}`}>{overdue ? "Overdue · " : "Due "}{item.dueDate}</span>
          </div>
        )}
        <div className="task-text" onClick={onEdit}>{item.text}</div>
      </div>
      <div className="task-actions">
        <button className="icon-btn" onClick={onEdit} aria-label={`Edit “${item.text}”`}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
        </button>
        <button className="icon-btn danger" onClick={onDelete} aria-label={`Delete “${item.text}”`}>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/></svg>
        </button>
      </div>
    </div>
  );
}

function EditItem({ item, onClose, onSave }) {
  const [text, setText] = useState(item.text);
  const [dueDate, setDueDate] = useState(item.dueDate || "");
  useEffect(() => { setText(item.text); setDueDate(item.dueDate || ""); }, [item]);
  return (
    <>
      <div className="drawer-top"><button className="icon-btn" onClick={onClose} aria-label="Close editor">✕</button></div>
      <div className="drawer-header"><div className="drawer-title">Edit task</div></div>
      <form className="drawer-form" onSubmit={(e) => { e.preventDefault(); if (text.trim()) onSave({ text, dueDate: dueDate || null }); }}>
        <label className="field-label" htmlFor="editText">Task</label>
        <textarea id="editText" className="drawer-textarea" value={text} onChange={(e) => setText(e.target.value)} maxLength={500} />
        <label className="field-label" htmlFor="editDue">Due date (optional)</label>
        <input id="editDue" type="date" className="field-input" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
        <div className="drawer-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary">Save</button>
        </div>
      </form>
    </>
  );
}

function RenameList({ list, onClose, onSave }) {
  const [name, setName] = useState(list?.name || "");
  if (!list) return null;
  return (
    <>
      <div className="drawer-top"><button className="icon-btn" onClick={onClose} aria-label="Close rename">✕</button></div>
      <div className="drawer-header"><div className="drawer-title">Rename list</div></div>
      <form className="drawer-form" onSubmit={(e) => { e.preventDefault(); if (name.trim()) onSave(name); }}>
        <label className="field-label" htmlFor="renameInput">List name</label>
        <input id="renameInput" className="field-input" value={name} onChange={(e) => setName(e.target.value)} maxLength={48} autoFocus />
        <div className="drawer-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>Cancel</button>
          <button type="submit" className="btn-primary">Save</button>
        </div>
      </form>
    </>
  );
}

function EmptyArt() {
  return (
    <svg width="144" height="106" viewBox="0 0 160 118" fill="none" aria-hidden="true">
      <path d="M36 74L72 54L108 74L72 94L36 74Z" fill="#F8F7FC" stroke="#9A9DB0" strokeWidth="1.2"/>
      <path d="M48 56L84 36L120 56L84 76L48 56Z" fill="#FFFFFF" stroke="#8C8FA3" strokeWidth="1.2"/>
      <circle cx="118" cy="70" r="16" fill="#FFFFFF" stroke="#7E8196" strokeWidth="1.2"/>
      <path d="M112 70L116.5 74.5L125 66" stroke="#3B1E7A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"/>
      <path d="M32 30L34 25L36 30L41 32L36 34L34 39L32 34L27 32L32 30Z" fill="#3B1E7A"/>
    </svg>
  );
}
