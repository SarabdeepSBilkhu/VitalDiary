import { AlertTriangle, Check } from 'lucide-react';
import { BUSINESS_INFO, BUSINESS_USE_CASE, PAYMENT_GATEWAY_USE, PUBLIC_PLANS } from './business';
import { PublicLink } from './PublicLink';

export const PrivacyPolicyContent = () => (
  <div>
    <p className="mb-3"><strong>Effective Date:</strong> January 1, 2026</p>
    <h4 className="font-semibold text-primary mb-1">1. Information We Collect</h4>
    <p className="mb-3">VitalDiary collects personal account credentials (email address) and user-logged health telemetry including blood pressure, pulse, SpO2, blood glucose levels, body weight, medications, and laboratory report metrics.</p>

    <h4 className="font-semibold text-primary mb-1">2. How Your Data Is Protected</h4>
    <p className="mb-3">Sensitive clinical metrics and notes are encrypted at rest using AES-256-GCM encryption. All data transferred between your browser and our servers is secured over TLS/HTTPS with HSTS enforced. We never sell, rent, or trade your personal or health data to third parties.</p>

    <h4 className="font-semibold text-primary mb-1">3. Payment Information</h4>
    <p className="mb-3">Payments are processed directly and securely via Razorpay or PayU (PCI-DSS compliant payment gateways). VitalDiary does not store credit/debit card numbers, CVVs, or UPI PINs on its servers.</p>

    <h4 className="font-semibold text-primary mb-1">4. Data Ownership & Export</h4>
    <p>You retain 100% ownership of your health records. You can export complete summaries to PDF or delete your account and associated records at any time from System Settings.</p>
  </div>
);

export const TermsContent = () => (
  <div>
    <p className="mb-3"><strong>Last Updated:</strong> January 1, 2026</p>
    <div className="mb-3" style={{ background: 'rgba(235, 148, 50, 0.1)', border: '1px solid rgba(235, 148, 50, 0.3)', borderRadius: '8px', padding: '1rem' }}>
      <p className="d-flex align-center gap-2 font-semibold color-warning mb-2" style={{ fontSize: '0.9rem' }}>
        <AlertTriangle size={16} /> Clinical & Medical Disclaimer
      </p>
      <p style={{ fontSize: '0.82rem', margin: 0, lineHeight: '1.6' }}>
        VitalDiary is a personal health logging and tracking tool. It does not provide medical diagnoses, treatment plans, or emergency services. Always consult a qualified medical professional for health emergencies or clinical decisions.
      </p>
    </div>

    <h4 className="font-semibold text-primary mb-1">1. User Accounts</h4>
    <p className="mb-3">You are responsible for maintaining the confidentiality of your account credentials. You agree to use the service only for lawful self-tracking or authorized family member health records.</p>

    <h4 className="font-semibold text-primary mb-1">2. Subscription Services</h4>
    <p className="mb-3">VitalDiary offers a Free tier with basic vitals logging and a Premium tier providing advanced clinical laboratory reports, ABG metrics, medication reminders, and vector-enabled AI health summaries.</p>

    <h4 className="font-semibold text-primary mb-1">3. Service Availability</h4>
    <p>We strive for continuous 99.9% service availability, but cannot guarantee uninterrupted service during planned maintenance or upstream cloud infrastructure events.</p>

    <h4 className="font-semibold text-primary mb-1 mt-4">4. Operator</h4>
    <p>
      VitalDiary is an independently developed and operated digital platform owned and managed by {BUSINESS_INFO.legalOwner}.
      It provides digital services directly to users through its website, {BUSINESS_INFO.website}.
    </p>
  </div>
);

export const RefundPolicyContent = () => (
  <div>
    <p className="mb-3"><strong>Cancellation and Refund Policy:</strong></p>
    <h4 className="font-semibold text-primary mb-1">1. Cancellation Policy</h4>
    <p className="mb-3">You can cancel your subscription at any time. When cancelled, your Premium access remains active until the end of the current billing cycle (monthly or yearly), after which no further recurring charges will be made.</p>

    <h4 className="font-semibold text-primary mb-1">2. Refund Eligibility</h4>
    <p className="mb-3">We offer a <strong>7-day full refund guarantee</strong> for first-time Premium subscribers. If you are unsatisfied with VitalDiary Premium or experienced a technical billing discrepancy, contact <a href={`mailto:${BUSINESS_INFO.email}`} style={{ color: 'var(--color-primary)' }}>{BUSINESS_INFO.email}</a> within 7 days of payment with your payment ID for an immediate refund.</p>

    <h4 className="font-semibold text-primary mb-1">3. Refund Processing Time</h4>
    <p>Approved refunds are processed through the original payment gateway (Razorpay or PayU) to the original payment source (bank account, card, or UPI) within 5–7 business days.</p>
  </div>
);

export const DeliveryPolicyContent = () => (
  <div>
    <h4 className="font-semibold text-primary mb-1">1. Digital service delivery</h4>
    <p className="mb-3">VitalDiary sells online access to its health diary and Premium features. No physical products are sold or shipped. Premium access is activated online after successful payment confirmation.</p>

    <h4 className="font-semibold text-primary mb-1">2. Delayed or missing access</h4>
    <p className="mb-3">If payment is confirmed but Premium access is not available in your account, contact <a href={`mailto:${BUSINESS_INFO.email}`} style={{ color: 'var(--color-primary)' }}>{BUSINESS_INFO.email}</a> with your account email and payment or transaction ID so we can investigate.</p>

    <h4 className="font-semibold text-primary mb-1">3. Access requirements</h4>
    <p>Access is provided through the VitalDiary website and requires an internet connection and a user account. Subscription duration and features are shown on the <PublicLink href="/pricing">Pricing</PublicLink> page and at checkout.</p>
  </div>
);

export const ContactContent = () => (
  <div>
    <p className="mb-3">For business inquiries, billing assistance, or technical support, please contact us:</p>
    <h4 className="font-semibold text-primary mb-1">Business Use Case</h4>
    <p className="mb-3">{BUSINESS_USE_CASE}</p>
    <h4 className="font-semibold text-primary mb-1">Payment Gateway Use</h4>
    <p className="mb-3">{PAYMENT_GATEWAY_USE}</p>
    <div className="panel mb-3" style={{ background: 'var(--bg-surface-elevated)', padding: '1.25rem' }}>
      <p className="mb-2"><strong>Platform Name:</strong> {BUSINESS_INFO.platformName}</p>
      <p className="mb-2"><strong>Legal Owner:</strong> {BUSINESS_INFO.legalOwner}</p>
      <p className="mb-2"><strong>Business Type:</strong> {BUSINESS_INFO.businessType}</p>
      <p className="mb-2"><strong>Registered Business Address:</strong> {BUSINESS_INFO.address}</p>
      <p className="mb-2"><strong>GSTIN:</strong> {BUSINESS_INFO.gstinStatus}</p>
      <p className="mb-2"><strong>Website:</strong> <a href={BUSINESS_INFO.website} target="_blank" rel="noreferrer" style={{ color: 'var(--color-primary)' }}>{BUSINESS_INFO.website}</a></p>
      <p className="mb-2"><strong>Email Support:</strong> <a href={`mailto:${BUSINESS_INFO.email}`} style={{ color: 'var(--color-primary)' }}>{BUSINESS_INFO.email}</a></p>
      <p className="mb-2"><strong>Support Hours:</strong> {BUSINESS_INFO.supportHours}</p>
      <p className="mb-2"><strong>Product Type:</strong> Digital Health Diary & Wellness SaaS Subscription</p>
      <p className="mb-0"><strong>Country:</strong> India</p>
    </div>
    <p className="text-xs text-muted">We typically respond to billing and support inquiries within 24 business hours.</p>
  </div>
);

export const PricingContent = () => (
  <div>
    <p className="mb-3">VitalDiary provides digital health subscription plans. Prices are in Indian Rupees (INR); the plan price and amount due are shown before payment. GSTIN: {BUSINESS_INFO.gstinStatus}.</p>
    <div className="public-plan-grid mb-3">
      {PUBLIC_PLANS.map((plan) => (
        <div key={plan.id} className={`public-plan-card ${plan.id === 'yearly' ? 'featured' : ''}`}>
          {plan.badge && <span className="public-plan-badge">{plan.badge}</span>}
          <h4 className="font-bold mb-1">{plan.name}</h4>
          <div className="public-plan-price">{plan.priceLabel}{plan.priceINR > 0 && <small> / {plan.id === 'monthly' ? 'month' : 'year'}</small>}</div>
          <p className="text-xs text-secondary mb-2"><strong>Duration:</strong> {plan.duration}<br /><strong>Billing:</strong> {plan.billing}</p>
          <ul className="public-plan-features">
            {plan.features.map((feature) => (
              <li key={feature}><Check size={14} className="color-success" /> {feature}</li>
            ))}
          </ul>
          {plan.id === 'free' ? (
            <PublicLink className="btn btn-outline btn-sm mt-3 w-100" href="/register">Create Free Account</PublicLink>
          ) : (
            <PublicLink className="btn btn-primary btn-sm mt-3 w-100" href={`/checkout?plan=${plan.id}`}>Choose {plan.id === 'monthly' ? 'Monthly' : 'Yearly'} Plan</PublicLink>
          )}
        </div>
      ))}
    </div>
    <p className="text-xs text-muted">VitalDiary is a digital subscription service. No physical products are shipped. See our <PublicLink href="/shipping">Shipping &amp; Delivery Policy</PublicLink>. Payments are processed securely through PayU or Razorpay.</p>
  </div>
);
