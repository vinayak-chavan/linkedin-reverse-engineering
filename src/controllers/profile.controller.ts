import { NextFunction, Request, Response } from 'express';
import { z } from 'zod';
import { getProfileByUrl } from '../services/profileService';
import { InvalidProfileUrlError } from '../utils/errors';

const querySchema = z.object({
  url: z.string().min(1, 'Query parameter "url" is required.'),
});

export async function getProfileHandler(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { url } = querySchema.parse(req.query);

    const { profile, cacheHit } = await getProfileByUrl(url);

    res.setHeader('X-Cache', cacheHit ? 'HIT' : 'MISS');
    res.status(200).json({ data: profile });
  } catch (error) {
    if (error instanceof z.ZodError) {
      next(new InvalidProfileUrlError('Provide a LinkedIn profile URL via ?url=<...>.'));
      return;
    }
    next(error);
  }
}
