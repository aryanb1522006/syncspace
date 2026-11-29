import { Router } from 'express';
import { z } from 'zod';
import { recommendProjects, recommendTeammates } from '../controllers/recommendationController.js';
import { authenticate, requireRole } from '../middleware/auth.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { validate } from '../middleware/validation.js';

const router = Router();
export const projectRecommendationQuery = z.object({
  limit: z.string().optional(),
  skill: z.string().trim().max(80).optional(),
  domain: z.string().trim().max(80).optional(),
  sort: z.enum(['match', 'deadline']).optional()
});

router.use(authenticate);
router.get('/projects', requireRole('student', 'owner'), validate(projectRecommendationQuery, 'query'), asyncHandler(recommendProjects));
router.get('/teammates/:projectId', requireRole('student', 'owner'), asyncHandler(recommendTeammates));

export default router;
