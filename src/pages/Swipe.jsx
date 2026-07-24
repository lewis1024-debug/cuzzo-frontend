import { useState } from 'react';

export default function Swipe() {
  const [profiles] = useState([
    {
      id: 1,
      name: "Tunde",
      age: 29,
      country: "Lagos, Nigeria",
      bio: "CEO energy. Suit up and show up 💼 Love deep talks and good food",
      photo: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=500"
    },
    {
      id: 2,
      name: "Emeka",
      age: 26,
      country: "Abuja, Nigeria", 
      bio: "Chill vibes only 😎 Gym, movies, and weekend jollof runs",
      photo: "https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=500"
    },
    {
      id: 3,
      name: "Samuel",
      age: 31,
      country: "Accra, Ghana",
      bio: "Entrepreneur + Music lover. Looking for my partner in crime 🎵",
      photo: "https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=500"
    }
  ]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [showMatch, setShowMatch] = useState(false);
  const [matchedProfile, setMatchedProfile] = useState(null);

  const handleSwipe = (liked) => {
    if(liked) {
      // Instant Match!
      setMatchedProfile(profiles[currentIndex]);
      setShowMatch(true);
      
      // Hide match screen after 2.5s and go to next
      setTimeout(() => {
        setShowMatch(false);
        goToNext();
      }, 2500);
    } else {
      goToNext();
    }
  };

  const goToNext = () => {
    if(currentIndex < profiles.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      alert("That's everyone for now! Check back later 💘");
      setCurrentIndex(0); // restart
    }
  };

  const currentProfile = profiles[currentIndex];

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
      display: 'flex',
      justifyContent: 'center',
      alignItems: 'center',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Arial',
      padding: '20px',
      position: 'relative',
      overflow: 'hidden'
    }}>
      <link href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600&display=swap" rel="stylesheet" />
      
      {/* Love + Butterflies Background */}
      <div style={{position: 'absolute', top: '8%', left: '10%', fontSize: '40px', animation: 'float 3s ease-in-out infinite'}}>❤️</div>
      <div style={{position: 'absolute', top: '15%', right: '15%', fontSize: '35px', animation: 'float 4s ease-in-out infinite 0.5s'}}>💘</div>
      <div style={{position: 'absolute', bottom: '12%', left: '20%', fontSize: '45px', animation: 'float 3.5s ease-in-out infinite 1s'}}>💕</div>
      <div style={{position: 'absolute', top: '20%', left: '15%', fontSize: '35px', animation: 'flutter 5s ease-in-out infinite'}}>🦋</div>
      <div style={{position: 'absolute', bottom: '25%', right: '20%', fontSize: '30px', animation: 'flutter 6s ease-in-out infinite 1s'}}>🦋</div>

      {/* IT'S A MATCH SCREEN */}
      {showMatch && matchedProfile && (
        <div style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          background: 'rgba(37, 99, 235, 0.95)',
          backdropFilter: 'blur(10px)',
          zIndex: 100,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          alignItems: 'center',
          animation: 'fadeIn 0.3s ease-in'
        }}>
          <div style={{fontSize: '80px', animation: 'bounce 1s ease-in-out infinite'}}>💘</div>
          <h1 style={{
            color: 'white', 
            fontSize: '42px', 
            fontWeight: '800', 
            margin: '20px 0 10px 0',
            textShadow: '0 4px 10px rgba(0,0,0,0.3)'
          }}>
            IT'S A MATCH!
          </h1>
          <p style={{color: 'white', fontSize: '20px', marginBottom: '30px'}}>
            You and {matchedProfile.name} liked each other
          </p>
          <img 
            src={matchedProfile.photo} 
            alt={matchedProfile.name}
            style={{
              width: '150px',
              height: '150px',
              borderRadius: '50%',
              border: '4px solid white',
              objectFit: 'cover',
              boxShadow: '0 10px 30px rgba(0,0,0,0.3)'
            }}
          />
        </div>
      )}

      {/* Swipe Card */}
      {!showMatch && currentProfile && (
        <div style={{
          background: 'white',
          borderRadius: '30px',
          boxShadow: '0 25px 70px rgba(0,0,0,0.4)',
          width: '100%',
          maxWidth: '380px',
          minHeight: '580px',
          overflow: 'hidden',
          zIndex: 10,
          display: 'flex',
          flexDirection: 'column'
        }}>
          {/* Photo */}
          <img 
            src={currentProfile.photo} 
            alt={currentProfile.name}
            style={{
              width: '100%',
              height: '400px',
              objectFit: 'cover'
            }}
          />
          
          {/* Info */}
          <div style={{padding: '25px', flex: 1}}>
            <h2 style={{color: '#1e3a8a', fontSize: '28px', fontWeight: '700', margin: '0 0 5px 0'}}>
              {currentProfile.name}, {currentProfile.age}
            </h2>
            <p style={{color: '#64748b', fontSize: '15px', margin: '0 0 12px 0'}}>📍 {currentProfile.country}</p>
            <p style={{
              color: '#2563eb', 
              fontSize: '16px',
              fontFamily: "'Dancing Script', cursive",
              margin: '0'
            }}>
              "{currentProfile.bio}"
            </p>
          </div>

          {/* Buttons */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-around',
            padding: '20px 30px 30px 30px'
          }}>
            <button 
              onClick={() => handleSwipe(false)}
              style={{
                width: '70px',
                height: '70px',
                borderRadius: '50%',
                border: '3px solid #ef4444',
                background: 'white',
                fontSize: '30px',
                cursor: 'pointer',
                boxShadow: '0 8px 20px rgba(239,68,68,0.3)'
              }}
            >
              ❌
            </button>
            <button 
              onClick={() => handleSwipe(true)}
              style={{
                width: '70px',
                height: '70px',
                borderRadius: '50%',
                border: '3px solid #22c55e',
                background: 'white',
                fontSize: '30px',
                cursor: 'pointer',
                boxShadow: '0 8px 20px rgba(34,197,94,0.3)'
              }}
            >
              ❤️
            </button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px) rotate(0deg); }
          50% { transform: translateY(-25px) rotate(5deg); }
        }
        @keyframes flutter {
          0%, 100% { transform: translateY(0px) translateX(0px) rotate(0deg); }
          25% { transform: translateY(-15px) translateX(10px) rotate(10deg); }
          50% { transform: translateY(-30px) translateX(-5px) rotate(-5deg); }
          75% { transform: translateY(-15px) translateX(8px) rotate(8deg); }
        }
        @keyframes fadeIn {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes bounce {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.2); }
        }
      `}</style>
    </div>
  );
}