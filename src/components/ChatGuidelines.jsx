import { useEffect, useRef } from 'react';
import { HeartHandshake, LockKeyhole, ShieldAlert, ShieldCheck, X } from 'lucide-react';

export default function ChatGuidelines({ onClose }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!dialogRef.current.open) dialogRef.current.showModal();
  }, []);

  return (
    <dialog ref={dialogRef} className="chat-guidelines" aria-labelledby="chat-guidelines-title" onClose={onClose}>
      <div className="chat-guidelines-heading">
        <span className="chat-guidelines-icon"><ShieldCheck size={23} aria-hidden="true" /></span>
        <button type="button" className="chat-guidelines-close" onClick={() => dialogRef.current.close()} aria-label="Close chat guidelines" autoFocus>
          <X size={20} aria-hidden="true" />
        </button>
      </div>
      <p className="chat-guidelines-eyebrow">A SAFER SPACE TO CONNECT</p>
      <h2 id="chat-guidelines-title">Chat with care</h2>
      <p className="chat-guidelines-intro">Great conversations start with respect. Keep these guidelines in mind as you get to know someone.</p>
      <div className="chat-guidelines-list">
        <div>
          <HeartHandshake size={20} aria-hidden="true" />
          <p><strong>Respect boundaries</strong><span>Be kind, ask for consent, and respect a no. Harassment, threats and unwanted sexual messages have no place here.</span></p>
        </div>
        <div>
          <ShieldAlert size={20} aria-hidden="true" />
          <p><strong>Never send money</strong><span>Do not send money, gifts or financial details to someone you meet here, even in an emergency. Requests for money can be a scam.</span></p>
        </div>
        <div>
          <LockKeyhole size={20} aria-hidden="true" />
          <p><strong>Protect your information</strong><span>Keep your address, passwords, verification codes, identity documents and other personal details private. Be careful with links and attachments.</span></p>
        </div>
        <div>
          <ShieldCheck size={20} aria-hidden="true" />
          <p><strong>Trust your instincts</strong><span>Take your time and use the conversation menu to block or report anyone who makes you uncomfortable.</span></p>
        </div>
      </div>
      <button type="button" className="chat-guidelines-done" onClick={() => dialogRef.current.close()}>Got it</button>
    </dialog>
  );
}
