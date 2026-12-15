export const BUSINESS_INFO = {
  platformName: 'VitalDiary',
  legalOwner: 'Sarabdeep Singh Bilkhu',
  businessType: 'Individually Owned and Operated',
  address: 'Jalandhar, Punjab, India - 144033',
  gstinStatus: 'No GSTIN',
  website: 'https://vitaldiary.app',
  email: 'support@vitaldiary.app',
  supportHours: 'Monday – Saturday, 9:00 AM – 6:00 PM IST'
} as const;

export const BUSINESS_USE_CASE =
  'VitalDiary is a web-based health diary for individuals to record and organize personal readings, medication schedules, and lab report metrics. Users can review trends, export reports, and optionally use informational AI summaries. VitalDiary is not a medical provider and does not diagnose or treat health conditions. The service is offered through a free plan and paid monthly or yearly digital subscriptions.';

export const PAYMENT_GATEWAY_USE =
  'Customers use PayU or another supported payment gateway to pay online for a Premium plan. The gateway securely processes the payment and confirms it so the corresponding digital access can be activated. VitalDiary does not sell or ship physical products.';

export const OWNERSHIP_STATEMENT =
  'VitalDiary is an independently developed and operated digital platform owned and managed by Sarabdeep Singh Bilkhu. It provides digital services directly to users through its website, vitaldiary.app.';

export type PublicPlanId = 'free' | 'monthly' | 'yearly';

export interface PublicPlan {
  id: PublicPlanId;
  name: string;
  priceINR: number;
  priceLabel: string;
  duration: string;
  billing: string;
  badge?: string;
  features: string[];
}

export const PUBLIC_PLANS: PublicPlan[] = [
  {
    id: 'free',
    name: 'VitalDiary Free',
    priceINR: 0,
    priceLabel: 'Free',
    duration: 'Ongoing access',
    billing: 'No payment required',
    features: [
      'Blood pressure, pulse, glucose, and weight logging',
      'Basic health calendar and 7-day visualizations',
      'Medication schedule tracking',
      'JSON data export'
    ]
  },
  {
    id: 'monthly',
    name: 'VitalDiary Premium Monthly',
    priceINR: 199,
    priceLabel: '₹199',
    duration: '30 days',
    billing: 'One payment per monthly period',
    features: [
      'Everything in Free',
      'Medical lab reports: CBC, LFT, RFT, ABG',
      'Pulse, SpO2, and advanced vitals analytics',
      'Medication reminders and adherence tracking',
      'Clinical PDF health reports with graphs',
      'AI health insights and long-term trends',
      'CSV import and backup tools'
    ]
  },
  {
    id: 'yearly',
    name: 'VitalDiary Premium Yearly',
    priceINR: 1999,
    priceLabel: '₹1,999',
    duration: '365 days',
    billing: 'One payment per yearly period',
    badge: 'Best value',
    features: [
      'Everything in Premium Monthly',
      'Lower effective monthly cost',
      '365 days of Premium access',
      'Priority support for billing and account help'
    ]
  }
];
