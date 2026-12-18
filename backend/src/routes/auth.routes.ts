import { Router } from 'express';
import * as c from '../controllers/auth.controller';
import { authenticate } from '../middleware/auth';
import { loginLimiter, passwordResetLimiter } from '../middleware/limits';

export const authRoutes = Router()
  .post('/login', loginLimiter, c.login)
  .post('/logout', c.logout)
  .post('/forgot-password', passwordResetLimiter, c.forgotPassword)
  .post('/reset-password', passwordResetLimiter, c.resetPassword)
  .get('/me', authenticate, c.profile)
  .patch('/me', authenticate, c.updateProfile)
  .post('/change-password', authenticate, loginLimiter, c.changePassword);
