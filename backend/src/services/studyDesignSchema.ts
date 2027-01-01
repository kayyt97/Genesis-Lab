import { z } from 'zod';

export const evidenceLabelSchema = z.enum([
  'established',
  'emerging',
  'conflicting',
  'hypothetical',
  'insufficient',
]);

export const environmentSchema = z.object({
  temperature: z.number(),
  ph: z.number(),
  oxygen: z.number(),
  carbonDioxide: z.number(),
  humidity: z.number(),
  pressure: z.number(),
  salinity: z.number(),
  nutrientAvailability: z.number(),
  radiationExposure: z.number(),
  incubationTime: z.number(),
});

export const simulationPlanSchema = z.object({
  engine: z.enum(['virtual-lab', 'genome-foundry', 'combined', 'unsupported']),
  organismId: z.string().nullable(),
  durationHours: z.number().positive().max(72),
  seed: z.number().int().nullable(),
  variabilityEnabled: z.boolean(),
  experimentalEnvironment: environmentSchema.nullable(),
  controlEnvironment: environmentSchema.nullable(),
  foundry: z
    .object({
      organismId: z.string(),
      diseaseCaseId: z.string().nullable(),
      annotations: z.array(
        z.object({
          symbol: z.string(),
          kind: z.string(),
          note: z.string(),
          evidenceClassification: evidenceLabelSchema.optional(),
          rationale: z.string().optional(),
          functionalConsequences: z.string().optional(),
          uncertainties: z.string().optional(),
        }),
      ),
    })
    .nullable(),
  unsupportedParameters: z.array(z.string()),
  notes: z.string(),
});

export const studyDesignSchema = z.object({
  researchTitle: z.string().min(1),
  researchQuestion: z.string().min(1),
  scientificRationale: z.string().min(1),
  primaryHypothesis: z.string().min(1),
  secondaryHypotheses: z.array(z.string()),
  supportingEvidence: z.array(
    z.object({
      statement: z.string(),
      evidenceLabel: evidenceLabelSchema,
      referenceIdentifiers: z.array(z.string()),
    }),
  ),
  references: z.array(
    z.object({
      source: z.string(),
      title: z.string(),
      identifier: z.string(),
      url: z.string(),
      evidenceLabel: evidenceLabelSchema,
    }),
  ),
  genesAndPathways: z.array(
    z.object({
      name: z.string(),
      role: z.string(),
      relation: z.enum(['causal', 'association', 'pathway', 'unknown']),
    }),
  ),
  independentVariables: z.array(z.object({ name: z.string(), unit: z.string(), plannedValues: z.string() })),
  dependentVariables: z.array(z.object({ name: z.string(), unit: z.string() })),
  controlledVariables: z.array(z.object({ name: z.string(), unit: z.string(), value: z.string() })),
  experimentalGroups: z.array(z.string()),
  controlGroups: z.array(z.string()),
  sampleSize: z.object({
    proposed: z.string(),
    justification: z.string(),
  }),
  simulationParameters: z.array(
    z.object({
      name: z.string(),
      value: z.string(),
      unit: z.string(),
      supportedByEngine: z.boolean(),
    }),
  ),
  expectedOutcomes: z.array(z.string()),
  successCriteria: z.array(z.string()),
  failureCriteria: z.array(z.string()),
  confoundingFactors: z.array(z.string()),
  limitationsAndUncertainty: z.array(z.string()),
  statisticalAnalysis: z.string(),
  confidenceAssessment: z.object({
    overall: evidenceLabelSchema,
    rationale: z.string(),
  }),
  causalVsAssociationNotes: z.array(z.string()),
  interventionCautions: z.array(z.string()),
  simulationPlan: simulationPlanSchema,
  integrityStatement: z.string(),
});

export type StudyDesign = z.infer<typeof studyDesignSchema>;

export const analysisSchema = z.object({
  observedSimulatedOutcomes: z.array(z.string()),
  interpretation: z.array(z.string()),
  experimentalVsControl: z.string(),
  hypothesisAssessment: z.enum(['supported', 'not-supported', 'inconclusive']),
  hypothesisRationale: z.string(),
  anomalies: z.array(z.string()),
  statisticalNotes: z.string(),
  uncertainty: z.string(),
  recommendedFurtherStudies: z.array(z.string()),
  report: z.object({
    title: z.string(),
    summary: z.string(),
    methods: z.string(),
    results: z.string(),
    interpretation: z.string(),
    limitations: z.string(),
    integrityStatement: z.string(),
  }),
});

export type StudyAnalysis = z.infer<typeof analysisSchema>;

export function formatZodIssues(error: z.ZodError): string[] {
  return error.issues.slice(0, 12).map((issue) => {
    const path = issue.path.length ? issue.path.join('.') : '(root)';
    return `${path}: ${issue.message}`;
  });
}

export function extractJsonObject(text: string): unknown {
  const trimmed = text.trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf('{');
    const end = trimmed.lastIndexOf('}');
    if (start >= 0 && end > start) {
      return JSON.parse(trimmed.slice(start, end + 1));
    }
    throw new Error('Model response did not contain JSON.');
  }
}
