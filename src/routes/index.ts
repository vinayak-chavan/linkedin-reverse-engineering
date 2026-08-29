import { Router } from 'express';
import { apiKeyAuth } from '../middleware/apiKeyAuth';
import { profileRouter } from './profile.routes';

export const apiRouter = Router();

apiRouter.use(apiKeyAuth);
apiRouter.use(profileRouter);
