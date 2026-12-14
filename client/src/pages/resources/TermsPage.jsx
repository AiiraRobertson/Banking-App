import ResourcePageLayout from './ResourcePageLayout';

export default function TermsPage() {
  return (
    <ResourcePageLayout
      title="Terms and Conditions"
      subtitle="Last updated: April 2026. Please read these terms carefully before using Kapita services."
      icon="📜"
    >
      <div className="prose max-w-none text-t-secondary space-y-6">
        <section>
          <h2 className="text-xl font-semibold text-t-primary">1. Acceptance of Terms</h2>
          <p>By opening an account or using any Kapita service, you agree to be bound by these Terms and Conditions, our Privacy Policy, and any additional terms applicable to specific products. If you do not agree, you may not use our services.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-t-primary">2. Eligibility</h2>
          <p>You must be at least 18 years old and a legal resident of one of our supported countries (United States, Canada, United Kingdom, Germany, France, and 22 others). You must provide accurate identification and may be subject to identity verification (KYC) procedures.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-t-primary">3. Account Security</h2>
          <p>You are responsible for safeguarding your login credentials. Kapita uses bank-grade encryption, but we cannot be held liable for losses arising from your failure to protect your password or device. Notify us immediately of any unauthorized access.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-t-primary">4. Fees and Charges</h2>
          <p>Transfers between accounts in the same currency have a 0.1% sender-paid fee. Currency conversions between your own USD, NGN, and GHS accounts have a 0.4% sender-paid fee. Conversion quotes currently use clearly labelled development test rates, not live market rates, and are unavailable in production. Wire transfers are not supported.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-t-primary">5. Savings Account Maturity Lock</h2>
          <p>
            Funds credited to a Kapita savings account are subject to a <strong>maturity lock of 15 to 30 days</strong> by default (configurable up to 365 days). The maturity period begins on the date of the most recent qualifying credit and is automatically extended whenever a new deposit or internal transfer credits the same savings account. While a savings account is locked, withdrawals, outgoing transfers, and bill payments funded from that account are not permitted, and any such attempt will be rejected with response code <code>SAVINGS_LOCKED</code>. Incoming credits, account viewing, and statements remain available at all times.
          </p>
          <p className="mt-2">
            On reaching the maturity date the lock automatically lifts and the funds become immediately available; the next deposit thereafter will commence a new lock cycle. Early-release of locked savings is at Kapita's sole discretion and may be subject to an early-release adjustment. The full policy and operational mechanics are described in the Privacy & Product Policy under "Savings Maturity Lock Policy".
          </p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-t-primary">6. Prohibited Activities</h2>
          <p>You agree not to use Kapita for money laundering, terrorism financing, fraud, or any unlawful purpose. We reserve the right to freeze accounts, reverse transactions, and report suspicious activity to authorities under AML/CFT regulations.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-t-primary">7. Limitation of Liability</h2>
          <p>Kapita's liability is limited to direct damages and shall not exceed the fees paid by you in the 12 months preceding the event. We are not liable for indirect, consequential, or punitive damages.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-t-primary">8. Account Termination</h2>
          <p>Either party may terminate the relationship with 30 days' written notice. Remaining balances will be returned to a verified account on file, less any outstanding obligations.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-t-primary">9. Governing Law</h2>
          <p>These terms are governed by the laws of the jurisdiction in which your account was opened. Disputes will first be resolved through binding arbitration before resorting to courts.</p>
        </section>

        <section>
          <h2 className="text-xl font-semibold text-t-primary">10. Changes to Terms</h2>
          <p>We may update these terms from time to time. Material changes will be notified via email and in-app notification at least 30 days in advance.</p>
        </section>
      </div>
    </ResourcePageLayout>
  );
}
