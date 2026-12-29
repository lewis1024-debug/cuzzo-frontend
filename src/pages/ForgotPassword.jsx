import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import userApi from '../api/userApi';
import { apiOrigin as API_URL } from '../apiConfig';
import FunLoading, { LoadingSpinner } from '../components/FunLoading';
import './Auth.css';

function ForgotPassword() {
  const { state } = useLocation();
  const [email, setEmail] = useState(state?.email || '');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);

    try {
      const res = await userApi.post(`${API_URL}/api/auth/forgot-password`, { 
        email: email.trim().toLowerCase() 
      });
      setMessage(res.data.message);
    } catch (err) {
      setError(err.response?.data?.message || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-box">
        <h1 className="logo">CUZZO'S 🔥</h1>
        <h2>Reset Password</h2>
        <p className="auth-subtitle">Enter your email and we'll send you a reset link</p>
        
        {error && <p className="auth-error">{error}</p>}
        {message && <p className="auth-success">{message}</p>}

        <form onSubmit={handleSubmit}>
          <input 
            type="email" 
            placeholder="Enter your email" 
            value={email}
            onChange={(e) => setEmail(e.target.value)} 
            disabled={loading}
            required 
          />

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? <><LoadingSpinner />Sending link...</> : 'Send Reset Link'}
          </button>
          <FunLoading active={loading} kind="wake" spinner={false} />
        </form>

        <p className="auth-switch">
          Remember password? <Link to="/login">Back to Login</Link>
        </p>
      </div>
    </div>
  );
}

export default ForgotPassword;