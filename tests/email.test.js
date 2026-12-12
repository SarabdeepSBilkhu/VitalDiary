const { sendOtpEmail } = require('../services/email');

describe('OTP email template', () => {
  const savedEnv = {};
  const originalFetch = global.fetch;

  beforeEach(() => {
    savedEnv.nodeEnv = process.env.NODE_ENV;
    savedEnv.brevoApiKey = process.env.BREVO_API_KEY;
    savedEnv.publicAppUrl = process.env.PUBLIC_APP_URL;

    process.env.NODE_ENV = 'development';
    process.env.BREVO_API_KEY = 'test-api-key';
    process.env.PUBLIC_APP_URL = 'https://vitaldiary.app';
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ messageId: 'test-message-id' })
    });
  });

  afterEach(() => {
    if (savedEnv.nodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = savedEnv.nodeEnv;

    if (savedEnv.brevoApiKey === undefined) delete process.env.BREVO_API_KEY;
    else process.env.BREVO_API_KEY = savedEnv.brevoApiKey;

    if (savedEnv.publicAppUrl === undefined) delete process.env.PUBLIC_APP_URL;
    else process.env.PUBLIC_APP_URL = savedEnv.publicAppUrl;

    global.fetch = originalFetch;
  });

  it('escapes account email content in the HTML template', async () => {
    await sendOtpEmail('user<test>@example.com', '123456');

    const requestBody = JSON.parse(global.fetch.mock.calls[0][1].body);
    expect(requestBody.htmlContent).toContain('user&lt;test&gt;@example.com');
    expect(requestBody.htmlContent).not.toContain('user<test>@example.com');
    expect(requestBody.htmlContent).toContain('Expires in <strong style="color:#ffffff;">10 minutes</strong>');
    expect(requestBody.textContent).toContain('123456');
  });
});
