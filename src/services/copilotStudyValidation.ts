import { organismIndex } from '../catalogue/index';
import { defaultEnvironment } from '../data/demoData';
import { getReferenceOrganism } from '../genomeFoundry/data/library';
import { assertSimulationAllowed } from './organismSimulationProfile';
import {
  geneExistsInFoundryCatalogue,
  isSupportedAnnotationKind,
  resolveFoundryOrganismId,
  resolveVirtualLabOrganismId,
} from './copilotCatalogue';
import type { CopilotSimulationPlan, CopilotStudyDesign } from '../types/copilot';
import type { EnvironmentConditions } from '../types';

const ENV_KEYS: Array<keyof EnvironmentConditions> = [
  'temperature',
  'ph',
  'oxygen',
  'carbonDioxide',
  'humidity',
  'pressure',
  'salinity',
  'nutrientAvailability',
  'radiationExposure',
  'incubationTime',
];

export function isEnvironment(value: unknown): value is EnvironmentConditions {
  if (!value || typeof value !== 'object') return false;
  return ENV_KEYS.every((key) => typeof (value as EnvironmentConditions)[key] === 'number');
}

export function validateStudyDesign(study: CopilotStudyDesign): string[] {
  const errors: string[] = [];
  if (!study.researchTitle?.trim()) errors.push('Research title is required.');
  if (!study.researchQuestion?.trim()) errors.push('Research question is required.');
  if (!study.primaryHypothesis?.trim()) errors.push('Primary hypothesis is required.');
  if (!study.simulationPlan) errors.push('Simulation plan is required.');
  return errors;
}

export function assessSimulationCompatibility(plan: CopilotSimulationPlan): {
  runnable: boolean;
  unsupported: string[];
  reasons: string[];
} {
  const unsupported = [...(plan.unsupportedParameters ?? [])];
  const reasons: string[] = [];

  if (plan.engine === 'unsupported') {
    reasons.push('The proposed engine is marked unsupported by Genesis.');
  }

  if (plan.engine === 'virtual-lab' || plan.engine === 'combined') {
    if (!plan.organismId) {
      reasons.push('Virtual Lab requires a catalogue organism identifier.');
    } else if (!resolveVirtualLabOrganismId(plan.organismId) || !organismIndex.getById(plan.organismId)) {
      reasons.push(`Unknown Virtual Lab organism ${plan.organismId}. Genome Foundry GF- identifiers cannot be used as Virtual Lab models.`);
      unsupported.push(`organismId ${plan.organismId}`);
    } else {
      const allowed = assertSimulationAllowed(plan.organismId);
      if (!allowed.ok) {
        reasons.push(allowed.reason);
        unsupported.push(`organismId ${plan.organismId}`);
      }
    }
    if (plan.experimentalEnvironment && !isEnvironment(plan.experimentalEnvironment)) {
      reasons.push('Experimental environment is incomplete for the Virtual Lab engine.');
    }
    if (plan.durationHours <= 0 || plan.durationHours > 72) {
      reasons.push('Duration must be between 0 and 72 hours for local execution.');
    }
  }

  if (plan.engine === 'genome-foundry' || plan.engine === 'combined') {
    const foundryId = plan.foundry?.organismId ?? '';
    if (!foundryId || !resolveFoundryOrganismId(foundryId) || !getReferenceOrganism(foundryId)) {
      reasons.push('Genome Foundry requires a valid reference-genome identifier such as GF-HSAP.');
    }
    const annotations = plan.foundry?.annotations ?? [];
    if (!annotations.length) {
      reasons.push('Genome Foundry simulation requires at least one valid hypothetical annotation. No annotation was invented to enable execution.');
    }
    for (const annotation of annotations) {
      if (!foundryId || !geneExistsInFoundryCatalogue(foundryId, annotation.symbol)) {
        reasons.push(`Gene ${annotation.symbol} is not in the selected Genome Foundry catalogue.`);
      }
      if (!isSupportedAnnotationKind(annotation.kind)) {
        reasons.push(`Annotation type ${annotation.kind} is not supported.`);
      }
    }
  }

  for (const param of plan.unsupportedParameters ?? []) {
    if (!unsupported.includes(param)) unsupported.push(param);
  }

  return {
    runnable: reasons.length === 0 && plan.engine !== 'unsupported',
    unsupported,
    reasons,
  };
}

export function withDefaultEnvironments(plan: CopilotSimulationPlan): CopilotSimulationPlan {
  if (plan.engine !== 'virtual-lab' && plan.engine !== 'combined') return plan;
  return {
    ...plan,
    experimentalEnvironment: plan.experimentalEnvironment ?? { ...defaultEnvironment },
    controlEnvironment: plan.controlEnvironment ?? { ...defaultEnvironment },
  };
}
