import { COPILOT_STORAGE_KEY, type SavedCopilotStudy } from '../types/copilot';

export function loadCopilotStudies(): SavedCopilotStudy[] {
  try {
    const raw = localStorage.getItem(COPILOT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedCopilotStudy[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveCopilotStudies(studies: SavedCopilotStudy[]): void {
  localStorage.setItem(COPILOT_STORAGE_KEY, JSON.stringify(studies));
}

export function upsertCopilotStudy(study: SavedCopilotStudy): SavedCopilotStudy[] {
  const studies = loadCopilotStudies();
  const index = studies.findIndex((item) => item.id === study.id);
  if (index >= 0) studies[index] = study;
  else studies.unshift(study);
  saveCopilotStudies(studies);
  return studies;
}

export function duplicateCopilotStudy(study: SavedCopilotStudy): SavedCopilotStudy {
  const now = new Date().toISOString();
  return {
    ...JSON.parse(JSON.stringify(study)) as SavedCopilotStudy,
    id: `COPILOT-${Date.now().toString(36).toUpperCase()}`,
    parentStudyId: study.id,
    createdAt: now,
    updatedAt: now,
    simulation: undefined,
    analysis: undefined,
    study: {
      ...study.study,
      researchTitle: `${study.study.researchTitle} (Copy)`,
    },
  };
}

export function exportCopilotStudy(study: SavedCopilotStudy): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      provenance: {
        studyDesign: 'ai-assisted-editable-design',
        simulation: study.simulation ? 'genesis-simulation-engine' : 'not-run',
        analysis: study.analysis ? 'ai-interpretation-of-engine-output' : 'not-generated',
      },
      integrity:
        'In silico educational results are not clinical findings, treatments, or evidence of a cure.',
      study,
    },
    null,
    2,
  );
}
