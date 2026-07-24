import { useState } from 'react';

export default function Matches({ onChat }) {
  // Demo matches - these show up after you "like" someone
  const [matches] = useState([
    {
      id: 1,
      name: "Tunde",
      age: 29,
      photo: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200",
      lastMessage: "Hey! Love your profile 💼",
      time: "2m ago"
    },
    {
      id: 2,
      name: "Emeka", 
      age: 26,
      photo: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=200",
      lastMessage: "Jollof run this weekend?",
      time: "1h ago"
    },
    {
      id: 3,
      name: "Samuel",
      age: 31,
      photo: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=200",
      lastMessage: "What's your favorite song? 🎵",
      time: "Yesterday"
    }
  ]);

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
      padding: '20px',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial',
      position: 'relative'
    }}>
      <link href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600&display=swap" rel="stylesheet" />
      
      {/* Background hearts */}
      <div style={{position: 'absolute', top: '10%', left: '10%', fontSize: '40px', opacity: 0.2}}>❤️</div>
      <div style={{position: 'absolute', bottom: '15%', right: '15%', fontSize: '45px', opacity: 0.2}}>💕</div>

      <div style={{maxWidth: '600px', margin: '0 auto', zIndex: 10, position: 'relative'}}>
        <h1 style={{
          color: 'white', 
          fontSize: '36px', 
          fontWeight: '800', 
          textAlign: 'center',
          marginBottom: '30px',
          textShadow: '0 4px 10px rgba(0,0,0,0.3)'
        }}>
          Your Matches 💘
        </h1>

        {matches.map(match => (
          <div 
            key={match.id}
            onClick={() => onChat(match)}
            style={{
              background: 'white',
              borderRadius: '20px',
              padding: '15px',
              marginBottom: '15px',
              display: 'flex',
              alignItems: 'center',
              cursor: 'pointer',
              boxShadow: '0 10px 30px rgba(0,0,0,0.2)',
              transition: 'transform 0.2s'
            }}
            onMouseEnter={e => e.currentTarget.style.transform = 'scale(1.02)'}
            onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
          >
            <img 
              src={match.photo} 
              style={{
                width: '60px',
                height: '60px',
                borderRadius: '50%',
                objectFit: 'cover',
                marginRight: '15px'
              }}
            />
            <div style={{flex: 1}}>
              <h3 style={{margin: '0', color: '#1e3a8a', fontSize: '18px', fontWeight: '700'}}>
                {match.name}, {match.age}
              </h3>
              <p style={{margin: '5px 0 0 0', color: '#64748b', fontSize: '14px'}}>
                {match.lastMessage}
              </p>
            </div>
            <span style={{color: '#94a3b8', fontSize: '12px'}}>{match.time}</span>
          </div>
        ))}
      </div>
    </div>
  );
}