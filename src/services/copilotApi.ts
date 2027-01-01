import type {
  CopilotAnalysis,
  CopilotModelRole,
  CopilotStatus,
  CopilotStudyDesign,
} from '../types/copilot';

export class CopilotApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'CopilotApiError';
    this.status = status;
    this.code = code;
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  const text = await response.text();
  let body: unknown = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { error: { code: 'INVALID_RESPONSE', message: 'The server returned a non-JSON response.' } };
    }
  }
  if (!response.ok) {
    const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
    throw new CopilotApiError(
      response.status,
      error?.code ?? 'REQUEST_FAILED',
      error?.message ?? `Request failed (${response.status})`,
    );
  }
  return body as T;
}

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
      ...init?.headers,
    },
    ...init,
  });
  if (response.status === 204) return undefined as T;
  return parseResponse<T>(response);
}

export function getCopilotStatus(): Promise<CopilotStatus> {
  return api<CopilotStatus>('/api/copilot/status');
}

export function loginCopilot(email: string, password: string) {
  return api<{ user: { email: string; displayName: string } }>('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  });
}

export function registerCopilot(email: string, password: string, displayName?: string) {
  return api<{ user: { email: string } }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ email, password, displayName }),
  });
}

export function logoutCopilot() {
  return api<void>('/api/auth/logout', { method: 'POST' });
}

export function estimateCopilotCost(input: {
  purpose: 'study-design' | 'analysis' | 'classify' | 'summarise';
  modelRole?: CopilotModelRole;
  text: string;
}) {
  return api<{
    model: string;
    modelRole: CopilotModelRole;
    estimatedUsd: number;
    expensive: boolean;
    maxOutputTokens: number;
  }>('/api/copilot/estimate', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function retrieveCopilotLiterature(query: string, signal?: AbortSignal) {
  return api<{ query: string; records: Array<Record<string, string>> }>('/api/copilot/literature', {
    method: 'POST',
    body: JSON.stringify({ query }),
    signal,
  });
}

export function generateStudyDesign(input: {
  objective: string;
  researchArea: string;
  modelRole: CopilotModelRole;
  context: unknown;
  approveExpensive: boolean;
  signal?: AbortSignal;
}) {
  return api<{
    study: CopilotStudyDesign;
    evidence: unknown[];
    estimatedUsd: number;
    actualUsd: number;
    model: string;
  }>('/api/copilot/generate', {
    method: 'POST',
    body: JSON.stringify({
      purpose: 'study-design',
      objective: input.objective,
      researchArea: input.researchArea,
      modelRole: input.modelRole,
      context: input.context,
      approveExpensive: input.approveExpensive,
    }),
    signal: input.signal,
  });
}

export function analyseSimulationResults(input: {
  study: CopilotStudyDesign;
  simulationResults: unknown;
  modelRole: CopilotModelRole;
  approveExpensive: boolean;
  signal?: AbortSignal;
}) {
  return api<{
    analysis: CopilotAnalysis;
    observedSimulationResults: unknown;
    estimatedUsd: number;
    actualUsd: number;
  }>('/api/copilot/generate', {
    method: 'POST',
    body: JSON.stringify({
      purpose: 'analysis',
      study: input.study,
      simulationResults: input.simulationResults,
      modelRole: input.modelRole,
      approveExpensive: input.approveExpensive,
    }),
    signal: input.signal,
  });
}

export function getCopilotUsage() {
  return api<{
    spend: CopilotStatus['spend'];
    usage: Array<Record<string, unknown>>;
    settings?: Record<string, unknown>;
  }>('/api/copilot/usage');
}

export function saveCopilotAdminSettings(settings: Record<string, unknown>) {
  return api<{ settings: Record<string, unknown> }>('/api/copilot/admin/settings', {
    method: 'PUT',
    body: JSON.stringify(settings),
  });
}
