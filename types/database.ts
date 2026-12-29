
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "activity_log": {
                  Row: {
                    "action": string,"actor_email": string | null,"at": string,"cycle_id": string | null,"details": NonNullable<Json>,"entity": string,"entity_id": string | null,"event_id": string | null,"id": number
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_email"?: string | null,"at"?: string,"cycle_id"?: string | null,"details"?: NonNullable<Json>,"entity": string,"entity_id"?: string | null,"event_id"?: string | null,"id"?: never
                  }
                  Update: {
                    "action"?: string,"actor_email"?: string | null,"at"?: string,"cycle_id"?: string | null,"details"?: NonNullable<Json>,"entity"?: string,"entity_id"?: string | null,"event_id"?: string | null,"id"?: never
                  }
                  Relationships: [
                    
                  ]
                },"app_feedback": {
                  Row: {
                    "created_at": string,"done_at": string | null,"done_by": string | null,"id": string,"kind": string,"message": string,"page": string,"profile_id": string,"roles": (Database["public"]['Enums']["app_role"])[]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"done_at"?: string | null,"done_by"?: string | null,"id"?: string,"kind"?: string,"message": string,"page"?: string,"profile_id": string,"roles"?: (Database["public"]['Enums']["app_role"])[]
                  }
                  Update: {
                    "created_at"?: string,"done_at"?: string | null,"done_by"?: string | null,"id"?: string,"kind"?: string,"message"?: string,"page"?: string,"profile_id"?: string,"roles"?: (Database["public"]['Enums']["app_role"])[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "app_feedback_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"app_settings": {
                  Row: {
                    "key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"assignment_drop_reasons": {
                  Row: {
                    "assignment_id": string,"created_at": string,"event_id": string,"reason": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id": string,"created_at"?: string,"event_id": string,"reason": string
                  }
                  Update: {
                    "assignment_id"?: string,"created_at"?: string,"event_id"?: string,"reason"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignment_drop_reasons_assignment_id_fkey"
      columns: ["assignment_id"]
isOneToOne: true
      referencedRelation: "assignments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignment_drop_reasons_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"assignments": {
                  Row: {
                    "created_at": string,"created_by": string | null,"dropped_at": string | null,"event_id": string,"id": string,"profile_id": string,"role": string,"source": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"dropped_at"?: string | null,"event_id": string,"id"?: string,"profile_id": string,"role": string,"source"?: string,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"dropped_at"?: string | null,"event_id"?: string,"id"?: string,"profile_id"?: string,"role"?: string,"source"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignments_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance_lists": {
                  Row: {
                    "created_at": string,"event_id": string,"headcount": number | null,"public_token": string,"risk_notice": string | null,"signed_off_at": string | null,"signed_off_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"headcount"?: number | null,"public_token"?: string,"risk_notice"?: string | null,"signed_off_at"?: string | null,"signed_off_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"headcount"?: number | null,"public_token"?: string,"risk_notice"?: string | null,"signed_off_at"?: string | null,"signed_off_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_lists_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance_reports": {
                  Row: {
                    "assignment_id": string,"event_id": string,"note": string | null,"outcome": string,"profile_id": string,"reported_at": string,"reported_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignment_id": string,"event_id": string,"note"?: string | null,"outcome": string,"profile_id": string,"reported_at"?: string,"reported_by": string
                  }
                  Update: {
                    "assignment_id"?: string,"event_id"?: string,"note"?: string | null,"outcome"?: string,"profile_id"?: string,"reported_at"?: string,"reported_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_reports_assignment_id_fkey"
      columns: ["assignment_id"]
isOneToOne: true
      referencedRelation: "assignments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_reports_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_reports_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"backup_runs": {
                  Row: {
                    "error": string | null,"files": number,"finished_at": string | null,"folder_url": string | null,"id": number,"rows_total": number,"started_at": string,"status": string,"tables": number,"targets": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "error"?: string | null,"files"?: number,"finished_at"?: string | null,"folder_url"?: string | null,"id"?: never,"rows_total"?: number,"started_at"?: string,"status"?: string,"tables"?: number,"targets"?: (string)[]
                  }
                  Update: {
                    "error"?: string | null,"files"?: number,"finished_at"?: string | null,"folder_url"?: string | null,"id"?: never,"rows_total"?: number,"started_at"?: string,"status"?: string,"tables"?: number,"targets"?: (string)[]
                  }
                  Relationships: [
                    
                  ]
                },"big_event_applications": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"event_id": string,"note": string,"profile_id": string,"status": string,"updated_at": string,"wants": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"event_id": string,"note"?: string,"profile_id": string,"status"?: string,"updated_at"?: string,"wants"?: string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"event_id"?: string,"note"?: string,"profile_id"?: string,"status"?: string,"updated_at"?: string,"wants"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "big_event_applications_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "big_event_applications_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"big_event_calls": {
                  Row: {
                    "audience": string,"closed_at": string | null,"closes_at": string | null,"event_id": string,"message": string,"opened_at": string,"opened_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: string,"closed_at"?: string | null,"closes_at"?: string | null,"event_id": string,"message"?: string,"opened_at"?: string,"opened_by"?: string | null
                  }
                  Update: {
                    "audience"?: string,"closed_at"?: string | null,"closes_at"?: string | null,"event_id"?: string,"message"?: string,"opened_at"?: string,"opened_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "big_event_calls_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"big_event_invites": {
                  Row: {
                    "event_id": string,"invited_at": string,"invited_by": string | null,"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"invited_at"?: string,"invited_by"?: string | null,"profile_id": string
                  }
                  Update: {
                    "event_id"?: string,"invited_at"?: string,"invited_by"?: string | null,"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "big_event_invites_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "big_event_invites_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"calendar_feeds": {
                  Row: {
                    "created_at": string,"last_used_at": string | null,"profile_id": string,"token_hash": string,"token_prefix": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"last_used_at"?: string | null,"profile_id": string,"token_hash": string,"token_prefix": string
                  }
                  Update: {
                    "created_at"?: string,"last_used_at"?: string | null,"profile_id"?: string,"token_hash"?: string,"token_prefix"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "calendar_feeds_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"cancellation_requests": {
                  Row: {
                    "decided_at": string | null,"decided_by": string | null,"decision": string | null,"decision_note": string | null,"event_id": string,"id": string,"reason": string,"requested_at": string,"requested_by": string
                  }
                  ComputedFields: never
                  Insert: {
                    "decided_at"?: string | null,"decided_by"?: string | null,"decision"?: string | null,"decision_note"?: string | null,"event_id": string,"id"?: string,"reason": string,"requested_at"?: string,"requested_by": string
                  }
                  Update: {
                    "decided_at"?: string | null,"decided_by"?: string | null,"decision"?: string | null,"decision_note"?: string | null,"event_id"?: string,"id"?: string,"reason"?: string,"requested_at"?: string,"requested_by"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cancellation_requests_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"cash_box_changes": {
                  Row: {
                    "box_id": string,"cash_report_id": string | null,"cents_after": number,"cents_before": number,"counts": NonNullable<Json>,"created_at": string,"created_by": string | null,"id": string,"kind": string,"note": string
                  }
                  ComputedFields: never
                  Insert: {
                    "box_id": string,"cash_report_id"?: string | null,"cents_after": number,"cents_before": number,"counts"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"note"?: string
                  }
                  Update: {
                    "box_id"?: string,"cash_report_id"?: string | null,"cents_after"?: number,"cents_before"?: number,"counts"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"note"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_box_changes_box_id_fkey"
      columns: ["box_id"]
isOneToOne: false
      referencedRelation: "cash_boxes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_box_changes_cash_report_id_fkey"
      columns: ["cash_report_id"]
isOneToOne: false
      referencedRelation: "cash_reports"
      referencedColumns: ["id"]
    }
                  ]
                },"cash_boxes": {
                  Row: {
                    "cents": number,"counts": NonNullable<Json>,"created_at": string,"created_by": string | null,"default_for": string | null,"id": string,"name": string,"position": number,"removed_at": string | null,"removed_by": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cents"?: number,"counts"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"default_for"?: string | null,"id"?: string,"name": string,"position"?: number,"removed_at"?: string | null,"removed_by"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "cents"?: number,"counts"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"default_for"?: string | null,"id"?: string,"name"?: string,"position"?: number,"removed_at"?: string | null,"removed_by"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"cash_reports": {
                  Row: {
                    "card_price_external_cents": number | null,"card_price_internal_cents": number | null,"cash_box_id": string,"checked_at": string | null,"checked_by": string | null,"closed_at": string | null,"closed_by": string | null,"closing_cents": number | null,"closing_counted_at": string | null,"closing_counted_by": string | null,"closing_counts": NonNullable<Json>,"created_at": string,"created_by": string | null,"esncards_external": number,"esncards_internal": number,"event_id": string | null,"id": string,"internal_event_id": string | null,"note": string,"opening_cents": number | null,"opening_counted_at": string | null,"opening_counted_by": string | null,"opening_counts": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "card_price_external_cents"?: number | null,"card_price_internal_cents"?: number | null,"cash_box_id": string,"checked_at"?: string | null,"checked_by"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"closing_cents"?: number | null,"closing_counted_at"?: string | null,"closing_counted_by"?: string | null,"closing_counts"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"esncards_external"?: number,"esncards_internal"?: number,"event_id"?: string | null,"id"?: string,"internal_event_id"?: string | null,"note"?: string,"opening_cents"?: number | null,"opening_counted_at"?: string | null,"opening_counted_by"?: string | null,"opening_counts"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "card_price_external_cents"?: number | null,"card_price_internal_cents"?: number | null,"cash_box_id"?: string,"checked_at"?: string | null,"checked_by"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"closing_cents"?: number | null,"closing_counted_at"?: string | null,"closing_counted_by"?: string | null,"closing_counts"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"esncards_external"?: number,"esncards_internal"?: number,"event_id"?: string | null,"id"?: string,"internal_event_id"?: string | null,"note"?: string,"opening_cents"?: number | null,"opening_counted_at"?: string | null,"opening_counted_by"?: string | null,"opening_counts"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cash_reports_cash_box_id_fkey"
      columns: ["cash_box_id"]
isOneToOne: false
      referencedRelation: "cash_boxes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_reports_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cash_reports_internal_event_id_fkey"
      columns: ["internal_event_id"]
isOneToOne: true
      referencedRelation: "internal_events"
      referencedColumns: ["id"]
    }
                  ]
                },"comms_todos": {
                  Row: {
                    "assignee_email": string | null,"created_at": string,"created_by": string | null,"done_at": string | null,"done_by": string | null,"due_at": string,"event_id": string | null,"id": string,"note": string,"updated_at": string,"what": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignee_email"?: string | null,"created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"done_by"?: string | null,"due_at": string,"event_id"?: string | null,"id"?: string,"note"?: string,"updated_at"?: string,"what": string
                  }
                  Update: {
                    "assignee_email"?: string | null,"created_at"?: string,"created_by"?: string | null,"done_at"?: string | null,"done_by"?: string | null,"due_at"?: string,"event_id"?: string | null,"id"?: string,"note"?: string,"updated_at"?: string,"what"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "comms_todos_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"description_versions": {
                  Row: {
                    "created_at": string,"created_by": string | null,"event_id": string,"fields": NonNullable<Json>,"id": number,"kind": string,"text": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"event_id": string,"fields": NonNullable<Json>,"id"?: never,"kind": string,"text"?: string | null,"version": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"event_id"?: string,"fields"?: NonNullable<Json>,"id"?: never,"kind"?: string,"text"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "description_versions_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"descriptions": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"approved_fields": Json | null,"approved_text": string | null,"event_id": string,"fields": NonNullable<Json>,"publish_requested_at": string | null,"published_at": string | null,"published_by": string | null,"published_message_name": string | null,"published_text": string | null,"status": string,"submitted_at": string | null,"submitted_by": string | null,"updated_at": string,"updated_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"approved_fields"?: Json | null,"approved_text"?: string | null,"event_id": string,"fields"?: NonNullable<Json>,"publish_requested_at"?: string | null,"published_at"?: string | null,"published_by"?: string | null,"published_message_name"?: string | null,"published_text"?: string | null,"status"?: string,"submitted_at"?: string | null,"submitted_by"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"approved_fields"?: Json | null,"approved_text"?: string | null,"event_id"?: string,"fields"?: NonNullable<Json>,"publish_requested_at"?: string | null,"published_at"?: string | null,"published_by"?: string | null,"published_message_name"?: string | null,"published_text"?: string | null,"status"?: string,"submitted_at"?: string | null,"submitted_by"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "descriptions_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"drive_claims": {
                  Row: {
                    "claim_key": string,"expires_at": string,"holder": string | null,"token": string
                  }
                  ComputedFields: never
                  Insert: {
                    "claim_key": string,"expires_at": string,"holder"?: string | null,"token": string
                  }
                  Update: {
                    "claim_key"?: string,"expires_at"?: string,"holder"?: string | null,"token"?: string
                  }
                  Relationships: [
                    
                  ]
                },"drive_containers": {
                  Row: {
                    "created_at": string,"folder_id": string | null,"path": string,"reserved_id": string | null,"root_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"folder_id"?: string | null,"path": string,"reserved_id"?: string | null,"root_id": string
                  }
                  Update: {
                    "created_at"?: string,"folder_id"?: string | null,"path"?: string,"reserved_id"?: string | null,"root_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"drive_copies": {
                  Row: {
                    "event_id": string,"folder_id": string,"source_id": string,"started_at": string,"target_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"folder_id": string,"source_id": string,"started_at"?: string,"target_id"?: string | null
                  }
                  Update: {
                    "event_id"?: string,"folder_id"?: string,"source_id"?: string,"started_at"?: string,"target_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "drive_copies_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"drive_old_exports": {
                  Row: {
                    "event_id": string,"file_id": string,"folder_id": string | null,"folder_path": string | null,"found_at": string,"kind": string,"settled_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"file_id": string,"folder_id"?: string | null,"folder_path"?: string | null,"found_at"?: string,"kind": string,"settled_at"?: string | null
                  }
                  Update: {
                    "event_id"?: string,"file_id"?: string,"folder_id"?: string | null,"folder_path"?: string | null,"found_at"?: string,"kind"?: string,"settled_at"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"drive_series": {
                  Row: {
                    "category": string,"created_at": string,"created_by": string | null,"folder_choice": string | null,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"created_at"?: string,"created_by"?: string | null,"folder_choice"?: string | null,"id"?: string,"name": string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"created_by"?: string | null,"folder_choice"?: string | null,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"esn_access_tokens": {
                  Row: {
                    "created_at": string,"expires_at": string,"id": string,"label": string,"last_used_at": string | null,"profile_id": string,"revoked_at": string | null,"token_hash": string,"token_prefix": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_at": string,"id"?: string,"label": string,"last_used_at"?: string | null,"profile_id": string,"revoked_at"?: string | null,"token_hash": string,"token_prefix": string
                  }
                  Update: {
                    "created_at"?: string,"expires_at"?: string,"id"?: string,"label"?: string,"last_used_at"?: string | null,"profile_id"?: string,"revoked_at"?: string | null,"token_hash"?: string,"token_prefix"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "esn_access_tokens_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"esn_uploads": {
                  Row: {
                    "activity_url": string,"event_id": string,"uploaded_at": string,"uploaded_by": string,"via": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activity_url": string,"event_id": string,"uploaded_at"?: string,"uploaded_by": string,"via": string
                  }
                  Update: {
                    "activity_url"?: string,"event_id"?: string,"uploaded_at"?: string,"uploaded_by"?: string,"via"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "esn_uploads_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_budgets": {
                  Row: {
                    "costs": NonNullable<Json>,"esncard_price_cents": number | null,"event_id": string,"expected_income_cents": number,"expected_participants": number | null,"price_cents": number | null,"reason": string,"remarks": string,"reviewed_at": string | null,"reviewed_by": string | null,"status": string,"submitted_at": string | null,"submitted_by": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "costs"?: NonNullable<Json>,"esncard_price_cents"?: number | null,"event_id": string,"expected_income_cents"?: number,"expected_participants"?: number | null,"price_cents"?: number | null,"reason"?: string,"remarks"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"submitted_at"?: string | null,"submitted_by"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "costs"?: NonNullable<Json>,"esncard_price_cents"?: number | null,"event_id"?: string,"expected_income_cents"?: number,"expected_participants"?: number | null,"price_cents"?: number | null,"reason"?: string,"remarks"?: string,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: string,"submitted_at"?: string | null,"submitted_by"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_budgets_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_categories": {
                  Row: {
                    "active": boolean,"created_at": string,"emoji": string,"esn_type": string | null,"family": string,"id": string,"keywords": string,"name": string,"sort": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"emoji"?: string,"esn_type"?: string | null,"family"?: string,"id"?: string,"keywords"?: string,"name": string,"sort"?: number
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"emoji"?: string,"esn_type"?: string | null,"family"?: string,"id"?: string,"keywords"?: string,"name"?: string,"sort"?: number
                  }
                  Relationships: [
                    
                  ]
                },"event_chat_members": {
                  Row: {
                    "added_at": string,"email": string,"event_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"email": string,"event_id": string
                  }
                  Update: {
                    "added_at"?: string,"email"?: string,"event_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_chat_members_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_chat_status": {
                  Row: {
                    "content_hash": string,"event_id": string,"message_name": string,"pinned": boolean,"posted_as": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_hash": string,"event_id": string,"message_name": string,"pinned"?: boolean,"posted_as"?: string,"updated_at"?: string
                  }
                  Update: {
                    "content_hash"?: string,"event_id"?: string,"message_name"?: string,"pinned"?: boolean,"posted_as"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_chat_status_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_feedback": {
                  Row: {
                    "anonymised_at": string | null,"attendee_key": string | null,"created_at": string,"event_id": string,"id": string,"improve_text": string | null,"participant_id": string | null,"rating": number,"updated_at": string,"verified": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "anonymised_at"?: string | null,"attendee_key"?: string | null,"created_at"?: string,"event_id": string,"id"?: string,"improve_text"?: string | null,"participant_id"?: string | null,"rating": number,"updated_at"?: string,"verified"?: boolean
                  }
                  Update: {
                    "anonymised_at"?: string | null,"attendee_key"?: string | null,"created_at"?: string,"event_id"?: string,"id"?: string,"improve_text"?: string | null,"participant_id"?: string | null,"rating"?: number,"updated_at"?: string,"verified"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_feedback_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_feedback_participant_id_fkey"
      columns: ["participant_id"]
isOneToOne: false
      referencedRelation: "participants"
      referencedColumns: ["id"]
    }
                  ]
                },"event_formats": {
                  Row: {
                    "active": boolean,"album_type": string | null,"category_id": string | null,"created_at": string,"created_by": string | null,"drive_series_id": string | null,"helpers_needed": number,"id": string,"location": string | null,"meeting_point": string | null,"merged_into": string | null,"name": string,"type": Database["public"]['Enums']["event_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"album_type"?: string | null,"category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"drive_series_id"?: string | null,"helpers_needed"?: number,"id"?: string,"location"?: string | null,"meeting_point"?: string | null,"merged_into"?: string | null,"name": string,"type"?: Database["public"]['Enums']["event_type"]
                  }
                  Update: {
                    "active"?: boolean,"album_type"?: string | null,"category_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"drive_series_id"?: string | null,"helpers_needed"?: number,"id"?: string,"location"?: string | null,"meeting_point"?: string | null,"merged_into"?: string | null,"name"?: string,"type"?: Database["public"]['Enums']["event_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_formats_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "event_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_formats_drive_series_id_fkey"
      columns: ["drive_series_id"]
isOneToOne: false
      referencedRelation: "drive_series"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_formats_merged_into_fkey"
      columns: ["merged_into"]
isOneToOne: false
      referencedRelation: "event_formats"
      referencedColumns: ["id"]
    }
                  ]
                },"event_ideas": {
                  Row: {
                    "category_id": string | null,"created_at": string,"decided_by": string | null,"decision_note": string | null,"event_id": string | null,"format_id": string | null,"helpers_needed": number,"id": string,"ocs_needed": number,"pitch": string,"proposed_date": string,"proposer_id": string,"status": string,"title": string,"type_suggestion": Database["public"]['Enums']["event_type"] | null,"updated_at": string,"wants_to_oc": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "category_id"?: string | null,"created_at"?: string,"decided_by"?: string | null,"decision_note"?: string | null,"event_id"?: string | null,"format_id"?: string | null,"helpers_needed"?: number,"id"?: string,"ocs_needed"?: number,"pitch"?: string,"proposed_date": string,"proposer_id"?: string,"status"?: string,"title": string,"type_suggestion"?: Database["public"]['Enums']["event_type"] | null,"updated_at"?: string,"wants_to_oc"?: boolean
                  }
                  Update: {
                    "category_id"?: string | null,"created_at"?: string,"decided_by"?: string | null,"decision_note"?: string | null,"event_id"?: string | null,"format_id"?: string | null,"helpers_needed"?: number,"id"?: string,"ocs_needed"?: number,"pitch"?: string,"proposed_date"?: string,"proposer_id"?: string,"status"?: string,"title"?: string,"type_suggestion"?: Database["public"]['Enums']["event_type"] | null,"updated_at"?: string,"wants_to_oc"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_ideas_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "event_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_ideas_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_ideas_format_id_fkey"
      columns: ["format_id"]
isOneToOne: false
      referencedRelation: "event_formats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_ideas_proposer_id_fkey"
      columns: ["proposer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_photo_folders": {
                  Row: {
                    "allow_namesake": boolean,"app_named_id": string | null,"candidate_id": string | null,"candidate_url": string | null,"check_asked_at": string | null,"checked_at": string | null,"count_error": string | null,"counted_at": string | null,"created_at": string,"drive_problem": string | null,"event_id": string,"folder_id": string | null,"folder_path": string | null,"folder_url": string | null,"marked_uploaded_at": string | null,"marked_uploaded_by": string | null,"no_photos_at": string | null,"no_photos_by": string | null,"no_photos_reason": string | null,"parent_id": string | null,"photo_count": number | null,"replaced_ids": (string)[],"reserved_id": string | null,"updated_at": string,"wanted_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_namesake"?: boolean,"app_named_id"?: string | null,"candidate_id"?: string | null,"candidate_url"?: string | null,"check_asked_at"?: string | null,"checked_at"?: string | null,"count_error"?: string | null,"counted_at"?: string | null,"created_at"?: string,"drive_problem"?: string | null,"event_id": string,"folder_id"?: string | null,"folder_path"?: string | null,"folder_url"?: string | null,"marked_uploaded_at"?: string | null,"marked_uploaded_by"?: string | null,"no_photos_at"?: string | null,"no_photos_by"?: string | null,"no_photos_reason"?: string | null,"parent_id"?: string | null,"photo_count"?: number | null,"replaced_ids"?: (string)[],"reserved_id"?: string | null,"updated_at"?: string,"wanted_name"?: string | null
                  }
                  Update: {
                    "allow_namesake"?: boolean,"app_named_id"?: string | null,"candidate_id"?: string | null,"candidate_url"?: string | null,"check_asked_at"?: string | null,"checked_at"?: string | null,"count_error"?: string | null,"counted_at"?: string | null,"created_at"?: string,"drive_problem"?: string | null,"event_id"?: string,"folder_id"?: string | null,"folder_path"?: string | null,"folder_url"?: string | null,"marked_uploaded_at"?: string | null,"marked_uploaded_by"?: string | null,"no_photos_at"?: string | null,"no_photos_by"?: string | null,"no_photos_reason"?: string | null,"parent_id"?: string | null,"photo_count"?: number | null,"replaced_ids"?: (string)[],"reserved_id"?: string | null,"updated_at"?: string,"wanted_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_photo_folders_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_playbooks": {
                  Row: {
                    "copied_from": string | null,"created_at": string,"created_by": string | null,"event_id": string,"materials": NonNullable<Json>,"notes": string,"prep": NonNullable<Json>,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "copied_from"?: string | null,"created_at"?: string,"created_by"?: string | null,"event_id": string,"materials"?: NonNullable<Json>,"notes"?: string,"prep"?: NonNullable<Json>,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "copied_from"?: string | null,"created_at"?: string,"created_by"?: string | null,"event_id"?: string,"materials"?: NonNullable<Json>,"notes"?: string,"prep"?: NonNullable<Json>,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_playbooks_copied_from_fkey"
      columns: ["copied_from"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_playbooks_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_reports": {
                  Row: {
                    "access_needs": boolean,"access_note": string,"contacts": string,"could_be_better": string,"created_at": string,"created_by": string | null,"event_id": string,"goals_reached": boolean,"helpers_recommended": number | null,"intl_participants": number,"local_participants": number,"money_note": string,"organizers": number,"recommendations": string,"updated_at": string,"updated_by": string | null,"verdict": string | null,"went_well": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access_needs"?: boolean,"access_note"?: string,"contacts"?: string,"could_be_better"?: string,"created_at"?: string,"created_by"?: string | null,"event_id": string,"goals_reached"?: boolean,"helpers_recommended"?: number | null,"intl_participants": number,"local_participants"?: number,"money_note"?: string,"organizers": number,"recommendations"?: string,"updated_at"?: string,"updated_by"?: string | null,"verdict"?: string | null,"went_well": string
                  }
                  Update: {
                    "access_needs"?: boolean,"access_note"?: string,"contacts"?: string,"could_be_better"?: string,"created_at"?: string,"created_by"?: string | null,"event_id"?: string,"goals_reached"?: boolean,"helpers_recommended"?: number | null,"intl_participants"?: number,"local_participants"?: number,"money_note"?: string,"organizers"?: number,"recommendations"?: string,"updated_at"?: string,"updated_by"?: string | null,"verdict"?: string | null,"went_well"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_reports_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_series": {
                  Row: {
                    "created_at": string,"id": string,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"title": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"event_series_text_decisions": {
                  Row: {
                    "decided_at": string,"decided_by": string | null,"event_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "decided_at"?: string,"decided_by"?: string | null,"event_id": string
                  }
                  Update: {
                    "decided_at"?: string,"decided_by"?: string | null,"event_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_series_text_decisions_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_series_texts": {
                  Row: {
                    "fields": NonNullable<Json>,"format_id": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "fields": NonNullable<Json>,"format_id": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "fields"?: NonNullable<Json>,"format_id"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_series_texts_format_id_fkey"
      columns: ["format_id"]
isOneToOne: true
      referencedRelation: "event_formats"
      referencedColumns: ["id"]
    }
                  ]
                },"event_stats": {
                  Row: {
                    "answer": string,"event_id": string,"question": string,"total": number
                  }
                  ComputedFields: never
                  Insert: {
                    "answer": string,"event_id": string,"question": string,"total"?: number
                  }
                  Update: {
                    "answer"?: string,"event_id"?: string,"question"?: string,"total"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_stats_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "attendance_lists"
      referencedColumns: ["event_id"]
    },{
      foreignKeyName: "event_stats_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "event_attendance_stats"
      referencedColumns: ["event_id"]
    }
                  ]
                },"event_workspaces": {
                  Row: {
                    "allow_namesake": boolean,"asked_for": boolean,"candidate_id": string | null,"candidate_url": string | null,"copied_at": string | null,"copied_from": string | null,"copy_left_out": number,"copy_unclear": number,"created_at": string,"description_doc_id": string | null,"drive_problem": string | null,"event_id": string,"file_problems": NonNullable<Json>,"files": NonNullable<Json>,"folder_id": string | null,"folder_path": string | null,"folder_url": string | null,"info_doc_id": string | null,"parent_id": string | null,"pending_files": NonNullable<Json>,"photos_error": string | null,"photos_folder_id": string | null,"photos_shortcut_id": string | null,"plan_doc_id": string | null,"plan_found": NonNullable<Json>,"plan_ignored": (string)[],"replaced_ids": (string)[],"reserved_id": string | null,"series_id": string | null,"sync_error": string | null,"synced_at": string | null,"updated_at": string,"wanted_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_namesake"?: boolean,"asked_for"?: boolean,"candidate_id"?: string | null,"candidate_url"?: string | null,"copied_at"?: string | null,"copied_from"?: string | null,"copy_left_out"?: number,"copy_unclear"?: number,"created_at"?: string,"description_doc_id"?: string | null,"drive_problem"?: string | null,"event_id": string,"file_problems"?: NonNullable<Json>,"files"?: NonNullable<Json>,"folder_id"?: string | null,"folder_path"?: string | null,"folder_url"?: string | null,"info_doc_id"?: string | null,"parent_id"?: string | null,"pending_files"?: NonNullable<Json>,"photos_error"?: string | null,"photos_folder_id"?: string | null,"photos_shortcut_id"?: string | null,"plan_doc_id"?: string | null,"plan_found"?: NonNullable<Json>,"plan_ignored"?: (string)[],"replaced_ids"?: (string)[],"reserved_id"?: string | null,"series_id"?: string | null,"sync_error"?: string | null,"synced_at"?: string | null,"updated_at"?: string,"wanted_name"?: string | null
                  }
                  Update: {
                    "allow_namesake"?: boolean,"asked_for"?: boolean,"candidate_id"?: string | null,"candidate_url"?: string | null,"copied_at"?: string | null,"copied_from"?: string | null,"copy_left_out"?: number,"copy_unclear"?: number,"created_at"?: string,"description_doc_id"?: string | null,"drive_problem"?: string | null,"event_id"?: string,"file_problems"?: NonNullable<Json>,"files"?: NonNullable<Json>,"folder_id"?: string | null,"folder_path"?: string | null,"folder_url"?: string | null,"info_doc_id"?: string | null,"parent_id"?: string | null,"pending_files"?: NonNullable<Json>,"photos_error"?: string | null,"photos_folder_id"?: string | null,"photos_shortcut_id"?: string | null,"plan_doc_id"?: string | null,"plan_found"?: NonNullable<Json>,"plan_ignored"?: (string)[],"replaced_ids"?: (string)[],"reserved_id"?: string | null,"series_id"?: string | null,"sync_error"?: string | null,"synced_at"?: string | null,"updated_at"?: string,"wanted_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_workspaces_copied_from_fkey"
      columns: ["copied_from"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_workspaces_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "event_workspaces_series_id_fkey"
      columns: ["series_id"]
isOneToOne: false
      referencedRelation: "drive_series"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "address_city": string | null,"address_country": string,"address_postal_code": string | null,"address_street": string | null,"archive_ref": string | null,"audience": string,"big": boolean | null,"cancel_reason": string | null,"cancellation_noted_at": string | null,"cancellation_noted_by": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"capacity": number | null,"category_id": string | null,"chat_space_name": string | null,"chat_space_requested_at": string | null,"chat_space_url": string | null,"cover_image_path": string | null,"created_at": string,"created_by": string | null,"cycle_id": string | null,"description_deadline": string | null,"ends_at": string | null,"format_id": string | null,"helpers_needed": number,"id": string,"location": string | null,"meeting_city": string | null,"meeting_country": string,"meeting_point": string | null,"meeting_postal_code": string | null,"meeting_street": string | null,"meeting_time": string | null,"non_crucial": boolean,"ocs_needed": number,"pretix_set_at": string | null,"pretix_set_by": string | null,"pretix_slug": string | null,"pretix_url": string | null,"price_cents": number | null,"proposed_by": string | null,"public_hidden": boolean,"series_id": string | null,"slug": string,"source": string,"starts_at": string,"status": Database["public"]['Enums']["event_status"],"title": string,"type": Database["public"]['Enums']["event_type"],"understaffed_decided_at": string | null,"understaffed_decided_by": string | null,"understaffed_decision": string | null,"updated_at": string,"visibility": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_city"?: string | null,"address_country"?: string,"address_postal_code"?: string | null,"address_street"?: string | null,"archive_ref"?: string | null,"audience"?: string,"big"?: boolean | null,"cancel_reason"?: string | null,"cancellation_noted_at"?: string | null,"cancellation_noted_by"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"capacity"?: number | null,"category_id"?: string | null,"chat_space_name"?: string | null,"chat_space_requested_at"?: string | null,"chat_space_url"?: string | null,"cover_image_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"cycle_id"?: string | null,"description_deadline"?: string | null,"ends_at"?: string | null,"format_id"?: string | null,"helpers_needed"?: number,"id"?: string,"location"?: string | null,"meeting_city"?: string | null,"meeting_country"?: string,"meeting_point"?: string | null,"meeting_postal_code"?: string | null,"meeting_street"?: string | null,"meeting_time"?: string | null,"non_crucial"?: boolean,"ocs_needed"?: number,"pretix_set_at"?: string | null,"pretix_set_by"?: string | null,"pretix_slug"?: string | null,"pretix_url"?: string | null,"price_cents"?: number | null,"proposed_by"?: string | null,"public_hidden"?: boolean,"series_id"?: string | null,"slug"?: string,"source"?: string,"starts_at": string,"status"?: Database["public"]['Enums']["event_status"],"title": string,"type"?: Database["public"]['Enums']["event_type"],"understaffed_decided_at"?: string | null,"understaffed_decided_by"?: string | null,"understaffed_decision"?: string | null,"updated_at"?: string,"visibility"?: string
                  }
                  Update: {
                    "address_city"?: string | null,"address_country"?: string,"address_postal_code"?: string | null,"address_street"?: string | null,"archive_ref"?: string | null,"audience"?: string,"big"?: boolean | null,"cancel_reason"?: string | null,"cancellation_noted_at"?: string | null,"cancellation_noted_by"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"capacity"?: number | null,"category_id"?: string | null,"chat_space_name"?: string | null,"chat_space_requested_at"?: string | null,"chat_space_url"?: string | null,"cover_image_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"cycle_id"?: string | null,"description_deadline"?: string | null,"ends_at"?: string | null,"format_id"?: string | null,"helpers_needed"?: number,"id"?: string,"location"?: string | null,"meeting_city"?: string | null,"meeting_country"?: string,"meeting_point"?: string | null,"meeting_postal_code"?: string | null,"meeting_street"?: string | null,"meeting_time"?: string | null,"non_crucial"?: boolean,"ocs_needed"?: number,"pretix_set_at"?: string | null,"pretix_set_by"?: string | null,"pretix_slug"?: string | null,"pretix_url"?: string | null,"price_cents"?: number | null,"proposed_by"?: string | null,"public_hidden"?: boolean,"series_id"?: string | null,"slug"?: string,"source"?: string,"starts_at"?: string,"status"?: Database["public"]['Enums']["event_status"],"title"?: string,"type"?: Database["public"]['Enums']["event_type"],"understaffed_decided_at"?: string | null,"understaffed_decided_by"?: string | null,"understaffed_decision"?: string | null,"updated_at"?: string,"visibility"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "events_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "event_categories"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_cycle_id_fkey"
      columns: ["cycle_id"]
isOneToOne: false
      referencedRelation: "planning_cycles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_format_id_fkey"
      columns: ["format_id"]
isOneToOne: false
      referencedRelation: "event_formats"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_proposed_by_fkey"
      columns: ["proposed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_series_id_fkey"
      columns: ["series_id"]
isOneToOne: false
      referencedRelation: "event_series"
      referencedColumns: ["id"]
    }
                  ]
                },"fake_calendar_events": {
                  Row: {
                    "body": NonNullable<Json>,"calendar_id": string,"id": string,"writes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "body": NonNullable<Json>,"calendar_id": string,"id": string,"writes"?: number
                  }
                  Update: {
                    "body"?: NonNullable<Json>,"calendar_id"?: string,"id"?: string,"writes"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "fake_calendar_events_calendar_id_fkey"
      columns: ["calendar_id"]
isOneToOne: false
      referencedRelation: "fake_calendars"
      referencedColumns: ["id"]
    }
                  ]
                },"fake_calendars": {
                  Row: {
                    "created_at": string,"email": string,"id": string,"labels": NonNullable<Json>,"summary": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"id": string,"labels"?: NonNullable<Json>,"summary": string
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"id"?: string,"labels"?: NonNullable<Json>,"summary"?: string
                  }
                  Relationships: [
                    
                  ]
                },"fake_chat_members": {
                  Row: {
                    "added_at": string,"email": string,"space": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"email": string,"space": string
                  }
                  Update: {
                    "added_at"?: string,"email"?: string,"space"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "fake_chat_members_space_fkey"
      columns: ["space"]
isOneToOne: false
      referencedRelation: "fake_chat_spaces"
      referencedColumns: ["name"]
    }
                  ]
                },"fake_chat_messages": {
                  Row: {
                    "card": Json | null,"created_at": string,"edits": number,"name": string,"pinned": boolean,"space": string,"text": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "card"?: Json | null,"created_at"?: string,"edits"?: number,"name": string,"pinned"?: boolean,"space": string,"text": string,"updated_at"?: string
                  }
                  Update: {
                    "card"?: Json | null,"created_at"?: string,"edits"?: number,"name"?: string,"pinned"?: boolean,"space"?: string,"text"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"fake_chat_spaces": {
                  Row: {
                    "created_at": string,"description": string,"display_name": string,"guidelines": string,"name": string,"request_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string,"display_name": string,"guidelines"?: string,"name": string,"request_id": string
                  }
                  Update: {
                    "created_at"?: string,"description"?: string,"display_name"?: string,"guidelines"?: string,"name"?: string,"request_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"fake_directory_members": {
                  Row: {
                    "group_email": string,"member_email": string
                  }
                  ComputedFields: never
                  Insert: {
                    "group_email": string,"member_email": string
                  }
                  Update: {
                    "group_email"?: string,"member_email"?: string
                  }
                  Relationships: [
                    
                  ]
                },"fake_drive_files": {
                  Row: {
                    "content": string | null,"created_at": string,"file_name": string,"folder_id": string,"id": string,"mime_type": string,"modified_at": string,"size": number,"stamp": Json | null,"trashed": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string | null,"created_at"?: string,"file_name": string,"folder_id": string,"id": string,"mime_type"?: string,"modified_at"?: string,"size"?: number,"stamp"?: Json | null,"trashed"?: boolean
                  }
                  Update: {
                    "content"?: string | null,"created_at"?: string,"file_name"?: string,"folder_id"?: string,"id"?: string,"mime_type"?: string,"modified_at"?: string,"size"?: number,"stamp"?: Json | null,"trashed"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "fake_drive_files_folder_id_fkey"
      columns: ["folder_id"]
isOneToOne: false
      referencedRelation: "fake_drive_folders"
      referencedColumns: ["id"]
    }
                  ]
                },"fake_drive_folders": {
                  Row: {
                    "created_at": string,"id": string,"name": string,"parent_id": string,"shared_with": (string)[],"stamp": Json | null,"trashed": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id": string,"name": string,"parent_id": string,"shared_with"?: (string)[],"stamp"?: Json | null,"trashed"?: boolean
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"name"?: string,"parent_id"?: string,"shared_with"?: (string)[],"stamp"?: Json | null,"trashed"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"feedback_throttle": {
                  Row: {
                    "at": string,"bucket": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"bucket": string
                  }
                  Update: {
                    "at"?: string,"bucket"?: string
                  }
                  Relationships: [
                    
                  ]
                },"google_calendar_entries": {
                  Row: {
                    "content_hash": string,"profile_id": string,"starts_at": string,"uid": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_hash": string,"profile_id": string,"starts_at": string,"uid": string
                  }
                  Update: {
                    "content_hash"?: string,"profile_id"?: string,"starts_at"?: string,"uid"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "google_calendar_entries_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "google_calendars"
      referencedColumns: ["profile_id"]
    }
                  ]
                },"google_calendars": {
                  Row: {
                    "calendar_id": string | null,"created_at": string,"enabled": boolean,"last_error": string | null,"profile_id": string,"synced_at": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "calendar_id"?: string | null,"created_at"?: string,"enabled"?: boolean,"last_error"?: string | null,"profile_id": string,"synced_at"?: string | null
                  }
                  Update: {
                    "calendar_id"?: string | null,"created_at"?: string,"enabled"?: boolean,"last_error"?: string | null,"profile_id"?: string,"synced_at"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "google_calendars_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"idea_partners": {
                  Row: {
                    "created_at": string,"idea_id": string,"profile_id": string,"responded_at": string | null,"role": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"idea_id": string,"profile_id": string,"responded_at"?: string | null,"role": string,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"idea_id"?: string,"profile_id"?: string,"responded_at"?: string | null,"role"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "idea_partners_idea_id_fkey"
      columns: ["idea_id"]
isOneToOne: false
      referencedRelation: "event_ideas"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "idea_partners_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"internal_attendance": {
                  Row: {
                    "added_by": string,"created_at": string,"internal_event_id": string,"profile_id": string,"removed_at": string | null,"removed_by": string | null,"via": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_by": string,"created_at"?: string,"internal_event_id": string,"profile_id": string,"removed_at"?: string | null,"removed_by"?: string | null,"via": string
                  }
                  Update: {
                    "added_by"?: string,"created_at"?: string,"internal_event_id"?: string,"profile_id"?: string,"removed_at"?: string | null,"removed_by"?: string | null,"via"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "internal_attendance_internal_event_id_fkey"
      columns: ["internal_event_id"]
isOneToOne: false
      referencedRelation: "internal_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "internal_attendance_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"internal_event_people": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"internal_event_id": string,"profile_id": string,"role": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"internal_event_id": string,"profile_id": string,"role": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"internal_event_id"?: string,"profile_id"?: string,"role"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "internal_event_people_internal_event_id_fkey"
      columns: ["internal_event_id"]
isOneToOne: false
      referencedRelation: "internal_events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "internal_event_people_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"internal_events": {
                  Row: {
                    "attendance_closed_at": string | null,"attendance_closed_by": string | null,"capacity": number | null,"created_at": string,"created_by": string | null,"ends_at": string | null,"helpers_needed": number,"id": string,"kind": Database["public"]['Enums']["internal_kind"],"location": string,"note": string,"presentation_url": string | null,"series_id": string | null,"starts_at": string,"status": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attendance_closed_at"?: string | null,"attendance_closed_by"?: string | null,"capacity"?: number | null,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"helpers_needed"?: number,"id"?: string,"kind": Database["public"]['Enums']["internal_kind"],"location"?: string,"note"?: string,"presentation_url"?: string | null,"series_id"?: string | null,"starts_at": string,"status"?: string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "attendance_closed_at"?: string | null,"attendance_closed_by"?: string | null,"capacity"?: number | null,"created_at"?: string,"created_by"?: string | null,"ends_at"?: string | null,"helpers_needed"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["internal_kind"],"location"?: string,"note"?: string,"presentation_url"?: string | null,"series_id"?: string | null,"starts_at"?: string,"status"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"internal_kind_settings": {
                  Row: {
                    "default_minutes": number,"default_start": string,"default_title": string,"description": string,"helpers_needed": number,"kind": Database["public"]['Enums']["internal_kind"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "default_minutes": number,"default_start": string,"default_title": string,"description"?: string,"helpers_needed"?: number,"kind": Database["public"]['Enums']["internal_kind"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "default_minutes"?: number,"default_start"?: string,"default_title"?: string,"description"?: string,"helpers_needed"?: number,"kind"?: Database["public"]['Enums']["internal_kind"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"jobs": {
                  Row: {
                    "attempts": number,"created_at": string,"event_id": string | null,"id": number,"idempotency_key": string,"kind": string,"last_error": string | null,"locked_at": string | null,"locked_by": string | null,"max_attempts": number,"payload": NonNullable<Json>,"rerun": boolean,"result": Json | null,"run_after": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"event_id"?: string | null,"id"?: never,"idempotency_key": string,"kind": string,"last_error"?: string | null,"locked_at"?: string | null,"locked_by"?: string | null,"max_attempts"?: number,"payload"?: NonNullable<Json>,"rerun"?: boolean,"result"?: Json | null,"run_after"?: string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"event_id"?: string | null,"id"?: never,"idempotency_key"?: string,"kind"?: string,"last_error"?: string | null,"locked_at"?: string | null,"locked_by"?: string | null,"max_attempts"?: number,"payload"?: NonNullable<Json>,"rerun"?: boolean,"result"?: Json | null,"run_after"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "jobs_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"organiser_acknowledgements": {
                  Row: {
                    "accepted_at": string,"email": string,"version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string,"email": string,"version": string
                  }
                  Update: {
                    "accepted_at"?: string,"email"?: string,"version"?: string
                  }
                  Relationships: [
                    
                  ]
                },"participants": {
                  Row: {
                    "attendee_key": string | null,"created_at": string,"entry_method": string,"event_id": string,"first_name": string,"id": string,"last_name": string,"notice_version": string,"recorded_by": string | null,"terms_version": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attendee_key"?: string | null,"created_at"?: string,"entry_method"?: string,"event_id": string,"first_name": string,"id"?: string,"last_name": string,"notice_version": string,"recorded_by"?: string | null,"terms_version": string
                  }
                  Update: {
                    "attendee_key"?: string | null,"created_at"?: string,"entry_method"?: string,"event_id"?: string,"first_name"?: string,"id"?: string,"last_name"?: string,"notice_version"?: string,"recorded_by"?: string | null,"terms_version"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "participants_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "attendance_lists"
      referencedColumns: ["event_id"]
    },{
      foreignKeyName: "participants_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "event_attendance_stats"
      referencedColumns: ["event_id"]
    }
                  ]
                },"payout_batches": {
                  Row: {
                    "created_at": string,"id": string,"month": string,"paid_at": string | null,"paid_by": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"month": string,"paid_at"?: string | null,"paid_by"?: string | null,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"month"?: string,"paid_at"?: string | null,"paid_by"?: string | null,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"payout_details": {
                  Row: {
                    "account_holder": string | null,"iban": string | null,"paypal_email": string | null,"reimbursement_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_holder"?: string | null,"iban"?: string | null,"paypal_email"?: string | null,"reimbursement_id": string
                  }
                  Update: {
                    "account_holder"?: string | null,"iban"?: string | null,"paypal_email"?: string | null,"reimbursement_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payout_details_reimbursement_id_fkey"
      columns: ["reimbursement_id"]
isOneToOne: true
      referencedRelation: "reimbursements"
      referencedColumns: ["id"]
    }
                  ]
                },"planning_cycles": {
                  Row: {
                    "allocated_at": string | null,"confirmed_at": string | null,"confirmed_by": string | null,"created_at": string,"created_by": string | null,"dates_set_at": string | null,"dates_set_by": string | null,"description_deadline": string | null,"descriptions_due_at": string | null,"form_closes_at": string | null,"form_due_at": string | null,"form_opens_at": string | null,"id": string,"ideas_due_at": string | null,"month": string,"status": Database["public"]['Enums']["cycle_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "allocated_at"?: string | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"dates_set_at"?: string | null,"dates_set_by"?: string | null,"description_deadline"?: string | null,"descriptions_due_at"?: string | null,"form_closes_at"?: string | null,"form_due_at"?: string | null,"form_opens_at"?: string | null,"id"?: string,"ideas_due_at"?: string | null,"month": string,"status"?: Database["public"]['Enums']["cycle_status"],"updated_at"?: string
                  }
                  Update: {
                    "allocated_at"?: string | null,"confirmed_at"?: string | null,"confirmed_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"dates_set_at"?: string | null,"dates_set_by"?: string | null,"description_deadline"?: string | null,"descriptions_due_at"?: string | null,"form_closes_at"?: string | null,"form_due_at"?: string | null,"form_opens_at"?: string | null,"id"?: string,"ideas_due_at"?: string | null,"month"?: string,"status"?: Database["public"]['Enums']["cycle_status"],"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"preapprovals": {
                  Row: {
                    "created_at": string,"decided_at": string | null,"decided_by": string | null,"description": string,"estimated_cents": number,"event_id": string,"id": string,"note": string,"requester_id": string,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"description": string,"estimated_cents": number,"event_id": string,"id"?: string,"note"?: string,"requester_id": string,"status"?: string
                  }
                  Update: {
                    "created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"description"?: string,"estimated_cents"?: number,"event_id"?: string,"id"?: string,"note"?: string,"requester_id"?: string,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "preapprovals_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "preapprovals_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_payout_details": {
                  Row: {
                    "account_holder": string | null,"iban": string | null,"paypal_email": string | null,"profile_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_holder"?: string | null,"iban"?: string | null,"paypal_email"?: string | null,"profile_id": string,"updated_at"?: string
                  }
                  Update: {
                    "account_holder"?: string | null,"iban"?: string | null,"paypal_email"?: string | null,"profile_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_payout_details_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"email": string,"first_start": string | null,"full_name": string,"id": string,"onboarding_completed_at": string | null,"visibility_constellation": Database["public"]['Enums']["visibility_level"],"visibility_quilt": Database["public"]['Enums']["visibility_level"],"visibility_screens": Database["public"]['Enums']["visibility_level"]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"first_start"?: string | null,"full_name"?: string,"id": string,"onboarding_completed_at"?: string | null,"visibility_constellation"?: Database["public"]['Enums']["visibility_level"],"visibility_quilt"?: Database["public"]['Enums']["visibility_level"],"visibility_screens"?: Database["public"]['Enums']["visibility_level"]
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"first_start"?: string | null,"full_name"?: string,"id"?: string,"onboarding_completed_at"?: string | null,"visibility_constellation"?: Database["public"]['Enums']["visibility_level"],"visibility_quilt"?: Database["public"]['Enums']["visibility_level"],"visibility_screens"?: Database["public"]['Enums']["visibility_level"]
                  }
                  Relationships: [
                    
                  ]
                },"receipts": {
                  Row: {
                    "amount_cents": number,"beleg_received_at": string | null,"beleg_received_by": string | null,"claimant_id": string,"created_at": string,"days": number | null,"description": string,"event_id": string | null,"expense_kind": string,"id": string,"purchased_on": string,"vendor": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"beleg_received_at"?: string | null,"beleg_received_by"?: string | null,"claimant_id": string,"created_at"?: string,"days"?: number | null,"description"?: string,"event_id"?: string | null,"expense_kind": string,"id"?: string,"purchased_on": string,"vendor": string
                  }
                  Update: {
                    "amount_cents"?: number,"beleg_received_at"?: string | null,"beleg_received_by"?: string | null,"claimant_id"?: string,"created_at"?: string,"days"?: number | null,"description"?: string,"event_id"?: string | null,"expense_kind"?: string,"id"?: string,"purchased_on"?: string,"vendor"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "receipts_claimant_id_fkey"
      columns: ["claimant_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "receipts_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"reimbursement_policies": {
                  Row: {
                    "created_at": string,"created_by": string | null,"effective_from": string,"id": string,"notes": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"effective_from": string,"id"?: string,"notes"?: string,"version": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"effective_from"?: string,"id"?: string,"notes"?: string,"version"?: number
                  }
                  Relationships: [
                    
                  ]
                },"reimbursement_rules": {
                  Row: {
                    "category": string,"condition_note": string,"event_type": string,"expense_kind": string,"helper_cap_cents": number | null,"helper_rate_bp": number,"id": string,"oc_cap_cents": number | null,"oc_rate_bp": number,"per_day": boolean,"policy_id": string,"requires_preapproval": boolean,"within_trip_budget": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"condition_note"?: string,"event_type": string,"expense_kind": string,"helper_cap_cents"?: number | null,"helper_rate_bp": number,"id"?: string,"oc_cap_cents"?: number | null,"oc_rate_bp": number,"per_day"?: boolean,"policy_id": string,"requires_preapproval"?: boolean,"within_trip_budget"?: boolean
                  }
                  Update: {
                    "category"?: string,"condition_note"?: string,"event_type"?: string,"expense_kind"?: string,"helper_cap_cents"?: number | null,"helper_rate_bp"?: number,"id"?: string,"oc_cap_cents"?: number | null,"oc_rate_bp"?: number,"per_day"?: boolean,"policy_id"?: string,"requires_preapproval"?: boolean,"within_trip_budget"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "reimbursement_rules_policy_id_fkey"
      columns: ["policy_id"]
isOneToOne: false
      referencedRelation: "reimbursement_policies"
      referencedColumns: ["id"]
    }
                  ]
                },"reimbursements": {
                  Row: {
                    "approved_cents": number | null,"batch_id": string | null,"category": string,"checked_at": string | null,"checked_by": string | null,"claimant_id": string,"claimant_role": string | null,"created_at": string,"early_payout": boolean,"event_id": string | null,"finance_note": string,"flags": (string)[],"id": string,"paid_at": string | null,"paid_by": string | null,"payout_method": string | null,"policy_id": string | null,"policy_version": number | null,"preapproval_id": string | null,"receipt_id": string,"rejected_reason": string | null,"rule_id": string | null,"status": string,"suggested_cents": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_cents"?: number | null,"batch_id"?: string | null,"category": string,"checked_at"?: string | null,"checked_by"?: string | null,"claimant_id": string,"claimant_role"?: string | null,"created_at"?: string,"early_payout"?: boolean,"event_id"?: string | null,"finance_note"?: string,"flags"?: (string)[],"id"?: string,"paid_at"?: string | null,"paid_by"?: string | null,"payout_method"?: string | null,"policy_id"?: string | null,"policy_version"?: number | null,"preapproval_id"?: string | null,"receipt_id": string,"rejected_reason"?: string | null,"rule_id"?: string | null,"status"?: string,"suggested_cents": number,"updated_at"?: string
                  }
                  Update: {
                    "approved_cents"?: number | null,"batch_id"?: string | null,"category"?: string,"checked_at"?: string | null,"checked_by"?: string | null,"claimant_id"?: string,"claimant_role"?: string | null,"created_at"?: string,"early_payout"?: boolean,"event_id"?: string | null,"finance_note"?: string,"flags"?: (string)[],"id"?: string,"paid_at"?: string | null,"paid_by"?: string | null,"payout_method"?: string | null,"policy_id"?: string | null,"policy_version"?: number | null,"preapproval_id"?: string | null,"receipt_id"?: string,"rejected_reason"?: string | null,"rule_id"?: string | null,"status"?: string,"suggested_cents"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reimbursements_batch_id_fkey"
      columns: ["batch_id"]
isOneToOne: false
      referencedRelation: "payout_batches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reimbursements_claimant_id_fkey"
      columns: ["claimant_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reimbursements_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reimbursements_policy_id_fkey"
      columns: ["policy_id"]
isOneToOne: false
      referencedRelation: "reimbursement_policies"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reimbursements_preapproval_id_fkey"
      columns: ["preapproval_id"]
isOneToOne: false
      referencedRelation: "preapprovals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reimbursements_receipt_id_fkey"
      columns: ["receipt_id"]
isOneToOne: true
      referencedRelation: "receipts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "reimbursements_rule_id_fkey"
      columns: ["rule_id"]
isOneToOne: false
      referencedRelation: "reimbursement_rules"
      referencedColumns: ["id"]
    }
                  ]
                },"reviews": {
                  Row: {
                    "comment": string,"created_at": string,"decision": string,"event_id": string,"id": string,"reviewer": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "comment"?: string,"created_at"?: string,"decision": string,"event_id": string,"id"?: string,"reviewer": string,"version": number
                  }
                  Update: {
                    "comment"?: string,"created_at"?: string,"decision"?: string,"event_id"?: string,"id"?: string,"reviewer"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "reviews_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"role_members": {
                  Row: {
                    "email": string,"role": Database["public"]['Enums']["app_role"],"source": string,"synced_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "email": string,"role": Database["public"]['Enums']["app_role"],"source"?: string,"synced_at"?: string
                  }
                  Update: {
                    "email"?: string,"role"?: Database["public"]['Enums']["app_role"],"source"?: string,"synced_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"room_requests": {
                  Row: {
                    "address_city": string,"address_postal_code": string,"address_street": string,"ends_at": string,"event_id": string,"handled_at": string | null,"handled_by": string | null,"hr_note": string,"id": string,"people": number,"requested_at": string,"requested_by": string | null,"requirements": string,"room": string,"size": string,"starts_at": string,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address_city"?: string,"address_postal_code"?: string,"address_street"?: string,"ends_at": string,"event_id": string,"handled_at"?: string | null,"handled_by"?: string | null,"hr_note"?: string,"id"?: string,"people": number,"requested_at"?: string,"requested_by"?: string | null,"requirements"?: string,"room"?: string,"size"?: string,"starts_at": string,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "address_city"?: string,"address_postal_code"?: string,"address_street"?: string,"ends_at"?: string,"event_id"?: string,"handled_at"?: string | null,"handled_by"?: string | null,"hr_note"?: string,"id"?: string,"people"?: number,"requested_at"?: string,"requested_by"?: string | null,"requirements"?: string,"room"?: string,"size"?: string,"starts_at"?: string,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "room_requests_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"site_access": {
                  Row: {
                    "enabled": boolean,"id": boolean,"password_hash": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "enabled"?: boolean,"id"?: boolean,"password_hash"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "enabled"?: boolean,"id"?: boolean,"password_hash"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"sugar_notes": {
                  Row: {
                    "author_display_name": string | null,"author_member_id": string | null,"author_participant_id": string | null,"batch_id": string | null,"body": string,"created_at": string,"drawing_alt": string | null,"drawing_svg": string | null,"event_id": string | null,"id": string,"is_anonymous": boolean,"recipient_member_id": string | null,"recipient_team": Database["public"]['Enums']["app_role"] | null,"semester": string,"source": Database["public"]['Enums']["sugar_source"],"status": Database["public"]['Enums']["sugar_status"],"status_before_report": Database["public"]['Enums']["sugar_status"] | null,"updated_at": string,"visibility": Database["public"]['Enums']["sugar_visibility"]
                  }
                  ComputedFields: never
                  Insert: {
                    "author_display_name"?: string | null,"author_member_id"?: string | null,"author_participant_id"?: string | null,"batch_id"?: string | null,"body": string,"created_at"?: string,"drawing_alt"?: string | null,"drawing_svg"?: string | null,"event_id"?: string | null,"id"?: string,"is_anonymous"?: boolean,"recipient_member_id"?: string | null,"recipient_team"?: Database["public"]['Enums']["app_role"] | null,"semester": string,"source"?: Database["public"]['Enums']["sugar_source"],"status": Database["public"]['Enums']["sugar_status"],"status_before_report"?: Database["public"]['Enums']["sugar_status"] | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["sugar_visibility"]
                  }
                  Update: {
                    "author_display_name"?: string | null,"author_member_id"?: string | null,"author_participant_id"?: string | null,"batch_id"?: string | null,"body"?: string,"created_at"?: string,"drawing_alt"?: string | null,"drawing_svg"?: string | null,"event_id"?: string | null,"id"?: string,"is_anonymous"?: boolean,"recipient_member_id"?: string | null,"recipient_team"?: Database["public"]['Enums']["app_role"] | null,"semester"?: string,"source"?: Database["public"]['Enums']["sugar_source"],"status"?: Database["public"]['Enums']["sugar_status"],"status_before_report"?: Database["public"]['Enums']["sugar_status"] | null,"updated_at"?: string,"visibility"?: Database["public"]['Enums']["sugar_visibility"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "sugar_notes_author_member_id_fkey"
      columns: ["author_member_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sugar_notes_author_participant_id_fkey"
      columns: ["author_participant_id"]
isOneToOne: false
      referencedRelation: "participants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sugar_notes_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sugar_notes_recipient_member_id_fkey"
      columns: ["recipient_member_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sugar_reactions": {
                  Row: {
                    "created_at": string,"kind": Database["public"]['Enums']["sugar_reaction_kind"],"member_id": string,"note_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"kind": Database["public"]['Enums']["sugar_reaction_kind"],"member_id": string,"note_id": string
                  }
                  Update: {
                    "created_at"?: string,"kind"?: Database["public"]['Enums']["sugar_reaction_kind"],"member_id"?: string,"note_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sugar_reactions_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sugar_reactions_note_id_fkey"
      columns: ["note_id"]
isOneToOne: false
      referencedRelation: "sugar_notes"
      referencedColumns: ["id"]
    }
                  ]
                },"sugar_reports": {
                  Row: {
                    "created_at": string,"id": string,"note_id": string,"reason": string,"reporter_member_id": string | null,"resolution": string | null,"resolved_at": string | null,"resolved_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"note_id": string,"reason"?: string,"reporter_member_id"?: string | null,"resolution"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"note_id"?: string,"reason"?: string,"reporter_member_id"?: string | null,"resolution"?: string | null,"resolved_at"?: string | null,"resolved_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sugar_reports_note_id_fkey"
      columns: ["note_id"]
isOneToOne: false
      referencedRelation: "sugar_notes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sugar_reports_reporter_member_id_fkey"
      columns: ["reporter_member_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sugar_reports_resolved_by_fkey"
      columns: ["resolved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sugar_seen": {
                  Row: {
                    "board": string,"profile_id": string,"seen_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "board": string,"profile_id": string,"seen_at"?: string
                  }
                  Update: {
                    "board"?: string,"profile_id"?: string,"seen_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sugar_seen_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"volunteer_blacklist": {
                  Row: {
                    "added_at": string,"added_by": string,"id": string,"profile_id": string,"reason": string,"remove_note": string | null,"removed_at": string | null,"removed_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"added_by": string,"id"?: string,"profile_id": string,"reason": string,"remove_note"?: string | null,"removed_at"?: string | null,"removed_by"?: string | null
                  }
                  Update: {
                    "added_at"?: string,"added_by"?: string,"id"?: string,"profile_id"?: string,"reason"?: string,"remove_note"?: string | null,"removed_at"?: string | null,"removed_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "volunteer_blacklist_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"volunteer_choices": {
                  Row: {
                    "event_id": string,"helper_rank": number | null,"oc_rank": number | null,"response_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"helper_rank"?: number | null,"oc_rank"?: number | null,"response_id": string
                  }
                  Update: {
                    "event_id"?: string,"helper_rank"?: number | null,"oc_rank"?: number | null,"response_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "volunteer_choices_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "volunteer_choices_response_id_fkey"
      columns: ["response_id"]
isOneToOne: false
      referencedRelation: "volunteer_responses"
      referencedColumns: ["id"]
    }
                  ]
                },"volunteer_responses": {
                  Row: {
                    "cycle_id": string,"id": string,"max_events": number | null,"max_oc": number | null,"note": string,"profile_id": string,"submitted_at": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cycle_id": string,"id"?: string,"max_events"?: number | null,"max_oc"?: number | null,"note"?: string,"profile_id": string,"submitted_at"?: string,"updated_at"?: string
                  }
                  Update: {
                    "cycle_id"?: string,"id"?: string,"max_events"?: number | null,"max_oc"?: number | null,"note"?: string,"profile_id"?: string,"submitted_at"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "volunteer_responses_cycle_id_fkey"
      columns: ["cycle_id"]
isOneToOne: false
      referencedRelation: "planning_cycles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "volunteer_responses_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "event_attendance_stats": {
                  Row: {
                    "checkins": number | null,"countries": Json | null,"event_id": string | null,"keyed_attendees": number | null,"returning_attendees": number | null
                  }
                  ComputedFields: never
                  Insert: {
                           "checkins"?: never,"countries"?: never,"event_id"?: string | null,"keyed_attendees"?: never,"returning_attendees"?: never
                         }
                        Update: {
                           "checkins"?: never,"countries"?: never,"event_id"?: string | null,"keyed_attendees"?: never,"returning_attendees"?: never
                         }
                        Relationships: [
                    {
      foreignKeyName: "attendance_lists_event_id_fkey"
      columns: ["event_id"]
isOneToOne: true
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_contribution": {
                  Row: {
                    "category": string | null,"category_id": string | null,"event_id": string | null,"family": string | null,"profile_id": string | null,"role": string | null,"semester": string | null,"starts_at": string | null,"week": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "assignments_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "events_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "event_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"semester_attendance_stats": {
                  Row: {
                    "attendees_approx": number | null,"checkins": number | null,"countries": Json | null,"country_count": number | null,"returning_attendees": number | null,"semester": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"site_events": {
                  Row: {
                    "category": string | null,"cover_image_url": string | null,"description": string | null,"details": Json | null,"ends_at": string | null,"family": string | null,"id": string | null,"location": string | null,"meeting_point": string | null,"meeting_time": string | null,"organisers": (string)[] | null,"price_cents": number | null,"price_tba": boolean | null,"slug": string | null,"starts_at": string | null,"status": string | null,"ticket_url": string | null,"title": string | null,"updated_at": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"site_notes": {
                  Row: {
                    "author_label": string | null,"created_at": string | null,"drawing_alt": string | null,"drawing_svg": string | null,"event_slug": string | null,"event_title": string | null,"hearts": number | null,"id": string | null,"recipient_label": string | null,"text": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"site_semester_stats": {
                  Row: {
                    "attendees_approx": number | null,"checkins": number | null,"countries": number | null,"country_totals": Json | null,"ends_on": string | null,"events": number | null,"label": string | null,"notes": number | null,"semester_id": string | null,"starts_on": string | null,"volunteers": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "accept_idea":
{ Args: { "category"?: string,"cycle": string,"event_type": Database["public"]['Enums']["event_type"],"format"?: string,"helpers"?: number,"idea": string,"starts": string }; Returns: string
                           },
"acknowledge_confidentiality":
{ Args: { "accepted_version": string }; Returns: undefined
                           },
"add_cash_box":
{ Args: { "name": string }; Returns: string
                           },
"adjust_cash_box":
{ Args: { "box": string,"counts": Json,"mode": string,"note"?: string }; Returns: number
                           },
"album_checks":
{ Args: Record<PropertyKey, never>; Returns: {
              "albums": number,"overdue": number
            }[]
                           },
"album_rename_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "albums": number,"format_id": string
            }[]
                           },
"allocation_history":
{ Args: { "cycle": string }; Returns: {
              "past_events": number,"profile_id": string,"recent_events": number,"unplaced_last_cycle": boolean
            }[]
                           },
"answer_big_event_call":
{ Args: { "event": string,"note"?: string,"wants": string }; Returns: undefined
                           },
"attendance_overview":
{ Args: { "from_date": string,"to_date": string }; Returns: {
              "answers": Json,"event_id": string,"event_type": string,"signins": number,"starts_at": string,"title": string
            }[]
                           },
"auth_email":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"backup_auth_users":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"backup_table":
{ Args: { "name": string }; Returns: Json
                           },
"backup_tables":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"blacklist_add":
{ Args: { "profile": string,"reason": string }; Returns: string
                           },
"blacklist_remove":
{ Args: { "note"?: string,"profile": string }; Returns: undefined
                           },
"bump_esncards":
{ Args: { "card": string,"delta": number,"report": string }; Returns: Json
                           },
"calendar_feed_items":
{ Args: { "token": string }; Returns: {
              "cancelled": boolean,"description": string,"ends_at": string,"kind": string,"location": string,"path": string,"starts_at": string,"title": string,"uid": string,"updated_at": string
            }[]
                           },
"can_edit_description":
{ Args: { "event": string }; Returns: boolean
                           },
"can_read_event":
{ Args: { "event": string }; Returns: boolean
                           },
"can_read_internal_event":
{ Args: { "internal_event": string }; Returns: boolean
                           },
"cancel_event":
{ Args: { "event": string,"reason"?: string }; Returns: undefined
                           },
"cancel_room_request":
{ Args: { "request": string }; Returns: undefined
                           },
"chat_space_roster":
{ Args: { "event": string }; Returns: {
              "email": string,"full_name": string,"kind": string
            }[]
                           },
"check_app_feedback":
{ Args: { "done": boolean,"feedback": string }; Returns: undefined
                           },
"check_cash_report":
{ Args: { "report": string }; Returns: undefined
                           },
"check_comms_todo":
{ Args: { "done": boolean,"task": string }; Returns: undefined
                           },
"check_in_internal":
{ Args: { "code"?: string,"internal_event": string,"token"?: string }; Returns: string
                           },
"check_reimbursement":
{ Args: { "approved": number,"claim": string,"note"?: string }; Returns: undefined
                           },
"checkin_code":
{ Args: { "internal_event": string }; Returns: {
              "code": string,"seconds_left": number,"token": string
            }[]
                           },
"choose_event_plan":
{ Args: { "event": string,"file_id": string }; Returns: undefined
                           },
"choose_event_series":
{ Args: { "event": string,"new_category"?: string,"new_name"?: string,"once"?: boolean,"series"?: string }; Returns: string
                           },
"choose_first_start":
{ Args: { "choice": string }; Returns: string
                           },
"choose_series_folder":
{ Args: { "event": string }; Returns: undefined
                           },
"claim_jobs":
{ Args: { "max_jobs"?: number,"worker": string }; Returns: {
              "attempts": number,
"created_at": string,
"event_id": string | null,
"id": number,
"idempotency_key": string,
"kind": string,
"last_error": string | null,
"locked_at": string | null,
"locked_by": string | null,
"max_attempts": number,
"payload": NonNullable<Json>,
"rerun": boolean,
"result": Json | null,
"run_after": string,
"status": string,
"updated_at": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "jobs"
        isOneToOne: false
        isSetofReturn: true
      } },
"claim_slot":
{ Args: { "event": string,"slot_role": string }; Returns: string
                           },
"clear_attendance_report":
{ Args: { "assignment": string }; Returns: undefined
                           },
"clear_volunteer_response":
{ Args: { "cycle": string,"profile": string,"reason": string }; Returns: undefined
                           },
"close_big_event_call":
{ Args: { "event": string }; Returns: undefined
                           },
"close_cash_report":
{ Args: { "report": string }; Returns: undefined
                           },
"close_internal_attendance":
{ Args: { "closed": boolean,"internal_event": string }; Returns: undefined
                           },
"close_volunteer_form":
{ Args: { "cycle": string }; Returns: undefined
                           },
"comms_team":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"name": string
            }[]
                           },
"complete_job":
{ Args: { "job_id": number,"job_result"?: Json }; Returns: undefined
                           },
"complete_onboarding":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"complete_past_events":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"confidentiality_version":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"confirm_allocation":
{ Args: { "cycle": string }; Returns: undefined
                           },
"copy_workspace_material":
{ Args: { "event": string,"from_event": string,"with_plan"?: boolean }; Returns: undefined
                           },
"create_calendar_feed":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"create_esn_token":
{ Args: { "label": string,"valid_days"?: number }; Returns: string
                           },
"create_internal_event":
{ Args: { "capacity"?: number,"description_deadline"?: string,"ends_at"?: string,"helpers_needed"?: number,"location"?: string,"ocs_needed"?: number,"starts_at": string,"title": string,"type"?: Database["public"]['Enums']["event_type"] }; Returns: string
                           },
"cycle_deadline_limits":
{ Args: { "cycle": string }; Returns: {
              "description_latest": string,"form_latest": string
            }[]
                           },
"cycle_hand_in":
{ Args: { "cycles": (string)[] }; Returns: {
              "belege_missing": number,"cycle_id": string,"ends_at": string,"event_id": string,"photos_in": boolean,"receipts": number,"report_in": boolean,"signed_off": boolean,"starts_at": string,"status": Database["public"]['Enums']["event_status"]
            }[]
                           },
"cycle_responses":
{ Args: { "cycle": string }; Returns: {
              "email": string,"events": number,"full_name": string,"note": string,"profile_id": string,"submitted_at": string
            }[]
                           },
"cycle_signups":
{ Args: { "cycle": string }; Returns: {
              "email": string,"event_id": string,"full_name": string,"helper_rank": number,"max_events": number,"max_oc": number,"oc_rank": number,"profile_id": string,"submitted_at": string
            }[]
                           },
"cycle_timeline":
{ Args: { "month": string }; Returns: {
              "descriptions_due": string,"form_closes": string,"form_opens": string,"ideas_due": string
            }[]
                           },
"decide_big_event_answer":
{ Args: { "decision": string,"event": string,"profile": string }; Returns: undefined
                           },
"decide_cancellation":
{ Args: { "decision": string,"note"?: string,"request": string }; Returns: undefined
                           },
"decide_preapproval":
{ Args: { "approve": boolean,"decision_note"?: string,"preapproval": string }; Returns: undefined
                           },
"decide_understaffed":
{ Args: { "decision": string,"event": string }; Returns: undefined
                           },
"declare_no_photos":
{ Args: { "declared": boolean,"event": string,"reason"?: string }; Returns: undefined
                           },
"delete_comms_todo":
{ Args: { "task": string }; Returns: undefined
                           },
"delete_expired_acknowledgements":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"delete_expired_activity":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"delete_expired_lists":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"delete_expired_member_records":
{ Args: { "at"?: string }; Returns: Json
                           },
"delete_my_payout_details":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"description_due":
{ Args: { "events": (string)[] }; Returns: {
              "due_at": string,"event_id": string,"sent_back": boolean
            }[]
                           },
"description_overview":
{ Args: Record<PropertyKey, never>; Returns: {
              "cycle_id": string,"cycle_month": string,"deadline": string,"event_id": string,"late": boolean,"missed": boolean,"published_at": string,"starts_at": string,"status": string,"submitted_at": string,"title": string
            }[]
                           },
"drive_claim":
{ Args: { "claim": string,"worker"?: string }; Returns: string
                           },
"drive_release":
{ Args: { "claim": string,"held": string }; Returns: undefined
                           },
"drive_renew":
{ Args: { "claim": string,"held": string }; Returns: boolean
                           },
"drive_repairs":
{ Args: Record<PropertyKey, never>; Returns: {
              "event_id": string,"photos_problem": string,"photos_url": string,"starts_at": string,"title": string,"workspace_problem": string,"workspace_url": string
            }[]
                           },
"drive_reserve":
{ Args: { "claim": string,"event": string,"folder_kind": string,"held": string,"new_id": string }; Returns: string
                           },
"drop_duty":
{ Args: { "internal_event": string }; Returns: undefined
                           },
"drop_out":
{ Args: { "assignment": string,"reason"?: string }; Returns: undefined
                           },
"enqueue_google_calendar":
{ Args: { "member": string,"wait_seconds"?: number }; Returns: undefined
                           },
"enqueue_job":
{ Args: { "coalescing"?: boolean,"job_event"?: string,"job_kind": string,"job_payload": Json,"key": string }; Returns: number
                           },
"enrol_google_calendars":
{ Args: { "everyone"?: boolean }; Returns: number
                           },
"ensure_cash_report":
{ Args: { "box"?: string,"event"?: string,"internal_event"?: string }; Returns: string
                           },
"entry_check":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"esn_api_link":
{ Args: { "event": string,"hash": string,"url": string }; Returns: undefined
                           },
"esn_token_owner":
{ Args: { "hash": string }; Returns: {
              "email": string,"profile_id": string,"token_id": string
            }[]
                           },
"event_accepts_signins":
{ Args: { "event": string }; Returns: boolean
                           },
"event_budget_costs":
{ Args: { "costs": Json }; Returns: number
                           },
"event_budget_pots":
{ Args: { "event": string }; Returns: {
              "approved_cents": number,"kind": string,"left_cents": number
            }[]
                           },
"event_claims_summary":
{ Args: { "event": string }; Returns: Json
                           },
"event_debriefs":
{ Args: { "events": (string)[] }; Returns: {
              "contacts": string,"could_be_better": string,"event_id": string,"goals_reached": boolean,"helpers_recommended": number,"money_note": string,"recommendations": string,"updated_at": string,"updated_by": string,"verdict": string,"went_well": string
            }[]
                           },
"event_feedback_summary":
{ Args: { "event": string }; Returns: Json
                           },
"event_fixed_people":
{ Args: { "cycle": string }; Returns: {
              "event_id": string,"full_name": string,"profile_id": string,"role": string,"source": string
            }[]
                           },
"event_list_open":
{ Args: { "event": string }; Returns: boolean
                           },
"event_on_calendar":
{ Args: { "event": string }; Returns: boolean
                           },
"event_playbook_facts":
{ Args: { "event": string }; Returns: Json
                           },
"event_report_prefill":
{ Args: { "event": string }; Returns: {
              "headcount": number,"local_participants": number,"organizers": number
            }[]
                           },
"event_signin_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "event_id": string,"signins": number
            }[]
                           },
"event_summary":
{ Args: { "event": string }; Returns: Json
                           },
"fail_job":
{ Args: { "error": string,"job_id": number }; Returns: undefined
                           },
"feature_enabled":
{ Args: { "feature": string }; Returns: boolean
                           },
"feedback_anonymise":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"feedback_claim":
{ Args: { "attendee": string,"event": string,"ip_hash": string,"participant": string }; Returns: string
                           },
"feedback_event_names":
{ Args: { "attendee": string,"event": string,"ip_hash": string,"prefix": string }; Returns: {
              "label": string,"participant_id": string
            }[]
                           },
"feedback_open_events":
{ Args: { "attendee": string,"include_rated"?: boolean }; Returns: {
              "category": string,"closes_at": string,"ends_at": string,"event_id": string,"family": string,"my_rating": number,"oc": Json,"slug": string,"starts_at": string,"title": string
            }[]
                           },
"feedback_recent_events":
{ Args: Record<PropertyKey, never>; Returns: {
              "category": string,"event_id": string,"family": string,"oc": Json,"slug": string,"starts_at": string,"title": string
            }[]
                           },
"feedback_submit":
{ Args: { "attendee": string,"event": string,"honeypot"?: string,"improve"?: string,"ip_hash": string,"participant"?: string,"rating"?: number,"sign_as"?: string,"thanks"?: string,"thanks_public"?: boolean,"thanks_to"?: (string)[] }; Returns: Json
                           },
"folder_candidate":
{ Args: { "event": string,"folder_kind": string }; Returns: string
                           },
"get_public_event":
{ Args: { "token": string }; Returns: {
              "closed": boolean,"closes_at": string,"event_date": string,"id": string,"opens_at": string,"risk_notice": string,"title": string
            }[]
                           },
"google_calendar_items":
{ Args: { "item"?: string,"member"?: string }; Returns: {
              "calendar_id": string,"cancelled": boolean,"description": string,"email": string,"ends_at": string,"kind": string,"location": string,"part": string,"path": string,"profile_id": string,"starts_at": string,"title": string,"uid": string
            }[]
                           },
"handle_room_request":
{ Args: { "city"?: string,"decision": string,"note"?: string,"postal_code"?: string,"request": string,"room"?: string,"street"?: string }; Returns: undefined
                           },
"has_role":
{ Args: { "wanted": Database["public"]['Enums']["app_role"] }; Returns: boolean
                           },
"held_photo_folder":
{ Args: { "event": string }; Returns: string
                           },
"held_workspace_folder":
{ Args: { "event": string }; Returns: string
                           },
"inspiration_events":
{ Args: Record<PropertyKey, never>; Returns: {
              "category_id": string,"ends_at": string,"event_id": string,"format_id": string,"headcount": number,"helpers_needed": number,"hook": string,"intro": string,"photo_folder_url": string,"price": string,"source": string,"starts_at": string,"title": string,"type": Database["public"]['Enums']["event_type"],"venue": string
            }[]
                           },
"invite_to_big_event":
{ Args: { "event": string,"invited"?: boolean,"profile": string }; Returns: undefined
                           },
"is_board":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_event_oc":
{ Args: { "event": string }; Returns: boolean
                           },
"is_event_staff":
{ Args: { "event": string }; Returns: boolean
                           },
"is_executive":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_idea_partner":
{ Args: { "idea": string }; Returns: boolean
                           },
"is_idea_proposer":
{ Args: { "idea": string }; Returns: boolean
                           },
"is_internal_oc":
{ Args: { "internal_event": string }; Returns: boolean
                           },
"is_internal_planner":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_internal_staff":
{ Args: { "internal_event": string }; Returns: boolean
                           },
"is_list_organiser":
{ Args: { "event": string }; Returns: boolean
                           },
"is_team":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_workspace_account":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_workspace_member":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"keep_series_text":
{ Args: { "event": string }; Returns: undefined
                           },
"mark_beleg_received":
{ Args: { "claim": string }; Returns: undefined
                           },
"mark_description_published":
{ Args: { "event": string,"message_name": string,"posted_text": string }; Returns: undefined
                           },
"mark_esn_uploaded":
{ Args: { "event": string,"url": string }; Returns: undefined
                           },
"mark_internal_attendance":
{ Args: { "internal_event": string,"present": boolean,"profile": string }; Returns: undefined
                           },
"mark_photos_uploaded":
{ Args: { "event": string,"uploaded": boolean }; Returns: undefined
                           },
"may_answer_big_call":
{ Args: { "event": string }; Returns: boolean
                           },
"may_edit_event_cover":
{ Args: { "object_name": string }; Returns: boolean
                           },
"member_activity":
{ Args: { "semester": string }; Returns: {
              "email": string,"full_name": string,"helper_count": number,"meeting_count": number,"membership_duties": number,"membership_events": number,"membership_met": boolean,"newbie": boolean,"oc_count": number,"office_hour_count": number,"profile_id": string,"stammtisch_count": number,"talk_count": number
            }[]
                           },
"member_incidents":
{ Args: { "profile": string }; Returns: {
              "event_id": string,"event_title": string,"kind": string,"note": string,"reported_at": string,"reported_by": string,"starts_at": string
            }[]
                           },
"member_reliability":
{ Args: { "months"?: number }; Returns: {
              "blacklist_reason": string,"blacklisted": boolean,"blacklisted_at": string,"blacklisted_by": string,"email": string,"events_done": number,"excused": number,"full_name": string,"last_incident_at": string,"late": number,"late_dropouts": number,"no_show": number,"profile_id": string,"short_notice": number
            }[]
                           },
"merge_formats":
{ Args: { "from_format": string,"into_format": string }; Returns: number
                           },
"my_context":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"my_membership":
{ Args: { "semester": string }; Returns: {
              "duties": number,"duties_needed": number,"events": number,"events_needed": number,"newbie": boolean
            }[]
                           },
"my_roles":
{ Args: Record<PropertyKey, never>; Returns: (Database["public"]['Enums']["app_role"])[]
                           },
"my_visibility":
{ Args: Record<PropertyKey, never>; Returns: {
              "onboarding_completed_at": string,"visibility_constellation": Database["public"]['Enums']["visibility_level"],"visibility_quilt": Database["public"]['Enums']["visibility_level"],"visibility_screens": Database["public"]['Enums']["visibility_level"]
            }[]
                           },
"note_cancellation":
{ Args: { "event": string }; Returns: undefined
                           },
"open_big_event_call":
{ Args: { "audience": string,"closes_at"?: string,"event": string,"message"?: string }; Returns: undefined
                           },
"open_due_forms":
{ Args: { "at"?: string }; Returns: number
                           },
"open_slots":
{ Args: Record<PropertyKey, never>; Returns: {
              "event_id": string,"open_helpers": number,"open_oc": boolean
            }[]
                           },
"open_volunteer_form":
{ Args: { "closes_at": string,"cycle": string }; Returns: undefined
                           },
"pay_batch":
{ Args: { "batch": string }; Returns: number
                           },
"pay_claims":
{ Args: { "claims": (string)[] }; Returns: number
                           },
"pay_early":
{ Args: { "claim": string }; Returns: undefined
                           },
"playbook_facts_for_job":
{ Args: { "event": string }; Returns: Json
                           },
"policy_for":
{ Args: { "day": string }; Returns: string
                           },
"publication_status":
{ Args: { "events": (string)[] }; Returns: {
              "at": string,"by_whom": string,"channel": string,"event_id": string,"link": string,"reason": string,"state": string
            }[]
                           },
"publish_description":
{ Args: { "event": string }; Returns: undefined
                           },
"publish_policy":
{ Args: { "effective_from": string,"notes"?: string,"rules": Json }; Returns: number
                           },
"purge_auth_ip_addresses":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"reads_every_team":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"register_general_receipt":
{ Args: { "amount_cents": number,"description": string,"purchased_on": string,"vendor": string }; Returns: string
                           },
"register_receipt":
{ Args: { "account_holder"?: string,"amount_cents": number,"days"?: number,"description"?: string,"event": string,"iban"?: string,"kind": string,"payout_method"?: string,"paypal_email"?: string,"preapproval"?: string,"purchased_on": string,"vendor": string }; Returns: string
                           },
"reject_reimbursement":
{ Args: { "claim": string,"reason": string }; Returns: undefined
                           },
"remove_cash_box":
{ Args: { "box": string }; Returns: undefined
                           },
"reopen_cash_report":
{ Args: { "report": string }; Returns: undefined
                           },
"reopen_event":
{ Args: { "event": string }; Returns: string
                           },
"repeat_event":
{ Args: { "event": string,"starts_at": string }; Returns: string
                           },
"replace_group_role":
{ Args: { "emails": (string)[],"member_role": Database["public"]['Enums']["app_role"] }; Returns: number
                           },
"report_attendance":
{ Args: { "assignment": string,"note"?: string,"outcome": string }; Returns: undefined
                           },
"request_cancellation":
{ Args: { "event": string,"reason": string }; Returns: string
                           },
"request_chat_space":
{ Args: { "event": string }; Returns: undefined
                           },
"request_photo_count":
{ Args: { "event": string }; Returns: undefined
                           },
"request_preapproval":
{ Args: { "description": string,"estimated": number,"event": string }; Returns: string
                           },
"request_room":
{ Args: { "ends_at": string,"event": string,"people": number,"request"?: string,"requirements": string,"size": string,"starts_at": string }; Returns: string
                           },
"request_workspace_sync":
{ Args: { "event": string }; Returns: undefined
                           },
"resolve_event_file":
{ Args: { "event": string,"file_kind": string }; Returns: undefined
                           },
"resolve_event_folder":
{ Args: { "choice": string,"event": string,"folder_kind": string }; Returns: undefined
                           },
"respond_idea_partner":
{ Args: { "accept": boolean,"idea": string }; Returns: undefined
                           },
"retry_job":
{ Args: { "job_id": number }; Returns: undefined
                           },
"review_description":
{ Args: { "comment": string,"decision": string,"event": string,"rendered"?: string }; Returns: undefined
                           },
"review_event_budget":
{ Args: { "decision": string,"event": string,"remarks"?: string }; Returns: undefined
                           },
"revoke_calendar_feed":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"revoke_esn_token":
{ Args: { "token": string }; Returns: undefined
                           },
"roster_published":
{ Args: { "event": string }; Returns: boolean
                           },
"save_allocation":
{ Args: { "cycle": string,"rows": Json }; Returns: number
                           },
"save_cash_count":
{ Args: { "counts": Json,"phase": string,"report": string }; Returns: number
                           },
"save_comms_todo":
{ Args: { "assignee"?: string,"due_at": string,"event"?: string,"note"?: string,"task"?: string,"what": string }; Returns: string
                           },
"save_description":
{ Args: { "event": string,"patch": Json }; Returns: {
              "fields": Json,"status": string,"version": number
            }[]
                           },
"save_event_budget":
{ Args: { "costs": Json,"esncard_price_cents"?: number,"event": string,"expected_income_cents": number,"expected_participants": number,"price_cents": number,"reason": string,"submit"?: boolean }; Returns: string
                           },
"save_event_playbook":
{ Args: { "copied_from"?: string,"event": string,"materials"?: Json,"notes"?: string,"prep"?: Json }; Returns: undefined
                           },
"save_event_report":
{ Args: { "access_needs"?: boolean,"access_note"?: string,"contacts"?: string,"could_be_better"?: string,"event": string,"goals_reached": boolean,"helpers_recommended"?: number,"money_note"?: string,"recommendations"?: string,"verdict"?: string,"went_well": string }; Returns: undefined
                           },
"save_series_text":
{ Args: { "series": string,"words": Json }; Returns: undefined
                           },
"schedule_photo_jobs":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"sees_board_meetings":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"semester_bounds":
{ Args: { "semester": string }; Returns: Record<string, unknown>
                           },
"semester_label":
{ Args: { "semester": string }; Returns: string
                           },
"semester_of":
{ Args: { "at_time": string }; Returns: string
                           },
"semester_week":
{ Args: { "day": string,"semester": string }; Returns: number
                           },
"semester_weeks":
{ Args: { "semester": string }; Returns: number
                           },
"send_app_feedback":
{ Args: { "kind"?: string,"message": string,"page"?: string }; Returns: string
                           },
"send_appreciation_notifications":
{ Args: { "at"?: string,"members"?: (string)[] }; Returns: Json
                           },
"send_oc_reminders":
{ Args: { "at"?: string }; Returns: number
                           },
"send_sugar":
{ Args: { "anonymous"?: boolean,"drawing"?: string,"drawing_alt"?: string,"event"?: string,"is_public"?: boolean,"message": string,"recipient_member"?: string,"recipient_team"?: Database["public"]['Enums']["app_role"] }; Returns: string
                           },
"set_big_event_stage":
{ Args: { "event": string,"stage": string }; Returns: undefined
                           },
"set_cash_box_default":
{ Args: { "box": string,"kind": string }; Returns: undefined
                           },
"set_cash_note":
{ Args: { "note": string,"report": string }; Returns: undefined
                           },
"set_cycle_dates":
{ Args: { "cycle": string,"descriptions_due": string,"form_closes": string,"form_opens": string,"ideas_due": string }; Returns: undefined
                           },
"set_duty_guide":
{ Args: { "url": string }; Returns: undefined
                           },
"set_esncard_prices":
{ Args: { "external_cents": number,"internal_cents": number }; Returns: undefined
                           },
"set_event_cover":
{ Args: { "event": string,"path": string }; Returns: string
                           },
"set_group_role":
{ Args: { "member": boolean,"member_email": string,"member_role": Database["public"]['Enums']["app_role"] }; Returns: undefined
                           },
"set_idea_partners":
{ Args: { "idea": string,"partners": Json }; Returns: undefined
                           },
"set_my_google_calendar":
{ Args: { "turn_on": boolean }; Returns: undefined
                           },
"set_my_payout_details":
{ Args: { "account_holder"?: string,"iban"?: string,"method": string,"paypal_email"?: string }; Returns: number
                           },
"set_my_visibility":
{ Args: { "constellation"?: Database["public"]['Enums']["visibility_level"],"quilt"?: Database["public"]['Enums']["visibility_level"],"screens"?: Database["public"]['Enums']["visibility_level"] }; Returns: undefined
                           },
"set_payout_details":
{ Args: { "account_holder"?: string,"claim": string,"iban"?: string,"method": string,"paypal_email"?: string }; Returns: undefined
                           },
"set_pretix_ready":
{ Args: { "event": string,"link"?: string,"ready": boolean }; Returns: undefined
                           },
"settle_event_series":
{ Args: { "apart"?: boolean,"earlier"?: (string)[],"event": string,"new_category": string,"new_name": string }; Returns: string
                           },
"sign_in":
{ Args: { "attendee_key"?: string,"esn_card"?: boolean,"event": string,"exchange_program"?: string,"first_name": string,"kiosk"?: boolean,"last_name": string,"nationality"?: string,"notice_version": string,"terms_version": string,"university"?: string }; Returns: undefined
                           },
"sign_up_internal":
{ Args: { "internal_event": string }; Returns: string
                           },
"signins_close_at":
{ Args: { "event_date": string }; Returns: string
                           },
"signins_open_at":
{ Args: { "event_date": string }; Returns: string
                           },
"staging_upsert_demo_user":
{ Args: { "user_email": string,"user_id": string,"user_name": string,"user_password": string }; Returns: undefined
                           },
"staging_wipe":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"staging_wipe_plan":
{ Args: Record<PropertyKey, never>; Returns: {
              "action": string,"table_name": string
            }[]
                           },
"store_workspace_files":
{ Args: { "event": string,"folder": string,"listed": Json }; Returns: undefined
                           },
"submit_description":
{ Args: { "event": string,"rendered": string }; Returns: undefined
                           },
"submit_volunteer_form":
{ Args: { "choices": Json,"cycle": string,"max_events"?: number,"max_oc"?: number,"note"?: string }; Returns: string
                           },
"sugar_admin_queue":
{ Args: Record<PropertyKey, never>; Returns: Json[]
                           },
"sugar_approve":
{ Args: { "note": string }; Returns: undefined
                           },
"sugar_board":
{ Args: { "before_at"?: string,"before_id"?: string,"board_id": string,"board_kind": string,"max_rows"?: number,"tab"?: string }; Returns: Json[]
                           },
"sugar_decline":
{ Args: { "note": string }; Returns: undefined
                           },
"sugar_delete_own":
{ Args: { "note": string }; Returns: undefined
                           },
"sugar_event_pending":
{ Args: { "event": string }; Returns: Json[]
                           },
"sugar_hide":
{ Args: { "note": string }; Returns: undefined
                           },
"sugar_last_sent":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"sugar_latest":
{ Args: { "max_rows"?: number }; Returns: Json[]
                           },
"sugar_mark_seen":
{ Args: { "board_name"?: string }; Returns: undefined
                           },
"sugar_note_reactors":
{ Args: { "note": string }; Returns: {
              "kind": Database["public"]['Enums']["sugar_reaction_kind"],"member_id": string,"name": string
            }[]
                           },
"sugar_participant_waiting":
{ Args: { "event_ids": (string)[] }; Returns: {
              "event_id": string,"event_title": string,"waiting": number
            }[]
                           },
"sugar_pending_for_me":
{ Args: Record<PropertyKey, never>; Returns: Json[]
                           },
"sugar_react_toggle":
{ Args: { "kind": Database["public"]['Enums']["sugar_reaction_kind"],"note": string }; Returns: boolean
                           },
"sugar_report":
{ Args: { "note": string,"reason"?: string }; Returns: undefined
                           },
"sugar_resolve_report":
{ Args: { "decision": string,"note": string }; Returns: undefined
                           },
"sugar_team_label":
{ Args: { "team": Database["public"]['Enums']["app_role"] }; Returns: string
                           },
"sugar_teams":
{ Args: Record<PropertyKey, never>; Returns: {
              "label": string,"mine": boolean,"team": Database["public"]['Enums']["app_role"]
            }[]
                           },
"sugar_unread_count":
{ Args: Record<PropertyKey, never>; Returns: {
              "pending": number,"unread": number
            }[]
                           },
"suggest_reimbursement":
{ Args: { "amount_cents": number,"budget_left_cents"?: number,"claim_role": string,"days"?: number,"preapproved"?: boolean,"rule": string }; Returns: {
              "flags": (string)[],"suggested_cents": number
            }[]
                           },
"take_duty":
{ Args: { "duty": string,"internal_event": string }; Returns: undefined
                           },
"test_close_due_forms":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"test_cron_jobs":
{ Args: Record<PropertyKey, never>; Returns: {
              "command": string,"jobname": string,"schedule": string
            }[]
                           },
"test_invoke_job_runner":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"unmark_esn_uploaded":
{ Args: { "event": string }; Returns: undefined
                           },
"withdraw_big_event_answer":
{ Args: { "event": string }; Returns: undefined
                           },
"withdraw_internal":
{ Args: { "internal_event": string }; Returns: undefined
                           },
"withdraw_receipt":
{ Args: { "claim": string }; Returns: undefined
                           },
"workspace_domain":
{ Args: Record<PropertyKey, never>; Returns: string
                           }
          }
          Enums: {
            "app_role": "events"|"comms"|"finance"|"treasurer"|"executive"|"admin"|"hr"|"vice_president"|"newbie"|"board","cycle_status": "planning"|"form_open"|"form_closed"|"allocated"|"confirmed","event_status": "draft"|"scheduled"|"understaffed"|"confirmed"|"cancelled"|"dropped"|"completed","event_type": "standard"|"special"|"day_trip"|"weekend_trip","internal_kind": "internal"|"stammtisch"|"tuesday_talk"|"board_meeting"|"office_hour","sugar_reaction_kind": "heart"|"clap"|"laugh"|"sparkle","sugar_source": "member"|"participant","sugar_status": "pending"|"visible"|"hidden"|"reported"|"removed","sugar_visibility": "public"|"private","visibility_level": "public"|"members"|"hidden"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "app_role": ["events", "comms", "finance", "treasurer", "executive", "admin", "hr", "vice_president", "newbie", "board"],"cycle_status": ["planning", "form_open", "form_closed", "allocated", "confirmed"],"event_status": ["draft", "scheduled", "understaffed", "confirmed", "cancelled", "dropped", "completed"],"event_type": ["standard", "special", "day_trip", "weekend_trip"],"internal_kind": ["internal", "stammtisch", "tuesday_talk", "board_meeting", "office_hour"],"sugar_reaction_kind": ["heart", "clap", "laugh", "sparkle"],"sugar_source": ["member", "participant"],"sugar_status": ["pending", "visible", "hidden", "reported", "removed"],"sugar_visibility": ["public", "private"],"visibility_level": ["public", "members", "hidden"]
          }
        }
} as const
