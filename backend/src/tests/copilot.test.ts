import { describe, expect, test, beforeAll, afterAll, beforeEach } from 'bun:test';
import request from 'supertest';
import type { Express } from 'express';
import { createApp } from '../app.js';
import type { DbPool } from '../db/pool.js';
import { createTestPool, testConfig } from './helpers.js';
import { estimateCostUsd, estimateTokensFromText, FALLBACK_PRICING } from '../services/copilotCost.js';
import { extractJsonObject, formatZodIssues, studyDesignSchema } from '../services/studyDesignSchema.js';
import { verifyCitedReferences } from '../services/literatureService.js';
import { extractLiteratureQuery, recordMatchesQuery } from '../services/literatureQuery.js';
import { normaliseStudyDesign } from '../services/studyNormalize.js';
import { resetPpqModelsCache } from '../services/ppqClient.js';
import { resetRateLimitBuckets } from '../middleware/rateLimit.js';

const validStudy = {
  researchTitle: 'Educational pH comparison in E. coli',
  researchQuestion: 'Does modelled pH shift change viability in the educational engine?',
  scientificRationale: 'The Virtual Lab engine includes pH as an environmental stress input.',
  primaryHypothesis: 'A modelled pH shift will change simulated viability relative to control.',
  secondaryHypotheses: ['Stress index will also change in the educational model.'],
  supportingEvidence: [
    {
      statement: 'NCBI Gene records can identify a queried symbol when retrieval succeeds.',
      evidenceLabel: 'insufficient',
      referenceIdentifiers: [],
    },
  ],
  references: [
    {
      source: 'PubMed',
      title: 'Invented paper',
      identifier: '99999999',
      url: 'https://pubmed.ncbi.nlm.nih.gov/99999999/',
      evidenceLabel: 'established',
    },
  ],
  genesAndPathways: [{ name: 'none', role: 'environmental study', relation: 'unknown' }],
  independentVariables: [{ name: 'pH', unit: 'pH', plannedValues: '5.5 vs 7.0' }],
  dependentVariables: [{ name: 'viability', unit: '%' }],
  controlledVariables: [{ name: 'temperature', unit: '°C', value: '37' }],
  experimentalGroups: ['pH 5.5'],
  controlGroups: ['pH 7.0'],
  sampleSize: { proposed: '1 paired educational run', justification: 'Deterministic engine comparison.' },
  simulationParameters: [
    { name: 'durationHours', value: '6', unit: 'h', supportedByEngine: true },
    { name: 'CRISPR efficiency', value: 'n/a', unit: 'n/a', supportedByEngine: false },
  ],
  expectedOutcomes: ['Simulated viability differs if pH stress is applied.'],
  successCriteria: ['Engine completes both groups.'],
  failureCriteria: ['Organism is not simulation-ready.'],
  confoundingFactors: ['Educational model simplifications'],
  limitationsAndUncertainty: ['Not a wet-lab result'],
  statisticalAnalysis: 'Descriptive comparison of engine outputs; no clinical inference.',
  confidenceAssessment: { overall: 'hypothetical', rationale: 'Educational model only.' },
  causalVsAssociationNotes: ['No genetic association is claimed.'],
  interventionCautions: ['No gene deletion is proposed.'],
  simulationPlan: {
    engine: 'virtual-lab',
    organismId: 'ORG-ECOLI',
    durationHours: 6,
    seed: 42,
    variabilityEnabled: false,
    experimentalEnvironment: {
      temperature: 37,
      ph: 5.5,
      oxygen: 21,
      carbonDioxide: 5,
      humidity: 80,
      pressure: 101.3,
      salinity: 0,
      nutrientAvailability: 75,
      radiationExposure: 0,
      incubationTime: 0,
    },
    controlEnvironment: {
      temperature: 37,
      ph: 7,
      oxygen: 21,
      carbonDioxide: 5,
      humidity: 80,
      pressure: 101.3,
      salinity: 0,
      nutrientAvailability: 75,
      radiationExposure: 0,
      incubationTime: 0,
    },
    foundry: null,
    unsupportedParameters: ['CRISPR efficiency'],
    notes: 'Educational Virtual Lab comparison.',
  },
  integrityStatement: 'In silico educational modelling only.',
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('copilot cost helpers', () => {
  test('estimates tokens and cost from public fallback prices', () => {
    expect(estimateTokensFromText('abcd')).toBe(1);
    const cost = estimateCostUsd(FALLBACK_PRICING['openai/gpt-6.2-sol'], 1_000_000, 1_000_000);
    expect(cost).toBeCloseTo(12.66, 5);
  });
});

describe('study schema and citation verification', () => {
  test('accepts a complete study design and extracts fenced JSON', () => {
    expect(studyDesignSchema.parse(validStudy).researchTitle).toContain('E. coli');
    const extracted = extractJsonObject('```json\n{"ok":true}\n```');
    expect(extracted).toEqual({ ok: true });
  });

  test('normalises numeric strings without inventing missing simulation parameters', () => {
    const normalised = normaliseStudyDesign({
      ...validStudy,
      simulationPlan: {
        ...validStudy.simulationPlan,
        durationHours: '6',
        variabilityEnabled: 'false',
        experimentalEnvironment: {
          ...validStudy.simulationPlan.experimentalEnvironment,
          ph: '5.5',
        },
      },
    }) as typeof validStudy;
    expect(studyDesignSchema.parse(normalised).simulationPlan.durationHours).toBe(6);
    const incomplete = normaliseStudyDesign({
      researchTitle: 'Incomplete',
      simulationPlan: { engine: 'virtual-lab' },
    }) as { simulationPlan: { durationHours?: unknown; organismId?: unknown } };
    expect(incomplete.simulationPlan.durationHours).toBeUndefined();
    expect(incomplete.simulationPlan.organismId).toBeUndefined();
  });

  test('formats sanitised schema field errors', () => {
    const parsed = studyDesignSchema.safeParse({ researchTitle: 'Only a title' });
    expect(parsed.success).toBe(false);
    if (parsed.success) return;
    const fields = formatZodIssues(parsed.error);
    expect(fields.some((item) => item.startsWith('researchQuestion'))).toBe(true);
    expect(fields.join(' ')).not.toContain('PPQ');
  });

  test('rejects invented citations that were not retrieved', () => {
    const result = verifyCitedReferences(
      [{ identifier: '99999999', title: 'Invented paper' }],
      [
        {
          source: 'PubMed',
          title: 'Real retrieved title',
          identifier: '2475911',
          url: 'https://pubmed.ncbi.nlm.nih.gov/2475911/',
          summary: 'retrieved',
          retrievedOn: '2027-01-01',
          evidenceLabel: 'established',
        },
      ],
    );
    expect(result.verified).toHaveLength(0);
    expect(result.rejected).toHaveLength(1);
  });
});

describe('literature query extraction', () => {
  test('extracts genes and diseases and filters irrelevant records', () => {
    const plan = extractLiteratureQuery('Investigate TP53 in lung cancer educational models');
    expect(plan.genes).toContain('TP53');
    expect(plan.diseases).toContain('lung cancer');
    expect(recordMatchesQuery({ title: 'TP53 mutations in lung cancer', summary: '' }, plan)).toBe(true);
    expect(recordMatchesQuery({ title: 'Unrelated plant photosynthesis review', summary: '' }, plan)).toBe(false);
  });
});

describe('Genesis Research Copilot API', () => {
  let pool: DbPool;
  let app: Express;
  const config = testConfig();
  let lastAuthHeader = '';
  let completionCalls = 0;
  let completionContent: unknown = validStudy;
  let lastResponseFormat: unknown;

  const fetchImpl: typeof fetch = async (input, init) => {
    const url = String(input);
    const headers = new Headers(init?.headers);
    lastAuthHeader = headers.get('Authorization') ?? '';
    if (url.endsWith('/models')) {
      return jsonResponse({
        data: [
          {
            id: 'openai/gpt-6.2-sol',
            supported_parameters: ['response_format', 'structured_outputs'],
            pricing: { input_per_1M_tokens: 2.11, output_per_1M_tokens: 10.55 },
          },
          {
            id: 'openai/gpt-6-luna',
            supported_parameters: ['response_format', 'structured_outputs'],
            pricing: { input_per_1M_tokens: 0.1055, output_per_1M_tokens: 0.5275 },
          },
        ],
      });
    }
    if (url.endsWith('/chat/completions')) {
      completionCalls += 1;
      const payload = JSON.parse(String(init?.body ?? '{}')) as { model?: string; response_format?: unknown };
      lastResponseFormat = payload.response_format;
      return jsonResponse({
        model: payload.model,
        choices: [{ message: { content: JSON.stringify(completionContent) } }],
        usage: { prompt_tokens: 100, completion_tokens: 200, cost: 0.0123 },
      });
    }
    return jsonResponse({}, 404);
  };

  beforeAll(async () => {
    pool = await createTestPool();
    app = createApp({
      pool,
      config,
      copilot: {
        fetchImpl,
        retrieveEvidence: async () => [
          {
            source: 'PubMed',
            title: 'Real retrieved title',
            identifier: '2475911',
            url: 'https://pubmed.ncbi.nlm.nih.gov/2475911/',
            summary: 'retrieved',
            retrievedOn: '2027-01-01',
            evidenceLabel: 'established',
          },
        ],
      },
    });
  });

  afterAll(async () => {
    await pool.end();
  });

  beforeEach(() => {
    resetRateLimitBuckets();
    resetPpqModelsCache();
    lastAuthHeader = '';
    completionCalls = 0;
    completionContent = validStudy;
    lastResponseFormat = undefined;
  });

  async function signIn(email: string) {
    const agent = request.agent(app);
    const password = 'copilot-test-password';
    const register = await agent.post('/api/auth/register').send({ email, password, displayName: email });
    expect(register.status).toBe(201);
    return agent;
  }

  test('status never returns the API key', async () => {
    const res = await request(app).get('/api/copilot/status');
    expect(res.status).toBe(200);
    expect(res.body.configured).toBe(true);
    expect(JSON.stringify(res.body)).not.toContain(config.ppqApiKey);
    expect(JSON.stringify(res.body)).not.toContain('test-ppq-key');
  });

  test('unauthenticated generate is rejected', async () => {
    const res = await request(app).post('/api/copilot/generate').send({
      purpose: 'study-design',
      objective: 'Compare pH effects',
    });
    expect(res.status).toBe(401);
  });

  test('unauthorised signed-in users cannot spend credits', async () => {
    const agent = await signIn(`public-${Date.now()}@example.com`);
    const res = await agent.post('/api/copilot/generate').send({
      purpose: 'study-design',
      objective: 'Compare pH effects in an educational model',
    });
    expect(res.status).toBe(403);
  });

  test('authorised study design validates JSON, strips invented citations, and keeps the key server-side', async () => {
    const agent = await signIn('researcher@example.com');
    const estimate = await agent.post('/api/copilot/estimate').send({
      purpose: 'study-design',
      text: 'Compare pH effects in an educational model',
    });
    expect(estimate.status).toBe(200);
    expect(estimate.body.estimatedUsd).toBeGreaterThan(0);
    expect(estimate.body.model).toBe('openai/gpt-6.2-sol');

    const res = await agent.post('/api/copilot/generate').send({
      purpose: 'study-design',
      objective: 'Compare pH effects in an educational model',
      researchArea: 'virtual-lab',
      approveExpensive: true,
    });
    expect(res.status).toBe(200);
    expect(res.body.study.references).toEqual([]);
    expect(res.body.study.limitationsAndUncertainty.join(' ')).toContain('Rejected unverified citation');
    expect(res.body.actualUsd).toBe(0.0123);
    expect(lastAuthHeader).toBe(`Bearer ${config.ppqApiKey}`);
    expect(JSON.stringify(res.body)).not.toContain(config.ppqApiKey);
    expect(JSON.stringify(lastResponseFormat)).toContain('json_schema');
    expect(completionCalls).toBe(1);
  });

  test('invalid PPQ study responses return field-level errors and keep billed usage', async () => {
    completionContent = { researchTitle: 'Incomplete study only' };
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({
      email: 'researcher@example.com',
      password: 'copilot-test-password',
    });
    const res = await agent.post('/api/copilot/generate').send({
      purpose: 'study-design',
      objective: 'Incomplete schema regression objective for educational modelling',
      approveExpensive: true,
      forceDuplicate: true,
    });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('STUDY_SCHEMA_INVALID');
    expect(res.body.error.message).toContain('researchQuestion');
    expect(completionCalls).toBe(1);

    const usage = await pool.query<{ actual_usd: string | number; prompt_tokens: number; status: string }>(
      `SELECT actual_usd, prompt_tokens, status FROM copilot_usage
       WHERE error_code = 'STUDY_SCHEMA_INVALID'
       ORDER BY created_at DESC LIMIT 1`,
    );
    expect(usage.rows[0]?.status).toBe('failed');
    expect(Number(usage.rows[0]?.actual_usd)).toBeCloseTo(0.0123, 6);
    expect(Number(usage.rows[0]?.prompt_tokens)).toBe(100);

    const status = await agent.get('/api/copilot/status');
    expect(status.body.spend.dailySpentUsd).toBeGreaterThanOrEqual(0.0123);
  });

  test('normalisable incomplete types can succeed without inventing scientific fields', async () => {
    completionContent = {
      ...validStudy,
      simulationPlan: {
        ...validStudy.simulationPlan,
        durationHours: '6',
        variabilityEnabled: 'false',
      },
    };
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({
      email: 'researcher@example.com',
      password: 'copilot-test-password',
    });
    const res = await agent.post('/api/copilot/generate').send({
      purpose: 'study-design',
      objective: 'Numeric string normalisation objective for educational pH modelling',
      approveExpensive: true,
      forceDuplicate: true,
    });
    expect(res.status).toBe(200);
    expect(res.body.study.simulationPlan.durationHours).toBe(6);
    expect(completionCalls).toBe(1);
  });

  test('duplicate requests are rejected', async () => {
    const agent = await signIn('admin@example.com');
    const payload = {
      purpose: 'study-design',
      objective: 'Duplicate protection objective for educational pH modelling',
      approveExpensive: true,
      forceDuplicate: false,
    };
    const first = await agent.post('/api/copilot/generate').send(payload);
    expect(first.status).toBe(200);
    const second = await agent.post('/api/copilot/generate').send(payload);
    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('DUPLICATE_REQUEST');
  });

  test('daily spending limit blocks further reservations', async () => {
    const limited = testConfig({ copilotDailyLimitUsd: 0.000001 });
    const limitedApp = createApp({
      pool,
      config: limited,
      copilot: {
        fetchImpl,
        retrieveEvidence: async () => [],
      },
    });
    const agent = request.agent(limitedApp);
    await agent.post('/api/auth/register').send({
      email: 'admin@example.com',
      password: 'copilot-test-password',
    });
    // The admin user may already exist from the previous test.
    const login = await agent.post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'copilot-test-password',
    });
    expect(login.status).toBe(200);

    await pool.query(`UPDATE copilot_settings SET daily_limit_usd = 0.000001 WHERE id = 'default'`);
    const res = await agent.post('/api/copilot/generate').send({
      purpose: 'study-design',
      objective: 'This request should exceed the tiny daily limit',
      approveExpensive: true,
      forceDuplicate: true,
    });
    expect(res.status).toBe(402);
    expect(res.body.error.code).toBe('DAILY_LIMIT');
    await pool.query(`UPDATE copilot_settings SET daily_limit_usd = 1 WHERE id = 'default'`);
  });

  test('administrator can update spending limits', async () => {
    const agent = await signIn(`admin-settings-${Date.now()}@example.com`);
    const denied = await agent.put('/api/copilot/admin/settings').send({ dailyLimitUsd: 2 });
    expect(denied.status).toBe(403);

    const admin = request.agent(app);
    await admin.post('/api/auth/login').send({
      email: 'admin@example.com',
      password: 'copilot-test-password',
    });
    const saved = await admin.put('/api/copilot/admin/settings').send({
      dailyLimitUsd: 1.5,
      monthlyLimitUsd: 10,
    });
    expect(saved.status).toBe(200);
    expect(saved.body.settings.dailyLimitUsd).toBe(1.5);
  });

  test('analysis requires actual simulation results', async () => {
    const agent = request.agent(app);
    await agent.post('/api/auth/login').send({
      email: 'researcher@example.com',
      password: 'copilot-test-password',
    });
    const res = await agent.post('/api/copilot/generate').send({
      purpose: 'analysis',
      approveExpensive: true,
    });
    expect(res.status).toBe(400);
  });
});
