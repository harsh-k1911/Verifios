export type Role = 'student' | 'ino' | 'officer' | 'admin';

export type RequestStatus =
  | 'pending'
  | 'under_review'
  | 'verified'
  | 'rejected'
  | 'more_info_required';

export type AttestationStatus = 'active' | 'revoked';

export interface Profile {
  id: string;
  full_name: string;
  email: string | null;
  role: Role;
  apaar_id: string | null;
  home_state_code: string | null;
}

export interface State { code: string; name: string }

export interface Institution {
  id: string;
  aishe_code: string;
  name: string;
  state_code: string;
  district: string;
  city: string;
}

export interface Scheme {
  id: string;
  name: string;
  home_state_code: string;
  authority_name: string;
  description: string | null;
}

export interface VerificationRequest {
  id: string;
  student_id: string;
  institution_id: string;
  scheme_id: string;
  home_state_code: string;
  enrollment_no: string;
  course: string;
  academic_year: string;
  status: RequestStatus;
  remarks: string | null;
  created_at: string;
  updated_at: string;
  institutions?: Pick<Institution, 'name' | 'aishe_code' | 'state_code' | 'city'>;
  schemes?: Pick<Scheme, 'name' | 'authority_name'>;
  profiles?: Pick<Profile, 'full_name' | 'email' | 'apaar_id'>;
}

export interface Attestation {
  id: string;
  request_id: string;
  student_id: string;
  institution_id: string;
  academic_year: string;
  course: string;
  year_of_study: number;
  admission_date: string;
  study_mode: 'regular' | 'distance';
  fee_charged: number;
  attendance_pct: number;
  is_hosteller: boolean;
  status: AttestationStatus;
  issued_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
}

export interface DocumentRow {
  id: string;
  request_id: string;
  doc_type: string;
  storage_path: string;
  uploaded_at: string;
}

export interface RequestEvent {
  id: number;
  request_id: string;
  event: string;
  from_status: RequestStatus | null;
  to_status: RequestStatus | null;
  note: string | null;
  created_at: string;
}

export interface VerifyResult {
  attestation_id: string;
  status: AttestationStatus;
  student_name: string;
  institution_name: string;
  institution_aishe: string;
  institution_state: string;
  course: string;
  academic_year: string;
  year_of_study: number;
  attendance_pct: number;
  issued_at: string;
  revoked_at: string | null;
  revoke_reason: string | null;
}

export const STATUS_LABEL: Record<RequestStatus, string> = {
  pending: 'Pending',
  under_review: 'Under Review',
  verified: 'Verified',
  rejected: 'Rejected',
  more_info_required: 'More Info Required',
};

/** QR payload format: veridex:att:<uuid> */
export const QR_PREFIX = 'veridex:att:';
export function parseQr(data: string): string | null {
  const raw = data.trim().startsWith(QR_PREFIX) ? data.trim().slice(QR_PREFIX.length) : data.trim();
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(raw) ? raw : null;
}

export function currentAcademicYear(d = new Date()): string {
  const y = d.getMonth() >= 5 ? d.getFullYear() : d.getFullYear() - 1; // session starts ~June
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
}

export function fmtDate(iso: string): string {
  return new Date(iso).toLocaleString('en-IN', {
    day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}
