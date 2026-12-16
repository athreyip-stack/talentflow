export type Role = 'owner' | 'agent' | 'requester' | 'recruiter' | 'viewer';
export type AppRole = 'owner' | 'agent' | 'requester';
export type ReviewerRole = 'recruiter' | 'viewer';
export type Status = 'pending' | 'open' | 'closed';

export interface TransitionOption {
  action: string;
  label: string;
  from_status: Status;
  to_status: Status;
  allowed: boolean;
  reason: string;
}

export interface CandidateBrief {
  candidate_ref: string;
  display_name: string | null;
  is_synthetic: boolean;
}

export interface Application {
  application_id: string;
  role: AppRole;
  status: Status;
  submitted_date: string;
  submitted_at: string | null;
  submitted_date_is_iso: boolean;
  reviewer_role: ReviewerRole;
  origin: 'seed' | 'import' | 'manual';
  import_batch_id: number | null;
  candidate_state: string;
  recruiter_state: string;
  candidate: CandidateBrief | null;
  created_at: string;
  updated_at: string;
  available_transitions?: TransitionOption[];
}

export interface HistoryEntry {
  id: number;
  from_status: Status | null;
  to_status: Status;
  action: string;
  actor_role: string;
  note: string | null;
  created_at: string;
}

export interface ApplicationDetail extends Application {
  history: HistoryEntry[];
  source_row: Record<string, unknown> | null;
}

export interface Page<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}

export interface Candidate {
  candidate_ref: string;
  display_name: string | null;
  notes: string | null;
  is_synthetic: boolean;
  application_id: string;
  application_role: AppRole;
  status: Status;
  candidate_state: string;
  reviewer_role: ReviewerRole;
  origin: string;
  created_at: string;
  updated_at: string;
}

export interface CandidateDetail extends Candidate {
  application: Application;
  history: HistoryEntry[];
}

export interface Activity {
  id: number;
  created_at: string;
  actor_role: string;
  category: string;
  action: string;
  outcome: 'success' | 'denied' | 'error';
  entity_ref: string | null;
  description: string;
  details?: Record<string, unknown> | null;
}

export interface Dashboard {
  totals: {
    candidates: number; applications: number; pending: number; open: number;
    under_review: number; closed: number; non_iso_dates: number;
  };
  by_status: { status: Status; count: number; candidate_state: string; recruiter_state: string }[];
  by_role: { role: AppRole; count: number }[];
  by_reviewer_role: { reviewer_role: ReviewerRole; count: number }[];
  role_status_matrix: Record<string, Record<Status, number>>;
  recent_applications: Application[];
  recent_activity: Activity[];
}

export interface Me {
  role: Role;
  label: string;
  kind: 'application' | 'reviewer';
  summary: string;
  permissions: string[];
  workflow_actions: string[];
}

export interface WorkflowDef {
  states: { status: Status; candidate_state: string; recruiter_state: string; description: string; count: number; terminal: boolean }[];
  transitions: { action: string; label: string; from_status: Status; to_status: Status; description: string; scope: string; roles: Record<Role, boolean> }[];
  roles: { role: Role; label: string; kind: string; summary: string }[];
  invalid_examples: { from_status: string; to_status: string; reason: string }[];
}

export interface ImportRow {
  row_number: number;
  application_id: string | null;
  outcome: 'valid' | 'imported' | 'rejected' | 'duplicate';
  errors: string[];
  warnings: string[];
  raw: Record<string, unknown> | null;
}

export interface ImportPreview {
  filename: string;
  file_format: string;
  columns: string[];
  file_errors: string[];
  file_warnings: string[];
  total_rows: number;
  valid_count: number;
  rejected_count: number;
  duplicate_count: number;
  warning_count: number;
  rows: ImportRow[];
}

export interface ImportBatch {
  id: number;
  created_at: string;
  actor_role: string;
  filename: string;
  stored_path: string | null;
  file_format: string;
  mode: 'seed' | 'upload';
  status: 'completed' | 'failed';
  total_rows: number;
  imported_count: number;
  rejected_count: number;
  duplicate_count: number;
  warning_count: number;
  file_errors: string[];
  file_warnings: string[];
  rows?: ImportRow[];
}

export interface ValidationResult {
  test_id: string;
  test_case: string;
  category: string;
  input: string;
  expected: string;
  observed: string;
  passed: boolean;
  evidence: string;
  error_details: string | null;
}

export interface ValidationRun {
  id: number;
  created_at: string;
  actor_role: string;
  total: number;
  passed: number;
  failed: number;
  duration_ms: number;
  results?: ValidationResult[];
}

export interface ReviewerSummary {
  reviewer_role: ReviewerRole;
  label: string;
  summary: string;
  total: number;
  by_status: Record<Status, number>;
  workflow_actions: string[];
  permissions: string[];
  read_only: boolean;
}

export interface PermissionsDef {
  roles: { role: Role; label: string; kind: string; summary: string }[];
  actions: { action: string; description: string; roles: Record<Role, boolean> }[];
  transitions: WorkflowDef['transitions'];
}
