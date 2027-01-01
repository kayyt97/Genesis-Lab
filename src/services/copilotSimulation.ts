import { defaultEnvironment } from '../data/demoData';
import { createSimulation, simulationTick, startSimulation } from '../simulation/engine';
import { getCatalogueCase, listCatalogueCases } from '../genomeFoundry/data/diseaseCatalogue';
import { findSeedGene, getReferenceOrganism } from '../genomeFoundry/data/library';
import { DEFAULT_ENVIRONMENT, modelInterventionOutcome } from '../genomeFoundry/services/interventionModel';
import {
  addHypotheticalAnnotation,
  createSimulationState,
} from '../genomeFoundry/services/simulationLayer';
import type { HypotheticalChangeKind } from '../genomeFoundry/types';
import type { OrganismSimulationState } from '../types';
import type { CopilotEngineRun, CopilotMetricComparison, CopilotStudyDesign } from '../types/copilot';
import { assessSimulationCompatibility, withDefaultEnvironments } from './copilotStudyValidation';

const TICK_HOURS = 0.25;
const VALID_KINDS: HypotheticalChangeKind[] = [
  'expression-increase-hypothesis',
  'expression-decrease-hypothesis',
  'loss-of-function-hypothesis',
  'regulatory-uncertainty',
  'restoration-of-function-hypothesis',
  'epigenetic-mechanism-hypothesis',
  'downstream-effect-hypothesis',
];

function metric(
  name: string,
  unit: string,
  experimental: number | null | undefined,
  control: number | null | undefined,
): CopilotMetricComparison {
  const exp = experimental ?? null;
  const ctl = control ?? null;
  return {
    name,
    unit,
    experimental: exp,
    control: ctl,
    delta: exp !== null && ctl !== null ? Number((exp - ctl).toFixed(4)) : null,
  };
}

function compareStates(
  experimental: OrganismSimulationState,
  control: OrganismSimulationState,
): CopilotMetricComparison[] {
  return [
    metric('viability', '%', experimental.viability, control.viability),
    metric('population', 'cells', experimental.population, control.population),
    metric('stress', 'index', experimental.stress, control.stress),
    metric('replicationRate', 'per hour', experimental.replicationRate, control.replicationRate),
    metric('cellMovement', 'index', experimental.cellMovement, control.cellMovement),
    metric('proliferation', 'index', experimental.proliferation, control.proliferation),
  ];
}

function runVirtualLab(study: CopilotStudyDesign): CopilotEngineRun {
  const plan = withDefaultEnvironments(study.simulationPlan);
  const organismId = plan.organismId!;
  const seed = plan.seed ?? 42;
  const ticks = Math.max(1, Math.round(plan.durationHours / TICK_HOURS));
  let experimental = startSimulation(
    createSimulation(organismId, plan.experimentalEnvironment ?? defaultEnvironment, undefined, {
      seed,
      variabilityEnabled: plan.variabilityEnabled,
      conditionId: 'copilot-experiment',
    }),
  );
  let control = startSimulation(
    createSimulation(organismId, plan.controlEnvironment ?? defaultEnvironment, undefined, {
      seed,
      variabilityEnabled: plan.variabilityEnabled,
      conditionId: 'copilot-control',
    }),
  );
  for (let i = 0; i < ticks; i += 1) {
    experimental = simulationTick(experimental);
    control = simulationTick(control);
  }
  return {
    engine: 'virtual-lab',
    organismId,
    seed,
    durationHours: experimental.timeHours,
    experimental: experimental.organismState,
    control: control.organismState,
    comparisons: compareStates(experimental.organismState, control.organismState),
    unsupportedParameters: plan.unsupportedParameters,
    completedAt: new Date().toISOString(),
    provenance: 'model-output',
  };
}

function runFoundry(study: CopilotStudyDesign): CopilotEngineRun {
  const plan = study.simulationPlan;
  const organism = plan.foundry?.organismId ? getReferenceOrganism(plan.foundry.organismId) : undefined;
  if (!organism) {
    throw new Error('A valid Genome Foundry reference organism is required. Identifiers are not invented.');
  }
  let state = createSimulationState(organism.id);
  const notes: string[] = [];
  for (const annotation of plan.foundry?.annotations ?? []) {
    const gene = findSeedGene(organism, annotation.symbol);
    if (!gene) {
      notes.push(`Gene ${annotation.symbol} is not in the Foundry seed catalogue; the annotation was not applied.`);
      continue;
    }
    if (!VALID_KINDS.includes(annotation.kind as HypotheticalChangeKind)) {
      notes.push(`Annotation type ${annotation.kind} is unsupported and was not applied.`);
      continue;
    }
    const kind = annotation.kind as HypotheticalChangeKind;
    state = addHypotheticalAnnotation(state, organism, gene, kind, annotation.note);
  }

  const studyCase =
    (plan.foundry?.diseaseCaseId ? getCatalogueCase(plan.foundry.diseaseCaseId) : undefined) ??
    listCatalogueCases().find((item) =>
      item.geneSymbols.some((symbol) =>
        (plan.foundry?.annotations ?? []).some((annotation) => annotation.symbol.toUpperCase() === symbol.toUpperCase()),
      ),
    );

  if (!studyCase) {
    return {
      engine: 'genome-foundry',
      comparisons: [],
      foundryOutcome: {
        category: 'insufficient-evidence',
        mechanismsAddressed: [],
        mechanismsUnresolved: ['No matching Genome Foundry disease case was available for a qualitative intervention model.'],
        possibleDisruption: ['Reference genome was not modified. No disease-elimination claim is made.'],
        notes,
      },
      unsupportedParameters: plan.unsupportedParameters,
      completedAt: new Date().toISOString(),
      provenance: 'model-output',
    };
  }

  const outcome = modelInterventionOutcome(studyCase, state.annotations, DEFAULT_ENVIRONMENT);
  return {
    engine: 'genome-foundry',
    comparisons: [],
    foundryOutcome: {
      category: outcome.category,
      mechanismsAddressed: outcome.mechanismsAddressed,
      mechanismsUnresolved: outcome.mechanismsUnresolved,
      possibleDisruption: outcome.possibleDisruption,
      notes: [
        ...notes,
        'Genome Foundry outputs are qualitative computational assessments. They are not numerical Virtual Lab measurements.',
        'Removing or annotating a disease-associated gene is not assumed to eliminate disease.',
      ],
    },
    unsupportedParameters: plan.unsupportedParameters,
    completedAt: new Date().toISOString(),
    provenance: 'model-output',
  };
}

export function runApprovedCopilotSimulation(study: CopilotStudyDesign): CopilotEngineRun {
  const compatibility = assessSimulationCompatibility(study.simulationPlan);
  if (!compatibility.runnable) {
    throw new Error(compatibility.reasons.join(' ') || 'The study is not compatible with Genesis simulation engines.');
  }
  if (study.simulationPlan.engine === 'genome-foundry') return runFoundry(study);
  if (study.simulationPlan.engine === 'combined') {
    const lab = runVirtualLab(study);
    const foundry = runFoundry(study);
    return {
      ...lab,
      foundryOutcome: foundry.foundryOutcome,
      unsupportedParameters: [...new Set([...lab.unsupportedParameters, ...foundry.unsupportedParameters])],
    };
  }
  return runVirtualLab(study);
}
