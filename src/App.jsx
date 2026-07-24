import { useState, useEffect } from 'react';
import Auth from './pages/Auth';
import Swipe from './pages/Swipe';
import Matches from './pages/Matches';
import Chat from './pages/Chat';
import Profile from './pages/Profile';
import Logout from './pages/Logout';

export default function App() {
  const [user, setUser] = useState(null);
  const [page, setPage] = useState('swipe');
  const [activeChat, setActiveChat] = useState(null);

  useEffect(() => {
    const savedUser = localStorage.getItem('cuzzoUser');
    if(savedUser) {
      setUser(JSON.parse(savedUser));
    }
  }, []);

  const handleLogin = (userData) => {
    setUser(userData);
    setPage('swipe'); // go to discover after login
  };

  const handleLogout = () => {
    localStorage.removeItem('cuzzoUser');
    setUser(null);
    setPage('swipe'); // reset page too
  };

  // IMPORTANT: If no user, always show Auth and ignore page state
  if(!user) {
    return <Auth onLogin={handleLogin} />;
  }

  return (
    <div>
      {/* Hide bottom nav on logout page */}
      {page !== 'logout' && (
        <div style={{
          position: 'fixed',
          bottom: 0,
          left: 0,
          right: 0,
          background: 'white',
          display: 'flex',
          justifyContent: 'space-around',
          padding: '12px 15px',
          boxShadow: '0 -4px 15px rgba(0,0,0,0.1)',
          zIndex: 1000
        }}>
          <button onClick={() => setPage('swipe')} style={{border: 'none', background: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', color: page === 'swipe' ? '#2563eb' : '#94a3b8'}}>
            <span style={{fontSize: '26px'}}>🔥</span>
            <span style={{fontSize: '11px', fontWeight: '600'}}>Discover</span>
          </button>
          <button onClick={() => setPage('matches')} style={{border: 'none', background: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', color: page === 'matches' ? '#2563eb' : '#94a3b8'}}>
            <span style={{fontSize: '26px'}}>💘</span>
            <span style={{fontSize: '11px', fontWeight: '600'}}>Matches</span>
          </button>
          <button onClick={() => setPage('profile')} style={{border: 'none', background: 'none', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px', color: page === 'profile' ? '#2563eb' : '#94a3b8'}}>
            <span style={{fontSize: '26px'}}>👤</span>
            <span style={{fontSize: '11px', fontWeight: '600'}}>Profile</span>
          </button>
        </div>
      )}

      <div style={{paddingBottom: page !== 'logout' ? '90px' : '0'}}>
        {page === 'swipe' && <Swipe />}
        {page === 'matches' && <Matches onChat={(match) => {setActiveChat(match); setPage('chat')}} />}
        {page === 'chat' && <Chat match={activeChat} onBack={() => setPage('matches')} />}
        {page === 'profile' && <Profile user={user} onLogout={handleLogout} setPage={setPage} />}
        {page === 'logout' && <Logout onLogout={handleLogout} setPage={setPage} />}
      </div>
    </div>
  );
}