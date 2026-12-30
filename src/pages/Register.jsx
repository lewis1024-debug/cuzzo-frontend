import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import userApi from '../api/userApi';
import { apiOrigin as API_URL } from '../apiConfig';
import { Eye, EyeOff, Check, X } from 'lucide-react';
import { getAuthErrorMessage } from '../utils/authError';
import { countryOptions, getStateOptions } from '../utils/locationData';
import useUsernameAvailability, { normalizeUsername, USERNAME_HINT } from '../hooks/useUsernameAvailability';
import BrandMark from '../components/BrandMark';
import Turnstile from '../components/Turnstile';
import useTurnstileEnabled from '../hooks/useTurnstileEnabled';
import FunLoading, { LoadingSpinner } from '../components/FunLoading';
import './Auth.css';

function Register() {
  const location = useLocation();
  const [formData, setFormData] = useState({
    name: '', username: '', email: '', password: '', age: '', gender: '', lookingFor: '', country: '', state: ''
  });
  const usernameAvailability = useUsernameAvailability(formData.username);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [signupsPaused, setSignupsPaused] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [challengeVersion, setChallengeVersion] = useState(0);
  const turnstileEnabled = useTurnstileEnabled();
  const [passwordRules, setPasswordRules] = useState({
    length: false,
    lower: false,
    upper: false,
    number: false,
    special: false
  });
  // MUST MATCH BACKEND REGEX: 1 upper, 1 lower, 1 number, 1 special, min 8
  const passwordRegex = /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{8,}$/;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
     ...prev,
      [name]: value,
     ...(name === 'country'? { state: '' } : {}) // reset state when country changes
    }));

    if (name === 'password') {
      checkPasswordRules(value);
    }
    if (name === 'username') usernameAvailability.retry();
  };

  // Check each rule separately for checklist
  const checkPasswordRules = (password) => {
    setPasswordRules({
      length: password.length >= 8,
      lower: /[a-z]/.test(password),
      upper: /[A-Z]/.test(password),
      number: /\d/.test(password),
      special: /[@$!%*?&]/.test(password)
    });
  };

  const passwordStrength = Object.values(passwordRules).filter(Boolean).length;

  const getStrengthText = () => {
    if (passwordStrength <= 2) return 'weak';
    if (passwordStrength <= 4) return 'medium';
    return 'strong';
  };

  const isPasswordStrong = passwordStrength === 5;

  useEffect(() => setTurnstileToken(''), [turnstileEnabled]);

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');
    if ((turnstileEnabled !== false && !turnstileToken) || loading) return;

    if (usernameAvailability.status !== 'available') {
      setError('Choose an available username before registering.');
      return;
    }

    // 1. FRONTEND VALIDATION - MUST MATCH auth.js
    if (!passwordRegex.test(formData.password)) {
      setError('Password must be at least 8 characters with 1 uppercase, 1 lowercase, 1 number, and 1 special character @$!%*?&');
      return;
    }

    const parsedAge = Number(formData.age);
    if (!formData.age || Number.isNaN(parsedAge) || parsedAge < 18) {
      setError('You must be at least 18 years old to join CUZZO');
      return;
    }

    const dataToSend = {
     ...formData,
      email: formData.email.trim().toLowerCase(),
      username: normalizeUsername(formData.username),
      name: formData.name.trim(),
      age: parsedAge,
      gender: formData.gender? formData.gender.toLowerCase() : '',
      lookingFor: formData.lookingFor? formData.lookingFor.toLowerCase() : '',
      country: formData.country.trim(),
      state: formData.state.trim(),
      ...(turnstileEnabled ? { turnstileToken } : {}),
    };

    setLoading(true);
    try {
      const res = await userApi.post(`${API_URL}/api/auth/register`, dataToSend);
      setSuccess(res.data.message || 'Check your email for a verification link.');
    } catch (err) {
      if (err.response?.status === 403 && err.response?.data?.message === 'Signups are paused. Please check back soon.') {
        setSignupsPaused(true);
      } else {
        setError(getAuthErrorMessage(err, 'Registration failed'));
      }
      if (err.response?.status === 409) usernameAvailability.retry();
    } finally {
      setTurnstileToken('');
      setChallengeVersion((version) => version + 1);
      setLoading(false);
    }
  };

  const Rule = ({ met, text }) => (
    <div className={`password-rule ${met? 'met' : ''}`}>
      {met? <Check size={14} /> : <X size={14} />}
      <span>{text}</span>
    </div>
  );

  return (
    <div className="auth-container">
      <div className="auth-box">
        <Link to="/" className="auth-logo-link" aria-label="Cuzzo home">
          <BrandMark variant="auth" />
        </Link>
        {!signupsPaused && <h2>Create Account</h2>}
        {location.state?.accountDeleted && (
          <p className="auth-success" role="status">Account deleted</p>
        )}
        {signupsPaused ? (
          <div className="signup-paused" role="status">
            <h2>Signups are paused ⏸️</h2>
            <p>We're doing a quick clean-up. Check back soon - we'll be open again shortly.</p>
            <p className="auth-switch">Already have an account? <Link to="/login">Login here</Link></p>
          </div>
        ) : success ? (
          <>
            <p className="auth-success" role="status">{success}</p>
            <p className="auth-switch">
              <Link to="/login">Continue to login</Link>
            </p>
          </>
        ) : (
          <>
            {error && <p className="auth-error">{error}</p>}
            <form onSubmit={handleRegister}>
              <input name="name" placeholder="Name" onChange={handleChange} value={formData.name} disabled={loading} required />
              <input disabled={loading} name="username"  placeholder="Username" aria-label="Username" aria-describedby="register-username-status" autoComplete="username" maxLength={20} onChange={handleChange} value={formData.username} required />
              <p id="register-username-status" className={`username-status username-status-${usernameAvailability.status}`} aria-live="polite">
                {usernameAvailability.status === 'available' ? '✓ Username available' :
                  usernameAvailability.status === 'taken' ? 'Username already taken.' :
                  usernameAvailability.status === 'checking' ? 'Checking availability…' :
                  usernameAvailability.status === 'error' ? usernameAvailability.message : USERNAME_HINT}
              </p>
              {usernameAvailability.status === 'error' && <button type="button" onClick={usernameAvailability.retry}>Retry username check</button>}
              <input name="email" type="email" placeholder="Email" onChange={handleChange} value={formData.email} disabled={loading} required />

              <div className="password-wrapper">
                <input
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  placeholder="Password"
                  onChange={handleChange}
                  value={formData.password}
                  disabled={loading}
                  required
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="eye-btn">
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>

              {formData.password && (
                <div className="strength-wrapper">
                  <div className="strength-bar-bg">
                    <div
                      className={`strength-bar-fill strength-${getStrengthText()}`}
                      style={{ width: `${(passwordStrength / 5) * 100}%` }}
                    ></div>
                  </div>
                  <p className={`strength-text strength-${getStrengthText()}`}>
                    Strength: {getStrengthText().charAt(0).toUpperCase() + getStrengthText().slice(1)}
                  </p>

                  <div className="password-rules-list">
                    <Rule met={passwordRules.length} text="At least 8 characters" />
                    <Rule met={passwordRules.upper} text="1 Uppercase letter" />
                    <Rule met={passwordRules.lower} text="1 Lowercase letter" />
                    <Rule met={passwordRules.number} text="1 Number" />
                    <Rule met={passwordRules.special} text="1 Special character @$!%*?&" />
                  </div>
                </div>
              )}

              <input name="age" type="number" placeholder="Age 18+" onChange={handleChange} value={formData.age} min="18" disabled={loading} required />

              <select name="gender" value={formData.gender} onChange={handleChange} disabled={loading} required>
                <option value="">I am...</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </select>

              <select name="lookingFor" value={formData.lookingFor} onChange={handleChange} disabled={loading} required>
                <option value="">Looking for...</option>
                <option value="male">Men</option>
                <option value="female">Women</option>
                <option value="both">Both</option>
              </select>

              <select name="country" value={formData.country} onChange={handleChange} disabled={loading} required>
                <option value="">Select country</option>
                {countryOptions.map((country) => (
                  <option key={country} value={country}>{country}</option>
                ))}
              </select>

              <select name="state" value={formData.state} onChange={handleChange} required disabled={loading || !formData.country}>
                <option value="">Select state or region</option>
                {getStateOptions(formData.country).map((stateName) => (
                  <option key={stateName} value={stateName}>{stateName}</option>
                ))}
              </select>

              {turnstileEnabled === true && <Turnstile key={challengeVersion} onVerify={setTurnstileToken} />}
              {turnstileEnabled === null && <p role="status">Checking verification settings…</p>}
              <button
                type="submit"
                className="btn-primary"
                disabled={loading || turnstileEnabled === null || (turnstileEnabled && !turnstileToken) || !isPasswordStrong || usernameAvailability.status !== 'available'}
              >
                {loading ? <><LoadingSpinner />Creating your account...</> : isPasswordStrong ? 'Create Account' : 'Complete Password Requirements'}
              </button>
              <FunLoading active={loading} kind="wake" spinner={false} />
            </form>

            <p className="auth-switch">
              Already have an account? <Link to="/login">Login here</Link>
            </p>

            <p className="auth-legal-links">
              By creating an account, you agree to the <Link to="/terms">Terms of Service</Link>, acknowledge the <Link to="/privacy">Privacy Policy</Link>, and can read the <Link to="/cookies">Cookie Policy</Link>.
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export default Register;