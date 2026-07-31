import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import axios from 'axios';
import './Auth.css';

function Register() {
  const [formData, setFormData] = useState({
    name: '', email: '', password: '', age: '', gender: '', lookingFor: ''
  });
  const [error, setError] = useState('');
  const navigate = useNavigate();

  const handleChange = (e) => {
    setFormData({...formData, [e.target.name]: e.target.value});
  };

  const handleRegister = async (e) => {
  e.preventDefault();
  setError('');
  try {
    console.log("RAW formData before send:", formData);
    const dataToSend = {
      ...formData,
      age: Number(formData.age),
      gender: formData.gender.toLowerCase(),
      lookingFor: formData.lookingFor ? formData.lookingFor.toLowerCase() : ''
    };

    console.log("Sending to backend:", dataToSend);

    const res = await axios.post("http://localhost:5000/api/auth/register", dataToSend);

    localStorage.setItem('token', res.data.token);
    localStorage.setItem('user', JSON.stringify(res.data.user));
    localStorage.setItem('myId', res.data.user._id);
    localStorage.setItem('myName', res.data.user.name);

    navigate('/swipe');

  } catch (err) {
    setError(err.response?.data?.msg || 'Registration failed');
  }
};

  return (
    <div className="auth-container">
      <div className="auth-box">
        <h1 className="logo">CUZZO'S 🔥</h1>
        <h2>Create Account</h2>
        {error && <p className="error">{error}</p>}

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