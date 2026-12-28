import { useState } from "react";
import { Activity, Bot, ChevronDown, Command, Cpu, FolderOpen, Globe2, MessageSquare, Plus, Send, Settings2, ShieldCheck, Sparkles, Workflow, X } from "lucide-react";
import { starterProviders } from "./core/providers/registry";
import type { ChatMessage, ProviderProfile } from "./core/providers/types";

type Page = "chat" | "agents" | "activity" | "settings";

export default function App() {
  const [page, setPage] = useState<Page>("chat");
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [provider, setProvider] = useState<ProviderProfile>(starterProviders[1]);
  const [profiles, setProfiles] = useState(starterProviders);
  const [draft, setDraft] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([
    { id: "welcome", role: "assistant", content: "سلام! من KORA هستم. هنوز در مرحله راه‌اندازی اولیه‌ام، اما به‌زودی می‌تونم با مدل‌های مختلف کار کنم و وظایف روزمره‌ات رو انجام بدم.\n\nاز بخش تنظیمات می‌تونی Provider موردنظرت رو انتخاب کنی.", createdAt: Date.now() }
  ]);

  function sendMessage() {
    const value = draft.trim();
    if (!value) return;
    setMessages((old) => [...old, { id: crypto.randomUUID(), role: "user", content: value, createdAt: Date.now() }]);
    setDraft("");
  }

  function updateProfile(id: string, patch: Partial<ProviderProfile>) {
    setProfiles((all) => all.map((p) => p.id === id ? { ...p, ...patch } : p));
    if (provider.id === id) setProvider((p) => ({ ...p, ...patch }));
  }

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Sparkles size={19}/></div><div><div className="brand-name">KORA <span>AI</span></div><div className="brand-sub">PERSONAL INTELLIGENCE</div></div></div>
      <button className="new-chat" onClick={() => { setPage("chat"); setMessages([]); }}><Plus size={16}/> گفت‌وگوی جدید <span>⌘ K</span></button>
      <div className="nav-label">WORKSPACE</div>
      <nav>
        <NavButton active={page === "chat"} onClick={() => setPage("chat")} icon={<MessageSquare size={17}/>} label="گفت‌وگو"/>
        <NavButton active={page === "agents"} onClick={() => setPage("agents")} icon={<Workflow size={17}/>} label="ایجنت‌ها"/>
        <NavButton active={page === "activity"} onClick={() => setPage("activity")} icon={<Activity size={17}/>} label="فعالیت‌ها"/>
      </nav>
      <div className="sidebar-bottom">
        <div className="local-card"><div className="local-dot"/><div><b>محیط محلی</b><small>آماده پیکربندی</small></div><ShieldCheck size={16}/></div>
        <button className="nav-button settings-link" onClick={() => { setPage("settings"); setSettingsOpen(true); }}><Settings2 size={17}/> تنظیمات</button>
        <div className="user-row"><div className="avatar">K</div><div><b>فضای شخصی</b><small>KORA AI · v0.1.0</small></div><ChevronDown size={15}/></div>
      </div>
    </aside>

    <main className="main-panel">
      <header className="topbar">
        <div className="crumb"><span>Workspace</span><span className="slash">/</span><b>{pageLabel(page)}</b></div>
        <div className="top-actions"><div className="status-pill"><span/> سیستم آماده</div><button className="icon-button" title="تنظیمات" onClick={() => setSettingsOpen(true)}><Settings2 size={18}/></button></div>
      </header>

      {page === "chat" && <section className="chat-page">
        <div className="chat-heading"><div><div className="eyebrow"><span className="eyebrow-line"/> YOUR PERSONAL AI</div><h1>درود، آماده‌ای؟</h1><p>فکر کن، برنامه‌ریزی کن و کارها رو به KORA بسپار.</p></div><div className="model-select"><div className="model-icon"><Cpu size={16}/></div><div><small>مدل انتخاب‌شده</small><b>{provider.name}</b></div><ChevronDown size={15}/></div></div>
        <div className="conversation">
          {messages.map((m) => <div className={`message ${m.role}`} key={m.id}><div className="message-avatar">{m.role === "assistant" ? <Sparkles size={16}/> : "M"}</div><div className="message-body"><div className="message-meta">{m.role === "assistant" ? "KORA" : "YOU"} <span>{new Date(m.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span></div><div className="message-content">{m.content}</div></div></div>)}
        </div>
        <div className="composer-wrap"><div className="composer"><textarea value={draft} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); } }} placeholder="از KORA چیزی بپرس یا کاری بخواه..." rows={2}/><div className="composer-tools"><div className="composer-hints"><span><Command size={12}/> Enter برای ارسال</span><span>Shift + Enter خط جدید</span></div><button className="send-button" onClick={sendMessage} disabled={!draft.trim()}><Send size={16}/></button></div></div><div className="privacy-note"><ShieldCheck size={12}/> کنترل داده‌ها و دسترسی‌ها در اختیار توست.</div></div>
      </section>}

      {page === "agents" && <EmptyPage icon={<Workflow size={22}/>} title="ایجنت‌ها" desc="در فاز بعد، می‌تونی ایجنت‌های تخصصی برای کارهای مختلف بسازی." />}
      {page === "activity" && <EmptyPage icon={<Activity size={22}/>} title="مرکز فعالیت‌ها" desc="تاریخچه اجرای وظایف، زمان‌بندی‌ها و گزارش‌ها اینجا نمایش داده می‌شن." />}
      {page === "settings" && <EmptyPage icon={<Settings2 size={22}/>} title="تنظیمات KORA" desc="مدیریت مدل‌ها، حافظه، دسترسی‌ها و یکپارچه‌سازی‌ها." onClick={() => setSettingsOpen(true)} />}
    </main>

    {settingsOpen && <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) setSettingsOpen(false); }}>
      <section className="settings-modal">
        <div className="modal-header"><div><div className="eyebrow">CONFIGURATION</div><h2>تنظیمات هوش مصنوعی</h2><p>مغز KORA رو انتخاب و مدیریت کن.</p></div><button className="icon-button" onClick={() => setSettingsOpen(false)}><X size={18}/></button></div>
        <div className="settings-content"><div className="settings-section-title">AI PROVIDERS <span>{profiles.length} PROVIDERS</span></div>
          {profiles.map((p) => <div className={`provider-card ${provider.id === p.id ? "selected" : ""}`} key={p.id} onClick={() => setProvider(p)}>
            <div className="provider-logo">{p.kind === "gemini" ? <Sparkles size={18}/> : p.kind === "ollama" ? <Cpu size={18}/> : <Globe2 size={18}/>}</div>
            <div className="provider-info"><b>{p.name}</b><small>{p.kind === "ollama" ? "مدل‌های محلی روی دستگاه" : p.kind === "gemini" ? "Google AI Studio API" : "سرویس‌های سازگار با OpenAI API"}</small><div className="provider-model">مدل: {p.model}</div></div>
            <div className="provider-right">{p.enabled ? <span className="connected">فعال</span> : <span className="not-connected">پیکربندی نشده</span>}<span className={`radio ${provider.id === p.id ? "checked" : ""}`}/></div>
          </div>)}
          <div className="settings-section-title key-title">تنظیمات پروفایل انتخاب‌شده</div>
          <label className="field-label">نام مدل</label><input className="field" value={provider.model} onChange={(e) => { const v = e.target.value; setProvider((p) => ({ ...p, model: v })); updateProfile(provider.id, { model: v }); }}/>
          {provider.kind !== "gemini" && <><label className="field-label">Base URL</label><input className="field" value={provider.baseUrl ?? ""} onChange={(e) => { const v = e.target.value; setProvider((p) => ({ ...p, baseUrl: v })); updateProfile(provider.id, { baseUrl: v }); }}/></>}
          <div className="notice"><ShieldCheck size={15}/><span>در نسخه فعلی این صفحه نمای اولیه تنظیماته. اتصال واقعی و ذخیره امن API Key در فاز اتصال Provider پیاده‌سازی می‌شه؛ کلیدها نباید در مرورگر یا localStorage ذخیره بشن.</span></div>
        </div>
        <div className="modal-footer"><button className="secondary-button" onClick={() => setSettingsOpen(false)}>بستن</button><button className="primary-button" onClick={() => setSettingsOpen(false)}>ذخیره انتخاب موقت</button></div>
      </section>
    </div>}
  </div>;
}

function NavButton({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return <button className={`nav-button ${active ? "active" : ""}`} onClick={onClick}>{icon}{label}</button>;
}
function EmptyPage({ icon, title, desc, onClick }: { icon: React.ReactNode; title: string; desc: string; onClick?: () => void }) {
  return <div className="empty-page"><div className="empty-icon">{icon}</div><h2>{title}</h2><p>{desc}</p>{onClick && <button className="primary-button" onClick={onClick}>باز کردن تنظیمات</button>}</div>;
}
function pageLabel(page: Page) { return ({ chat: "گفت‌وگو", agents: "ایجنت‌ها", activity: "فعالیت‌ها", settings: "تنظیمات" })[page]; }
