// Types for the database tables (kept in sync with supabase/migrations by hand).
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type UserRole = "admin" | "member";
export type StageKind = "open" | "won" | "lost";
export type FieldType = "text" | "number" | "date" | "dropdown";
export type ActivityType = "created" | "stage_change" | "field_edit" | "note" | "lost" | "revived";

type Table<Row, Insert, Update = Partial<Insert>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Profile = {
  id: string;
  email: string;
  full_name: string;
  role: UserRole;
  active: boolean;
  created_at: string;
};
export type AppSettings = { id: number; currency: string; timezone: string; updated_at: string };
export type Project = {
  id: string;
  name: string;
  is_demo: boolean;
  archived: boolean;
  created_by: string | null;
  created_at: string;
};
export type ProjectMember = { project_id: string; user_id: string; added_at: string };
export type Stage = { id: string; project_id: string; name: string; position: number; kind: StageKind; created_at: string };
export type CustomField = {
  id: string;
  project_id: string;
  key: string;
  label: string;
  type: FieldType;
  options: string[];
  position: number;
  created_at: string;
};
export type Lead = {
  id: string;
  project_id: string;
  stage_id: string;
  company_name: string;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  deal_value: number | null;
  source: string | null;
  tags: string[];
  owner_id: string | null;
  notes: string | null;
  next_step: string | null;
  next_follow_up: string | null;
  lost_reason: string | null;
  custom: Record<string, Json>;
  board_position: number;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  stage_changed_at: string;
};
export type Activity = {
  id: string;
  lead_id: string;
  project_id: string;
  actor_id: string | null;
  actor_name: string | null;
  type: ActivityType;
  body: string | null;
  data: Json;
  created_at: string;
};
export type DigestLog = { user_id: string; digest_date: string; item_count: number; sent_at: string };

export type Database = {
  public: {
    Tables: {
      profiles: Table<Profile, Pick<Profile, "id" | "email"> & Partial<Profile>>;
      app_settings: Table<AppSettings, Partial<AppSettings>>;
      projects: Table<Project, Pick<Project, "name"> & Partial<Project>>;
      project_members: Table<ProjectMember, Pick<ProjectMember, "project_id" | "user_id"> & Partial<ProjectMember>>;
      stages: Table<Stage, Pick<Stage, "project_id" | "name"> & Partial<Stage>>;
      custom_fields: Table<CustomField, Pick<CustomField, "project_id" | "key" | "label" | "type"> & Partial<CustomField>>;
      leads: Table<Lead, Pick<Lead, "project_id" | "stage_id" | "company_name"> & Partial<Lead>>;
      activities: Table<Activity, Pick<Activity, "lead_id" | "type"> & Partial<Activity>>;
      digest_log: Table<DigestLog, Pick<DigestLog, "user_id" | "digest_date"> & Partial<DigestLog>>;
    };
    Views: { [_ in never]: never };
    Functions: {
      is_active_user: { Args: Record<string, never>; Returns: boolean };
      is_admin: { Args: Record<string, never>; Returns: boolean };
      my_project_ids: { Args: Record<string, never>; Returns: string[] };
      delete_stage: { Args: { p_stage: string; p_move_to?: string | null }; Returns: undefined };
      reorder_stages: { Args: { p_project: string; p_ids: string[] }; Returns: undefined };
      reorder_custom_fields: { Args: { p_project: string; p_ids: string[] }; Returns: undefined };
      merge_lead_custom: { Args: { p_lead: string; p_changes: Json }; Returns: undefined };
    };
    Enums: {
      user_role: UserRole;
      stage_kind: StageKind;
      field_type: FieldType;
      activity_type: ActivityType;
    };
    CompositeTypes: { [_ in never]: never };
  };
};
