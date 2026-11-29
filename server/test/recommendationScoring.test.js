import test from 'node:test';
import assert from 'node:assert/strict';
import { generateEmbedding, generateEmbeddingWithModel } from '../src/services/embeddingService.js';
import {
  buildStudentProfileText,
  computeCosineScore,
  computeFinalScore,
  computeSkillScore,
  computeRecommendationScore,
  effectiveScoreWeights,
  scoreProjectRecommendation
} from '../src/services/recommendationScoring.js';

test('computeSkillScore reuses the existing required/preferred overlap ratios (0-1)', () => {
  const score = computeSkillScore({ requiredSkillOverlapRatio: 1, preferredSkillOverlapRatio: 0.5 });
  assert.equal(score, 0.7 * 1 + 0.3 * 0.5);
});

test('computeCosineScore normalizes cosine similarity into 0-1 and handles missing embeddings', async () => {
  const embeddingA = await generateEmbedding('React frontend developer');
  const embeddingB = await generateEmbedding('React frontend developer');
  const score = computeCosineScore(embeddingA, embeddingB);
  assert.ok(score > 0.9);
  assert.equal(computeCosineScore(null, embeddingB), 0);
  assert.equal(computeCosineScore(embeddingA, undefined), 0);
});

test('computeFinalScore combines skillScore and cosineScore using default 0.5/0.5 weights', () => {
  const finalScore = computeFinalScore(0.8, 0.4);
  assert.equal(finalScore, 0.5 * 0.8 + 0.5 * 0.4);
});

test('computeFinalScore weights are configurable', () => {
  const skillHeavy = computeFinalScore(1, 0, { skillScoreWeight: 0.9, cosineScoreWeight: 0.1 });
  const cosineHeavy = computeFinalScore(1, 0, { skillScoreWeight: 0.1, cosineScoreWeight: 0.9 });
  assert.ok(skillHeavy > cosineHeavy);
  assert.equal(Math.round(skillHeavy * 100), 90);
});

test('buildStudentProfileText combines bio, interests, and skill names', () => {
  const text = buildStudentProfileText({
    bio: 'Frontend engineer.',
    interests: ['Climate Tech'],
    skills: [{ name: 'React' }, { name: 'TypeScript' }]
  });
  assert.match(text, /Frontend engineer/);
  assert.match(text, /Climate Tech/);
  assert.match(text, /React/);
});

test('computeRecommendationScore produces a full payload with matched/related skills and a 0-100 finalScore', async () => {
  const student = {
    bio: 'Frontend engineer who loves building dashboards.',
    interests: ['Climate Tech'],
    skills: [{ skillId: 1, name: 'React' }, { skillId: 2, name: 'Machine Learning' }]
  };
  const { embedding: studentEmbedding, model: studentEmbeddingModel } = await generateEmbeddingWithModel(buildStudentProfileText(student));
  const { embedding: descriptionEmbedding, model: embeddingModel } = await generateEmbeddingWithModel('A React dashboard for visualizing climate data.');
  const project = {
    skills: [
      { skillId: 1, name: 'React', importance: 'required' },
      { skillId: 3, name: 'Deep Learning', importance: 'preferred' }
    ],
    descriptionEmbedding,
    embeddingModel,
    descriptionSummary: 'A React dashboard for visualizing climate data.'
  };
  const matchBreakdown = { requiredSkillOverlapRatio: 1, preferredSkillOverlapRatio: 0 };

  const result = await computeRecommendationScore({ student, studentEmbedding, studentEmbeddingModel, matchBreakdown, project });

  assert.ok(result.finalScore >= 0 && result.finalScore <= 100);
  assert.ok(result.skillScore >= 0 && result.skillScore <= 100);
  assert.ok(result.cosineScore >= 0 && result.cosineScore <= 100);
  assert.ok(result.matchedSkills.some((skill) => skill.name === 'React'));
  assert.equal(result.summary, 'A React dashboard for visualizing climate data.');
  assert.deepEqual(result.weights, { skillScore: 0.5, cosineScore: 0.5 });
});

test('ranking uses skill overlap when project or student embeddings are unusable', () => {
  const input = {
    studentEmbedding: [1, 0],
    studentEmbeddingModel: 'model-a',
    matchBreakdown: { requiredSkillOverlapRatio: 1 }
  };
  const unavailable = [
    {},
    { descriptionEmbedding: [1, 0] },
    { descriptionEmbedding: [1, 0], embeddingModel: 'model-b' },
    { descriptionEmbedding: [1, 0, 0], embeddingModel: 'model-a' },
    { descriptionEmbedding: [0, 0], embeddingModel: 'model-a' }
  ];
  for (const project of unavailable) {
    const score = scoreProjectRecommendation({ ...input, project });
    assert.equal(score.finalScore, 100);
    assert.equal(score.semanticAvailable, false);
    assert.deepEqual(score.weights, { skillScore: 1, cosineScore: 0 });
  }

  const project = { descriptionEmbedding: [0, 1], embeddingModel: 'model-a' };
  assert.equal(scoreProjectRecommendation({ ...input, project, studentEmbedding: [0, 0] }).finalScore, 100);
  const unrelated = scoreProjectRecommendation({ ...input, project });
  assert.equal(unrelated.semanticAvailable, true);
  assert.equal(unrelated.finalScore, 50);
});

test('recommendation ranking: higher combined score sorts first', () => {
  const projects = [
    { id: 1, recommendation: { finalScore: 40 } },
    { id: 2, recommendation: { finalScore: 90 } },
    { id: 3, recommendation: { finalScore: 65 } }
  ];
  const ranked = [...projects].sort((a, b) => b.recommendation.finalScore - a.recommendation.finalScore);
  assert.deepEqual(ranked.map((project) => project.id), [2, 3, 1]);
});

test('computeCosineScore gives no similarity credit to an empty or unrelated profile', async () => {
  const project = await generateEmbedding('Machine learning pipeline that predicts campus energy usage from sensor data');
  const empty = await generateEmbedding('');
  assert.equal(computeCosineScore(empty, project), 0);
  assert.equal(computeCosineScore([-1, 0], [1, 0]), 0);
  const unrelated = await generateEmbedding('Classical guitar, poetry and theatre stage lighting');
  const related = await generateEmbedding('Machine learning engineer interested in energy prediction from sensor data');
  assert.ok(computeCosineScore(unrelated, project) < 0.2);
  assert.ok(computeCosineScore(related, project) > computeCosineScore(unrelated, project));
});

test('effectiveScoreWeights re-normalizes the configured weights to sum to 1', () => {
  assert.deepEqual(effectiveScoreWeights(), { skillScore: 0.5, cosineScore: 0.5 });
  assert.deepEqual(effectiveScoreWeights({ skillScoreWeight: 3, cosineScoreWeight: 1 }), { skillScore: 0.75, cosineScore: 0.25 });
});
