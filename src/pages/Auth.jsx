import { useState } from 'react';
import { apiBaseUrl } from '../apiConfig';

export default function Auth({ onLogin }) {
  const [isLogin, setIsLogin] = useState(true);
  const [form, setForm] = useState({ name: '', email: '', password: '', age: '' });

  const handleSubmit = async (e) => {
    e.preventDefault();
    const endpoint = isLogin ? '/login' : '/register';
    try {
      const res = await fetch(`${apiBaseUrl}/auth${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form)
      });
      const data = await res.json();
      if(res.ok) {
        localStorage.setItem('cuzzoUser', JSON.stringify(data.user));
        localStorage.setItem('cuzzoToken', data.token);
        onLogin(data.user);
        alert(isLogin ? 'Welcome back! 💘' : 'Account created! ❤️')
      } else {
        alert(data.message || data.error);
      }
    } catch (err) {
      alert('Server error. Is backend running?');
    }
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
      display: 'flex', justifyContent: 'center', alignItems: 'center',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial',
      padding: '20px', position: 'relative', overflow: 'hidden'
    }}>
      <link href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600&display=swap" rel="stylesheet" />
      
      {/* Floating Hearts */}
      <div style={{position: 'absolute', top: '8%', left: '10%', fontSize: '40px', animation: 'float 3s ease-in-out infinite'}}>❤️</div>
      <div style={{position: 'absolute', top: '15%', right: '15%', fontSize: '35px', animation: 'float 4s ease-in-out infinite 0.5s'}}>💘</div>
      <div style={{position: 'absolute', bottom: '12%', left: '20%', fontSize: '45px', animation: 'float 3.5s ease-in-out infinite 1s'}}>💕</div>

      {/* Glass Card */}
      <div style={{
        background: 'rgba(255, 255, 255, 0.95)', backdropFilter: 'blur(20px)',
        padding: '50px 35px', borderRadius: '30px',
        boxShadow: '0 25px 70px rgba(0,0,0,0.4)', width: '100%', maxWidth: '380px',
        textAlign: 'center', zIndex: 10
      }}>
        <h2 style={{color: '#1e3a8a', marginBottom: '5px', fontSize: '28px'}}>{isLogin ? 'Welcome Back ❤️' : 'Join Cuzzo 💘'}</h2>
        <p style={{color: '#2563eb', marginBottom: '25px', fontFamily: "'Dancing Script', cursive", fontSize: '20px'}}>
          {isLogin ? "Let's find your spark." : "Find your person."}
        </p>

        <form onSubmit={handleSubmit}>
          {!isLogin && <input type="text" placeholder="Name" value={form.name} onChange={e=>setForm({...form, name:e.target.value})} required style={inputStyle}/>}
          <input type="email" placeholder="Email" value={form.email} onChange={e=>setForm({...form, email:e.target.value})} required style={inputStyle}/>
          <input type="password" placeholder="Password" value={form.password} onChange={e=>setForm({...form, password:e.target.value})} required style={inputStyle}/>
          {!isLogin && <input type="number" placeholder="Age" value={form.age} onChange={e=>setForm({...form, age:e.target.value})} required style={inputStyle}/>}
          <button type="submit" style={btnStyle}>{isLogin ? 'Login' : 'Register'}</button>
        </form>

        <p style={{marginTop: '20px', color: '#64748b'}}>
          {isLogin ? "Don't have account?" : "Already have account?"} 
          <a href="#" onClick={() => setIsLogin(!isLogin)} style={{color: '#2563eb', fontWeight: '700'}}> {isLogin ? 'Register' : 'Login'}</a>
        </p>
      </div>
      <style>{`@keyframes float {0%, 100% { transform: translateY(0px) } 50% { transform: translateY(-25px) }}`}</style>
    </div>
  );
}

const inputStyle = {padding: '16px', width: '100%', margin: '10px 0', borderRadius: '14px', border: '1px solid #cbd5e1', boxSizing: 'border-box'}
const btnStyle = {padding: '16px', width: '100%', background: 'linear-gradient(90deg, #2563eb, #1e40af)', color: 'white', border: 'none', borderRadius: '14px', marginTop: '15px', fontWeight: '700'}