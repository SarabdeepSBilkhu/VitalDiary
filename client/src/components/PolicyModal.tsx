import React from 'react';
import { createPortal } from 'react-dom';
import { X, Shield, FileText, Phone, RotateCcw } from 'lucide-react';
import {
  ContactContent,
  PricingContent,
  PrivacyPolicyContent,
  RefundPolicyContent,
  TermsContent
} from '../site/policyContent';

export type PolicyModalType = 'privacy' | 'terms' | 'contact' | 'refund' | 'pricing' | null;

interface PolicyModalProps {
  type: PolicyModalType;
  onClose: () => void;
}

export const PolicyModal: React.FC<PolicyModalProps> = ({ type, onClose }) => {
  if (!type) return null;

  return createPortal(
    <div className="modal-overlay active" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} style={{ zIndex: 10001 }}>
      <div className="modal-card" style={{ maxWidth: '720px', width: '92%', maxHeight: '85vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-header d-flex justify-between align-center border-bottom pb-3">
          <div className="d-flex align-center gap-2">
            {type === 'privacy' && <Shield className="color-primary" size={20} />}
            {type === 'terms' && <FileText className="color-primary" size={20} />}
            {type === 'contact' && <Phone className="color-primary" size={20} />}
            {type === 'refund' && <RotateCcw className="color-primary" size={20} />}
            {type === 'pricing' && <FileText className="color-primary" size={20} />}
            <h3 style={{ margin: 0, textTransform: 'capitalize' }}>
              {type === 'privacy' && 'Privacy Policy'}
              {type === 'terms' && 'Terms and Conditions'}
              {type === 'contact' && 'Contact Us & Business Info'}
              {type === 'refund' && 'Cancellation & Refund Policy'}
              {type === 'pricing' && 'Plans & Pricing Details'}
            </h3>
          </div>
          <button className="modal-close" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ overflowY: 'auto', padding: '1.25rem 0.5rem', fontSize: '0.88rem', lineHeight: '1.6', color: 'var(--text-secondary)' }}>
          {type === 'privacy' && <PrivacyPolicyContent />}
          {type === 'terms' && <TermsContent />}
          {type === 'refund' && <RefundPolicyContent />}
          {type === 'contact' && <ContactContent />}
          {type === 'pricing' && <PricingContent />}
        </div>

        <div className="modal-footer border-top pt-3 text-right">
          <button className="btn btn-secondary btn-sm" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};
