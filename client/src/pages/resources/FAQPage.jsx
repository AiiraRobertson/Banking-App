import { useState } from 'react';
import ResourcePageLayout from './ResourcePageLayout';

const faqs = [
  { q: 'How do I open a Kapita account?', a: 'Click "Open Account" on the homepage, fill in your personal details, and accept our Terms. You\'ll receive an instant checking account with a $1,000 welcome bonus.' },
  { q: 'How do I add money to my account?', a: 'From your dashboard, click Add Money and choose your source: credit/debit card, another bank, or a crypto wallet. Funds are credited instantly.' },
  { q: 'Which countries does Kapita support?', a: 'We currently serve 27 countries across North America (US, Canada), Europe (16 countries including UK, Germany, France), and Africa (10 countries including Nigeria, Kenya, South Africa, Ghana).' },
  { q: 'What are your fees?', a: 'Same-currency transfers have a 0.1% sender-paid fee. Currency conversions between your own USD, NGN, and GHS accounts have a 0.4% sender-paid fee. No monthly maintenance fees.' },
  { q: 'How are exchange rates calculated?', a: 'Conversion quotes use clearly labelled development test rates, not live market rates, and are unavailable in production. The rate and fee are shown before you confirm.' },
  { q: 'Is my money safe?', a: 'Yes. Deposits are protected up to $250,000 per account by deposit insurance. We use AES-256 encryption, multi-factor authentication, and 24/7 fraud monitoring.' },
  { q: 'How do I reset my password?', a: 'Click "Forgot password" on the login page. We\'ll send a reset link to your registered email. For security, the link expires after 30 minutes.' },
  { q: 'Can I have both checking and savings accounts?', a: 'Yes. From the Accounts page, you can open additional checking or savings accounts at any time. Savings accounts earn 4.5% APY.' },
  { q: 'How do I dispute a transaction?', a: 'Submit a complaint via the Complaint page or contact support. Disputes are usually resolved within 5-10 business days. Provisional credit may be issued during investigation.' },
  { q: 'Can I close my account?', a: 'Yes. Withdraw all funds, then contact support to close. There is no closing fee. Account history remains available for 7 years for regulatory compliance.' },
  { q: 'Is there a mobile app?', a: 'The web app is fully responsive and works on any modern browser. Native iOS and Android apps are in development.' },
];

export default function FAQPage() {
  const [open, setOpen] = useState(0);
  return (
    <ResourcePageLayout
      title="Frequently Asked Questions"
      subtitle="Quick answers to the questions our customers ask most."
      icon="❓"
    >
      <div className="space-y-3">
        {faqs.map((f, i) => (
          <div key={i} className="border border-b-primary rounded-lg overflow-hidden">
            <button
              onClick={() => setOpen(open === i ? -1 : i)}
              className="w-full px-5 py-4 flex items-center justify-between text-left hover:bg-elevated transition-colors">
              <span className="font-medium text-t-primary">{f.q}</span>
              <svg className={`w-5 h-5 text-t-tertiary transition-transform ${open === i ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {open === i && (
              <div className="px-5 pb-4 pt-1 text-t-secondary text-sm leading-relaxed">{f.a}</div>
            )}
          </div>
        ))}
      </div>
    </ResourcePageLayout>
  );
}
