import { Router } from 'express';
import { z } from 'zod';
import type { AppConfig } from '../config.js';
import type { DbPool } from '../db/pool.js';
import { AppError, badRequest, serviceUnavailable } from '../errors.js';
import type { AuthedRequest } from '../middleware/auth.js';
import { requireUser } from '../middleware/requireUser.js';
import { validateBody } from '../middleware/validate.js';
import {
  canUseCopilot,
  isCopilotAdmin,
  requireCopilotAccess,
  requireCopilotAdmin,
} from '../services/copilotAccess.js';
import {
  actualCostUsd,
  estimateCostUsd,
  estimateTokensFromText,
  resolvePricing,
  type CopilotModelRole,
} from '../services/copilotCost.js';
import {
  ANALYSIS_SYSTEM_PROMPT,
  CLASSIFY_SYSTEM_PROMPT,
  STUDY_DESIGN_SYSTEM_PROMPT,
  buildAnalysisUserPrompt,
  buildStudyDesignUserPrompt,
} from '../services/copilotPrompts.js';
import {
  assertNoDuplicate,
  assertRateLimit,
  getSpendSnapshot,
  hashCopilotRequest,
  listUsage,
  loadCopilotSettings,
  reconcileSpend,
  reserveSpend,
  saveCopilotSettings,
} from '../services/copilotSpend.js';
import {
  retrieveScientificEvidence,
  verifyCitedReferences,
  type FetchLike,
  type RetrievedEvidenceRecord,
} from '../services/literatureService.js';
import { createPpqCompletion, loadPpqPricing } from '../services/ppqClient.js';
import { ANALYSIS_JSON_SCHEMA, CLASSIFY_JSON_SCHEMA, STUDY_DESIGN_JSON_SCHEMA } from '../services/jsonSchemas.js';
import { normaliseAnalysis, normaliseStudyDesign } from '../services/studyNormalize.js';
import {
  analysisSchema,
  extractJsonObject,
  formatZodIssues,
  studyDesignSchema,
  type StudyDesign,
} from '../services/studyDesignSchema.js';

const estimateSchema = z.object({
  purpose: z.enum(['study-design', 'analysis', 'classify', 'summarise']),
  modelRole: z.enum(['research', 'economical']).optional(),
  text: z.string().max(20_000).default(''),
});

const generateSchema = z.object({
  purpose: z.enum(['study-design', 'analysis', 'classify']),
  objective: z.string().min(3).max(4000).optional(),
  researchArea: z.string().max(80).optional(),
  modelRole: z.enum(['research', 'economical']).optional(),
  context: z.unknown().optional(),
  simulationResults: z.unknown().optional(),
  study: z.unknown().optional(),
  approveExpensive: z.boolean().optional().default(false),
  forceDuplicate: z.boolean().optional().default(false),
});

const literatureSchema = z.object({
  query: z.string().min(2).max(300),
});

const settingsSchema = z.object({
  dailyLimitUsd: z.number().positive().max(100).optional(),
  monthlyLimitUsd: z.number().positive().max(1000).optional(),
  maxOutputTokensResearch: z.number().int().min(256).max(8000).optional(),
  maxOutputTokensEconomical: z.number().int().min(128).max(2000).optional(),
  expensiveRequestUsd: z.number().positive().max(10).optional(),
  rateLimitMax: z.number().int().min(1).max(60).optional(),
  rateLimitWindowMs: z.number().int().min(10_000).max(3_600_000).optional(),
  allowedEmails: z.array(z.string().email()).max(50).optional(),
});

function modelForRole(config: AppConfig, role: CopilotModelRole): string {
  return role === 'economical' ? config.ppqEconomicalModel : config.ppqResearchModel;
}

function defaultRole(purpose: string, requested?: CopilotModelRole): CopilotModelRole {
  if (requested) return requested;
  if (purpose === 'classify' || purpose === 'summarise') return 'economical';
  return 'research';
}

function sanitizeContext(value: unknown): unknown {
  if (!value || typeof value !== 'object') return value ?? null;
  const clone = JSON.parse(JSON.stringify(value)) as Record<string, unknown>;
  delete clone.genomeUpload;
  delete clone.variants;
  delete clone.rawGenome;
  return clone;
}

function applyVerifiedReferences(study: StudyDesign, retrieved: RetrievedEvidenceRecord[]): StudyDesign {
  const { verified, rejected } = verifyCitedReferences(study.references, retrieved);
  const verifiedIds = new Set(verified.map((item) => item.identifier));
  return {
    ...study,
    references: verified.map((item) => ({
      source: item.source,
      title: item.title,
      identifier: item.identifier,
      url: item.url,
      evidenceLabel: item.evidenceLabel,
    })),
    supportingEvidence: study.supportingEvidence.map((item) => ({
      ...item,
      referenceIdentifiers: item.referenceIdentifiers.filter((id) => verifiedIds.has(id)),
      evidenceLabel:
        item.referenceIdentifiers.some((id) => verifiedIds.has(id)) ? item.evidenceLabel : 'insufficient',
    })),
    limitationsAndUncertainty: [
      ...study.limitationsAndUncertainty,
      ...rejected.map((item) => `Rejected unverified citation: ${item.identifier ?? item.title ?? 'unknown'}. ${item.reason}`),
    ],
  };
}

export type CopilotRouterOptions = {
  fetchImpl?: FetchLike;
  retrieveEvidence?: (query: string) => Promise<RetrievedEvidenceRecord[]>;
};

export function copilotRouter(
  pool: DbPool,
  config: AppConfig,
  options: CopilotRouterOptions = {},
): Router {
  const router = Router();
  const fetchImpl = options.fetchImpl ?? fetch;
  const retrieveEvidence =
    options.retrieveEvidence ?? ((query: string) => retrieveScientificEvidence(query, fetchImpl));

  router.get('/status', async (req: AuthedRequest, res, next) => {
    try {
      const settings = await loadCopilotSettings(pool, config);
      const spend = await getSpendSnapshot(pool, settings);
      const user = req.user;
      res.json({
        configured: Boolean(config.ppqApiKey),
        authenticated: Boolean(user),
        authorised: user ? canUseCopilot(config, user, settings.allowedEmails) : false,
        administrator: user ? isCopilotAdmin(config, user) : false,
        models: {
          research: config.ppqResearchModel,
          economical: config.ppqEconomicalModel,
        },
        limits: {
          dailyLimitUsd: settings.dailyLimitUsd,
          monthlyLimitUsd: settings.monthlyLimitUsd,
          expensiveRequestUsd: settings.expensiveRequestUsd,
          maxOutputTokensResearch: settings.maxOutputTokensResearch,
          maxOutputTokensEconomical: settings.maxOutputTokensEconomical,
        },
        spend,
        note: 'Application limits are local protections and do not control spending by other applications sharing the PPQ account.',
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/estimate', requireUser, validateBody(estimateSchema), async (req: AuthedRequest, res, next) => {
    try {
      const settings = await loadCopilotSettings(pool, config);
      requireCopilotAccess(config, req.user, settings.allowedEmails);
      const body = req.body as z.infer<typeof estimateSchema>;
      const role = defaultRole(body.purpose, body.modelRole);
      const model = modelForRole(config, role);
      const pricingCatalogue = await loadPpqPricing(config, fetchImpl);
      const pricing = resolvePricing(model, pricingCatalogue);
      const inputTokens = estimateTokensFromText(body.text) + 1200;
      const outputTokens =
        role === 'economical' ? settings.maxOutputTokensEconomical : settings.maxOutputTokensResearch;
      const estimatedUsd = estimateCostUsd(pricing, inputTokens, outputTokens);
      res.json({
        model,
        modelRole: role,
        inputTokens,
        maxOutputTokens: outputTokens,
        estimatedUsd,
        expensive: estimatedUsd > settings.expensiveRequestUsd,
        pricing,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/literature', requireUser, validateBody(literatureSchema), async (req: AuthedRequest, res, next) => {
    try {
      const settings = await loadCopilotSettings(pool, config);
      requireCopilotAccess(config, req.user, settings.allowedEmails);
      const { query } = req.body as z.infer<typeof literatureSchema>;
      const records = await retrieveEvidence(query);
      res.json({ query, records });
    } catch (err) {
      next(err);
    }
  });

  router.get('/usage', requireUser, async (req: AuthedRequest, res, next) => {
    try {
      const settings = await loadCopilotSettings(pool, config);
      requireCopilotAccess(config, req.user, settings.allowedEmails);
      const spend = await getSpendSnapshot(pool, settings);
      const usage = isCopilotAdmin(config, req.user!) ? await listUsage(pool, 100) : await listUsage(pool, 20);
      res.json({ spend, usage, settings: isCopilotAdmin(config, req.user!) ? settings : undefined });
    } catch (err) {
      next(err);
    }
  });

  router.put('/admin/settings', requireUser, validateBody(settingsSchema), async (req: AuthedRequest, res, next) => {
    try {
      const admin = requireCopilotAdmin(config, req.user);
      const current = await loadCopilotSettings(pool, config);
      const saved = await saveCopilotSettings(pool, config, admin.id, req.body as z.infer<typeof settingsSchema>, current);
      res.json({ settings: saved });
    } catch (err) {
      next(err);
    }
  });

  router.post('/generate', requireUser, validateBody(generateSchema), async (req: AuthedRequest, res, next) => {
    const abort = new AbortController();
    const onClose = () => abort.abort();
    req.on('close', onClose);

    let requestId: string | null = null;
    let reconciled = false;
    try {
      if (!config.ppqApiKey) {
        throw serviceUnavailable('COPILOT_NOT_CONFIGURED', 'PPQ_API_KEY is not configured on the server.');
      }

      const settings = await loadCopilotSettings(pool, config);
      const user = requireCopilotAccess(config, req.user, settings.allowedEmails);
      const body = req.body as z.infer<typeof generateSchema>;
      const role = defaultRole(body.purpose, body.modelRole);
      const model = modelForRole(config, role);
      const maxTokens =
        role === 'economical' ? settings.maxOutputTokensEconomical : settings.maxOutputTokensResearch;

      await assertRateLimit(pool, user.id, settings);

      const context = sanitizeContext(body.context);
      let evidence: RetrievedEvidenceRecord[] = [];
      if (body.purpose === 'study-design') {
        if (!body.objective) throw badRequest('VALIDATION_ERROR', 'A research objective is required.');
        evidence = await retrieveEvidence(`${body.objective} ${body.researchArea ?? ''}`.trim());
      }

      const messages =
        body.purpose === 'study-design'
          ? [
              { role: 'system' as const, content: STUDY_DESIGN_SYSTEM_PROMPT },
              {
                role: 'user' as const,
                content: buildStudyDesignUserPrompt({
                  objective: body.objective ?? '',
                  researchArea: body.researchArea ?? 'general',
                  context,
                  evidence,
                }),
              },
            ]
          : body.purpose === 'analysis'
            ? [
                { role: 'system' as const, content: ANALYSIS_SYSTEM_PROMPT },
                {
                  role: 'user' as const,
                  content: buildAnalysisUserPrompt({
                    study: body.study ?? null,
                    simulationResults: body.simulationResults ?? null,
                  }),
                },
              ]
            : [
                { role: 'system' as const, content: CLASSIFY_SYSTEM_PROMPT },
                { role: 'user' as const, content: body.objective ?? '' },
              ];

      if (body.purpose === 'analysis' && !body.simulationResults) {
        throw badRequest('VALIDATION_ERROR', 'Analysis requires actual simulation results from the Genesis engine.');
      }

      const promptText = messages.map((item) => item.content).join('\n');
      const requestHash = hashCopilotRequest({
        userId: user.id,
        purpose: body.purpose,
        model,
        promptText,
      });
      if (!body.forceDuplicate) {
        await assertNoDuplicate(pool, requestHash);
      }

      const pricing = resolvePricing(model, await loadPpqPricing(config, fetchImpl));
      const estimatedUsd = estimateCostUsd(
        pricing,
        estimateTokensFromText(promptText),
        maxTokens,
      );
      const reservation = await reserveSpend({
        pool,
        userId: user.id,
        purpose: body.purpose,
        model,
        estimatedUsd,
        requestHash,
        settings,
        approveExpensive: Boolean(body.approveExpensive),
      });
      requestId = reservation.requestId;

      const schemaForPurpose =
        body.purpose === 'study-design'
          ? { name: 'genesis_study_design', schema: STUDY_DESIGN_JSON_SCHEMA as unknown as Record<string, unknown> }
          : body.purpose === 'analysis'
            ? { name: 'genesis_study_analysis', schema: ANALYSIS_JSON_SCHEMA as unknown as Record<string, unknown> }
            : { name: 'genesis_research_classification', schema: CLASSIFY_JSON_SCHEMA as unknown as Record<string, unknown> };

      const completion = await createPpqCompletion(
        config,
        {
          model,
          messages,
          maxTokens,
          json: true,
          jsonSchema: schemaForPurpose,
          signal: abort.signal,
        },
        fetchImpl,
      );

      const actualUsd = actualCostUsd(
        pricing,
        completion.promptTokens,
        completion.completionTokens,
        completion.reportedCostUsd,
      );

      let parsed: unknown;
      try {
        parsed = extractJsonObject(completion.content);
      } catch {
        await reconcileSpend(pool, reservation.requestId, {
          status: 'failed',
          actualUsd,
          promptTokens: completion.promptTokens,
          completionTokens: completion.completionTokens,
          errorCode: 'INVALID_MODEL_JSON',
        });
        reconciled = true;
        throw badRequest('INVALID_MODEL_JSON', 'The model response could not be validated as structured JSON.');
      }

      if (body.purpose === 'study-design') {
        const studyParsed = studyDesignSchema.safeParse(normaliseStudyDesign(parsed));
        if (!studyParsed.success) {
          const fields = formatZodIssues(studyParsed.error);
          await reconcileSpend(pool, reservation.requestId, {
            status: 'failed',
            actualUsd,
            promptTokens: completion.promptTokens,
            completionTokens: completion.completionTokens,
            errorCode: 'STUDY_SCHEMA_INVALID',
          });
          reconciled = true;
          throw badRequest(
            'STUDY_SCHEMA_INVALID',
            `The study design response failed schema validation: ${fields.join('; ')}`,
          );
        }
        const study = applyVerifiedReferences(studyParsed.data, evidence);
        await reconcileSpend(pool, reservation.requestId, {
          status: 'completed',
          actualUsd,
          promptTokens: completion.promptTokens,
          completionTokens: completion.completionTokens,
        });
        reconciled = true;
        res.json({
          requestId: reservation.requestId,
          model: completion.model,
          estimatedUsd,
          actualUsd,
          usage: {
            promptTokens: completion.promptTokens,
            completionTokens: completion.completionTokens,
          },
          evidence,
          study,
        });
        return;
      }

      if (body.purpose === 'analysis') {
        const analysisParsed = analysisSchema.safeParse(normaliseAnalysis(parsed));
        if (!analysisParsed.success) {
          const fields = formatZodIssues(analysisParsed.error);
          await reconcileSpend(pool, reservation.requestId, {
            status: 'failed',
            actualUsd,
            promptTokens: completion.promptTokens,
            completionTokens: completion.completionTokens,
            errorCode: 'ANALYSIS_SCHEMA_INVALID',
          });
          reconciled = true;
          throw badRequest(
            'ANALYSIS_SCHEMA_INVALID',
            `The analysis response failed schema validation: ${fields.join('; ')}`,
          );
        }
        await reconcileSpend(pool, reservation.requestId, {
          status: 'completed',
          actualUsd,
          promptTokens: completion.promptTokens,
          completionTokens: completion.completionTokens,
        });
        reconciled = true;
        res.json({
          requestId: reservation.requestId,
          model: completion.model,
          estimatedUsd,
          actualUsd,
          usage: {
            promptTokens: completion.promptTokens,
            completionTokens: completion.completionTokens,
          },
          analysis: analysisParsed.data,
          observedSimulationResults: body.simulationResults,
        });
        return;
      }

      await reconcileSpend(pool, reservation.requestId, {
        status: 'completed',
        actualUsd,
        promptTokens: completion.promptTokens,
        completionTokens: completion.completionTokens,
      });
      reconciled = true;
      res.json({
        requestId: reservation.requestId,
        model: completion.model,
        estimatedUsd,
        actualUsd,
        classification: parsed,
      });
    } catch (err) {
      if (requestId && !reconciled) {
        const cancelled = abort.signal.aborted || (err instanceof AppError && err.code === 'CANCELLED');
        await reconcileSpend(pool, requestId, {
          status: cancelled ? 'cancelled' : 'failed',
          actualUsd: 0,
          promptTokens: 0,
          completionTokens: 0,
          errorCode: err instanceof AppError ? err.code : 'INTERNAL_ERROR',
        }).catch(() => undefined);
      }
      next(err);
    } finally {
      req.off('close', onClose);
    }
  });

  return router;
}
