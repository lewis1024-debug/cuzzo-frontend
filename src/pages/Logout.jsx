export default function Logout({ onLogout, setPage }) {
  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      padding: '20px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial'
    }}>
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
        <h2 style={{color: '#1e3a8a', fontSize: '28px', fontWeight: '800', marginBottom: '10px'}}>
          Are you sure?
        </h2>
        <p style={{color: '#64748b', fontSize: '16px', marginBottom: '30px'}}>
          You'll have to login again to see your matches 💘
        </p>

        <button 
          onClick={onLogout}
          style={{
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
          }}
        >
          Yes, Logout
        </button>

        <button 
          onClick={() => setPage('profile')}
          style={{
            width: '100%',
            padding: '16px',
            background: 'white',
            color: '#2563eb',
            border: '2px solid #2563eb',
            borderRadius: '15px',
            fontSize: '16px',
            fontWeight: '700',
            cursor: 'pointer'
          }}
        >
          Cancel
        </button>
      </div>
    </div>
  );
}