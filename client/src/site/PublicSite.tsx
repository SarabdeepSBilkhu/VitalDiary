import React, { useContext, useRef, useState } from 'react';
import {
  Activity,
  ArrowRight,
  Calendar,
  CheckCircle2,
  CreditCard,
  FileText,
  HeartPulse,
  LineChart as ChartIcon,
  Loader2,
  LockKeyhole,
  Menu,
  Pill,
  PlusCircle,
  ShieldCheck,
  Sparkles,
  Sun,
  UserCircle2,
  Moon,
  X
} from 'lucide-react';
import type { User } from '../utils/api';
import { BUSINESS_INFO, BUSINESS_USE_CASE, OWNERSHIP_STATEMENT, PAYMENT_GATEWAY_USE, PUBLIC_PLANS } from './business';
import {
  ContactContent,
  DeliveryPolicyContent,
  PricingContent,
  PrivacyPolicyContent,
  RefundPolicyContent,
  TermsContent
} from './policyContent';
import { redirectToPayUCheckout } from '../utils/payu';
import { openRazorpayCheckout } from '../utils/razorpay';
import type { PublicRoute } from './routes';
import { PublicLink } from './PublicLink';

const NAV_LINKS: Array<{ href: string; label: string; route: PublicRoute }> = [
  { href: '/', label: 'Home', route: 'home' },
  { href: '/pricing', label: 'Pricing', route: 'pricing' },
  { href: '/checkout', label: 'Checkout', route: 'checkout' },
  { href: '/terms', label: 'Terms', route: 'terms' },
  { href: '/privacy', label: 'Privacy', route: 'privacy' },
  { href: '/refund', label: 'Refunds', route: 'refund' },
  { href: '/shipping', label: 'Delivery', route: 'shipping' },
  { href: '/contact', label: 'Contact', route: 'contact' }
];

interface PublicThemeControls {
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}

const PublicThemeContext = React.createContext<PublicThemeControls | null>(null);

interface PublicLayoutProps {
  route: PublicRoute;
  user: User | null;
  children: React.ReactNode;
}

const PublicLayout: React.FC<PublicLayoutProps> = ({ route, user, children }) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuToggleRef = useRef<HTMLButtonElement>(null);
  const themeControls = useContext(PublicThemeContext);
  const isActive = (linkRoute: PublicRoute) =>
    route === linkRoute || (linkRoute === 'pricing' && route === 'checkout');
  const closeMobileMenu = () => setMobileMenuOpen(false);
  const handleMobileMenuKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === 'Escape') {
      closeMobileMenu();
      mobileMenuToggleRef.current?.focus();
    }
  };

  return (
    <div className="public-site">
      <header className="public-header">
        <div className={`public-header-inner ${mobileMenuOpen ? 'menu-open' : ''}`}>
          <PublicLink href="/" className="public-logo" aria-label="VitalDiary home">
            <img src="/logo.png" alt="VitalDiary logo" className="public-logo-img" />
            <span className="public-logo-text">Vital<span>Diary</span></span>
          </PublicLink>

          <button
            ref={mobileMenuToggleRef}
            type="button"
            className="public-menu-toggle"
            aria-controls="public-navigation"
            aria-expanded={mobileMenuOpen}
            aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileMenuOpen((open) => !open)}
            onKeyDown={handleMobileMenuKeyDown}
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
            <span>{mobileMenuOpen ? 'Close' : 'Menu'}</span>
          </button>

          <nav
            id="public-navigation"
            className={`public-nav ${mobileMenuOpen ? 'open' : ''}`}
            aria-label="Public navigation"
            onKeyDown={handleMobileMenuKeyDown}
          >
            {NAV_LINKS.map((link) => (
              <PublicLink
                key={link.href}
                href={link.href}
                className={isActive(link.route) ? 'active' : ''}
                aria-current={isActive(link.route) ? 'page' : undefined}
                onClick={closeMobileMenu}
              >
                {link.label}
              </PublicLink>
            ))}
          </nav>

          <div className="public-header-actions">
            {route === 'home' && themeControls && (
              <button
                type="button"
                className="btn btn-outline btn-sm public-theme-toggle"
                aria-label={`Switch to ${themeControls.theme === 'dark' ? 'light' : 'dark'} theme`}
                title={`Switch to ${themeControls.theme === 'dark' ? 'light' : 'dark'} theme`}
                onClick={themeControls.onToggleTheme}
              >
                {themeControls.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                <span>{themeControls.theme === 'dark' ? 'Light theme' : 'Dark theme'}</span>
              </button>
            )}
            {user ? (
              <PublicLink href="/" className="btn btn-primary btn-sm" onClick={closeMobileMenu}>Open app</PublicLink>
            ) : (
              <>
                <PublicLink href="/login" className="btn btn-ghost btn-sm" onClick={closeMobileMenu}><UserCircle2 size={16} /> Sign in</PublicLink>
                <PublicLink href="/register" className="btn btn-primary btn-sm" onClick={closeMobileMenu}><PlusCircle size={16} /> Create account</PublicLink>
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
            <PublicLink href="/pricing">Pricing</PublicLink>
            <PublicLink href="/checkout">Checkout</PublicLink>
            <PublicLink href="/">Home</PublicLink>
          </div>
          <div>
            <h4>Policies</h4>
            <PublicLink href="/terms">Terms of Service</PublicLink>
            <PublicLink href="/privacy">Privacy Policy</PublicLink>
            <PublicLink href="/refund">Refund Policy</PublicLink>
            <PublicLink href="/shipping">Shipping &amp; Delivery Policy</PublicLink>
          </div>
          <div>
            <h4>Contact</h4>
            <PublicLink href="/contact">Contact Us</PublicLink>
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
              <div><strong>GSTIN:</strong> {BUSINESS_INFO.gstinStatus}</div>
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
    <div className="public-container public-home">
      <section className="public-hero public-hero-grid">
        <div className="public-hero-copy">
          <span className="public-eyebrow"><Activity size={14} /> Digital health diary</span>
          <h1>Your health story,<br /><span>all in one place.</span></h1>
          <p>
            Log daily readings, medications, and lab reports. VitalDiary turns your health data into clear trends you can understand and share.
          </p>
          <div className="public-actions">
            <PublicLink href={user ? '/' : '/register'} className="btn btn-primary">
              {user ? 'Open your dashboard' : 'Start for free'} <ArrowRight size={17} />
            </PublicLink>
            <PublicLink href="/pricing" className="btn btn-outline">Explore plans</PublicLink>
          </div>
          <div className="public-trust-row">
            <span><CheckCircle2 size={15} /> Free to get started</span>
            <span><LockKeyhole size={15} /> Secure health records</span>
          </div>
        </div>

        <div className="public-dashboard-preview" aria-label="VitalDiary dashboard preview">
          <div className="preview-orb preview-orb-one" />
          <div className="preview-orb preview-orb-two" />
          <div className="preview-window">
            <div className="preview-sidebar">
              <div className="preview-logo"><HeartPulse size={16} /></div>
              <span className="preview-nav-dot active" />
              <span className="preview-nav-dot" />
              <span className="preview-nav-dot" />
              <span className="preview-nav-dot" />
            </div>
            <div className="preview-content">
              <div className="preview-header">
                <div>
                  <span>Good morning</span>
                  <strong>Health overview</strong>
                </div>
                <div className="preview-avatar">VS</div>
              </div>
              <div className="preview-stats">
                <div className="preview-stat">
                  <span><HeartPulse size={13} /> Blood pressure</span>
                  <strong>118/76</strong>
                  <small>mmHg · Normal</small>
                </div>
                <div className="preview-stat">
                  <span><ChartIcon size={13} /> Blood glucose</span>
                  <strong>92</strong>
                  <small>mg/dL · in range</small>
                </div>
              </div>
              <div className="preview-chart">
                <div className="preview-chart-heading">
                  <strong>Weekly trends</strong>
                  <span>7 days</span>
                </div>
                <svg viewBox="0 0 360 110" role="img" aria-label="Illustrative weekly health trend chart">
                  <defs>
                    <linearGradient id="previewFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#99daff" stopOpacity=".28" />
                      <stop offset="100%" stopColor="#99daff" stopOpacity="0" />
                    </linearGradient>
                  </defs>
                  <path className="preview-chart-grid" d="M0 20H360M0 55H360M0 90H360" />
                  <path className="preview-chart-area" d="M0 82 C35 76,48 58,78 64 C112 72,120 42,154 48 C188 54,196 68,224 54 C258 38,288 48,360 22 L360 110 L0 110Z" />
                  <path className="preview-chart-line" d="M0 82 C35 76,48 58,78 64 C112 72,120 42,154 48 C188 54,196 68,224 54 C258 38,288 48,360 22" />
                </svg>
              </div>
            </div>
          </div>
          <div className="preview-float-card preview-float-top">
            <span className="preview-float-icon"><Pill size={16} /></span>
            <div><small>Next medication</small><strong>Vitamin D · 2 PM</strong></div>
          </div>
          <div className="preview-float-card preview-float-bottom">
            <span className="preview-float-icon success"><ShieldCheck size={16} /></span>
            <div><small>Records protected</small><strong>Encrypted & secure</strong></div>
          </div>
        </div>
      </section>

      <section className="public-proof-strip" aria-label="VitalDiary highlights">
        <div><strong>One diary</strong><span>for your complete health picture</span></div>
        <div><strong>Clear trends</strong><span>to understand changes over time</span></div>
        <div><strong>Private by design</strong><span>your records remain yours</span></div>
      </section>

      <section className="public-section public-feature-section">
        <div className="public-section-heading">
          <span className="public-eyebrow">Everything in one place</span>
          <h2>Build a healthier daily routine</h2>
          <p>Simple tools for the health details that matter most.</p>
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
        <div className="public-section-heading">
          <span className="public-eyebrow">Privacy &amp; responsible AI</span>
          <h2>Choose what health data to share</h2>
          <p>AI insights are informational and do not replace advice from a qualified healthcare professional.</p>
        </div>
        <div className="public-grid">
          <FeatureCard
            icon={<LockKeyhole size={18} className="color-primary" />}
            title="You choose the health context"
            text="Select which saved health-record categories to include with each AI message. With none selected, no saved health records are included."
          />
          <FeatureCard
            icon={<ShieldCheck size={18} className="color-success" />}
            title="Know what is sent"
            text="Your prompt and relevant conversation context are still sent to the AI service to generate a response."
          />
        </div>
      </section>

      <section className="public-section">
        <div className="panel public-owner-panel">
          <span className="public-eyebrow">Who operates VitalDiary</span>
          <h2>{BUSINESS_INFO.platformName} is independently owned and operated</h2>
          <p>{OWNERSHIP_STATEMENT}</p>
          <p><strong>Business use:</strong> {BUSINESS_USE_CASE}</p>
          <p><strong>Why we use a payment gateway:</strong> {PAYMENT_GATEWAY_USE}</p>
          <div className="public-owner-meta">
            <span><strong>Legal owner:</strong> {BUSINESS_INFO.legalOwner}</span>
            <span><strong>Business type:</strong> {BUSINESS_INFO.businessType}</span>
            <span><strong>Address:</strong> {BUSINESS_INFO.address}</span>
            <span><strong>GSTIN:</strong> {BUSINESS_INFO.gstinStatus}</span>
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
  const [gateway, setGateway] = useState<'payu' | 'razorpay'>('razorpay');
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
            <div className="public-summary-row"><span>GSTIN</span><strong>{BUSINESS_INFO.gstinStatus}</strong></div>

            <div className="public-policy-links mt-3">
              <PublicLink href="/terms">Terms</PublicLink>
              <span>•</span>
              <PublicLink href="/privacy">Privacy</PublicLink>
              <span>•</span>
              <PublicLink href="/refund">Refunds</PublicLink>
              <span>•</span>
              <PublicLink href="/shipping">Delivery</PublicLink>
              <span>•</span>
              <PublicLink href="/contact">Contact</PublicLink>
            </div>
          </div>

          <div className="public-card">
            {success ? (
              <div className="public-checkout-success">
                <ShieldCheck size={36} className="color-success" />
                <h3>Payment successful</h3>
                <p>Your Premium access has been activated. You can now open the VitalDiary dashboard.</p>
                <PublicLink href="/" className="btn btn-primary mt-3">Open app <ArrowRight size={16} /></PublicLink>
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
                    <PublicLink href="/login" className="btn btn-primary w-100 d-flex align-center justify-center gap-2 py-3">
                      <UserCircle2 size={18} /> Sign in to checkout
                    </PublicLink>
                    <PublicLink href="/register" className="btn btn-ghost w-100 mt-2">Create an account</PublicLink>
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

const NotFoundPage: React.FC<{ user: User | null }> = ({ user }) => (
  <PublicLayout route="not-found" user={user}>
    <div className="public-container public-legal-page">
      <span className="public-eyebrow">404</span>
      <h1>Page not found</h1>
      <p className="public-lead">That VitalDiary page does not exist or may have moved.</p>
      <PublicLink href="/" className="btn btn-primary mt-3">Back to home <ArrowRight size={16} /></PublicLink>
    </div>
  </PublicLayout>
);

export const PublicSite: React.FC<{
  route: PublicRoute;
  user: User | null;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
}> = ({ route, user, theme, onToggleTheme }) => {
  let page: React.ReactNode;

  switch (route) {
    case 'pricing':
      page = <PricingPage route={route} user={user} />;
      break;
    case 'checkout':
      page = <CheckoutPage route={route} user={user} />;
      break;
    case 'terms':
      page = <LegalPage route={route} user={user} eyebrow="Legal" title="Terms of Service" lead="The terms that govern use of VitalDiary."><TermsContent /></LegalPage>;
      break;
    case 'privacy':
      page = <LegalPage route={route} user={user} eyebrow="Legal" title="Privacy Policy" lead="How VitalDiary collects, protects, and exports your health data."><PrivacyPolicyContent /></LegalPage>;
      break;
    case 'refund':
      page = <LegalPage route={route} user={user} eyebrow="Billing" title="Cancellation & Refund Policy" lead="How cancellations, refunds, and payment disputes are handled."><RefundPolicyContent /></LegalPage>;
      break;
    case 'shipping':
      page = <LegalPage route={route} user={user} eyebrow="Delivery" title="Shipping & Delivery Policy" lead="How VitalDiary digital subscriptions are delivered and accessed."><DeliveryPolicyContent /></LegalPage>;
      break;
    case 'contact':
      page = <LegalPage route={route} user={user} eyebrow="Contact" title="Contact Us & Business Info" lead="Reach the VitalDiary team for support, billing, or business inquiries."><ContactContent /></LegalPage>;
      break;
    case 'not-found':
      page = <NotFoundPage user={user} />;
      break;
    default:
      page = <HomePage route={route} user={user} />;
  }

  return (
    <PublicThemeContext.Provider value={{ theme, onToggleTheme }}>
      {page}
    </PublicThemeContext.Provider>
  );
};
