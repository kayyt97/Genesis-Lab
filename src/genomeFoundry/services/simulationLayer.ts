import type { GeneRecord, HypotheticalAnnotation, HypotheticalChangeKind, OrganismRecord, SimulationHistoryEntry, SimulationState } from '../types';

function nowId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function createSimulationState(organismId: string): SimulationState {
  return { organismId, annotations: [], history: [], future: [] };
}

function pushHistory(state: SimulationState, entry: SimulationHistoryEntry): SimulationState {
  return {
    ...state,
    history: [...state.history, entry],
    future: [],
  };
}

/** Reference genomes are never written. Annotations live only in the simulation layer. */
export function addHypotheticalAnnotation(
  state: SimulationState,
  organism: OrganismRecord,
  gene: GeneRecord,
  kind: HypotheticalChangeKind,
  note: string,
): SimulationState {
  if (organism.id !== state.organismId) {
    throw new Error('Simulation annotations must remain attached to the selected base organism.');
  }
  const annotation: HypotheticalAnnotation = {
    id: nowId('ANN'),
    organismId: organism.id,
    geneId: gene.geneId,
    symbol: gene.symbol,
    chromosome: gene.chromosome,
    kind,
    note: note.trim() || 'Hypothetical annotation with no sequence change.',
    createdAt: new Date().toISOString(),
    layer: 'simulated-experimental-annotation',
  };
  const annotations = [...state.annotations, annotation];
  return pushHistory(
    { ...state, annotations },
    {
      id: nowId('HIS'),
      action: 'add-annotation',
      summary: `Added simulated ${kind.replaceAll('-', ' ')} annotation on ${gene.symbol}`,
      timestamp: annotation.createdAt,
      annotationsAfter: annotations,
    },
  );
}

export function removeHypotheticalAnnotation(state: SimulationState, annotationId: string): SimulationState {
  const annotations = state.annotations.filter((item) => item.id !== annotationId);
  return pushHistory(
    { ...state, annotations },
    {
      id: nowId('HIS'),
      action: 'remove-annotation',
      summary: 'Removed a simulated annotation',
      timestamp: new Date().toISOString(),
      annotationsAfter: annotations,
    },
  );
}

export function revertAllAnnotations(state: SimulationState): SimulationState {
  return pushHistory(
    { ...state, annotations: [] },
    {
      id: nowId('HIS'),
      action: 'revert-all',
      summary: 'Reverted all simulated annotations; reference genome unchanged',
      timestamp: new Date().toISOString(),
      annotationsAfter: [],
    },
  );
}

export function undoSimulation(state: SimulationState): SimulationState {
  const previous = state.history.at(-1);
  if (!previous) return state;
  const history = state.history.slice(0, -1);
  const restored = history.at(-1)?.annotationsAfter ?? [];
  return {
    ...state,
    annotations: restored,
    history,
    future: [previous, ...state.future],
  };
}

export function redoSimulation(state: SimulationState): SimulationState {
  const next = state.future[0];
  if (!next) return state;
  return {
    ...state,
    annotations: next.annotationsAfter,
    history: [...state.history, next],
    future: state.future.slice(1),
  };
}

export function assertReferenceImmutable(before: OrganismRecord, after: OrganismRecord): boolean {
  return JSON.stringify(before.assembly) === JSON.stringify(after.assembly)
    && JSON.stringify(before.chromosomes) === JSON.stringify(after.chromosomes)
    && JSON.stringify(before.seedGenes) === JSON.stringify(after.seedGenes);
}
