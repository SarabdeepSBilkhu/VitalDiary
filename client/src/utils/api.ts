// VitalDiary API Client Wrapper

const TOKEN_KEY = 'vital_diary_token';
const USER_KEY = 'vital_diary_user';

export interface User {
  id: number;
  email: string;
  role?: string;
  tier?: 'free' | 'premium';
  subscription_status?: string;
  subscription_plan?: string | null;
  subscription_current_period_end?: string | null;
}

export interface SubscriptionStatus {
  tier: 'free' | 'premium';
  isPremium: boolean;
  status: string;
  plan: string | null;
  subscriptionId?: string | null;
  currentPeriodEnd: string | null;
  availablePlans: Record<string, {
    id: string;
    name: string;
    priceINR: number;
    interval: string;
    durationDays: number;
    features: string[];
  }>;
  razorpayKeyId?: string | null;
}

export interface WeightRecord {
  id: string;
  user_id: number;
  timestamp: string;
  value: number;
  notes: string;
}

export interface ProfileRecord {
  name: string;
  age: string;
  gender: string;
  bloodGroup: string;
  height: string;
  allergies: string;
  emergencyContact: string;
}

export interface MedicationRecord {
  id: string;
  name: string;
  timeOfDay: Array<'morning' | 'afternoon' | 'night' | 'insulin' | 'sos' | 'other-category'>;
  instructions: string;
  isInsulin?: boolean;
  isOther?: boolean;
}

export interface ReportRecord {
  id: string;
  user_id: number;
  timestamp: string;
  report_type: string;
  title?: string;
  data: string;
  notes: string;
}

export interface AiConversationSummary {
  id: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface AiConversation extends AiConversationSummary {
  messages: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export type AiHealthDataCategory = 'bp' | 'glucose' | 'weight' | 'medications' | 'reports' | 'profile';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token);
}

export function removeToken() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
  activePatientId = null;
}

export function getCurrentUser(): User | null {
  const user = localStorage.getItem(USER_KEY);
  if (user) {
    try {
      return JSON.parse(user);
    } catch {
      return null;
    }
  }
  return null;
}

export function setCurrentUser(user: User) {
  localStorage.setItem(USER_KEY, JSON.stringify(user));
}

let activePatientId: string | null = null;

export function setActivePatient(id: string | null) {
  activePatientId = id;
}

export function getActivePatient() {
  return activePatientId;
}

let dbReadyNotifyTimer: ReturnType<typeof setTimeout> | null = null;

function notifyDbReadyOnce() {
  if (dbReadyNotifyTimer) return;
  dbReadyNotifyTimer = setTimeout(() => {
    window.dispatchEvent(new Event('db-ready'));
    dbReadyNotifyTimer = null;
  }, 50);
}

// Request dispatcher helper with auto-retry for database cold start warming
async function request(url: string, method: string = 'GET', data?: unknown) {
  const token = getToken();
  
  const headers: HeadersInit = {
    'Content-Type': 'application/json'
  };

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (activePatientId) {
    headers['X-Patient-Id'] = activePatientId;
  }

  const config: RequestInit = {
    method,
    headers
  };

  if (data) {
    config.body = JSON.stringify(data);
  }

  let response = await fetch(url, config);

  // If database is waking up on Railway, auto-retry transparently
  let attempts = 0;
  const maxAttempts = 15;
  
  if (response.status === 503) {
    let result;
    try {
      // Clone response to read json safely
      result = await response.clone().json();
    } catch {
      result = {};
    }

    while (response.status === 503 && result.status === 'waking_up' && attempts < maxAttempts) {
      attempts++;
      window.dispatchEvent(new CustomEvent('db-waking-up', {
        detail: { attempt: attempts, maxAttempts }
      }));
      
      await new Promise(resolve => setTimeout(resolve, 3000));
      response = await fetch(url, config);
      try {
        result = await response.clone().json();
      } catch {
        result = {};
      }
    }

    if (attempts > 0 && response.ok) {
      notifyDbReadyOnce();
    }
  }

  if ((response.status === 401 || response.status === 403) && !url.startsWith('/api/auth/')) {
    // Session expired or unauthorized
    removeToken();
    window.dispatchEvent(new Event('auth-expired'));
    throw new Error('Authentication expired. Please log in again.');
  }

  const result = await response.json();

  if (!response.ok) {
    throw new Error(result.error || `Request failed with status ${response.status}`);
  }

  return result;
}

export const api = {
  // Auth
  async login(email: string, password: string) {
    const res = await request('/api/auth/login', 'POST', { email, password });
    setToken(res.token);
    setCurrentUser(res.user);
    return res.user;
  },

  async requestLoginOtp(email: string, password: string): Promise<{
    otpRequired: boolean;
    email: string;
    emailDelivered: boolean;
    resendCooldownSeconds?: number;
    message: string;
    devOtp?: string;
  }> {
    return await request('/api/auth/login-otp/request', 'POST', { email, password });
  },

  async verifyLoginOtp(email: string, otp: string) {
    const res = await request('/api/auth/login-otp/verify', 'POST', { email, otp });
    setToken(res.token);
    setCurrentUser(res.user);
    return res.user;
  },

  async getGoogleConfig(): Promise<{ enabled: boolean; clientId: string | null }> {
    return await request('/api/auth/google-config', 'GET');
  },

  async googleAuth(credential: string) {
    const res = await request('/api/auth/google', 'POST', { credential });
    setToken(res.token);
    setCurrentUser(res.user);
    return res;
  },

  async register(email: string, password: string) {
    const res = await request('/api/auth/register', 'POST', { email, password });
    setToken(res.token);
    setCurrentUser(res.user);
    return res.user;
  },

  async getMe() {
    return await request('/api/auth/me', 'GET');
  },

  async deleteAccount() {
    return await request('/api/auth/me', 'DELETE');
  },

  // Vitals CRUD
  async getVitals() {
    return await request('/api/vitals', 'GET');
  },

  async createVitals(data: object) {
    return await request('/api/vitals', 'POST', data);
  },

  async updateVitals(id: string, data: object) {
    return await request(`/api/vitals/${id}`, 'PUT', data);
  },

  async deleteVitals(id: string) {
    return await request(`/api/vitals/${id}`, 'DELETE');
  },

  async getVitalsTrends(): Promise<{ alerts: { type: 'info' | 'warning' | 'danger', message: string }[] }> {
    return await request('/api/vitals/trends', 'GET');
  },


  // Glucose CRUD
  async getGlucose() {
    return await request('/api/glucose', 'GET');
  },

  async createGlucose(data: object) {
    return await request('/api/glucose', 'POST', data);
  },

  async updateGlucose(id: string, data: object) {
    return await request(`/api/glucose/${id}`, 'PUT', data);
  },

  async deleteGlucose(id: string) {
    return await request(`/api/glucose/${id}`, 'DELETE');
  },

  // Weight CRUD
  async getWeight() {
    return await request('/api/weight', 'GET');
  },

  async createWeight(data: object) {
    return await request('/api/weight', 'POST', data);
  },

  async updateWeight(id: string, data: object) {
    return await request(`/api/weight/${id}`, 'PUT', data);
  },

  async deleteWeight(id: string) {
    return await request(`/api/weight/${id}`, 'DELETE');
  },

  // Reports CRUD
  async getReports() {
    return await request('/api/reports', 'GET');
  },

  async createReport(data: object) {
    return await request('/api/reports', 'POST', data);
  },

  async updateReport(id: string, data: object) {
    return await request(`/api/reports/${id}`, 'PUT', data);
  },

  async deleteReport(id: string) {
    return await request(`/api/reports/${id}`, 'DELETE');
  },

  // Profile
  async getProfile(): Promise<ProfileRecord> {
    return await request('/api/profile', 'GET');
  },

  async saveProfile(data: ProfileRecord): Promise<ProfileRecord> {
    return await request('/api/profile', 'PUT', data);
  },

  // Medications
  async getMedications(): Promise<MedicationRecord[]> {
    return await request('/api/medications', 'GET');
  },

  async createMedication(data: MedicationRecord): Promise<MedicationRecord> {
    return await request('/api/medications', 'POST', data);
  },

  async updateMedication(id: string, data: MedicationRecord): Promise<MedicationRecord> {
    return await request(`/api/medications/${id}`, 'PUT', data);
  },

  async deleteMedication(id: string) {
    return await request(`/api/medications/${id}`, 'DELETE');
  },

  // AI Assistant
  async getAiConversations(): Promise<AiConversationSummary[]> {
    return await request('/api/ai/conversations', 'GET');
  },

  async getAiConversation(id: string): Promise<AiConversation> {
    return await request(`/api/ai/conversations/${encodeURIComponent(id)}`, 'GET');
  },

  async deleteAiConversation(id: string): Promise<{ message: string }> {
    return await request(`/api/ai/conversations/${encodeURIComponent(id)}`, 'DELETE');
  },

  async sendAiMessage(
    messages: Array<{ role: 'user' | 'assistant'; content: string }>,
    conversationId?: string,
    healthDataCategories: AiHealthDataCategory[] = []
  ): Promise<{ reply: { role: string; content: string }; conversation: AiConversationSummary }> {
    return await request('/api/ai/chat', 'POST', { messages, conversationId, healthDataCategories });
  },

  // Admin
  async getAdminPatients() {
    return await request('/api/admin/patients', 'GET');
  },

  async getAdminUsers() {
    return await request('/api/admin/users', 'GET');
  },

  async getAdminStats() {
    return await request('/api/admin/stats', 'GET');
  },

  async getAdminPatientVitals(patientId: string) {
    return await request(`/api/admin/patients/${patientId}/vitals`, 'GET');
  },

  async getAdminPatientGlucose(patientId: string) {
    return await request(`/api/admin/patients/${patientId}/glucose`, 'GET');
  },

  async getAdminPatientWeight(patientId: string) {
    return await request(`/api/admin/patients/${patientId}/weight`, 'GET');
  },

  async getAdminPatientReports(patientId: string) {
    return await request(`/api/admin/patients/${patientId}/reports`, 'GET');
  },

  async deleteAdminUser(userId: string) {
    return await request(`/api/admin/users/${userId}`, 'DELETE');
  },

  // Admin subscription management
  async getAdminSubscriptions() {
    return await request('/api/admin/subscriptions', 'GET');
  },

  async adminGrantPremium(userId: string, days: number = 30, plan: 'monthly' | 'yearly' = 'monthly', reason?: string) {
    return await request(`/api/admin/subscriptions/${userId}/grant`, 'POST', { days, plan, reason });
  },

  async adminRevokePremium(userId: string, reason?: string) {
    return await request(`/api/admin/subscriptions/${userId}/revoke`, 'POST', { reason });
  },

  // Subscription
  async getSubscriptionStatus(): Promise<SubscriptionStatus> {
    return await request('/api/subscription/status', 'GET');
  },

  async createRazorpayOrder(plan: 'monthly' | 'yearly') {
    return await request('/api/subscription/create-order', 'POST', { plan });
  },

  async createPayUPayment(plan: 'monthly' | 'yearly') {
    return await request('/api/subscription/payu/create-payment', 'POST', { plan });
  },

  async verifyRazorpayPayment(payload: {
    razorpay_payment_id: string;
    razorpay_subscription_id?: string;
    razorpay_order_id?: string;
    razorpay_signature: string;
    plan: 'monthly' | 'yearly';
  }) {
    const res = await request('/api/subscription/verify-payment', 'POST', payload);
    const user = getCurrentUser();
    if (user) {
      user.tier = res.tier;
      user.subscription_status = 'active';
      user.subscription_plan = res.plan || null;
      user.subscription_current_period_end = res.currentPeriodEnd || null;
      setCurrentUser(user);
    }
    return res;
  },

  async simulateSubscriptionUpgrade(plan: 'monthly' | 'yearly', action: 'upgrade' | 'downgrade' = 'upgrade') {
    const res = await request('/api/subscription/simulate-upgrade', 'POST', { plan, action });
    const user = getCurrentUser();
    if (user) {
      user.tier = res.tier;
      user.subscription_status = res.tier === 'premium' ? 'active' : 'cancelled';
      user.subscription_plan = res.plan || null;
      user.subscription_current_period_end = res.currentPeriodEnd || null;
      setCurrentUser(user);
    }
    return res;
  }
};
