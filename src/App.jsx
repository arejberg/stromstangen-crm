import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "./supabaseClient.js";

const ASSET_CLASSES = {
  "Public Equities": ["Equity Direct", "Equity Funds"],
  "PE Funds": ["Buyout", "Growth", "VC"],
  "PE Direct": ["PE Active", "PE Passive"],
  "Real Estate": ["RE Direct", "RE Funds"],
  "Fixed Income": ["HY Funds", "IG Funds", "Private Credit", "Direct", "Funds"],
  "Cash": ["Cash"],
  "Other": ["Hedge Funds", "Commodities", "Other"],
};

const FUND_STATUSES = ["Received pitch", "Meeting held", "Under review", "Indicated", "Committed", "Passed"];
const CASE_STATUSES = ["Received pitch", "Meeting held", "Under review", "Indicated", "Invested", "Passed", "Passed, monitor"];
const MEETING_TYPES = ["Møte", "Call", "Email", "Konferanse"];
const GEOGRAPHIES = ["Norge", "Norden", "Europa", "USA", "Asia", "Globalt", "Annet"];
const CURRENCIES = ["NOK", "SEK", "EUR", "USD", "DKK"];
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

const C = {
  teal: "#4a7c72", tealLight: "#6b9b91", tealMuted: "#8bb5ad", tealSubtle: "#c5ddd8",
  bg: "#f5f7f6", card: "#ffffff", border: "#e0e8e5", borderLight: "#edf2f0",
  text: "#1a2e28", textMuted: "#5a7069", textLight: "#8a9e97",
  sidebar: "#1a2e28", sidebarActive: "#34524a", danger: "#c0392b",
};

const STATUS_COLORS = {
  "Received pitch": "#7a8e87",
  "Meeting held": "#4a7c72",
  "Under review": "#d4a03c",
  "Indicated": "#3a8f9f",
  "Committed": "#2d8a5e", "Invested": "#2d8a5e",
  "Passed": "#c0392b",
  "Passed, monitor": "#cc6a2e",
};

// ── Snake_case <-> camelCase conversion ──
const toCamel = (s) => s.replace(/_([a-z])/g, (_, c) => c.toUpperCase());
const toSnake = (s) => s.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);
const objToCamel = (obj) => { const o = {}; for (const k in obj) o[toCamel(k)] = obj[k]; return o; };
const objToSnake = (obj) => { const o = {}; for (const k in obj) o[toSnake(k)] = obj[k]; return o; };

const inS = (extra) => ({ padding: "8px 12px", background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 13, fontFamily: "'DM Sans', sans-serif", outline: "none", boxSizing: "border-box", width: "100%", ...extra });
const selS = (extra) => ({ padding: "8px 12px", background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, color: C.text, fontSize: 13, outline: "none", width: "100%", boxSizing: "border-box", fontFamily: "'DM Sans', sans-serif", ...extra });

// ── Supabase data layer ──
async function loadAllData() {
  const [f, c, co, m] = await Promise.all([
    supabase.from("funds").select("*"),
    supabase.from("cases").select("*"),
    supabase.from("contacts").select("*"),
    supabase.from("meetings").select("*"),
  ]);
  return {
    funds: (f.data || []).map(objToCamel),
    cases: (c.data || []).map(objToCamel),
    contacts: (co.data || []).map(objToCamel),
    meetings: (m.data || []).map(objToCamel),
  };
}

async function loadDocuments(linkedType, linkedId) {
  const { data } = await supabase.from("documents").select("*").eq("linked_type", linkedType).eq("linked_id", linkedId).order("uploaded_at", { ascending: false });
  return (data || []).map(objToCamel);
}

async function uploadFile(file, linkedType, linkedId) {
  const ext = file.name.split(".").pop();
  const path = `${linkedType}/${linkedId}/${Date.now()}_${file.name}`;
  const { error: uploadErr } = await supabase.storage.from("documents").upload(path, file);
  if (uploadErr) { console.error("Upload error:", uploadErr); return null; }
  const doc = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), fileName: file.name, fileSize: file.size, storagePath: path, linkedType, linkedId, uploadedAt: new Date().toISOString() };
  const { error: insertErr } = await supabase.from("documents").insert(objToSnake(doc));
  if (insertErr) { console.error("Doc insert error:", insertErr); return null; }
  return doc;
}

async function deleteFile(doc) {
  await supabase.storage.from("documents").remove([doc.storagePath]);
  await supabase.from("documents").delete().eq("id", doc.id);
}

async function getFileUrl(storagePath) {
  const { data } = await supabase.storage.from("documents").createSignedUrl(storagePath, 3600);
  return data?.signedUrl || null;
}

async function dbInsert(table, item) {
  const snake = objToSnake(item);
  const { error } = await supabase.from(table).insert(snake);
  if (error) console.error("Insert error:", error);
}

async function dbUpdate(table, id, updates) {
  const snake = objToSnake(updates);
  const { error } = await supabase.from(table).update(snake).eq("id", id);
  if (error) console.error("Update error:", error);
}

async function dbDelete(table, id) {
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) console.error("Delete error:", error);
}

// ── Login Screen ──
function LoginScreen({ onLogin }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) { setError("Feil epost eller passord"); setLoading(false); }
    else onLogin();
  };

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", fontFamily: "'DM Sans', sans-serif", background: C.bg }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: "40px", width: 380 }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ fontSize: 22, fontWeight: 700, color: C.teal, marginBottom: 4 }}>Strømstangen</div>
          <div style={{ fontSize: 13, color: C.textMuted }}>Investment Tracker</div>
        </div>
        <form onSubmit={handleLogin} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Epost</div>
            <input type="email" value={email} onChange={e => setEmail(e.target.value)} style={inS({})} placeholder="din@epost.no" required />
          </div>
          <div>
            <div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Passord</div>
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} style={inS({})} placeholder="••••••••" required />
          </div>
          {error && <div style={{ color: C.danger, fontSize: 13, textAlign: "center" }}>{error}</div>}
          <button type="submit" disabled={loading} style={{ padding: "10px 16px", borderRadius: 8, border: "none", background: C.teal, color: "#fff", fontSize: 14, fontWeight: 600, cursor: loading ? "wait" : "pointer", fontFamily: "inherit", marginTop: 4, opacity: loading ? 0.7 : 1 }}>
            {loading ? "Logger inn..." : "Logg inn"}
          </button>
        </form>
      </div>
    </div>
  );
}

// ── Main App ──
export default function App() {
  const [session, setSession] = useState(undefined); // undefined = loading, null = logged out
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState("dashboard");
  const [detail, setDetail] = useState(null);
  const [modal, setModal] = useState(null);
  const [search, setSearch] = useState("");

  // Check auth state on mount
  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => setSession(session));
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => setSession(session));
    return () => subscription.unsubscribe();
  }, []);

  // Load data when authenticated
  useEffect(() => {
    if (session) {
      loadAllData().then(d => { setData(d); setLoading(false); });
    }
  }, [session]);

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setData(null);
    setLoading(true);
  };

  // Optimistic update + persist to Supabase
  const updateItem = (type, id, updates) => {
    setData(p => ({ ...p, [type]: p[type].map(i => i.id === id ? { ...i, ...updates } : i) }));
    dbUpdate(type, id, updates);
  };

  const deleteItem = (type, id) => {
    setData(p => ({ ...p, [type]: p[type].filter(i => i.id !== id) }));
    dbDelete(type, id);
  };

  const batchAdd = (items) => {
    setData(p => {
      let n = { ...p };
      for (const { type, item } of items) n = { ...n, [type]: [...n[type], item] };
      return n;
    });
    for (const { type, item } of items) dbInsert(type, item);
  };

  // Show login screen if not authenticated
  if (session === undefined) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", fontFamily: "'DM Sans', sans-serif", background: C.bg, color: C.textMuted }}>
      <div>Laster...</div>
    </div>
  );
  if (!session) return <LoginScreen onLogin={() => {}} />;

  if (loading || !data) return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "center", height: "100vh", fontFamily: "'DM Sans', sans-serif", background: C.bg, color: C.textMuted }}>
      <div style={{ textAlign: "center" }}><div style={{ fontSize: 28, fontWeight: 700, color: C.teal, marginBottom: 8 }}>Strømstangen</div><div>Laster data...</div></div>
    </div>
  );

  const allMeetings = [...data.meetings].sort((a, b) => new Date(b.date) - new Date(a.date));
  const recentMeetings = allMeetings.slice(0, 20);
  const getContact = id => data.contacts.find(c => c.id === id);
  const getFund = id => data.funds.find(f => f.id === id);
  const getCase = id => data.cases.find(c => c.id === id);
  const getMeetingsFor = (type, id) => data.meetings.filter(m => m.linkedType === type && m.linkedId === id).sort((a, b) => new Date(b.date) - new Date(a.date));
  const getLastMet = (type, id) => { const m = data.meetings.filter(m => m.linkedType === type && m.linkedId === id).sort((a, b) => new Date(b.date) - new Date(a.date))[0]; return m ? new Date(m.date).toLocaleDateString("no-NO") : "—"; };
  const activeFunds = data.funds.filter(f => !["Committed", "Passed"].includes(f.status));
  const activeCases = data.cases.filter(c => !["Invested", "Passed", "Passed, monitor"].includes(c.status));

  return (
    <div style={{ display: "flex", height: "100vh", fontFamily: "'DM Sans', sans-serif", background: C.bg, color: C.text, fontSize: 14 }}>
      <link href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=DM+Mono:wght@400;500&display=swap" rel="stylesheet" />
      <div style={{ width: 220, background: C.sidebar, display: "flex", flexDirection: "column", flexShrink: 0 }}>
        <div style={{ padding: "22px 18px 18px", borderBottom: "1px solid #2a4038" }}>
          <div style={{ fontSize: 16, fontWeight: 700, color: "#fff", letterSpacing: "-0.02em" }}>Strømstangen</div>
          <div style={{ fontSize: 11, color: C.tealMuted, marginTop: 3 }}>Investment Tracker</div>
        </div>
        <nav style={{ padding: "8px 8px", flex: 1 }}>
          {[{ key: "dashboard", icon: "◫", label: "Dashboard" }, { key: "funds", icon: "◆", label: "Fond" }, { key: "cases", icon: "▲", label: "Cases" }, { key: "contacts", icon: "●", label: "Kontakter" }].map(n => (
            <div key={n.key} onClick={() => { setPage(n.key); setDetail(null); }}
              style={{ padding: "10px 12px", borderRadius: 8, cursor: "pointer", display: "flex", alignItems: "center", gap: 10, marginBottom: 2, background: page === n.key ? C.sidebarActive : "transparent", color: page === n.key ? "#fff" : C.tealMuted, fontWeight: page === n.key ? 600 : 400, transition: "all 0.15s" }}>
              <span style={{ fontSize: 12, width: 18, textAlign: "center" }}>{n.icon}</span>{n.label}
            </div>
          ))}
        </nav>
        <div style={{ padding: "12px 18px", borderTop: "1px solid #2a4038" }}>
          <div style={{ fontSize: 11, color: C.tealMuted, marginBottom: 8 }}>{data.funds.length} fond · {data.cases.length} cases · {data.contacts.length} kontakter</div>
          <div onClick={handleLogout} style={{ fontSize: 11, color: C.tealMuted, cursor: "pointer", opacity: 0.7 }}>Logg ut →</div>
        </div>
      </div>
      <div style={{ flex: 1, overflow: "auto" }}>
        {page === "dashboard" && <Dashboard {...{ data, recentMeetings, activeFunds, activeCases, getFund, getCase, setPage, setDetail, setModal, getLastMet }} />}
        {page === "funds" && !detail && <FundListView items={data.funds} setDetail={setDetail} setModal={setModal} search={search} setSearch={setSearch} getLastMet={getLastMet} />}
        {page === "cases" && !detail && <ListView type="cases" items={data.cases} setDetail={setDetail} setModal={setModal} search={search} setSearch={setSearch} statuses={CASE_STATUSES} />}
        {page === "contacts" && !detail && <ContactList contacts={data.contacts} setDetail={setDetail} setModal={setModal} search={search} setSearch={setSearch} funds={data.funds} cases={data.cases} />}
        {detail?.type === "fund" && <FundDetail fund={getFund(detail.id)} meetings={getMeetingsFor("fund", detail.id)} contacts={data.contacts} updateItem={updateItem} deleteItem={deleteItem} setDetail={setDetail} setModal={setModal} setPage={setPage} />}
        {detail?.type === "case" && <CaseDetail cas={getCase(detail.id)} meetings={getMeetingsFor("case", detail.id)} contacts={data.contacts} updateItem={updateItem} deleteItem={deleteItem} setDetail={setDetail} setModal={setModal} setPage={setPage} />}
        {detail?.type === "contact" && <ContactDetail contact={getContact(detail.id)} funds={data.funds} cases={data.cases} meetings={data.meetings} updateItem={updateItem} deleteItem={deleteItem} setDetail={setDetail} setModal={setModal} setPage={setPage} />}
      </div>
      {modal && <Modal modal={modal} setModal={setModal} batchAdd={batchAdd} updateItem={updateItem} data={data} />}
    </div>
  );
}

// ── Dashboard ──
function Dashboard({ data, recentMeetings, activeFunds, activeCases, getFund, getCase, setPage, setDetail, setModal, getLastMet }) {
  const pF = {}; FUND_STATUSES.forEach(s => { pF[s] = data.funds.filter(f => f.status === s).length; });
  const pC = {}; CASE_STATUSES.forEach(s => { pC[s] = data.cases.filter(c => c.status === s).length; });
  return (
    <div style={{ padding: "28px 32px", maxWidth: 1100 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 28 }}>
        <div><h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Dashboard</h1><div style={{ color: C.textMuted, fontSize: 13, marginTop: 4 }}>Oversikt over pipeline og aktivitet</div></div>
        <div style={{ display: "flex", gap: 8 }}><Btn onClick={() => setModal({ type: "fund" })}>+ Fond</Btn><Btn onClick={() => setModal({ type: "case" })}>+ Case</Btn><Btn onClick={() => setModal({ type: "contact" })} secondary>+ Kontakt</Btn></div>
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 12, marginBottom: 24 }}>
        {[{ label: "Aktive fond", value: activeFunds.length, color: C.teal }, { label: "Aktive cases", value: activeCases.length, color: "#2d8a5e" }, { label: "Kontakter", value: data.contacts.length, color: "#7a5fa0" }, { label: "Møter (LTM)", value: data.meetings.filter(m => new Date(m.date) > new Date(Date.now() - 365 * 86400000)).length, color: "#d4a03c" }].map((s, i) => (
          <div key={i} style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "16px 18px" }}>
            <div style={{ fontSize: 11, color: C.textLight, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 6 }}>{s.label}</div>
            <div style={{ fontSize: 28, fontWeight: 700, color: s.color, fontFamily: "'DM Mono', monospace" }}>{s.value}</div>
          </div>
        ))}
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 24 }}>
        <PipelineBar title="Fond-pipeline" statuses={FUND_STATUSES} counts={pF} />
        <PipelineBar title="Case-pipeline" statuses={CASE_STATUSES} counts={pC} />
      </div>
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "18px 20px" }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12, display: "flex", justifyContent: "space-between" }}><span>Aktiv pipeline</span><span style={{ color: C.teal, fontWeight: 500, cursor: "pointer", fontSize: 12 }} onClick={() => setPage("funds")}>Se alle →</span></div>
          {[...activeFunds.map(f => ({ ...f, _t: "fund" })), ...activeCases.map(c => ({ ...c, _t: "case" }))].slice(0, 10).map(item => (
            <div key={item.id} onClick={() => { setPage(item._t === "fund" ? "funds" : "cases"); setDetail({ type: item._t, id: item.id }); }}
              style={{ padding: "8px 0", borderBottom: `1px solid ${C.borderLight}`, cursor: "pointer", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div><span style={{ fontWeight: 500 }}>{item.name}</span><span style={{ color: C.textLight, fontSize: 12, marginLeft: 8 }}>{item._t === "fund" ? item.gp : item.sector}</span></div>
              <StatusBadge status={item.status} />
            </div>
          ))}
          {activeFunds.length + activeCases.length === 0 && <div style={{ color: C.textLight, fontSize: 13 }}>Ingen aktive items ennå</div>}
        </div>
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "18px 20px" }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>Siste aktivitet</div>
          {recentMeetings.slice(0, 8).map(m => { const linked = m.linkedType === "fund" ? getFund(m.linkedId) : getCase(m.linkedId); return (
            <div key={m.id} style={{ padding: "8px 0", borderBottom: `1px solid ${C.borderLight}`, fontSize: 13 }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}><span><MeetingTypeBadge type={m.type} /> <span style={{ fontWeight: 500 }}>{linked?.name || "—"}</span></span><span style={{ color: C.textLight, fontSize: 12 }}>{new Date(m.date).toLocaleDateString("no-NO")}</span></div>
              {m.notes && <div style={{ color: C.textMuted, fontSize: 12, marginTop: 3, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 400 }}>{m.notes}</div>}
            </div>); })}
          {recentMeetings.length === 0 && <div style={{ color: C.textLight, fontSize: 13 }}>Ingen møter registrert ennå</div>}
        </div>
      </div>
    </div>
  );
}

function PipelineBar({ title, statuses, counts }) {
  const total = statuses.reduce((a, s) => a + (counts[s] || 0), 0);
  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "16px 18px" }}>
      <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>{title}</div>
      {total > 0 ? (<div style={{ display: "flex", height: 28, borderRadius: 6, overflow: "hidden", gap: 2 }}>{statuses.map(s => counts[s] > 0 ? (<div key={s} style={{ flex: counts[s], background: STATUS_COLORS[s], display: "flex", alignItems: "center", justifyContent: "center", fontSize: 11, fontWeight: 600, minWidth: 20, color: "#fff" }}>{counts[s]}</div>) : null)}</div>) : <div style={{ color: C.textLight, fontSize: 12 }}>Tomt</div>}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>{statuses.map(s => (<div key={s} style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 11, color: C.textMuted }}><div style={{ width: 8, height: 8, borderRadius: 2, background: STATUS_COLORS[s] }} />{s}</div>))}</div>
    </div>
  );
}

// ── Fund List View with sorting & filtering ──
function FundListView({ items, setDetail, setModal, search, setSearch, getLastMet }) {
  const [filters, setFilters] = useState({});
  const [sortKey, setSortKey] = useState(null);
  const [sortDir, setSortDir] = useState("asc");

  const setF = (k, v) => setFilters(p => ({ ...p, [k]: v }));

  const toggleSort = (key) => {
    if (sortKey === key) { setSortDir(d => d === "asc" ? "desc" : "asc"); }
    else { setSortKey(key); setSortDir("asc"); }
  };

  const uniqueVals = (field) => [...new Set(items.map(i => i[field]).filter(Boolean))].sort();
  const uniqueGPs = uniqueVals("gp");
  const uniqueAC = uniqueVals("assetClass");
  const uniqueSAC = uniqueVals("subAssetClass");
  const uniqueGeo = uniqueVals("geography");

  const filtered = items.filter(i => {
    if (filters.status && filters.status !== "all" && i.status !== filters.status) return false;
    if (filters.portfolio && filters.portfolio !== "all" && i.portfolio !== filters.portfolio) return false;
    if (filters.gp && filters.gp !== "all" && i.gp !== filters.gp) return false;
    if (filters.assetClass && filters.assetClass !== "all" && i.assetClass !== filters.assetClass) return false;
    if (filters.subAssetClass && filters.subAssetClass !== "all" && i.subAssetClass !== filters.subAssetClass) return false;
    if (filters.geography && filters.geography !== "all" && i.geography !== filters.geography) return false;
    if (search) { const s = search.toLowerCase(); return i.name?.toLowerCase().includes(s) || i.gp?.toLowerCase().includes(s) || i.assetClass?.toLowerCase().includes(s); }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (!sortKey) return 0;
    let av, bv;
    if (sortKey === "name") { av = a.name || ""; bv = b.name || ""; }
    else if (sortKey === "gp") { av = a.gp || ""; bv = b.gp || ""; }
    else if (sortKey === "portfolio") { av = a.portfolio || ""; bv = b.portfolio || ""; }
    else if (sortKey === "assetClass") { av = a.assetClass || ""; bv = b.assetClass || ""; }
    else if (sortKey === "subAssetClass") { av = a.subAssetClass || ""; bv = b.subAssetClass || ""; }
    else if (sortKey === "status") { av = FUND_STATUSES.indexOf(a.status); bv = FUND_STATUSES.indexOf(b.status); return sortDir === "asc" ? av - bv : bv - av; }
    else if (sortKey === "geography") { av = a.geography || ""; bv = b.geography || ""; }
    else if (sortKey === "indicated") { av = a.indicatedAmount || ""; bv = b.indicatedAmount || ""; }
    else if (sortKey === "committed") { av = a.committedAmount || ""; bv = b.committedAmount || ""; }
    else if (sortKey === "lastMet") { av = getLastMet("fund", a.id); bv = getLastMet("fund", b.id); }
    else return 0;
    if (typeof av === "number") return sortDir === "asc" ? av - bv : bv - av;
    return sortDir === "asc" ? String(av).localeCompare(String(bv)) : String(bv).localeCompare(String(av));
  });

  const activeFilterCount = Object.values(filters).filter(v => v && v !== "all").length;

  const SortTh = ({ label, sortId }) => (
    <th onClick={() => toggleSort(sortId)} style={{ textAlign: "left", padding: "10px 14px", fontSize: 11, fontWeight: 600, color: sortKey === sortId ? C.teal : C.textLight, textTransform: "uppercase", letterSpacing: "0.05em", cursor: "pointer", userSelect: "none", whiteSpace: "nowrap" }}>
      {label} {sortKey === sortId ? (sortDir === "asc" ? "↑" : "↓") : ""}
    </th>
  );

  const fSelS = { padding: "5px 8px", background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, color: C.text, fontSize: 12, outline: "none", fontFamily: "'DM Sans', sans-serif", cursor: "pointer" };
  const fSelActive = (k) => filters[k] && filters[k] !== "all" ? { ...fSelS, borderColor: C.teal, background: C.tealSubtle + "66" } : fSelS;

  return (
    <div style={{ padding: "28px 32px", maxWidth: 1200 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}><h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Fond</h1><Btn onClick={() => setModal({ type: "fund" })}>+ Fond</Btn></div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12, alignItems: "center", flexWrap: "wrap" }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Søk på navn, GP..." style={inS({ width: 220 })} />
        <select value={filters.status || "all"} onChange={e => setF("status", e.target.value)} style={fSelActive("status")}><option value="all">Status</option>{FUND_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select>
        <select value={filters.portfolio || "all"} onChange={e => setF("portfolio", e.target.value)} style={fSelActive("portfolio")}><option value="all">Portefølje</option><option value="LHS">LHS</option><option value="RHS">RHS</option></select>
        <select value={filters.gp || "all"} onChange={e => setF("gp", e.target.value)} style={fSelActive("gp")}><option value="all">GP</option>{uniqueGPs.map(g => <option key={g} value={g}>{g}</option>)}</select>
        <select value={filters.assetClass || "all"} onChange={e => { setF("assetClass", e.target.value); setF("subAssetClass", "all"); }} style={fSelActive("assetClass")}><option value="all">Asset class</option>{uniqueAC.map(a => <option key={a} value={a}>{a}</option>)}</select>
        <select value={filters.subAssetClass || "all"} onChange={e => setF("subAssetClass", e.target.value)} style={fSelActive("subAssetClass")}><option value="all">Sub-asset class</option>{(filters.assetClass && filters.assetClass !== "all" ? (ASSET_CLASSES[filters.assetClass] || []) : uniqueSAC).map(s => <option key={s} value={s}>{s}</option>)}</select>
        <select value={filters.geography || "all"} onChange={e => setF("geography", e.target.value)} style={fSelActive("geography")}><option value="all">Geografi</option>{uniqueGeo.map(g => <option key={g} value={g}>{g}</option>)}</select>
        {activeFilterCount > 0 && <span onClick={() => setFilters({})} style={{ fontSize: 12, color: C.teal, cursor: "pointer", fontWeight: 500 }}>Nullstill filtre ({activeFilterCount})</span>}
      </div>
      <div style={{ fontSize: 12, color: C.textLight, marginBottom: 12 }}>{sorted.length} av {items.length} fond</div>
      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, overflow: "hidden" }}>
        <div style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", minWidth: 1000 }}>
          <thead><tr style={{ borderBottom: `1px solid ${C.border}`, background: C.bg }}>
            <SortTh label="Navn" sortId="name" />
            <SortTh label="GP" sortId="gp" />
            <SortTh label="Portefølje" sortId="portfolio" />
            <SortTh label="Asset class" sortId="assetClass" />
            <SortTh label="Sub-asset class" sortId="subAssetClass" />
            <SortTh label="Status" sortId="status" />
            <SortTh label="Geografi" sortId="geography" />
            <SortTh label="Indicated" sortId="indicated" />
            <SortTh label="Committed" sortId="committed" />
            <SortTh label="Last met" sortId="lastMet" />
          </tr></thead>
          <tbody>{sorted.map(item => (
            <tr key={item.id} onClick={() => setDetail({ type: "fund", id: item.id })} style={{ borderBottom: `1px solid ${C.borderLight}`, cursor: "pointer", transition: "background 0.1s" }} onMouseOver={e => e.currentTarget.style.background = C.bg} onMouseOut={e => e.currentTarget.style.background = ""}>
              <Td bold>{item.name}</Td>
              <Td>{item.gp || "—"}</Td>
              <Td><PortfolioBadge value={item.portfolio} /></Td>
              <Td>{item.assetClass || "—"}</Td>
              <Td>{item.subAssetClass || "—"}</Td>
              <Td><StatusBadge status={item.status} /></Td>
              <Td>{item.geography || "—"}</Td>
              <Td>{item.indicatedAmount ? `${item.indicatedAmount} ${item.currency || ""}` : "—"}</Td>
              <Td>{item.committedAmount ? `${item.committedAmount} ${item.currency || ""}` : "—"}</Td>
              <Td>{getLastMet("fund", item.id)}</Td>
            </tr>))}
            {sorted.length === 0 && <tr><Td colSpan={10} style={{ textAlign: "center", color: C.textLight }}>Ingen resultater</Td></tr>}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}

// ── Generic list (cases) ──
function ListView({ type, items, setDetail, setModal, search, setSearch, statuses }) {
  const [filter, setFilter] = useState("all");
  const filtered = items.filter(i => { if (filter !== "all" && i.status !== filter) return false; if (search) { const s = search.toLowerCase(); return i.name?.toLowerCase().includes(s) || i.sector?.toLowerCase().includes(s) || i.assetClass?.toLowerCase().includes(s); } return true; });
  return (
    <div style={{ padding: "28px 32px", maxWidth: 1100 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}><h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Cases</h1><Btn onClick={() => setModal({ type: "case" })}>+ Case</Btn></div>
      <div style={{ display: "flex", gap: 8, marginBottom: 16, alignItems: "center", flexWrap: "wrap" }}>
        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Søk..." style={inS({ width: 200 })} />
        <select value={filter} onChange={e => setFilter(e.target.value)} style={selS({ width: "auto" })}><option value="all">Alle statuser</option>{statuses.map(s => <option key={s} value={s}>{s}</option>)}</select>
      </div>
      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr style={{ borderBottom: `1px solid ${C.border}`, background: C.bg }}><Th>Navn</Th><Th>Sektor</Th><Th>Portefølje</Th><Th>Asset class</Th><Th>Status</Th><Th>Geografi</Th></tr></thead>
          <tbody>{filtered.map(item => (
            <tr key={item.id} onClick={() => setDetail({ type: "case", id: item.id })} style={{ borderBottom: `1px solid ${C.borderLight}`, cursor: "pointer" }} onMouseOver={e => e.currentTarget.style.background = C.bg} onMouseOut={e => e.currentTarget.style.background = ""}>
              <Td bold>{item.name}</Td><Td>{item.sector}</Td><Td><PortfolioBadge value={item.portfolio} /></Td><Td>{item.assetClass}{item.subAssetClass ? ` / ${item.subAssetClass}` : ""}</Td><Td><StatusBadge status={item.status} /></Td><Td>{item.geography || "—"}</Td>
            </tr>))}
            {filtered.length === 0 && <tr><Td colSpan={6} style={{ textAlign: "center", color: C.textLight }}>Ingen resultater</Td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function ContactList({ contacts, setDetail, setModal, search, setSearch, funds, cases }) {
  const filtered = contacts.filter(c => { if (!search) return true; const s = search.toLowerCase(); return c.name?.toLowerCase().includes(s) || c.company?.toLowerCase().includes(s) || c.role?.toLowerCase().includes(s); });
  return (
    <div style={{ padding: "28px 32px", maxWidth: 1100 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}><h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Kontakter</h1><Btn onClick={() => setModal({ type: "contact" })}>+ Kontakt</Btn></div>
      <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Søk..." style={{ ...inS({ width: 200 }), marginBottom: 16 }} />
      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse" }}>
          <thead><tr style={{ borderBottom: `1px solid ${C.border}`, background: C.bg }}><Th>Navn</Th><Th>Selskap</Th><Th>Rolle</Th><Th>Email</Th><Th>Koblinger</Th></tr></thead>
          <tbody>{filtered.map(c => { const lc = funds.filter(f => f.contactIds?.includes(c.id)).length + cases.filter(cs => cs.contactIds?.includes(c.id)).length; return (
            <tr key={c.id} onClick={() => setDetail({ type: "contact", id: c.id })} style={{ borderBottom: `1px solid ${C.borderLight}`, cursor: "pointer" }} onMouseOver={e => e.currentTarget.style.background = C.bg} onMouseOut={e => e.currentTarget.style.background = ""}>
              <Td bold>{c.name}</Td><Td>{c.company}</Td><Td>{c.role}</Td><Td>{c.email}</Td><Td>{lc > 0 ? `${lc} koblinger` : "—"}</Td>
            </tr>); })}</tbody>
        </table>
      </div>
    </div>
  );
}

// ── Fund Detail with full edit mode ──
function FundDetail({ fund, meetings, contacts, updateItem, deleteItem, setDetail, setModal, setPage }) {
  if (!fund) return null;
  const [editing, setEditing] = useState(false);
  const [ef, setEf] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const lc = contacts.filter(c => fund.contactIds?.includes(c.id));

  const startEdit = () => { setEf({ ...fund }); setEditing(true); };
  const saveEdit = () => { const { id, contactIds, ...rest } = ef; updateItem("funds", fund.id, rest); setEditing(false); };
  const cancelEdit = () => setEditing(false);
  const eset = (k, v) => setEf(p => ({ ...p, [k]: v }));
  const subClasses = ef.assetClass ? (ASSET_CLASSES[ef.assetClass] || []) : [];

  const doDelete = () => { deleteItem("funds", fund.id); setDetail(null); };

  return (
    <div style={{ padding: "28px 32px", maxWidth: 900 }}>
      <div style={{ marginBottom: 6, cursor: "pointer", color: C.teal, fontSize: 13 }} onClick={() => setDetail(null)}>← Tilbake til fond</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
        <div><h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>{fund.name}</h1><div style={{ color: C.textMuted, marginTop: 4 }}>{fund.gp} · <PortfolioBadge value={fund.portfolio} /> · {fund.assetClass}{fund.subAssetClass ? ` / ${fund.subAssetClass}` : ""}</div></div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <StatusBadge status={fund.status} />
          {!editing && <Btn small onClick={startEdit}>Rediger</Btn>}
          {!confirmDelete ? <Btn small secondary onClick={() => setConfirmDelete(true)}>Slett</Btn>
          : <div style={{ display: "flex", gap: 4, alignItems: "center" }}><span style={{ fontSize: 12, color: C.danger }}>Sikker?</span><Btn small onClick={doDelete} style={{ background: C.danger }}>Ja, slett</Btn><Btn small secondary onClick={() => setConfirmDelete(false)}>Nei</Btn></div>}
        </div>
      </div>

      {editing ? (
        <div style={{ background: C.card, border: `1px solid ${C.teal}44`, borderRadius: 10, padding: "20px", marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: C.teal }}>Rediger fond</div>
            <div style={{ display: "flex", gap: 8 }}><Btn small secondary onClick={cancelEdit}>Avbryt</Btn><Btn small onClick={saveEdit}>Lagre</Btn></div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Row><Field label="Fondnavn" value={ef.name} onChange={v => eset("name", v)} /><Field label="GP / Forvalter" value={ef.gp} onChange={v => eset("gp", v)} /></Row>
            <Row><Select label="Portefølje" value={ef.portfolio} onChange={v => eset("portfolio", v)} options={["LHS", "RHS"]} /><Select label="Asset class" value={ef.assetClass} onChange={v => { eset("assetClass", v); eset("subAssetClass", ""); }} options={Object.keys(ASSET_CLASSES)} /></Row>
            {subClasses.length > 0 && <Select label="Sub-asset class" value={ef.subAssetClass} onChange={v => eset("subAssetClass", v)} options={subClasses} />}
            <Row>
              <Field label="Vintage" value={ef.vintage} onChange={v => eset("vintage", v)} />
              <div style={{ flex: 1, display: "flex", gap: 6 }}>
                <div style={{ flex: 1 }}><div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Target size</div><input value={ef.targetSize || ""} onChange={e => eset("targetSize", e.target.value)} style={inS({})} /></div>
                <div style={{ width: 80 }}><div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Valuta</div><select value={ef.targetSizeCurrency || "NOK"} onChange={e => eset("targetSizeCurrency", e.target.value)} style={selS({})}>{CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
              </div>
            </Row>
            <Row><Select label="Geografi" value={ef.geography} onChange={v => eset("geography", v)} options={GEOGRAPHIES} /><Field label="Strategi" value={ef.strategy} onChange={v => eset("strategy", v)} /></Row>
            <Row>
              <Select label="Valuta (commitment)" value={ef.currency} onChange={v => eset("currency", v)} options={CURRENCIES} />
              <Field label="Indicated beløp" value={ef.indicatedAmount} onChange={v => eset("indicatedAmount", v)} placeholder="f.eks. 50m" />
              <Field label="Committed beløp" value={ef.committedAmount} onChange={v => eset("committedAmount", v)} placeholder="f.eks. 50m" />
            </Row>
            <Select label="Status" value={ef.status} onChange={v => eset("status", v)} options={FUND_STATUSES} />
            <Field label="Notater" value={ef.notes} onChange={v => eset("notes", v)} multiline />
          </div>
        </div>
      ) : (<>
        <div style={{ marginBottom: 24, display: "flex", gap: 4, flexWrap: "wrap" }}>{FUND_STATUSES.map(s => (
          <div key={s} onClick={() => updateItem("funds", fund.id, { status: s })} style={{ padding: "6px 14px", borderRadius: 6, cursor: "pointer", fontSize: 12, fontWeight: 500, background: fund.status === s ? STATUS_COLORS[s] : C.card, border: `1px solid ${fund.status === s ? STATUS_COLORS[s] : C.border}`, color: fund.status === s ? "#fff" : C.textMuted }}>{s}</div>
        ))}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 16 }}>
          <InfoCard label="Vintage" value={fund.vintage || "—"} />
          <InfoCard label="Target size" value={fund.targetSize ? `${fund.targetSize} ${fund.targetSizeCurrency || ""}` : "—"} />
          <InfoCard label="Geografi" value={fund.geography || "—"} />
          <InfoCard label="Strategi" value={fund.strategy || "—"} />
        </div>
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "16px 18px", marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>Beløp <span style={{ fontSize: 12, fontWeight: 400, color: C.textLight }}>({fund.currency || "NOK"})</span></div>
          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ flex: 1, padding: "12px 14px", borderRadius: 8, background: fund.status === "Indicated" ? "#edf7f4" : C.bg, border: `1px solid ${fund.status === "Indicated" ? "#2d8a5e44" : C.border}` }}>
              <div style={{ fontSize: 11, color: C.textLight, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Indicated</div>
              <div style={{ fontSize: 16, fontWeight: 600, color: fund.status === "Indicated" ? "#2d8a5e" : C.text, fontFamily: "'DM Mono', monospace" }}>{fund.indicatedAmount ? `${fund.indicatedAmount} ${fund.currency || ""}` : "—"}</div>
            </div>
            <div style={{ flex: 1, padding: "12px 14px", borderRadius: 8, background: fund.status === "Committed" ? "#edf7f4" : C.bg, border: `1px solid ${fund.status === "Committed" ? "#2d8a5e44" : C.border}` }}>
              <div style={{ fontSize: 11, color: C.textLight, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Committed</div>
              <div style={{ fontSize: 16, fontWeight: 600, color: fund.status === "Committed" ? "#2d8a5e" : C.text, fontFamily: "'DM Mono', monospace" }}>{fund.committedAmount ? `${fund.committedAmount} ${fund.currency || ""}` : "—"}</div>
            </div>
          </div>
        </div>
        <EditableNotes value={fund.notes || ""} onSave={v => updateItem("funds", fund.id, { notes: v })} />
      </>)}

      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "16px 18px", marginBottom: 16, marginTop: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
          <div style={{ fontSize: 13, fontWeight: 600 }}>Kontakter</div>
          <Btn small onClick={() => setModal({ type: "link-contact", linkedType: "funds", linkedId: fund.id })}>+ Koble kontakt</Btn>
        </div>
        {lc.length > 0 ? lc.map(c => (
          <div key={c.id} style={{ padding: "6px 0", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: `1px solid ${C.borderLight}` }}>
            <span onClick={() => { setPage("contacts"); setDetail({ type: "contact", id: c.id }); }} style={{ cursor: "pointer", fontWeight: 500 }}>{c.name} <span style={{ color: C.textLight, fontWeight: 400 }}>— {c.company}</span></span>
            <span style={{ color: C.danger, cursor: "pointer", fontSize: 12 }} onClick={() => updateItem("funds", fund.id, { contactIds: fund.contactIds.filter(id => id !== c.id) })}>Fjern</span>
          </div>
        )) : <div style={{ color: C.textLight, fontSize: 13 }}>Ingen kontakter koblet</div>}
      </div>
      <DocumentsSection linkedType="fund" linkedId={fund.id} />
      <MeetingLog meetings={meetings} setModal={setModal} linkedType="fund" linkedId={fund.id} />
    </div>
  );
}

// ── Case Detail with full edit mode ──
function CaseDetail({ cas, meetings, contacts, updateItem, deleteItem, setDetail, setModal, setPage }) {
  if (!cas) return null;
  const [editing, setEditing] = useState(false);
  const [ef, setEf] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const lc = contacts.filter(c => cas.contactIds?.includes(c.id));

  const startEdit = () => { setEf({ ...cas }); setEditing(true); };
  const saveEdit = () => { const { id, contactIds, ...rest } = ef; updateItem("cases", cas.id, rest); setEditing(false); };
  const cancelEdit = () => setEditing(false);
  const eset = (k, v) => setEf(p => ({ ...p, [k]: v }));
  const subClasses = ef.assetClass ? (ASSET_CLASSES[ef.assetClass] || []) : [];

  const doDelete = () => { deleteItem("cases", cas.id); setDetail(null); };
  return (
    <div style={{ padding: "28px 32px", maxWidth: 900 }}>
      <div style={{ marginBottom: 6, cursor: "pointer", color: C.teal, fontSize: 13 }} onClick={() => setDetail(null)}>← Tilbake til cases</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
        <div><h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>{cas.name}</h1><div style={{ color: C.textMuted, marginTop: 4 }}>{cas.sector} · <PortfolioBadge value={cas.portfolio} /> · {cas.assetClass}{cas.subAssetClass ? ` / ${cas.subAssetClass}` : ""}</div></div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <StatusBadge status={cas.status} />
          {!editing && <Btn small onClick={startEdit}>Rediger</Btn>}
          {!confirmDelete ? <Btn small secondary onClick={() => setConfirmDelete(true)}>Slett</Btn>
          : <div style={{ display: "flex", gap: 4, alignItems: "center" }}><span style={{ fontSize: 12, color: C.danger }}>Sikker?</span><Btn small onClick={doDelete} style={{ background: C.danger }}>Ja, slett</Btn><Btn small secondary onClick={() => setConfirmDelete(false)}>Nei</Btn></div>}
        </div>
      </div>

      {editing ? (
        <div style={{ background: C.card, border: `1px solid ${C.teal}44`, borderRadius: 10, padding: "20px", marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: C.teal }}>Rediger case</div>
            <div style={{ display: "flex", gap: 8 }}><Btn small secondary onClick={cancelEdit}>Avbryt</Btn><Btn small onClick={saveEdit}>Lagre</Btn></div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Row><Field label="Selskapsnavn" value={ef.name} onChange={v => eset("name", v)} /><Field label="Sektor" value={ef.sector} onChange={v => eset("sector", v)} /></Row>
            <Row><Select label="Portefølje" value={ef.portfolio} onChange={v => eset("portfolio", v)} options={["LHS", "RHS"]} /><Select label="Asset class" value={ef.assetClass} onChange={v => { eset("assetClass", v); eset("subAssetClass", ""); }} options={Object.keys(ASSET_CLASSES)} /></Row>
            {subClasses.length > 0 && <Select label="Sub-asset class" value={ef.subAssetClass} onChange={v => eset("subAssetClass", v)} options={subClasses} />}
            <Row><Field label="Deal type" value={ef.dealType} onChange={v => eset("dealType", v)} placeholder="Co-invest, Direct, etc." /><Field label="Strategi" value={ef.strategy} onChange={v => eset("strategy", v)} /></Row>
            <Row><Select label="Geografi" value={ef.geography} onChange={v => eset("geography", v)} options={GEOGRAPHIES} /><Select label="Valuta" value={ef.currency} onChange={v => eset("currency", v)} options={CURRENCIES} /></Row>
            <Row><Field label="Indicated beløp" value={ef.indicatedAmount} onChange={v => eset("indicatedAmount", v)} placeholder="f.eks. 50m" /><Field label="Invested beløp" value={ef.investedAmount} onChange={v => eset("investedAmount", v)} placeholder="f.eks. 50m" /><Field label="Invested to date" value={ef.investedToDate} onChange={v => eset("investedToDate", v)} placeholder="f.eks. 30m" /></Row>
            <Select label="Status" value={ef.status} onChange={v => eset("status", v)} options={CASE_STATUSES} />
            <Field label="Notater" value={ef.notes} onChange={v => eset("notes", v)} multiline />
          </div>
        </div>
      ) : (<>
        <div style={{ marginBottom: 24, display: "flex", gap: 4, flexWrap: "wrap" }}>{CASE_STATUSES.map(s => (
          <div key={s} onClick={() => updateItem("cases", cas.id, { status: s })} style={{ padding: "6px 14px", borderRadius: 6, cursor: "pointer", fontSize: 12, fontWeight: 500, background: cas.status === s ? STATUS_COLORS[s] : C.card, border: `1px solid ${cas.status === s ? STATUS_COLORS[s] : C.border}`, color: cas.status === s ? "#fff" : C.textMuted }}>{s}</div>
        ))}</div>
        <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 16, marginBottom: 16 }}>
          <InfoCard label="Geografi" value={cas.geography || "—"} /><InfoCard label="Type" value={cas.dealType || "—"} /><InfoCard label="Strategi" value={cas.strategy || "—"} />
        </div>
        <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "16px 18px", marginBottom: 16 }}>
          <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 12 }}>Beløp <span style={{ fontSize: 12, fontWeight: 400, color: C.textLight }}>({cas.currency || "NOK"})</span></div>
          <div style={{ display: "flex", gap: 12 }}>
            <div style={{ flex: 1, padding: "12px 14px", borderRadius: 8, background: cas.status === "Indicated" ? "#edf7f4" : C.bg, border: `1px solid ${cas.status === "Indicated" ? "#2d8a5e44" : C.border}` }}>
              <div style={{ fontSize: 11, color: C.textLight, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Indicated</div>
              <div style={{ fontSize: 16, fontWeight: 600, color: cas.status === "Indicated" ? "#2d8a5e" : C.text, fontFamily: "'DM Mono', monospace" }}>{cas.indicatedAmount ? `${cas.indicatedAmount} ${cas.currency || ""}` : "—"}</div>
            </div>
            <div style={{ flex: 1, padding: "12px 14px", borderRadius: 8, background: cas.status === "Invested" ? "#edf7f4" : C.bg, border: `1px solid ${cas.status === "Invested" ? "#2d8a5e44" : C.border}` }}>
              <div style={{ fontSize: 11, color: C.textLight, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Invested</div>
              <div style={{ fontSize: 16, fontWeight: 600, color: cas.status === "Invested" ? "#2d8a5e" : C.text, fontFamily: "'DM Mono', monospace" }}>{cas.investedAmount ? `${cas.investedAmount} ${cas.currency || ""}` : "—"}</div>
            </div>
            <div style={{ flex: 1, padding: "12px 14px", borderRadius: 8, background: C.bg, border: `1px solid ${C.border}` }}>
              <div style={{ fontSize: 11, color: C.textLight, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>Invested to date</div>
              <div style={{ fontSize: 16, fontWeight: 600, color: C.text, fontFamily: "'DM Mono', monospace" }}>{cas.investedToDate ? `${cas.investedToDate} ${cas.currency || ""}` : "—"}</div>
            </div>
          </div>
        </div>
        <EditableNotes value={cas.notes || ""} onSave={v => updateItem("cases", cas.id, { notes: v })} />
      </>)}

      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "16px 18px", marginBottom: 16, marginTop: 16 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}><div style={{ fontSize: 13, fontWeight: 600 }}>Kontakter</div><Btn small onClick={() => setModal({ type: "link-contact", linkedType: "cases", linkedId: cas.id })}>+ Koble kontakt</Btn></div>
        {lc.length > 0 ? lc.map(c => (
          <div key={c.id} style={{ padding: "6px 0", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: `1px solid ${C.borderLight}` }}>
            <span onClick={() => { setPage("contacts"); setDetail({ type: "contact", id: c.id }); }} style={{ cursor: "pointer", fontWeight: 500 }}>{c.name} <span style={{ color: C.textLight, fontWeight: 400 }}>— {c.company}</span></span>
            <span style={{ color: C.danger, cursor: "pointer", fontSize: 12 }} onClick={() => updateItem("cases", cas.id, { contactIds: cas.contactIds.filter(id => id !== c.id) })}>Fjern</span>
          </div>
        )) : <div style={{ color: C.textLight, fontSize: 13 }}>Ingen kontakter koblet</div>}
      </div>
      <DocumentsSection linkedType="case" linkedId={cas.id} />
      <MeetingLog meetings={meetings} setModal={setModal} linkedType="case" linkedId={cas.id} />
    </div>
  );
}

function ContactDetail({ contact, funds, cases, meetings, updateItem, deleteItem, setDetail, setModal, setPage }) {
  if (!contact) return null;
  const [editing, setEditing] = useState(false);
  const [ef, setEf] = useState({});
  const [confirmDelete, setConfirmDelete] = useState(false);
  const lf = funds.filter(f => f.contactIds?.includes(contact.id));
  const lca = cases.filter(c => c.contactIds?.includes(contact.id));

  const startEdit = () => { setEf({ ...contact }); setEditing(true); };
  const saveEdit = () => { const { id, ...rest } = ef; updateItem("contacts", contact.id, rest); setEditing(false); };
  const cancelEdit = () => setEditing(false);
  const eset = (k, v) => setEf(p => ({ ...p, [k]: v }));

  const doDelete = () => { deleteItem("contacts", contact.id); setDetail(null); };
  return (
    <div style={{ padding: "28px 32px", maxWidth: 900 }}>
      <div style={{ marginBottom: 6, cursor: "pointer", color: C.teal, fontSize: 13 }} onClick={() => setDetail(null)}>← Tilbake til kontakter</div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 24 }}>
        <div><h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>{contact.name}</h1><div style={{ color: C.textMuted, marginTop: 4 }}>{contact.role} · {contact.company}</div></div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {!editing && <Btn small onClick={startEdit}>Rediger</Btn>}
          {!confirmDelete ? <Btn small secondary onClick={() => setConfirmDelete(true)}>Slett</Btn>
          : <div style={{ display: "flex", gap: 4, alignItems: "center" }}><span style={{ fontSize: 12, color: C.danger }}>Sikker?</span><Btn small onClick={doDelete} style={{ background: C.danger }}>Ja, slett</Btn><Btn small secondary onClick={() => setConfirmDelete(false)}>Nei</Btn></div>}
        </div>
      </div>

      {editing ? (
        <div style={{ background: C.card, border: `1px solid ${C.teal}44`, borderRadius: 10, padding: "20px", marginBottom: 24 }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
            <div style={{ fontSize: 14, fontWeight: 600, color: C.teal }}>Rediger kontakt</div>
            <div style={{ display: "flex", gap: 8 }}><Btn small secondary onClick={cancelEdit}>Avbryt</Btn><Btn small onClick={saveEdit}>Lagre</Btn></div>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <Field label="Navn" value={ef.name} onChange={v => eset("name", v)} />
            <Row><Field label="Selskap" value={ef.company} onChange={v => eset("company", v)} /><Field label="Rolle" value={ef.role} onChange={v => eset("role", v)} /></Row>
            <Row><Field label="Email" value={ef.email} onChange={v => eset("email", v)} /><Field label="Telefon" value={ef.phone} onChange={v => eset("phone", v)} /></Row>
            <Field label="Notater" value={ef.notes} onChange={v => eset("notes", v)} multiline />
          </div>
        </div>
      ) : (<>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16, marginBottom: 24 }}><InfoCard label="Email" value={contact.email || "—"} /><InfoCard label="Telefon" value={contact.phone || "—"} /></div>
        <EditableNotes value={contact.notes || ""} onSave={v => updateItem("contacts", contact.id, { notes: v })} />
      </>)}

      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "16px 18px", marginBottom: 16, marginTop: 16 }}>
        <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 10 }}>Koblede fond & cases</div>
        {lf.map(f => (<div key={f.id} onClick={() => { setPage("funds"); setDetail({ type: "fund", id: f.id }); }} style={{ padding: "6px 0", cursor: "pointer", borderBottom: `1px solid ${C.borderLight}` }}><span style={{ fontWeight: 500 }}>◆ {f.name}</span> <StatusBadge status={f.status} /></div>))}
        {lca.map(c => (<div key={c.id} onClick={() => { setPage("cases"); setDetail({ type: "case", id: c.id }); }} style={{ padding: "6px 0", cursor: "pointer", borderBottom: `1px solid ${C.borderLight}` }}><span style={{ fontWeight: 500 }}>▲ {c.name}</span> <StatusBadge status={c.status} /></div>))}
        {lf.length + lca.length === 0 && <div style={{ color: C.textLight, fontSize: 13 }}>Ingen koblinger</div>}
      </div>
    </div>
  );
}

// ── Documents Section ──
function DocumentsSection({ linkedType, linkedId }) {
  const [docs, setDocs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [confirmDel, setConfirmDel] = useState(null);
  const fileRef = useRef(null);

  useEffect(() => { loadDocuments(linkedType, linkedId).then(d => { setDocs(d); setLoading(false); }); }, [linkedType, linkedId]);

  const handleUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setUploading(true);
    for (const file of files) {
      const doc = await uploadFile(file, linkedType, linkedId);
      if (doc) setDocs(p => [doc, ...p]);
    }
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
  };

  const handleDelete = async (doc) => {
    await deleteFile(doc);
    setDocs(p => p.filter(d => d.id !== doc.id));
    setConfirmDel(null);
  };

  const handleDownload = async (doc) => {
    const url = await getFileUrl(doc.storagePath);
    if (url) window.open(url, "_blank");
  };

  const formatSize = (bytes) => {
    if (!bytes) return "";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "16px 18px", marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>Dokumenter</div>
        <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
          {uploading && <span style={{ fontSize: 12, color: C.textMuted }}>Laster opp...</span>}
          <input ref={fileRef} type="file" multiple onChange={handleUpload} style={{ display: "none" }} />
          <Btn small onClick={() => fileRef.current?.click()} disabled={uploading}>+ Last opp</Btn>
        </div>
      </div>
      {loading ? <div style={{ color: C.textLight, fontSize: 13 }}>Laster dokumenter...</div> :
        docs.length > 0 ? docs.map(doc => (
          <div key={doc.id} style={{ padding: "8px 0", borderBottom: `1px solid ${C.borderLight}`, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flex: 1, minWidth: 0 }}>
              <span style={{ fontSize: 14 }}>📄</span>
              <div style={{ minWidth: 0 }}>
                <div onClick={() => handleDownload(doc)} style={{ fontSize: 13, fontWeight: 500, cursor: "pointer", color: C.teal, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{doc.fileName}</div>
                <div style={{ fontSize: 11, color: C.textLight }}>{new Date(doc.uploadedAt).toLocaleDateString("no-NO")} · {formatSize(doc.fileSize)}</div>
              </div>
            </div>
            {confirmDel === doc.id ? (
              <div style={{ display: "flex", gap: 4, alignItems: "center", flexShrink: 0 }}>
                <span style={{ fontSize: 11, color: C.danger }}>Slett?</span>
                <Btn small onClick={() => handleDelete(doc)} style={{ background: C.danger }}>Ja</Btn>
                <Btn small secondary onClick={() => setConfirmDel(null)}>Nei</Btn>
              </div>
            ) : (
              <span onClick={() => setConfirmDel(doc.id)} style={{ color: C.danger, cursor: "pointer", fontSize: 12, flexShrink: 0 }}>Slett</span>
            )}
          </div>
        )) : <div style={{ color: C.textLight, fontSize: 13 }}>Ingen dokumenter lastet opp</div>}
    </div>
  );
}

function MeetingLog({ meetings, setModal, linkedType, linkedId }) {
  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "16px 18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}><div style={{ fontSize: 13, fontWeight: 600 }}>Møtelogg</div><Btn small onClick={() => setModal({ type: "meeting", linkedType, linkedId })}>+ Møte</Btn></div>
      {meetings.length > 0 ? meetings.map(m => (
        <div key={m.id} style={{ padding: "10px 0", borderBottom: `1px solid ${C.borderLight}` }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}><div style={{ display: "flex", gap: 8, alignItems: "center" }}><MeetingTypeBadge type={m.type} /><span style={{ fontSize: 13, color: C.textMuted }}>{new Date(m.date).toLocaleDateString("no-NO")}</span>{m.participants && <span style={{ fontSize: 12, color: C.textLight }}>med {m.participants}</span>}</div></div>
          {m.notes && <div style={{ marginTop: 6, fontSize: 13, color: C.text, lineHeight: 1.5, whiteSpace: "pre-wrap" }}>{m.notes}</div>}
        </div>
      )) : <div style={{ color: C.textLight, fontSize: 13 }}>Ingen møter registrert</div>}
    </div>
  );
}

// ── Contact Picker ──
function ContactPickerSection({ selContacts, setSelContacts, newContacts, setNewContacts, ncName, setNcName, ncCompany, setNcCompany, ncRole, setNcRole, ncEmail, setNcEmail, showPicker, setShowPicker, showNew, setShowNew, allContacts }) {
  const allSelIds = [...selContacts, ...newContacts.map(c => c.id)];
  const avail = allContacts.filter(c => !allSelIds.includes(c.id));
  const allL = [...selContacts.map(id => allContacts.find(c => c.id === id)).filter(Boolean), ...newContacts];

  const addNewC = () => { if (!ncName.trim()) return; const c = { id: uid(), name: ncName, company: ncCompany, role: ncRole, email: ncEmail, phone: "", notes: "" }; setNewContacts(p => [...p, c]); setNcName(""); setNcCompany(""); setNcRole(""); setNcEmail(""); setShowNew(false); };
  const removeSel = (id) => { setSelContacts(p => p.filter(x => x !== id)); setNewContacts(p => p.filter(c => c.id !== id)); };

  return (
    <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, padding: "14px 16px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: allL.length > 0 || showPicker || showNew ? 10 : 0 }}>
        <div style={{ fontSize: 12, color: C.textMuted, fontWeight: 500 }}>Kontakter</div>
        <div style={{ display: "flex", gap: 6 }}>
          {avail.length > 0 && <Btn small secondary onClick={() => { setShowPicker(!showPicker); setShowNew(false); }}>{showPicker ? "Lukk" : "+ Eksisterende"}</Btn>}
          <Btn small onClick={() => { setShowNew(!showNew); setShowPicker(false); }}>{showNew ? "Lukk" : "+ Ny kontakt"}</Btn>
        </div>
      </div>
      {allL.map(c => (
        <div key={c.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "7px 0", borderBottom: `1px solid ${C.borderLight}` }}>
          <div><span style={{ fontWeight: 500, fontSize: 13 }}>{c.name}</span>{c.company && <span style={{ color: C.textLight, fontSize: 12, marginLeft: 8 }}>{c.company}</span>}{newContacts.find(nc => nc.id === c.id) && <span style={{ fontSize: 10, color: C.teal, marginLeft: 6, padding: "1px 6px", background: C.tealSubtle, borderRadius: 4 }}>NY</span>}</div>
          <span onClick={() => removeSel(c.id)} style={{ color: C.danger, cursor: "pointer", fontSize: 12 }}>Fjern</span>
        </div>
      ))}
      {showPicker && <div style={{ marginTop: 8, background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, maxHeight: 160, overflow: "auto" }}>{avail.map(c => (
        <div key={c.id} onClick={() => { setSelContacts(p => [...p, c.id]); setShowPicker(false); }} style={{ padding: "8px 12px", cursor: "pointer", display: "flex", justifyContent: "space-between", borderBottom: `1px solid ${C.borderLight}`, fontSize: 13 }} onMouseOver={e => e.currentTarget.style.background = C.bg} onMouseOut={e => e.currentTarget.style.background = ""}>
          <span style={{ fontWeight: 500 }}>{c.name}</span><span style={{ color: C.textLight, fontSize: 12 }}>{c.company}</span>
        </div>))}</div>}
      {showNew && <div style={{ marginTop: 8, background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: 12 }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <input value={ncName} onChange={e => setNcName(e.target.value)} placeholder="Navn *" style={inS({ flex: 1, fontSize: 12, width: "auto" })} />
          <input value={ncCompany} onChange={e => setNcCompany(e.target.value)} placeholder="Selskap" style={inS({ flex: 1, fontSize: 12, width: "auto" })} />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={ncRole} onChange={e => setNcRole(e.target.value)} placeholder="Rolle" style={inS({ flex: 1, fontSize: 12, width: "auto" })} />
          <input value={ncEmail} onChange={e => setNcEmail(e.target.value)} placeholder="Email" style={inS({ flex: 1, fontSize: 12, width: "auto" })} />
          <Btn small onClick={addNewC}>Legg til</Btn>
        </div>
      </div>}
      {allL.length === 0 && !showPicker && !showNew && <div style={{ color: C.textLight, fontSize: 12, marginTop: 6 }}>Ingen kontakter lagt til</div>}
    </div>
  );
}

// ── Link Contact Modal ──
function LinkContactModal({ modal, setModal, batchAdd, updateItem, data }) {
  const [showNew, setShowNew] = useState(false);
  const [ncName, setNcName] = useState("");
  const [ncCompany, setNcCompany] = useState("");
  const [ncRole, setNcRole] = useState("");
  const [ncEmail, setNcEmail] = useState("");

  const existing = data[modal.linkedType].find(i => i.id === modal.linkedId)?.contactIds || [];
  const available = data.contacts.filter(c => !existing.includes(c.id));

  const createAndLink = () => {
    if (!ncName.trim()) return;
    const newContact = { id: uid(), name: ncName, company: ncCompany, role: ncRole, email: ncEmail, phone: "", notes: "" };
    batchAdd([{ type: "contacts", item: newContact }]);
    updateItem(modal.linkedType, modal.linkedId, { contactIds: [...existing, newContact.id] });
    setModal(null);
  };

  return (
    <Overlay close={() => setModal(null)} title="Koble kontakt">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <div style={{ fontSize: 13, color: C.textMuted }}>Velg eksisterende eller opprett ny</div>
        <Btn small onClick={() => setShowNew(!showNew)}>{showNew ? "Lukk" : "+ Ny kontakt"}</Btn>
      </div>
      {showNew && <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 8, padding: 12, marginBottom: 12 }}>
        <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <input value={ncName} onChange={e => setNcName(e.target.value)} placeholder="Navn *" style={inS({ flex: 1, fontSize: 12, width: "auto" })} />
          <input value={ncCompany} onChange={e => setNcCompany(e.target.value)} placeholder="Selskap" style={inS({ flex: 1, fontSize: 12, width: "auto" })} />
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <input value={ncRole} onChange={e => setNcRole(e.target.value)} placeholder="Rolle" style={inS({ flex: 1, fontSize: 12, width: "auto" })} />
          <input value={ncEmail} onChange={e => setNcEmail(e.target.value)} placeholder="Email" style={inS({ flex: 1, fontSize: 12, width: "auto" })} />
          <Btn small onClick={createAndLink}>Opprett & koble</Btn>
        </div>
      </div>}
      {available.length > 0 ? available.map(c => (
        <div key={c.id} onClick={() => { updateItem(modal.linkedType, modal.linkedId, { contactIds: [...existing, c.id] }); setModal(null); }}
          style={{ padding: "10px 12px", cursor: "pointer", borderBottom: `1px solid ${C.border}`, display: "flex", justifyContent: "space-between" }}
          onMouseOver={e => e.currentTarget.style.background = C.bg} onMouseOut={e => e.currentTarget.style.background = ""}>
          <span style={{ fontWeight: 500 }}>{c.name}</span><span style={{ color: C.textLight }}>{c.company}</span>
        </div>
      )) : !showNew && <div style={{ padding: 16, color: C.textLight }}>Ingen tilgjengelige kontakter. Klikk "+ Ny kontakt" for å opprette.</div>}
    </Overlay>
  );
}

// ── Modal ──
function Modal({ modal, setModal, batchAdd, updateItem, data }) {
  const [form, setForm] = useState({});
  const [selContacts, setSelContacts] = useState([]);
  const [newContacts, setNewContacts] = useState([]);
  const [showPicker, setShowPicker] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [ncName, setNcName] = useState("");
  const [ncCompany, setNcCompany] = useState("");
  const [ncRole, setNcRole] = useState("");
  const [ncEmail, setNcEmail] = useState("");
  const set = (k, v) => setForm(p => ({ ...p, [k]: v }));
  const subClasses = form.assetClass ? (ASSET_CLASSES[form.assetClass] || []) : [];

  if (modal.type === "link-contact") {
    return <LinkContactModal modal={modal} setModal={setModal} batchAdd={batchAdd} updateItem={updateItem} data={data} />;
  }

  const save = () => {
    const items = [];
    const createdIds = [];
    for (const c of newContacts) { items.push({ type: "contacts", item: c }); createdIds.push(c.id); }
    const contactIds = [...selContacts, ...createdIds];
    if (modal.type === "fund") items.push({ type: "funds", item: { id: uid(), name: form.name || "Uten navn", gp: form.gp || "", portfolio: form.portfolio || "LHS", assetClass: form.assetClass || "", subAssetClass: form.subAssetClass || "", strategy: form.strategy || "", vintage: form.vintage || "", targetSize: form.targetSize || "", targetSizeCurrency: form.targetSizeCurrency || "NOK", currency: form.currency || "NOK", indicatedAmount: form.indicatedAmount || "", committedAmount: form.committedAmount || "", geography: form.geography || "", status: form.status || "Received pitch", notes: form.notes || "", contactIds } });
    else if (modal.type === "case") items.push({ type: "cases", item: { id: uid(), name: form.name || "Uten navn", sector: form.sector || "", portfolio: form.portfolio || "LHS", assetClass: form.assetClass || "", subAssetClass: form.subAssetClass || "", dealType: form.dealType || "", strategy: form.strategy || "", geography: form.geography || "", status: form.status || "Received pitch", currency: form.currency || "NOK", indicatedAmount: form.indicatedAmount || "", investedAmount: form.investedAmount || "", investedToDate: form.investedToDate || "", notes: form.notes || "", contactIds } });
    else if (modal.type === "contact") items.push({ type: "contacts", item: { id: uid(), name: form.name || "Uten navn", company: form.company || "", role: form.role || "", email: form.email || "", phone: form.phone || "", notes: form.notes || "" } });
    else if (modal.type === "meeting") items.push({ type: "meetings", item: { id: uid(), date: form.date || new Date().toISOString().slice(0, 10), type: form.meetingType || "Møte", participants: form.participants || "", notes: form.notes || "", linkedType: modal.linkedType, linkedId: modal.linkedId, contactIds: [] } });
    batchAdd(items);
    setModal(null);
  };

  const cpsProps = { selContacts, setSelContacts, newContacts, setNewContacts, ncName, setNcName, ncCompany, setNcCompany, ncRole, setNcRole, ncEmail, setNcEmail, showPicker, setShowPicker, showNew, setShowNew, allContacts: data.contacts };

  return (
    <Overlay close={() => setModal(null)} title={modal.type === "fund" ? "Nytt fond" : modal.type === "case" ? "Ny case" : modal.type === "contact" ? "Ny kontakt" : "Nytt møte"}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "0 4px" }}>
        {modal.type === "fund" && <>
          <Field label="Fondnavn" value={form.name} onChange={v => set("name", v)} />
          <Field label="GP / Forvalter" value={form.gp} onChange={v => set("gp", v)} />
          <Row><Select label="Portefølje" value={form.portfolio} onChange={v => set("portfolio", v)} options={["LHS", "RHS"]} /><Select label="Asset class" value={form.assetClass} onChange={v => { set("assetClass", v); set("subAssetClass", ""); }} options={Object.keys(ASSET_CLASSES)} /></Row>
          {subClasses.length > 0 && <Select label="Sub-asset class" value={form.subAssetClass} onChange={v => set("subAssetClass", v)} options={subClasses} />}
          <Row>
            <Field label="Vintage" value={form.vintage} onChange={v => set("vintage", v)} />
            <div style={{ flex: 1, display: "flex", gap: 6 }}>
              <div style={{ flex: 1 }}><div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Target size</div><input value={form.targetSize || ""} onChange={e => set("targetSize", e.target.value)} placeholder="f.eks. 500m" style={inS({})} /></div>
              <div style={{ width: 80 }}><div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>Valuta</div><select value={form.targetSizeCurrency || "NOK"} onChange={e => set("targetSizeCurrency", e.target.value)} style={selS({})}>{CURRENCIES.map(c => <option key={c} value={c}>{c}</option>)}</select></div>
            </div>
          </Row>
          <Row><Select label="Valuta (commitment)" value={form.currency} onChange={v => set("currency", v)} options={CURRENCIES} /><Field label="Indicated beløp" value={form.indicatedAmount} onChange={v => set("indicatedAmount", v)} placeholder="f.eks. 50m" /><Field label="Committed beløp" value={form.committedAmount} onChange={v => set("committedAmount", v)} placeholder="f.eks. 50m" /></Row>
          <Row><Select label="Geografi" value={form.geography} onChange={v => set("geography", v)} options={GEOGRAPHIES} /><Select label="Status" value={form.status} onChange={v => set("status", v)} options={FUND_STATUSES} /></Row>
          <ContactPickerSection {...cpsProps} />
          <Field label="Strategi / Notater" value={form.notes} onChange={v => set("notes", v)} multiline />
        </>}
        {modal.type === "case" && <>
          <Field label="Selskapsnavn" value={form.name} onChange={v => set("name", v)} />
          <Field label="Sektor" value={form.sector} onChange={v => set("sector", v)} />
          <Row><Select label="Portefølje" value={form.portfolio} onChange={v => set("portfolio", v)} options={["LHS", "RHS"]} /><Select label="Asset class" value={form.assetClass} onChange={v => { set("assetClass", v); set("subAssetClass", ""); }} options={Object.keys(ASSET_CLASSES)} /></Row>
          {subClasses.length > 0 && <Select label="Sub-asset class" value={form.subAssetClass} onChange={v => set("subAssetClass", v)} options={subClasses} />}
          <Row><Field label="Deal type" value={form.dealType} onChange={v => set("dealType", v)} placeholder="Co-invest, Direct, etc." /><Field label="Strategi" value={form.strategy} onChange={v => set("strategy", v)} /></Row>
          <Row><Select label="Geografi" value={form.geography} onChange={v => set("geography", v)} options={GEOGRAPHIES} /><Select label="Status" value={form.status} onChange={v => set("status", v)} options={CASE_STATUSES} /></Row>
          <Row><Select label="Valuta" value={form.currency} onChange={v => set("currency", v)} options={CURRENCIES} /><Field label="Indicated beløp" value={form.indicatedAmount} onChange={v => set("indicatedAmount", v)} placeholder="f.eks. 50m" /></Row>
          <Row><Field label="Invested beløp" value={form.investedAmount} onChange={v => set("investedAmount", v)} placeholder="f.eks. 50m" /><Field label="Invested to date" value={form.investedToDate} onChange={v => set("investedToDate", v)} placeholder="f.eks. 30m" /></Row>
          <ContactPickerSection {...cpsProps} />
          <Field label="Notater" value={form.notes} onChange={v => set("notes", v)} multiline />
        </>}
        {modal.type === "contact" && <>
          <Field label="Navn" value={form.name} onChange={v => set("name", v)} />
          <Field label="Selskap" value={form.company} onChange={v => set("company", v)} />
          <Field label="Rolle" value={form.role} onChange={v => set("role", v)} />
          <Row><Field label="Email" value={form.email} onChange={v => set("email", v)} /><Field label="Telefon" value={form.phone} onChange={v => set("phone", v)} /></Row>
          <Field label="Notater" value={form.notes} onChange={v => set("notes", v)} multiline />
        </>}
        {modal.type === "meeting" && <>
          <Row><Field label="Dato" value={form.date || new Date().toISOString().slice(0, 10)} onChange={v => set("date", v)} type="date" /><Select label="Type" value={form.meetingType} onChange={v => set("meetingType", v)} options={MEETING_TYPES} /></Row>
          <Field label="Deltakere" value={form.participants} onChange={v => set("participants", v)} placeholder="Navn, navn, ..." />
          <Field label="Notater" value={form.notes} onChange={v => set("notes", v)} multiline />
        </>}
        <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 8 }}><Btn secondary onClick={() => setModal(null)}>Avbryt</Btn><Btn onClick={save}>Lagre</Btn></div>
      </div>
    </Overlay>
  );
}

function EditableNotes({ value, onSave }) {
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState(value);
  useEffect(() => setText(value), [value]);
  return (
    <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 10, padding: "16px 18px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 8 }}>
        <div style={{ fontSize: 13, fontWeight: 600 }}>Notater</div>
        {editing ? <Btn small onClick={() => { onSave(text); setEditing(false); }}>Lagre</Btn> : <Btn small secondary onClick={() => setEditing(true)}>Rediger</Btn>}
      </div>
      {editing ? <textarea value={text} onChange={e => setText(e.target.value)} style={{ width: "100%", minHeight: 100, background: C.bg, border: `1px solid ${C.border}`, borderRadius: 6, padding: 10, color: C.text, fontSize: 13, fontFamily: "inherit", resize: "vertical", outline: "none", boxSizing: "border-box" }} />
      : <div style={{ fontSize: 13, color: value ? C.text : C.textLight, whiteSpace: "pre-wrap", lineHeight: 1.5 }}>{value || "Ingen notater"}</div>}
    </div>
  );
}

function Overlay({ close, title, children }) {
  return (
    <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.35)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100 }} onMouseDown={e => { if (e.target === e.currentTarget) close(); }}>
      <div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 12, padding: "24px", width: 540, maxHeight: "85vh", overflow: "auto" }} onMouseDown={e => e.stopPropagation()}>
        <div style={{ fontSize: 17, fontWeight: 700, marginBottom: 20, color: C.text }}>{title}</div>
        {children}
      </div>
    </div>
  );
}

function Field({ label, value, onChange, multiline, type, placeholder }) {
  return (<div style={{ flex: 1 }}><div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>{label}</div>
    {multiline ? <textarea value={value || ""} onChange={e => onChange(e.target.value)} style={{ ...inS({}), minHeight: 80, resize: "vertical" }} placeholder={placeholder} />
    : <input type={type || "text"} value={value || ""} onChange={e => onChange(e.target.value)} style={inS({})} placeholder={placeholder} />}
  </div>);
}
function Select({ label, value, onChange, options }) {
  return (<div style={{ flex: 1 }}><div style={{ fontSize: 12, color: C.textMuted, marginBottom: 4 }}>{label}</div>
    <select value={value || ""} onChange={e => onChange(e.target.value)} style={selS({})}><option value="">Velg...</option>{options.map(o => <option key={o} value={o}>{o}</option>)}</select></div>);
}
function Row({ children }) { return <div style={{ display: "flex", gap: 12 }}>{children}</div>; }
function Btn({ children, onClick, secondary, small, style: extra }) { return <button onClick={onClick} style={{ padding: small ? "5px 12px" : "8px 16px", borderRadius: 8, border: secondary ? `1px solid ${C.border}` : "none", background: secondary ? "transparent" : C.teal, color: secondary ? C.textMuted : "#fff", fontSize: small ? 12 : 13, fontWeight: 600, cursor: "pointer", fontFamily: "inherit", transition: "all 0.15s", whiteSpace: "nowrap", ...extra }}>{children}</button>; }
function StatusBadge({ status }) { const color = STATUS_COLORS[status] || "#7a8e87"; return <span style={{ display: "inline-block", fontSize: 11, fontWeight: 600, padding: "3px 10px", borderRadius: 6, background: color + "18", color, border: `1px solid ${color}33` }}>{status}</span>; }
function PortfolioBadge({ value }) { const isLHS = value === "LHS"; return <span style={{ fontSize: 11, padding: "2px 8px", borderRadius: 4, fontWeight: 600, background: isLHS ? C.tealSubtle : "#e8d8f0", color: isLHS ? C.teal : "#7a5fa0" }}>{value || "—"}</span>; }
function MeetingTypeBadge({ type }) { const colors = { "Møte": C.teal, "Call": "#2d8a5e", "Email": "#d4a03c", "Konferanse": "#7a5fa0" }; const c = colors[type] || C.textLight; return <span style={{ fontSize: 11, fontWeight: 500, padding: "2px 8px", borderRadius: 4, background: c + "18", color: c }}>{type}</span>; }
function InfoCard({ label, value }) { return (<div style={{ background: C.card, border: `1px solid ${C.border}`, borderRadius: 8, padding: "12px 14px" }}><div style={{ fontSize: 11, color: C.textLight, textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>{label}</div><div style={{ fontSize: 14, fontWeight: 500, color: C.text }}>{value}</div></div>); }
function Th({ children }) { return <th style={{ textAlign: "left", padding: "10px 14px", fontSize: 11, fontWeight: 600, color: C.textLight, textTransform: "uppercase", letterSpacing: "0.05em" }}>{children}</th>; }
function Td({ children, bold, colSpan, style: xs }) { return <td colSpan={colSpan} style={{ padding: "10px 14px", fontSize: 13, fontWeight: bold ? 600 : 400, ...xs }}>{children}</td>; }
