import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Download, Heart, HeartHandshake, MapPin, MessageCircle, Sparkles, UserRound, X } from 'lucide-react';
import HelpChatbot from '../components/HelpChatbot';
import BrandMark from '../components/BrandMark';
import { usePrivacy } from '../context/PrivacyContext';
import { getInstallInstructions } from '../utils/installInstructions';
import './LandingPage.css';

const heroSlides = [
  {
    bg: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
    title: 'Find Your Spark',
    subtitle: 'With Cuzzo',
    text: 'The dating app that actually feels real. Swipe, match, connect.',
    image: '/landing-spark.jpg'
  },
  {
    bg: 'linear-gradient(135deg, #ec4899 0%, #be185d 100%)',
    title: 'Real People.',
    subtitle: 'Real Connection.',
    text: 'Meet people who are open to finding something meaningful.',
    image: '/landing-connection.jpg'
  },
  {
    bg: 'linear-gradient(135deg, #8b5cf6 0%, #5b21b6 100%)',
    title: 'Smart Matching',
    subtitle: 'Made For You',
    text: 'Discover people based on your preferences and location.',
    image: '/landing-match.jpg'
  },
  {
    bg: 'linear-gradient(135deg, #f97316 0%, #c2410c 100%)',
    title: 'Chat Instantly',
    subtitle: 'When You Match',
    text: 'Keep the conversation going with messages, photos, and more.',
    image: '/landing-chat.jpg'
  }
];

const steps = [
  {
    icon: UserRound,
    title: '1. Create Profile',
    text: 'Upload photos, add your bio, and let your personality shine.'
  },
  {
    icon: HeartHandshake,
    title: '2. Swipe & Match',
    text: "Swipe right on people you like. It's a match when the feeling is mutual."
  },
  {
    icon: MessageCircle,
    title: '3. Chat & Connect',
    text: 'Start a real conversation and see where it takes you.'
  }
];

function InstallButton({ installing, expanded, helpId, onClick }) {
  return (
    <button type="button" className="landing-install-button" onClick={onClick} disabled={installing} aria-expanded={expanded} aria-controls={expanded ? helpId : undefined}>
      <span className="landing-install-icon"><Download size={18} aria-hidden="true" /></span>
      <span><strong>{installing ? 'Opening…' : 'Get the app'}</strong><small>Add Cuzzo to your device</small></span>
    </button>
  );
}

function InstallHelp({ id, message, onClose }) {
  return (
    <div id={id} className="landing-install-help" role="status">
      <div>
        {message && <p>{message}</p>}
        <p>{window.isSecureContext
          ? getInstallInstructions(window.navigator)
          : 'To install Cuzzo, open this page over HTTPS and use your browser’s install option.'}</p>
      </div>
      <button type="button" onClick={onClose} aria-label="Close install instructions"><X size={16} /></button>
    </div>
  );
}

function LandingPhoto({ src, alt = '', loading }) {
  return <img src={src} alt={alt} loading={loading} />;
}

export default function LandingPage({ appInstall }) {
  const navigate = useNavigate();
  const { hash } = useLocation();
  const { openPreferences } = usePrivacy();
  const [slide, setSlide] = useState(0);
  const [installHelpPlacement, setInstallHelpPlacement] = useState(null);
  const [installMessage, setInstallMessage] = useState('');
  const [installing, setInstalling] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setSlide((current) => (current + 1) % heroSlides.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView();
  }, [hash]);

  const nextSlide = () => setSlide((current) => (current + 1) % heroSlides.length);
  const previousSlide = () => setSlide((current) => (current - 1 + heroSlides.length) % heroSlides.length);

  const handleInstall = async (placement) => {
    setInstallMessage('');
    if (!appInstall.canPrompt) {
      setInstallHelpPlacement((current) => current === placement ? null : placement);
      return;
    }
    setInstalling(true);
    try {
      const outcome = await appInstall.requestInstall();
      if (outcome === 'dismissed') {
        setInstallMessage('Installation was canceled. You can also install from your browser menu.');
        setInstallHelpPlacement(placement);
      } else if (outcome === 'error' || outcome === 'unavailable') {
        setInstallMessage('The install prompt could not be opened.');
        setInstallHelpPlacement(placement);
      } else {
        setInstallHelpPlacement(null);
      }
    } finally {
      setInstalling(false);
    }
  };

  return (
    <div className="landing-page">
      <nav className="landing-nav" aria-label="Main navigation">
        <a
          href="/"
          className="landing-brand"
          aria-label="Cuzzo home"
          onClick={(event) => {
            event.preventDefault();
            window.location.reload();
          }}
        >
          <BrandMark />
        </a>

        <div className="landing-nav-actions">
          <button type="button" className="landing-nav-btn" onClick={() => navigate('/login')}>Login</button>
          <button type="button" className="landing-nav-btn landing-nav-btn-primary" onClick={() => navigate('/register')}>Register</button>
        </div>
      </nav>

      <motion.section
        className="landing-hero"
        style={{ background: heroSlides[slide].bg }}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        onDragEnd={(event, { offset, velocity }) => {
          const swipe = Math.abs(offset.x) * velocity.x;
          if (swipe < -10000) nextSlide();
          else if (swipe > 10000) previousSlide();
        }}
        aria-label="Discover Cuzzo"
      >
        <div className="landing-hero-copy">
          <AnimatePresence mode="wait">
            <motion.div
              key={slide}
              className="landing-hero-slide"
              initial={{ opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -16 }}
              transition={{ duration: 0.65, ease: 'easeInOut' }}
            >
              <span className="landing-eyebrow"><Sparkles size={15} /> MEET YOUR KIND OF PEOPLE</span>
              <h1>{heroSlides[slide].title}<br /><span>{heroSlides[slide].subtitle}</span></h1>
              <p>{heroSlides[slide].text}</p>
            </motion.div>
          </AnimatePresence>
          <div className="landing-hero-actions">
            <button type="button" className="landing-cta" onClick={() => navigate('/register')}>
              Get Started <span aria-hidden="true">→</span>
            </button>
            {!appInstall.installed && (
              <InstallButton installing={installing} expanded={installHelpPlacement === 'hero'} helpId="install-help-hero" onClick={() => handleInstall('hero')} />
            )}
          </div>
          {installHelpPlacement === 'hero' && !appInstall.installed && (
            <InstallHelp id="install-help-hero" message={installMessage} onClose={() => setInstallHelpPlacement(null)} />
          )}
          <div className="landing-dots" aria-label="Choose a featured message">
            {heroSlides.map((item, index) => (
              <button
                type="button"
                key={item.title}
                className={`landing-dot ${index === slide ? 'active' : ''}`}
                onClick={() => setSlide(index)}
                aria-label={`Show slide ${index + 1}: ${item.title}`}
                aria-current={index === slide ? 'true' : undefined}
              />
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait">
          <motion.div
            key={`photo-${slide}`}
            className="landing-hero-visual"
            initial={{ opacity: 0, scale: 0.96, x: 16 }}
            animate={{ opacity: 1, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 0.97, x: -12 }}
            transition={{ duration: 0.55, ease: 'easeOut' }}
            aria-hidden="true"
          >
            <div className="landing-photo-frame">
              <LandingPhoto src={heroSlides[slide].image} />
              <div className="landing-photo-shade" />
              <div className="landing-photo-caption">
                <span>YOUR NEXT CHAPTER</span>
                <strong>It starts with a hello.</strong>
              </div>
            </div>
            <div className="landing-match-card">
              <div className="landing-avatar-stack">
                <img src={heroSlides[slide].image} alt="" />
                <img src="/landing-match.jpg" alt="" />
              </div>
              <div className="landing-match-copy">
                <strong>A little chemistry</strong>
                <span>Could start right here</span>
              </div>
              <Heart className="landing-match-heart" size={19} fill="currentColor" />
            </div>
            <div className="landing-location-pill"><MapPin size={14} /> Lagos & beyond</div>
          </motion.div>
        </AnimatePresence>
      </motion.section>

      <section className="landing-section landing-how" id="how-cuzzo-works">
        <div className="landing-section-heading">
          <span className="landing-section-kicker">SIMPLE BY DESIGN</span>
          <h2>How Cuzzo Works</h2>
          <p>Three easy steps to a more meaningful connection.</p>
        </div>
        <div className="landing-step-grid">
          {steps.map(({ icon: Icon, title, text }) => (
            <article className="landing-step-card" key={title}>
              <div className="landing-step-icon"><Icon size={28} strokeWidth={1.8} /></div>
              <h3>{title}</h3>
              <p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-section landing-features">
        <div className="landing-section-heading">
          <span className="landing-section-kicker">MADE FOR CONNECTION</span>
          <h2>Why You'll Love Cuzzo</h2>
        </div>
        <div className="landing-feature-row">
          <div className="landing-feature-image">
            <LandingPhoto
              src="/landing-spark.jpg"
              alt="A smiling person representing a Cuzzo profile"
              loading="lazy"
            />
            <span className="landing-image-label"><Sparkles size={14} /> A better kind of match</span>
          </div>
          <div className="landing-feature-copy">
            <span className="landing-section-kicker">01 / DISCOVER</span>
            <h3>Smart Matching</h3>
            <p>Find people based on your preferences, age, and location, so every introduction feels a little more relevant.</p>
          </div>
        </div>
        <div className="landing-feature-row reverse">
          <div className="landing-feature-image">
            <LandingPhoto
              src="/landing-chat.jpg"
              alt="Two people sharing a warm moment"
              loading="lazy"
            />
            <span className="landing-image-label"><MessageCircle size={14} /> Let the conversation flow</span>
          </div>
          <div className="landing-feature-copy">
            <span className="landing-section-kicker">02 / CONNECT</span>
            <h3>Real-Time Chat</h3>
            <p>When you match, start a conversation and share photos, documents, or a location when you choose.</p>
          </div>
        </div>
      </section>

      <section className="landing-section landing-testimonials">
        <div className="landing-section-heading">
          <span className="landing-section-kicker">GOOD THINGS START HERE</span>
          <h2>People Are Finding Love</h2>
        </div>
        <div className="landing-testimonial-grid">
          <article className="landing-testimonial-card">
            <div className="landing-quote-mark">“</div>
            <p>"Found my girlfriend on Cuzzo in 2 weeks! The vibes are different"</p>
            <h4>Tolu <span>· Lagos</span></h4>
          </article>
          <article className="landing-testimonial-card">
            <div className="landing-quote-mark">“</div>
            <p>"No fake profiles. Finally a dating app I can trust."</p>
            <h4>Ada <span>· Abuja</span></h4>
          </article>
          <article className="landing-testimonial-card">
            <div className="landing-quote-mark">“</div>
            <p>"The matching is so accurate. We had so much in common."</p>
            <h4>Chike <span>· Port Harcourt</span></h4>
          </article>
        </div>
      </section>

      <section className="landing-section landing-about" id="who-we-are">
        <div className="landing-about-mark"><Heart size={25} fill="currentColor" /></div>
        <span className="landing-section-kicker">WHO WE ARE</span>
        <h2>Dating should feel fun, respectful, and real.</h2>
        <p>
          Cuzzo is a dating app for people looking for genuine connection. We want to make meeting someone feel more personal, with space to discover, match, and start a conversation in Lagos and beyond.
        </p>
        <button type="button" className="landing-cta" onClick={() => navigate('/register')}>
          Find your spark <span aria-hidden="true">→</span>
        </button>
      </section>

      <section className="landing-section landing-careers" id="careers" aria-labelledby="careers-heading">
        <div>
          <span className="landing-section-kicker">BUILD CONNECTION WITH US</span>
          <h2 id="careers-heading">Careers at Cuzzo</h2>
          <p>Interested in helping create a more thoughtful way to meet people? We would love to hear what you could bring to Cuzzo.</p>
          <p>We are not listing specific openings here. Email us to ask about opportunities.</p>
          <a className="landing-careers-link" href="mailto:support@cuzzo.com.ng?subject=Careers%20at%20Cuzzo">Contact us about careers <span aria-hidden="true">→</span></a>
        </div>
        <HeartHandshake size={82} strokeWidth={1.2} aria-hidden="true" />
      </section>

      {!appInstall.installed && (
        <section className="landing-install-section" aria-labelledby="install-heading">
          <div className="landing-install-panel">
            <div className="landing-install-panel-copy">
              <span className="landing-section-kicker"><Sparkles size={14} /> CUZZO, CLOSER TO YOU</span>
              <h2 id="install-heading">Keep the connection close.</h2>
              <p>Add Cuzzo to your device and find your people in just one tap.</p>
            </div>
            <div className="landing-install-panel-action">
              <InstallButton installing={installing} expanded={installHelpPlacement === 'bottom'} helpId="install-help-bottom" onClick={() => handleInstall('bottom')} />
              {installHelpPlacement === 'bottom' && (
                <InstallHelp id="install-help-bottom" message={installMessage} onClose={() => setInstallHelpPlacement(null)} />
              )}
            </div>
          </div>
        </section>
      )}

      <section className="landing-age-notice" aria-label="Age requirement">
        <strong>18+ Only</strong>
        <span aria-hidden="true">|</span>
        <span>Adults Only - You must be 18 or older to use Cuzzo</span>
      </section>

      <footer className="landing-footer">
        <div className="landing-footer-main">
          <div>
            <h3 className="landing-brand">Cuzzo <span aria-hidden="true">♥</span></h3>
            <p>Real people. Genuine connections.</p>
          </div>
          <div className="landing-footer-links">
            <button type="button" onClick={() => navigate('/login')}>Login</button>
            <button type="button" onClick={() => navigate('/register')}>Register</button>
            <a href="#who-we-are">Who we are</a>
            <a href="#careers">Careers</a>
            <Link to="/privacy">Privacy</Link>
            <Link to="/terms">Terms</Link>
            <Link to="/cookies">Cookies</Link>
            <button type="button" onClick={openPreferences}>Cookie choices</button>
          </div>
        </div>
        <div className="landing-footer-bottom">
  <span>
    Contact:{" "}
    <a href="mailto:support@cuzzo.com.ng">
      support@cuzzo.com.ng
    </a>
  </span>

  <span>
  Follow us:{" "}
  <a
    href="https://instagram.com/cuzzo_app"
    target="_blank"
    rel="noreferrer"
  >
    Instagram
  </a>{" "}
  |{" "}
  <a
    href="https://x.com/cuzzo_app"
    target="_blank"
    rel="noreferrer"
  >
    Twitter
  </a>{" "}
  |{" "}
  <a
    href="https://www.tiktok.com/@cuzzo_app"
    target="_blank"
    rel="noreferrer"
  >
    TikTok
  </a>
</span>

  <span>
    © 2026 Cuzzo. Developed by{" "}
    <a
      href="https://instagram.com/lewis_jay10"
      target="_blank"
      rel="noreferrer"
    >
      Ceejay
    </a>
    . All rights reserved.
  </span>
</div>
      </footer>
      <HelpChatbot />
    </div>
  );
}
