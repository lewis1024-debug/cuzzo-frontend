import React, { useState } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';

function Register() {
  const [form, setForm] = useState({ name: '', age: '', email: '', password: '' });
  const navigate = useNavigate();

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await axios.post('http://localhost:5000/api/auth/register', form);
      alert('Account created! Now you can login 💕');
      navigate('/login');
    } catch (err) {
      console.log(err);
      alert('Server error. Is backend running?');
    }
  };

  return (
    <div style={{ maxWidth: 400, margin: '50px auto' }}>
      <h2>Cuzzo 🔥 Register</h2>
      <form onSubmit={handleSubmit}>
        <input name="name" placeholder="Name" onChange={handleChange} required /><br/>
        <input name="age" placeholder="Age" type="number" onChange={handleChange} required /><br/>
        <input name="email" placeholder="Email" type="email" onChange={handleChange} required /><br/>
        <input name="password" placeholder="Password" type="password" onChange={handleChange} required /><br/>
        <button>Register</button>
      </form>
      <Link to="/login">Have an account? Login</Link>
    </div>
  );
}
export default Register;