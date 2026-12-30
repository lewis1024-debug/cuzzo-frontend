import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import './LegalPage.css';

const privacySections = [
  {
    id: 'information-we-handle',
    title: '1. Information we handle',
    paragraphs: [
      'When you register, Cuzzo handles your name, email address, age, password, gender, matching preferences, and the country or state you choose. Passwords are stored as salted hashes, not readable passwords.',
      'You may add a bio, profile details, phone number, location, and photos. We process the messages, photos, documents, and other content you choose to send in chat. A shared location is included only when you choose that chat feature.',
      'We also handle app activity needed to run the service, including likes, passes, matches, message times, profile views, online status, and last-seen status.'
    ]
  },
  {
    id: 'how-we-use-information',
    title: '2. How we use information',
    paragraphs: ['We use information to:'],
    bullets: [
      'create, maintain, and secure your account;',
      'show profiles and apply your discovery and matching preferences;',
      'deliver messages and attachments to the people you choose;',
      'provide uploads, support, and service notices; and',
      'prevent abuse, investigate reports, maintain Cuzzo, and meet legal obligations.'
    ]
  },
  {
    id: 'profiles-chat-and-location',
    title: '3. Profiles, chat, and location',
    paragraphs: [
      'Profile details and photos may be shown to other members for discovery and matching. Your messages and attachments are sent to their intended recipients. Recipients may save or screenshot content, so only share what you are comfortable disclosing.',
      'Country and state are used as profile and matching information. Precise device location is optional and is requested only when you choose to share a location in chat. You can decline the device prompt and continue using other chat features.',
      'Your chat wallpaper, message bubble color, and font size are saved to your Cuzzo account and can follow your account to another device. Your app theme is saved in browser storage on that device.'
    ]
  },
  {
    id: 'service-providers-and-sharing',
    title: '4. Service providers and sharing',
    paragraphs: [
      'We share information with other members as described in this policy and with providers that host, store, secure, or help deliver the service. They process information to provide those services.',
      'Resend delivers account and notification email. Depending on your settings, a notification email may include a member name and up to 60 characters of a message. Incognito profile views are not included.',
      'For a sign-in alert, Cuzzo may send you the time, browser and device type, IP address, and an approximate city and country. The IP address is sent to ipwho.is to estimate the location. Twilio Verify receives your phone number and verification code when you request phone verification.',
      'Google Fonts delivers fonts used by the app. If you allow optional placeholder photos, Pravatar may receive your IP address and a profile identifier when a profile has no photo.',
      'When enabled, Cloudflare Turnstile receives browser and network information to help stop automated abuse. Cuzzo admins can temporarily disable Turnstile if verification is unavailable; during that time, sign-in, registration, and password reset do not send a Turnstile request.',
      'We may disclose information when law requires it, to protect people or Cuzzo from harm or fraud, or during a business transfer. Private chat content is not a public profile field.'
    ]
  },
  {
    id: 'sessions-and-security',
    title: '5. Sessions and security',
    paragraphs: [
      'A sign-in token lasts up to 7 days and is refreshed as you use Cuzzo. A session can last no more than 30 days from sign-in, and 30 minutes without activity ends the session. These limits apply even if a browser remains open.',
      'To apply the idle limit, the app records the time of mouse movement, a click, a key press, a wheel action, or touch input. Scrolling is not counted as activity. While you are active, a background heartbeat can update the server-side session; the heartbeat itself does not count as user activity.',
      'Cuzzo uses safeguards such as password hashing and session checks, but no online service can promise perfect security. Use a unique password and avoid sending financial credentials in chat. Admins may also enable maintenance mode, which temporarily limits access for non-admins.'
    ]
  },
  {
    id: 'browser-storage-and-choices',
    title: '6. Browser storage and choices',
    paragraphs: [
      'Cuzzo uses browser storage and, where needed by the browser or a provider, security cookies. Essential storage keeps sign-in, session, security, and service features working. It cannot be switched off through cookie choices.',
      'The app theme and your cookie choice are stored in browser storage. Chat wallpaper, bubble color, and font size are stored with your account. The Cookie Policy explains these categories and how to change optional choices.',
      'You can edit your profile, manage notification emails in Settings, and choose whether to share your location. Optional analytics and advertising trackers are not currently integrated into Cuzzo.'
    ]
  },
  {
    id: 'retention-and-deletion',
    title: '7. Retention and account deletion',
    paragraphs: [
      'We keep information while your account is active and for as long as reasonably needed for service operations, safety, security, disputes, backups, and legal obligations. Retention time can differ by record type; Cuzzo does not promise that every backup is erased immediately.',
      'You can permanently delete your account in Settings or Profile. The deletion flow removes your user account, associated swipes, matches, and messages. Other records or uploaded files may remain; contact support with a deletion request. Information may also remain in backups or copies held by other members, or be retained for legal, safety, or security reasons.'
    ]
  },
  {
    id: 'age-and-privacy-rights',
    title: '8. Age limits and privacy rights',
    paragraphs: [
      'Cuzzo is for adults aged 18 and older. Minors must not create or use an account. If you believe an under-18 person has an account, contact support so it can be reviewed.',
      'Under the Nigeria Data Protection Act (NDPA) and other applicable privacy laws, you may be able to request access to, correction of, deletion of, or a copy/export of your personal information. Depending on the law and circumstances, you may also request restriction, object to certain processing, withdraw consent for optional processing, or complain to the Nigeria Data Protection Commission (NDPC) or another regulator.',
      'To make a privacy request, email support@cuzzo.com.ng. We may ask you to verify your identity before acting on a request.'
    ]
  },
  {
    id: 'changes-and-contact',
    title: '9. Changes and contact',
    paragraphs: [
      'We may update this policy when Cuzzo changes. We will update the effective date and provide notice of material changes through the app or another suitable channel.',
      'Questions or privacy requests: support@cuzzo.com.ng.'
    ]
  }
];

const termsSections = [
  {
    id: 'eligibility-and-account',
    title: '1. Eligibility and your account',
    paragraphs: [
      'Cuzzo is for adults aged 18 and older. Minors must not create or use an account. By registering, you confirm that you are at least 18 and that your account information is accurate and kept reasonably up to date.',
      'Keep your sign-in details private and contact Cuzzo if you think someone else has used your account. You are responsible for activity through your account except where applicable law says otherwise.'
    ]
  },
  {
    id: 'respect-and-safety',
    title: '2. Respect, consent, and safety',
    paragraphs: ['When using Cuzzo, you agree not to:'],
    bullets: [
      'harass, threaten, stalk, exploit, impersonate, or discriminate against another person;',
      'share intimate or identifying content about someone without their permission;',
      'use the service for scams, spam, fraud, solicitation, or unlawful activity;',
      "upload content that is illegal, abusive, hateful, or infringes another person's rights;",
      "misuse another member's personal information or attempt to access accounts or systems without permission."
    ],
    after: 'Treat other members with respect and get clear consent before sharing personal or intimate material. Do not send money, financial credentials, or identity documents to people you have just met.'
  },
  {
    id: 'profiles-and-content',
    title: '3. Profiles and content',
    paragraphs: [
      'You are responsible for the profile information, photos, messages, and files you submit. You must have the rights and permissions needed to share them and must not misrepresent yourself or another person.',
      'You keep ownership of content you provide. You give Cuzzo a limited, non-exclusive permission to host, store, reproduce, and display that content only as needed to operate, secure, and improve the service and deliver it to the people you choose. This permission ends when the content is removed, subject to copies retained for backups, safety, or legal reasons.'
    ]
  },
  {
    id: 'matching-and-real-world-meetings',
    title: '4. Matching and meeting in person',
    paragraphs: [
      'Cuzzo provides tools to discover profiles, express interest, match, and chat. A match is not an endorsement, identity check, background check, or guarantee that another member is safe, truthful, compatible, or available. Cuzzo cannot guarantee that you will find a match.',
      'You choose whether to communicate or meet another member. Use your judgment, meet in a public place, arrange your own transport, and let someone you trust know your plans. Report concerning behavior using the contact details published by Cuzzo.'
    ]
  },
  {
    id: 'privacy-and-moderation',
    title: '5. Privacy, security, and moderation',
    paragraphs: [
      'The Privacy Policy and Cookie Policy explain how Cuzzo handles personal information and browser storage. Chat wallpaper, bubble color, and font size are saved with your account; your app theme is stored in your browser.',
      'Sessions use a 7-day sliding token, a 30-day maximum age from sign-in, and a 30-minute idle limit. Cuzzo records mouse movement, clicks, key presses, wheel actions, and touch input for idle timing; scrolling is not counted. A background heartbeat can refresh an active server-side session.',
      'Cloudflare Turnstile is enabled by default for sign-in, registration, and password reset. Admins can temporarily turn it off if verification fails. Admins can also enable maintenance mode, which may temporarily limit access for non-admins.',
      'Cuzzo may remove content or restrict, suspend, or close accounts when reasonably needed to protect members, comply with law, or address a breach of these Terms. Reports and suspected misuse may be reviewed.'
    ]
  },
  {
    id: 'service-and-intellectual-property',
    title: '6. The service and Cuzzo materials',
    paragraphs: [
      'Cuzzo and its licensors retain rights in the app, branding, software, and materials they provide. You may use the service for personal, non-commercial purposes under these Terms; you may not copy, resell, or misuse Cuzzo materials or interfere with the service.',
      'Features may change, be unavailable, or be discontinued. Cuzzo will make reasonable efforts to keep the service available but does not promise uninterrupted access.'
    ]
  },
  {
    id: 'ending-use-and-liability',
    title: '7. Ending use and account deletion',
    paragraphs: [
      'You can stop using Cuzzo at any time and permanently delete your account from Settings or Profile. Deletion removes your user account, associated swipes, matches, and messages. Other records or uploaded files may remain; contact support with a deletion request. Information may also remain in backups or copies held by other members, or be retained for safety, security, or law.',
      'The service is provided subject to applicable law. These Terms do not remove rights or remedies that cannot legally be limited.'
    ]
  },
  {
    id: 'changes-and-contact',
    title: '8. Changes and contact',
    paragraphs: [
      'We may update these Terms as Cuzzo changes. We will update the effective date and provide notice of material changes through the app or another suitable channel.',
      'Questions about these Terms: support@cuzzo.com.ng.'
    ]
  }
];

const cookieSections = [
  {
    id: 'about-cookies-and-storage',
    title: '1. Cookies and browser storage',
    paragraphs: [
      'Cuzzo uses browser storage and may use essential cookies when needed by the app, your browser, or a security provider. Browser storage includes local storage; it is not always a browser cookie. The exact items depend on which features you use.'
    ]
  },
  {
    id: 'essential-storage',
    title: '2. Essential storage',
    paragraphs: [
      'Essential storage supports sign-in, session renewal, account security, and core app features. A sign-in token lasts up to 7 days and slides forward with use, up to 30 days from sign-in. Thirty minutes without activity ends the session.',
      'For the idle limit, the app records when you move the mouse, click, press a key, use the wheel, or touch the screen. Scrolling is not counted. An active session may send a background heartbeat to update the server-side session.',
      'When enabled, Cloudflare Turnstile helps protect sign-in, registration, and password reset from automated abuse. It may use security-related browser storage. Admins can temporarily disable Turnstile; while it is off, the app does not load its widget or send a verification request. Essential storage cannot be turned off in cookie choices.'
    ]
  },
  {
    id: 'preferences',
    title: '3. Preferences',
    paragraphs: [
      'Your app theme and cookie choice are stored in browser storage on that device. Chat wallpaper, bubble color, and font size are saved with your account so they can be used when you sign in on another device.',
      'Your cookie choice is saved in browser storage. Clearing that storage may reset the choice and sign you out.'
    ]
  },
  {
    id: 'optional-content',
    title: '4. Optional content',
    paragraphs: [
      'Cuzzo does not currently use integrated analytics or advertising trackers. If you accept optional content, profile placeholders may be loaded from Pravatar when a profile has no photo. Pravatar may receive your IP address and the profile identifier. If you reject it, Cuzzo uses an on-device placeholder instead. Member-uploaded photos remain part of the service.',
      'Use Cookie & privacy choices in Settings or Cookie choices in the landing-page footer to accept or reject optional content. Essential storage stays on either way. Google Fonts is used independently of this choice.'
    ]
  },
  {
    id: 'contact',
    title: '5. Questions',
    paragraphs: [
      'For questions about cookies, browser storage, or your privacy choices, contact support@cuzzo.com.ng. See the Privacy Policy for more about your information and privacy rights.'
    ]
  }
];

function LegalPage({ type }) {
  const isPrivacy = type === 'privacy';
  const isTerms = type === 'terms';
  const isCookies = type === 'cookies';
  const title = isPrivacy ? 'Privacy Policy' : isTerms ? 'Terms of Service' : 'Cookie Policy';
  const description = isPrivacy
    ? 'What information Cuzzo uses, why we use it, and the choices and rights available to you.'
    : isTerms
      ? 'The rules for using Cuzzo, connecting with other adults, and keeping the community safer.'
      : 'How Cuzzo uses essential browser storage and how you can manage optional choices.';
  const sections = isPrivacy ? privacySections : isTerms ? termsSections : cookieSections;

  return (
    <div className="legal-page">
      <header className="legal-topbar">
        <Link className="legal-brand" to="/login" aria-label="Cuzzo login">CUZZO<span>.</span></Link>
        <Link className="legal-back" to="/login"><ArrowLeft size={16} /> Back to login</Link>
      </header>

      <main className="legal-main">
        <div className="legal-heading">
          <span className="legal-eyebrow">
            {isTerms ? <FileText size={15} /> : <ShieldCheck size={15} />}
            CUZZO / LEGAL
          </span>
          <h1>{title}</h1>
          <p>{description}</p>
          <span className="legal-effective">Effective date: December 30, 2026</span>
        </div>

        <nav className="legal-tabs" aria-label="Legal documents">
          <Link className={isPrivacy ? 'active' : ''} aria-current={isPrivacy ? 'page' : undefined} to="/privacy">Privacy</Link>
          <Link className={isTerms ? 'active' : ''} aria-current={isTerms ? 'page' : undefined} to="/terms">Terms</Link>
          <Link className={isCookies ? 'active' : ''} aria-current={isCookies ? 'page' : undefined} to="/cookies">Cookies</Link>
        </nav>

        <article className="legal-document">
          <nav className="legal-toc" aria-label="On this page">
            <h2>On this page</h2>
            {sections.map((section) => (
              <a key={section.id} href={`#${section.id}`}>{section.title.replace(/^\d+\.\s*/, '')}</a>
            ))}
          </nav>

          <div className="legal-sections">
            {sections.map((section) => (
              <section className="legal-section" id={section.id} key={section.id}>
                <h2>{section.title}</h2>
                {section.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                {section.bullets && (
                  <ul>
                    {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
                  </ul>
                )}
                {section.after && <p>{section.after}</p>}
              </section>
            ))}
          </div>
        </article>
      </main>

      <footer className="legal-footer">
        <span>CUZZO</span>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/cookies">Cookies</Link>
        <Link to="/login">Sign in</Link>
      </footer>
    </div>
  );
}

export default LegalPage;
