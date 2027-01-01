export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      accepted_documents: {
        Row: {
          acceptance_id: string
          client_id: string
          created_at: string
          evidence_hash: string
          id: string
          instance_id: string
          mime_type: string
          revision_id: string
          storage_bucket: string
          storage_path: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          acceptance_id: string
          client_id: string
          created_at?: string
          evidence_hash: string
          id?: string
          instance_id: string
          mime_type?: string
          revision_id: string
          storage_bucket?: string
          storage_path: string
          user_id: string
        }
        Update: {
          acceptance_id?: string
          client_id?: string
          created_at?: string
          evidence_hash?: string
          id?: string
          instance_id?: string
          mime_type?: string
          revision_id?: string
          storage_bucket?: string
          storage_path?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "accepted_documents_acceptance_id_fkey"
            columns: ["acceptance_id"]
            isOneToOne: false
            referencedRelation: "agreement_acceptances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accepted_documents_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accepted_documents_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: false
            referencedRelation: "agreement_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "accepted_documents_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "agreement_revisions"
            referencedColumns: ["id"]
          },
        ]
      }
      agreement_acceptances: {
        Row: {
          accepted_at: string
          answers: NonNullable<Json>
          client_id: string
          evidence_hash: string
          id: string
          instance_id: string
          invitation_id: string
          ip_address: string | null
          revision_id: string
          typed_name: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          answers: NonNullable<Json>
          client_id: string
          evidence_hash: string
          id?: string
          instance_id: string
          invitation_id: string
          ip_address?: string | null
          revision_id: string
          typed_name: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          accepted_at?: string
          answers?: NonNullable<Json>
          client_id?: string
          evidence_hash?: string
          id?: string
          instance_id?: string
          invitation_id?: string
          ip_address?: string | null
          revision_id?: string
          typed_name?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agreement_acceptances_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreement_acceptances_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: false
            referencedRelation: "agreement_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreement_acceptances_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: true
            referencedRelation: "agreement_invitations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreement_acceptances_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "agreement_revisions"
            referencedColumns: ["id"]
          },
        ]
      }
      agreement_audit_events: {
        Row: {
          correlation_id: string | null
          created_at: string
          event_type: string
          id: string
          instance_id: string | null
          invitation_id: string | null
          metadata: NonNullable<Json>
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          correlation_id?: string | null
          created_at?: string
          event_type: string
          id?: string
          instance_id?: string | null
          invitation_id?: string | null
          metadata?: NonNullable<Json>
          user_id?: string | null
        }
        Update: {
          correlation_id?: string | null
          created_at?: string
          event_type?: string
          id?: string
          instance_id?: string | null
          invitation_id?: string | null
          metadata?: NonNullable<Json>
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agreement_audit_events_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: false
            referencedRelation: "agreement_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreement_audit_events_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: false
            referencedRelation: "agreement_invitations"
            referencedColumns: ["id"]
          },
        ]
      }
      agreement_instances: {
        Row: {
          client_id: string
          content: NonNullable<Json>
          controls: NonNullable<Json>
          created_at: string
          current_revision_id: string | null
          id: string
          language: string | null
          status: Database["public"]["Enums"]["agreement_instance_status"]
          template_version_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          content?: NonNullable<Json>
          controls?: NonNullable<Json>
          created_at?: string
          current_revision_id?: string | null
          id?: string
          language?: string | null
          status?: Database["public"]["Enums"]["agreement_instance_status"]
          template_version_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string
          content?: NonNullable<Json>
          controls?: NonNullable<Json>
          created_at?: string
          current_revision_id?: string | null
          id?: string
          language?: string | null
          status?: Database["public"]["Enums"]["agreement_instance_status"]
          template_version_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agreement_instances_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreement_instances_current_revision_fk"
            columns: ["current_revision_id"]
            isOneToOne: false
            referencedRelation: "agreement_revisions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreement_instances_template_version_id_fkey"
            columns: ["template_version_id"]
            isOneToOne: false
            referencedRelation: "agreement_template_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      agreement_invitations: {
        Row: {
          accepted_at: string | null
          client_id: string
          created_at: string
          email_bound: string
          expires_at: string
          id: string
          instance_id: string
          language: string | null
          opened_at: string | null
          revision_id: string
          revoked_at: string | null
          token_hash: string
          updated_at: string
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          client_id: string
          created_at?: string
          email_bound: string
          expires_at: string
          id?: string
          instance_id: string
          language?: string | null
          opened_at?: string | null
          revision_id: string
          revoked_at?: string | null
          token_hash: string
          updated_at?: string
          user_id: string
          verified_at?: string | null
        }
        Update: {
          accepted_at?: string | null
          client_id?: string
          created_at?: string
          email_bound?: string
          expires_at?: string
          id?: string
          instance_id?: string
          language?: string | null
          opened_at?: string | null
          revision_id?: string
          revoked_at?: string | null
          token_hash?: string
          updated_at?: string
          user_id?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "agreement_invitations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreement_invitations_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: false
            referencedRelation: "agreement_instances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreement_invitations_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "agreement_revisions"
            referencedColumns: ["id"]
          },
        ]
      }
      agreement_otp_challenges: {
        Row: {
          attempts: number
          consumed_at: string | null
          created_at: string
          expires_at: string
          id: string
          invitation_id: string
          max_attempts: number
          otp_hash: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          consumed_at?: string | null
          created_at?: string
          expires_at: string
          id?: string
          invitation_id: string
          max_attempts?: number
          otp_hash: string
        }
        Update: {
          attempts?: number
          consumed_at?: string | null
          created_at?: string
          expires_at?: string
          id?: string
          invitation_id?: string
          max_attempts?: number
          otp_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "agreement_otp_challenges_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: false
            referencedRelation: "agreement_invitations"
            referencedColumns: ["id"]
          },
        ]
      }
      agreement_revisions: {
        Row: {
          content_hash: string
          content_snapshot: NonNullable<Json>
          controls_snapshot: NonNullable<Json>
          created_at: string
          id: string
          instance_id: string
          language: string | null
          revision_number: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content_hash: string
          content_snapshot: NonNullable<Json>
          controls_snapshot: NonNullable<Json>
          created_at?: string
          id?: string
          instance_id: string
          language?: string | null
          revision_number: number
          user_id: string
        }
        Update: {
          content_hash?: string
          content_snapshot?: NonNullable<Json>
          controls_snapshot?: NonNullable<Json>
          created_at?: string
          id?: string
          instance_id?: string
          language?: string | null
          revision_number?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "agreement_revisions_instance_id_fkey"
            columns: ["instance_id"]
            isOneToOne: false
            referencedRelation: "agreement_instances"
            referencedColumns: ["id"]
          },
        ]
      }
      agreement_template_versions: {
        Row: {
          activated_at: string | null
          content: NonNullable<Json>
          controls: NonNullable<Json>
          created_at: string
          id: string
          status: Database["public"]["Enums"]["agreement_version_status"]
          template_id: string
          updated_at: string
          user_id: string
          version_number: number
        }
        ComputedFields: never
        Insert: {
          activated_at?: string | null
          content?: NonNullable<Json>
          controls?: NonNullable<Json>
          created_at?: string
          id?: string
          status?: Database["public"]["Enums"]["agreement_version_status"]
          template_id: string
          updated_at?: string
          user_id: string
          version_number: number
        }
        Update: {
          activated_at?: string | null
          content?: NonNullable<Json>
          controls?: NonNullable<Json>
          created_at?: string
          id?: string
          status?: Database["public"]["Enums"]["agreement_version_status"]
          template_id?: string
          updated_at?: string
          user_id?: string
          version_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "agreement_template_versions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "agreement_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      agreement_templates: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_system_starter: boolean
          language: string
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_system_starter?: boolean
          language?: string
          name: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_system_starter?: boolean
          language?: string
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      agreement_verified_sessions: {
        Row: {
          created_at: string
          expires_at: string
          id: string
          invitation_id: string
          revision_id: string
          session_token_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          id?: string
          invitation_id: string
          revision_id: string
          session_token_hash: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          id?: string
          invitation_id?: string
          revision_id?: string
          session_token_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "agreement_verified_sessions_invitation_id_fkey"
            columns: ["invitation_id"]
            isOneToOne: false
            referencedRelation: "agreement_invitations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "agreement_verified_sessions_revision_id_fkey"
            columns: ["revision_id"]
            isOneToOne: false
            referencedRelation: "agreement_revisions"
            referencedColumns: ["id"]
          },
        ]
      }
      app_user_connections: {
        Row: {
          connection_key_ciphertext: string
          connector_id: string
          created_at: string
          id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          connection_key_ciphertext: string
          connector_id: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          connection_key_ciphertext?: string
          connector_id?: string
          created_at?: string
          id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      appointments: {
        Row: {
          cancellation_reason: string | null
          client_id: string
          confirmation_status: string
          confirmation_timestamp: string | null
          created_at: string
          duration_minutes: number
          flex_price_applied: boolean
          group_session_id: string | null
          guardian_link_ids: string[]
          id: string
          includes_child: boolean
          is_demo: boolean
          notes: string | null
          payment_status: string
          price: number
          price_override_reason: string | null
          recurring_rule_id: string | null
          scheduled_at: string
          seed_batch_id: string | null
          seed_source: string | null
          service_id: string
          standard_price: number | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancellation_reason?: string | null
          client_id: string
          confirmation_status?: string
          confirmation_timestamp?: string | null
          created_at?: string
          duration_minutes?: number
          flex_price_applied?: boolean
          group_session_id?: string | null
          guardian_link_ids?: string[]
          id?: string
          includes_child?: boolean
          is_demo?: boolean
          notes?: string | null
          payment_status?: string
          price?: number
          price_override_reason?: string | null
          recurring_rule_id?: string | null
          scheduled_at: string
          seed_batch_id?: string | null
          seed_source?: string | null
          service_id: string
          standard_price?: number | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          cancellation_reason?: string | null
          client_id?: string
          confirmation_status?: string
          confirmation_timestamp?: string | null
          created_at?: string
          duration_minutes?: number
          flex_price_applied?: boolean
          group_session_id?: string | null
          guardian_link_ids?: string[]
          id?: string
          includes_child?: boolean
          is_demo?: boolean
          notes?: string | null
          payment_status?: string
          price?: number
          price_override_reason?: string | null
          recurring_rule_id?: string | null
          scheduled_at?: string
          seed_batch_id?: string | null
          seed_source?: string | null
          service_id?: string
          standard_price?: number | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "appointments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_group_session_id_fkey"
            columns: ["group_session_id"]
            isOneToOne: false
            referencedRelation: "group_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "appointments_service_id_fkey"
            columns: ["service_id"]
            isOneToOne: false
            referencedRelation: "services"
            referencedColumns: ["id"]
          },
        ]
      }
      booking_availability: {
        Row: {
          buffer_minutes: number
          created_at: string
          end_time: string
          id: string
          is_enabled: boolean
          max_horizon_days: number
          min_notice_hours: number
          session_duration_minutes: number
          sort_order: number
          start_time: string
          updated_at: string
          user_id: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          buffer_minutes?: number
          created_at?: string
          end_time?: string
          id?: string
          is_enabled?: boolean
          max_horizon_days?: number
          min_notice_hours?: number
          session_duration_minutes?: number
          sort_order?: number
          start_time?: string
          updated_at?: string
          user_id: string
          weekday: number
        }
        Update: {
          buffer_minutes?: number
          created_at?: string
          end_time?: string
          id?: string
          is_enabled?: boolean
          max_horizon_days?: number
          min_notice_hours?: number
          session_duration_minutes?: number
          sort_order?: number
          start_time?: string
          updated_at?: string
          user_id?: string
          weekday?: number
        }
        Relationships: []
      }
      booking_links: {
        Row: {
          created_at: string
          display_name: string | null
          id: string
          is_active: boolean
          mode: string
          slug: string | null
          token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          id?: string
          is_active?: boolean
          mode?: string
          slug?: string | null
          token?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          id?: string
          is_active?: boolean
          mode?: string
          slug?: string | null
          token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      booking_requests: {
        Row: {
          created_at: string
          email: string | null
          id: string
          language: string | null
          message: string | null
          name: string
          phone: string | null
          request_type: string | null
          request_type_other: string | null
          source: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          language?: string | null
          message?: string | null
          name: string
          phone?: string | null
          request_type?: string | null
          request_type_other?: string | null
          source?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          language?: string | null
          message?: string | null
          name?: string
          phone?: string | null
          request_type?: string | null
          request_type_other?: string | null
          source?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: []
      }
      breakeven_goals: {
        Row: {
          buffer: number
          created_at: string
          description: string | null
          desired_income: number
          fixed_expenses: number
          goal_number: number
          goal_type: string
          id: string
          is_demo: boolean
          label: string
          seed_batch_id: string | null
          seed_source: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          buffer?: number
          created_at?: string
          description?: string | null
          desired_income?: number
          fixed_expenses?: number
          goal_number?: number
          goal_type?: string
          id?: string
          is_demo?: boolean
          label?: string
          seed_batch_id?: string | null
          seed_source?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          buffer?: number
          created_at?: string
          description?: string | null
          desired_income?: number
          fixed_expenses?: number
          goal_number?: number
          goal_type?: string
          id?: string
          is_demo?: boolean
          label?: string
          seed_batch_id?: string | null
          seed_source?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      child_parent_work: {
        Row: {
          cadence_enabled: boolean
          cadence_every: number
          cadence_mode: string
          client_id: string
          count_joint: boolean
          created_at: string
          guardian_link_ids: string[]
          id: string
          notes: string
          start_date: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cadence_enabled?: boolean
          cadence_every?: number
          cadence_mode?: string
          client_id: string
          count_joint?: boolean
          created_at?: string
          guardian_link_ids?: string[]
          id?: string
          notes?: string
          start_date?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cadence_enabled?: boolean
          cadence_every?: number
          cadence_mode?: string
          client_id?: string
          count_joint?: boolean
          created_at?: string
          guardian_link_ids?: string[]
          id?: string
          notes?: string
          start_date?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "child_parent_work_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: true
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_attachments: {
        Row: {
          appointment_id: string | null
          client_id: string
          created_at: string
          file_name: string
          file_path: string
          file_size: number
          file_type: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          client_id: string
          created_at?: string
          file_name: string
          file_path: string
          file_size?: number
          file_type?: string
          id?: string
          user_id: string
        }
        Update: {
          appointment_id?: string | null
          client_id?: string
          created_at?: string
          file_name?: string
          file_path?: string
          file_size?: number
          file_type?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_attachments_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_attachments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_credits: {
        Row: {
          amount: number
          client_id: string
          created_at: string
          description: string | null
          id: string
          income_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          client_id: string
          created_at?: string
          description?: string | null
          id?: string
          income_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          client_id?: string
          created_at?: string
          description?: string | null
          id?: string
          income_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      client_guardians: {
        Row: {
          archive_reason: string | null
          archived_at: string | null
          client_id: string
          created_at: string
          guardian_id: string
          id: string
          is_payer: boolean
          is_primary: boolean
          is_verified_representative: boolean
          parent_meeting_every: number | null
          parent_meeting_joint: boolean
          parent_meeting_since: string | null
          receives_reminders: boolean
          relationship: string
          relationship_other: string | null
          updated_at: string
          user_id: string
          verified_at: string | null
          verified_note: string | null
        }
        ComputedFields: never
        Insert: {
          archive_reason?: string | null
          archived_at?: string | null
          client_id: string
          created_at?: string
          guardian_id: string
          id?: string
          is_payer?: boolean
          is_primary?: boolean
          is_verified_representative?: boolean
          parent_meeting_every?: number | null
          parent_meeting_joint?: boolean
          parent_meeting_since?: string | null
          receives_reminders?: boolean
          relationship?: string
          relationship_other?: string | null
          updated_at?: string
          user_id: string
          verified_at?: string | null
          verified_note?: string | null
        }
        Update: {
          archive_reason?: string | null
          archived_at?: string | null
          client_id?: string
          created_at?: string
          guardian_id?: string
          id?: string
          is_payer?: boolean
          is_primary?: boolean
          is_verified_representative?: boolean
          parent_meeting_every?: number | null
          parent_meeting_joint?: boolean
          parent_meeting_since?: string | null
          receives_reminders?: boolean
          relationship?: string
          relationship_other?: string | null
          updated_at?: string
          user_id?: string
          verified_at?: string | null
          verified_note?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_guardians_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_guardians_guardian_same_owner_fkey"
            columns: ["guardian_id", "user_id"]
            isOneToOne: false
            referencedRelation: "guardian_contacts"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      client_import_batches: {
        Row: {
          client_ids: string[]
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_ids?: string[]
          created_at?: string
          id: string
          user_id: string
        }
        Update: {
          client_ids?: string[]
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      client_language_audit: {
        Row: {
          actor_id: string | null
          client_id: string
          created_at: string
          id: string
          new_language: string | null
          previous_language: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          client_id: string
          created_at?: string
          id?: string
          new_language?: string | null
          previous_language?: string | null
          user_id: string
        }
        Update: {
          actor_id?: string | null
          client_id?: string
          created_at?: string
          id?: string
          new_language?: string | null
          previous_language?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_language_audit_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_notes_raw: {
        Row: {
          appointment_id: string | null
          client_id: string
          content_ct: string | null
          created_at: string
          id: string
          included_in_supervision: boolean
          is_demo: boolean
          seed_batch_id: string | null
          seed_source: string | null
          supervision_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          client_id: string
          content_ct?: string | null
          created_at?: string
          id?: string
          included_in_supervision?: boolean
          is_demo?: boolean
          seed_batch_id?: string | null
          seed_source?: string | null
          supervision_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          appointment_id?: string | null
          client_id?: string
          content_ct?: string | null
          created_at?: string
          id?: string
          included_in_supervision?: boolean
          is_demo?: boolean
          seed_batch_id?: string | null
          seed_source?: string | null
          supervision_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_notes_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_notes_supervision_id_fkey"
            columns: ["supervision_id"]
            isOneToOne: false
            referencedRelation: "supervisions"
            referencedColumns: ["id"]
          },
        ]
      }
      client_opening_debt_payments: {
        Row: {
          amount: number
          debt_id: string
          id: string
          income_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          debt_id: string
          id?: string
          income_id: string
          user_id: string
        }
        Update: {
          amount?: number
          debt_id?: string
          id?: string
          income_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_opening_debt_payments_debt_id_fkey"
            columns: ["debt_id"]
            isOneToOne: false
            referencedRelation: "client_opening_debt_balances"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_opening_debt_payments_debt_id_fkey"
            columns: ["debt_id"]
            isOneToOne: false
            referencedRelation: "client_opening_debts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_opening_debt_payments_income_id_fkey"
            columns: ["income_id"]
            isOneToOne: true
            referencedRelation: "income"
            referencedColumns: ["id"]
          },
        ]
      }
      client_opening_debts: {
        Row: {
          client_id: string
          created_at: string
          id: string
          original_amount: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          id?: string
          original_amount: number
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          id?: string
          original_amount?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "client_opening_debts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      client_price_changes: {
        Row: {
          appointment_id: string | null
          change_type: string
          client_id: string
          created_at: string
          id: string
          new_price: number
          old_price: number | null
          reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          change_type?: string
          client_id: string
          created_at?: string
          id?: string
          new_price: number
          old_price?: number | null
          reason?: string | null
          user_id: string
        }
        Update: {
          appointment_id?: string | null
          change_type?: string
          client_id?: string
          created_at?: string
          id?: string
          new_price?: number
          old_price?: number | null
          reason?: string | null
          user_id?: string
        }
        Relationships: []
      }
      client_sources: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          source_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          source_type?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          source_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      client_status_audit: {
        Row: {
          archive_comment: string | null
          archive_reason: string | null
          client_id: string
          created_at: string
          id: string
          new_status: string
          old_status: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archive_comment?: string | null
          archive_reason?: string | null
          client_id: string
          created_at?: string
          id?: string
          new_status: string
          old_status?: string | null
          user_id: string
        }
        Update: {
          archive_comment?: string | null
          archive_reason?: string | null
          client_id?: string
          created_at?: string
          id?: string
          new_status?: string
          old_status?: string | null
          user_id?: string
        }
        Relationships: []
      }
      clients: {
        Row: {
          archive_comment: string | null
          archive_reason: string | null
          archived_at: string | null
          archived_by: string | null
          base_price: number | null
          billing_address: string | null
          billing_company_name: string | null
          billing_country: string | null
          billing_tax_id: string | null
          campaign_id: string | null
          communication_language: string | null
          confirmation_required: boolean
          created_at: string
          date_of_birth: string | null
          email: string | null
          flexible_session_price: boolean
          id: string
          is_child: boolean
          is_demo: boolean
          name: string
          notes: string | null
          notification_preference: string
          phone: string | null
          prepaid_sessions_mode: boolean
          pricing_mode: string
          referred_by_client_id: string | null
          referred_by_name: string | null
          seed_batch_id: string | null
          seed_source: string | null
          source_id: string | null
          status: string
          telegram: string | null
          telegram_chat_id: string | null
          telegram_last_notification_at: string | null
          telegram_link_status: string
          telegram_link_token: string | null
          telegram_linked_at: string | null
          unarchived_at: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archive_comment?: string | null
          archive_reason?: string | null
          archived_at?: string | null
          archived_by?: string | null
          base_price?: number | null
          billing_address?: string | null
          billing_company_name?: string | null
          billing_country?: string | null
          billing_tax_id?: string | null
          campaign_id?: string | null
          communication_language?: string | null
          confirmation_required?: boolean
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          flexible_session_price?: boolean
          id?: string
          is_child?: boolean
          is_demo?: boolean
          name: string
          notes?: string | null
          notification_preference?: string
          phone?: string | null
          prepaid_sessions_mode?: boolean
          pricing_mode?: string
          referred_by_client_id?: string | null
          referred_by_name?: string | null
          seed_batch_id?: string | null
          seed_source?: string | null
          source_id?: string | null
          status?: string
          telegram?: string | null
          telegram_chat_id?: string | null
          telegram_last_notification_at?: string | null
          telegram_link_status?: string
          telegram_link_token?: string | null
          telegram_linked_at?: string | null
          unarchived_at?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          archive_comment?: string | null
          archive_reason?: string | null
          archived_at?: string | null
          archived_by?: string | null
          base_price?: number | null
          billing_address?: string | null
          billing_company_name?: string | null
          billing_country?: string | null
          billing_tax_id?: string | null
          campaign_id?: string | null
          communication_language?: string | null
          confirmation_required?: boolean
          created_at?: string
          date_of_birth?: string | null
          email?: string | null
          flexible_session_price?: boolean
          id?: string
          is_child?: boolean
          is_demo?: boolean
          name?: string
          notes?: string | null
          notification_preference?: string
          phone?: string | null
          prepaid_sessions_mode?: boolean
          pricing_mode?: string
          referred_by_client_id?: string | null
          referred_by_name?: string | null
          seed_batch_id?: string | null
          seed_source?: string | null
          source_id?: string | null
          status?: string
          telegram?: string | null
          telegram_chat_id?: string | null
          telegram_last_notification_at?: string | null
          telegram_link_status?: string
          telegram_link_token?: string | null
          telegram_linked_at?: string | null
          unarchived_at?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_referred_by_client_id_fkey"
            columns: ["referred_by_client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clients_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "client_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      data_access_audit: {
        Row: {
          action: string
          at: string
          entity_id: string | null
          entity_type: string
          id: string
          metadata: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          metadata?: Json | null
          user_id: string
        }
        Update: {
          action?: string
          at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          metadata?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      days_off: {
        Row: {
          created_at: string
          custom_end_time: string | null
          custom_start_time: string | null
          date: string
          id: string
          is_non_working: boolean
          label: string | null
          series_id: string | null
          type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_end_time?: string | null
          custom_start_time?: string | null
          date: string
          id?: string
          is_non_working?: boolean
          label?: string | null
          series_id?: string | null
          type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          custom_end_time?: string | null
          custom_start_time?: string | null
          date?: string
          id?: string
          is_non_working?: boolean
          label?: string | null
          series_id?: string | null
          type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      demo_workspace_audit: {
        Row: {
          action: string
          created_at: string
          details: Json | null
          id: string
          seed_batch_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: Json | null
          id?: string
          seed_batch_id?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: Json | null
          id?: string
          seed_batch_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      domain_status_checks: {
        Row: {
          created_at: string
          host: string
          id: string
          last_checked_at: string
          last_error: string | null
          last_latency_ms: number | null
          last_state: string
          last_status_code: number | null
          last_transition_at: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          host: string
          id?: string
          last_checked_at?: string
          last_error?: string | null
          last_latency_ms?: number | null
          last_state?: string
          last_status_code?: number | null
          last_transition_at?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          host?: string
          id?: string
          last_checked_at?: string
          last_error?: string | null
          last_latency_ms?: number | null
          last_state?: string
          last_status_code?: number | null
          last_transition_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      entitlements: {
        Row: {
          active_from: string
          active_until: string | null
          created_at: string
          feature_code: string
          id: string
          is_active: boolean
          source_ref: string | null
          source_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_from?: string
          active_until?: string | null
          created_at?: string
          feature_code: string
          id?: string
          is_active?: boolean
          source_ref?: string | null
          source_type: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active_from?: string
          active_until?: string | null
          created_at?: string
          feature_code?: string
          id?: string
          is_active?: boolean
          source_ref?: string | null
          source_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      expected_payments: {
        Row: {
          amount: number
          appointment_id: string
          cancellation_reason: string | null
          cancelled_at: string | null
          cancelled_by: string | null
          client_id: string
          created_at: string
          id: string
          is_demo: boolean
          paid_at: string | null
          payment_method: string | null
          seed_batch_id: string | null
          seed_source: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          appointment_id: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          client_id: string
          created_at?: string
          id?: string
          is_demo?: boolean
          paid_at?: string | null
          payment_method?: string | null
          seed_batch_id?: string | null
          seed_source?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          appointment_id?: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          cancelled_by?: string | null
          client_id?: string
          created_at?: string
          id?: string
          is_demo?: boolean
          paid_at?: string | null
          payment_method?: string | null
          seed_batch_id?: string | null
          seed_source?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expected_payments_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expected_payments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      expenses: {
        Row: {
          amount: number
          campaign_id: string | null
          category: string
          created_at: string
          date: string
          description: string | null
          id: string
          instance_status: string
          is_demo: boolean
          is_last_day_of_month: boolean
          is_recurring: boolean
          is_template: boolean
          paid_date: string | null
          payment_status: string
          recurrence_type: string | null
          recurring_group_id: string | null
          recurring_start_date: string | null
          seed_batch_id: string | null
          seed_source: string | null
          source_id: string | null
          tax_setting_id: string | null
          template_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          campaign_id?: string | null
          category: string
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          instance_status?: string
          is_demo?: boolean
          is_last_day_of_month?: boolean
          is_recurring?: boolean
          is_template?: boolean
          paid_date?: string | null
          payment_status?: string
          recurrence_type?: string | null
          recurring_group_id?: string | null
          recurring_start_date?: string | null
          seed_batch_id?: string | null
          seed_source?: string | null
          source_id?: string | null
          tax_setting_id?: string | null
          template_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          campaign_id?: string | null
          category?: string
          created_at?: string
          date?: string
          description?: string | null
          id?: string
          instance_status?: string
          is_demo?: boolean
          is_last_day_of_month?: boolean
          is_recurring?: boolean
          is_template?: boolean
          paid_date?: string | null
          payment_status?: string
          recurrence_type?: string | null
          recurring_group_id?: string | null
          recurring_start_date?: string | null
          seed_batch_id?: string | null
          seed_source?: string | null
          source_id?: string | null
          tax_setting_id?: string | null
          template_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "expenses_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "marketing_campaigns"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "client_sources"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_tax_setting_id_fkey"
            columns: ["tax_setting_id"]
            isOneToOne: false
            referencedRelation: "tax_settings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "expenses_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      flexible_price_audit: {
        Row: {
          action: string
          actual_amount: number | null
          appointment_id: string | null
          client_id: string | null
          created_at: string
          id: string
          new_value: Json | null
          old_value: Json | null
          payment_date: string | null
          payment_source: string | null
          standard_price: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actual_amount?: number | null
          appointment_id?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          payment_date?: string | null
          payment_source?: string | null
          standard_price?: number | null
          user_id: string
        }
        Update: {
          action?: string
          actual_amount?: number | null
          appointment_id?: string | null
          client_id?: string | null
          created_at?: string
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          payment_date?: string | null
          payment_source?: string | null
          standard_price?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "flexible_price_audit_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flexible_price_audit_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
      gdpr_deletion_requests: {
        Row: {
          cancelled_at: string | null
          executed_at: string | null
          id: string
          reason: string | null
          requested_at: string
          scheduled_for: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancelled_at?: string | null
          executed_at?: string | null
          id?: string
          reason?: string | null
          requested_at?: string
          scheduled_for?: string
          user_id: string
        }
        Update: {
          cancelled_at?: string | null
          executed_at?: string | null
          id?: string
          reason?: string | null
          requested_at?: string
          scheduled_for?: string
          user_id?: string
        }
        Relationships: []
      }
      google_calendar_connections: {
        Row: {
          availability_calendar_ids: string[]
          created_at: string
          destination_calendar_id: string | null
          destination_calendar_name: string | null
          google_account_email: string | null
          is_enabled: boolean
          last_error: string | null
          last_sync_at: string | null
          reconnect_required: boolean
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          availability_calendar_ids?: string[]
          created_at?: string
          destination_calendar_id?: string | null
          destination_calendar_name?: string | null
          google_account_email?: string | null
          is_enabled?: boolean
          last_error?: string | null
          last_sync_at?: string | null
          reconnect_required?: boolean
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          availability_calendar_ids?: string[]
          created_at?: string
          destination_calendar_id?: string | null
          destination_calendar_name?: string | null
          google_account_email?: string | null
          is_enabled?: boolean
          last_error?: string | null
          last_sync_at?: string | null
          reconnect_required?: boolean
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      google_calendar_event_links: {
        Row: {
          created_at: string
          google_calendar_id: string
          google_etag: string | null
          google_event_id: string
          id: string
          last_synced_at: string
          payload_hash: string | null
          source_id: string
          source_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          google_calendar_id: string
          google_etag?: string | null
          google_event_id: string
          id?: string
          last_synced_at?: string
          payload_hash?: string | null
          source_id: string
          source_type: string
          user_id: string
        }
        Update: {
          created_at?: string
          google_calendar_id?: string
          google_etag?: string | null
          google_event_id?: string
          id?: string
          last_synced_at?: string
          payload_hash?: string | null
          source_id?: string
          source_type?: string
          user_id?: string
        }
        Relationships: []
      }
      google_calendar_external_blocks: {
        Row: {
          created_at: string
          ends_at: string
          google_calendar_id: string
          google_event_id: string
          id: string
          is_all_day: boolean
          starts_at: string
          updated_at: string
          user_id: string
          wall_end: string
          wall_start: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          ends_at: string
          google_calendar_id: string
          google_event_id: string
          id?: string
          is_all_day?: boolean
          starts_at: string
          updated_at?: string
          user_id: string
          wall_end: string
          wall_start: string
        }
        Update: {
          created_at?: string
          ends_at?: string
          google_calendar_id?: string
          google_event_id?: string
          id?: string
          is_all_day?: boolean
          starts_at?: string
          updated_at?: string
          user_id?: string
          wall_end?: string
          wall_start?: string
        }
        Relationships: []
      }
      google_calendar_issues: {
        Row: {
          created_at: string
          detail: string | null
          id: string
          kind: string
          resolved_at: string | null
          source_id: string | null
          source_type: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          detail?: string | null
          id?: string
          kind: string
          resolved_at?: string | null
          source_id?: string | null
          source_type?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          detail?: string | null
          id?: string
          kind?: string
          resolved_at?: string | null
          source_id?: string | null
          source_type?: string | null
          user_id?: string
        }
        Relationships: []
      }
      google_calendar_sync_queue: {
        Row: {
          attempts: number
          created_at: string
          id: number
          last_error: string | null
          next_attempt_at: string
          source_id: string
          source_type: string
          updated_at: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          id?: never
          last_error?: string | null
          next_attempt_at?: string
          source_id: string
          source_type: string
          updated_at?: string
          user_id: string
          version?: number
        }
        Update: {
          attempts?: number
          created_at?: string
          id?: never
          last_error?: string | null
          next_attempt_at?: string
          source_id?: string
          source_type?: string
          updated_at?: string
          user_id?: string
          version?: number
        }
        Relationships: []
      }
      google_calendar_sync_state: {
        Row: {
          channel_expires_at: string | null
          channel_id: string | null
          channel_resource_id: string | null
          channel_token_hash: string | null
          google_calendar_id: string
          last_full_sync_at: string | null
          sync_token: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          channel_expires_at?: string | null
          channel_id?: string | null
          channel_resource_id?: string | null
          channel_token_hash?: string | null
          google_calendar_id: string
          last_full_sync_at?: string | null
          sync_token?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          channel_expires_at?: string | null
          channel_id?: string | null
          channel_resource_id?: string | null
          channel_token_hash?: string | null
          google_calendar_id?: string
          last_full_sync_at?: string | null
          sync_token?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      group_attendance: {
        Row: {
          client_id: string
          created_at: string
          group_session_id: string
          id: string
          is_demo: boolean
          seed_batch_id: string | null
          seed_source: string | null
          status: string
          supervision_participation: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          group_session_id: string
          id?: string
          is_demo?: boolean
          seed_batch_id?: string | null
          seed_source?: string | null
          status?: string
          supervision_participation?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          group_session_id?: string
          id?: string
          is_demo?: boolean
          seed_batch_id?: string | null
          seed_source?: string | null
          status?: string
          supervision_participation?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_attendance_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_attendance_group_session_id_fkey"
            columns: ["group_session_id"]
            isOneToOne: false
            referencedRelation: "group_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      group_members: {
        Row: {
          client_id: string
          created_at: string
          group_id: string
          id: string
          is_demo: boolean
          joined_at: string
          left_at: string | null
          price_per_session: number | null
          registration_id: string | null
          seed_batch_id: string | null
          seed_source: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          group_id: string
          id?: string
          is_demo?: boolean
          joined_at?: string
          left_at?: string | null
          price_per_session?: number | null
          registration_id?: string | null
          seed_batch_id?: string | null
          seed_source?: string | null
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          group_id?: string
          id?: string
          is_demo?: boolean
          joined_at?: string
          left_at?: string | null
          price_per_session?: number | null
          registration_id?: string | null
          seed_batch_id?: string | null
          seed_source?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_members_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_members_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_registrations: {
        Row: {
          answers: Json | null
          client_id: string | null
          created_at: string
          decision_at: string | null
          email: string
          group_id: string
          id: string
          message: string | null
          person_name: string
          phone: string | null
          source_registration_id: string | null
          status: string
          submitted_at: string
          transferred_at: string | null
          transferred_to_group_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: Json | null
          client_id?: string | null
          created_at?: string
          decision_at?: string | null
          email: string
          group_id: string
          id?: string
          message?: string | null
          person_name: string
          phone?: string | null
          source_registration_id?: string | null
          status?: string
          submitted_at?: string
          transferred_at?: string | null
          transferred_to_group_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          answers?: Json | null
          client_id?: string | null
          created_at?: string
          decision_at?: string | null
          email?: string
          group_id?: string
          id?: string
          message?: string | null
          person_name?: string
          phone?: string | null
          source_registration_id?: string | null
          status?: string
          submitted_at?: string
          transferred_at?: string | null
          transferred_to_group_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_registrations_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_registrations_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_registrations_source_registration_id_fkey"
            columns: ["source_registration_id"]
            isOneToOne: false
            referencedRelation: "group_registrations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_registrations_transferred_to_group_id_fkey"
            columns: ["transferred_to_group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      group_session_payments: {
        Row: {
          amount: number
          attendance_status: string
          billing_rule_applied: boolean
          client_id: string
          created_at: string
          expected_payment_id: string | null
          group_id: string
          group_session_id: string
          id: string
          income_id: string | null
          payment_method: string | null
          payment_state: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          attendance_status: string
          billing_rule_applied?: boolean
          client_id: string
          created_at?: string
          expected_payment_id?: string | null
          group_id: string
          group_session_id: string
          id?: string
          income_id?: string | null
          payment_method?: string | null
          payment_state?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          attendance_status?: string
          billing_rule_applied?: boolean
          client_id?: string
          created_at?: string
          expected_payment_id?: string | null
          group_id?: string
          group_session_id?: string
          id?: string
          income_id?: string | null
          payment_method?: string | null
          payment_state?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_session_payments_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_session_payments_expected_payment_id_fkey"
            columns: ["expected_payment_id"]
            isOneToOne: false
            referencedRelation: "expected_payments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_session_payments_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_session_payments_group_session_id_fkey"
            columns: ["group_session_id"]
            isOneToOne: false
            referencedRelation: "group_sessions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_session_payments_income_id_fkey"
            columns: ["income_id"]
            isOneToOne: false
            referencedRelation: "income"
            referencedColumns: ["id"]
          },
        ]
      }
      group_sessions: {
        Row: {
          appointment_id: string
          created_at: string
          group_id: string
          id: string
          is_demo: boolean
          notes: string | null
          seed_batch_id: string | null
          seed_source: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          created_at?: string
          group_id: string
          id?: string
          is_demo?: boolean
          notes?: string | null
          seed_batch_id?: string | null
          seed_source?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          appointment_id?: string
          created_at?: string
          group_id?: string
          id?: string
          is_demo?: boolean
          notes?: string | null
          seed_batch_id?: string | null
          seed_source?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "group_sessions_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: true
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "group_sessions_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          archived_at: string | null
          bill_absent: boolean
          bill_present: boolean
          bill_skipped: boolean
          capacity: number | null
          copied_from_group_id: string | null
          created_at: string
          deleted_at: string | null
          description: string | null
          group_type: string
          id: string
          is_demo: boolean
          lifecycle_status: string
          name: string
          participant_instructions: string | null
          price_amount: number | null
          publication_status: string
          registration_form: Json | null
          registration_image_path: string | null
          registration_token: string
          seed_batch_id: string | null
          seed_source: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          bill_absent?: boolean
          bill_present?: boolean
          bill_skipped?: boolean
          capacity?: number | null
          copied_from_group_id?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          group_type?: string
          id?: string
          is_demo?: boolean
          lifecycle_status?: string
          name: string
          participant_instructions?: string | null
          price_amount?: number | null
          publication_status?: string
          registration_form?: Json | null
          registration_image_path?: string | null
          registration_token?: string
          seed_batch_id?: string | null
          seed_source?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          bill_absent?: boolean
          bill_present?: boolean
          bill_skipped?: boolean
          capacity?: number | null
          copied_from_group_id?: string | null
          created_at?: string
          deleted_at?: string | null
          description?: string | null
          group_type?: string
          id?: string
          is_demo?: boolean
          lifecycle_status?: string
          name?: string
          participant_instructions?: string | null
          price_amount?: number | null
          publication_status?: string
          registration_form?: Json | null
          registration_image_path?: string | null
          registration_token?: string
          seed_batch_id?: string | null
          seed_source?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      guardian_contacts: {
        Row: {
          archived_at: string | null
          communication_language: string | null
          created_at: string
          email: string | null
          full_name: string
          id: string
          notes: string | null
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          communication_language?: string | null
          created_at?: string
          email?: string | null
          full_name: string
          id?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          archived_at?: string | null
          communication_language?: string | null
          created_at?: string
          email?: string | null
          full_name?: string
          id?: string
          notes?: string | null
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      income: {
        Row: {
          amount: number
          appointment_id: string | null
          balance_after: number | null
          balance_before: number | null
          client_id: string | null
          comment: string | null
          created_at: string
          currency: string | null
          date: string
          description: string | null
          id: string
          is_demo: boolean
          payment_method: string
          payment_method_id: string | null
          payment_method_name: string | null
          payment_source: string
          seed_batch_id: string | null
          seed_source: string | null
          session_date: string | null
          source: string
          source_prepayment_income_id: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          appointment_id?: string | null
          balance_after?: number | null
          balance_before?: number | null
          client_id?: string | null
          comment?: string | null
          created_at?: string
          currency?: string | null
          date?: string
          description?: string | null
          id?: string
          is_demo?: boolean
          payment_method?: string
          payment_method_id?: string | null
          payment_method_name?: string | null
          payment_source?: string
          seed_batch_id?: string | null
          seed_source?: string | null
          session_date?: string | null
          source?: string
          source_prepayment_income_id?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          amount?: number
          appointment_id?: string | null
          balance_after?: number | null
          balance_before?: number | null
          client_id?: string | null
          comment?: string | null
          created_at?: string
          currency?: string | null
          date?: string
          description?: string | null
          id?: string
          is_demo?: boolean
          payment_method?: string
          payment_method_id?: string | null
          payment_method_name?: string | null
          payment_source?: string
          seed_batch_id?: string | null
          seed_source?: string | null
          session_date?: string | null
          source?: string
          source_prepayment_income_id?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "income_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "income_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "income_source_prepayment_income_id_fkey"
            columns: ["source_prepayment_income_id"]
            isOneToOne: false
            referencedRelation: "income"
            referencedColumns: ["id"]
          },
        ]
      }
      income_audit: {
        Row: {
          action: string
          created_at: string
          id: string
          income_id: string | null
          snapshot: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          id?: string
          income_id?: string | null
          snapshot?: Json | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          id?: string
          income_id?: string | null
          snapshot?: Json | null
          user_id?: string
        }
        Relationships: []
      }
      income_session_allocations: {
        Row: {
          allocated_amount: number
          appointment_id: string
          created_at: string
          from_prepayment: boolean
          id: string
          income_id: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          allocated_amount?: number
          appointment_id: string
          created_at?: string
          from_prepayment?: boolean
          id?: string
          income_id: string
          updated_at?: string
          user_id: string
        }
        Update: {
          allocated_amount?: number
          appointment_id?: string
          created_at?: string
          from_prepayment?: boolean
          id?: string
          income_id?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "income_session_allocations_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "income_session_allocations_income_id_fkey"
            columns: ["income_id"]
            isOneToOne: false
            referencedRelation: "income"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_audit_events: {
        Row: {
          action: string
          created_at: string
          details: NonNullable<Json>
          id: string
          income_id: string | null
          invoice_id: string | null
          invoice_number: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          income_id?: string | null
          invoice_id?: string | null
          invoice_number?: string | null
          user_id: string
        }
        Update: {
          action?: string
          created_at?: string
          details?: NonNullable<Json>
          id?: string
          income_id?: string | null
          invoice_id?: string | null
          invoice_number?: string | null
          user_id?: string
        }
        Relationships: []
      }
      invoice_generation_issues: {
        Row: {
          attempts: number
          error: string
          first_failed_at: string
          id: string
          income_id: string
          invoice_id: string | null
          last_failed_at: string
          resolved_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          error: string
          first_failed_at?: string
          id?: string
          income_id: string
          invoice_id?: string | null
          last_failed_at?: string
          resolved_at?: string | null
          user_id: string
        }
        Update: {
          attempts?: number
          error?: string
          first_failed_at?: string
          id?: string
          income_id?: string
          invoice_id?: string | null
          last_failed_at?: string
          resolved_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_generation_issues_income_id_fkey"
            columns: ["income_id"]
            isOneToOne: true
            referencedRelation: "income"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_number_counters: {
        Row: {
          last_seq: number
          prefix: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          last_seq: number
          prefix: string
          updated_at?: string
          user_id: string
        }
        Update: {
          last_seq?: number
          prefix?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      invoice_payment_coverage: {
        Row: {
          amount: number
          created_at: string
          id: string
          income_id: string
          invoice_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          income_id: string
          invoice_id: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          income_id?: string
          invoice_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_payment_coverage_income_id_fkey"
            columns: ["income_id"]
            isOneToOne: false
            referencedRelation: "income"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_payment_coverage_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          appointment_id: string | null
          client_billing_address: string | null
          client_billing_company: string | null
          client_billing_country: string | null
          client_billing_tax_id: string | null
          client_email: string | null
          client_id: string | null
          client_name: string
          client_phone: string | null
          created_at: string
          currency: string
          id: string
          income_id: string | null
          invoice_date: string
          invoice_number: string
          language: string
          net_amount: number
          payment_date: string | null
          payment_method: string | null
          payment_note: string | null
          payment_status: string | null
          provider_address: string | null
          provider_business_country: string | null
          provider_business_id: string | null
          provider_business_id_type: string | null
          provider_business_name: string | null
          provider_email: string | null
          provider_name: string | null
          provider_phone: string | null
          service_name: string
          session_date: string
          total_amount: number
          updated_at: string
          user_id: string
          vat_amount: number
          vat_mode: string
          vat_rate: number
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          client_billing_address?: string | null
          client_billing_company?: string | null
          client_billing_country?: string | null
          client_billing_tax_id?: string | null
          client_email?: string | null
          client_id?: string | null
          client_name: string
          client_phone?: string | null
          created_at?: string
          currency?: string
          id?: string
          income_id?: string | null
          invoice_date?: string
          invoice_number: string
          language?: string
          net_amount?: number
          payment_date?: string | null
          payment_method?: string | null
          payment_note?: string | null
          payment_status?: string | null
          provider_address?: string | null
          provider_business_country?: string | null
          provider_business_id?: string | null
          provider_business_id_type?: string | null
          provider_business_name?: string | null
          provider_email?: string | null
          provider_name?: string | null
          provider_phone?: string | null
          service_name: string
          session_date: string
          total_amount?: number
          updated_at?: string
          user_id: string
          vat_amount?: number
          vat_mode?: string
          vat_rate?: number
        }
        Update: {
          appointment_id?: string | null
          client_billing_address?: string | null
          client_billing_company?: string | null
          client_billing_country?: string | null
          client_billing_tax_id?: string | null
          client_email?: string | null
          client_id?: string | null
          client_name?: string
          client_phone?: string | null
          created_at?: string
          currency?: string
          id?: string
          income_id?: string | null
          invoice_date?: string
          invoice_number?: string
          language?: string
          net_amount?: number
          payment_date?: string | null
          payment_method?: string | null
          payment_note?: string | null
          payment_status?: string | null
          provider_address?: string | null
          provider_business_country?: string | null
          provider_business_id?: string | null
          provider_business_id_type?: string | null
          provider_business_name?: string | null
          provider_email?: string | null
          provider_name?: string | null
          provider_phone?: string | null
          service_name?: string
          session_date?: string
          total_amount?: number
          updated_at?: string
          user_id?: string
          vat_amount?: number
          vat_mode?: string
          vat_rate?: number
        }
        Relationships: [
          {
            foreignKeyName: "invoices_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_income_id_fkey"
            columns: ["income_id"]
            isOneToOne: false
            referencedRelation: "income"
            referencedColumns: ["id"]
          },
        ]
      }
      legacy_plan_grants: {
        Row: {
          created_at: string
          expires_at: string
          granted_at: string
          id: string
          legacy_customer: boolean
          plan_code: string
          reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          expires_at: string
          granted_at?: string
          id?: string
          legacy_customer?: boolean
          plan_code: string
          reason?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          expires_at?: string
          granted_at?: string
          id?: string
          legacy_customer?: boolean
          plan_code?: string
          reason?: string | null
          user_id?: string
        }
        Relationships: []
      }
      license_requests: {
        Row: {
          admin_note: string | null
          created_at: string
          email: string
          granted_plan: string | null
          granted_until: string | null
          id: string
          message: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          created_at?: string
          email: string
          granted_plan?: string | null
          granted_until?: string | null
          id?: string
          message?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          admin_note?: string | null
          created_at?: string
          email?: string
          granted_plan?: string | null
          granted_until?: string | null
          id?: string
          message?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      lifecycle_settings: {
        Row: {
          cron_enabled: boolean
          deletion_grace_days: number
          id: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cron_enabled?: boolean
          deletion_grace_days?: number
          id?: boolean
          updated_at?: string
        }
        Update: {
          cron_enabled?: boolean
          deletion_grace_days?: number
          id?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      marketing_campaigns: {
        Row: {
          created_at: string
          end_date: string | null
          id: string
          name: string
          notes: string | null
          source_id: string
          start_date: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          end_date?: string | null
          id?: string
          name: string
          notes?: string | null
          source_id: string
          start_date?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          end_date?: string | null
          id?: string
          name?: string
          notes?: string | null
          source_id?: string
          start_date?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "marketing_campaigns_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "client_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      paddle_subscription_event_state: {
        Row: {
          last_event_id: string
          last_occurred_at: string
          subscription_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          last_event_id: string
          last_occurred_at: string
          subscription_id: string
          updated_at?: string
        }
        Update: {
          last_event_id?: string
          last_occurred_at?: string
          subscription_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      paddle_webhook_events: {
        Row: {
          attempts: number
          customer_id: string | null
          error: string | null
          event_id: string
          event_type: string
          id: string
          occurred_at: string | null
          payload: NonNullable<Json>
          processed_at: string | null
          received_at: string
          status: string
          subscription_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          customer_id?: string | null
          error?: string | null
          event_id: string
          event_type: string
          id?: string
          occurred_at?: string | null
          payload: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          status?: string
          subscription_id?: string | null
          user_id?: string | null
        }
        Update: {
          attempts?: number
          customer_id?: string | null
          error?: string | null
          event_id?: string
          event_type?: string
          id?: string
          occurred_at?: string | null
          payload?: NonNullable<Json>
          processed_at?: string | null
          received_at?: string
          status?: string
          subscription_id?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      payment_corrections: {
        Row: {
          appointment_id: string
          correction_comment: string | null
          created_at: string
          id: string
          new_payment_date: string | null
          new_payment_method: string | null
          new_payment_status: string
          previous_payment_date: string | null
          previous_payment_method: string | null
          previous_payment_status: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          correction_comment?: string | null
          created_at?: string
          id?: string
          new_payment_date?: string | null
          new_payment_method?: string | null
          new_payment_status: string
          previous_payment_date?: string | null
          previous_payment_method?: string | null
          previous_payment_status?: string | null
          user_id: string
        }
        Update: {
          appointment_id?: string
          correction_comment?: string | null
          created_at?: string
          id?: string
          new_payment_date?: string | null
          new_payment_method?: string | null
          new_payment_status?: string
          previous_payment_date?: string | null
          previous_payment_method?: string | null
          previous_payment_status?: string | null
          user_id?: string
        }
        Relationships: []
      }
      payment_methods: {
        Row: {
          code: string
          created_at: string
          deleted_at: string | null
          id: string
          is_active: boolean
          is_built_in: boolean
          is_default: boolean
          name: string
          show_on_invoice: boolean
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          is_built_in?: boolean
          is_default?: boolean
          name: string
          show_on_invoice?: boolean
          sort_order?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          deleted_at?: string | null
          id?: string
          is_active?: boolean
          is_built_in?: boolean
          is_default?: boolean
          name?: string
          show_on_invoice?: boolean
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      plan_prices: {
        Row: {
          billing_period: string
          created_at: string
          currency: string
          id: string
          is_active: boolean
          paddle_price_id: string | null
          plan_id: string
          price: number
          stripe_price_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          billing_period: string
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          paddle_price_id?: string | null
          plan_id: string
          price?: number
          stripe_price_id?: string | null
          updated_at?: string
        }
        Update: {
          billing_period?: string
          created_at?: string
          currency?: string
          id?: string
          is_active?: boolean
          paddle_price_id?: string | null
          plan_id?: string
          price?: number
          stripe_price_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "plan_prices_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      plans: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          paddle_product_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          paddle_product_id?: string | null
          updated_at?: string
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          paddle_product_id?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      practice_access_policies: {
        Row: {
          created_at: string
          policy_version: number
          trial_ends_at: string | null
          trial_started_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          policy_version?: number
          trial_ends_at?: string | null
          trial_started_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          policy_version?: number
          trial_ends_at?: string | null
          trial_started_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "practice_access_policies_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          business_address: string | null
          business_country: string | null
          business_id: string | null
          business_name: string | null
          created_at: string
          currency: string
          default_duration: number
          full_name: string | null
          id: string
          income_recognition_method: string
          invoice_signature_path: string | null
          invoice_stamp_path: string | null
          language: string
          mfa_required: boolean
          onboarding_completed: boolean
          onboarding_state: NonNullable<Json>
          phone: string | null
          profile_setup_completed: boolean
          public_email: string | null
          reminder_minutes: number
          sessions_per_day: number
          show_practice_profile_on_booking: boolean
          tax_id_type: string | null
          time_format: string
          timezone: string | null
          updated_at: string
          use_scanned_invoice_signature: boolean
          user_id: string
          vat_mode: string
          vat_rate: number
          work_hours_end: string
          work_hours_start: string
          working_days_per_week: number
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          business_address?: string | null
          business_country?: string | null
          business_id?: string | null
          business_name?: string | null
          created_at?: string
          currency?: string
          default_duration?: number
          full_name?: string | null
          id?: string
          income_recognition_method?: string
          invoice_signature_path?: string | null
          invoice_stamp_path?: string | null
          language?: string
          mfa_required?: boolean
          onboarding_completed?: boolean
          onboarding_state?: NonNullable<Json>
          phone?: string | null
          profile_setup_completed?: boolean
          public_email?: string | null
          reminder_minutes?: number
          sessions_per_day?: number
          show_practice_profile_on_booking?: boolean
          tax_id_type?: string | null
          time_format?: string
          timezone?: string | null
          updated_at?: string
          use_scanned_invoice_signature?: boolean
          user_id: string
          vat_mode?: string
          vat_rate?: number
          work_hours_end?: string
          work_hours_start?: string
          working_days_per_week?: number
        }
        Update: {
          avatar_url?: string | null
          business_address?: string | null
          business_country?: string | null
          business_id?: string | null
          business_name?: string | null
          created_at?: string
          currency?: string
          default_duration?: number
          full_name?: string | null
          id?: string
          income_recognition_method?: string
          invoice_signature_path?: string | null
          invoice_stamp_path?: string | null
          language?: string
          mfa_required?: boolean
          onboarding_completed?: boolean
          onboarding_state?: NonNullable<Json>
          phone?: string | null
          profile_setup_completed?: boolean
          public_email?: string | null
          reminder_minutes?: number
          sessions_per_day?: number
          show_practice_profile_on_booking?: boolean
          tax_id_type?: string | null
          time_format?: string
          timezone?: string | null
          updated_at?: string
          use_scanned_invoice_signature?: boolean
          user_id?: string
          vat_mode?: string
          vat_rate?: number
          work_hours_end?: string
          work_hours_start?: string
          working_days_per_week?: number
        }
        Relationships: []
      }
      promotions: {
        Row: {
          code: string
          created_at: string
          ends_at: string | null
          id: string
          is_active: boolean
          starts_at: string | null
          type: string
          updated_at: string
          value: number
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          starts_at?: string | null
          type: string
          updated_at?: string
          value?: number
        }
        Update: {
          code?: string
          created_at?: string
          ends_at?: string | null
          id?: string
          is_active?: boolean
          starts_at?: string | null
          type?: string
          updated_at?: string
          value?: number
        }
        Relationships: []
      }
      public_page_events: {
        Row: {
          created_at: string
          event_type: string
          id: string
          occurred_on: string
          origin: string
          user_id: string
          views: number
          visitor_hash: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          event_type: string
          id?: string
          occurred_on?: string
          origin: string
          user_id: string
          views?: number
          visitor_hash: string
        }
        Update: {
          created_at?: string
          event_type?: string
          id?: string
          occurred_on?: string
          origin?: string
          user_id?: string
          views?: number
          visitor_hash?: string
        }
        Relationships: []
      }
      recurring_rules: {
        Row: {
          client_id: string
          created_at: string
          days_of_week: number[]
          duration_minutes: number
          end_date: string | null
          generated_until: string | null
          guardian_link_ids: string[]
          id: string
          includes_child: boolean
          interval_weeks: number
          notes: string | null
          price: number
          recurrence_type: string
          service_id: string
          start_date: string
          time: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          days_of_week?: number[]
          duration_minutes?: number
          end_date?: string | null
          generated_until?: string | null
          guardian_link_ids?: string[]
          id?: string
          includes_child?: boolean
          interval_weeks?: number
          notes?: string | null
          price?: number
          recurrence_type?: string
          service_id: string
          start_date: string
          time?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          days_of_week?: number[]
          duration_minutes?: number
          end_date?: string | null
          generated_until?: string | null
          guardian_link_ids?: string[]
          id?: string
          includes_child?: boolean
          interval_weeks?: number
          notes?: string | null
          price?: number
          recurrence_type?: string
          service_id?: string
          start_date?: string
          time?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      referral_audit: {
        Row: {
          action: string
          actor_user_id: string | null
          created_at: string
          details: NonNullable<Json>
          id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_user_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
        }
        Update: {
          action?: string
          actor_user_id?: string | null
          created_at?: string
          details?: NonNullable<Json>
          id?: string
        }
        Relationships: []
      }
      referral_codes: {
        Row: {
          code: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      referral_ledger: {
        Row: {
          amount: number
          base_amount: number | null
          created_at: string
          currency: string
          entry_type: string
          id: string
          note: string | null
          occurred_at: string
          referrer_user_id: string
          relationship_id: string | null
          source_ref: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          base_amount?: number | null
          created_at?: string
          currency?: string
          entry_type: string
          id?: string
          note?: string | null
          occurred_at?: string
          referrer_user_id: string
          relationship_id?: string | null
          source_ref: string
        }
        Update: {
          amount?: number
          base_amount?: number | null
          created_at?: string
          currency?: string
          entry_type?: string
          id?: string
          note?: string | null
          occurred_at?: string
          referrer_user_id?: string
          relationship_id?: string | null
          source_ref?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_ledger_relationship_id_fkey"
            columns: ["relationship_id"]
            isOneToOne: false
            referencedRelation: "referral_relationships"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_payout_bank_details: {
        Row: {
          account_holder: string
          account_number: string
          bank_name: string
          payout_id: string
          swift_bic: string
          updated_at: string
          updated_by: string
        }
        ComputedFields: never
        Insert: {
          account_holder: string
          account_number: string
          bank_name: string
          payout_id: string
          swift_bic?: string
          updated_at?: string
          updated_by: string
        }
        Update: {
          account_holder?: string
          account_number?: string
          bank_name?: string
          payout_id?: string
          swift_bic?: string
          updated_at?: string
          updated_by?: string
        }
        Relationships: [
          {
            foreignKeyName: "referral_payout_bank_details_payout_id_fkey"
            columns: ["payout_id"]
            isOneToOne: true
            referencedRelation: "referral_payouts"
            referencedColumns: ["id"]
          },
        ]
      }
      referral_payouts: {
        Row: {
          admin_note: string | null
          amount: number
          approved_by: string | null
          currency: string
          id: string
          payout_details: string
          payout_method: string
          processed_at: string | null
          referrer_user_id: string
          requested_at: string
          status: string
          transaction_reference: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          amount: number
          approved_by?: string | null
          currency?: string
          id?: string
          payout_details: string
          payout_method: string
          processed_at?: string | null
          referrer_user_id: string
          requested_at?: string
          status?: string
          transaction_reference?: string | null
          updated_at?: string
        }
        Update: {
          admin_note?: string | null
          amount?: number
          approved_by?: string | null
          currency?: string
          id?: string
          payout_details?: string
          payout_method?: string
          processed_at?: string | null
          referrer_user_id?: string
          requested_at?: string
          status?: string
          transaction_reference?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      referral_program_settings: {
        Row: {
          attribution_days: number
          commission_percent: number
          id: number
          min_payout: number
          reward_months: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attribution_days?: number
          commission_percent?: number
          id?: number
          min_payout?: number
          reward_months?: number
          updated_at?: string
        }
        Update: {
          attribution_days?: number
          commission_percent?: number
          id?: number
          min_payout?: number
          reward_months?: number
          updated_at?: string
        }
        Relationships: []
      }
      referral_relationships: {
        Row: {
          code: string
          commission_percent: number
          created_at: string
          id: string
          link_opened_at: string | null
          referred_user_id: string
          referrer_user_id: string
          registered_at: string
          reward_ends_at: string
          reward_months: number
          reward_starts_at: string
        }
        ComputedFields: never
        Insert: {
          code: string
          commission_percent: number
          created_at?: string
          id?: string
          link_opened_at?: string | null
          referred_user_id: string
          referrer_user_id: string
          registered_at: string
          reward_ends_at: string
          reward_months: number
          reward_starts_at: string
        }
        Update: {
          code?: string
          commission_percent?: number
          created_at?: string
          id?: string
          link_opened_at?: string | null
          referred_user_id?: string
          referrer_user_id?: string
          registered_at?: string
          reward_ends_at?: string
          reward_months?: number
          reward_starts_at?: string
        }
        Relationships: []
      }
      review_status_history: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          from_status:
            | Database["public"]["Enums"]["review_moderation_status"]
            | null
          id: string
          note: string | null
          review_id: string
          to_status:
            | Database["public"]["Enums"]["review_moderation_status"]
            | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          from_status?:
            | Database["public"]["Enums"]["review_moderation_status"]
            | null
          id?: string
          note?: string | null
          review_id: string
          to_status?:
            | Database["public"]["Enums"]["review_moderation_status"]
            | null
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          from_status?:
            | Database["public"]["Enums"]["review_moderation_status"]
            | null
          id?: string
          note?: string | null
          review_id?: string
          to_status?:
            | Database["public"]["Enums"]["review_moderation_status"]
            | null
        }
        Relationships: [
          {
            foreignKeyName: "review_status_history_review_id_fkey"
            columns: ["review_id"]
            isOneToOne: false
            referencedRelation: "reviews"
            referencedColumns: ["id"]
          },
        ]
      }
      reviews: {
        Row: {
          admin_reply: string | null
          admin_reply_at: string | null
          body: string
          body_hash: string | null
          consent: boolean
          created_at: string
          display_name: string
          email: string
          id: string
          ip_hash: string | null
          language: string | null
          moderation_status: Database["public"]["Enums"]["review_moderation_status"]
          plan: string | null
          profession: string
          published_at: string | null
          rating: number
          updated_at: string
          verification_checked_at: string | null
          verification_status: Database["public"]["Enums"]["review_verification_status"]
          verified_records_count: number
          verified_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_reply?: string | null
          admin_reply_at?: string | null
          body: string
          body_hash?: string | null
          consent?: boolean
          created_at?: string
          display_name: string
          email: string
          id?: string
          ip_hash?: string | null
          language?: string | null
          moderation_status?: Database["public"]["Enums"]["review_moderation_status"]
          plan?: string | null
          profession: string
          published_at?: string | null
          rating: number
          updated_at?: string
          verification_checked_at?: string | null
          verification_status?: Database["public"]["Enums"]["review_verification_status"]
          verified_records_count?: number
          verified_user_id?: string | null
        }
        Update: {
          admin_reply?: string | null
          admin_reply_at?: string | null
          body?: string
          body_hash?: string | null
          consent?: boolean
          created_at?: string
          display_name?: string
          email?: string
          id?: string
          ip_hash?: string | null
          language?: string | null
          moderation_status?: Database["public"]["Enums"]["review_moderation_status"]
          plan?: string | null
          profession?: string
          published_at?: string | null
          rating?: number
          updated_at?: string
          verification_checked_at?: string | null
          verification_status?: Database["public"]["Enums"]["review_verification_status"]
          verified_records_count?: number
          verified_user_id?: string | null
        }
        Relationships: []
      }
      services: {
        Row: {
          created_at: string
          duration_minutes: number
          id: string
          is_demo: boolean
          name: string
          price: number
          seed_batch_id: string | null
          seed_source: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes?: number
          id?: string
          is_demo?: boolean
          name: string
          price?: number
          seed_batch_id?: string | null
          seed_source?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number
          id?: string
          is_demo?: boolean
          name?: string
          price?: number
          seed_batch_id?: string | null
          seed_source?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      session_booking_requests: {
        Row: {
          appointment_id: string | null
          client_id: string | null
          comment: string | null
          confirmation_email_error: string | null
          confirmation_email_sent_at: string | null
          confirmation_email_status: string | null
          consent_at: string
          created_at: string
          duration_minutes: number
          email: string
          first_name: string
          id: string
          ip_hash: string | null
          last_name: string | null
          link_id: string | null
          match_hint: Json | null
          origin: string | null
          phone: string | null
          requested_slot_at: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          client_id?: string | null
          comment?: string | null
          confirmation_email_error?: string | null
          confirmation_email_sent_at?: string | null
          confirmation_email_status?: string | null
          consent_at: string
          created_at?: string
          duration_minutes?: number
          email: string
          first_name: string
          id?: string
          ip_hash?: string | null
          last_name?: string | null
          link_id?: string | null
          match_hint?: Json | null
          origin?: string | null
          phone?: string | null
          requested_slot_at: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          appointment_id?: string | null
          client_id?: string | null
          comment?: string | null
          confirmation_email_error?: string | null
          confirmation_email_sent_at?: string | null
          confirmation_email_status?: string | null
          consent_at?: string
          created_at?: string
          duration_minutes?: number
          email?: string
          first_name?: string
          id?: string
          ip_hash?: string | null
          last_name?: string | null
          link_id?: string | null
          match_hint?: Json | null
          origin?: string | null
          phone?: string | null
          requested_slot_at?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_booking_requests_link_id_fkey"
            columns: ["link_id"]
            isOneToOne: false
            referencedRelation: "booking_links"
            referencedColumns: ["id"]
          },
        ]
      }
      session_confirmations: {
        Row: {
          appointment_id: string
          confirmed_at: string | null
          created_at: string
          id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          confirmed_at?: string | null
          created_at?: string
          id?: string
          token?: string
        }
        Update: {
          appointment_id?: string
          confirmed_at?: string | null
          created_at?: string
          id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_confirmations_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
        ]
      }
      session_notes: {
        Row: {
          appointment_id: string
          client_id: string
          created_at: string
          has_homework: boolean
          homework_text: string | null
          id: string
          session_summary: string | null
          transference: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          appointment_id: string
          client_id: string
          created_at?: string
          has_homework?: boolean
          homework_text?: string | null
          id?: string
          session_summary?: string | null
          transference?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          appointment_id?: string
          client_id?: string
          created_at?: string
          has_homework?: boolean
          homework_text?: string | null
          id?: string
          session_summary?: string | null
          transference?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      session_prepayment_ledger: {
        Row: {
          amount: number
          appointment_id: string | null
          client_id: string
          created_at: string
          id: string
          income_id: string | null
          kind: string
          reversed_at: string | null
          sessions: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          appointment_id?: string | null
          client_id: string
          created_at?: string
          id?: string
          income_id?: string | null
          kind: string
          reversed_at?: string | null
          sessions: number
          user_id: string
        }
        Update: {
          amount?: number
          appointment_id?: string | null
          client_id?: string
          created_at?: string
          id?: string
          income_id?: string | null
          kind?: string
          reversed_at?: string | null
          sessions?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "session_prepayment_ledger_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_prepayment_ledger_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "session_prepayment_ledger_income_id_fkey"
            columns: ["income_id"]
            isOneToOne: false
            referencedRelation: "income"
            referencedColumns: ["id"]
          },
        ]
      }
      subscription_cache: {
        Row: {
          cancel_at_period_end: boolean
          checked_at: string
          created_at: string
          discount_percent: number | null
          id: string
          on_trial: boolean
          price_id: string | null
          subscribed: boolean
          subscription_end: string | null
          trial_end: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          checked_at?: string
          created_at?: string
          discount_percent?: number | null
          id?: string
          on_trial?: boolean
          price_id?: string | null
          subscribed?: boolean
          subscription_end?: string | null
          trial_end?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          cancel_at_period_end?: boolean
          checked_at?: string
          created_at?: string
          discount_percent?: number | null
          id?: string
          on_trial?: boolean
          price_id?: string | null
          subscribed?: boolean
          subscription_end?: string | null
          trial_end?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      subscriptions: {
        Row: {
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          current_plan_id: string | null
          current_price_id: string | null
          id: string
          legacy_access_until: string | null
          legacy_full_access: boolean
          legacy_provider: string | null
          migrated_at: string | null
          migrated_to_paddle_at: string | null
          migration_prompt_dismissed_at: string | null
          migration_version: number | null
          paddle_customer_id: string | null
          paddle_subscription_id: string | null
          status: string
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          current_plan_id?: string | null
          current_price_id?: string | null
          id?: string
          legacy_access_until?: string | null
          legacy_full_access?: boolean
          legacy_provider?: string | null
          migrated_at?: string | null
          migrated_to_paddle_at?: string | null
          migration_prompt_dismissed_at?: string | null
          migration_version?: number | null
          paddle_customer_id?: string | null
          paddle_subscription_id?: string | null
          status?: string
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          current_plan_id?: string | null
          current_price_id?: string | null
          id?: string
          legacy_access_until?: string | null
          legacy_full_access?: boolean
          legacy_provider?: string | null
          migrated_at?: string | null
          migrated_to_paddle_at?: string | null
          migration_prompt_dismissed_at?: string | null
          migration_version?: number | null
          paddle_customer_id?: string | null
          paddle_subscription_id?: string | null
          status?: string
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "subscriptions_current_plan_id_fkey"
            columns: ["current_plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "subscriptions_current_price_id_fkey"
            columns: ["current_price_id"]
            isOneToOne: false
            referencedRelation: "plan_prices"
            referencedColumns: ["id"]
          },
        ]
      }
      supervisions: {
        Row: {
          client_id: string
          created_at: string
          expense_id: string | null
          id: string
          imported_notes_snapshot: NonNullable<Json>
          is_demo: boolean
          next_steps: string | null
          paid_amount: number
          seed_batch_id: string | null
          seed_source: string | null
          supervision_date: string
          supervision_outcome: string | null
          supervisor_feedback: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          client_id: string
          created_at?: string
          expense_id?: string | null
          id?: string
          imported_notes_snapshot?: NonNullable<Json>
          is_demo?: boolean
          next_steps?: string | null
          paid_amount?: number
          seed_batch_id?: string | null
          seed_source?: string | null
          supervision_date?: string
          supervision_outcome?: string | null
          supervisor_feedback?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          client_id?: string
          created_at?: string
          expense_id?: string | null
          id?: string
          imported_notes_snapshot?: NonNullable<Json>
          is_demo?: boolean
          next_steps?: string | null
          paid_amount?: number
          seed_batch_id?: string | null
          seed_source?: string | null
          supervision_date?: string
          supervision_outcome?: string | null
          supervisor_feedback?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supervisions_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "supervisions_expense_id_fkey"
            columns: ["expense_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      support_articles: {
        Row: {
          body: string
          created_at: string
          id: string
          is_published: boolean
          language: string
          module: string
          slug: string
          sort_order: number
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          is_published?: boolean
          language?: string
          module: string
          slug: string
          sort_order?: number
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_published?: boolean
          language?: string
          module?: string
          slug?: string
          sort_order?: number
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      support_conversations: {
        Row: {
          anon_id: string | null
          category: string | null
          created_at: string
          error_code: string | null
          error_connected: boolean
          escalated: boolean
          feedback: string | null
          feedback_comment: string | null
          first_question: string | null
          id: string
          language: string
          message_count: number
          module: string | null
          page_path: string | null
          resolved_by_bot: boolean | null
          surface: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          anon_id?: string | null
          category?: string | null
          created_at?: string
          error_code?: string | null
          error_connected?: boolean
          escalated?: boolean
          feedback?: string | null
          feedback_comment?: string | null
          first_question?: string | null
          id?: string
          language?: string
          message_count?: number
          module?: string | null
          page_path?: string | null
          resolved_by_bot?: boolean | null
          surface?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          anon_id?: string | null
          category?: string | null
          created_at?: string
          error_code?: string | null
          error_connected?: boolean
          escalated?: boolean
          feedback?: string | null
          feedback_comment?: string | null
          first_question?: string | null
          id?: string
          language?: string
          message_count?: number
          module?: string | null
          page_path?: string | null
          resolved_by_bot?: boolean | null
          surface?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      support_issues: {
        Row: {
          admin_note: string | null
          bot_answer: string | null
          category: string | null
          conversation_id: string | null
          created_at: string
          description: string | null
          error_code: string | null
          id: string
          language: string | null
          module: string | null
          page_path: string | null
          question: string | null
          status: string
          updated_at: string
          user_agent: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_note?: string | null
          bot_answer?: string | null
          category?: string | null
          conversation_id?: string | null
          created_at?: string
          description?: string | null
          error_code?: string | null
          id?: string
          language?: string | null
          module?: string | null
          page_path?: string | null
          question?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Update: {
          admin_note?: string | null
          bot_answer?: string | null
          category?: string | null
          conversation_id?: string | null
          created_at?: string
          description?: string | null
          error_code?: string | null
          id?: string
          language?: string | null
          module?: string | null
          page_path?: string | null
          question?: string | null
          status?: string
          updated_at?: string
          user_agent?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "support_issues_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "support_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      support_messages: {
        Row: {
          content: string
          conversation_id: string
          created_at: string
          id: string
          role: string
        }
        ComputedFields: never
        Insert: {
          content: string
          conversation_id: string
          created_at?: string
          id?: string
          role: string
        }
        Update: {
          content?: string
          conversation_id?: string
          created_at?: string
          id?: string
          role?: string
        }
        Relationships: [
          {
            foreignKeyName: "support_messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "support_conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      tax_settings: {
        Row: {
          calculate_on: string
          created_at: string
          fixed_amount: number
          frequency: string
          id: string
          is_active: boolean
          start_calculation_date: string
          tax_name: string
          tax_rate: number
          tax_type: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calculate_on?: string
          created_at?: string
          fixed_amount?: number
          frequency?: string
          id?: string
          is_active?: boolean
          start_calculation_date?: string
          tax_name?: string
          tax_rate?: number
          tax_type?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          calculate_on?: string
          created_at?: string
          fixed_amount?: number
          frequency?: string
          id?: string
          is_active?: boolean
          start_calculation_date?: string
          tax_name?: string
          tax_rate?: number
          tax_type?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      telegram_send_log: {
        Row: {
          appointment_id: string | null
          chat_id: string | null
          client_id: string | null
          created_at: string
          error_message: string | null
          id: string
          idempotency_key: string | null
          message_id: string | null
          metadata: Json | null
          status: string
          template_name: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          chat_id?: string | null
          client_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          idempotency_key?: string | null
          message_id?: string | null
          metadata?: Json | null
          status: string
          template_name: string
          user_id?: string | null
        }
        Update: {
          appointment_id?: string | null
          chat_id?: string | null
          client_id?: string | null
          created_at?: string
          error_message?: string | null
          id?: string
          idempotency_key?: string | null
          message_id?: string | null
          metadata?: Json | null
          status?: string
          template_name?: string
          user_id?: string | null
        }
        Relationships: []
      }
      therapist_public_profiles: {
        Row: {
          created_at: string
          draft: NonNullable<Json>
          is_published: boolean
          published: Json | null
          published_at: string | null
          published_files: string[]
          slug: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          draft?: NonNullable<Json>
          is_published?: boolean
          published?: Json | null
          published_at?: string | null
          published_files?: string[]
          slug?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          draft?: NonNullable<Json>
          is_published?: boolean
          published?: Json | null
          published_at?: string | null
          published_files?: string[]
          slug?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_activity_events: {
        Row: {
          anonymous_id: string | null
          browser: string | null
          country: string | null
          created_at: string
          device_type: string | null
          domain: string | null
          event_metadata: Json | null
          event_name: string
          id: string
          path: string | null
          referrer: string | null
          session_id: string | null
          source: string | null
          user_id: string | null
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
          utm_term: string | null
        }
        ComputedFields: never
        Insert: {
          anonymous_id?: string | null
          browser?: string | null
          country?: string | null
          created_at?: string
          device_type?: string | null
          domain?: string | null
          event_metadata?: Json | null
          event_name: string
          id?: string
          path?: string | null
          referrer?: string | null
          session_id?: string | null
          source?: string | null
          user_id?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Update: {
          anonymous_id?: string | null
          browser?: string | null
          country?: string | null
          created_at?: string
          device_type?: string | null
          domain?: string | null
          event_metadata?: Json | null
          event_name?: string
          id?: string
          path?: string | null
          referrer?: string | null
          session_id?: string | null
          source?: string | null
          user_id?: string | null
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
          utm_term?: string | null
        }
        Relationships: []
      }
      user_lifecycle: {
        Row: {
          created_at: string
          deactivated_by: string | null
          deactivation_email_sent_at: string | null
          deleted_at: string | null
          deleted_by: string | null
          last_activity_at: string | null
          last_login_at: string | null
          planned_deletion_date: string | null
          reactivated_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deactivated_by?: string | null
          deactivation_email_sent_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          last_activity_at?: string | null
          last_login_at?: string | null
          planned_deletion_date?: string | null
          reactivated_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          deactivated_by?: string | null
          deactivation_email_sent_at?: string | null
          deleted_at?: string | null
          deleted_by?: string | null
          last_activity_at?: string | null
          last_login_at?: string | null
          planned_deletion_date?: string | null
          reactivated_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_lifecycle_audit: {
        Row: {
          action: string
          admin_id: string | null
          at: string
          email_delivery_status: string | null
          id: string
          ip_address: unknown
          metadata: Json | null
          new_status: string | null
          previous_status: string | null
          user_email: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id?: string | null
          at?: string
          email_delivery_status?: string | null
          id?: string
          ip_address?: unknown
          metadata?: Json | null
          new_status?: string | null
          previous_status?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string | null
          at?: string
          email_delivery_status?: string | null
          id?: string
          ip_address?: unknown
          metadata?: Json | null
          new_status?: string | null
          previous_status?: string | null
          user_email?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      user_plan_history: {
        Row: {
          change_reason: string
          created_at: string
          effective_from: string
          id: string
          new_plan_id: string | null
          previous_entitlement_snapshot: Json | null
          previous_plan_snapshot: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          change_reason: string
          created_at?: string
          effective_from?: string
          id?: string
          new_plan_id?: string | null
          previous_entitlement_snapshot?: Json | null
          previous_plan_snapshot?: Json | null
          user_id: string
        }
        Update: {
          change_reason?: string
          created_at?: string
          effective_from?: string
          id?: string
          new_plan_id?: string | null
          previous_entitlement_snapshot?: Json | null
          previous_plan_snapshot?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_plan_history_new_plan_id_fkey"
            columns: ["new_plan_id"]
            isOneToOne: false
            referencedRelation: "plans"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      working_schedule: {
        Row: {
          created_at: string
          day_of_week: number
          end_time: string
          id: string
          is_working: boolean
          start_time: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_of_week: number
          end_time?: string
          id?: string
          is_working?: boolean
          start_time?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          day_of_week?: number
          end_time?: string
          id?: string
          is_working?: boolean
          start_time?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      client_notes: {
        Row: {
          appointment_id: string | null
          client_id: string | null
          content: string | null
          created_at: string | null
          id: string | null
          included_in_supervision: boolean | null
          is_demo: boolean | null
          seed_batch_id: string | null
          seed_source: string | null
          supervision_id: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          appointment_id?: string | null
          client_id?: string | null
          content?: string | null
          created_at?: string | null
          id?: string | null
          included_in_supervision?: boolean | null
          is_demo?: boolean | null
          seed_batch_id?: string | null
          seed_source?: string | null
          supervision_id?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          appointment_id?: string | null
          client_id?: string | null
          content?: string | null
          created_at?: string | null
          id?: string | null
          included_in_supervision?: boolean | null
          is_demo?: boolean | null
          seed_batch_id?: string | null
          seed_source?: string | null
          supervision_id?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_notes_appointment_id_fkey"
            columns: ["appointment_id"]
            isOneToOne: false
            referencedRelation: "appointments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_notes_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "client_notes_supervision_id_fkey"
            columns: ["supervision_id"]
            isOneToOne: false
            referencedRelation: "supervisions"
            referencedColumns: ["id"]
          },
        ]
      }
      client_opening_debt_balances: {
        Row: {
          amount: number | null
          client_id: string | null
          created_at: string | null
          id: string | null
          original_amount: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount?: never
          client_id?: string | null
          created_at?: string | null
          id?: string | null
          original_amount?: number | null
          user_id?: string | null
        }
        Update: {
          amount?: never
          client_id?: string | null
          created_at?: string | null
          id?: string | null
          original_amount?: number | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_opening_debts_client_id_fkey"
            columns: ["client_id"]
            isOneToOne: false
            referencedRelation: "clients"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      _gdpr_decrypt: { Args: { cipher: string }; Returns: string }
      _gdpr_encrypt: { Args: { plain: string }; Returns: string }
      _gdpr_key: { Args: Record<PropertyKey, never>; Returns: string }
      _issue_payment_invoice: {
        Args: { p_action?: string; p_income_id: string }
        Returns: string
      }
      _next_invoice_number: {
        Args: { p_prefix: string; p_user_id: string }
        Returns: string
      }
      _referral_balances: { Args: { p_user: string }; Returns: Json }
      _referral_own_charge: {
        Args: { p_user: string }
        Returns: {
          billing_period: string
          currency: string
          period_end: string
          period_start: string
          plan_name: string
          price: number
        }[]
      }
      add_prepaid_sessions: {
        Args: {
          p_amount: number
          p_client_id: string
          p_date?: string
          p_income_id?: string
          p_payment_method_id?: string
          p_sessions: number
        }
        Returns: number
      }
      admin_delete_user_and_data: {
        Args: { p_admin_id: string; p_user_id: string }
        Returns: Json
      }
      admin_list_booking_email_logs: {
        Args: { p_ids: string[] }
        Returns: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }[]
        SetofOptions: {
          from: "*"
          to: "email_send_log"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_list_booking_requests: {
        Args: { p_from?: string; p_status?: string; p_to?: string }
        Returns: {
          created_at: string
          email: string | null
          id: string
          language: string | null
          message: string | null
          name: string
          phone: string | null
          request_type: string | null
          request_type_other: string | null
          source: string | null
          status: string
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "booking_requests"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_list_referral_payouts: {
        Args: { p_limit?: number; p_offset?: number }
        Returns: Json
      }
      admin_list_registrations: {
        Args: Record<PropertyKey, never>
        Returns: {
          access_until: string
          email: string
          full_name: string
          legacy_grant: boolean
          on_trial: boolean
          plan_code: string
          registered_at: string
          subscription_status: string
          trial_ends_at: string
          trial_started_at: string
          user_id: string
        }[]
      }
      admin_list_review_history: {
        Args: { p_review_id: string }
        Returns: {
          action: string
          actor_id: string | null
          created_at: string
          from_status:
            | Database["public"]["Enums"]["review_moderation_status"]
            | null
          id: string
          note: string | null
          review_id: string
          to_status:
            | Database["public"]["Enums"]["review_moderation_status"]
            | null
        }[]
        SetofOptions: {
          from: "*"
          to: "review_status_history"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_list_reviews: {
        Args: Record<PropertyKey, never>
        Returns: {
          admin_reply: string | null
          admin_reply_at: string | null
          body: string
          body_hash: string | null
          consent: boolean
          created_at: string
          display_name: string
          email: string
          id: string
          ip_hash: string | null
          language: string | null
          moderation_status: Database["public"]["Enums"]["review_moderation_status"]
          plan: string | null
          profession: string
          published_at: string | null
          rating: number
          updated_at: string
          verification_checked_at: string | null
          verification_status: Database["public"]["Enums"]["review_verification_status"]
          verified_records_count: number
          verified_user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "reviews"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      admin_list_subscriptions: {
        Args: Record<PropertyKey, never>
        Returns: {
          billing_period: string
          created_at: string
          currency: string
          current_period_end: string
          current_period_start: string
          email: string
          full_name: string
          legacy_access_until: string
          legacy_full_access: boolean
          paddle_customer_id: string
          paddle_subscription_id: string
          plan_code: string
          plan_name: string
          price: number
          status: string
          updated_at: string
          user_id: string
        }[]
      }
      admin_review_license_request: {
        Args: {
          p_action: string
          p_expected_status: string
          p_id: string
          p_note?: string
          p_plan?: string
          p_until?: string
        }
        Returns: {
          admin_note: string | null
          created_at: string
          email: string
          granted_plan: string | null
          granted_until: string | null
          id: string
          message: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          updated_at: string
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "license_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_review_referral_payout: {
        Args: {
          p_expected_status: string
          p_id: string
          p_note?: string
          p_reference?: string
          p_status: string
        }
        Returns: undefined
      }
      admin_save_referral_bank_details: {
        Args: {
          p_account_holder: string
          p_account_number: string
          p_bank_name: string
          p_expected_status: string
          p_expected_updated_at?: string
          p_id: string
          p_swift_bic?: string
        }
        Returns: undefined
      }
      admin_set_referral_payout_status: {
        Args: { p_id: string; p_reference?: string; p_status: string }
        Returns: undefined
      }
      admin_set_review_reply: {
        Args: { p_reply: string; p_review_id: string }
        Returns: {
          admin_reply: string | null
          admin_reply_at: string | null
          body: string
          body_hash: string | null
          consent: boolean
          created_at: string
          display_name: string
          email: string
          id: string
          ip_hash: string | null
          language: string | null
          moderation_status: Database["public"]["Enums"]["review_moderation_status"]
          plan: string | null
          profession: string
          published_at: string | null
          rating: number
          updated_at: string
          verification_checked_at: string | null
          verification_status: Database["public"]["Enums"]["review_verification_status"]
          verified_records_count: number
          verified_user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_set_review_verification: {
        Args: { p_note?: string; p_review_id: string; p_verified: boolean }
        Returns: {
          admin_reply: string | null
          admin_reply_at: string | null
          body: string
          body_hash: string | null
          consent: boolean
          created_at: string
          display_name: string
          email: string
          id: string
          ip_hash: string | null
          language: string | null
          moderation_status: Database["public"]["Enums"]["review_moderation_status"]
          plan: string | null
          profession: string
          published_at: string | null
          rating: number
          updated_at: string
          verification_checked_at: string | null
          verification_status: Database["public"]["Enums"]["review_verification_status"]
          verified_records_count: number
          verified_user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_update_booking_request_status: {
        Args: { p_id: string; p_status: string }
        Returns: {
          created_at: string
          email: string | null
          id: string
          language: string | null
          message: string | null
          name: string
          phone: string | null
          request_type: string | null
          request_type_other: string | null
          source: string | null
          status: string
          user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "booking_requests"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      admin_update_review: {
        Args: { p_action: string; p_note?: string; p_review_id: string }
        Returns: {
          admin_reply: string | null
          admin_reply_at: string | null
          body: string
          body_hash: string | null
          consent: boolean
          created_at: string
          display_name: string
          email: string
          id: string
          ip_hash: string | null
          language: string | null
          moderation_status: Database["public"]["Enums"]["review_moderation_status"]
          plan: string | null
          profession: string
          published_at: string | null
          rating: number
          updated_at: string
          verification_checked_at: string | null
          verification_status: Database["public"]["Enums"]["review_verification_status"]
          verified_records_count: number
          verified_user_id: string | null
        }
        SetofOptions: {
          from: "*"
          to: "reviews"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      apply_payment_to_client_debts: {
        Args: {
          p_amount: number
          p_client_id: string
          p_income_id: string
          p_user_id: string
        }
        Returns: number
      }
      audit_read: {
        Args: { p_entity_id: string; p_entity_type: string }
        Returns: undefined
      }
      auto_apply_credits_to_client_outstanding: {
        Args: { p_client_id: string }
        Returns: number
      }
      backfill_group_expected_payments: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      cancel_referral_payout: { Args: { p_id: string }; Returns: undefined }
      check_client_revenue_consistency: {
        Args: Record<PropertyKey, never>
        Returns: {
          client_id: string
          difference: number
          direct_total: number
          issue: string
          via_appointment_total: number
        }[]
      }
      claim_paddle_subscription_event: {
        Args: {
          p_event_id: string
          p_occurred_at: string
          p_subscription_id: string
        }
        Returns: boolean
      }
      claim_referral: {
        Args: { p_code: string; p_opened_at?: string }
        Returns: string
      }
      cleanup_demo_workspace: { Args: { p_user_id: string }; Returns: Json }
      client_notes_decrypt_own: { Args: { p_note_id: string }; Returns: string }
      client_prepaid_balance: {
        Args: {
          p_client_id: string
          p_exclude_appointment_id?: string
          p_user_id: string
        }
        Returns: number
      }
      complete_with_prepaid_session: {
        Args: { p_appointment_id: string }
        Returns: number
      }
      confirm_booking_request: {
        Args: { p_client_id?: string; p_id: string; p_service_id?: string }
        Returns: string
      }
      confirm_session_by_token: {
        Args: { p_token: string }
        Returns: {
          already_confirmed: boolean
          success: boolean
        }[]
      }
      consume_client_credit_for_appointment: {
        Args: {
          p_appointment_id: string
          p_client_id: string
          p_max_amount: number
        }
        Returns: number
      }
      current_plan_client_limit: {
        Args: { p_user_id: string }
        Returns: number
      }
      decide_group_registration: {
        Args: { _decision: string; _registration_id: string }
        Returns: Json
      }
      decline_booking_request: {
        Args: { p_id: string; p_reason?: string }
        Returns: undefined
      }
      delete_blocked_time_series: {
        Args: { p_block_id: string; p_scope: string }
        Returns: {
          created_at: string
          custom_end_time: string | null
          custom_start_time: string | null
          date: string
          id: string
          is_non_working: boolean
          label: string | null
          series_id: string | null
          type: string
          updated_at: string
          user_id: string
        }[]
        SetofOptions: {
          from: "*"
          to: "days_off"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      dismiss_paddle_migration_prompt: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      ensure_default_payment_methods: {
        Args: { p_user_id: string }
        Returns: undefined
      }
      ensure_my_therapist_profile_slug: {
        Args: { p_base: string }
        Returns: string
      }
      execute_invoice_recovery: {
        Args: { p_include_review?: boolean; p_user_id: string }
        Returns: Json
      }
      extend_recurring_series: {
        Args: { p_dry_run?: boolean; p_today?: string; p_user_id?: string }
        Returns: Json
      }
      generate_invoice_number:
        | { Args: { p_user_id: string }; Returns: string }
        | {
            Args: { p_session_date: string; p_user_id: string }
            Returns: string
          }
      generate_my_payment_invoice: {
        Args: { p_income_id: string }
        Returns: string
      }
      get_auth_email_language: { Args: { _email: string }; Returns: string }
      get_my_practice_access: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_my_public_page_stats: {
        Args: { p_from: string; p_to: string }
        Returns: {
          event_type: string
          first_day: string
          origin: string
          views: number
          visitors: number
        }[]
      }
      get_my_referral_code: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      get_my_referral_dashboard: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_session_confirmation: {
        Args: { p_token: string }
        Returns: {
          appointment_id: string
          client_name: string
          confirmed_at: string
          id: string
          scheduled_at: string
          service_name: string
        }[]
      }
      google_external_busy_overlaps: {
        Args: { p_from: string; p_to: string; p_user: string }
        Returns: boolean
      }
      group_registration_email_events: {
        Args: { p_registration_id: string }
        Returns: {
          created_at: string
          error_code: string
          event_type: string
          message_id: string
          recipient_role: string
          status: string
          subject: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      import_excel_clients: {
        Args: { p_language: string; p_request_id: string; p_rows: Json }
        Returns: string[]
      }
      invoice_recovery_plan: {
        Args: { p_user_id: string }
        Returns: {
          action: string
          amount: number
          appointment_status: string
          existing_invoice_id: string
          existing_invoice_number: string
          income_id: string
          payment_date: string
          proposed_invoice_date: string
          reason: string
          session_date: string
        }[]
      }
      is_published_group_image: { Args: { p_name: string }; Returns: boolean }
      is_published_therapist_file: {
        Args: { p_name: string }
        Returns: boolean
      }
      link_booking_request_client: {
        Args: { p_client_id: string; p_id: string }
        Returns: undefined
      }
      list_session_booking_requests: {
        Args: { p_limit?: number; p_status?: string }
        Returns: {
          appointment_id: string
          client_id: string
          comment: string
          confirmation_email_error: string
          confirmation_email_sent_at: string
          confirmation_email_status: string
          created_at: string
          duration_minutes: number
          email: string
          first_name: string
          id: string
          last_name: string
          link_id: string
          matched_client_name: string
          phone: string
          requested_slot_at: string
          status: string
        }[]
      }
      migrate_all_legacy_users: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      migrate_legacy_user: { Args: { p_user_id: string }; Returns: Json }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      pay_client_opening_debt: {
        Args: { p_date: string; p_debt_id: string; p_method: string }
        Returns: string
      }
      practice_access_state: { Args: { p_user_id: string }; Returns: Json }
      prepaid_sessions_balance: {
        Args: { p_client_id: string }
        Returns: number
      }
      process_gdpr_deletions: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      promote_expired_deactivations: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      public_create_booking: {
        Args: {
          p_comment: string
          p_consent: boolean
          p_email: string
          p_first_name: string
          p_ip_hash: string
          p_last_name: string
          p_phone: string
          p_slot_at: string
          p_token: string
        }
        Returns: {
          request_id: string
          requires_approval: boolean
          status: string
        }[]
      }
      public_create_booking_base: {
        Args: {
          p_comment: string
          p_consent: boolean
          p_email: string
          p_first_name: string
          p_ip_hash: string
          p_last_name: string
          p_phone: string
          p_slot_at: string
          p_token: string
        }
        Returns: {
          request_id: string
          requires_approval: boolean
          status: string
        }[]
      }
      public_get_available_slots: {
        Args: { p_from_date: string; p_to_date: string; p_token: string }
        Returns: {
          slot_at: string
        }[]
      }
      public_get_available_slots_base: {
        Args: { p_from_date: string; p_to_date: string; p_token: string }
        Returns: {
          slot_at: string
        }[]
      }
      public_get_booking_page: {
        Args: { p_token: string }
        Returns: {
          avatar_url: string
          business_address: string
          business_name: string
          display_name: string
          is_active: boolean
          language: string
          mode: string
          practice_email: string
          session_duration_minutes: number
          show_practice_profile: boolean
          timezone: string
        }[]
      }
      public_get_group_registration: { Args: { _token: string }; Returns: Json }
      public_get_therapist_profile: { Args: { p_token: string }; Returns: Json }
      public_get_therapist_profile_by_slug: {
        Args: { p_slug: string }
        Returns: Json
      }
      public_list_therapist_profile_slugs: {
        Args: Record<PropertyKey, never>
        Returns: {
          published_at: string
          slug: string
        }[]
      }
      public_record_page_event: {
        Args: {
          p_event: string
          p_key: string
          p_origin: string
          p_visitor: string
        }
        Returns: undefined
      }
      public_set_booking_origin: {
        Args: { p_origin: string; p_request_id: string }
        Returns: undefined
      }
      public_submit_group_registration: {
        Args: {
          _email: string
          _message: string
          _name: string
          _phone: string
          _token: string
        }
        Returns: Json
      }
      public_submit_group_registration_v2: {
        Args: { _answers: Json; _email: string; _name: string; _token: string }
        Returns: Json
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      recalc_appointment_payment_status: {
        Args: { p_appointment_id: string }
        Returns: undefined
      }
      recalc_my_appointment_payment_status: {
        Args: { p_appointment_id: string }
        Returns: undefined
      }
      record_referral_payment: {
        Args: {
          p_currency: string
          p_net_amount: number
          p_paid_at: string
          p_payment_id: string
          p_period_end?: string
          p_period_start?: string
          p_user: string
        }
        Returns: Json
      }
      record_referral_refund: {
        Args: {
          p_payment_id: string
          p_refund_id: string
          p_refund_net: number
        }
        Returns: number
      }
      record_user_activity: { Args: Record<PropertyKey, never>; Returns: Json }
      recurring_series_horizon: { Args: { p_today: string }; Returns: string }
      regenerate_booking_link_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      request_referral_payout: {
        Args: { p_amount: number; p_details: string; p_method: string }
        Returns: string
      }
      retry_my_invoice_generation: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      seed_demo_workspace: { Args: { p_user_id: string }; Returns: Json }
      set_booking_link_slug: { Args: { p_slug: string }; Returns: string }
      settle_client_debts_from_overpayment: {
        Args: { p_client_id: string }
        Returns: Json
      }
      therapist_profile_allowed: {
        Args: { p_user_id: string }
        Returns: boolean
      }
      transfer_group_registrations: {
        Args: {
          _new_group_name: string
          _registration_ids: string[]
          _target_group_id: string
        }
        Returns: string
      }
      update_blocked_time_series: {
        Args: {
          p_block_id: string
          p_date: string
          p_end: string
          p_scope: string
          p_start: string
        }
        Returns: number
      }
      user_has_demo_data: { Args: { p_user_id: string }; Returns: boolean }
      withdraw_from_prepayment_for_appointment: {
        Args: {
          p_appointment_id: string
          p_client_id: string
          p_max_amount: number
        }
        Returns: {
          audit_income_id: string
          balance_after: number
          balance_before: number
          consumed: number
        }[]
      }
    }
    Enums: {
      agreement_instance_status:
        | "draft"
        | "sent"
        | "opened"
        | "verified"
        | "accepted"
        | "revoked"
        | "expired"
      agreement_version_status: "draft" | "active" | "archived"
      app_role: "admin" | "user"
      review_moderation_status:
        | "pending"
        | "approved"
        | "rejected"
        | "hidden"
        | "deleted"
        | "spam"
      review_verification_status:
        | "verified"
        | "not_verified"
        | "verification_failed"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      agreement_instance_status: [
        "draft",
        "sent",
        "opened",
        "verified",
        "accepted",
        "revoked",
        "expired",
      ],
      agreement_version_status: ["draft", "active", "archived"],
      app_role: ["admin", "user"],
      review_moderation_status: [
        "pending",
        "approved",
        "rejected",
        "hidden",
        "deleted",
        "spam",
      ],
      review_verification_status: [
        "verified",
        "not_verified",
        "verification_failed",
      ],
    },
  },
} as const
