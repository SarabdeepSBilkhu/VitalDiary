import React, { Suspense, lazy, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { 
  LayoutDashboard, LineChart as ChartIcon, Calendar, Settings as SettingsIcon, 
  HeartPulse, PlusCircle, LogOut, Sun, Moon, Sparkles, Loader2, UserCircle2, Pill, CircleHelp
} from 'lucide-react';
import { api, getCurrentUser, removeToken } from './utils/api';
import type { VitalsRecord, GlucoseRecord } from './utils/evaluators';
import type { WeightRecord, ReportRecord, User } from './utils/api';
import { LogModal } from './components/LogModal';
import { Toast } from './components/Toast';
import { UpgradeModal } from './components/UpgradeModal';
import { PolicyModal, type PolicyModalType } from './components/PolicyModal';
import { HelpGuideModal } from './components/HelpGuideModal';
import { PublicSite } from './site/PublicSite';
import { navigatePublic, usePublicRoute } from './site/routes';
import { applyPageSeo } from './site/seo';
import type { ToastType } from './components/Toast';

const Login = lazy(() => import('./components/Login').then(module => ({ default: module.Login })));
const Register = lazy(() => import('./components/Register').then(module => ({ default: module.Register })));
const PatientDashboard = lazy(() => import('./components/PatientDashboard').then(module => ({ default: module.PatientDashboard })));
const Profile = lazy(() => import('./components/Profile').then(module => ({ default: module.Profile })));
const Medications = lazy(() => import('./components/Medications').then(module => ({ default: module.Medications })));
const Analytics = lazy(() => import('./components/Analytics').then(module => ({ default: module.Analytics })));
const CalendarView = lazy(() => import('./components/CalendarView').then(module => ({ default: module.CalendarView })));
const Settings = lazy(() => import('./components/Settings').then(module => ({ default: module.Settings })));
const AiAssistant = lazy(() => import('./components/AiAssistant').then(module => ({ default: module.AiAssistant })));
const AdminDashboard = lazy(() => import('./components/AdminDashboard').then(module => ({ default: module.AdminDashboard })));

export type HealthRecord = VitalsRecord | GlucoseRecord | WeightRecord | ReportRecord;

const ViewLoading: React.FC = () => (
  <div className="d-flex flex-column align-center justify-center py-5 h-100 text-muted" role="status">
    <Loader2 size={32} className="animate-spin color-primary mb-3" />
    <span>Loading view...</span>
  </div>
);

export const App: React.FC = () => {
  // Auth state
  const [user, setUser] = useState<User | null>(getCurrentUser());
  const publicRoute = usePublicRoute();
  const isAuthRoute = publicRoute === 'login' || publicRoute === 'register';
  const authView = publicRoute === 'register' ? 'register' : 'login';
  const effectivePublicRoute = user && isAuthRoute ? 'home' : publicRoute;

  useEffect(() => {
    if (user && isAuthRoute) {
      navigatePublic('/', { replace: true });
    }
  }, [user, isAuthRoute]);

  useEffect(() => {
    applyPageSeo(effectivePublicRoute);
  }, [effectivePublicRoute]);
  
  // Navigation & UI state
  const [activeView, setActiveView] = useState<string>('dashboard-view');
  const [isUpgradeOpen, setIsUpgradeOpen] = useState(false);
  const [isHelpGuideOpen, setIsHelpGuideOpen] = useState(false);
  const [upgradeTrigger, setUpgradeTrigger] = useState<string>('');
  const [policyModal, setPolicyModal] = useState<PolicyModalType>(null);
  const isPremium = user?.tier === 'premium';

  const handleOpenUpgrade = (featureName: string) => {
    setUpgradeTrigger(featureName);
    setIsUpgradeOpen(true);
  };
  const activeViewDetails: Record<string, { title: string; description: string }> = {
    'dashboard-view': { title: 'Health Dashboard', description: 'Your health summary at a glance.' },
    'profile-view': { title: 'Profile', description: 'Keep your personal and health details up to date.' },
    'medications-view': { title: 'Medications', description: 'Stay on top of prescriptions and schedules.' },
    'analytics-view': { title: 'Medical Analytics', description: 'Explore patterns across your health records.' },
    'calendar-view': { title: 'Log Calendar', description: 'Browse and manage your health history.' },
    'ai-assistant-view': { title: 'AI Health Assistant', description: 'Ask questions about the health details you choose to share.' },
    'settings-view': { title: 'System Settings', description: 'Manage your account, exports, and preferences.' },
  };
  const activeViewMeta = activeViewDetails[activeView] || activeViewDetails['dashboard-view'];
  const [theme, setTheme] = useState<'dark' | 'light'>(() => {
    return (localStorage.getItem('vital_diary_theme') as 'dark' | 'light') || 'dark';
  });

  // Data state
  const [vitals, setVitals] = useState<VitalsRecord[]>([]);
  const [glucose, setGlucose] = useState<GlucoseRecord[]>([]);
  const [weights, setWeights] = useState<WeightRecord[]>([]);
  const [reports, setReports] = useState<ReportRecord[]>([]);
  const [healthAlerts, setHealthAlerts] = useState<{ type: 'info' | 'warning' | 'danger', message: string }[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [refreshTrigger, setRefreshTrigger] = useState<number>(0);

  // DB Cold-start state
  const [dbWaking, setDbWaking] = useState<{ attempt: number, maxAttempts: number } | null>(null);

  // Modal Dialogs state
  const [modalOpen, setModalOpen] = useState(false);
  const [logToEdit, setLogToEdit] = useState<HealthRecord | null>(null);
  const [calendarDate, setCalendarDate] = useState<Date | null>(null);

  // Toast state
  const [toasts, setToasts] = useState<ToastType[]>([]);
  const dbWasWakingRef = useRef(false);


  // Sync theme
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('vital_diary_theme', theme);
  }, [theme]);

  // Toast display trigger
  const showToast = useCallback((message: string, type: 'success' | 'danger' | 'warning' | 'info' = 'info') => {
    const id = Date.now().toString() + Math.random().toString();
    setToasts(prev => [...prev, { id, message, type }]);
  }, []);

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const clearToasts = () => {
    setToasts([]);
  };

  // Fetch all health logs
  const fetchData = useCallback(async () => {
    if (!user) return;
    Promise.resolve().then(() => setLoading(true));
    try {
      const [vitalsData, glucoseData, weightData, reportsData, trendsData] = await Promise.all([
        api.getVitals(),
        api.getGlucose(),
        api.getWeight(),
        user.tier === 'premium' ? api.getReports().catch(() => []) : Promise.resolve([]),
        api.getVitalsTrends().catch(() => ({ alerts: [] }))
      ]);
      setVitals(vitalsData);
      setGlucose(glucoseData);
      setWeights(weightData);
      setReports(reportsData);
      setHealthAlerts(trendsData?.alerts || []);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Error loading records.';
      showToast(errorMsg, 'danger');
    } finally {
      setLoading(false);
    }
  }, [user]);

  const handleRefreshData = useCallback(async () => {
    setRefreshTrigger(p => p + 1);
  }, []);

  // Fetch data on login or refresh trigger, and sync fresh user profile/tier from server
  useEffect(() => {
    // Check if user was just redirected back from PayU checkout
    const urlParams = new URLSearchParams(window.location.search);
    const paymentStatus = urlParams.get('payment_status');
    const gateway = urlParams.get('gateway');
    if (paymentStatus) {
      if (paymentStatus === 'success') {
        showToast(`Payment successful via ${gateway === 'payu' ? 'PayU' : 'Payment Gateway'}! Premium features unlocked.`, 'success');
        setRefreshTrigger(p => p + 1);
      } else {
        showToast('Payment was cancelled or unsuccessful. Please try again.', 'warning');
      }
      // Clean query parameters from URL
      window.history.replaceState({}, document.title, window.location.pathname);
    }

    if (user) {
      // Sync fresh session details (tier, subscription_status) from DB
      api.getMe().then((freshUser) => {
        if (freshUser && (freshUser.tier !== user.tier || freshUser.subscription_status !== user.subscription_status)) {
          const merged = { ...user, ...freshUser };
          setUser(merged);
          localStorage.setItem('vital_diary_user', JSON.stringify(merged));
        }
      }).catch((err) => console.warn('Failed to sync session info:', err));

      const timer = setTimeout(() => {
        fetchData();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [user?.id, refreshTrigger, fetchData]);

  // Sync auth expiration listener
  useEffect(() => {
    const handleAuthExpired = () => {
      setUser(null);
      setToasts([{ id: Date.now().toString(), message: 'Session expired. Please log in again.', type: 'warning' }]);
    };
    window.addEventListener('auth-expired', handleAuthExpired);
    return () => window.removeEventListener('auth-expired', handleAuthExpired);
  }, []);

  // Reset view on user change
  useEffect(() => {
    setActiveView('dashboard-view');
  }, [user ? user.id : null]);

  // Listen for database warming state
  useEffect(() => {
    const handleDbWaking = (e: Event) => {
      dbWasWakingRef.current = true;
      setDbWaking((e as CustomEvent).detail);
    };
    const handleDbReady = () => {
      setDbWaking(null);
      if (dbWasWakingRef.current) {
        showToast('Database connected successfully!', 'success');
        dbWasWakingRef.current = false;
      }
      handleRefreshData();
    };
    window.addEventListener('db-waking-up', handleDbWaking);
    window.addEventListener('db-ready', handleDbReady);
    return () => {
      window.removeEventListener('db-waking-up', handleDbWaking);
      window.removeEventListener('db-ready', handleDbReady);
    };
  }, [handleRefreshData]);


  // Compile chronological list of all logs
  const allLogs = useMemo(() => {
    const combined = [
      ...vitals.map(v => ({ ...v, type: 'vitals' })),
      ...glucose.map(g => ({ ...g, type: 'glucose' })),
      ...weights.map(w => ({ ...w, type: 'weight' })),
      ...reports.map(r => ({ ...r, type: 'reports' }))
    ];
    // Sort descending by timestamp
    return combined.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }, [vitals, glucose, weights, reports]);

  // Modal open helper
  const handleOpenLogModal = (log: HealthRecord | null = null, defaultDate: Date | null = null) => {
    setLogToEdit(log);
    setCalendarDate(defaultDate);
    setModalOpen(true);
  };

  const handleCloseLogModal = () => {
    setLogToEdit(null);
    setCalendarDate(null);
    setModalOpen(false);
  };

  // Save Handlers
  const handleSaveVitals = async (data: VitalsRecord) => {
    if (data.id) {
      const updated = await api.updateVitals(data.id, data);
      setVitals(prev => prev.map(v => v.id === data.id ? updated : v));
      showToast('Vitals record updated successfully.', 'success');
    } else {
      const created = await api.createVitals(data);
      setVitals(prev => [created, ...prev]);
      showToast('Vitals record logged successfully.', 'success');
    }
  };

  const handleSaveGlucose = async (data: GlucoseRecord) => {
    if (data.id) {
      const updated = await api.updateGlucose(data.id, data);
      setGlucose(prev => prev.map(g => g.id === data.id ? updated : g));
      showToast('Glucose record updated successfully.', 'success');
    } else {
      const created = await api.createGlucose(data);
      setGlucose(prev => [created, ...prev]);
      showToast('Glucose record logged successfully.', 'success');
    }
  };

  const handleSaveWeight = async (data: WeightRecord) => {
    if (data.id) {
      const updated = await api.updateWeight(data.id, data);
      setWeights(prev => prev.map(w => w.id === data.id ? updated : w));
      showToast('Weight record updated successfully.', 'success');
    } else {
      const created = await api.createWeight(data);
      setWeights(prev => [created, ...prev]);
      showToast('Weight record logged successfully.', 'success');
    }
  };

  const handleSaveReport = async (data: ReportRecord) => {
    if (data.id) {
      const updated = await api.updateReport(data.id, data);
      setReports(prev => prev.map(r => r.id === data.id ? updated : r));
      showToast('Medical report updated successfully.', 'success');
    } else {
      const created = await api.createReport(data);
      setReports(prev => [created, ...prev]);
      showToast('Medical report logged successfully.', 'success');
    }
  };

  // Delete Handler
  const handleDeleteLog = async (id: string, type: 'vitals' | 'glucose' | 'weight' | 'reports') => {
    if (window.confirm('Are you sure you want to permanently delete this record?')) {
      try {
        if (type === 'vitals') {
          await api.deleteVitals(id);
          setVitals(prev => prev.filter(v => v.id !== id));
        } else if (type === 'glucose') {
          await api.deleteGlucose(id);
          setGlucose(prev => prev.filter(g => g.id !== id));
        } else if (type === 'weight') {
          await api.deleteWeight(id);
          setWeights(prev => prev.filter(w => w.id !== id));
        } else if (type === 'reports') {
          await api.deleteReport(id);
          setReports(prev => prev.filter(r => r.id !== id));
        }
        showToast('Record deleted successfully.', 'success');
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Failed to delete record.', 'danger');
      }
    }
  };

  const handleLogout = () => {
    removeToken();
    setUser(null);
    setToasts([{ id: Date.now().toString(), message: 'Signed out successfully.', type: 'info' }]);
  };

  // Render view dispatcher
  const renderView = () => {
    if (loading && vitals.length === 0 && glucose.length === 0 && weights.length === 0 && reports.length === 0) {
      return (
        <div className="d-flex flex-column align-center justify-center py-5 h-100 text-muted">
          <Loader2 size={40} className="animate-spin color-primary mb-3" />
          <p>Loading database records...</p>
        </div>
      );
    }

    switch (activeView) {
      case 'dashboard-view':
        return (
          <PatientDashboard 
            vitals={vitals} 
            glucose={glucose} 
            weights={weights}
            reports={reports}
            allLogs={allLogs}
            healthAlerts={healthAlerts}
            onOpenLogModal={handleOpenLogModal}
            onDeleteLog={handleDeleteLog}
            onNavigate={setActiveView}
          />
        );
      case 'profile-view':
        return <Profile showToast={showToast} />;
      case 'medications-view':
        if (!isPremium) {
          return (
            <div className="locked-feature-overlay">
              <div className="premium-star-icon mb-3">
                <Pill size={32} className="color-primary" />
              </div>
              <h2 className="font-bold mb-2">Medications Management is a Premium Feature</h2>
              <p className="text-secondary text-sm max-w-md mb-4">
                Track prescriptions, daily schedules, dosages, and insulin logs with seamless adherence tracking.
              </p>
              <button 
                className="btn btn-primary d-flex align-center gap-2"
                onClick={() => handleOpenUpgrade('Medications Management')}
              >
                <Sparkles size={16} /> Upgrade to Premium to Unlock
              </button>
            </div>
          );
        }
        return <Medications showToast={showToast} />;
      case 'analytics-view':
        return (
          <Analytics 
            vitals={vitals} 
            glucose={glucose} 
            weights={weights} 
            reports={reports} 
            isPremium={isPremium}
            onOpenUpgrade={handleOpenUpgrade}
          />
        );
      case 'calendar-view':
        return (
          <CalendarView 
            vitals={vitals} 
            glucose={glucose} 
            weights={weights}
            reports={reports}
            allLogs={allLogs}
            onOpenLogModal={handleOpenLogModal}
            onDeleteLog={handleDeleteLog}
          />
        );
      case 'ai-assistant-view':
        return <AiAssistant showToast={showToast} />;
      case 'settings-view':
        return (
          <Settings 
            vitals={vitals} 
            glucose={glucose} 
            weights={weights}
            reports={reports}
            allLogs={allLogs}
            userEmail={user?.email || 'User Account'}
            onLogout={handleLogout}
            onRefreshData={handleRefreshData}
            showToast={showToast}
            isPremium={isPremium}
            onOpenUpgrade={handleOpenUpgrade}
          />
        );
      default:
        return <div>View not found.</div>;
    }
  };

  // Auth Layout
  if (!user && isAuthRoute) {
    return (
      <div className="app-container justify-center align-center min-h-screen">
        <Suspense fallback={<ViewLoading />}>
          {authView === 'login' ? (
            <Login
              onLoginSuccess={setUser}
              showToast={showToast}
              clearToasts={clearToasts}
            />
          ) : (
            <Register
              onRegisterSuccess={setUser}
              showToast={showToast}
              clearToasts={clearToasts}
            />
          )}
        </Suspense>
        
        {/* Toast Container */}
        <div className="toast-container">
          {toasts.map(toast => (
            <Toast key={toast.id} toast={toast} onClose={removeToast} />
          ))}
        </div>
      </div>
    );
  }

  if (effectivePublicRoute !== 'home' || !user) {
    return (
      <>
        <PublicSite
          route={effectivePublicRoute}
          user={user}
          theme={theme}
          onToggleTheme={() => setTheme(current => current === 'dark' ? 'light' : 'dark')}
        />
        <div className="toast-container">
          {toasts.map(toast => (
            <Toast key={toast.id} toast={toast} onClose={removeToast} />
          ))}
        </div>
      </>
    );
  }

  // Role-based routing
  if (user?.role === 'admin') {
    return (
      <>
        <Suspense fallback={<ViewLoading />}>
          <AdminDashboard
            showToast={showToast}
            theme={theme}
            setTheme={setTheme}
            onLogout={handleLogout}
          />
        </Suspense>
      </>
    );
  }

  return (
    <div className="app-container">
      
      {/* Sidebar Navigation (Hidden on mobile via CSS) */}
      <aside className="sidebar">
        <div className="logo-area">
          <div className="logo-icon">
            <HeartPulse size={20} />
          </div>
          <span className="logo-text">Vital<span>Diary</span></span>
        </div>
        
        <nav className="nav-menu">
          <button 
            className={`nav-item ${activeView === 'dashboard-view' ? 'active' : ''}`}
            onClick={() => setActiveView('dashboard-view')}
            aria-current={activeView === 'dashboard-view' ? 'page' : undefined}
          >
            <LayoutDashboard size={20} />
            <span>Dashboard</span>
          </button>

          <button 
            className={`nav-item ${activeView === 'profile-view' ? 'active' : ''}`}
            onClick={() => setActiveView('profile-view')}
            aria-current={activeView === 'profile-view' ? 'page' : undefined}
          >
            <UserCircle2 size={20} />
            <span>Profile</span>
          </button>

          <button 
            className={`nav-item ${activeView === 'medications-view' ? 'active' : ''}`}
            onClick={() => {
              if (!isPremium) {
                handleOpenUpgrade('Medications Management');
                return;
              }
              setActiveView('medications-view');
            }}
            aria-current={activeView === 'medications-view' ? 'page' : undefined}
          >
            <Pill size={20} />
            <span>Medications</span>
            {!isPremium && <span className="pro-nav-badge">PRO</span>}
          </button>
          
          <button 
            className={`nav-item ${activeView === 'analytics-view' ? 'active' : ''}`}
            onClick={() => setActiveView('analytics-view')}
            aria-current={activeView === 'analytics-view' ? 'page' : undefined}
          >
            <ChartIcon size={20} />
            <span>Analytics</span>
          </button>
          
          <button 
            className={`nav-item ${activeView === 'calendar-view' ? 'active' : ''}`}
            onClick={() => setActiveView('calendar-view')}
            aria-current={activeView === 'calendar-view' ? 'page' : undefined}
          >
            <Calendar size={20} />
            <span>Calendar</span>
          </button>

          <button 
            className={`nav-item ${activeView === 'ai-assistant-view' ? 'active' : ''}`}
            onClick={() => setActiveView('ai-assistant-view')}
            aria-current={activeView === 'ai-assistant-view' ? 'page' : undefined}
          >
            <Sparkles size={20} />
            <span>AI Assistant</span>
          </button>
          
          <button 
            className={`nav-item ${activeView === 'settings-view' ? 'active' : ''}`}
            onClick={() => setActiveView('settings-view')}
            aria-current={activeView === 'settings-view' ? 'page' : undefined}
          >
            <SettingsIcon size={20} />
            <span>Settings</span>
          </button>
        </nav>
        
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <div className="user-avatar">
              <Sparkles size={16} className="color-primary" />
            </div>
            <div className="user-details">
              <span className="user-name">{user.email.split('@')[0]}</span>
              <span className="user-role" style={{
                textTransform: 'capitalize',
                color: 'var(--text-muted)'
              }}>
                Patient
              </span>
            </div>
          </div>
          
          <div className="sidebar-actions">
            <button 
              className="btn-action" 
              id="theme-toggle" 
              title="Toggle Light/Dark Theme"
              onClick={() => setTheme(t => t === 'dark' ? 'light' : 'dark')}
            >
              {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
            </button>
            <button 
              className="btn-action logout-action" 
              id="btn-logout" 
              title="Sign Out"
              onClick={handleLogout}
            >
              <LogOut size={18} />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Page Area */}
      <main className={`app-content ${activeView === 'ai-assistant-view' ? 'app-content-ai' : ''}`}>
        {activeView !== 'ai-assistant-view' && (
          <header className="content-header">
            <div className="header-titles">
              <h1 id="view-title">{activeViewMeta.title}</h1>
              <p className="text-secondary text-sm">{activeViewMeta.description}</p>
            </div>

            {activeView === 'dashboard-view' && (
              <div className="header-actions">
                <button
                  className="btn btn-outline help-guide-trigger"
                  type="button"
                  aria-haspopup="dialog"
                  onClick={() => setIsHelpGuideOpen(true)}
                >
                  <CircleHelp size={18} />
                  <span>Help guide</span>
                </button>
                <button className="btn btn-primary" id="btn-add-reading" onClick={() => handleOpenLogModal()}>
                  <PlusCircle size={18} />
                  <span>Add Reading</span>
                </button>
              </div>
            )}
          </header>
        )}

        {/* Dynamic Render of Selected view */}
        <div className="view-content-wrapper">
          <Suspense fallback={<ViewLoading />}>
            {renderView()}
          </Suspense>
        </div>
      </main>

      {/* Mobile Sticky Tab Bar Navigation */}
      <nav className="mobile-nav-bar">
        <button 
          className={`mobile-nav-item ${activeView === 'dashboard-view' ? 'active' : ''}`}
          onClick={() => setActiveView('dashboard-view')}
          aria-current={activeView === 'dashboard-view' ? 'page' : undefined}
        >
          <LayoutDashboard size={22} />
          <span>Dashboard</span>
        </button>

        <button 
          className={`mobile-nav-item ${activeView === 'profile-view' ? 'active' : ''}`}
          onClick={() => setActiveView('profile-view')}
          aria-current={activeView === 'profile-view' ? 'page' : undefined}
        >
          <UserCircle2 size={22} />
          <span>Profile</span>
        </button>

        <button 
          className={`mobile-nav-item ${activeView === 'medications-view' ? 'active' : ''}`}
          onClick={() => {
            if (!isPremium) {
              handleOpenUpgrade('Medications Management');
              return;
            }
            setActiveView('medications-view');
          }}
          aria-current={activeView === 'medications-view' ? 'page' : undefined}
        >
          <Pill size={22} />
          <span>Medications</span>
        </button>
        
        <button 
          className={`mobile-nav-item ${activeView === 'analytics-view' ? 'active' : ''}`}
          onClick={() => setActiveView('analytics-view')}
          aria-current={activeView === 'analytics-view' ? 'page' : undefined}
        >
          <ChartIcon size={22} />
          <span>Analytics</span>
        </button>
        
        <button 
          className={`mobile-nav-item ${activeView === 'calendar-view' ? 'active' : ''}`}
          onClick={() => setActiveView('calendar-view')}
          aria-current={activeView === 'calendar-view' ? 'page' : undefined}
        >
          <Calendar size={22} />
          <span>Calendar</span>
        </button>

        <button 
          className={`mobile-nav-item ${activeView === 'ai-assistant-view' ? 'active' : ''}`}
          onClick={() => setActiveView('ai-assistant-view')}
          aria-current={activeView === 'ai-assistant-view' ? 'page' : undefined}
        >
          <Sparkles size={22} />
          <span>AI</span>
        </button>
        
        <button 
          className={`mobile-nav-item ${activeView === 'settings-view' ? 'active' : ''}`}
          onClick={() => setActiveView('settings-view')}
          aria-current={activeView === 'settings-view' ? 'page' : undefined}
        >
          <SettingsIcon size={22} />
          <span>Settings</span>
        </button>
      </nav>

      {/* Unified Log Entry Modal popup */}
      <UpgradeModal 
        isOpen={isUpgradeOpen}
        onClose={() => setIsUpgradeOpen(false)}
        onSuccess={async () => {
          await fetchData();
          showToast('Welcome to VitalDiary Premium! All clinical features are unlocked.', 'success');
        }}
        featureTrigger={upgradeTrigger}
        onOpenPolicy={setPolicyModal}
      />

      <PolicyModal type={policyModal} onClose={() => setPolicyModal(null)} />

      {isHelpGuideOpen && (
        <HelpGuideModal
          onClose={() => setIsHelpGuideOpen(false)}
          onNavigate={setActiveView}
        />
      )}

      <LogModal 
        isOpen={modalOpen}
        onClose={handleCloseLogModal}
        logToEdit={logToEdit}
        onSaveVitals={handleSaveVitals}
        onSaveGlucose={handleSaveGlucose}
        onSaveWeight={handleSaveWeight}
        onSaveReport={handleSaveReport}
        showToast={showToast}
        selectedCalendarDate={calendarDate}
        isPremium={isPremium}
        onOpenUpgrade={handleOpenUpgrade}
      />

      {/* Database waking status loader for cold-starts */}
      {dbWaking && (
        <div className="db-waking-overlay">
          <div className="db-waking-card">
            <Loader2 className="animate-spin color-primary mb-3" size={36} />
            <h3>Database is warming up</h3>
            <p>Railway database container is waking up from sleeping mode. This occurs on initial request and takes 10–25 seconds.</p>
            <div className="progress-badge">
              Connecting attempt {dbWaking.attempt} of {dbWaking.maxAttempts}...
            </div>
          </div>
        </div>
      )}


      {/* Toast Notification Container */}
      <div className="toast-container">
        {toasts.map(toast => (
          <Toast key={toast.id} toast={toast} onClose={removeToast} />
        ))}
      </div>

    </div>
  );
};
