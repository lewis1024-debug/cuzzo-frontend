import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';

export default function LandingPage() {
  const navigate = useNavigate();
  const [slide, setSlide] = useState(0);

  const heroSlides = [
    { bg: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)', title: 'Find Your Spark', subtitle: 'With Cuzzo 💘', text: 'The dating app that actually feels real. Swipe, Match, Connect.' },
    { bg: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)', title: 'Real People.', subtitle: 'No Bots.', text: 'Verified profiles only. Meet people who are serious about connection.' },
    { bg: 'linear-gradient(135deg, #8b5cf6 0%, #5b21b6 100%)', title: 'Smart Matching', subtitle: 'Made For You', text: 'We match based on vibe, interests, and location in Lagos and beyond.' },
    { bg: 'linear-gradient(135deg, #f97316 0%, #c2410c 100%)', title: 'Chat Instantly', subtitle: 'When You Match', text: 'Send messages, voice notes, and pics. Keep the spark alive.' }
  ];

  useEffect(() => {
    const timer = setInterval(() => setSlide((prev) => (prev + 1) % 4), 6000); // 6 seconds
    return () => clearInterval(timer);
  }, []);

  const goToSlide = (i) => setSlide(i);
  const nextSlide = () => setSlide((prev) => (prev + 1) % 4);
  const prevSlide = () => setSlide((prev) => (prev - 1 + 4) % 4);

  return (
    <div style={pageStyle}>
      <link href="https://fonts.googleapis.com/css2?family=Dancing+Script:wght@600;700&family=Poppins:wght@400;600;700&display=swap" rel="stylesheet" />
      
      {/* 1. NAVBAR */}
      <nav style={navStyle}>
        <h2 style={{fontFamily: "'Dancing Script', cursive", color: 'white', fontSize: '28px'}}>Cuzzo ❤️</h2>
        <div>
          <button style={navBtn} onClick={() => navigate('/login')}>Login</button>
          <button style={navBtnPrimary} onClick={() => navigate('/register')}>Register</button>
        </div>
      </nav>

      {/* 2. HERO SECTION - 4 SLIDES WITH SMOOTH FADE */}
      <motion.section 
        style={{...heroStyle, background: heroSlides[slide].bg}}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        onDragEnd={(e, {offset, velocity}) => {
          const swipe = Math.abs(offset.x) * velocity.x;
          if (swipe < -10000) nextSlide();
          else if (swipe > 10000) prevSlide();
        }}
      >
        <AnimatePresence mode="wait">
          <motion.div 
            key={slide}
            initial={{ opacity: 0, y: 30 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -30 }}
            transition={{ duration: 1.2, ease: "easeInOut" }} // SLOW FADE
            style={heroContent}
          >
            <h1 style={heroH1}>{heroSlides[slide].title} <br/>{heroSlides[slide].subtitle}</h1>
            <p style={heroP}>{heroSlides[slide].text}</p>
            <button style={ctaBtn} onClick={() => navigate('/register')}>Start Dating Now</button>
            <div style={dotsContainer}>
              {heroSlides.map((_, i) => (
                <div key={i} onClick={() => goToSlide(i)} style={{...dot, background: i === slide? 'white' : 'rgba(255,255,255,0.4)'}} />
              ))}
            </div>
          </motion.div>
        </AnimatePresence>
        <div style={videoBox}>
          <video autoPlay loop muted playsInline style={{width: '100%', borderRadius: '20px'}}>
            <source src="https://cdn.pixabay.com/video/2020/05/13/39576-419757854.mp4" type="video/mp4" />
          </video>
        </div>
      </motion.section>

      {/* 3. HOW IT WORKS */}
      <section style={sectionStyle}>
        <h2 style={sectionTitle}>How Cuzzo Works</h2>
        <div style={grid3}>
          <div style={card}><img src="https://cdn-icons-png.flaticon.com/512/747/747376.png" style={icon}/><h3>1. Create Profile</h3><p>Upload pics, add your bio, let your personality shine.</p></div>
          <div style={card}><img src="https://cdn-icons-png.flaticon.com/512/1077/1077035.png" style={icon}/><h3>2. Swipe & Match</h3><p>Swipe right on people you like. Match when it's mutual.</p></div>
          <div style={card}><img src="https://cdn-icons-png.flaticon.com/512/1946/1946433.png" style={icon}/><h3>3. Chat & Connect</h3><p>Start real conversations. No bots, just real people.</p></div>
        </div>
      </section>

      {/* 4. FEATURES / SERVICES */}
      <section style={{...sectionStyle, background: '#f1f5f9'}}>
        <h2 style={sectionTitle}>Why You'll Love Cuzzo</h2>
        <div style={featureRow}>
          <img src="https://images.unsplash.com/photo-1529626455594-4ff0802cfb7e?w=400" style={featureImg}/>
          <div><h3>Smart Matching</h3><p>We match you based on interests, age, and location so you don't waste time.</p></div>
        </div>
        <div style={{...featureRow, flexDirection: 'row-reverse'}}>
          <img src="https://images.unsplash.com/photo-1516589178581-6cd7833ae3b2?w=400" style={featureImg}/>
          <div><h3>Real-Time Chat</h3><p>Chat instantly when you match. Send pics, gifs, and voice notes.</p></div>
        </div>
      </section>

      {/* 5. TESTIMONIALS */}
      <section style={sectionStyle}>
        <h2 style={sectionTitle}>People Are Finding Love</h2>
        <div style={grid3}>
          <div style={card}><p>"Found my girlfriend on Cuzzo in 2 weeks! The vibes are different"</p><h4>- Tolu, Lagos</h4></div>
          <div style={card}><p>"No fake profiles. Finally a dating app I can trust."</p><h4>- Ada, Abuja</h4></div>
          <div style={card}><p>"The matching is so accurate. We had so much in common."</p><h4>- Chike, PH</h4></div>
        </div>
      </section>

      {/* 6. ABOUT */}
      <section style={{...sectionStyle, background: '#f1f5f9'}}>
        <h2 style={sectionTitle}>About Cuzzo</h2>
        <p style={{maxWidth: '700px', margin: '0 auto', fontSize: '18px', lineHeight: '1.8'}}>
          Cuzzo was built for people tired of fake profiles and ghosting. We believe dating should be fun, 
          safe, and real. Our mission is to help you find genuine connections in Lagos and beyond ❤️
        </p>
      </section>

      {/* 7. CONTACT / FOOTER */}
      <footer style={footerStyle}>
        <h3>Cuzzo ❤️</h3>
        <p>Contact: support@cuzzo.com</p>
        <p>Follow us: Instagram | Twitter | TikTok</p>
        <p style={{marginTop: '20px', fontSize: '12px'}}>© 2026 Cuzzo. Developed by Ceejay. All rights reserved.</p>
      </footer>
    </div>
  );
}

// STYLES
const pageStyle = {fontFamily: "'Poppins', sans-serif", scrollBehavior: 'smooth', overflowX: 'hidden'}
const navStyle = {position: 'fixed', top: 0, width: '100%', display: 'flex', justifyContent: 'space-between', padding: '20px 50px', background: 'rgba(30,58,138,0.8)', backdropFilter: 'blur(10px)', zIndex: 100}
const navBtn = {background: 'transparent', border: '1px solid white', color: 'white', padding: '10px 20px', borderRadius: '10px', marginLeft: '10px', cursor: 'pointer'}
const navBtnPrimary = {...navBtn, background: 'white', color: '#1e3a8a', fontWeight: '700'}
const heroStyle = {minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'space-around', padding: '100px 50px', flexWrap: 'wrap', position: 'relative', overflow: 'hidden', transition: 'background 1.5s ease'}
const heroContent = {color: 'white', maxWidth: '500px', zIndex: 10, textAlign: 'center'}
const heroH1 = {fontSize: '55px', fontWeight: '700', lineHeight: '1.2'}
const heroP = {fontSize: '20px', margin: '20px 0'}
const ctaBtn = {padding: '18px 35px', background: 'white', color: '#2563eb', border: 'none', borderRadius: '15px', fontSize: '18px', fontWeight: '700', cursor: 'pointer', marginBottom: '30px'}
const videoBox = {width: '400px', borderRadius: '20px', boxShadow: '0 20px 50px rgba(0,0,0,0.4)', zIndex: 10}
const dotsContainer = {display: 'flex', gap: '12px', justifyContent: 'center'}
const dot = {width: '12px', height: '12px', borderRadius: '50%', cursor: 'pointer'}
const sectionStyle = {padding: '100px 50px', textAlign: 'center'}
const sectionTitle = {fontSize: '40px', color: '#1e3a8a', marginBottom: '50px'}
const grid3 = {display: 'flex', gap: '30px', justifyContent: 'center', flexWrap: 'wrap'}
const card = {background: 'white', padding: '30px', borderRadius: '20px', width: '300px', boxShadow: '0 10px 30px rgba(0,0,0,0.1)'}
const icon = {width: '60px', marginBottom: '15px'}
const featureRow = {display: 'flex', alignItems: 'center', gap: '50px', maxWidth: '1000px', margin: '50px auto', textAlign: 'left'}
const featureImg = {width: '350px', borderRadius: '20px'}
const footerStyle = {background: '#1e3a8a', color: 'white', padding: '50px', textAlign: 'center'}