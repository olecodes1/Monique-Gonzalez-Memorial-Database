export type Role = 'superadmin' | 'conference_admin' | 'viewer';

export interface User {
  user_id: number;
  username: string;
  role: Role;
  full_name: string | null;
  email: string | null;
  conference_id: number | null;
  must_change_password: boolean;
}

export interface Conference {
  conference_id: number;
  conference_name: string;
}

export interface Meta {
  total: number;
  page: number;
  per_page: number;
  total_pages: number;
  has_prev: boolean;
  has_next: boolean;
}

export interface Member {
  member_id: number;
  member_no: string | null;
  conference_id: number | null;
  church_name: string | null;
  area_name: string | null;
  name: string;
  surname_name: string;
  preferred_name: string | null;
  gender: 'M' | 'F' | 'Other' | null;
  dob: string | null;
  contact: string | null;
  email: string | null;
  component: 'MB' | 'AS' | 'Y' | 'YA' | null;
  joined_ypd: 'Yes' | 'No' | null;
  full_member_of_church: 'Yes' | 'No' | null;
  robbed: 'Yes' | 'No';
  year_robbed: number | null;
  current_status: 'Active' | 'Inactive' | 'Deceased' | 'Unknown';
  profile_photo_path: string | null;
  notes: string | null;
  created_at?: string;
  updated_at?: string | null;
  deleted_at?: string | null;
  conference_name?: string | null;
}

export interface DeceasedDetails {
  detail_id: number;
  member_id: number;
  date_of_passing: string;
  place_of_passing: string | null;
  cause_of_passing: string | null;
  date_of_funeral: string | null;
  place_of_funeral: string | null;
  officiating_minister: string | null;
  age_at_passing: number | null;
  years_in_ypd: number | null;
  roles_held: string | null;
  achievements: string | null;
  tribute_summary: string | null;
  memorial_year: number | null;
  included_in_service: 'Yes' | 'No' | 'Pending';
}

export interface MediaItem {
  media_id: number;
  member_id: number;
  title: string;
  media_type: 'image' | 'video';
  category: string | null;
  caption: string | null;
  file_path: string;
  file_size_bytes: number | null;
  taken_date: string | null;
  uploaded_by: number | null;
  uploaded_at: string;
  name?: string;
  surname_name?: string;
}

export interface DocumentItem {
  document_id: number;
  member_id: number;
  document_type: string;
  title: string;
  description: string | null;
  file_path: string;
  file_size_bytes: number | null;
  uploaded_at: string;
  member_name?: string;
  member_surname?: string;
}

export interface Tribute {
  tribute_id: number;
  member_id: number;
  submitted_by_name: string;
  submitted_by_church: string | null;
  submitted_by_conference: string | null;
  relationship: string | null;
  tribute_text: string;
  is_approved: number | boolean;
  created_at: string;
  member_name?: string;
  member_surname?: string;
  profile_photo_path?: string | null;
}

export interface DeletedItem {
  deleted_id: number;
  entity_table: string;
  entity_id: number;
  source_path: string | null;
  data_json: string;
  deleted_by: number | null;
  deleted_at: string;
  restored_at: string | null;
  deleted_by_name: string | null;
}

export interface DashboardData {
  stats: {
    totalMembers: number;
    totalDeceased: number;
    pendingApproval: number;
    pendingTributes: number;
  };
  recentDeceased: {
    member_id: number;
    name: string;
    surname_name: string;
    conference_id: number | null;
    date_of_passing: string | null;
    included_in_service: string;
    conference_name: string | null;
  }[];
}

export interface ReportRecord {
  member_id: number;
  name: string;
  surname_name: string;
  preferred_name: string | null;
  dob: string | null;
  profile_photo_path: string | null;
  component: string | null;
  church_name: string | null;
  date_of_passing: string | null;
  age_at_passing: number | null;
  years_in_ypd: number | null;
  roles_held: string | null;
  achievements: string | null;
  tribute_summary: string | null;
  included_in_service: string;
  memorial_year: number | null;
  conference_name: string | null;
}

export interface ReportData {
  records: ReportRecord[];
  conferences: Conference[];
  years: number[];
  filters: { year: number; conference_id: number | null; component: string; status: string };
}

export interface SearchData {
  q: string;
  members: {
    member_id: number;
    name: string;
    surname_name: string;
    current_status: string;
    church_name: string | null;
    profile_photo_path: string | null;
    conference_name: string | null;
  }[];
  tributes: {
    tribute_id: number;
    tribute_text: string;
    submitted_by_name: string;
    member_id: number;
    member_name: string;
    member_surname: string;
  }[];
  documents: {
    document_id: number;
    title: string;
    document_type: string;
    member_id: number;
    member_name: string;
    member_surname: string;
  }[];
}
