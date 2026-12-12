import { api } from './api';

export type PayUPlan = 'monthly' | 'yearly';

export async function redirectToPayUCheckout(plan: PayUPlan): Promise<void> {
  const payuData = await api.createPayUPayment(plan);

  const form = document.createElement('form');
  form.method = 'POST';
  form.action = payuData.actionUrl;

  const fields: Record<string, string> = {
    key: payuData.key,
    txnid: payuData.txnid,
    amount: payuData.amount,
    productinfo: payuData.productinfo,
    firstname: payuData.firstname,
    email: payuData.email,
    phone: payuData.phone,
    surl: payuData.surl,
    furl: payuData.furl,
    hash: payuData.hash,
    udf1: payuData.udf1 || '',
    udf2: payuData.udf2 || '',
    udf3: payuData.udf3 || '',
    udf4: payuData.udf4 || '',
    udf5: payuData.udf5 || ''
  };

  for (const [name, value] of Object.entries(fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    form.appendChild(input);
  }

  document.body.appendChild(form);
  form.submit();
}
