import { Router } from 'express';
import { getProfileHandler } from '../controllers/profile.controller';

export const profileRouter = Router();

// GET only: this is a read-only lookup, so it gets the idempotent,
// cache/CDN-friendly HTTP method rather than a POST.
profileRouter.get('/profile', getProfileHandler);
