import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { ArrowLeft, ArrowRight, Bot, CheckCircle2, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import './HelpChatbot.css';

const API_URL = (import.meta.env.VITE_API_URL || 'http://localhost:5000').replace(/\/$/, '');

const suggestedQuestions = [
  'How does matching work?',
  'How do I get started?',
  'Can I message someone?',
];

const getAnswer = (question) => {
  const text = question.toLowerCase();

  if (/\b(hi|hello|hey|good morning|good evening)\b/.test(text)) {
    return {
      text: 'Hey there! I can help you find your way around Cuzzo. What would you like to know?',
    };
  }

  if (/\b(match|matching|swipe|like|discover)\b/.test(text)) {
    return {
      text: 'Browse profiles and swipe right on someone you like. When you both like each other, you’ll match and can start chatting.',
      action: { label: 'Explore profiles', path: '/swipe' },
    };
  }

  if (/\b(message|messag|chat|conversation)\b/.test(text)) {
    return {
      text: 'You can start a chat after you match. Open Chats to pick up a conversation, or explore profiles to find someone new.',
      action: { label: 'Explore profiles', path: '/swipe' },
    };
  }

  if (/\b(start|get started|join|sign up|register|account|create profile)\b/.test(text)) {
    return {
      text: 'Create a free account with Register, then add your photos and bio to complete your profile and start meeting people.',
      action: { label: 'Create an account', path: '/register' },
    };
  }

  if (/\b(profile|photo|picture|bio|edit)\b/.test(text)) {
    return {
      text: 'Your profile is where you share your photos and bio. Sign in to view and update it.',
      action: { label: 'Sign in', path: '/login' },
    };
  }

  if (/\b(location|near|nearby|age|preference|preferences)\b/.test(text)) {
    return {
      text: 'Cuzzo helps you discover people based on preferences, age, and location. You can set these up as you complete your profile.',
      action: { label: 'Get started', path: '/register' },
    };
  }

  if (/\b(safe|safety|privacy|private|data|terms)\b/.test(text)) {
    return {
      text: 'You can read how we handle your information in our Privacy Policy, or review the Terms of Service.',
      action: { label: 'Read privacy policy', path: '/privacy' },
    };
  }

  if (/\b(password|forgot|reset|login|log in|sign in)\b/.test(text)) {
    return {
      text: 'You can sign in to your account, or choose “Forgot password?” on the sign-in page to reset your password.',
      action: { label: 'Go to sign in', path: '/login' },
    };
  }

  if (/\b(help|what can you do|what is cuzzo|about)\b/.test(text)) {
    return {
      text: 'Cuzzo is a dating app for genuine connections. Create a profile, discover people, match when the interest is mutual, and chat.',
      action: { label: 'How it works', path: '/#how-cuzzo-works' },
    };
  }

  return {
    text: 'I can help with getting started, profiles, matching, chatting, and account basics. Try one of the questions below.',
  };
};

export default function HelpChatbot() {
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [complaint, setComplaint] = useState({ category: 'App issue', email: '', message: '' });
  const [complaintLoading, setComplaintLoading] = useState(false);
  const [complaintError, setComplaintError] = useState('');
  const [complaintSent, setComplaintSent] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: 'bot',
      text: 'Hi! I’m Cuzzo’s guide. Ask me how things work or where to find something.',
    },
  ]);
  const messageListRef = useRef(null);

  useEffect(() => {
    if (isOpen && messageListRef.current) {
      messageListRef.current.scrollTop = messageListRef.current.scrollHeight;
    }
  }, [isOpen, messages]);

  useEffect(() => {
    const openHelp = () => {
      setComplaintOpen(false);
      setIsOpen(true);
    };
    const openComplaint = () => {
      setComplaintError('');
      setComplaintSent(false);
      setComplaintOpen(true);
      setIsOpen(true);
    };
    window.addEventListener('cuzzo:open-help', openHelp);
    window.addEventListener('cuzzo:open-complaint', openComplaint);
    return () => {
      window.removeEventListener('cuzzo:open-help', openHelp);
      window.removeEventListener('cuzzo:open-complaint', openComplaint);
    };
  }, []);

  const sendMessage = (question) => {
    const text = question.trim();
    if (!text) return;

    const answer = getAnswer(text);
    setMessages((current) => [
      ...current,
      { id: Date.now(), sender: 'user', text },
      { id: Date.now() + 1, sender: 'bot', ...answer },
    ]);
    setInput('');
  };

  const submitComplaint = async (event) => {
    event.preventDefault();
    setComplaintError('');
    setComplaintLoading(true);

    try {
      await axios.post(`${API_URL}/api/support/complaints`, complaint);
      setComplaintSent(true);
    } catch (error) {
      setComplaintError(error?.response?.data?.message || 'We could not send your feedback. Please try again.');
    } finally {
      setComplaintLoading(false);
    }
  };

  const closeComplaintForm = () => {
    setComplaintOpen(false);
    setComplaintSent(false);
    setComplaintError('');
  };

  return (
    <div className="help-chatbot">
      {isOpen && (
        <section className="help-chat-panel" role="dialog" aria-label="Cuzzo help chat">
          <header className="help-chat-header">
            <div className="help-chat-avatar" aria-hidden="true">
              <Bot size={21} />
              <span />
            </div>
            <div className="help-chat-heading">
              <strong>Cuzzo Guide</strong>
              <span><i /> Here to help</span>
            </div>
            <button
              type="button"
              className="help-chat-close"
              onClick={() => setIsOpen(false)}
              aria-label="Close help chat"
            >
              <X size={19} />
            </button>
          </header>

          <div className="help-chat-intro">
            <span><Sparkles size={14} /> YOUR CUZZO GUIDE</span>
            <p>Questions about finding your way around? I’m all ears.</p>
            <button
              type="button"
              className="help-chat-feedback-link"
              onClick={() => setComplaintOpen(true)}
            >
              <MessageCircle size={14} /> Share feedback or report a challenge
              <ArrowRight size={14} />
            </button>
          </div>

          {complaintOpen ? (
            <div className="help-chat-messages help-chat-feedback-content">
              <button type="button" className="help-chat-back" onClick={closeComplaintForm}>
                <ArrowLeft size={14} /> Back to guide
              </button>
              {complaintSent ? (
                <div className="help-chat-feedback-success" role="status">
                  <span><CheckCircle2 size={26} /></span>
                  <h3>Thanks for letting us know</h3>
                  <p>Your feedback has been sent to the Cuzzo team. It helps us make the app better.</p>
                  <button type="button" onClick={closeComplaintForm}>Back to chat</button>
                </div>
              ) : (
                <>
                  <div className="help-chat-feedback-heading">
                    <span><Sparkles size={15} /></span>
                    <div>
                      <h3>Tell us what’s up</h3>
                      <p>Share an app issue, a challenge, or an idea. We’re listening.</p>
                    </div>
                  </div>
                  <form className="help-chat-feedback-form" onSubmit={submitComplaint}>
                    <label htmlFor="help-feedback-category">What’s this about?</label>
                    <select
                      id="help-feedback-category"
                      value={complaint.category}
                      onChange={(event) => setComplaint({ ...complaint, category: event.target.value })}
                    >
                      <option>App issue</option>
                      <option>Challenge I’m facing</option>
                      <option>Suggestion</option>
                      <option>Other</option>
                    </select>

                    <label htmlFor="help-feedback-message">Your message</label>
                    <textarea
                      id="help-feedback-message"
                      value={complaint.message}
                      onChange={(event) => setComplaint({ ...complaint, message: event.target.value })}
                      placeholder="Tell us what happened or how we can help..."
                      minLength={10}
                      maxLength={2000}
                      required
                    />
                    <span className="help-chat-character-count">{complaint.message.length}/2000</span>

                    <label htmlFor="help-feedback-email">Email for a reply <span>(optional)</span></label>
                    <input
                      id="help-feedback-email"
                      type="email"
                      value={complaint.email}
                      onChange={(event) => setComplaint({ ...complaint, email: event.target.value })}
                      placeholder="you@example.com"
                      maxLength={254}
                    />
                    <p className="help-chat-feedback-note">Please don’t include passwords or sensitive personal information.</p>
                    {complaintError && <p className="help-chat-feedback-error" role="alert">{complaintError}</p>}
                    <button type="submit" disabled={complaintLoading || complaint.message.trim().length < 10}>
                      {complaintLoading ? 'Sending...' : 'Send to Cuzzo'} <ArrowRight size={15} />
                    </button>
                  </form>
                </>
              )}
            </div>
          ) : (
            <div className="help-chat-messages" ref={messageListRef} role="log" aria-live="polite">
              {messages.map((message) => (
                <div className={`help-chat-message ${message.sender}`} key={message.id}>
                  {message.sender === 'bot' && (
                    <span className="help-chat-message-icon" aria-hidden="true">
                      <Sparkles size={13} />
                    </span>
                  )}
                  <div>
                    <p>{message.text}</p>
                    {message.action && (
                      <button
                        type="button"
                        className="help-chat-action"
                        onClick={() => navigate(message.action.path)}
                      >
                        {message.action.label} <ArrowRight size={14} />
                      </button>
                    )}
                  </div>
                </div>
              ))}
              {messages.length === 1 && (
                <div className="help-chat-suggestions">
                  <span>QUICK QUESTIONS</span>
                  {suggestedQuestions.map((question) => (
                    <button type="button" key={question} onClick={() => sendMessage(question)}>
                      {question} <ArrowRight size={13} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {!complaintOpen && <form
            className="help-chat-form"
            onSubmit={(event) => {
              event.preventDefault();
              sendMessage(input);
            }}
          >
            <label className="help-chat-input-label" htmlFor="help-chat-input">Ask a question</label>
            <input
              id="help-chat-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder="Type your question..."
              autoComplete="off"
            />
            <button type="submit" disabled={!input.trim()} aria-label="Send message">
              <Send size={17} />
            </button>
          </form>}
          <div className="help-chat-footnote">{complaintOpen ? 'Your voice helps us grow' : <>Cuzzo Guide <span>·</span> Here for the basics</>}</div>
        </section>
      )}

      <button
        type="button"
        className={`help-chat-toggle ${isOpen ? 'is-open' : ''}`}
        onClick={() => setIsOpen((open) => !open)}
        aria-label={isOpen ? 'Close Cuzzo help chat' : 'Open Cuzzo help chat'}
        aria-expanded={isOpen}
      >
        {isOpen ? <X size={23} /> : <MessageCircle size={23} />}
        {!isOpen && <span className="help-chat-toggle-sparkle"><Sparkles size={12} /></span>}
      </button>
    </div>
  );
}
