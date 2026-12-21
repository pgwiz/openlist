"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const api = async (path, options = {}) => {
  const res = await fetch(path, { headers: { "Content-Type": "application/json" }, ...options });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong. Please try again.");
  return data;
};

function Icon({ name, size = 20, className = "" }) {
  return <img className={`custom-icon ${className}`} src={`/icons/${name}.svg`} width={size} height={size} alt="" aria-hidden="true" />;
}

function BrandMark({ size = 24 }) {
  return <Icon name="logo" size={size} />;
}

// Illustrations by Icons8 (free 100px PNGs, attribution in the footer —
// see README). Served from the Icons8 CDN, never redistributed in this repo.
const ILLUSTRATIONS = {
  bell: "https://img.icons8.com/3d-fluency/100/bell.png",
  admin: "https://img.icons8.com/3d-fluency/100/administrator-male--v5.png",
  users: "https://img.icons8.com/3d-fluency/100/user-group-woman-woman--v9.png",
  shield: "https://img.icons8.com/3d-fluency/100/shield.png",
  checklist: "https://img.icons8.com/dusk/100/checklist.png",
  tasklist: "https://img.icons8.com/dusk/100/tasklist.png",
};
function Illustration({ name, size = 84, className = "" }) {
  return <img className={`illustration ${className}`} src={ILLUSTRATIONS[name] || ILLUSTRATIONS.bell}
    width={size} height={size} alt="" aria-hidden="true" loading="lazy" />;
}
function Icons8Credit() {
  return (
    <p className="icons8-credit">
      Illustrations by <a href="https://icons8.com" target="_blank" rel="noreferrer">Icons8</a>
    </p>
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
  const [view, setView] = useState("workspace"); // workspace | notifications | admin
  const [unread, setUnread] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [editing, setEditing] = useState(null); // item being edited
  const [renaming, setRenaming] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [guestView, setGuestView] = useState("landing");
  const [authMode, setAuthMode] = useState("login");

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

  const loadUnread = useCallback(() => {
    api("/api/notifications").then((d) => setUnread(d.unread)).catch(() => {});
  }, []);
  useEffect(() => { if (user) loadUnread(); }, [user, loadUnread]);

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

  if (!user && guestView === "landing") {
    return <LandingPage onAuth={(mode) => { setAuthMode(mode); setGuestView("auth"); }} />;
  }
  if (!user) {
    return <AuthScreen initialMode={authMode} onBack={() => setGuestView("landing")}
      onSignedIn={async (u) => { setUser(u); await loadLists(); }} />;
  }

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
            <Icon name="menu" size={20} />
          </button>
          <span className="brand-lockup"><BrandMark /><span className="brand-wordmark">Openlist</span></span>
        </div>
        <nav className="header-nav" aria-label="Primary">
          <button className={`nav-link ${view === "workspace" ? "active" : ""}`} onClick={() => setView("workspace")}>
            <Icon name="list-check" size={17} /> Workspace
          </button>
          <button className={`nav-link ${view === "notifications" ? "active" : ""}`} onClick={() => setView("notifications")}>
            <Illustration name="bell" size={20} /> Notifications
            {unread > 0 && <span className="nav-badge" aria-label={`${unread} unread`}>{unread}</span>}
          </button>
          {user.role === "admin" && (
            <button className={`nav-link ${view === "admin" ? "active" : ""}`} onClick={() => setView("admin")}>
              <Illustration name="admin" size={20} /> {user.isMainAdmin ? "Super Admin" : "Admin"}
            </button>
          )}
        </nav>
        <div className="user-menu-wrap">
          <button className="user-pill" onClick={() => setMenuOpen(!menuOpen)} aria-haspopup="true" aria-expanded={menuOpen}>
            <span className="user-avatar"><BrandMark size={16} /></span>
            <span className="user-meta">
              <span className="user-name">{user.name} {user.role === "admin" && <span className="role-tag">{user.isMainAdmin ? "Super Admin" : "Admin"}</span>}</span>
              <span className="user-email">{user.email}</span>
            </span>
            <Icon name="chevron-down" size={15} />
          </button>
          {menuOpen && (
            <div className="user-dropdown">
              <div className="dropdown-info"><strong>{user.name}</strong><span>{user.email}{user.isMainAdmin ? " · main admin" : ""}</span></div>
              <button className="dropdown-item danger" onClick={async () => { await api("/api/auth/logout", { method: "POST" }); setUser(null); setLists([]); setItems([]); setGuestView("landing"); }}>
                <Icon name="logout" size={17} /> Log out
              </button>
            </div>
          )}
        </div>
      </header>


      {view === "notifications" ? (
        <NotificationsView onUnread={setUnread} say={say} />
      ) : view === "admin" && user.role === "admin" ? (
        <SuperAdminView user={user} say={say} />
      ) : (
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
                    <Icon name="search" size={16} />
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

      )}
      <footer className="app-footer"><Icons8Credit /></footer>
      {confirmDelete && activeList && (
        <CustomPopup icon="trash" tone="danger" title={`Delete “${activeList.name}”?`} label="Delete list"
          onClose={() => setConfirmDelete(false)}
          actions={<>
            <button className="btn-secondary" onClick={() => setConfirmDelete(false)}>Keep list</button>
            <button className="btn-danger" onClick={async () => {
              await api(`/api/lists/${activeList.id}`, { method: "DELETE" });
              setConfirmDelete(false); setEditing(null);
              await loadLists(); say("List deleted");
            }}><Icon name="trash" size={16} /> Delete list</button>
          </>}>
          This permanently deletes the list and all {items.length} item{items.length === 1 ? "" : "s"} in it. This cannot be undone.
        </CustomPopup>
      )}
      {toast && (
        <div className="toast custom-toast" role="status">
          <span className="toast-icon"><Icon name="spark" size={19} /></span>
          <span>{toast}</span>
        </div>
      )}
    </main>
  );
}

function CustomPopup({ icon = "spark", tone = "info", title, label, children, actions, onClose }) {
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className={`modal-card custom-popup popup-${tone}`} role="dialog" aria-modal="true" aria-label={label || title}>
        <button type="button" className="popup-close" onClick={onClose} aria-label="Close popup" autoFocus>
          <Icon name="close" size={18} />
        </button>
        <div className="popup-icon-tile"><Icon name={icon} size={30} /></div>
        <div className="modal-title">{title}</div>
        <div className="modal-body">{children}</div>
        {actions && <div className="modal-actions">{actions}</div>}
      </section>
    </div>
  );
}


function NotificationsView({ onUnread, say }) {
  const [rows, setRows] = useState(null);
  const [filter, setFilter] = useState("all");
  const load = useCallback(async () => {
    const d = await api("/api/notifications");
    setRows(d.notifications); onUnread(d.unread);
  }, [onUnread]);
  useEffect(() => { load().catch((e) => { setRows([]); say(e.message); }); }, [load, say]);
  const visible = (rows || []).filter((n) => filter === "all" || !n.read);
  const act = async (fn, msg) => { try { await fn(); await load(); if (msg) say(msg); } catch (e) { say(e.message); } };
  return (
    <section className="tab-view">
      <div className="tab-hero">
        <Illustration name="bell" size={84} />
        <div>
          <p className="editorial-greeting">Your own quiet corner</p>
          <h1 className="list-title-hero">Notifications</h1>
          <p className="tab-sub">Due items, account changes and announcements — kept here, off your workspace.</p>
        </div>
      </div>
      <div className="utility-toolbar">
        <div className="toolbar-left">
          <span className="item-count-text">{rows ? `${rows.filter((n) => !n.read).length} unread` : "Loading…"}</span>
          <div className="filter-pills" role="group" aria-label="Filter notifications">
            {["all", "unread"].map((f) => (
              <button key={f} className={`filter-pill ${filter === f ? "active" : ""}`} onClick={() => setFilter(f)}>
                {f[0].toUpperCase() + f.slice(1)}
              </button>
            ))}
          </div>
        </div>
        <div className="toolbar-right">
          <button className="clear-done-btn" onClick={() => act(() => api("/api/notifications", { method: "PATCH", body: JSON.stringify({ all: true }) }), "All marked read")}>Mark all read</button>
          <button className="clear-done-btn" onClick={() => act(() => api("/api/notifications?id=read", { method: "DELETE" }), "Read notifications cleared")}>Clear read</button>
        </div>
      </div>
      {rows === null ? <p className="tab-sub">Loading notifications…</p>
        : visible.length === 0 ? (
          <div className="empty-state">
            <Illustration name="checklist" size={92} className="empty-illustration" />
            <div className="empty-title">All quiet</div>
            <p className="empty-copy">Nothing {filter === "unread" ? "unread" : "here yet"}. Due items and announcements will land in this tab.</p>
          </div>
        ) : (
          <div className="notice-list">
            {visible.map((n) => (
              <article key={n.id} className={`notice-card ${n.read ? "read" : "unread"}`}>
                <span className="notice-icon"><Illustration name={n.icon} size={44} /></span>
                <div className="notice-body">
                  <div className="notice-top"><strong>{n.title}</strong>
                    <time>{new Date(n.createdAt).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</time>
                  </div>
                  {n.body && <p>{n.body}</p>}
                  <span className="notice-kind">{n.type}</span>
                </div>
                <div className="notice-actions">
                  {!n.read && <button className="clear-done-btn" onClick={() => act(() => api("/api/notifications", { method: "PATCH", body: JSON.stringify({ id: n.id }) }))}>Mark read</button>}
                  <button className="icon-btn danger" aria-label="Delete notification"
                    onClick={() => act(() => api(`/api/notifications?id=${n.id}`, { method: "DELETE" }))}>
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
    </section>
  );
}

function SuperAdminView({ user, say }) {
  const [data, setData] = useState(null);
  const [q, setQ] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState("all");
  const [confirm, setConfirm] = useState(null); // {kind, user?}
  const load = useCallback(async (query = "") => {
    setData(await api(`/api/admin${query ? `?q=${encodeURIComponent(query)}` : ""}`));
  }, []);
  useEffect(() => { load().catch((e) => say(e.message)); }, [load, say]);
  const act = async (fn, msg) => {
    try { const r = await fn(); await load(q); say(typeof msg === "function" ? msg(r) : msg); }
    catch (e) { say(e.message); }
  };
  if (!data) return <section className="tab-view"><p className="tab-sub">Loading super admin…</p></section>;
  const st = data.stats;
  const cards = [
    ["users", "Users", st.users], ["checklist", "Lists", st.lists],
    ["tasklist", "Items", `${st.items} (${st.openItems} open)`],
    ["shield", "Admins / disabled", `${st.admins} / ${st.disabled}`],
    ["bell", "Notifications sent", st.notifications],
  ];
  return (
    <section className="tab-view">
      <div className="tab-hero">
        <Illustration name="admin" size={84} />
        <div>
          <p className="editorial-greeting">Operations, in their own place</p>
          <h1 className="list-title-hero">{user.isMainAdmin ? "Super Admin" : "Admin"}</h1>
          <p className="tab-sub">{data.canOperate
            ? "You are the main admin — every operation below is live and audit-logged."
            : "Read-only overview. Only the main admin can run operations."}</p>
        </div>
      </div>

      <div className="stat-grid">
        {cards.map(([icon, label, value]) => (
          <div className="stat-card" key={label}>
            <Illustration name={icon} size={52} />
            <strong>{value}</strong><span>{label}</span>
          </div>
        ))}
      </div>

      {data.canOperate && (
        <div className="ops-grid">
          <form className="ops-card" onSubmit={(e) => {
            e.preventDefault();
            act(() => api("/api/admin", { method: "POST", body: JSON.stringify({ action: "broadcast", title, body, audience }) }),
              (r) => `Announcement sent to ${r.sent} user(s)`);
            setTitle(""); setBody("");
          }}>
            <h2><Illustration name="bell" size={30} /> Send announcement</h2>
            <label className="field-label" htmlFor="bcTitle">Title</label>
            <input id="bcTitle" className="field-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="A short headline" maxLength={120} required />
            <label className="field-label" htmlFor="bcBody">Message</label>
            <textarea id="bcBody" className="drawer-textarea ops-textarea" value={body} onChange={(e) => setBody(e.target.value)} placeholder="What should everyone know?" maxLength={500} />
            <label className="field-label" htmlFor="bcAudience">Audience</label>
            <select id="bcAudience" className="field-input" value={audience} onChange={(e) => setAudience(e.target.value)}>
              <option value="all">All users</option>
              <option value="admins">Admins only</option>
            </select>
            <button type="submit" className="btn-primary">Send to Notifications tab</button>
          </form>

          <div className="ops-card">
            <h2><Illustration name="shield" size={30} /> Housekeeping</h2>
            <p className="tab-sub">Load-test accounts currently in the database: <strong>{st.loadtestUsers}</strong> (in this view).
              Cleaning removes those accounts with their lists, items and notifications. Real users are never touched.</p>
            <button className="btn-secondary ops-danger-btn" onClick={() => setConfirm({ kind: "cleanup" })}>
              <Icon name="trash" size={16} /> Clean up load-test accounts
            </button>
            <p className="tab-sub">Every operation here is written to the audit log below.</p>
          </div>
        </div>
      )}

      <div className="utility-toolbar">
        <span className="item-count-text">Users ({data.users.length})</span>
        <form className="toolbar-right" onSubmit={(e) => { e.preventDefault(); load(q).catch((err) => say(err.message)); }}>
          <span className="search-wrap">
            <Icon name="search" size={16} />
            <input className="search-input" placeholder="Search name or email" value={q}
              onChange={(e) => setQ(e.target.value)} aria-label="Search users" />
          </span>
          <button type="submit" className="clear-done-btn">Search</button>
        </form>
      </div>

      <div className="user-ops-list">
        {data.users.map((u) => (
          <article key={u.id} className={`user-ops-card ${u.disabled ? "disabled" : ""}`}>
            <Illustration name={u.isMainAdmin ? "admin" : "users"} size={46} />
            <div className="user-ops-body">
              <strong>{u.name} {u.isMainAdmin && <span className="role-tag">Super Admin</span>}
                {u.role === "admin" && !u.isMainAdmin && <span className="role-tag">Admin</span>}
                {u.disabled && <span className="role-tag role-tag-off">Disabled</span>}
                {u.isLoadtest && <span className="role-tag role-tag-test">Load test</span>}</strong>
              <span>{u.email}</span>
              <span>{u.lists} lists · {u.items} items · joined {new Date(u.createdAt).toLocaleDateString()}</span>
            </div>
            {data.canOperate && !u.isMainAdmin && (
              <div className="user-ops-actions">
                <button className="clear-done-btn" onClick={() => act(
                  () => api(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ role: u.role === "admin" ? "user" : "admin" }) }),
                  u.role === "admin" ? "Admin removed" : "Admin granted")}>
                  {u.role === "admin" ? "Remove admin" : "Make admin"}
                </button>
                <button className="clear-done-btn" onClick={() => act(
                  () => api(`/api/admin/users/${u.id}`, { method: "PATCH", body: JSON.stringify({ disabled: !u.disabled }) }),
                  u.disabled ? "Account enabled" : "Account disabled")}>
                  {u.disabled ? "Enable" : "Disable"}
                </button>
                <button className="clear-done-btn ops-danger-btn" onClick={() => setConfirm({ kind: "delete-user", user: u })}>Delete</button>
              </div>
            )}
          </article>
        ))}
        {data.users.length === 0 && <p className="tab-sub">No users match that search.</p>}
      </div>

      <h2 className="ops-heading">Audit log</h2>
      {data.audit.length === 0 ? <p className="tab-sub">No operations yet.</p> : (
        <div className="audit-list">
          {data.audit.map((a) => (
            <div className="audit-row" key={a.id}>
              <strong>{a.action}</strong><span>{a.detail}</span>
              <time>{a.actorEmail} · {new Date(a.createdAt).toLocaleString()}</time>
            </div>
          ))}
        </div>
      )}

      {confirm && (
        <CustomPopup icon="trash" tone="danger" label="Confirm operation"
          title={confirm.kind === "cleanup" ? "Clean up load-test accounts?" : `Delete ${confirm.user.email}?`}
          onClose={() => setConfirm(null)}
          actions={<>
            <button className="btn-secondary" onClick={() => setConfirm(null)}>Cancel</button>
            <button className="btn-danger" onClick={async () => {
              const c = confirm; setConfirm(null);
              if (c.kind === "cleanup")
                await act(() => api("/api/admin", { method: "POST", body: JSON.stringify({ action: "cleanup-loadtest" }) }),
                  (r) => `${r.deleted} load-test account(s) removed`);
              else
                await act(() => api(`/api/admin/users/${c.user.id}`, { method: "DELETE" }), "User deleted");
            }}><Icon name="trash" size={16} /> Yes, do it</button>
          </>}>
          {confirm.kind === "cleanup"
            ? "This permanently removes every loadtest-…@openlist.test account with its lists and items."
            : "This permanently deletes the account with all its lists, items and notifications. This cannot be undone."}
        </CustomPopup>
      )}
    </section>
  );
}

function LandingPage({ onAuth }) {
  const features = [
    ["list-check", "Lists that stay clear", "Create a list for work, home or the week ahead. Open counts sit beside every list, so nothing hides."],
    ["calendar-due", "Due dates, gently flagged", "Add a date when it matters. Overdue items are marked plainly, without turning your day red."],
    ["shield-lock", "Private by account", "Your lists are stored on the server and scoped to you. Another account cannot read or change them."],
    ["sync-devices", "Same lists, every device", "Sign in on your phone or computer and pick up exactly where you left off."],
    ["search", "Find it in seconds", "Search inside a list and switch between All, Open and Done without losing your place."],
    ["progress", "See the day move", "A quiet completion meter rewards each tick, then done items sink out of the way."],
  ];
  return (
    <main className="landing">
      <header className="landing-header">
        <a className="brand-lockup" href="#top" aria-label="Openlist home"><BrandMark size={27} /><span className="brand-wordmark">Openlist</span></a>
        <nav className="landing-nav" aria-label="Landing">
          <a href="#features">Features</a><a href="#how">How it works</a><a href="#privacy">Privacy</a>
        </nav>
        <div className="landing-actions">
          <button className="btn-secondary" onClick={() => onAuth("login")}>Log in</button>
          <button className="btn-primary" onClick={() => onAuth("signup")}>Create account <Icon name="arrow-white" size={16} /></button>
        </div>
      </header>

      <section className="landing-hero" id="top">
        <div className="landing-copy">
          <p className="landing-eyebrow"><Icon name="spark" size={17} /> A calmer to-do list</p>
          <h1>Your lists, <span>kept calm.</span></h1>
          <p className="landing-lede">Openlist is a simple, private place for the things you need to remember — clear on your phone, clear on your computer, and ready the moment you sign in.</p>
          <div className="landing-cta">
            <button className="btn-primary landing-cta-main" onClick={() => onAuth("signup")}>Start your first list <Icon name="arrow-white" size={18} /></button>
            <button className="btn-secondary landing-cta-main" onClick={() => onAuth("login")}>I already have an account</button>
          </div>
          <ul className="landing-points">
            <li><Icon name="check-dark" size={16} /> No instructions needed</li>
            <li><Icon name="private-eye" size={18} /> Only you see your lists</li>
            <li><Icon name="sync-devices" size={18} /> Saved on the server</li>
          </ul>
        </div>

        <div className="preview-stage">
        <div className="landing-preview" aria-label="Preview of an Openlist workspace">
          <div className="preview-top"><span><BrandMark size={20} /> Openlist</span><span className="preview-pill">Preview</span></div>
          <div className="preview-body">
            <aside className="preview-lists">
              <strong>My Lists</strong>
              <span className="active"><Icon name="list-check" size={17} /> Launch readiness <b>3</b></span>
              <span><Icon name="calendar-due" size={17} /> This week <b>5</b></span>
              <span><Icon name="spark" size={17} /> Ideas <b>2</b></span>
            </aside>
            <div className="preview-stream">
              <p className="preview-greeting">Hi, there</p>
              <h2>Focus on <span>“Launch readiness”</span></h2>
              <div className="preview-progress"><span>List completion</span><i><em /></i><b>40%</b></div>
              <div className="preview-add"><Icon name="plus" size={18} /> Add an item and press Enter…</div>
              <div className="preview-task"><i /> Confirm the venue for Saturday <span>Due Fri</span></div>
              <div className="preview-task"><i /> Send the final checklist</div>
              <div className="preview-task done"><i><Icon name="check" size={11} /></i> Book the photographer</div>
            </div>
          </div>
        </div>
        {/* Hero breakout: the illustration intentionally overlaps the
            preview's corner and the hero's bottom edge. */}
        <img className="hero-breakout" src="/illustrations/hero-breakout.svg" alt="" aria-hidden="true" />
        </div>
      </section>

      <section className="landing-section" id="features">
        <p className="landing-eyebrow">Everything the brief asks for</p>
        <h2>Small on purpose. <span>Complete where it counts.</span></h2>
        <div className="feature-grid">
          {features.map(([icon, title, copy]) => (
            <article className="feature-card" key={title}>
              <span className="feature-icon"><Icon name={icon} size={28} /></span>
              <h3>{title}</h3><p>{copy}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section landing-how" id="how">
        <div>
          <p className="landing-eyebrow">How it works</p>
          <h2>From empty page to <span>first tick.</span></h2>
        </div>
        <ol className="how-steps">
          <li><b>1</b><div><h3>Create your account</h3><p>Email and password. Your session stays signed in until you log out.</p></div></li>
          <li><b>2</b><div><h3>Name a list</h3><p>Shopping, work, the week ahead — rename or delete it whenever plans change.</p></div></li>
          <li><b>3</b><div><h3>Add, tick, breathe</h3><p>Add items, edit them, mark them done, and watch the open count fall.</p></div></li>
        </ol>
      </section>

      <section className="landing-privacy" id="privacy">
        <span className="feature-icon illustration-tile"><Illustration name="shield" size={64} /></span>
        <div>
          <h2>Private means private.</h2>
          <p>Passwords are hashed, traffic is HTTPS, and every list and item is checked against your account on the server — editing a URL cannot open someone else’s list.</p>
        </div>
        <button className="btn-primary landing-cta-main" onClick={() => onAuth("signup")}>Create my account</button>
      </section>

      <footer className="landing-footer">
        <span className="brand-lockup"><BrandMark size={22} /><span className="brand-wordmark">Openlist</span></span>
        <p>Your lists, kept calm — on every device.</p>
        <Icons8Credit />
        <button className="landing-footer-link" onClick={() => onAuth("login")}>Log in</button>
      </footer>
    </main>
  );
}

function AuthScreen({ onSignedIn, initialMode = "login", onBack }) {
  const [mode, setMode] = useState(initialMode);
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
        {onBack && <button type="button" className="auth-back" onClick={onBack}>← Back to Openlist</button>}
        <div className="auth-icon-tile"><BrandMark size={26} /></div>
        <h1 className="auth-title">Welcome to Openlist</h1>
        <p className="auth-subtitle">{mode === "login" ? "Sign in to access your private lists across every device." : "Create an account — your lists stay private and follow you anywhere."}</p>
        <div className="auth-tabs">
          <button type="button" className={`auth-tab ${mode === "login" ? "active" : ""}`} onClick={() => { setMode("login"); setError(""); }}>Log in</button>
          <button type="button" className={`auth-tab ${mode === "signup" ? "active" : ""}`} onClick={() => { setMode("signup"); setError(""); }}>Create account</button>
        </div>
        {error && <div className="inline-alert" role="alert"><Icon name="warning" size={19} /><span>{error}</span></div>}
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
          <Icon name="arrow-right" size={20} />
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
        {item.done && <Icon name="check" size={13} className="check-icon" />}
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
          <Icon name="edit-pencil" size={16} />
        </button>
        <button className="icon-btn danger" onClick={onDelete} aria-label={`Delete “${item.text}”`}>
          <Icon name="trash" size={16} />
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
      <div className="drawer-top"><button className="icon-btn" onClick={onClose} aria-label="Close editor"><Icon name="close" size={18} /></button></div>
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
      <div className="drawer-top"><button className="icon-btn" onClick={onClose} aria-label="Close rename"><Icon name="close" size={18} /></button></div>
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
  return <Illustration name="checklist" size={92} className="empty-illustration" />;
}
