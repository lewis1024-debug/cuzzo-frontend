import { useNavigate } from 'react-router-dom';

export default function Logout({ setUser }) { // we get setUser from App.jsx
  const navigate = useNavigate();

  const handleLogout = () => {
    localStorage.removeItem('cuzzoUser'); // 1. Clear storage
    setUser(null); // 2. Clear state in App.jsx
    navigate('/'); // 3. Send to landing page
  };

  const handleCancel = () => {
    navigate('/profile'); // Go back to profile
  };

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
      display: 'flex', justifyContent: 'center', alignItems: 'center',
      fontFamily: "'Poppins', sans-serif", padding: '20px', position: 'relative', overflow: 'hidden'
    }}>
      <link href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600;700&family=Poppins:wght@400;600;700&display=swap" rel="stylesheet" />

      {/* Background hearts */}
      <div style={{position: 'absolute', top: '10%', left: '10%', fontSize: '40px', opacity: 0.2}}>❤️</div>
      <div style={{position: 'absolute', bottom: '15%', right: '15%', fontSize: '45px', opacity: 0.2}}>💔</div>

      <div style={{
        background: 'white',
        borderRadius: '30px',
        padding: '40px 30px',
        width: '100%',
        maxWidth: '400px',
        textAlign: 'center',
        boxShadow: '0 25px 70px rgba(0,0,0,0.4)',
        zIndex: 10
      }}>
        <div style={{fontSize: '60px', marginBottom: '20px'}}>😢</div>
        <h2 style={{color: '#1e3a8a', fontSize: '28px', fontWeight: '800', marginBottom: '18px'}}>
          Are you sure?
        </h2>
        <p style={{color: '#64748b', fontSize: '16px', marginBottom: '30px'}}>
          You'll have to login again to see your matches ❤️
        </p>

        <button onClick={handleLogout} style={{
          width: '100%',
          padding: '16px',
          background: '#ef4444',
          color: 'white',
          border: 'none',
          borderRadius: '15px',
          fontSize: '16px',
          fontWeight: '700',
          cursor: 'pointer',
          marginBottom: '12px'
        }}>
          Yes, Logout
        </button>

        <button onClick={handleCancel} style={{
          width: '100%',
          padding: '16px',
          background: 'white',
          color: '#2563eb',
          border: '2px solid #2563eb',
          borderRadius: '15px',
          fontSize: '16px',
          fontWeight: '700',
          cursor: 'pointer'
        }}>
          Cancel
        </button>
      </div>
    </div>
  );
}