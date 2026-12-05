import { useEffect, useMemo, useState } from "react";
import { supabase, configured, money, statusLabel, statuses, type Lead, type Profile } from "./lib";
import { Activity, ArrowRight, BarChart3, BriefcaseBusiness, CircleDollarSign, ClipboardList, Download, LayoutDashboard, LogOut, Plus, Search, ShieldCheck, Users, X, Trash2, BriefcaseBusiness } from "lucide-react";

type Tab = "dashboard" | "leads" | "team" | "commissions" | "activity";
const emptyForm = { company:"", contact_name:"", email:"", phone:"", service:"Site vitrine", estimated_value:"1000", source:"Instagram", notes:"" };

export default function App() {
  const [session,setSession] = useState<any>(null);
  const [profile,setProfile] = useState<Profile|null>(null);
  const [leads,setLeads] = useState<Lead[]>([]);
  const [team,setTeam] = useState<Profile[]>([]);
  const [events,setEvents] = useState<any[]>([]);
  const [tab,setTab] = useState<Tab>("dashboard");
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [email,setEmail] = useState("");
  const [password,setPassword] = useState("");
  const [search,setSearch] = useState("");
  const [filter,setFilter] = useState("all");
  const [showForm,setShowForm] = useState(false);
  const [form,setForm] = useState(emptyForm);
  const [saving,setSaving] = useState(false);
  const [toast,setToast] = useState("");

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 3500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!error) return;
    const timer = window.setTimeout(() => setError(""), 8000);
    return () => window.clearTimeout(timer);
  }, [error]);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((_event,s) => setSession(s));
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!supabase || !session?.user) { setProfile(null); setLeads([]); setTeam([]); setLoading(false); return; }
    let alive = true;
    (async () => {
      setLoading(true); setError("");
      const {data:p,error:pe} = await supabase!.from("profiles").select("*").eq("id",session.user.id).single();
      if (pe) { if(alive) setError("Profil introuvable. Vérifie que le profil a été créé dans Supabase."); setLoading(false); return; }
      if (!alive) return;
      setProfile(p as Profile);
      await refresh(p as Profile);
      if (alive) setLoading(false);
    })();
    return () => { alive = false; };
  }, [session?.user?.id]);

  async function refresh(p=profile) {
    if (!supabase || !p) return;
    const [{data:l,error:le},{data:a}] = await Promise.all([
      supabase.from("leads").select("*").order("created_at",{ascending:false}),
      supabase.from("activity_log").select("*").order("created_at",{ascending:false}).limit(30)
    ]);
    if (le) setError(le.message);
    setLeads((l||[]) as Lead[]); setEvents(a||[]);
    if (p.role==="admin") {
      const {data:t} = await supabase.from("profiles").select("*").order("created_at",{ascending:true});
      setTeam((t||[]) as Profile[]);
    }
  }

  async function signIn(e:React.FormEvent) {
    e.preventDefault(); if(!supabase) return;
    setSaving(true); setError("");
    const {error} = await supabase.auth.signInWithPassword({email,password});
    if(error) setError(error.message);
    setSaving(false);
  }
  async function signOut() { await supabase?.auth.signOut(); setSession(null); setProfile(null); }

  async function createLead(e:React.FormEvent) {
    e.preventDefault(); if(!supabase || !profile) return;
    setSaving(true); setError("");
    const payload = {
      ...form, estimated_value: Number(form.estimated_value)||0,
      assigned_to: profile.role==="admin" ? (form as any).assigned_to || profile.id : profile.id
    };
    const {error} = await supabase.from("leads").insert(payload);
    if(error) setError(error.message);
    else { setShowForm(false); setForm(emptyForm); setToast("Prospect ajouté."); await refresh(); }
    setSaving(false);
  }

  async function updateStatus(lead:Lead,status:string) {
    if(!supabase || !profile) return;
    if(profile.role!=="admin" && ["won","lost"].includes(status)) {
      setError("Seul l'administrateur peut confirmer une vente ou clôturer un prospect."); return;
    }
    const {error} = await supabase.rpc("update_lead_status", { p_lead_id: lead.id, p_status: status });
    if(error) setError(error.message); else { setToast("Statut mis à jour."); await refresh(); }
  }

  async function assignLead(leadId:string,userId:string) {
    if(!supabase || profile?.role!=="admin") return;
    const {error} = await supabase.rpc("assign_lead", { p_lead_id: leadId, p_assigned_to: userId });
    if(error) setError(error.message); else { setToast("Prospect attribué."); await refresh(); }
  }

  async function deleteLead(lead:Lead) {
    if(!supabase || profile?.role!=="admin") return;
    const confirmed = window.confirm(`Supprimer définitivement ${lead.company} ?\n\nCette action est irréversible.`);
    if(!confirmed) return;
    setSaving(true);
    const {error} = await supabase.rpc("delete_lead", { p_lead_id: lead.id });
    if(error) setError(error.message);
    else { setToast(`${lead.company} a été supprimée.`); await refresh(); }
    setSaving(false);
  }

  async function exportCsv() {
    const rows = leads.map(l=>[l.company,l.contact_name,l.email||"",l.phone||"",l.service,l.estimated_value,l.source,statusLabel[l.status]||l.status,l.assigned_to,l.created_at]);
    const csv = [["Entreprise","Contact","Email","Téléphone","Service","Valeur estimée","Source","Statut","Commercial","Créé le"],...rows]
      .map(row=>row.map(v=>`"${String(v??"").replaceAll('"','""')}"`).join(";")).join("\n");
    const url=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a"); a.href=url; a.download="leadflow-prospects.csv"; a.click(); URL.revokeObjectURL(url);
  }

  const won = leads.filter(l=>l.status==="won");
  const revenue = won.reduce((s,l)=>s+Number(l.estimated_value||0),0);
  const conversion = leads.length ? Math.round(won.length/leads.length*100) : 0;
  const visible = useMemo(()=>leads.filter(l=>(filter==="all"||l.status===filter) &&
    `${l.company} ${l.contact_name} ${l.email||""}`.toLowerCase().includes(search.toLowerCase())),[leads,filter,search]);
  const commissionRate = (userId:string) => {
    const count=won.filter(l=>l.assigned_to===userId).length;
    return count>=100?.20:count>=50?.15:.10;
  };
  const commissionFor = (userId:string) => won.filter(l=>l.assigned_to===userId).reduce((s,l)=>s+Number(l.estimated_value||0)*commissionRate(userId),0);
  const nameOf = (id:string) => team.find(t=>t.id===id)?.full_name || team.find(t=>t.id===id)?.email || "Commercial";
  const setField = (k:string,v:string) => setForm(f=>({...f,[k]:v}));

  if (!configured) return <SetupScreen />;
  if (!session) return <div className="auth-shell"><div className="auth-card"><div className="brand-mark"><BriefcaseBusiness size={21} strokeWidth={2.1}/></div><div className="eyebrow">SALES WORKSPACE</div><h1>Bienvenue sur LeadFlow.</h1><p className="muted">Connecte-toi à ton espace commercial sécurisé.</p><form onSubmit={signIn} className="form-stack"><label>Email<input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="toi@entreprise.com"/></label><label>Mot de passe<input type="password" required value={password} onChange={e=>setPassword(e.target.value)} placeholder="••••••••"/></label>{error&&<div className="alert">{error}</div>}<button className="primary full" disabled={saving}>{saving?"Connexion…":"Se connecter"} <ArrowRight size={16}/></button></form><p className="tiny muted">Accès sur invitation uniquement. Demande à l'administrateur de créer ton compte.</p></div></div>;

  if (loading) return <div className="loading">Chargement de LeadFlow…</div>;
  if (!profile) return <div className="loading"><div className="alert">{error||"Profil indisponible."}</div><button className="ghost" onClick={signOut}>Se déconnecter</button></div>;

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><BriefcaseBusiness size={21} strokeWidth={2.1}/></div><div><b>LeadFlow</b><small>Sales workspace</small></div></div>
      <div className="side-label">WORKSPACE</div>
      <nav>
        <Nav active={tab==="dashboard"} icon={<LayoutDashboard/>} label="Vue d'ensemble" onClick={()=>setTab("dashboard")}/>
        <Nav active={tab==="leads"} icon={<Users/>} label="Prospects" count={leads.length} onClick={()=>setTab("leads")}/>
        {profile.role==="admin"&&<Nav active={tab==="team"} icon={<BriefcaseBusiness/>} label="Équipe" onClick={()=>setTab("team")}/>}
        <Nav active={tab==="commissions"} icon={<CircleDollarSign/>} label="Commissions" onClick={()=>setTab("commissions")}/>
        <Nav active={tab==="activity"} icon={<Activity/>} label="Activité" onClick={()=>setTab("activity")}/>
      </nav>
      <div className="sidebar-bottom"><div className="user-chip"><div className="avatar">{(profile.full_name||profile.email||"U").slice(0,1).toUpperCase()}</div><div className="user-meta"><b>{profile.full_name||profile.email}</b><small>{profile.role==="admin"?"Administrateur":"Apporteur d'affaires"}</small></div></div><button className="logout" onClick={signOut}><LogOut size={16}/> Déconnexion</button></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="eyebrow">LEADFLOW / {tab.toUpperCase()}</span><h2>{tab==="dashboard"?"Vue d'ensemble":tab==="leads"?"Prospects":tab==="team"?"Équipe commerciale":tab==="commissions"?"Commissions":"Journal d'activité"}</h2></div><div className="top-actions"><span className="status-pill"><i/> Bêta privée</span><button className="icon-btn" title="Actualiser" onClick={()=>refresh()}><Activity size={17}/></button></div></header>
      {error&&<div className="alert global-alert">{error}<button onClick={()=>setError("")}><X size={15}/></button></div>}
      {toast&&<div className="toast" onClick={()=>setToast("")}>{toast}</div>}
      {tab==="dashboard"&&<section className="content">
        <div className="welcome"><div><div className="eyebrow">TON ESPACE DE PILOTAGE</div><h1>Bonjour{profile.full_name?`, ${profile.full_name.split(" ")[0]}`:""} 👋</h1><p className="muted">Voici les chiffres de ton activité commerciale.</p></div><button className="primary" onClick={()=>{setTab("leads");setShowForm(true)}}><Plus size={17}/> Nouveau prospect</button></div>
        <div className="stats-grid"><Stat label="Chiffre d'affaires gagné" value={money(revenue)} icon={<CircleDollarSign/>} tone="violet"/><Stat label="Prospects" value={String(leads.length)} icon={<Users/>} tone="blue"/><Stat label="Ventes gagnées" value={String(won.length)} icon={<CheckCircle2/>} tone="green"/><Stat label="Conversion" value={`${conversion}%`} icon={<BarChart3/>} tone="amber"/></div>
        <div className="two-col"><div className="panel"><div className="panel-head"><div><h3>Pipeline commercial</h3><p>Répartition des prospects par étape</p></div><ClipboardList size={19}/></div>{statuses.map(s=><div className="pipeline-row" key={s}><div className="pipeline-label"><span>{statusLabel[s]}</span><b>{leads.filter(l=>l.status===s).length}</b></div><div className="bar"><i style={{width:`${leads.length?leads.filter(l=>l.status===s).length/leads.length*100:0}%`}}/></div></div>)}</div>
        <div className="panel"><div className="panel-head"><div><h3>Derniers prospects</h3><p>Les dernières entrées</p></div><button className="text-btn" onClick={()=>setTab("leads")}>Tout voir →</button></div>{leads.slice(0,5).map(l=><div className="mini-lead" key={l.id}><div className="avatar">{l.company.slice(0,1).toUpperCase()}</div><div className="mini-info"><b>{l.company}</b><small>{l.service} · {profile.role==="admin"?nameOf(l.assigned_to):"Ton prospect"}</small></div><Status value={l.status}/></div>)}{!leads.length&&<Empty text="Aucun prospect pour le moment."/>}</div></div>
      </section>}
      {tab==="leads"&&<section className="content"><div className="section-head"><div><h1>Prospects</h1><p className="muted">Centralise les opportunités et suis chaque étape.</p></div><div className="button-row"><button className="ghost" onClick={exportCsv}><Download size={16}/> Export CSV</button><button className="primary" onClick={()=>setShowForm(!showForm)}><Plus size={17}/> Ajouter</button></div></div>
        {showForm&&<form className="panel form-grid" onSubmit={createLead}><div className="panel-head span-2"><h3>Nouveau prospect</h3><button type="button" className="icon-btn" onClick={()=>setShowForm(false)}><X/></button></div>
          <label>Entreprise *<input required value={form.company} onChange={e=>setField("company",e.target.value)}/></label><label>Nom du contact *<input required value={form.contact_name} onChange={e=>setField("contact_name",e.target.value)}/></label>
          <label>Email<input type="email" value={form.email} onChange={e=>setField("email",e.target.value)}/></label><label>Téléphone<input value={form.phone} onChange={e=>setField("phone",e.target.value)}/></label>
          <label>Prestation<select value={form.service} onChange={e=>setField("service",e.target.value)}>{["Site vitrine","Site e-commerce","Refonte web","Automatisation","Développement sur mesure","Autre"].map(x=><option>{x}</option>)}</select></label><label>Valeur estimée (€)<input type="number" min="0" step="0.01" value={form.estimated_value} onChange={e=>setField("estimated_value",e.target.value)}/></label>
          <label>Source<select value={form.source} onChange={e=>setField("source",e.target.value)}>{["Instagram","TikTok","Téléphone","Email","Site web","Recommandation","Autre"].map(x=><option>{x}</option>)}</select></label>
          {profile.role==="admin"&&<label>Attribuer à<select value={(form as any).assigned_to||profile.id} onChange={e=>setForm(f=>({...f,assigned_to:e.target.value}))}>{team.filter(t=>t.role==="rep").map(t=><option value={t.id}>{t.full_name||t.email}</option>)}</select></label>}
          <label className="span-2">Notes<textarea rows={3} value={form.notes} onChange={e=>setField("notes",e.target.value)} placeholder="Besoin, contexte, prochaine action…"/></label>
          <div className="span-2 form-actions"><button className="ghost" type="button" onClick={()=>setShowForm(false)}>Annuler</button><button className="primary" disabled={saving}>{saving?"Enregistrement…":"Enregistrer le prospect"}</button></div>
        </form>}
        <div className="toolbar"><div className="search"><Search size={17}/><input placeholder="Rechercher une entreprise, un contact…" value={search} onChange={e=>setSearch(e.target.value)}/></div><select value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">Tous les statuts</option>{statuses.map(s=><option value={s}>{statusLabel[s]}</option>)}</select></div>
        <div className="panel table-panel"><div className="table-wrap"><table><thead><tr><th>ENTREPRISE</th><th>PRESTATION</th><th>VALEUR</th><th>COMMERCIAL</th><th>STATUT</th><th>ÉTAPE</th><th>SUPPRIMER</th></tr></thead><tbody>{visible.map(l=><tr key={l.id}><td><b>{l.company}</b><small>{l.contact_name} · {l.email||"—"}</small></td><td>{l.service}</td><td>{money(Number(l.estimated_value))}</td><td>{profile.role==="admin"?<select className="inline-select" value={l.assigned_to} onChange={e=>assignLead(l.id,e.target.value)}>{team.filter(t=>t.role==="rep").map(t=><option value={t.id}>{t.full_name||t.email}</option>)}</select>:profile.full_name||"Moi"}</td><td><Status value={l.status}/></td><td><select className="inline-select" value={l.status} onChange={e=>updateStatus(l,e.target.value)}>{statuses.filter(s=>profile.role==="admin"||!["won","lost"].includes(s)).map(s=><option value={s}>{statusLabel[s]}</option>)}</select></td><td>{profile.role==="admin"&&<button className="delete-btn" title="Supprimer ce prospect" aria-label={`Supprimer ${l.company}`} onClick={()=>deleteLead(l)} disabled={saving}><Trash2 size={16}/></button>}</td></tr>)}</tbody></table>{!visible.length&&<Empty text="Aucun prospect trouvé."/>}</div></div>
        <div className="mobile-lead-list">{visible.map(l=><article className="mobile-lead-card" key={l.id}><div className="mobile-lead-top"><div><b>{l.company}</b><small>{l.contact_name}</small></div><Status value={l.status}/></div><div className="mobile-lead-meta"><span>{l.service}</span><b>{money(Number(l.estimated_value))}</b></div><div className="mobile-lead-meta"><span>{l.email||l.phone||"Aucun contact renseigné"}</span>{profile.role==="admin"&&<button className="delete-btn" onClick={()=>deleteLead(l)} disabled={saving}><Trash2 size={16}/> Supprimer</button>}</div>{profile.role==="admin"&&<label className="mobile-assignee">Commercial<select value={l.assigned_to} onChange={e=>assignLead(l.id,e.target.value)}>{team.filter(t=>t.role==="rep").map(t=><option value={t.id}>{t.full_name||t.email}</option>)}</select></label>}<label className="mobile-assignee">Étape<select value={l.status} onChange={e=>updateStatus(l,e.target.value)}>{statuses.filter(st=>profile.role==="admin"||!["won","lost"].includes(st)).map(st=><option value={st}>{statusLabel[st]}</option>)}</select></label></article>)}{!visible.length&&<div className="mobile-lead-card"><Empty text="Aucun prospect trouvé."/></div>}</div>
      </section>}
      {tab==="team"&&profile.role==="admin"&&<section className="content"><div className="section-head"><div><h1>Équipe commerciale</h1><p className="muted">Les comptes sont créés depuis le tableau de bord Supabase, puis apparaissent ici.</p></div></div><div className="panel table-panel"><table><thead><tr><th>MEMBRE</th><th>RÔLE</th><th>PROSPECTS</th><th>VENTES</th><th>COMMISSIONS ESTIMÉES</th></tr></thead><tbody>{team.map(t=><tr><td><b>{t.full_name||"Sans nom"}</b><small>{t.email}</small></td><td><Status value={t.role==="admin"?"qualified":"new"} label={t.role==="admin"?"Administrateur":"Apporteur"}/></td><td>{leads.filter(l=>l.assigned_to===t.id).length}</td><td>{won.filter(l=>l.assigned_to===t.id).length}</td><td><b>{money(commissionFor(t.id))}</b></td></tr>)}</tbody></table></div><div className="panel note-panel"><ShieldCheck/><div><b>Accès sur invitation</b><p>Dans Supabase → Authentication → Users, utilise « Invite user » pour créer les comptes de tes apporteurs. Le rôle par défaut est apporteur. Ne donne jamais le rôle admin à un commercial.</p></div></div></section>}
      {tab==="commissions"&&<section className="content"><div className="section-head"><div><h1>Commissions</h1><p className="muted">Calculées sur les ventes confirmées par l'administrateur.</p></div></div><div className="stats-grid"><Stat label="Commissions estimées" value={money(profile.role==="admin"?team.reduce((s,t)=>s+commissionFor(t.id),0):commissionFor(profile.id))} icon={<CircleDollarSign/>} tone="green"/><Stat label="Barème actuel" value={`${commissionRate(profile.id)*100}%`} icon={<BarChart3/>} tone="violet"/></div><div className="panel"><div className="panel-head"><div><h3>Barème de commission</h3><p>Progression selon le nombre de ventes gagnées par apporteur.</p></div></div><div className="tiers"><div><b>10 %</b><span>De 0 à 49 ventes</span></div><div><b>15 %</b><span>De 50 à 99 ventes</span></div><div><b>20 %</b><span>À partir de 100 ventes</span></div></div><p className="tiny muted">Le barème est un paramétrage provisoire. Définis dans un contrat si les seuils sont calculés sur la durée totale de la collaboration ou par période. Le montant affiché est une estimation, pas un ordre de paiement.</p></div><div className="panel table-panel"><table><thead><tr><th>VENTE</th><th>COMMERCIAL</th><th>MONTANT</th><th>TAUX</th><th>COMMISSION</th></tr></thead><tbody>{won.filter(l=>profile.role==="admin"||l.assigned_to===profile.id).map(l=><tr><td>{l.company}</td><td>{profile.role==="admin"?nameOf(l.assigned_to):"Moi"}</td><td>{money(Number(l.estimated_value))}</td><td>{commissionRate(l.assigned_to)*100}%</td><td><b>{money(Number(l.estimated_value)*commissionRate(l.assigned_to))}</b></td></tr>)}</tbody></table>{!won.length&&<Empty text="Aucune vente confirmée."/>}</div></section>}
      {tab==="activity"&&<section className="content"><div className="section-head"><div><h1>Journal d'activité</h1><p className="muted">Historique des actions enregistrées dans le CRM.</p></div></div><div className="panel activity-list">{events.map(ev=><div className="activity-item"><div className="activity-icon"><Activity size={17}/></div><div><b>{ev.description}</b><small>{new Date(ev.created_at).toLocaleString("fr-FR")}</small></div></div>)}{!events.length&&<Empty text="Aucune activité enregistrée."/>}</div></section>}
      <footer>LEADFLOW © {new Date().getFullYear()} <span>Beta privée · Données hébergées dans ton projet Supabase</span></footer>
    </main>
  </div>;
}

function Nav({active,icon,label,count,onClick}:any){return <button className={`nav-item ${active?"active":""}`} onClick={onClick}>{icon}<span>{label}</span>{count!==undefined&&<small>{count}</small>}</button>}
function Stat({label,value,icon,tone}:any){return <div className="stat-card"><div className={`stat-icon ${tone}`}>{icon}</div><div><small>{label}</small><strong>{value}</strong></div></div>}
function Status({value,label}:any){const text=label||statusLabel[value]||value;return <span className={`badge badge-${value}`}>{text}</span>}
function Empty({text}:any){return <div className="empty"><Users size={22}/><p>{text}</p></div>}
function SetupScreen(){return <div className="auth-shell"><div className="auth-card setup-card"><div className="brand-mark"><BriefcaseBusiness size={21} strokeWidth={2.1}/></div><div className="eyebrow">PREMIÈRE CONFIGURATION</div><h1>Connecte ton espace LeadFlow.</h1><p className="muted">Les identifiants Supabase ne sont pas encore configurés. Suis le guide README pour créer ton projet gratuit, exécuter le schéma SQL et renseigner le fichier .env.</p><div className="setup-steps"><div><b>01</b><span>Créer le projet Supabase</span></div><div><b>02</b><span>Exécuter supabase/schema.sql</span></div><div><b>03</b><span>Configurer .env</span></div><div><b>04</b><span>Créer ton compte administrateur</span></div></div><p className="tiny muted">Aucune donnée n'est envoyée tant que tu n'as pas configuré tes propres clés.</p></div></div>}
