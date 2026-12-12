import React, { useState } from 'react';
import {
  ArrowRight,
  Calendar,
  CreditCard,
  FileText,
  HeartPulse,
  LineChart as ChartIcon,
  Loader2,
  Pill,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  UserCircle2
} from 'lucide-react';
import type { User } from '../utils/api';
import { BUSINESS_INFO, OWNERSHIP_STATEMENT, PUBLIC_PLANS } from './business';
import {
  ContactContent,
  PricingContent,
  PrivacyPolicyContent,
  RefundPolicyContent,
  TermsContent
} from './policyContent';
import { redirectToPayUCheckout } from '../utils/payu';
import { openRazorpayCheckout } from '../utils/razorpay';
import type { PublicRoute } from './routes';

const NAV_LINKS: Array<{ href: string; label: string; route: PublicRoute }> = [
  { href: '/', label: 'Home', route: 'home' },
  { href: '/pricing', label: 'Pricing', route: 'pricing' },
  { href: '/checkout', label: 'Checkout', route: 'checkout' },
  { href: '/terms', label: 'Terms', route: 'terms' },
  { href: '/privacy', label: 'Privacy', route: 'privacy' },
  { href: '/refund', label: 'Refunds', route: 'refund' },
  { href: '/contact', label: 'Contact', route: 'contact' }
];

interface PublicLayoutProps {
  route: PublicRoute;
  user: User | null;
  children: React.ReactNode;
}

const PublicLayout: React.FC<PublicLayoutProps> = ({ route, user, children }) => {
  const isActive = (linkRoute: PublicRoute) =>
    route === linkRoute || (linkRoute === 'pricing' && route === 'checkout');

  return (
    <div className="public-site">
      <header className="public-header">
        <div className="public-header-inner">
          <a href="/" className="public-logo" aria-label="VitalDiary home">
            <img src="/logo.png" alt="VitalDiary logo" className="public-logo-img" />
            <span className="public-logo-text">Vital<span>Diary</span></span>
          </a>

          <nav className="public-nav" aria-label="Public navigation">
            {NAV_LINKS.map((link) => (
              <a
                key={link.href}
                href={link.href}
                className={isActive(link.route) ? 'active' : ''}
              >
                {link.label}
              </a>
            ))}
          </nav>

          <div className="public-header-actions">
            {user ? (
              <a href="/" className="btn btn-primary btn-sm">Open app</a>
            ) : (
              <>
                <a href="/login" className="btn btn-ghost btn-sm"><UserCircle2 size={16} /> Sign in</a>
                <a href="/register" className="btn btn-primary btn-sm"><PlusCircle size={16} /> Create account</a>
              </>
            )}
          </div>
        </div>
      </header>

      <main className="public-main">{children}</main>

      <footer className="public-footer">
        <div className="public-footer-inner">
          <div>
            <h4>Product</h4>
            <a href="/pricing">Pricing</a>
            <a href="/checkout">Checkout</a>
            <a href="/">Home</a>
          </div>
          <div>
            <h4>Policies</h4>
            <a href="/terms">Terms of Service</a>
            <a href="/privacy">Privacy Policy</a>
            <a href="/refund">Refund Policy</a>
          </div>
          <div>
            <h4>Contact</h4>
            <a href="/contact">Contact Us</a>
            <a href={`mailto:${BUSINESS_INFO.email}`}>{BUSINESS_INFO.email}</a>
            <span>{BUSINESS_INFO.supportHours}</span>
          </div>
          <div>
            <h4>Business Information</h4>
            <div className="public-business-list">
              <div><strong>Platform:</strong> {BUSINESS_INFO.platformName}</div>
              <div><strong>Legal Owner:</strong> {BUSINESS_INFO.legalOwner}</div>
              <div><strong>Type:</strong> {BUSINESS_INFO.businessType}</div>
              <div><strong>Address:</strong> {BUSINESS_INFO.address}</div>
              <div><strong>Website:</strong> <a href={BUSINESS_INFO.website} target="_blank" rel="noreferrer">{BUSINESS_INFO.website}</a></div>
            </div>
          </div>
        </div>
        <div className="public-footer-bottom">
          <p>{OWNERSHIP_STATEMENT}</p>
        </div>
      </footer>
    </div>
  );
};

const FeatureCard: React.FC<{ icon: React.ReactNode; title: string; text: string }> = ({ icon, title, text }) => (
  <div className="public-card">
    <h3>{icon}{title}</h3>
    <p>{text}</p>
  </div>
);

const HomePage: React.FC<{ route: PublicRoute; user: User | null }> = ({ route, user }) => (
  <PublicLayout route={route} user={user}>
    <div className="public-container">
      <section className="public-hero">
        <span className="public-eyebrow">Digital health diary & wellness platform</span>
        <h1>Track your health in one secure place</h1>
        <p>
          VitalDiary helps you log blood pressure, pulse, blood glucose, weight, medications, and lab reports,
          then turn them into clear charts, reminders, PDF reports, and AI-assisted health insights.
        </p>
        <div className="public-actions">
          <a href={user ? '/' : '/register'} className="btn btn-primary">
            {user ? 'Open your dashboard' : 'Create free account'} <ArrowRight size={16} />
          </a>
          <a href="/pricing" className="btn btn-outline">View pricing</a>
          <a href="/checkout" className="btn btn-ghost">Go to checkout</a>
        </div>
      </section>

      <section className="public-section">
        <div className="public-section-heading">
          <span className="public-eyebrow">What VitalDiary is</span>
          <h2>A personal health diary for everyday wellness tracking</h2>
        </div>
        <p className="public-section-copy">
          VitalDiary is a web-based health tracking service for individuals and families who want a simple,
          secure way to record vitals, glucose readings, weight, medications, and medical reports. It is a
          digital service only — it does not provide medical diagnosis or emergency care.
        </p>
      </section>

      <section className="public-section">
        <div className="public-section-heading">
          <span className="public-eyebrow">What users can do</span>
          <h2>Built for daily health logging</h2>
        </div>
        <div className="public-grid">
          <FeatureCard icon={<HeartPulse size={18} className="color-primary" />} title="Log vitals" text="Record blood pressure, pulse, SpO2, temperature, and other daily readings." />
          <FeatureCard icon={<ChartIcon size={18} className="color-primary" />} title="Track glucose & weight" text="Keep blood sugar and body weight history in one timeline." />
          <FeatureCard icon={<Pill size={18} className="color-primary" />} title="Manage medications" text="Store prescriptions, schedules, dosages, and adherence notes." />
          <FeatureCard icon={<FileText size={18} className="color-primary" />} title="Store lab reports" text="Save CBC, LFT, RFT, ABG, lipid, and other report metrics." />
          <FeatureCard icon={<Calendar size={18} className="color-primary" />} title="Review trends" text="Use calendar, analytics, and export tools to spot patterns over time." />
          <FeatureCard icon={<Sparkles size={18} className="color-primary" />} title="Ask AI assistant" text="Get summaries and reminders based on the health data you choose to log." />
        </div>
      </section>

      <section className="public-section">
        <div className="public-section-heading">
          <span className="public-eyebrow">Service features</span>
          <h2>Free tools with optional Premium depth</h2>
        </div>
        <div className="public-grid">
          <FeatureCard icon={<ShieldCheck size={18} className="color-success" />} title="Encrypted records" text="Health notes and sensitive metrics are encrypted and transmitted over HTTPS." />
          <FeatureCard icon={<FileText size={18} className="color-primary" />} title="Clinical PDF reports" text="Premium users can generate PDF health summaries with charts and trends." />
          <FeatureCard icon={<Calendar size={18} className="color-primary" />} title="Reminders & schedules" text="Medication reminders and calendar views help keep routines consistent." />
          <FeatureCard icon={<ChartIcon size={18} className="color-primary" />} title="Long-term analytics" text="Premium analytics include normal-range context and trend detection." />
        </div>
      </section>

      <section className="public-section">
        <div className="panel public-owner-panel">
          <span className="public-eyebrow">Who operates VitalDiary</span>
          <h2>{BUSINESS_INFO.platformName} is independently owned and operated</h2>
          <p>{OWNERSHIP_STATEMENT}</p>
          <div className="public-owner-meta">
            <span><strong>Legal owner:</strong> {BUSINESS_INFO.legalOwner}</span>
            <span><strong>Business type:</strong> {BUSINESS_INFO.businessType}</span>
            <span><strong>Address:</strong> {BUSINESS_INFO.address}</span>
            <span><strong>Contact:</strong> <a href={`mailto:${BUSINESS_INFO.email}`}>{BUSINESS_INFO.email}</a></span>
          </div>
        </div>
      </section>
    </div>
  </PublicLayout>
);

const PricingPage: React.FC<{ route: PublicRoute; user: User | null }> = ({ route, user }) => (
  <PublicLayout route={route} user={user}>
    <div className="public-container public-legal-page">
      <span className="public-eyebrow">Pricing</span>
      <h1>Simple plans for personal health tracking</h1>
      <p className="public-lead">Choose Free for essential logging or upgrade to Premium for clinical reports, advanced analytics, medication tools, and AI insights.</p>
      <PricingContent />
    </div>
  </PublicLayout>
);

const CheckoutPage: React.FC<{ route: PublicRoute; user: User | null }> = ({ route, user }) => {
  const [plan, setPlan] = useState<'monthly' | 'yearly'>(() => {
    const param = new URLSearchParams(window.location.search).get('plan');
    return param === 'yearly' ? 'yearly' : 'monthly';
  });
  const [gateway, setGateway] = useState<'payu' | 'razorpay'>('payu');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const selectedPlan = PUBLIC_PLANS.find((item) => item.id === plan) || PUBLIC_PLANS[1];
  const checkoutPlans = PUBLIC_PLANS.filter((item) => item.id === 'monthly' || item.id === 'yearly');
  const gatewayLabel = gateway === 'payu' ? 'PayU' : 'Razorpay';

  const handleCheckout = async () => {
    if (!user || success) return;
    setLoading(true);
    setError(null);

    try {
      if (gateway === 'payu') {
        await redirectToPayUCheckout(plan);
        return;
      }

      await openRazorpayCheckout({
        plan,
        onLoadingChange: setLoading,
        onError: setError,
        onSuccess: async () => {
          setSuccess(true);
          setLoading(false);
        }
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : `Unable to start ${gatewayLabel} checkout. Please try again.`);
      setLoading(false);
    }
  };

  return (
    <PublicLayout route={route} user={user}>
      <div className="public-container">
        <div className="public-section-heading">
          <span className="public-eyebrow">Secure checkout</span>
          <h1>Complete your VitalDiary subscription</h1>
          <p className="public-lead">Review the product details, select a plan, and pay securely through PayU or Razorpay.</p>
        </div>

        <div className="public-checkout-grid">
          <div className="public-card public-order-summary">
            <h3>Order summary</h3>
            <div className="public-summary-row"><span>Product</span><strong>{selectedPlan.name}</strong></div>
            <div className="public-summary-row"><span>Price</span><strong>{selectedPlan.priceLabel}</strong></div>
            <div className="public-summary-row"><span>Duration</span><strong>{selectedPlan.duration}</strong></div>
            <div className="public-summary-row"><span>Billing</span><strong>{selectedPlan.billing}</strong></div>
            <div className="public-summary-row"><span>Payment method</span><strong>{gatewayLabel} checkout</strong></div>
            <div className="public-summary-row"><span>Seller</span><strong>{BUSINESS_INFO.legalOwner}</strong></div>

            <div className="public-policy-links mt-3">
              <a href="/terms">Terms</a>
              <span>•</span>
              <a href="/privacy">Privacy</a>
              <span>•</span>
              <a href="/refund">Refunds</a>
              <span>•</span>
              <a href="/contact">Contact</a>
            </div>
          </div>

          <div className="public-card">
            {success ? (
              <div className="public-checkout-success">
                <ShieldCheck size={36} className="color-success" />
                <h3>Payment successful</h3>
                <p>Your Premium access has been activated. You can now open the VitalDiary dashboard.</p>
                <a href="/" className="btn btn-primary mt-3">Open app <ArrowRight size={16} /></a>
              </div>
            ) : (
              <>
                <h3>Select plan & gateway</h3>
                <div className="public-plan-selector">
                  {checkoutPlans.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      className={`plan-selector-card ${plan === item.id ? 'selected' : ''}`}
                      onClick={() => setPlan(item.id as 'monthly' | 'yearly')}
                    >
                      <div className="d-flex justify-between align-center mb-1">
                        <span className="font-bold text-sm">{item.id === 'monthly' ? 'Monthly' : 'Yearly'}</span>
                        <span className="plan-price-tag">{item.priceLabel}<small>/{item.id === 'monthly' ? 'mo' : 'yr'}</small></span>
                      </div>
                      <p className="text-xs text-secondary" style={{ margin: 0 }}>
                        {item.duration} • {item.billing}
                      </p>
                    </button>
                  ))}
                </div>

                <div className="public-gateway-selector">
                  <button
                    type="button"
                    className={`gateway-selector-card ${gateway === 'razorpay' ? 'selected' : ''}`}
                    onClick={() => setGateway('razorpay')}
                  >
                    <div className="d-flex justify-between align-center mb-1">
                      <span className="font-bold text-sm">Razorpay</span>
                      {gateway === 'razorpay' && <CreditCard size={14} className="color-primary" />}
                    </div>
                    <p className="text-xs text-muted" style={{ margin: 0 }}>UPI, QR, cards, netbanking, wallets</p>
                  </button>
                  <button
                    type="button"
                    className={`gateway-selector-card ${gateway === 'payu' ? 'selected' : ''}`}
                    onClick={() => setGateway('payu')}
                  >
                    <div className="d-flex justify-between align-center mb-1">
                      <span className="font-bold text-sm">PayU</span>
                      {gateway === 'payu' && <CreditCard size={14} className="color-primary" />}
                    </div>
                    <p className="text-xs text-muted" style={{ margin: 0 }}>India hosted checkout</p>
                  </button>
                </div>

                <div className="public-checkout-notice mt-3">
                  <ShieldCheck size={16} className="color-success" />
                  <span>Payments are processed by {gatewayLabel}. VitalDiary does not store card or UPI credentials.</span>
                </div>

                {error && <div className="color-danger text-xs mt-3">{error}</div>}

                {user ? (
                  <button
                    type="button"
                    className="btn btn-primary w-100 mt-4 d-flex align-center justify-center gap-2 py-3"
                    onClick={handleCheckout}
                    disabled={loading}
                  >
                    {loading ? <Loader2 size={18} className="animate-spin" /> : <CreditCard size={18} />}
                    {loading ? `Processing ${gatewayLabel}...` : `Pay ${selectedPlan.priceLabel} with ${gatewayLabel}`}
                  </button>
                ) : (
                  <div className="public-checkout-auth mt-4">
                    <p className="text-sm text-secondary mb-3">Sign in to continue to secure checkout as <strong>{selectedPlan.name}</strong>.</p>
                    <a href="/login" className="btn btn-primary w-100 d-flex align-center justify-center gap-2 py-3">
                      <UserCircle2 size={18} /> Sign in to checkout
                    </a>
                    <a href="/register" className="btn btn-ghost w-100 mt-2">Create an account</a>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>
    </PublicLayout>
  );
};

const LegalPage: React.FC<{
  route: PublicRoute;
  user: User | null;
  eyebrow: string;
  title: string;
  lead: string;
  children: React.ReactNode;
}> = ({ route, user, eyebrow, title, lead, children }) => (
  <PublicLayout route={route} user={user}>
    <div className="public-container public-legal-page">
      <span className="public-eyebrow">{eyebrow}</span>
      <h1>{title}</h1>
      <p className="public-lead">{lead}</p>
      <div className="panel public-policy-panel">{children}</div>
    </div>
  </PublicLayout>
);

export const PublicSite: React.FC<{ route: PublicRoute; user: User | null }> = ({ route, user }) => {
  switch (route) {
    case 'pricing':
      return <PricingPage route={route} user={user} />;
    case 'checkout':
      return <CheckoutPage route={route} user={user} />;
    case 'terms':
      return <LegalPage route={route} user={user} eyebrow="Legal" title="Terms of Service" lead="The terms that govern use of VitalDiary."><TermsContent /></LegalPage>;
    case 'privacy':
      return <LegalPage route={route} user={user} eyebrow="Legal" title="Privacy Policy" lead="How VitalDiary collects, protects, and exports your health data."><PrivacyPolicyContent /></LegalPage>;
    case 'refund':
      return <LegalPage route={route} user={user} eyebrow="Billing" title="Cancellation & Refund Policy" lead="How cancellations, refunds, and payment disputes are handled."><RefundPolicyContent /></LegalPage>;
    case 'contact':
      return <LegalPage route={route} user={user} eyebrow="Contact" title="Contact Us & Business Info" lead="Reach the VitalDiary team for support, billing, or business inquiries."><ContactContent /></LegalPage>;
    default:
      return <HomePage route={route} user={user} />;
  }
};
