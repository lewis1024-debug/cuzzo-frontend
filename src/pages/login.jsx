import { useState } from 'react';
import api from '../utils/axiosConfig';

export default function Login() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleLogin = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post('/auth/login', { email, password });
      localStorage.setItem('token', res.data.token);
      localStorage.setItem('cuzzoUser', JSON.stringify(res.data.user));
      alert('Login successful 🎉');
      console.log(res.data);
      // redirect to dashboard here
      window.location.href = '/swipe'
    } catch (err) {
      alert('Login failed. Check your email or password');
      console.error(err.response?.data || err.message);
    }
  };

  return (
    <form onSubmit={handleLogin} style={{display: 'flex', flexDirection: 'column', gap: '10px', maxWidth: '300px', margin: '50px auto'}}>
      <h2>Login to Cuzzo</h2>
      <input type="email" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input type="password" placeholder="Password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <button type="submit">Login</button>
    </form>
  );
}