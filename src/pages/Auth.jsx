import { useState } from 'react';

export default function Auth({ onLogin }) {
  const [isLogin, setIsLogin] = useState(true);
  const [form, setForm] = useState({ name: '', email: '', password: '', age: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();

    const endpoint = isLogin ? '/login' : '/register';

    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL}/api/auth${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });

      const data = await res.json();

      if(res.ok) {
        localStorage.setItem('cuzzoUser', JSON.stringify(data.user));
        localStorage.setItem('cuzzoToken', data.token);
        onLogin(data.user);
      } else {
        alert(data.message || data.error);
      }
    } catch (err) {
      alert('Server error. Is backend running?');
    }
  }

  return (
    <div style={{padding: '50px', maxWidth: '400px', margin: '50px auto', border: '1px solid #ccc', borderRadius: '10px'}}>
      <h1 style={{textAlign: 'center'}}>Cuzzo 🔥</h1>
      <h2 style={{textAlign: 'center'}}>{isLogin ? 'Login' : 'Register'}</h2>
      <form onSubmit={handleSubmit} style={{display: 'flex', flexDirection: 'column', gap: '10px'}}>
        {!isLogin && 
          <>
            <input 
              placeholder="Name" 
              value={form.name}
              onChange={e => setForm({...form, name: e.target.value})} 
              required
            />
            <input 
              placeholder="Age" 
              type="number"
              value={form.age}
              onChange={e => setForm({...form, age: e.target.value})} 
              required
            />
          </>
        }
        <input 
          placeholder="Email" 
          type="email"
          value={form.email}
          onChange={e => setForm({...form, email: e.target.value})} 
          required
        />
        <input 
          placeholder="Password" 
          type="password"
          value={form.password}
          onChange={e => setForm({...form, password: e.target.value})} 
          required
        />
        <button type="submit">{isLogin ? 'Login' : 'Register'}</button>
      </form>
      <p onClick={() => setIsLogin(!isLogin)} style={{cursor: 'pointer', textAlign: 'center', marginTop: '15px'}}>
        {isLogin ? 'Need an account? Register' : 'Have an account? Login'}
      </p>
    </div>
  )
}