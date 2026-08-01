import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import { useAuth } from '../context/AuthContext';
import { getAuthErrorMessage } from '../utils/authError';
import { countryOptions, getStateOptions } from '../utils/locationData';
import './Auth.css';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

function Register() {
  const [formData, setFormData] = useState({
    name: '', email: '', password: '', age: '', gender: '', lookingFor: '', country: '', state: ''
  });
  const [error, setError] = useState('');
  const { login } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
      ...(name === 'country' ? { state: '' } : {})
    }));
  };

  const handleRegister = async (e) => {
    e.preventDefault();
    setError('');

    try {
      const dataToSend = {
        ...formData,
        email: formData.email.trim().toLowerCase(),
        name: formData.name.trim(),
        age: Number(formData.age),
        gender: formData.gender ? formData.gender.toLowerCase() : '',
        lookingFor: formData.lookingFor ? formData.lookingFor.toLowerCase() : '',
        country: formData.country.trim(),
        state: formData.state.trim()
      };

      const res = await axios.post(`${API_URL}/api/auth/register`, dataToSend);
      login(res.data.user, res.data.token);
      navigate('/complete-profile');
    } catch (err) {
      setError(getAuthErrorMessage(err, 'Registration failed'));
    }
  };

  return (
    <div className="auth-container">
      <div className="auth-box">
        <h1 className="logo">CUZZO'S 🔥</h1>
        <h2>Create Account</h2>
        {error && <p className="auth-error">{error}</p>}

        <form onSubmit={handleRegister}>
          <input name="name" placeholder="Name" onChange={handleChange} required />
          <input name="email" type="email" placeholder="Email" onChange={handleChange} required />
          <input name="password" type="password" placeholder="Password" onChange={handleChange} required />
          <input name="age" type="number" placeholder="Age" onChange={handleChange} required />
          
          <select name="gender" value={formData.gender} onChange={handleChange} required>
           <option value="">I am...</option>
           <option value="male">Male</option>
           <option value="female">Female</option>
           <option value="both">Other</option>
          </select>

          <select name="lookingFor" value={formData.lookingFor} onChange={handleChange} required>
           <option value="">Looking for...</option>
           <option value="male">Men</option>
           <option value="female">Women</option>
           <option value="both">Both</option>
          </select>

          <select name="country" value={formData.country} onChange={handleChange} required>
            <option value="">Select country</option>
            {countryOptions.map((country) => (
              <option key={country} value={country}>{country}</option>
            ))}
          </select>

          <select name="state" value={formData.state} onChange={handleChange} required disabled={!formData.country}>
            <option value="">Select state</option>
            {getStateOptions(formData.country).map((stateName) => (
              <option key={stateName} value={stateName}>{stateName}</option>
            ))}
          </select>

          <button type="submit" className="btn-primary">Create Account</button>
        </form>

        <p className="auth-switch">
          Already have an account? <Link to="/login">Login here</Link>
        </p>
      </div>
    </div>
  );
}

export default Register;