export default function Profile({ user, onLogout, setPage }) {
  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
      padding: '20px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial'
    }}>
      <div style={{maxWidth: '500px', margin: '0 auto'}}>
        <h1 style={{color: 'white', fontSize: '36px', fontWeight: '800', textAlign: 'center', marginBottom: '30px'}}>
          My Profile
        </h1>

        <div style={{background: 'white', borderRadius: '30px', padding: '30px', textAlign: 'center', boxShadow: '0 25px 70px rgba(0,0,0,0.3)'}}>
          <img src={user.photo} style={{width: '120px', height: '120px', borderRadius: '50%', objectFit: 'cover', border: '4px solid #2563eb', marginBottom: '20px'}}/>
          <h2 style={{color: '#1e3a8a', fontSize: '28px', margin: '0 0 5px 0'}}>{user.name}, {user.age}</h2>
          <p style={{color: '#2563eb', fontSize: '16px', fontFamily: "'Dancing Script', cursive", margin: '0 0 25px 0'}}>"{user.bio}"</p>

          <button style={{width: '100%', padding: '14px', background: '#2563eb', color: 'white', border: 'none', borderRadius: '15px', fontSize: '16px', fontWeight: '700', cursor: 'pointer', marginBottom: '12px'}}>
            Edit Profile
          </button>
          
          <button 
            onClick={() => setPage('logout')} 
            style={{width: '100%', padding: '14px', background: 'white', color: '#ef4444', border: '2px solid #ef4444', borderRadius: '15px', fontSize: '16px', fontWeight: '700', cursor: 'pointer'}}>
            Logout
          </button>
        </div>
      </div>
    </div>
  );
}