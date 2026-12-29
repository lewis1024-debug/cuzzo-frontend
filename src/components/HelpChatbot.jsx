import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Bot, CheckCircle2, MessageCircle, Send, Sparkles, X } from 'lucide-react';
import api from '../api/userApi';
import { useAuth } from '../context/AuthContext';
import { getGuideAnswer } from '../utils/helpGuide';
import './HelpChatbot.css';

const suggestedQuestions = [
  'How does matching work?',
  'How do I get started?',
  'Can I message someone?',
];

export default function HelpChatbot() {
  const navigate = useNavigate();
  const { isAuthenticated } = useAuth();
  const [isOpen, setIsOpen] = useState(false);
  const [input, setInput] = useState('');
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [humanRequest, setHumanRequest] = useState(false);
  const [complaint, setComplaint] = useState({ category: 'App issue', email: '', message: '' });
  const [complaintLoading, setComplaintLoading] = useState(false);
  const [complaintError, setComplaintError] = useState('');
  const [complaintSent, setComplaintSent] = useState(false);
  const [messages, setMessages] = useState([
    {
      id: 1,
      sender: 'bot',
      text: 'Hi! I’m Cuzzo’s automated guide. Ask me how the app works or request a person for support.',
    },
  ]);
  const messageListRef = useRef(null);
  const messageIdRef = useRef(1);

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
      setHumanRequest(false);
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

  const openSupportForm = (human) => {
    setHumanRequest(human);
    setComplaint((current) => ({ ...current, category: human ? 'Other' : current.category }));
    setComplaintError('');
    setComplaintSent(false);
    setComplaintOpen(true);
  };

  const sendMessage = (question) => {
    const text = question.trim();
    if (!text) return;

    const answer = getGuideAnswer(text, isAuthenticated);
    const userMessageId = ++messageIdRef.current;
    const botMessageId = ++messageIdRef.current;
    setMessages((current) => [
      ...current,
      { id: userMessageId, sender: 'user', text },
      { id: botMessageId, sender: 'bot', ...answer },
    ]);
    setInput('');
    if (answer.human) openSupportForm(true);
  };

  const submitComplaint = async (event) => {
    event.preventDefault();
    setComplaintError('');
    setComplaintLoading(true);

    try {
      await api.post('/support/complaints', { ...complaint, requestType: humanRequest ? 'human_support' : 'feedback' });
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
              <span><i /> Automated guide</span>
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
            <p>Ask a question for an automatic answer, or request a person below.</p>
            <button
              type="button"
              className="help-chat-feedback-link"
              onClick={() => openSupportForm(true)}
            >
              <MessageCircle size={14} /> Request a person
              <ArrowRight size={14} />
            </button>
            <button type="button" className="help-chat-feedback-link" onClick={() => openSupportForm(false)}>
              <MessageCircle size={14} /> Share feedback or report a challenge <ArrowRight size={14} />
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
                  <p>{complaint.email.trim() ? 'Your message has been received. The Cuzzo team will get back to you by email.' : 'Your feedback has been received by the Cuzzo team. Thank you for sharing it with us.'}</p>
                  <button type="button" onClick={closeComplaintForm}>Back to chat</button>
                </div>
              ) : (
                <>
                  <div className="help-chat-feedback-heading">
                    <span><Sparkles size={15} /></span>
                    <div>
                      <h3>{humanRequest ? 'Request human support' : 'Tell us what’s up'}</h3>
                      <p>{humanRequest ? 'This sends a request for review, not a live chat. Provide an email so the team can get back to you.' : 'Share an app issue, a challenge, or an idea.'}</p>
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

                    <label htmlFor="help-feedback-email">Email for a reply {!humanRequest && <span>(optional)</span>}</label>
                    <input
                      id="help-feedback-email"
                      type="email"
                      value={complaint.email}
                      onChange={(event) => setComplaint({ ...complaint, email: event.target.value })}
                      placeholder="you@example.com"
                      maxLength={254}
                      required={humanRequest}
                    />
                    <p className="help-chat-feedback-note">Please don’t include passwords or sensitive personal information.</p>
                    {complaintError && <p className="help-chat-feedback-error" role="alert">{complaintError}</p>}
                    <button type="submit" disabled={complaintLoading || complaint.message.trim().length < 10}>
                      {complaintLoading ? 'Sending...' : humanRequest ? 'Submit support request' : 'Send to Cuzzo'} <ArrowRight size={15} />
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
