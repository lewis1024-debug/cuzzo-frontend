import { useState } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';
import { Eye, EyeOff, Check, X } from 'lucide-react';
import './Auth.css';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

function ResetPassword() {
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const { token: pathToken } = useParams();
  const [searchParams] = useSearchParams();
  const token = pathToken || searchParams.get('token');
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (!token || !/^[a-f\d]{64}$/i.test(token)) {
      setError('Invalid link');
      return;
    }
    try {
      await axios.post(`${API_URL}/api/auth/reset-password/${token}`, { password });
      setSuccess(true);
      setTimeout(() => navigate('/login'), 2000);
    } catch (err) {
      setError(err.response?.data?.message || 'Invalid link');
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-box">
        <h1 className="logo">CUZZO'S 🔥</h1>
        <h2>Set New Password</h2>
        {error && <p className="auth-error">{error}</p>}
        {success && <p className="auth-success">Password updated! Redirecting...</p>}
        
        {!success && (
          <form onSubmit={handleSubmit}>
            <div className="password-wrapper">
              <input type={showPassword ? "text" : "password"} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New Password" required />
              <button type="button" onClick={() => setShowPassword(!showPassword)} className="eye-btn">
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
            <button type="submit" className="btn-primary">Reset Password</button>
          </form>
        )}
      </div>
    </div>
  );
}
export default ResetPassword;