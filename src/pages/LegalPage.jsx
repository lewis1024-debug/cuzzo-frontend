import { Link } from 'react-router-dom';
import { ArrowLeft, FileText, ShieldCheck } from 'lucide-react';
import './LegalPage.css';

const privacySections = [
  {
    id: 'information-we-collect',
    title: '1. Information we collect',
    paragraphs: [
      'When you create an account, Cuzzo collects your name, email address, age, password, gender, matching preferences, and the country and state you select. Passwords are stored as salted hashes, not as readable passwords.',
      'You may add profile details such as a bio, about-me text, phone number, location, and profile photos. If you use chat, we process the messages, photos, documents, and other content you choose to send. If you choose to share your location in a chat, the message includes the location coordinates you approved in your device prompt.',
      'We also process service activity needed to operate the app, such as likes, passes, matches, message timestamps, profile views, and online or last-seen status.'
    ]
  },
  {
    id: 'how-we-use-information',
    title: '2. How we use information',
    paragraphs: ['Cuzzo uses information to:'],
    bullets: [
      'create and secure your account and authenticate your sign-in;',
      'build and show profiles, apply your matching preferences, and support likes, passes, and matches;',
      'deliver chats and attachments to the people you choose to contact;',
      'provide profile editing, uploads, support, and service updates;',
      'protect members, investigate misuse, maintain the service, and meet legal obligations.'
    ]
  },
  {
    id: 'profile-and-location',
    title: '3. Profiles, messages, and location',
    paragraphs: [
      'Profile details and photos you add may be shown to other Cuzzo members as part of discovery and matching. Your messages and attachments are delivered to their intended chat recipients. People who receive content may keep a copy or take a screenshot, so only share information you are comfortable disclosing.',
      'Country and state are used as profile and matching information. Precise device location is optional and is only requested when you choose the location-sharing feature in a chat. You can decline the browser or device permission; doing so does not prevent you from using other chat features.'
    ]
  },
  {
    id: 'sharing',
    title: '4. When information is shared',
    paragraphs: [
      'Information is shared with other members as described above, and with service providers that help operate Cuzzo, such as hosting, database, file-storage, and communications providers. Those providers should process information only to provide or support the service.',
      'Cuzzo uses Resend to deliver account and notification emails. Depending on your settings, notification emails may include another member’s name and up to 60 characters of a message. Incognito profile views are not included.',
      'To help protect your account, Cuzzo may email you after a sign-in with the time, browser and device type, IP address, and approximate city and country. The IP address is sent to ipwho.is to estimate that location. Cuzzo does not store the location; it keeps scrambled (hashed) records of devices and IP addresses to recognise new sign-ins.',
      'When you request phone verification, your phone number and verification code are sent to Twilio Verify to deliver and check the code.',
      'When you sign in or register, Cloudflare Turnstile processes browser and network information to help prevent automated abuse.',
      'Information may also be disclosed when required by law, to respond to valid legal process, to protect members or the service from harm or fraud, or as part of a business transfer. Cuzzo does not make your private chat content a public profile field.'
    ]
  },
  {
    id: 'storage-and-security',
    title: '5. Storage and security',
    paragraphs: [
      'Account and service information is stored on Cuzzo systems and may be processed by the providers described above. Cuzzo uses safeguards intended to protect information, including hashing account passwords. No online service can guarantee perfect security, so choose a unique password and avoid sending financial credentials or other highly sensitive information in a chat.',
      'Your browser stores sign-in and app state needed for the service. Sign out on shared devices and keep your device and browser up to date.',
      'You can choose whether to load optional landing-page photos from Unsplash using the privacy choices on the landing page or in Settings. Google Fonts and providers needed for app features can still receive network information. This app currently has no integrated analytics or advertising trackers. Your choice is saved in browser storage on this device.'
    ]
  },
  {
    id: 'retention-and-choices',
    title: '6. Retention and your choices',
    paragraphs: [
      'Cuzzo keeps information while your account is active and for as long as reasonably needed to operate the service, address safety or disputes, and meet legal obligations. Retention periods may differ for backups, security records, and messages.',
      'You can edit profile details, turn notification emails off in Settings, and choose whether to share a location. To request access to, correction of, or deletion of your account information, contact Cuzzo using the privacy contact listed below. Some information may need to be retained where the law permits or requires it.'
    ]
  },
  {
    id: 'age-and-rights',
    title: '7. Age requirements and privacy rights',
    paragraphs: [
      'Cuzzo is for adults aged 18 and over. The registration flow requires members to be at least 18. Cuzzo does not knowingly offer accounts to children.',
      'Depending on where you live, privacy laws may give you rights to access, correct, delete, restrict, or object to certain processing, or to complain to a regulator. Contact Cuzzo using the details below to make a request.'
    ]
  },
  {
    id: 'changes-and-contact',
    title: '8. Changes and contact',
    paragraphs: [
      'Cuzzo may update this notice as the service changes. The effective date at the top will be updated when a revised notice is published. Material changes should be communicated through the app or another appropriate channel.',
      'Privacy contact: [Add a monitored privacy or support email before publishing]. Cuzzo is operated by [Add the legal name of the operator].'
    ]
  }
];

const termsSections = [
  {
    id: 'eligibility-and-account',
    title: '1. Eligibility and your account',
    paragraphs: [
      'Cuzzo is intended only for people who are at least 18 years old. By creating an account, you confirm that you meet this age requirement and that the information you provide is accurate and kept reasonably up to date.',
      'Keep your sign-in details private and tell Cuzzo if you believe someone else has accessed your account. You are responsible for activity carried out through your account, except where applicable law says otherwise.'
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
    title: '5. Privacy and moderation',
    paragraphs: [
      'The Privacy Policy explains what information Cuzzo processes and how it is used. By using Cuzzo, you acknowledge that processing as described in that policy.',
      'Cuzzo may remove content or restrict, suspend, or close accounts when reasonably necessary to protect members, comply with law, or address a breach of these Terms. Where appropriate, Cuzzo may review reports or other information about suspected misuse.'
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
    title: '7. Ending use and legal limits',
    paragraphs: [
      'You may stop using Cuzzo at any time. To request account closure or deletion, contact [Add a monitored support email before publishing]. Cuzzo may retain limited information where necessary for safety, security, backups, or legal obligations, as described in the Privacy Policy.',
      'The service is provided subject to applicable law. These Terms do not exclude rights or remedies that cannot legally be excluded. Any limitations of liability, governing-law terms, and dispute process must be reviewed and completed for the places where Cuzzo operates.'
    ]
  },
  {
    id: 'changes-and-contact',
    title: '8. Changes and contact',
    paragraphs: [
      'Cuzzo may update these Terms as the service changes. If a change is material, Cuzzo should provide notice through the app or another appropriate channel. Continued use after an updated version takes effect is subject to applicable law.',
      'Cuzzo is operated by [Add the legal name of the operator]. For questions about these Terms, contact [Add a monitored support email before publishing].'
    ]
  }
];

function LegalPage({ type }) {
  const isPrivacy = type === 'privacy';
  const title = isPrivacy ? 'Privacy Policy' : 'Terms of Service';
  const description = isPrivacy
    ? 'Learn what information Cuzzo uses, how it supports matching and chat, and the choices available to you.'
    : 'The ground rules for creating an account, meeting people, and using Cuzzo safely and respectfully.';
  const sections = isPrivacy ? privacySections : termsSections;

  return (
    <div className="legal-page">
      <header className="legal-topbar">
        <Link className="legal-brand" to="/login" aria-label="Cuzzo login">CUZZO<span>.</span></Link>
        <Link className="legal-back" to="/login"><ArrowLeft size={16} /> Back to login</Link>
      </header>

      <main className="legal-main">
        <div className="legal-heading">
          <span className="legal-eyebrow">
            {isPrivacy ? <ShieldCheck size={15} /> : <FileText size={15} />}
            CUZZO / LEGAL
          </span>
          <h1>{title}</h1>
          <p>{description}</p>
          <span className="legal-effective">Effective date: December 8, 2026</span>
        </div>

        <div className="legal-draft-notice" role="note">
          This is a product-specific draft. Before publishing, add the operator's legal name and monitored contact details, confirm the applicable jurisdiction, and have the documents reviewed for local law.
        </div>

        <nav className="legal-tabs" aria-label="Legal documents">
          <Link className={isPrivacy ? 'active' : ''} to="/privacy">Privacy Policy</Link>
          <Link className={!isPrivacy ? 'active' : ''} to="/terms">Terms of Service</Link>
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
            <p className="legal-review-note">
              These documents are informational drafts, not legal advice. Their enforceability and required notices depend on the operator and the jurisdictions where Cuzzo is offered.
            </p>
          </div>
        </article>
      </main>

      <footer className="legal-footer">
        <span>CUZZO</span>
        <Link to="/privacy">Privacy</Link>
        <Link to="/terms">Terms</Link>
        <Link to="/login">Sign in</Link>
      </footer>
    </div>
  );
}

export default LegalPage;
