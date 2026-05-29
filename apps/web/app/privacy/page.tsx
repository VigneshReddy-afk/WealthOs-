import Link from 'next/link';

export const metadata = {
  title: 'Privacy Policy — WealthOS',
  description: 'How WealthOS collects, uses, and protects your personal and financial data.',
};

const LAST_UPDATED = 'May 15, 2026';

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-[#080e1e] text-slate-300">
      <div className="max-w-3xl mx-auto px-6 py-16">
        <div className="mb-10">
          <Link href="/" className="text-indigo-400 text-sm hover:underline">
            ← Back to WealthOS
          </Link>
        </div>

        <h1 className="text-3xl font-bold text-white mb-2">Privacy Policy</h1>
        <p className="text-slate-500 text-sm mb-12">Last updated: {LAST_UPDATED}</p>

        <section className="space-y-10 text-sm leading-relaxed">

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">1. Who We Are</h2>
            <p>
              WealthOS is operated by <strong className="text-white">Tiding Technologies Pvt. Ltd.</strong>,
              a company incorporated in India (CIN: U74999TN2024PTC000001).
              Registered office: Chennai, Tamil Nadu, India.
              Contact: <a href="mailto:privacy@wealthos.in" className="text-indigo-400 hover:underline">privacy@wealthos.in</a>
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">2. Data We Collect</h2>
            <div className="space-y-4">
              <div>
                <h3 className="text-white font-medium mb-1">Identity &amp; Contact</h3>
                <p>Mobile number, email address, full name, date of birth. Collected at registration and used to identify your account.</p>
              </div>
              <div>
                <h3 className="text-white font-medium mb-1">Financial Information</h3>
                <p>Monthly income, expenses, savings, bank account balances, investment holdings, loan details, property values, and financial goals. This data is entered manually by you and is used solely to generate your personalised wealth roadmap.</p>
              </div>
              <div>
                <h3 className="text-white font-medium mb-1">Device &amp; Usage</h3>
                <p>Device type, OS, session duration, features used. Used for analytics and to improve the product. No third-party ad networks receive this data.</p>
              </div>
              <div>
                <h3 className="text-white font-medium mb-1">PAN / Aadhaar</h3>
                <p>We do <strong className="text-white">not</strong> collect PAN numbers or Aadhaar numbers on the platform. Do not enter these in any free-text field.</p>
              </div>
            </div>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">3. How We Use Your Data</h2>
            <ul className="list-disc list-inside space-y-2">
              <li>Generate your AI-powered wealth roadmap and financial recommendations</li>
              <li>Display your net worth, goal progress, and investment performance</li>
              <li>Send OTP verification messages via Twilio</li>
              <li>Send transactional emails (receipts, alerts) via SendGrid</li>
              <li>Process subscription payments via Cashfree</li>
              <li>Compute anonymised cohort benchmarks (no individual identification)</li>
              <li>Detect and prevent fraud and abuse</li>
            </ul>
            <p className="mt-3">We do <strong className="text-white">not</strong> sell your data. We do not use your financial data for advertising.</p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">4. Legal Basis for Processing (DPDPA 2023)</h2>
            <p className="mb-3">
              Under India's <strong className="text-white">Digital Personal Data Protection Act, 2023</strong>, we process your personal data on the following bases:
            </p>
            <ul className="list-disc list-inside space-y-2">
              <li><strong className="text-white">Consent</strong> — for financial data entry, AI analysis, and marketing communications. You may withdraw consent at any time.</li>
              <li><strong className="text-white">Contract</strong> — to provide the services you have subscribed to.</li>
              <li><strong className="text-white">Legitimate interest</strong> — for fraud prevention and security.</li>
            </ul>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">5. Data Retention</h2>
            <ul className="list-disc list-inside space-y-2">
              <li>Active accounts: data retained while your account is active</li>
              <li>After account deletion request: soft-deleted immediately, permanently erased within 30 days</li>
              <li>OTP tokens: deleted after use or 10-minute expiry</li>
              <li>Chat messages: retained for 2 years to provide context to the AI advisor</li>
              <li>Payment records: retained for 7 years as required by Indian tax law</li>
            </ul>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">6. Your Rights as a Data Principal (DPDPA)</h2>
            <ul className="list-disc list-inside space-y-2">
              <li><strong className="text-white">Access</strong> — request a copy of all data we hold about you</li>
              <li><strong className="text-white">Correction</strong> — update inaccurate personal data via Settings → Profile</li>
              <li><strong className="text-white">Erasure</strong> — delete your account and all associated data</li>
              <li><strong className="text-white">Portability</strong> — export your financial data as JSON via Settings → Data Export</li>
              <li><strong className="text-white">Grievance</strong> — raise a complaint with our Data Protection Officer</li>
            </ul>
            <p className="mt-3">
              To exercise any right, use the in-app options in <strong className="text-white">Settings</strong> or email{' '}
              <a href="mailto:dpo@wealthos.in" className="text-indigo-400 hover:underline">dpo@wealthos.in</a>.
              We respond within 72 hours.
            </p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">7. Data Security</h2>
            <ul className="list-disc list-inside space-y-2">
              <li>All data in transit encrypted with TLS 1.3</li>
              <li>Database encrypted at rest (AES-256)</li>
              <li>Passwords and OTPs stored as Argon2id hashes — never in plaintext</li>
              <li>JWT access tokens expire in 15 minutes; refresh tokens in 30 days</li>
              <li>Infrastructure on AWS with private VPC — no direct internet access to databases</li>
              <li>Annual third-party security audit</li>
            </ul>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">8. Third-Party Services</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead>
                  <tr className="border-b border-slate-700">
                    <th className="text-left py-2 pr-4 text-white font-medium">Service</th>
                    <th className="text-left py-2 pr-4 text-white font-medium">Purpose</th>
                    <th className="text-left py-2 text-white font-medium">Data Shared</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800">
                  <tr><td className="py-2 pr-4">Twilio</td><td className="py-2 pr-4">OTP SMS delivery</td><td className="py-2">Phone number only</td></tr>
                  <tr><td className="py-2 pr-4">SendGrid</td><td className="py-2 pr-4">Transactional email</td><td className="py-2">Email address only</td></tr>
                  <tr><td className="py-2 pr-4">Cashfree</td><td className="py-2 pr-4">Payment processing</td><td className="py-2">Name, email, amount</td></tr>
                  <tr><td className="py-2 pr-4">Google (Gemini)</td><td className="py-2 pr-4">AI wealth analysis</td><td className="py-2">Anonymised financial summary</td></tr>
                  <tr><td className="py-2 pr-4">AWS</td><td className="py-2 pr-4">Cloud infrastructure</td><td className="py-2">All data (data processor)</td></tr>
                </tbody>
              </table>
            </div>
            <p className="mt-3">All third-party processors are bound by Data Processing Agreements.</p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">9. Cookies</h2>
            <p>We use only strictly necessary session cookies. No advertising or tracking cookies are used. The web app stores your access token in memory only; refresh tokens are stored in an httpOnly cookie.</p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">10. Children</h2>
            <p>WealthOS is not intended for users under 18 years of age. We do not knowingly collect data from minors.</p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">11. Changes to This Policy</h2>
            <p>We will notify you via email and in-app notification at least 14 days before any material change to this policy.</p>
          </div>

          <div>
            <h2 className="text-lg font-semibold text-white mb-3">12. Contact &amp; Grievance Officer</h2>
            <p className="space-y-1">
              <strong className="text-white">Data Protection Officer</strong><br />
              Tiding Technologies Pvt. Ltd.<br />
              Email: <a href="mailto:dpo@wealthos.in" className="text-indigo-400 hover:underline">dpo@wealthos.in</a><br />
              Phone: +91-44-0000-0000<br />
              Response time: 72 hours
            </p>
          </div>

        </section>
      </div>
    </div>
  );
}
