const request = require('supertest');
const app = require('../../server');
const {
  getRecentMessages,
  getMaxResponseTokens,
  normalizeHealthDataCategories,
  buildHealthContext,
  COMPACT_SYSTEM_PROMPT
} = require('../../routes/ai');

describe('VitalDiary AI Optimization', () => {
  describe('AI response token limits', () => {
    it('provides room for complete responses while safely bounding configuration', () => {
      const originalMaxTokens = process.env.GROQ_MAX_TOKENS;
      try {
        delete process.env.GROQ_MAX_TOKENS;
        expect(getMaxResponseTokens(false)).toBe(1600);
        expect(getMaxResponseTokens(true)).toBe(2400);

        process.env.GROQ_MAX_TOKENS = '500';
        expect(getMaxResponseTokens(false)).toBe(1200);
        process.env.GROQ_MAX_TOKENS = '2800';
        expect(getMaxResponseTokens(false)).toBe(2800);
        process.env.GROQ_MAX_TOKENS = '9000';
        expect(getMaxResponseTokens(true)).toBe(4096);
      } finally {
        if (originalMaxTokens === undefined) delete process.env.GROQ_MAX_TOKENS;
        else process.env.GROQ_MAX_TOKENS = originalMaxTokens;
      }
    });
  });

  describe('Explicit health data selection', () => {
    it('accepts only supported categories and defaults to no categories', () => {
      expect(normalizeHealthDataCategories([])).toEqual([]);
      expect(normalizeHealthDataCategories(['glucose', 'reports'])).toEqual(['glucose', 'reports']);
      expect(normalizeHealthDataCategories(['glucose', 'glucose'])).toEqual(['glucose']);
      expect(normalizeHealthDataCategories(['summary'])).toBeNull();
      expect(normalizeHealthDataCategories('glucose')).toBeNull();
    });
  });

  describe('Conversation History Limiting (Step 6)', () => {
    it('should limit messages to the last 6 and preserve roles and contents', () => {
      const rawMessages = [
        { role: 'user', content: 'Message 1' },
        { role: 'assistant', content: 'Reply 1' },
        { role: 'user', content: 'Message 2' },
        { role: 'assistant', content: 'Reply 2' },
        { role: 'user', content: 'Message 3' },
        { role: 'assistant', content: 'Reply 3' },
        { role: 'user', content: 'Message 4' }
      ];

      const limited = getRecentMessages(rawMessages, 6);
      expect(limited).toHaveLength(6);
      expect(limited[0].content).toEqual('Reply 1');
      expect(limited[5].content).toEqual('Message 4');
    });

    it('should filter out invalid messages', () => {
      const dirty = [
        null,
        { role: 'unknown', content: 'bad' },
        { role: 'user', content: '  Clean message  ' }
      ];
      const cleaned = getRecentMessages(dirty);
      expect(cleaned).toHaveLength(1);
      expect(cleaned[0]).toEqual({ role: 'user', content: 'Clean message' });
    });
  });

  describe('Dynamic Context Building (Step 4)', () => {
    it('should format blood pressure context with dates, statistics, and alerts', () => {
      const mockData = {
        vitalsStats: {
          n: 14,
          avg_sys: 128,
          avg_dia: 82,
          min_sys: 110,
          max_sys: 145,
          avg_hr: 72,
          avg_spo2: 98
        },
        recentVitals: [
          { timestamp: '2026-10-08T10:00:00Z', systolic: 125, diastolic: 80, hr: 70 },
          { timestamp: '2026-10-05T10:00:00Z', systolic: 130, diastolic: 85, hr: 74 }
        ],
        bpAlerts: ['Elevated blood pressure trend (Stage 1 Hypertension)']
      };

      const context = buildHealthContext(['bp'], mockData);
      expect(context).toContain('[Blood Pressure & Vitals]');
      expect(context).toContain('Avg 128/82 mmHg');
      expect(context).toContain('2026-10-08: 125/80 mmHg (HR 70 bpm)');
      expect(context).toContain('Elevated blood pressure trend');
    });

    it('should format medications context cleanly', () => {
      const mockData = {
        medications: [
          { name: 'Metformin', time_of_day: 'morning, night', instructions: 'with food' },
          { name: 'Lisinopril', time_of_day: 'morning', instructions: null }
        ]
      };

      const context = buildHealthContext(['medications'], mockData);
      expect(context).toContain('[Medications]');
      expect(context).toContain('Metformin (morning, night - with food)');
      expect(context).toContain('Lisinopril (morning)');
    });

    it('should return empty string for general category questions', () => {
      const context = buildHealthContext(['general'], {});
      expect(context).toEqual('');
    });
  });

  describe('Compact System Prompt (Step 2)', () => {
    it('should contain concise instructions under 200 words and safety guidance', () => {
      expect(COMPACT_SYSTEM_PROMPT).toContain('You are VitalDiary AI, a concise personal health assistant.');
      expect(COMPACT_SYSTEM_PROMPT).toContain('Never invent health readings');
      expect(COMPACT_SYSTEM_PROMPT).toContain('under 100 words');
      const wordCount = COMPACT_SYSTEM_PROMPT.split(/\s+/).length;
      expect(wordCount).toBeLessThan(150);
    });
  });

  describe('AI Route /api/ai/chat integration', () => {
    let token;
    const testUser = {
      email: `ai-${Date.now()}@example.com`,
      password: 'password123'
    };

    beforeEach(async () => {
      const res = await request(app).post('/api/auth/register').send({
        email: `ai-${Date.now()}-${Math.random().toString(36).substring(7)}@example.com`,
        password: 'password123'
      });
      token = res.body.token;
    });

    it('should return 401 if unauthenticated', async () => {
      const res = await request(app)
        .post('/api/ai/chat')
        .send({ messages: [{ role: 'user', content: 'Hello' }] });
      expect(res.statusCode).toBe(401);
    });

    it('should return 400 if messages is empty or not an array', async () => {
      process.env.GROQ_API_KEY = 'test-key';
      const res = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({ messages: [] });
            expect(res.statusCode).toBe(400);
    });

    it('should not send health records when the user selects no categories', async () => {
      const originalFetch = global.fetch;
      const originalApiKey = process.env.GROQ_API_KEY;
      let interceptedPayload;
      process.env.GROQ_API_KEY = 'test-mock-key';
      global.fetch = jest.fn(async (_url, options) => {
        interceptedPayload = JSON.parse(options.body);
        return {
          ok: true,
          status: 200,
          json: async () => ({
            choices: [{ message: { role: 'assistant', content: 'I can answer without personal records.' } }],
            usage: { prompt_tokens: 10, completion_tokens: 8, total_tokens: 18 }
          })
        };
      });

      try {
        const res = await request(app)
          .post('/api/ai/chat')
          .set('Authorization', `Bearer ${token}`)
          .send({ messages: [{ role: 'user', content: 'Review my glucose readings.' }] });

        expect(res.statusCode).toBe(200);
        expect(interceptedPayload.messages[0].content).not.toContain('SUPPLIED HEALTH CONTEXT');
        expect(interceptedPayload.messages[0].content).not.toContain('[Blood Glucose]');
      } finally {
        global.fetch = originalFetch;
        if (originalApiKey === undefined) delete process.env.GROQ_API_KEY;
        else process.env.GROQ_API_KEY = originalApiKey;
      }
    });

    it('should process request and call Groq with optimized payload and log tokens', async () => {
      process.env.GROQ_API_KEY = 'test-mock-key';

      // Mock global fetch for Groq API
      const originalFetch = global.fetch;
      let interceptedPayload = null;

      global.fetch = jest.fn(async (url, options) => {
        if (url.includes('api.groq.com')) {
          interceptedPayload = JSON.parse(options.body);
          return {
            ok: true,
            status: 200,
            json: async () => ({
              id: 'chatcmpl-test',
              choices: [
                {
                  message: {
                    role: 'assistant',
                    content: 'Your average blood pressure is 120/80 mmHg across all readings.'
                  }
                }
              ],
              usage: {
                prompt_tokens: 350,
                completion_tokens: 35,
                total_tokens: 385
              }
            })
          };
        }
        return originalFetch(url, options);
      });

      const infoSpy = jest.spyOn(console, 'info').mockImplementation(() => {});

      const res = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({
          healthDataCategories: ['glucose'],
          messages: [
            { role: 'user', content: 'What is my average glucose?' }
          ]
        });

      global.fetch = originalFetch;

      expect(res.statusCode).toBe(200);
      expect(res.body.reply.content).toContain('120/80');

      // Verify payload parameters
      expect(interceptedPayload.model).toEqual('openai/gpt-oss-120b');
      expect(interceptedPayload.max_tokens).toEqual(getMaxResponseTokens(false));
      expect(interceptedPayload.temperature).toEqual(0.3);
      expect(interceptedPayload.messages[0].content).toContain('[Blood Glucose]');
      expect(interceptedPayload.messages[0].content).not.toContain('[Blood Pressure & Vitals]');

      // Verify token usage logging
      expect(infoSpy).toHaveBeenCalledWith(
        'VitalDiary AI token usage',
        expect.objectContaining({
          inputTokens: 350,
          outputTokens: 35,
          totalTokens: 385
        })
      );

      infoSpy.mockRestore();
    });

    it('should save conversations privately and allow the owner to reopen and delete them', async () => {
      const originalFetch = global.fetch;
      const originalApiKey = process.env.GROQ_API_KEY;
      process.env.GROQ_API_KEY = 'test-mock-key';
      global.fetch = jest.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          choices: [{ message: { role: 'assistant', content: 'Your latest reading is recorded.' } }],
          usage: { prompt_tokens: 10, completion_tokens: 8, total_tokens: 18 }
        })
      }));

      try {
        const chatRes = await request(app)
          .post('/api/ai/chat')
          .set('Authorization', `Bearer ${token}`)
          .send({
            messages: [
              { role: 'assistant', content: 'Welcome.' },
              { role: 'user', content: 'Review my blood pressure.' }
            ]
          });

        expect(chatRes.statusCode).toBe(200);
        expect(chatRes.body.conversation.title).toBe('Review my blood pressure.');
        expect(chatRes.body.conversation.id).toBeTruthy();

        const followupRes = await request(app)
          .post('/api/ai/chat')
          .set('Authorization', `Bearer ${token}`)
          .send({
            conversationId: chatRes.body.conversation.id,
            messages: [
              { role: 'assistant', content: 'Welcome.' },
              { role: 'user', content: 'Review my blood pressure.' },
              { role: 'assistant', content: 'Your latest reading is recorded.' },
              { role: 'user', content: 'Can you explain that?' }
            ]
          });
        expect(followupRes.statusCode).toBe(200);
        expect(followupRes.body.conversation.id).toBe(chatRes.body.conversation.id);

        const ownerHistory = await request(app)
          .get('/api/ai/conversations')
          .set('Authorization', `Bearer ${token}`);
        expect(ownerHistory.statusCode).toBe(200);
        expect(ownerHistory.body).toHaveLength(1);
        expect(ownerHistory.body[0].id).toBe(chatRes.body.conversation.id);

        const conversation = await request(app)
          .get(`/api/ai/conversations/${chatRes.body.conversation.id}`)
          .set('Authorization', `Bearer ${token}`);
        expect(conversation.statusCode).toBe(200);
        expect(conversation.body.messages.map(message => message.content)).toEqual([
          'Welcome.',
          'Review my blood pressure.',
          'Your latest reading is recorded.',
          'Can you explain that?',
          'Your latest reading is recorded.'
        ]);

        const otherUser = await request(app)
          .post('/api/auth/register')
          .send({ email: `ai-other-${Date.now()}@example.com`, password: 'password123' });
        const privateConversation = await request(app)
          .get(`/api/ai/conversations/${chatRes.body.conversation.id}`)
          .set('Authorization', `Bearer ${otherUser.body.token}`);
        expect(privateConversation.statusCode).toBe(404);

        const privateDelete = await request(app)
          .delete(`/api/ai/conversations/${chatRes.body.conversation.id}`)
          .set('Authorization', `Bearer ${otherUser.body.token}`);
        expect(privateDelete.statusCode).toBe(404);

        const deleted = await request(app)
          .delete(`/api/ai/conversations/${chatRes.body.conversation.id}`)
          .set('Authorization', `Bearer ${token}`);
        expect(deleted.statusCode).toBe(200);

        const emptyHistory = await request(app)
          .get('/api/ai/conversations')
          .set('Authorization', `Bearer ${token}`);
        expect(emptyHistory.body).toHaveLength(0);
      } finally {
        global.fetch = originalFetch;
        if (originalApiKey === undefined) delete process.env.GROQ_API_KEY;
        else process.env.GROQ_API_KEY = originalApiKey;
      }
    });

    it('should return 429 when Groq rate limit is reached', async () => {
      process.env.GROQ_API_KEY = 'test-mock-key';

      const originalFetch = global.fetch;
      global.fetch = jest.fn(async (url) => {
        if (url.includes('api.groq.com')) {
          return {
            ok: false,
            status: 429,
            json: async () => ({
              error: { message: 'Rate limit reached', type: 'tokens' }
            })
          };
        }
      });

      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});

      const res = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({
          messages: [{ role: 'user', content: 'What is a normal resting heart rate?' }]
        });

      global.fetch = originalFetch;
      warnSpy.mockRestore();

      expect(res.statusCode).toBe(429);
      expect(res.body.error).toContain('rate limit');
    });

    it('should return 502 without retrying on Groq 401 authentication failure', async () => {
      process.env.GROQ_API_KEY = 'invalid-key';

      const originalFetch = global.fetch;
      let callCount = 0;
      global.fetch = jest.fn(async (url) => {
        if (url.includes('api.groq.com')) {
          callCount++;
          return {
            ok: false,
            status: 401,
            json: async () => ({
              error: { message: 'Invalid API Key', type: 'invalid_request_error' }
            })
          };
        }
      });

      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});

      const res = await request(app)
        .post('/api/ai/chat')
        .set('Authorization', `Bearer ${token}`)
        .send({
          messages: [{ role: 'user', content: 'Hello' }]
        });

      global.fetch = originalFetch;
      errorSpy.mockRestore();

      expect(res.statusCode).toBe(502);
      expect(callCount).toBe(1); // Do not retry 401
      expect(res.body.error).toContain('authentication failed');
    });
  });
});
