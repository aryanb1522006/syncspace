import { getStudentRecommendationContext, getTeammateRecommendationContext } from '../models/recommendationModel.js';
import { computeMatchScore, computeSkillGap, isEligible, rankTeammates } from '../services/matchingEngine.js';
import { generateEmbeddingWithModel } from '../services/embeddingService.js';
import { buildStudentProfileText, explainProjectRecommendation, scoreProjectRecommendation } from '../services/recommendationScoring.js';
import { findSimilarProjectsFor } from '../services/similarProjectsService.js';
import { AppError } from '../utils/AppError.js';

const requestedLimit = (value) => Math.min(Math.max(Number(value) || 6, 1), 20);

export async function recommendProjects(req, res) {
  const { limit, skill = '', domain = '', sort = 'match' } = req.validatedQuery;
  const context = await getStudentRecommendationContext(req.user.id, req.user.collegeId);
  if (!context) throw new AppError(404, 'Student profile not found');

  const eligibleProjects = context.projects.filter(
    (project) => isEligible(context.student, project)
  );
  const domains = [...new Set(eligibleProjects.map((project) => project.domain))]
    .sort((a, b) => a.localeCompare(b));
  const searchSkill = skill.toLowerCase();
  const searchDomain = domain.toLowerCase();
  const candidates = eligibleProjects.filter((project) =>
    (!searchDomain || project.domain.toLowerCase() === searchDomain)
    && (!searchSkill || project.skills.some(({ name, category }) =>
      `${name} ${category ?? ''}`.toLowerCase().includes(searchSkill)
    ))
  );
  if (!candidates.length) return res.json({ recommendations: [], domains });

  // Existing behaviour preserved: computeMatchScore is unchanged, so
  // `match` on each recommendation keeps its original shape/meaning.
  const withExistingMatch = candidates.map((project) => ({
    ...project,
    match: computeMatchScore(
      context.student.skills,
      project.skills,
      context.student.interests,
      project.domain,
      context.student.availabilityHoursPerWeek,
      project.commitmentHoursPerWeek
    )
  }));

  // New: combined skill-overlap + semantic-cosine-similarity score.
  // The student's profile embedding is generated once per request (not
  // persisted, since bio/skills change more often than we'd want to
  // manage cache invalidation for); project description embeddings are
  // read from persisted storage, never regenerated here.
  const studentProfileText = buildStudentProfileText(context.student);
  const { embedding: studentEmbedding, model: studentEmbeddingModel } = await generateEmbeddingWithModel(studentProfileText);

  const ranked = withExistingMatch
    .map((project) => ({
      ...project,
      score: scoreProjectRecommendation({
        studentEmbedding,
        studentEmbeddingModel,
        matchBreakdown: project.match.breakdown,
        project
      })
    }))
    .sort((a, b) =>
      (sort === 'deadline' ? new Date(a.deadline) - new Date(b.deadline) : 0)
      || b.score.finalScore - a.score.finalScore || b.match.score - a.match.score
    );

  const recommendations = await Promise.all(ranked.slice(0, requestedLimit(limit)).map(async (project) => {
    const { descriptionEmbedding: _embedding, score, ...details } = project;
    const recommendation = await explainProjectRecommendation({ student: context.student, project, score });
    return { ...details, recommendation, similarProjects: findSimilarProjectsFor(project, eligibleProjects) };
  }));

  res.json({ recommendations, domains });
}

export async function recommendTeammates(req, res) {
  const projectId = Number(req.params.projectId);
  const context = await getTeammateRecommendationContext(projectId, req.user.collegeId);
  if (!context) throw new AppError(404, 'Project not found');
  if (Number(context.project.owner_id) !== req.user.id) throw new AppError(403, 'Only the project owner can view teammate recommendations');

  const skillGap = computeSkillGap(context.project.skills, context.currentTeamSkills);
  const candidates = rankTeammates(
    context.candidates.filter((candidate) => !candidate.hasApplication && !candidate.isMember),
    skillGap
  )
    .slice(0, requestedLimit(req.query.limit))
    .map((candidate) => ({ ...candidate, coverageScore: Math.round(candidate.coverageScore * 100) }));

  res.json({ projectId, skillGap, candidates });
}
