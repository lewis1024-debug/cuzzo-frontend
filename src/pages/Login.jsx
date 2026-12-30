import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import userApi from '../api/userApi';
import { apiOrigin as API_URL } from '../apiConfig';
import { Eye, EyeOff } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { getAuthErrorMessage } from '../utils/authError';
import BrandMark from '../components/BrandMark';
import Turnstile from '../components/Turnstile';
import useTurnstileEnabled from '../hooks/useTurnstileEnabled';
import { getNotificationDestination } from '../utils/notificationDestination';
import FunLoading, { LoadingSpinner } from '../components/FunLoading';
import './Auth.css';

function Login() {
  const [formData, setFormData] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [canResendVerification, setCanResendVerification] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendMessage, setResendMessage] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [challengeVersion, setChallengeVersion] = useState(0);
  const turnstileEnabled = useTurnstileEnabled();
  const { login, isAuthenticated, isLoggingOut } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const destination = getNotificationDestination(location.search);

  useEffect(() => {
    if (isAuthenticated && !isLoggingOut && destination) navigate(destination, { replace: true });
  }, [destination, isAuthenticated, isLoggingOut, navigate]);

  useEffect(() => setTurnstileToken(''), [turnstileEnabled]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
    setCanResendVerification(false);
    setResendMessage('');
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if ((turnstileEnabled !== false && !turnstileToken) || loading) return;
    setError('');
    setLoading(true);

    const dataToSend = {
      email: formData.email.trim().toLowerCase(),
      password: formData.password,
      ...(turnstileEnabled ? { turnstileToken } : {})
    };

    try {
      console.log('Login API URL:', `${API_URL}/api/auth/login`);
      const res = await userApi.post(`${API_URL}/api/auth/login`, dataToSend);
      login(res.data.user, res.data.token);
      const loggedInUser = res.data.user;
      const isComplete =
        loggedInUser?.isProfileComplete === true ||
        loggedInUser?.profileComplete === true ||
        (loggedInUser?.photos?.length > 0 && loggedInUser?.bio);
      navigate(destination || (isComplete ? '/swipe' : '/complete-profile'), { replace: true });
    } catch (err) {
      const responseData = err?.response?.data;
      setError(responseData?.message || getAuthErrorMessage(err, 'Login failed'));
      setCanResendVerification(responseData?.canResendVerification === true);
    } finally {
      setTurnstileToken('');
      setChallengeVersion((version) => version + 1);
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setResendLoading(true);
    setError('');
    setResendMessage('');

    try {
      const res = await userApi.post(`${API_URL}/api/auth/resend-verification`, {
        email: formData.email.trim().toLowerCase()
      });
      setResendMessage(res.data.message);
      setCanResendVerification(false);
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Could not resend verification email'));
    } finally {
      setResendLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-box">
        <Link to="/" className="auth-logo-link" aria-label="Cuzzo home">
          <h1 className="auth-brand-heading" aria-label="Cuzzo"><BrandMark variant="auth" /></h1>
        </Link>
        <h2>Login</h2>
        {location.state?.message && <p role="status">{location.state.message}</p>}
        {error && <p className="auth-error" role="alert">{error}</p>}

        <form onSubmit={handleLogin}>
          <input 
            name="email" 
            type="email" 
            placeholder="Email" 
            onChange={handleChange} 
            value={formData.email} 
            disabled={loading || resendLoading}
            required 
            autoComplete="email"
          />
          
          {/* PASSWORD WITH EYE ICON */}
          <div className="password-wrapper">
            <input
              name="password"
              type={showPassword ? "text" : "password"}
              placeholder="Password"
              onChange={handleChange}
              value={formData.password}
              disabled={loading || resendLoading}
              required
              autoComplete="current-password"
            />
            <button 
              type="button" 
              onClick={() => setShowPassword(!showPassword)} 
              className="eye-btn"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>

          {turnstileEnabled === true && <Turnstile key={challengeVersion} onVerify={setTurnstileToken} />}
          {turnstileEnabled === null && <p role="status">Checking verification settings…</p>}
          <button 
            type="submit" 
            className="btn-primary"
            disabled={loading || resendLoading || turnstileEnabled === null || (turnstileEnabled && !turnstileToken)}
          >
            {loading ? <><LoadingSpinner />Logging you in...</> : 'Login'}
          </button>
          <FunLoading active={loading} kind="wake" spinner={false} />
        </form>

        {canResendVerification && (
          <button
            type="button"
            className="btn-primary"
            onClick={handleResendVerification}
            disabled={loading || resendLoading || !formData.email.trim()}
          >
            {resendLoading ? <><LoadingSpinner />Sending email...</> : 'Resend verification email'}
          </button>
        )}
        <FunLoading active={resendLoading} kind="wake" spinner={false} />
        {resendMessage && <p className="auth-success" role="status">{resendMessage}</p>}

        {/* FORGOT PASSWORD LINK */}
        <p className="forgot-password">
          <Link to="/forgot-password">Forgot Password?</Link>
        </p>

        <p className="auth-switch">
          Don't have an account? <Link to="/register">Sign up here</Link>
        </p>

        <p className="auth-legal-links">
          <Link to="/privacy">Privacy Policy</Link>
          <span aria-hidden="true">·</span>
          <Link to="/terms">Terms of Service</Link>
          <span aria-hidden="true">·</span>
          <Link to="/cookies">Cookie Policy</Link>
        </p>
      </div>
    </div>
  );
}

export default Login;