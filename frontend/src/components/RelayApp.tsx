"use client";

import React, { useEffect, useState } from "react";
import {
  Bell,
  BookOpen,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Compass,
  Database,
  FileBarChart2,
  FlaskConical,
  HelpCircle,
  Home,
  LayoutDashboard,
  Menu,
  Moon,
  PlayCircle,
  RotateCcw,
  Settings,
  Sparkles,
  Sun,
  TrendingUp,
  User,
  X,
} from "lucide-react";
import { AskRelayPanel } from "@/components/AskRelayPanel";
import { InspectorDrawer } from "@/components/InspectorDrawer";
import { SidebarDatasetUploaders } from "@/components/SidebarDatasetUploaders";
import { DataWorkspaceView } from "@/components/views/DataWorkspaceView";
import { DecisionsView } from "@/components/views/DecisionsView";
import { ForecastRiskView } from "@/components/views/ForecastRiskView";
import { IntegrationsView } from "@/components/views/IntegrationsView";
import { OverviewView } from "@/components/views/OverviewView";
import { ProblemNotebookView } from "@/components/views/ProblemNotebookView";
import { ReportsView } from "@/components/views/ReportsView";
import { ScenarioLabView } from "@/components/views/ScenarioLabView";
import { api, getStoredToken, setStoredToken } from "@/lib/api";
import { t } from "@/lib/i18n";
import type {
  InspectorTarget,
  Locale,
  Role,
  ScenarioInput,
  SimulationResult,
  UniversalDatasetKind,
  UniversalDisruptionAnalysis,
  UserOut,
} from "@/lib/types";

type NavKey =
  | "notebook"
  | "overview"
  | "scenario"
  | "decisions"
  | "forecast"
  | "data"
  | "integrations"
  | "reports";

const DRAFT_STORAGE_KEY = "relay_problem_draft";

export function RelayApp() {
  const [user, setUser] = useState<UserOut | null>(null);
  const [authChecked, setAuthChecked] = useState(false);
  const [showAuthPanel, setShowAuthPanel] = useState(false);
  const [postAuthNav, setPostAuthNav] = useState<NavKey>("notebook");

  // Preserved problem draft across sign-in
  const [draftText, setDraftText] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return window.localStorage.getItem(DRAFT_STORAGE_KEY) || "";
  });
  const [draftAssumptions, setDraftAssumptions] = useState<Record<string, unknown>>({});
  const [activeCaseId, setActiveCaseId] = useState<string | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);

  // Login / Register form state
  const [authTab, setAuthTab] = useState<"login" | "register">("login");
  const [orgName, setOrgName] = useState("");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState<string | null>(null);

  // App state: opens FIRST on the Planner's Notebook!
  const [nav, setNav] = useState<NavKey>("notebook");
  const [locale, setLocale] = useState<Locale>("en");
  const [darkMode, setDarkMode] = useState(false);
  const [scenarios, setScenarios] = useState<ScenarioInput[]>([]);
  const [simulation, setSimulation] = useState<SimulationResult | null>(null);
  const [unreadAlerts, setUnreadAlerts] = useState(0);
  const [inspector, setInspector] = useState<InspectorTarget | null>(null);
  const [askRelayOpen, setAskRelayOpen] = useState(true);
  const [mobileAskOpen, setMobileAskOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [latestBriefSync, setLatestBriefSync] = useState<Record<string, unknown> | null>(null);
  const [showTour, setShowTour] = useState(false);
  const [loadingSim, setLoadingSim] = useState(false);
  const [pendingUploadFile, setPendingUploadFile] = useState<File | null>(null);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [universalAnalysis, setUniversalAnalysis] = useState<UniversalDisruptionAnalysis | null>(null);
  const [uploadedInSession, setUploadedInSession] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(DRAFT_STORAGE_KEY, draftText);
    }
  }, [draftText]);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", darkMode);
  }, [darkMode]);

  useEffect(() => {
    const tok = getStoredToken();
    if (!tok) {
      setAuthChecked(true);
      return;
    }
    api
      .me()
      .then((u) => {
        setUser(u);
        setAuthChecked(true);
      })
      .catch(() => {
        setStoredToken(null);
        setAuthChecked(true);
      });
  }, []);

  async function loadWorkspace(targetUser: UserOut) {
    if (targetUser.role === "supplier") {
      setNav("integrations");
      return;
    }
    setLoadingSim(true);
    try {
      const [scList, simRes, alerts, univ] = await Promise.all([
        api.listScenarios(),
        api.simulate(),
        api.listAlerts(),
        api.getUniversalDatasetAnalysis().catch(() => null),
      ]);
      setScenarios(scList);
      setSimulation(simRes);
      setUnreadAlerts(alerts.filter((a) => !a.is_read).length);
      if (univ) setUniversalAnalysis(univ);
    } finally {
      setLoadingSim(false);
    }
  }

  useEffect(() => {
    if (user) {
      loadWorkspace(user);
    } else if (authChecked) {
      api
        .getUniversalDatasetAnalysis()
        .then((univ) => setUniversalAnalysis(univ))
        .catch(() => {});
    }
  }, [user?.id, authChecked]);

  // Real-time Server-Sent Events (SSE) + version polling fallback for zero-reload updates
  useEffect(() => {
    if (!user || user.role === "supplier") return;
    const tok = getStoredToken();
    let es: EventSource | null = null;
    if (tok && typeof EventSource !== "undefined") {
      es = new EventSource(`/api/events/stream?token=${encodeURIComponent(tok)}`);
      es.onmessage = (evt) => {
        try {
          const data = JSON.parse(evt.data);
          if (data.type === "workspace_updated" || data.type === "source_status") {
            setRefreshSignal((s) => s + 1);
            setSyncToast(
              `Workspace updated (${String(data.dataset_version || "latest")}) — views refreshed live.`
            );
            setTimeout(() => setSyncToast(null), 6000);
            loadWorkspace(user);
          }
        } catch {
          // ignore keepalive parse
        }
      };
    }

    const timer = setInterval(async () => {
      if (!simulation) return;
      try {
        const ver = await api.workspaceVersion();
        if (
          ver.dataset_version !== simulation.dataset_version ||
          ver.active_scenario_version !== simulation.scenario.version ||
          ver.active_scenario_id !== simulation.scenario.id
        ) {
          setRefreshSignal((s) => s + 1);
          await loadWorkspace(user);
        }
      } catch {
        // ignore transient background check
      }
    }, 8000);
    return () => {
      if (es) es.close();
      clearInterval(timer);
    };
  }, [user?.id, simulation?.dataset_version, simulation?.scenario.id, simulation?.scenario.version]);

  async function handleCredentialLogin(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await api.login(email, password);
      setStoredToken(res.token);
      setUser(res.user);
      setShowAuthPanel(false);
      setNav(postAuthNav);
      setInspector(null);
    } catch (err) {
      setAuthError((err as Error).message);
    }
  }

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setAuthError(null);
    try {
      const res = await api.register(orgName, fullName, email, password);
      setStoredToken(res.token);
      setUser(res.user);
      setShowAuthPanel(false);
      setNav(postAuthNav);
      setInspector(null);
    } catch (err) {
      setAuthError((err as Error).message);
    }
  }

  async function handleDemoLogin(role: Role, supplierId?: string) {
    setAuthError(null);
    try {
      const res = await api.demoSession(role, supplierId);
      setStoredToken(res.token);
      setUser(res.user);
      setShowAuthPanel(false);
      setInspector(null);
      if (role === "supplier") setNav("integrations");
      if (typeof window !== "undefined" && !window.localStorage.getItem("relay_tour_seen")) {
        setShowTour(true);
      }
    } catch (err) {
      setAuthError((err as Error).message);
    }
  }

  function handleSignOut() {
    setStoredToken(null);
    setUser(null);
    setSimulation(null);
    setInspector(null);
    setActiveCaseId(null);
    setNav("notebook");
  }

  if (!authChecked && showAuthPanel) {
    return (
      <div className="flex min-h-screen items-center justify-center text-xs font-mono-tabular text-[var(--ink-muted)]">
        Checking workspace session…
      </div>
    );
  }

  // Sign-in / Register / Isolated Demo Gate (ONLY shown on demand, never blocking Problem Notebook)
  if (showAuthPanel && !user) {
    return (
      <main className="mx-auto flex min-h-screen max-w-4xl flex-col justify-center px-6 py-12">
        <div className="flex items-start justify-between gap-4 border-b-2 border-b-[var(--ink)] pb-4">
          <div>
            <div className="font-mono-tabular text-xs uppercase tracking-widest text-[var(--petrol)]">
              Relay Supply Planning & Disruption Ledger
            </div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-[var(--ink)]">
              Sign in to Access Private Records
            </h1>
            <p className="mt-1 text-xs text-[var(--ink-muted)]">
              {draftText.trim()
                ? "Your problem draft is preserved and will be analyzed immediately after sign-in."
                : "Authenticate with organization credentials or launch the isolated Sample Data demo."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowAuthPanel(false)}
            className="border border-[var(--border)] px-3 py-1.5 text-xs text-[var(--ink-muted)] hover:border-[var(--petrol)] hover:text-[var(--ink)]"
          >
            Back to notebook
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-2">
          {/* Standard Login / New Empty Workspace Registration */}
          <div className="space-y-4 border border-[var(--border)] bg-[var(--bg-panel)] p-5">
            <div className="flex gap-2 border-b border-[var(--border)] pb-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setAuthTab("login");
                  setAuthError(null);
                }}
                className={`border px-2.5 py-1 font-medium ${
                  authTab === "login"
                    ? "border-[var(--petrol)] bg-[var(--petrol)] text-white"
                    : "border-[var(--border)] text-[var(--ink-muted)]"
                }`}
              >
                Sign in
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthTab("register");
                  setAuthError(null);
                }}
                className={`border px-2.5 py-1 font-medium ${
                  authTab === "register"
                    ? "border-[var(--petrol)] bg-[var(--petrol)] text-white"
                    : "border-[var(--border)] text-[var(--ink-muted)]"
                }`}
              >
                New empty workspace
              </button>
            </div>

            {authError && (
              <div className="border-l-2 border-l-[var(--brick)] bg-[var(--brick-soft)] px-3 py-2 text-xs text-[var(--brick)]">
                {authError}
              </div>
            )}

            {authTab === "login" ? (
              <form onSubmit={handleCredentialLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs text-[var(--ink-muted)]">
                    Work Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="planner@apexpumps.in"
                    className="mt-1 w-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="login-password" className="block text-xs text-[var(--ink-muted)]">
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full border border-[var(--petrol)] bg-[var(--petrol)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
                >
                  Sign in to workspace
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegister} className="space-y-3">
                <p className="text-[11px] text-[var(--ink-muted)]">
                  Starts with zero sample products or stock so you can enter or import your own business data immediately.
                </p>
                <div>
                  <label htmlFor="reg-org" className="block text-xs text-[var(--ink-muted)]">
                    Company / Plant Name
                  </label>
                  <input
                    id="reg-org"
                    required
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    placeholder="Kaveri Precision Castings"
                    className="mt-1 w-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="reg-name" className="block text-xs text-[var(--ink-muted)]">
                    Your Name
                  </label>
                  <input
                    id="reg-name"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Ananya Rao"
                    className="mt-1 w-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="reg-email" className="block text-xs text-[var(--ink-muted)]">
                    Work Email
                  </label>
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="mt-1 w-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div>
                  <label htmlFor="reg-pass" className="block text-xs text-[var(--ink-muted)]">
                    Password (min 6 chars)
                  </label>
                  <input
                    id="reg-pass"
                    type="password"
                    minLength={6}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="mt-1 w-full border border-[var(--border)] bg-[var(--bg)] px-2.5 py-1.5 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full border border-[var(--petrol)] bg-[var(--petrol)] px-4 py-2 text-xs font-medium text-white hover:opacity-90"
                >
                  Create empty workspace
                </button>
              </form>
            )}
          </div>

          {/* Isolated One-Click Presentation Demo */}
          <div className="space-y-3 border border-[var(--border)] bg-[var(--bg-panel)] p-5">
            <div>
              <div className="font-mono-tabular text-[10px] font-semibold uppercase tracking-wider text-[var(--petrol)]">
                Isolated Demo Sandbox (org-demo)
              </div>
              <h2 className="mt-0.5 text-sm font-semibold">One-Click Role Presentation</h2>
              <p className="mt-1 text-xs text-[var(--ink-muted)]">
                Each role issues a server-verified, scoped session token in the isolated demo workspace. Live organization records cannot be modified or reset from here.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleDemoLogin("planner")}
                className="flex items-center justify-between border border-[var(--petrol)] bg-[var(--petrol-soft)] px-3 py-2 text-left font-medium text-[var(--petrol)] hover:bg-[var(--petrol)] hover:text-white"
              >
                <span>Enter as Supply Planner</span>
                <span className="font-mono-tabular text-[11px]">Rohan Deshmukh</span>
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin("manager")}
                className="flex items-center justify-between border border-[var(--border)] px-3 py-2 text-left hover:border-[var(--petrol)]"
              >
                <span>Enter as Operations Manager</span>
                <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">Meera Kulkarni</span>
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin("admin")}
                className="flex items-center justify-between border border-[var(--border)] px-3 py-2 text-left hover:border-[var(--petrol)]"
              >
                <span>Enter as Workspace Admin</span>
                <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">Vikram Nair</span>
              </button>
              <button
                type="button"
                onClick={() => handleDemoLogin("supplier", "SUP-SHEN-MC")}
                className="flex items-center justify-between border border-[var(--border)] px-3 py-2 text-left hover:border-[var(--petrol)]"
              >
                <span>Enter Supplier Portal (Shenzhen)</span>
                <span className="font-mono-tabular text-[11px] text-[var(--ink-muted)]">SUP-SHEN-MC</span>
              </button>
            </div>
          </div>
        </div>
      </main>
    );
  }

  const navItems: Array<{ key: NavKey; label: string; icon: React.ReactNode }> =
    user?.role === "supplier"
      ? [{ key: "integrations", label: t(locale, "navSupplierPortal"), icon: <Settings className="h-4 w-4" /> }]
      : [
          { key: "notebook", label: "Problem Notebook", icon: <BookOpen className="h-4 w-4" /> },
          { key: "overview", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
          { key: "scenario", label: "Scenario Lab", icon: <FlaskConical className="h-4 w-4" /> },
          { key: "decisions", label: "Decisions", icon: <CheckSquare className="h-4 w-4" /> },
          { key: "forecast", label: "Forecast & Risk", icon: <TrendingUp className="h-4 w-4" /> },
          { key: "data", label: "Data & Imports", icon: <Database className="h-4 w-4" /> },
          { key: "integrations", label: "Alerts & Sync", icon: <Bell className="h-4 w-4" /> },
          { key: "reports", label: "Reports", icon: <FileBarChart2 className="h-4 w-4" /> },
        ];

  const activeNavLabel = navItems.find((i) => i.key === nav)?.label || "Problem Notebook";
  const staleSource = simulation?.data_sources?.find((s) => s.status === "stale");
  const syncClock = simulation?.last_sync_at
    ? simulation.last_sync_at.slice(11, 16)
    : "manual";
  const initials = (user?.name || "VN")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  function selectNav(target: NavKey) {
    setMobileNavOpen(false);
    if (!user && target !== "notebook") {
      setPostAuthNav(target);
      setShowAuthPanel(true);
      return;
    }
    setNav(target);
  }

  return (
    <div className="flex min-h-screen w-full max-w-[100vw] flex-col overflow-x-hidden bg-[var(--bg)] text-[var(--ink)]">
      {/* 64px Midnight Sapphire Top Bar */}
      <header className="no-print flex h-16 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#081226] via-[#0B1730] to-[#0D1B38] px-4 text-xs text-white sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileNavOpen((v) => !v)}
            aria-label="Open navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-white/5 text-white md:hidden"
          >
            {mobileNavOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => selectNav("notebook")}
            className="flex shrink-0 items-center gap-2.5 text-[16px] font-bold tracking-tight text-white"
          >
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] text-white shadow-md shadow-blue-900/50">
              <Sparkles className="h-4 w-4" />
            </span>
            <span>SupplyPlan</span>
          </button>

          <div className="hidden items-center gap-2 border-l border-white/15 pl-3 text-[12px] text-white/75 lg:flex">
            <button
              type="button"
              onClick={() => selectNav("notebook")}
              aria-label="Workspace Home"
              className="text-white/80 hover:text-white"
            >
              <Home className="h-3.5 w-3.5" />
            </button>
            <span>Relay</span>
            <ChevronRight className="h-3 w-3 text-white/40" />
            <span>Supply Planning &amp; Disruption</span>
            <ChevronRight className="h-3 w-3 text-white/40" />
            <span>Relay Supply Planning API</span>
            <ChevronRight className="h-3 w-3 text-white/40" />
            <span className="font-semibold text-white">Workspace</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-3">
          <button
            type="button"
            onClick={() => selectNav("integrations")}
            aria-label={`Notifications (${unreadAlerts} unread)`}
            className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-white/85 hover:bg-white/10 hover:text-white"
          >
            <Bell className="h-4 w-4" />
            {unreadAlerts > 0 && (
              <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#E53935] px-1 font-mono-tabular text-[10px] font-bold text-white">
                {unreadAlerts}
              </span>
            )}
          </button>

          {user ? (
            <button
              type="button"
              onClick={handleSignOut}
              aria-label="Account menu / Sign out"
              title="Sign out"
              className="flex items-center gap-1.5 rounded-full bg-white/10 py-1 pl-1 pr-2 text-white hover:bg-white/20"
            >
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white/20 text-[11px] font-bold">
                {initials}
              </span>
              <ChevronDown className="h-3.5 w-3.5 text-white/80" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setPostAuthNav("notebook");
                setShowAuthPanel(true);
              }}
              className="rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-[#0F2233] hover:bg-white/90"
            >
              Sign in / Workspace
            </button>
          )}
        </div>
      </header>

      {/* Sub-header Bar matching Reference Screenshot */}
      <div className="no-print flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--bg-panel)] px-4 py-2 text-xs sm:px-6">
        <div className="flex flex-wrap items-center gap-2.5">
          {user ? (
            user.is_demo_org ? (
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-1 text-[11px] font-medium text-[var(--ink)]">
                <User className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                <select
                  aria-label="Switch demo role"
                  value={user.role === "supplier" ? `supplier:${user.supplier_id}` : user.role}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val.startsWith("supplier:")) {
                      handleDemoLogin("supplier", val.split(":")[1]);
                    } else {
                      handleDemoLogin(val as Role);
                    }
                  }}
                  className="bg-transparent font-medium text-[var(--ink)] focus:outline-none"
                >
                  <option value="admin">Role: Admin</option>
                  <option value="planner">Role: Planner</option>
                  <option value="manager">Role: Manager</option>
                  <option value="supplier:SUP-SHEN-MC">Role: Supplier (Shenzhen)</option>
                  <option value="supplier:SUP-COIM-BK">Role: Supplier (Coimbatore)</option>
                </select>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-1 text-[11px] font-medium text-[var(--ink)]">
                <User className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                Role: <span className="capitalize">{user.role}</span>
              </span>
            )
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-1 text-[11px] font-medium text-[var(--ink-muted)]">
              <User className="h-3.5 w-3.5" /> Guest Notebook
            </span>
          )}

          {user && user.role !== "supplier" && (
            user.is_demo_org ? (
              <span className="inline-flex items-center rounded-full border border-[#F6C453] bg-[#FEF4D6] px-3 py-1 font-mono-tabular text-[11px] font-bold tracking-wide text-[#7A4D09] dark:bg-[#F6C453]/20 dark:text-[#F6C453]">
                SAMPLE DATA • ISOLATED PRESENTATION DEMO
              </span>
            ) : (
              <span
                aria-live="polite"
                className="inline-flex items-center gap-1.5 rounded-full border border-[#B8EBD4] bg-[#E6F7F0] px-3 py-1 font-mono-tabular text-[11px] font-semibold text-[#1F9D6B] dark:border-[#1F9D6B]/40 dark:bg-[#1F9D6B]/15"
              >
                <span className={`h-2 w-2 rounded-full ${staleSource ? "bg-[#F6C453]" : "bg-[#1F9D6B]"}`} />
                {staleSource ? "STALE SYNC · preserved" : `LIVE · synced ${syncClock}`}
              </span>
            )
          )}

          {user?.is_demo_org && (
            <button
              type="button"
              onClick={async () => {
                await api.resetDemo();
                await loadWorkspace(user);
                setInspector(null);
              }}
              className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border-strong)] bg-[var(--bg-panel)] px-3 py-1 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--petrol)]"
            >
              <RotateCcw className="h-3 w-3 text-[var(--ink-muted)]" />
              {t(locale, "resetDemo")}
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (typeof window !== "undefined" && window.innerWidth < 1024) {
                setMobileAskOpen((v) => !v);
              } else {
                setAskRelayOpen((v) => !v);
              }
            }}
            className={`inline-flex items-center gap-1.5 rounded-[8px] border px-3 py-1.5 text-[11px] font-semibold transition-colors ${
              askRelayOpen
                ? "border-[var(--petrol)] bg-[var(--petrol-soft)] text-[var(--petrol)]"
                : "border-[var(--petrol)] bg-[var(--bg-panel)] text-[var(--petrol)] hover:bg-[var(--petrol-soft)]"
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" /> {t(locale, "askRelay")}
          </button>

          <button
            type="button"
            onClick={() => setShowTour((v) => !v)}
            className="hidden items-center gap-1 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--petrol)] sm:inline-flex"
          >
            <PlayCircle className="h-3.5 w-3.5 text-[var(--ink-muted)]" /> Tour
          </button>

          <button
            type="button"
            onClick={() => setLocale((l) => (l === "en" ? "hi" : "en"))}
            className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--petrol)]"
          >
            {locale === "en" ? "EN / हिंदी" : "हिंदी / EN"}
          </button>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? t(locale, "lightMode") : t(locale, "darkMode")}
            className="rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel)] p-1.5 text-[var(--ink-muted)] hover:border-[var(--petrol)] hover:text-[var(--ink)]"
          >
            {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          {user && (
            <button
              type="button"
              onClick={handleSignOut}
              title="Sign out"
              className="hidden items-center gap-1 rounded-[8px] border border-[var(--border-strong)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--ink)] hover:border-[var(--brick)] sm:inline-flex"
            >
              <span>
                {user.name} (<span className="uppercase">{user.role}</span>)
              </span>
              <ChevronDown className="h-3 w-3 text-[var(--ink-muted)]" />
            </button>
          )}
        </div>
      </div>

      {/* Live Sync Toast Notification */}
      {syncToast && (
        <div
          role="status"
          aria-live="polite"
          className="no-print flex items-center justify-between border-b border-[var(--evergreen)] bg-[var(--evergreen-soft)] px-4 py-1.5 text-xs text-[var(--evergreen)]"
        >
          <span>{syncToast}</span>
          <button type="button" onClick={() => setSyncToast(null)} className="text-[11px] underline">
            Dismiss
          </button>
        </div>
      )}

      {/* Optional First-Run Tour */}
      {showTour && (
        <div className="no-print border-b border-[var(--petrol)]/30 bg-[var(--petrol-soft)] px-4 py-2.5 text-xs">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
            <div>
              <strong>Quick walkthrough:</strong> 1) Describe any business supply issue in English, Hindi, or Hinglish · 2) Inspect at-risk stock &amp; orders on <em>Overview</em> · 3) Test disruptions in <em>Scenario Lab</em> · 4) Approve actions in <em>Decisions</em> or sync Google Sheets in <em>Alerts &amp; Sync</em>.
            </div>
            <button
              type="button"
              onClick={() => {
                setShowTour(false);
                window.localStorage.setItem("relay_tour_seen", "1");
              }}
              className="rounded-[6px] border border-[var(--petrol)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--petrol)]"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Mobile Sidebar Drawer (<768px) */}
      {mobileNavOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setMobileNavOpen(false)} aria-hidden="true" />
          <aside
            aria-label="Mobile navigation drawer"
            className="sidebar-midnight relative z-10 flex w-[240px] flex-col justify-between overflow-y-auto p-3 text-white shadow-xl"
          >
            <div>
              <div className="mb-3 flex items-center justify-between border-b border-white/10 pb-2">
                <span className="text-sm font-bold text-white">SupplyPlan</span>
                <button type="button" onClick={() => setMobileNavOpen(false)} aria-label="Close menu" className="p-1 text-slate-300">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <nav className="space-y-1">
                {navItems.map((item) => {
                  const active = nav === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => selectNav(item.key)}
                      className={`flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-xs transition-all ${
                        active
                          ? "bg-gradient-to-r from-[#1E64F0] to-[#2B7AFC] font-semibold text-white shadow-md shadow-blue-950/50"
                          : "text-[#9EB1CF] hover:bg-white/[0.06] hover:text-white"
                      }`}
                    >
                      {item.icon}
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
              <SidebarDatasetUploaders
                datasets={universalAnalysis?.datasets || null}
                canMutate={Boolean(user && user.role !== "supplier")}
                darkSidebar
                onRequireSignIn={() => {
                  setMobileNavOpen(false);
                  setShowAuthPanel(true);
                }}
                onAnalysisUpdated={(next, uploadedKind) => {
                  setUniversalAnalysis(next);
                  setUploadedInSession(Boolean(uploadedKind));
                  setRefreshSignal((s) => s + 1);
                  setMobileNavOpen(false);
                }}
              />
            </div>
            <div className="mt-3 rounded-[12px] border border-white/10 bg-white/[0.05] p-3 text-xs">
              <div className="flex items-center gap-2 font-semibold text-white">
                <HelpCircle className="h-4 w-4 text-[#60A5FA]" />
                <span>Need Help?</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-300">Check our docs or contact support.</p>
              <button
                type="button"
                onClick={() => selectNav("integrations")}
                className="mt-2 text-[11px] font-semibold text-[#60A5FA] hover:underline"
              >
                View Docs →
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Layout: Midnight Left Sidebar + Frosted Right Workspace */}
      <div className="flex min-w-0 w-full flex-1">
        <aside className="no-print sidebar-midnight hidden w-[232px] shrink-0 flex-col justify-between overflow-y-auto border-r border-white/10 md:sticky md:top-0 md:flex md:h-[calc(100vh-112px)]">
          <div className="min-h-0 flex-1 overflow-y-auto pb-2">
            <nav aria-label="Primary navigation" className="space-y-1 p-3 pb-1">
              {navItems.map((item) => {
                const active = nav === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => selectNav(item.key)}
                    className={`flex w-full items-center gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-[13px] transition-all ${
                      active
                        ? "bg-gradient-to-r from-[#1E64F0] to-[#2B7AFC] font-semibold text-white shadow-md shadow-blue-950/50"
                        : "font-medium text-[#9EB1CF] hover:bg-white/[0.06] hover:text-white"
                    }`}
                  >
                    {item.icon}
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
            <SidebarDatasetUploaders
              datasets={universalAnalysis?.datasets || null}
              canMutate={Boolean(user && user.role !== "supplier")}
              darkSidebar
              onRequireSignIn={() => setShowAuthPanel(true)}
              onAnalysisUpdated={(next, uploadedKind?: UniversalDatasetKind) => {
                setUniversalAnalysis(next);
                setUploadedInSession(Boolean(uploadedKind));
                setRefreshSignal((s) => s + 1);
              }}
            />
          </div>

          {/* Bottom Need Help? Card matching Midnight Sidebar Reference */}
          <div className="p-3">
            <div className="rounded-[12px] border border-white/10 bg-white/[0.05] p-3.5 text-xs backdrop-blur">
              <div className="flex items-center gap-2 font-semibold text-white">
                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#2563EB] text-[11px] font-bold text-white shadow-sm">
                  ?
                </span>
                <span>Need Help?</span>
              </div>
              <p className="mt-1.5 text-[11px] leading-relaxed text-slate-300">
                Check our docs or contact support.
              </p>
              <button
                type="button"
                onClick={() => selectNav("integrations")}
                className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#60A5FA] hover:underline"
              >
                View Docs →
              </button>
            </div>
          </div>
        </aside>

        <main className="min-w-0 flex-1 p-4 sm:p-5">
          {nav === "notebook" && user?.role !== "supplier" ? (
            <div className="flex min-w-0 items-start gap-5">
              <div className="min-w-0 flex-1">
                <ProblemNotebookView
                  user={user}
                  draftText={draftText}
                  onDraftChange={setDraftText}
                  draftAssumptions={draftAssumptions}
                  onAssumptionsChange={setDraftAssumptions}
                  activeCaseId={activeCaseId}
                  onActiveCaseIdChange={setActiveCaseId}
                  refreshSignal={refreshSignal}
                  universalAnalysis={universalAnalysis}
                  uploadedInSession={uploadedInSession}
                  onUniversalAnalysisChange={setUniversalAnalysis}
                  onClearUploadSession={() => setUploadedInSession(false)}
                  onRequireSignIn={() => {
                    setPostAuthNav("notebook");
                    setShowAuthPanel(true);
                  }}
                  onOpenConnectSheet={() => selectNav("integrations")}
                  onOpenUploadData={(file) => {
                    if (file) setPendingUploadFile(file);
                    selectNav("data");
                  }}
                  onOpenDispatchBoard={() => selectNav("overview")}
                  onBriefUpdated={(b) => setLatestBriefSync(b)}
                />
              </div>

              {/* Docked 25% Ask Relay Panel on >= 1024px */}
              <AskRelayPanel
                open={askRelayOpen}
                docked
                onClose={() => setAskRelayOpen(false)}
                scenarioId={simulation?.scenario.id}
                externalQuery={draftText}
                externalBrief={latestBriefSync}
                onBranchCreated={async (branchId) => {
                  if (!user) {
                    setShowAuthPanel(true);
                    return;
                  }
                  await api.activateScenario(branchId);
                  await loadWorkspace(user);
                  setNav("scenario");
                }}
              />
            </div>
          ) : !user ? null : user.role === "supplier" ? (
            <IntegrationsView user={user} onWorkspaceUpdated={() => loadWorkspace(user)} />
          ) : loadingSim && !simulation ? (
            <div className="supply-card p-8 text-xs font-mono-tabular text-[var(--ink-muted)]">
              Running supply simulation…
            </div>
          ) : !simulation ? (
            <div className="supply-card p-8 text-xs text-[var(--brick)]">
              Unable to load active scenario simulation.
            </div>
          ) : (
            <>
              {nav === "overview" && (
                <OverviewView
                  simulation={simulation}
                  locale={locale}
                  selectedInspector={inspector}
                  onInspect={setInspector}
                  onNavigate={(tab) => selectNav(tab as NavKey)}
                  onSimulationUpdated={setSimulation}
                  universalAnalysis={universalAnalysis}
                  onUniversalAnalysisChange={setUniversalAnalysis}
                />
              )}
              {nav === "scenario" && (
                <ScenarioLabView
                  scenarios={scenarios}
                  activeSimulation={simulation}
                  locale={locale}
                  onInspect={setInspector}
                  onScenarioCommitted={(_saved, sim) => setSimulation(sim)}
                  onScenariosRefresh={async () => setScenarios(await api.listScenarios())}
                />
              )}
              {nav === "decisions" && (
                <DecisionsView
                  simulation={simulation}
                  user={user}
                  locale={locale}
                  onRefreshAll={() => loadWorkspace(user)}
                />
              )}
              {nav === "forecast" && (
                <ForecastRiskView
                  locale={locale}
                  universalAnalysis={universalAnalysis}
                  onUniversalAnalysisChange={setUniversalAnalysis}
                />
              )}
              {nav === "data" && (
                <DataWorkspaceView
                  initialFile={pendingUploadFile}
                  onDataChanged={() => loadWorkspace(user)}
                />
              )}
              {nav === "integrations" && (
                <IntegrationsView user={user} onWorkspaceUpdated={() => loadWorkspace(user)} />
              )}
              {nav === "reports" && (
                <ReportsView simulation={simulation} locale={locale} onInspect={setInspector} />
              )}
            </>
          )}
        </main>

        {simulation && user && user.role !== "supplier" && nav !== "notebook" && (
          <InspectorDrawer
            target={inspector}
            simulation={simulation}
            locale={locale}
            onClose={() => setInspector(null)}
            onJumpToDecisions={() => {
              setInspector(null);
              setNav("decisions");
            }}
          />
        )}
      </div>

      {/* Slide-over Ask Relay below 1024px OR when on non-notebook tabs */}
      <div className={nav === "notebook" ? "lg:hidden" : ""}>
        <AskRelayPanel
          open={nav === "notebook" ? mobileAskOpen : askRelayOpen}
          onClose={() => {
            setMobileAskOpen(false);
            if (nav !== "notebook") setAskRelayOpen(false);
          }}
          scenarioId={simulation?.scenario.id}
          externalQuery={draftText}
          externalBrief={latestBriefSync}
          onBranchCreated={async (branchId) => {
            if (!user) {
              setShowAuthPanel(true);
              return;
            }
            await api.activateScenario(branchId);
            await loadWorkspace(user);
            setNav("scenario");
            setMobileAskOpen(false);
            setAskRelayOpen(false);
          }}
        />
      </div>
    </div>
  );
}
