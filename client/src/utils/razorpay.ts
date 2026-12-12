import { api, getCurrentUser, setCurrentUser } from './api';

export type RazorpayPlan = 'monthly' | 'yearly';

type RazorpayPaymentResponse = {
  razorpay_payment_id: string;
  razorpay_subscription_id?: string;
  razorpay_order_id?: string;
  razorpay_signature: string;
};

interface RazorpaySdkOptions {
  key?: string;
  name: string;
  description?: string;
  prefill: {
    email: string;
    contact: string;
  };
  theme: {
    color: string;
  };
  config: {
    display: {
      blocks: Record<string, { name: string; instruments: Array<{ method: string }> }>;
      sequence: string[];
      preferences: {
        show_default_blocks: boolean;
      };
    };
  };
  handler: (response: RazorpayPaymentResponse) => void | Promise<void>;
  modal: {
    ondismiss: () => void;
  };
  subscription_id?: string;
  recurring?: number;
  order_id?: string;
  amount?: number | string;
  currency?: string;
}

interface RazorpayInstance {
  open: () => void;
}

type RazorpayConstructor = new (options: RazorpaySdkOptions) => RazorpayInstance;

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor;
  }
}

interface RazorpayOrderData {
  keyId?: string;
  planName?: string;
  isSubscription?: boolean;
  subscriptionId?: string;
  orderId?: string;
  amount?: number | string;
  currency?: string;
}

export interface OpenRazorpayCheckoutParams {
  plan: RazorpayPlan;
  onSuccess?: () => void | Promise<void>;
  onClose?: () => void;
  onError?: (message: string) => void;
  onLoadingChange?: (loading: boolean) => void;
}

function isRazorpayNotConfigured(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  const status = (error as { status?: number } | null)?.status;
  return message.includes('RAZORPAY_NOT_CONFIGURED') || status === 400;
}

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

async function ensureRazorpayScript(): Promise<void> {
  if (window.Razorpay) return;

  await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Razorpay checkout script could not be loaded.'));
    document.body.appendChild(script);
  });
}

async function simulateRazorpayUpgrade(
  plan: RazorpayPlan,
  currentUser: ReturnType<typeof getCurrentUser>,
  onSuccess?: () => void | Promise<void>,
  onClose?: () => void
): Promise<void> {
  await api.simulateSubscriptionUpgrade(plan, 'upgrade');
  if (currentUser) {
    currentUser.tier = 'premium';
    setCurrentUser(currentUser);
  }
  if (onSuccess) await onSuccess();
  if (onClose) onClose();
}

export async function openRazorpayCheckout({
  plan,
  onSuccess,
  onClose,
  onError,
  onLoadingChange
}: OpenRazorpayCheckoutParams): Promise<void> {
  const currentUser = getCurrentUser();
  let orderData: RazorpayOrderData;

  try {
    orderData = (await api.createRazorpayOrder(plan)) as RazorpayOrderData;
  } catch (orderErr) {
    if (isRazorpayNotConfigured(orderErr)) {
      await simulateRazorpayUpgrade(plan, currentUser, onSuccess, onClose);
      return;
    }
    throw orderErr;
  }

  if (orderData?.keyId) {
    await ensureRazorpayScript();
    const RazorpayCtor = window.Razorpay;
    if (!RazorpayCtor) {
      throw new Error('Razorpay checkout is unavailable. Please try PayU or try again later.');
    }

    const isSubscription = orderData.isSubscription && orderData.subscriptionId;
    const options: RazorpaySdkOptions = {
      key: orderData.keyId,
      name: 'VitalDiary',
      description: orderData.planName || 'VitalDiary Premium Subscription',
      prefill: {
        email: currentUser?.email || '',
        contact: ''
      },
      theme: {
        color: '#48c774'
      },
      config: {
        display: {
          blocks: {
            upi: {
              name: 'Pay via UPI / QR',
              instruments: [{ method: 'upi' }]
            },
            other: {
              name: 'Cards & NetBanking',
              instruments: [
                { method: 'card' },
                { method: 'netbanking' }
              ]
            },
            wallet: {
              name: 'Wallets',
              instruments: [{ method: 'wallet' }]
            }
          },
          sequence: ['block.upi', 'block.other', 'block.wallet'],
          preferences: {
            show_default_blocks: false
          }
        }
      },
      handler: async (response) => {
        try {
          onLoadingChange?.(true);
          await api.verifyRazorpayPayment({
            razorpay_payment_id: response.razorpay_payment_id,
            razorpay_subscription_id: response.razorpay_subscription_id,
            razorpay_order_id: response.razorpay_order_id,
            razorpay_signature: response.razorpay_signature,
            plan
          });
          if (onSuccess) await onSuccess();
          if (onClose) onClose();
        } catch (verifyErr) {
          onError?.(getErrorMessage(verifyErr, 'Payment verification failed.'));
        } finally {
          onLoadingChange?.(false);
        }
      },
      modal: {
        ondismiss: () => {
          onLoadingChange?.(false);
        }
      }
    };

    if (isSubscription) {
      options.subscription_id = orderData.subscriptionId;
      options.recurring = 1;
    } else {
      options.order_id = orderData.orderId;
      options.amount = orderData.amount;
      options.currency = orderData.currency || 'INR';
    }

    const rzp = new RazorpayCtor(options);
    rzp.open();
    return;
  }

  await simulateRazorpayUpgrade(plan, currentUser, onSuccess, onClose);
}
