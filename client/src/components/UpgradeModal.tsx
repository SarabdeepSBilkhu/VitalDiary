import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import { Sparkles, Check, X, ShieldCheck, Zap, ArrowRight, Loader2, CreditCard } from 'lucide-react';
import { redirectToPayUCheckout } from '../utils/payu';
import { openRazorpayCheckout } from '../utils/razorpay';

interface UpgradeModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
  featureTrigger?: string;
  onOpenPolicy?: (type: 'privacy' | 'terms' | 'contact' | 'refund' | 'pricing') => void;
}

export const UpgradeModal: React.FC<UpgradeModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  featureTrigger,
  onOpenPolicy
}) => {
  const [selectedPlan, setSelectedPlan] = useState<'monthly' | 'yearly'>('monthly');
  const [gateway, setGateway] = useState<'razorpay' | 'payu'>('razorpay');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleUpgrade = async () => {
    setLoading(true);
    setError(null);

    try {
      if (gateway === 'payu') {
        await redirectToPayUCheckout(selectedPlan);
        return;
      }

      await openRazorpayCheckout({
        plan: selectedPlan,
        onLoadingChange: setLoading,
        onError: setError,
        onSuccess: async () => {
          if (onSuccess) await onSuccess();
          onClose();
        }
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Upgrade failed. Please try again.';
      if (message.includes('PayU keys not configured') || message.includes('PAYU_NOT_CONFIGURED')) {
        setError('PayU keys are not yet configured on the server. Please select Razorpay or configure PAYU_MERCHANT_KEY.');
      } else {
        setError(message);
      }
      setLoading(false);
    }
  };

  return createPortal(
    <div className="modal-overlay active" onClick={onClose} style={{ zIndex: 9999 }}>
      <div 
        className="modal-card upgrade-modal-card" 
        onClick={e => e.stopPropagation()}
        style={{ maxWidth: '640px', width: '95%', maxHeight: '90vh', overflowY: 'auto' }}
      >
        <div className="modal-header d-flex justify-between align-center">
          <div className="d-flex align-center gap-2">
            <div className="premium-star-icon">
              <Sparkles size={20} className="color-primary" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.25rem', fontWeight: 800 }}>Upgrade to VitalDiary Premium</h3>
              <p className="text-xs text-secondary" style={{ margin: '2px 0 0 0' }}>
                Complete health intelligence & clinical tracking
              </p>
            </div>
          </div>
          <button className="modal-close" type="button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ padding: '1rem 0' }}>
          {featureTrigger && (
            <div className="upgrade-trigger-alert mb-3">
              <Zap size={16} className="color-primary" style={{ flexShrink: 0 }} />
              <span className="text-xs">
                <strong>{featureTrigger}</strong> is a Premium feature. Upgrade your plan to unlock full access.
              </span>
            </div>
          )}

          {/* Plan Picker Tabs */}
          <div className="d-flex gap-3 mb-4">
            <div 
              className={`plan-selector-card ${selectedPlan === 'monthly' ? 'selected' : ''}`}
              onClick={() => setSelectedPlan('monthly')}
            >
              <div className="d-flex justify-between align-center mb-1">
                <span className="font-bold text-sm">Monthly</span>
                <span className="plan-price-tag">₹199<small>/mo</small></span>
              </div>
              <p className="text-xs text-secondary" style={{ margin: 0 }}>
                Cancel anytime. Flexible monthly billing.
              </p>
            </div>

            <div 
              className={`plan-selector-card ${selectedPlan === 'yearly' ? 'selected' : ''}`}
              onClick={() => setSelectedPlan('yearly')}
            >
              <div className="d-flex justify-between align-center mb-1">
                <div className="d-flex align-center gap-2">
                  <span className="font-bold text-sm">Yearly</span>
                  <span className="badge badge-success text-xs" style={{ fontSize: '0.68rem', padding: '1px 5px' }}>SAVE ~17%</span>
                </div>
                <span className="plan-price-tag">₹1,999<small>/yr</small></span>
              </div>
              <p className="text-xs text-secondary" style={{ margin: 0 }}>
                ₹166/month billed annually. Best value.
              </p>
            </div>
          </div>

          {/* Feature Comparison Grid */}
          <div className="upgrade-comparison-table mb-4">
            <div className="comparison-row header-row">
              <span>Capability</span>
              <span className="comparison-cell-center">Free</span>
              <span className="comparison-cell-center" style={{ color: 'var(--color-primary)' }}>Premium</span>
            </div>

            <div className="comparison-row">
              <span>Blood Pressure, Glucose & Weight</span>
              <span className="comparison-cell-center"><Check size={16} className="color-success" /></span>
              <span className="comparison-cell-center"><Check size={16} className="color-primary" /></span>
            </div>

            <div className="comparison-row">
              <span>Heart Rate & Additional Vitals (SpO₂)</span>
              <span className="comparison-cell-center text-muted">—</span>
              <span className="comparison-cell-center"><Check size={16} className="color-primary" /></span>
            </div>

            <div className="comparison-row">
              <span>Medications & Dosage Management</span>
              <span className="comparison-cell-center text-muted">—</span>
              <span className="comparison-cell-center"><Check size={16} className="color-primary" /></span>
            </div>

            <div className="comparison-row">
              <span>Medical & Lab Reports (CBC, LFT, Lipid...)</span>
              <span className="comparison-cell-center text-muted">—</span>
              <span className="comparison-cell-center"><Check size={16} className="color-primary" /></span>
            </div>

            <div className="comparison-row">
              <span>AI Health Assistant</span>
              <span className="comparison-cell-center text-xs text-muted">Standard</span>
              <span className="comparison-cell-center text-xs font-bold color-primary">Advanced</span>
            </div>

            <div className="comparison-row">
              <span>Clinical Analytics & Normal Ranges</span>
              <span className="comparison-cell-center text-xs text-muted">Basic</span>
              <span className="comparison-cell-center text-xs font-bold color-primary">Full</span>
            </div>

            <div className="comparison-row">
              <span>PDF Reports</span>
              <span className="comparison-cell-center text-xs text-muted">Text Tables</span>
              <span className="comparison-cell-center text-xs font-bold color-primary">With Graphs</span>
            </div>

            <div className="comparison-row">
              <span>CSV Import & JSON Database Backup</span>
              <span className="comparison-cell-center text-muted">—</span>
              <span className="comparison-cell-center"><Check size={16} className="color-primary" /></span>
            </div>
          </div>

          {error && (
            <div className="text-danger text-xs mb-3 text-center">
              {error}
            </div>
          )}

          {/* Payment Gateway Selector */}
          <div className="mb-4">
            <div
              className="text-xs font-semibold text-secondary"
              style={{
                display: 'block',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                marginBottom: '14px'
              }}
            >
              Select Payment Gateway
            </div>
            <div className="d-flex gap-3">
              <div
                className={`gateway-selector-card ${gateway === 'razorpay' ? 'selected' : ''}`}
                onClick={() => setGateway('razorpay')}
              >
                <div className="d-flex justify-between align-center mb-1">
                  <div className="d-flex align-center gap-2">
                    <CreditCard size={15} className={gateway === 'razorpay' ? 'color-primary' : 'text-muted'} />
                    <span className="font-bold text-sm">Razorpay</span>
                  </div>
                  {gateway === 'razorpay' && <Check size={14} className="color-primary" />}
                </div>
                <p className="text-xs text-muted" style={{ margin: 0, fontSize: '0.72rem' }}>
                  UPI, QR, Cards, NetBanking, Wallets
                </p>
              </div>

              <div
                className={`gateway-selector-card ${gateway === 'payu' ? 'selected' : ''}`}
                onClick={() => setGateway('payu')}
              >
                <div className="d-flex justify-between align-center mb-1">
                  <div className="d-flex align-center gap-2">
                    <CreditCard size={15} className={gateway === 'payu' ? 'color-primary' : 'text-muted'} />
                    <span className="font-bold text-sm">PayU</span>
                  </div>
                  {gateway === 'payu' && <Check size={14} className="color-primary" />}
                </div>
                <p className="text-xs text-muted" style={{ margin: 0, fontSize: '0.72rem' }}>
                  India Gateway (Cards, UPI, Wallets)
                </p>
              </div>
            </div>
          </div>

          <div className="d-flex flex-column gap-2">
            <button 
              className="btn btn-primary w-100 d-flex align-center justify-center gap-2 py-3"
              onClick={handleUpgrade}
              disabled={loading}
              style={{ fontSize: '0.95rem', fontWeight: 700 }}
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Processing Checkout...
                </>
              ) : (
                <>
                  <Sparkles size={18} />
                  Upgrade via {gateway === 'razorpay' ? 'Razorpay' : 'PayU'} ({selectedPlan === 'monthly' ? '₹199 / month' : '₹1,999 / year'})
                  <ArrowRight size={16} />
                </>
              )}
            </button>

            <div className="d-flex align-center justify-center gap-2 text-muted text-xs mt-2">
              <ShieldCheck size={14} />
              <span>{gateway === 'razorpay' ? 'Razorpay UPI AutoPay, NetBanking & Cards' : 'PayU India 256-Bit SSL Checkout'} • Cancel anytime</span>
            </div>

            <div className="d-flex justify-center gap-2 text-xs text-muted mt-2 border-top pt-2">
              <button type="button" className="btn-text p-0 text-muted" onClick={() => onOpenPolicy?.('terms')}>Terms</button>
              <span>•</span>
              <button type="button" className="btn-text p-0 text-muted" onClick={() => onOpenPolicy?.('privacy')}>Privacy</button>
              <span>•</span>
              <button type="button" className="btn-text p-0 text-muted" onClick={() => onOpenPolicy?.('refund')}>Refunds</button>
              <span>•</span>
              <button type="button" className="btn-text p-0 text-muted" onClick={() => onOpenPolicy?.('contact')}>Contact</button>
            </div>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
};
