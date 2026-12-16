import axios, { AxiosError } from 'axios';
import type {
  Activity, Application, ApplicationDetail, Candidate, CandidateDetail, Dashboard, ImportBatch,
  ImportPreview, Me, Page, PermissionsDef, ReviewerSummary, Role, TransitionOption, ValidationRun, WorkflowDef,
} from '../types';

export const API_BASE: string = import.meta.env.VITE_API_BASE_URL || 'http://127.0.0.1:8000';
export const ROLE_KEY = 'talentflow.role';

const http = axios.create({ baseURL: `${API_BASE}/api`, timeout: 20000 });

let currentRole: Role = (localStorage.getItem(ROLE_KEY) as Role) || 'owner';
export const getRole = () => currentRole;
export function setRole(role: Role) {
  currentRole = role;
  localStorage.setItem(ROLE_KEY, role);
}

http.interceptors.request.use((cfg) => {
  cfg.headers.set('X-Demo-Role', currentRole);
  return cfg;
});

export interface ApiError { status: number; code: string; message: string }

export function toApiError(e: unknown): ApiError {
  const err = e as AxiosError<{ detail?: unknown; code?: string }>;
  if (err?.response) {
    const d = err.response.data?.detail;
    const message = typeof d === 'string' ? d : d ? JSON.stringify(d) : `Request failed (${err.response.status}).`;
    return { status: err.response.status, code: err.response.data?.code || 'error', message };
  }
  if (err?.request) {
    return {
      status: 0, code: 'network',
      message: `Cannot reach the TalentFlow API at ${API_BASE}. Make sure the backend is running.`,
    };
  }
  return { status: 0, code: 'error', message: String((e as Error)?.message || e) };
}

type Params = Record<string, string | number | undefined | null>;
const clean = (p: Params) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== '' && v != null));

const get = async <T,>(url: string, params: Params = {}) => (await http.get<T>(url, { params: clean(params) })).data;

export const api = {
  health: () => get<{ status: string; version: string }>('/health'),
  me: () => get<Me>('/me'),
  dashboard: (p: Params) => get<Dashboard>('/dashboard', p),

  applications: (p: Params) => get<Page<Application>>('/applications', p),
  application: (id: string) => get<ApplicationDetail>(`/applications/${encodeURIComponent(id)}`),
  createApplication: async (body: Record<string, unknown>) => (await http.post<Application>('/applications', body)).data,
  updateApplication: async (id: string, body: Record<string, unknown>) =>
    (await http.patch<Application>(`/applications/${encodeURIComponent(id)}`, body)).data,
  transitions: (id: string) => get<TransitionOption[]>(`/applications/${encodeURIComponent(id)}/transitions`),
  transition: async (id: string, body: { action?: string; to_status?: string; note?: string }) =>
    (await http.post<{ message: string; application: Application }>(`/applications/${encodeURIComponent(id)}/transitions`, body)).data,

  workflow: () => get<WorkflowDef>('/workflow'),

  candidates: (p: Params) => get<Page<Candidate>>('/candidates', p),
  candidate: (ref: string) => get<CandidateDetail>(`/candidates/${encodeURIComponent(ref)}`),
  updateCandidate: async (ref: string, body: Record<string, unknown>) =>
    (await http.patch<CandidateDetail>(`/candidates/${encodeURIComponent(ref)}`, body)).data,

  recruiters: () => get<ReviewerSummary[]>('/recruiters'),

  previewImport: async (file: File) => {
    const fd = new FormData(); fd.append('file', file);
    return (await http.post<ImportPreview>('/imports/preview', fd)).data;
  },
  commitImport: async (file: File) => {
    const fd = new FormData(); fd.append('file', file);
    return (await http.post<ImportBatch>('/imports', fd)).data;
  },
  imports: () => get<ImportBatch[]>('/imports'),
  importBatch: (id: number) => get<ImportBatch>(`/imports/${id}`),

  runValidation: async () => (await http.post<ValidationRun>('/validation/runs')).data,
  validationRuns: () => get<ValidationRun[]>('/validation/runs'),
  validationRun: (id: number) => get<ValidationRun>(`/validation/runs/${id}`),
  validationReportUrl: (id: number) => `${API_BASE}/api/validation/runs/${id}/report.csv`,

  activity: (p: Params) => get<Page<Activity>>('/activity', p),
  dictionary: () => get<Record<string, unknown>[]>('/meta/dictionary'),
  permissions: () => get<PermissionsDef>('/meta/permissions'),
  systemInfo: () => get<Record<string, unknown>>('/system/info'),
  reset: async () => (await http.post<{ message: string }>('/system/reset')).data,
  exportCsv: async () => {
    const res = await http.get('/export/applications.csv', { responseType: 'blob' });
    const url = URL.createObjectURL(res.data as Blob);
    const a = document.createElement('a');
    a.href = url; a.download = 'talentflow-applications.csv'; a.click();
    URL.revokeObjectURL(url);
  },
};
