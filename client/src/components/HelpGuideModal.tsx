import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Bot,
  CalendarDays,
  FileText,
  LayoutDashboard,
  LineChart,
  Mail,
  Pill,
  Settings,
  UserCircle2,
  X,
  type LucideIcon
} from 'lucide-react';
import { BUSINESS_INFO } from '../site/business';

interface HelpGuideModalProps {
  onClose: () => void;
  onNavigate: (view: string) => void;
}

const GUIDE_ITEMS: Array<{
  title: string;
  description: string;
  view: string;
  icon: LucideIcon;
}> = [
  {
    title: 'Dashboard & logging',
    description: 'Review your latest readings. Use Add Reading to record vitals, glucose, weight, or a lab report.',
    view: 'dashboard-view',
    icon: LayoutDashboard
  },
  {
    title: 'Profile',
    description: 'Keep your personal details and health profile information up to date.',
    view: 'profile-view',
    icon: UserCircle2
  },
  {
    title: 'Medications',
    description: 'Manage prescriptions, schedules, dosage details, and adherence tracking.',
    view: 'medications-view',
    icon: Pill
  },
  {
    title: 'Analytics',
    description: 'Explore health trends by metric and date range. Hover over a chart to inspect readings.',
    view: 'analytics-view',
    icon: LineChart
  },
  {
    title: 'Calendar',
    description: 'Browse your health records by date and review what you logged.',
    view: 'calendar-view',
    icon: CalendarDays
  },
  {
    title: 'AI Assistant',
    description: 'Ask for summaries and general insights from your records. It is not a substitute for medical advice.',
    view: 'ai-assistant-view',
    icon: Bot
  },
  {
    title: 'Reports & settings',
    description: 'Export a PDF health report, manage data exports, and adjust app preferences.',
    view: 'settings-view',
    icon: Settings
  },
  {
    title: 'Lab reports',
    description: 'Add reports from the dashboard, then review recorded results and trends in Analytics.',
    view: 'dashboard-view',
    icon: FileText
  }
];

export const HelpGuideModal: React.FC<HelpGuideModalProps> = ({ onClose, onNavigate }) => {
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const previousFocus = document.activeElement instanceof HTMLElement
      ? document.activeElement
      : null;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };

    document.addEventListener('keydown', handleKeyDown);
    closeButtonRef.current?.focus();

    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      previousFocus?.focus();
    };
  }, [onClose]);

  return createPortal(
    <div
      className="modal-overlay active"
      style={{ zIndex: 10001 }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        className="modal-card help-guide-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="help-guide-title"
      >
        <header className="modal-header help-guide-header">
          <div className="d-flex align-center gap-2">
            <span className="help-guide-icon"><Bot size={20} /></span>
            <div>
              <h2 id="help-guide-title">VitalDiary Help Guide</h2>
              <p>Quick guides to the main features</p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            className="modal-close"
            type="button"
            onClick={onClose}
            aria-label="Close help guide"
          >
            <X size={18} />
          </button>
        </header>

        <div className="help-guide-content">
          <div className="help-guide-grid">
            {GUIDE_ITEMS.map(({ title, description, view, icon: Icon }) => (
              <article className="help-guide-item" key={title}>
                <h3><Icon size={18} />{title}</h3>
                <p>{description}</p>
                <button
                  type="button"
                  className="btn btn-outline btn-sm"
                  onClick={() => {
                    onNavigate(view);
                    onClose();
                  }}
                >
                  Open section <ArrowRight size={14} />
                </button>
              </article>
            ))}
          </div>

          <aside className="help-guide-support">
            <div>
              <h3>Need more help?</h3>
              <p>Ask our support team how a feature works.</p>
            </div>
            <a
              className="btn btn-primary btn-sm"
              href={`mailto:${BUSINESS_INFO.email}?subject=VitalDiary%20feature%20help`}
            >
              <Mail size={15} /> {BUSINESS_INFO.email}
            </a>
          </aside>
        </div>
      </section>
    </div>,
    document.body
  );
};
