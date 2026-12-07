const request = require('supertest');
const app = require('../../server');

describe('Auth Routes', () => {
  const testUser = {
    email: 'test@example.com',
    password: 'password123'
  };

  describe('POST /api/auth/register', () => {
    it('should register a new user successfully', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send(testUser);
      
      expect(res.statusCode).toEqual(201);
      expect(res.body).toHaveProperty('token');
      expect(res.body.user).toHaveProperty('id');
      expect(res.body.user.email).toEqual(testUser.email);
    });

    it('should fail if email already exists', async () => {
      // Register first
      await request(app).post('/api/auth/register').send(testUser);
      
      // Try again
      const res = await request(app)
        .post('/api/auth/register')
        .send(testUser);
      
      expect(res.statusCode).toEqual(400);
      expect(res.body).toHaveProperty('error');
    });

    it('should fail if email or password is missing', async () => {
      const res = await request(app)
        .post('/api/auth/register')
        .send({ email: 'onlyemail@example.com' });
      
      expect(res.statusCode).toEqual(400);
    });
  });

  describe('POST /api/auth/login', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send(testUser);
    });

    it('should login successfully with valid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send(testUser);
      
      expect(res.statusCode).toEqual(200);
      expect(res.body).toHaveProperty('token');
      expect(res.body.user.email).toEqual(testUser.email);
    });

    it('should fail with invalid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: testUser.email, password: 'wrongpassword' });
      
      expect(res.statusCode).toEqual(400);
    });
  });

  describe('GET /api/auth/me', () => {
    let token;

    beforeEach(async () => {
      const res = await request(app).post('/api/auth/register').send(testUser);
      token = res.body.token;
    });

    it('should return user info with valid token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${token}`);
      
      expect(res.statusCode).toEqual(200);
      expect(res.body).toHaveProperty('email', testUser.email);
    });

    it('should fail with no token', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.statusCode).toEqual(401);
    });
  });

  describe('OTP Login Flow (/api/auth/login-otp/*)', () => {
    beforeEach(async () => {
      await request(app).post('/api/auth/register').send(testUser);
    });

    it('should request OTP and verify successfully', async () => {
      const reqRes = await request(app)
        .post('/api/auth/login-otp/request')
        .send(testUser);

      expect(reqRes.statusCode).toEqual(200);
      expect(reqRes.body.otpRequired).toBe(true);
      expect(reqRes.body.devOtp).toMatch(/^\d{6}$/);

      const verifyRes = await request(app)
        .post('/api/auth/login-otp/verify')
        .send({ email: testUser.email, otp: reqRes.body.devOtp });

      expect(verifyRes.statusCode).toEqual(200);
      expect(verifyRes.body).toHaveProperty('token');
      expect(verifyRes.body.user.email).toEqual(testUser.email);
    });

    it('should reject an incorrect OTP', async () => {
      await request(app)
        .post('/api/auth/login-otp/request')
        .send(testUser);

      const verifyRes = await request(app)
        .post('/api/auth/login-otp/verify')
        .send({ email: testUser.email, otp: '000000' });

      expect(verifyRes.statusCode).toEqual(400);
      expect(verifyRes.body).toHaveProperty('error');
    });

    it('should enforce resend cooldown to prevent OTP spam', async () => {
      const first = await request(app)
        .post('/api/auth/login-otp/request')
        .send(testUser);
      expect(first.statusCode).toEqual(200);
      expect(first.body.resendCooldownSeconds).toEqual(60);

      const second = await request(app)
        .post('/api/auth/login-otp/request')
        .send(testUser);
      expect(second.statusCode).toEqual(429);
      expect(second.body.retryAfterSeconds).toBeGreaterThan(0);
    });
  });

  describe('Google OAuth (/api/auth/google*)', () => {
    it('should return google config status', async () => {
      const res = await request(app).get('/api/auth/google-config');
      expect(res.statusCode).toEqual(200);
      expect(res.body).toHaveProperty('enabled');
    });

    it('should fail with 400 when credential is missing', async () => {
      const res = await request(app).post('/api/auth/google').send({});
      expect(res.statusCode).toEqual(400);
    });
  });
});
