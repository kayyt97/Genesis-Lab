import type { FoundryExperiment } from '../types';

export const FOUNDRY_EXPERIMENTS_KEY = 'genesis-genome-foundry-experiments-v1';

function storageAvailable(): boolean {
  try {
    return typeof localStorage !== 'undefined';
  } catch {
    return false;
  }
}

function isExperiment(value: unknown): value is FoundryExperiment {
  if (!value || typeof value !== 'object') return false;
  const item = value as FoundryExperiment;
  return typeof item.id === 'string' && typeof item.specimenId === 'string' && typeof item.name === 'string' && typeof item.baseOrganismId === 'string';
}

export function loadFoundryExperiments(): FoundryExperiment[] {
  if (!storageAvailable()) return [];
  try {
    const raw = localStorage.getItem(FOUNDRY_EXPERIMENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isExperiment);
  } catch {
    return [];
  }
}

export function saveFoundryExperiments(experiments: FoundryExperiment[]): { ok: boolean; error?: string } {
  if (!storageAvailable()) return { ok: false, error: 'Browser storage is unavailable.' };
  try {
    localStorage.setItem(FOUNDRY_EXPERIMENTS_KEY, JSON.stringify(experiments));
    return { ok: true };
  } catch {
    return { ok: false, error: 'Could not persist Genome Foundry experiments in this browser.' };
  }
}

export function createSpecimenId(): string {
  return `GF-SPC-${Date.now().toString(36).toUpperCase()}`;
}

export function duplicateExperiment(source: FoundryExperiment): FoundryExperiment {
  const now = new Date().toISOString();
  return {
    ...structuredClone(source),
    id: `GF-EXP-${Date.now().toString(36).toUpperCase()}`,
    specimenId: createSpecimenId(),
    name: `${source.name} (copy)`,
    createdAt: now,
    updatedAt: now,
    version: 1,
    versionHistory: [],
  };
}

export function upsertExperiment(list: FoundryExperiment[], experiment: FoundryExperiment): FoundryExperiment[] {
  const existing = list.find((item) => item.id === experiment.id);
  if (!existing) return [experiment, ...list];
  const archived = {
    version: existing.version,
    savedAt: existing.updatedAt,
    summary: `Version ${existing.version} archived before update`,
    snapshot: (({ versionHistory: _ignored, ...rest }) => rest)(existing),
  };
  const next: FoundryExperiment = {
    ...experiment,
    version: existing.version + 1,
    updatedAt: new Date().toISOString(),
    versionHistory: [archived, ...existing.versionHistory].slice(0, 20),
  };
  return list.map((item) => (item.id === experiment.id ? next : item));
}
