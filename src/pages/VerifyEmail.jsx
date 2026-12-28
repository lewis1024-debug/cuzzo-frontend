import { useEffect, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import axios from 'axios';
import { apiOrigin as API_URL } from '../apiConfig';
import FunLoading from '../components/FunLoading';
import { funCopy } from '../utils/funMessages';
import './Auth.css';

function VerifyEmail() {
  const [searchParams] = useSearchParams();
  const [status, setStatus] = useState('loading');
  const verificationRequest = useRef(null);
  const token = searchParams.get('token');

  useEffect(() => {
    if (!token) {
      setStatus('invalid');
      return;
    }

    if (verificationRequest.current?.token !== token) {
      verificationRequest.current = {
        token,
        promise: axios.get(`${API_URL}/api/auth/verify-email`, { params: { token } })
      };
    }

    verificationRequest.current.promise
      .then(() => setStatus('success'))
      .catch((error) => {
        setStatus(error?.response?.status === 400 ? 'invalid' : 'error');
      });
  }, [token]);

  return (
    <div className="auth-container">
      <FunLoading active={status === 'loading' && Boolean(token)} kind="wake" />
      <div className="auth-box">
        <h1 className="logo">CUZZO</h1>
        <h2>Email verification</h2>
        {status === 'loading' && <p role="status">{funCopy.button}</p>}
        {status === 'success' && (
          <>
            <p className="auth-success" role="status">Your email has been verified. You can now log in.</p>
            <p className="auth-switch"><Link to="/login">Continue to login</Link></p>
          </>
        )}
        {status === 'invalid' && (
          <>
            <p className="auth-error" role="alert">This verification link is invalid or has already been used.</p>
            <p className="auth-switch">
              <Link to="/login">Go to login to request another verification email</Link>
            </p>
          </>
        )}
        {status === 'error' && (
          <>
            <p className="auth-error" role="alert">We could not verify your email right now. Please try again later.</p>
            <p className="auth-switch"><Link to="/login">Go to login</Link></p>
          </>
        )}
      </div>
    </div>
  );
}

export default VerifyEmail;
