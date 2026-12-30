import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AuthProvider, useAuth } from './context/AuthContext'
import { PrivacyProvider } from './context/PrivacyContext'
import PrivacyChoices from './components/PrivacyChoices'
import AnnouncementBanner from './components/AnnouncementBanner'
import ProtectedRoute from './components/ProtectedRoute'
import Navbar from './components/Navbar' // <- your navbar
import { applyAppSettings, loadAppSettings, markAccountSettingsLoaded, mergeAccountChatSettings, saveAppSettings } from './utils/appSettings'
import userApi from './api/userApi'
import { apiOrigin } from './apiConfig'
import { useMessageNotifications } from './hooks/useMessageNotifications'
import { useHeartbeat } from './hooks/usePresence'
import Alerts from './pages/Alerts'
import Maintenance from './pages/Maintenance'
import './app-theme.css'

// Import pages
import { useInactivityLogout } from './hooks/useInactivityLogout'
import { useSessionExpiry } from './hooks/useSessionExpiry'
import useAppInstall from './hooks/useAppInstall'
import LandingPage from './pages/LandingPage'
import Login from './pages/Login'
import Register from './pages/Register'
import Swipe from './pages/Swipe'
import Profile from './pages/Profile'
import CompleteProfile from './pages/CompleteProfile'
import Matches from './pages/Matches'
import Chats from './pages/Chats'
import Chat from './pages/Chat'
import ForgotPassword from './pages/ForgotPassword'
import ResetPassword from './pages/ResetPassword'
import VerifyEmail from './pages/VerifyEmail'
import LegalPage from './pages/LegalPage'
import Settings from './pages/Settings'
import Unsubscribe from './pages/Unsubscribe'
import LogoutAll from './pages/LogoutAll'
import { AdminLogin, AdminLayout, AdminOverview, AdminUsers, AdminUserDetail, AdminReports, AdminEmailLogs, AdminSettings } from './pages/admin/AdminPanel'
import { AdminSupport, AdminAnalytics, AdminSafety, AdminBroadcast } from './pages/admin/AdminExtras'

function AppPreferences() {
  const { user, token } = useAuth();
  const userId = user?._id || user?.id;

  useEffect(() => {
    const initial = loadAppSettings(userId);
    applyAppSettings(initial);
    if (!token || !userId) return undefined;
    let active = true;
    userApi.get('/profile/settings', { timeout: 8000 }).then(({ data }) => {
      if (!active) return;
      const current = loadAppSettings(userId);
      const next = mergeAccountChatSettings(current, initial, data);
      for (const key of ['sound', 'messageNotifications']) {
        if (typeof data?.[key] === 'boolean' && current[key] === initial[key]) next[key] = data[key];
      }
      saveAppSettings(next, userId);
      markAccountSettingsLoaded(userId, true);
    }).catch((error) => {
      console.error('Could not load notification preferences:', error);
      if (active) markAccountSettingsLoaded(userId, false);
    });
    return () => { active = false; };
  }, [token, userId]);

  return null;
}

// Layout wrapper for pages with navbar
function AppLayout({ children }) {
  return (
    <div style={{ paddingBottom: '80px' }}> {/* padding so content doesn't hide behind navbar */}
      {children}
      <Navbar />
    </div>
  )
}

function AppRoutes({ location }) {
  const { finishLogout, isLoggingOut, token, user } = useAuth();
  const { pathname } = location;
  const appInstall = useAppInstall();

  useInactivityLogout();
  useSessionExpiry();
  useMessageNotifications(token, user?._id || user?.id);
  useHeartbeat(token);

  useLayoutEffect(() => {
    if (isLoggingOut && (pathname === '/' || pathname === '/register' || pathname === '/login')) {
      finishLogout();
    }
  }, [finishLogout, isLoggingOut, pathname]);

  return (
    <Suspense fallback={<div style={{textAlign: 'center', marginTop: '50px'}}>Loading Cuzzo...</div>}>
      {/* The landing page has its own fixed top bar, and the Admin Panel is not the user app. */}
      <AnnouncementBanner hidden={/^\/(?:$|landing\/?$|admin(?:\/|$))/i.test(pathname)} />
      <Routes location={location}>
        {/* ========== PUBLIC ROUTES - NO NAVBAR ========== */}
        <Route path="/" element={<LandingPage appInstall={appInstall} />} />
        <Route path="/landing" element={<LandingPage appInstall={appInstall} />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/privacy" element={<LegalPage type="privacy" />} />
        <Route path="/terms" element={<LegalPage type="terms" />} />
        <Route path="/cookies" element={<LegalPage type="cookies" />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/reset-password/:token" element={<ResetPassword />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/unsubscribe" element={<Unsubscribe />} />
        <Route path="/security/logout-all" element={<LogoutAll />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminOverview />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="users/:id" element={<AdminUserDetail />} />
          <Route path="reports" element={<AdminReports />} />
          <Route path="support" element={<AdminSupport />} />
          <Route path="analytics" element={<AdminAnalytics />} />
          <Route path="safety" element={<AdminSafety />} />
          <Route path="broadcast" element={<AdminBroadcast />} />
          <Route path="email-logs" element={<AdminEmailLogs />} />
          <Route path="settings" element={<AdminSettings />} />
        </Route>

        {/* Redirect any unknown public routes to landing */}
        {/* ========== PROTECTED ROUTES - WITH NAVBAR ========== */}
        <Route path="/swipe" element={<ProtectedRoute><AppLayout><Swipe /></AppLayout></ProtectedRoute>} />
        <Route path="/discover" element={<ProtectedRoute><AppLayout><Swipe /></AppLayout></ProtectedRoute>} />
        <Route path="/profile" element={<ProtectedRoute><AppLayout><Profile /></AppLayout></ProtectedRoute>} />
        <Route path="/alerts" element={<ProtectedRoute><AppLayout><Alerts /></AppLayout></ProtectedRoute>} />
        <Route path="/settings" element={<ProtectedRoute><AppLayout><Settings /></AppLayout></ProtectedRoute>} />
        <Route path="/settings/notifications" element={<ProtectedRoute><AppLayout><Settings /></AppLayout></ProtectedRoute>} />
        <Route path="/complete-profile" element={<ProtectedRoute><AppLayout><CompleteProfile /></AppLayout></ProtectedRoute>} />
        <Route path="/matches" element={<ProtectedRoute><AppLayout><Matches /></AppLayout></ProtectedRoute>} />
        <Route path="/chats" element={<ProtectedRoute><AppLayout><Chats /></AppLayout></ProtectedRoute>} />
        <Route path="/chat/:userId" element={<ProtectedRoute><AppLayout><Chat /></AppLayout></ProtectedRoute>} />
        <Route path="/profile/:userId" element={<ProtectedRoute><AppLayout><Chat showProfileOnLoad /></AppLayout></ProtectedRoute>} />

        <Route path="*" element={<div style={{textAlign: 'center', marginTop: '50px'}}>404 - Page Not Found</div>} />
      </Routes>
    </Suspense>
  );
}

// Nothing renders until the server has cleared the current route for the signed-in user.
function MaintenanceGate() {
  const location = useLocation();
  const { token } = useAuth();
  const [check, setCheck] = useState(null);
  const [error, setError] = useState('');
  const requestId = useRef(0);
  const { pathname } = location;
  // The Admin Panel has its own sign-in, and app admins need the login page during maintenance.
  const isExempt = /^\/(?:admin(?:\/.*)?|login\/?|privacy\/?|terms\/?|cookies\/?)$/i.test(pathname);

  const refresh = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const { data: settings } = await userApi.get('/settings/public', { timeout: 15000 });
      if (typeof settings.maintenanceMode !== 'boolean' || typeof settings.maintenanceMessage !== 'string') {
        throw new Error('Invalid maintenance settings');
      }
      let isAdmin = false;
      if (settings.maintenanceMode && token) {
        try {
          isAdmin = (await userApi.get('/auth/me', { timeout: 15000 })).data?.role === 'admin';
        } catch (err) {
          if (![401, 403].includes(err.response?.status)) console.error('Could not check your account role:', err);
        }
      }
      if (id !== requestId.current) return;
      setCheck({ ...settings, isAdmin, token, location });
      setError('');
    } catch (err) {
      if (id !== requestId.current) return;
      console.error('Could not load maintenance settings:', err);
      setCheck(null);
      setError('Could not check app availability. Please try again.');
    }
  }, [token, location]);

  useEffect(() => {
    refresh();
    const interval = window.setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    window.addEventListener('cuzzo-maintenance-changed', refresh);
    return () => {
      requestId.current++;
      window.clearInterval(interval);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('cuzzo-maintenance-changed', refresh);
    };
  }, [refresh]);

  // The role only matters during maintenance; otherwise signing in or out must not reset the page.
  const current = check && (!check.maintenanceMode || check.token === token) ? check : null;

  if (!isExempt) {
    if (current?.maintenanceMode && !current.isAdmin) {
      if (pathname !== '/maintenance') {
        return <Navigate to="/maintenance" replace state={{ from: pathname + location.search + location.hash }} />;
      }
      return <Maintenance message={current.maintenanceMessage} onRetry={refresh} error={error} />;
    }
    if (!current || (current.location.pathname === '/maintenance' && pathname !== '/maintenance')) {
      return <main className="maintenance-page"><div className="maintenance-card">
        {error ? <><p role="alert">{error}</p><button type="button" onClick={refresh}>Try Again</button></> : <p role="status">Checking app availability...</p>}
      </div></main>;
    }
    if (pathname === '/maintenance') {
      return <Navigate to={location.state?.from || '/'} replace />;
    }
  }
  // While a newly visited route is being checked, the previously cleared one stays on screen.
  const shownLocation = isExempt || current.location.pathname === pathname ? location : current.location;
  return <>
    {current?.maintenanceMode && current.isAdmin && <div className="maintenance-banner" role="status">Maintenance mode is on. Only admins can access the app.</div>}
    <AppPreferences />
    <AppRoutes location={shownLocation} />
    <PrivacyChoices />
  </>;
}

function App() {
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => controller.abort(), 45000);
    fetch(`${apiOrigin}/health`, { signal: controller.signal, cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Health check returned ${response.status}`);
        const data = await response.json();
        if (data.ok !== true || data.status !== 'awake') throw new Error('Invalid health check response');
      })
      .catch((error) => {
        if (active) console.warn('Backend warm-up failed:', error);
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, []);

  return (
    <AuthProvider>
      <PrivacyProvider>
        <Router>
          <MaintenanceGate />
        </Router>
      </PrivacyProvider>
    </AuthProvider>
  );
}

export default App;