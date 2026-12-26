export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.18";
  };
  public: {
    Tables: {
      admin_notification_settings: {
        Row: {
          browser_enabled: boolean;
          created_at: string;
          email_enabled: boolean;
          email_frequency: string;
          id: string;
          low_stock_enabled: boolean;
          message_received_enabled: boolean;
          new_quote_enabled: boolean;
          new_user_enabled: boolean;
          payment_received_enabled: boolean;
          preorder_completed_enabled: boolean;
          production_ready_enabled: boolean;
          push_enabled: boolean;
          sound_enabled: boolean;
          sound_volume: number;
          subscription_canceled_enabled: boolean;
          support_ticket_enabled: boolean;
          system_error_enabled: boolean;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          browser_enabled?: boolean;
          created_at?: string;
          email_enabled?: boolean;
          email_frequency?: string;
          id?: string;
          low_stock_enabled?: boolean;
          message_received_enabled?: boolean;
          new_quote_enabled?: boolean;
          new_user_enabled?: boolean;
          payment_received_enabled?: boolean;
          preorder_completed_enabled?: boolean;
          production_ready_enabled?: boolean;
          push_enabled?: boolean;
          sound_enabled?: boolean;
          sound_volume?: number;
          subscription_canceled_enabled?: boolean;
          support_ticket_enabled?: boolean;
          system_error_enabled?: boolean;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          browser_enabled?: boolean;
          created_at?: string;
          email_enabled?: boolean;
          email_frequency?: string;
          id?: string;
          low_stock_enabled?: boolean;
          message_received_enabled?: boolean;
          new_quote_enabled?: boolean;
          new_user_enabled?: boolean;
          payment_received_enabled?: boolean;
          preorder_completed_enabled?: boolean;
          production_ready_enabled?: boolean;
          push_enabled?: boolean;
          sound_enabled?: boolean;
          sound_volume?: number;
          subscription_canceled_enabled?: boolean;
          support_ticket_enabled?: boolean;
          system_error_enabled?: boolean;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admin_notification_settings_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      admin_notifications: {
        Row: {
          action_url: string | null;
          created_at: string;
          icon: string | null;
          id: string;
          is_read: boolean | null;
          message: string;
          metadata: Json | null;
          priority: string;
          read_at: string | null;
          recipient_user_id: string | null;
          related_id: string | null;
          related_type: string | null;
          title: string;
          type: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          action_url?: string | null;
          created_at?: string;
          icon?: string | null;
          id?: string;
          is_read?: boolean | null;
          message: string;
          metadata?: Json | null;
          priority?: string;
          read_at?: string | null;
          recipient_user_id?: string | null;
          related_id?: string | null;
          related_type?: string | null;
          title: string;
          type?: string | null;
          updated_at?: string;
        };
        Update: {
          action_url?: string | null;
          created_at?: string;
          icon?: string | null;
          id?: string;
          is_read?: boolean | null;
          message?: string;
          metadata?: Json | null;
          priority?: string;
          read_at?: string | null;
          recipient_user_id?: string | null;
          related_id?: string | null;
          related_type?: string | null;
          title?: string;
          type?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "admin_notifications_recipient_user_id_fkey";
            columns: ["recipient_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      bonus_pieces: {
        Row: {
          created_at: string;
          delivery_id: string | null;
          description: string | null;
          id: string;
          image_url: string | null;
          prepared_at: string | null;
          shipped_at: string | null;
          status: string;
          subscription_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          delivery_id?: string | null;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          prepared_at?: string | null;
          shipped_at?: string | null;
          status?: string;
          subscription_id: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          delivery_id?: string | null;
          description?: string | null;
          id?: string;
          image_url?: string | null;
          prepared_at?: string | null;
          shipped_at?: string | null;
          status?: string;
          subscription_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "bonus_pieces_delivery_id_fkey";
            columns: ["delivery_id"];
            isOneToOne: false;
            referencedRelation: "subscription_deliveries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "bonus_pieces_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: true;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_character_identities: {
        Row: {
          character_name: string;
          created_at: string;
          evidence_note: string | null;
          evidence_origin: string;
          franchise: string;
          id: string;
          identity_key: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          character_name: string;
          created_at?: string;
          evidence_note?: string | null;
          evidence_origin: string;
          franchise: string;
          id?: string;
          identity_key: string;
          updated_at?: string;
        };
        Update: {
          character_name?: string;
          created_at?: string;
          evidence_note?: string | null;
          evidence_origin?: string;
          franchise?: string;
          id?: string;
          identity_key?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      catalog_collection_curation: {
        Row: {
          catalog_model_id: string;
          collection_id: string;
          created_at: string;
          evidence_note: string | null;
          evidence_origin: string;
          state: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          catalog_model_id: string;
          collection_id: string;
          created_at?: string;
          evidence_note?: string | null;
          evidence_origin: string;
          state?: string;
          updated_at?: string;
        };
        Update: {
          catalog_model_id?: string;
          collection_id?: string;
          created_at?: string;
          evidence_note?: string | null;
          evidence_origin?: string;
          state?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "catalog_collection_curation_catalog_model_id_fkey";
            columns: ["catalog_model_id"];
            isOneToOne: false;
            referencedRelation: "catalog_curation_model_profiles";
            referencedColumns: ["catalog_model_id"];
          },
          {
            foreignKeyName: "catalog_collection_curation_collection_id_fkey";
            columns: ["collection_id"];
            isOneToOne: false;
            referencedRelation: "tonart_editorial_collections";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_curation_model_profiles: {
        Row: {
          catalog_model_id: string;
          catalog_model_slug: string;
          character_identity_id: string | null;
          created_at: string;
          identity_evidence_note: string | null;
          identity_evidence_origin: string | null;
          identity_verified: boolean;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          catalog_model_id: string;
          catalog_model_slug: string;
          character_identity_id?: string | null;
          created_at?: string;
          identity_evidence_note?: string | null;
          identity_evidence_origin?: string | null;
          identity_verified?: boolean;
          updated_at?: string;
        };
        Update: {
          catalog_model_id?: string;
          catalog_model_slug?: string;
          character_identity_id?: string | null;
          created_at?: string;
          identity_evidence_note?: string | null;
          identity_evidence_origin?: string | null;
          identity_verified?: boolean;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "catalog_curation_model_profiles_character_identity_id_fkey";
            columns: ["character_identity_id"];
            isOneToOne: false;
            referencedRelation: "catalog_character_identities";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_curation_model_tags: {
        Row: {
          catalog_model_id: string;
          created_at: string;
          evidence_note: string | null;
          evidence_origin: string;
          review_state: string;
          tag_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          catalog_model_id: string;
          created_at?: string;
          evidence_note?: string | null;
          evidence_origin: string;
          review_state?: string;
          tag_id: string;
          updated_at?: string;
        };
        Update: {
          catalog_model_id?: string;
          created_at?: string;
          evidence_note?: string | null;
          evidence_origin?: string;
          review_state?: string;
          tag_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "catalog_curation_model_tags_catalog_model_id_fkey";
            columns: ["catalog_model_id"];
            isOneToOne: false;
            referencedRelation: "catalog_curation_model_profiles";
            referencedColumns: ["catalog_model_id"];
          },
          {
            foreignKeyName: "catalog_curation_model_tags_tag_id_fkey";
            columns: ["tag_id"];
            isOneToOne: false;
            referencedRelation: "catalog_curation_tags";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_curation_tag_aliases: {
        Row: {
          alias_slug: string;
          created_at: string;
          dimension: string;
          tag_id: string;
        };
        ComputedFields: never;
        Insert: {
          alias_slug: string;
          created_at?: string;
          dimension: string;
          tag_id: string;
        };
        Update: {
          alias_slug?: string;
          created_at?: string;
          dimension?: string;
          tag_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "catalog_curation_tag_aliases_tag_id_fkey";
            columns: ["tag_id"];
            isOneToOne: false;
            referencedRelation: "catalog_curation_tags";
            referencedColumns: ["id"];
          },
        ];
      };
      catalog_curation_tags: {
        Row: {
          created_at: string;
          definition_origin: string;
          dimension: string;
          id: string;
          label: string;
          slug: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          definition_origin: string;
          dimension: string;
          id: string;
          label: string;
          slug: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          definition_origin?: string;
          dimension?: string;
          id?: string;
          label?: string;
          slug?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      collection_choice_history: {
        Row: {
          admin_user_id: string | null;
          change_reason: string;
          changed_by_admin: boolean;
          created_at: string;
          delivery_id: string;
          id: string;
          ip_address: string | null;
          new_collection_id: string;
          new_model_slug: string | null;
          previous_collection_id: string | null;
          previous_model_slug: string | null;
          user_agent: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          admin_user_id?: string | null;
          change_reason: string;
          changed_by_admin?: boolean;
          created_at?: string;
          delivery_id: string;
          id?: string;
          ip_address?: string | null;
          new_collection_id: string;
          new_model_slug?: string | null;
          previous_collection_id?: string | null;
          previous_model_slug?: string | null;
          user_agent?: string | null;
          user_id: string;
        };
        Update: {
          admin_user_id?: string | null;
          change_reason?: string;
          changed_by_admin?: boolean;
          created_at?: string;
          delivery_id?: string;
          id?: string;
          ip_address?: string | null;
          new_collection_id?: string;
          new_model_slug?: string | null;
          previous_collection_id?: string | null;
          previous_model_slug?: string | null;
          user_agent?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "collection_choice_history_admin_user_id_fkey";
            columns: ["admin_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "collection_choice_history_delivery_id_fkey";
            columns: ["delivery_id"];
            isOneToOne: false;
            referencedRelation: "subscription_deliveries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "collection_choice_history_new_collection_id_fkey";
            columns: ["new_collection_id"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "collection_choice_history_previous_collection_id_fkey";
            columns: ["previous_collection_id"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "collection_choice_history_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      collections: {
        Row: {
          catalog_model_slugs: string[];
          cover_image_url: string | null;
          created_at: string;
          description: string | null;
          display_order: number | null;
          id: string;
          image_url: string | null;
          is_active: boolean;
          is_price_custom: boolean;
          name: string;
          release_cadence: string;
          rotation_type: string;
          slug: string | null;
          status: Database["public"]["Enums"]["collection_status"];
          total_characters: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          catalog_model_slugs?: string[];
          cover_image_url?: string | null;
          created_at?: string;
          description?: string | null;
          display_order?: number | null;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          is_price_custom?: boolean;
          name: string;
          release_cadence?: string;
          rotation_type?: string;
          slug?: string | null;
          status?: Database["public"]["Enums"]["collection_status"];
          total_characters?: number | null;
          updated_at?: string;
        };
        Update: {
          catalog_model_slugs?: string[];
          cover_image_url?: string | null;
          created_at?: string;
          description?: string | null;
          display_order?: number | null;
          id?: string;
          image_url?: string | null;
          is_active?: boolean;
          is_price_custom?: boolean;
          name?: string;
          release_cadence?: string;
          rotation_type?: string;
          slug?: string | null;
          status?: Database["public"]["Enums"]["collection_status"];
          total_characters?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      cycles: {
        Row: {
          alert_email: string | null;
          alert_sms: string | null;
          alert_threshold: number | null;
          alert_triggered: boolean | null;
          alert_triggered_at: string | null;
          capacity: number | null;
          capacity_current: number | null;
          capacity_limit: number | null;
          capacity_max: number | null;
          created_at: string;
          cutoff_date: string | null;
          cycle_number: number;
          id: string;
          month: number;
          name: string | null;
          open_end: string | null;
          open_start: string | null;
          production_end: string | null;
          production_end_date: string;
          production_start: string | null;
          production_start_date: string;
          reserved_capacity: number;
          reveal_date: string | null;
          sales_end_date: string;
          sales_start_date: string;
          shipping_date: string | null;
          shipping_end_date: string;
          shipping_start_date: string;
          status: Database["public"]["Enums"]["cycle_status"];
          status_changed_at: string | null;
          updated_at: string;
          used_capacity: number | null;
          year: number;
        };
        ComputedFields: never;
        Insert: {
          alert_email?: string | null;
          alert_sms?: string | null;
          alert_threshold?: number | null;
          alert_triggered?: boolean | null;
          alert_triggered_at?: string | null;
          capacity?: number | null;
          capacity_current?: number | null;
          capacity_limit?: number | null;
          capacity_max?: number | null;
          created_at?: string;
          cutoff_date?: string | null;
          cycle_number?: number;
          id?: string;
          month: number;
          name?: string | null;
          open_end?: string | null;
          open_start?: string | null;
          production_end?: string | null;
          production_end_date: string;
          production_start?: string | null;
          production_start_date: string;
          reserved_capacity?: number;
          reveal_date?: string | null;
          sales_end_date: string;
          sales_start_date: string;
          shipping_date?: string | null;
          shipping_end_date: string;
          shipping_start_date: string;
          status?: Database["public"]["Enums"]["cycle_status"];
          status_changed_at?: string | null;
          updated_at?: string;
          used_capacity?: number | null;
          year: number;
        };
        Update: {
          alert_email?: string | null;
          alert_sms?: string | null;
          alert_threshold?: number | null;
          alert_triggered?: boolean | null;
          alert_triggered_at?: string | null;
          capacity?: number | null;
          capacity_current?: number | null;
          capacity_limit?: number | null;
          capacity_max?: number | null;
          created_at?: string;
          cutoff_date?: string | null;
          cycle_number?: number;
          id?: string;
          month?: number;
          name?: string | null;
          open_end?: string | null;
          open_start?: string | null;
          production_end?: string | null;
          production_end_date?: string;
          production_start?: string | null;
          production_start_date?: string;
          reserved_capacity?: number;
          reveal_date?: string | null;
          sales_end_date?: string;
          sales_start_date?: string;
          shipping_date?: string | null;
          shipping_end_date?: string;
          shipping_start_date?: string;
          status?: Database["public"]["Enums"]["cycle_status"];
          status_changed_at?: string | null;
          updated_at?: string;
          used_capacity?: number | null;
          year?: number;
        };
        Relationships: [];
      };
      email_delivery_logs: {
        Row: {
          bounced_at: string | null;
          clicked_at: string | null;
          created_at: string;
          email_type: string;
          error_message: string | null;
          id: string;
          metadata: NonNullable<Json>;
          opened_at: string | null;
          provider: string;
          provider_message_id: string | null;
          recipient_email: string;
          retry_count: number;
          sent_at: string | null;
          status: string;
          subject: string;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          bounced_at?: string | null;
          clicked_at?: string | null;
          created_at?: string;
          email_type?: string;
          error_message?: string | null;
          id?: string;
          metadata?: NonNullable<Json>;
          opened_at?: string | null;
          provider?: string;
          provider_message_id?: string | null;
          recipient_email: string;
          retry_count?: number;
          sent_at?: string | null;
          status?: string;
          subject: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          bounced_at?: string | null;
          clicked_at?: string | null;
          created_at?: string;
          email_type?: string;
          error_message?: string | null;
          id?: string;
          metadata?: NonNullable<Json>;
          opened_at?: string | null;
          provider?: string;
          provider_message_id?: string | null;
          recipient_email?: string;
          retry_count?: number;
          sent_at?: string | null;
          status?: string;
          subject?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      email_notifications: {
        Row: {
          conversation_id: string | null;
          created_at: string;
          error_message: string | null;
          id: string;
          message_id: string | null;
          recipient_user_id: string | null;
          retry_count: number;
          sent_at: string | null;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          conversation_id?: string | null;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          message_id?: string | null;
          recipient_user_id?: string | null;
          retry_count?: number;
          sent_at?: string | null;
          status?: string;
        };
        Update: {
          conversation_id?: string | null;
          created_at?: string;
          error_message?: string | null;
          id?: string;
          message_id?: string | null;
          recipient_user_id?: string | null;
          retry_count?: number;
          sent_at?: string | null;
          status?: string;
        };
        Relationships: [];
      };
      manual_payments: {
        Row: {
          amount: number;
          approved_at: string | null;
          approved_by: string | null;
          created_at: string;
          currency: string;
          id: string;
          notes: string | null;
          payment_method: string | null;
          payment_method_id: string | null;
          payment_type: string;
          quote_id: string | null;
          reference_id: string | null;
          reference_number: string;
          reference_type: string | null;
          rejection_reason: string | null;
          status: Database["public"]["Enums"]["payment_status"];
          subscription_id: string | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          currency?: string;
          id?: string;
          notes?: string | null;
          payment_method?: string | null;
          payment_method_id?: string | null;
          payment_type: string;
          quote_id?: string | null;
          reference_id?: string | null;
          reference_number: string;
          reference_type?: string | null;
          rejection_reason?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
          subscription_id?: string | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          amount?: number;
          approved_at?: string | null;
          approved_by?: string | null;
          created_at?: string;
          currency?: string;
          id?: string;
          notes?: string | null;
          payment_method?: string | null;
          payment_method_id?: string | null;
          payment_type?: string;
          quote_id?: string | null;
          reference_id?: string | null;
          reference_number?: string;
          reference_type?: string | null;
          rejection_reason?: string | null;
          status?: Database["public"]["Enums"]["payment_status"];
          subscription_id?: string | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "manual_payments_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "manual_payments_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      notification_preferences: {
        Row: {
          created_at: string;
          id: string;
          payment_emails: boolean;
          reminder_emails: boolean;
          revelation_emails: boolean;
          shipping_emails: boolean;
          updated_at: string;
          user_id: string;
          welcome_emails: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          payment_emails?: boolean;
          reminder_emails?: boolean;
          revelation_emails?: boolean;
          shipping_emails?: boolean;
          updated_at?: string;
          user_id: string;
          welcome_emails?: boolean;
        };
        Update: {
          created_at?: string;
          id?: string;
          payment_emails?: boolean;
          reminder_emails?: boolean;
          revelation_emails?: boolean;
          shipping_emails?: boolean;
          updated_at?: string;
          user_id?: string;
          welcome_emails?: boolean;
        };
        Relationships: [
          {
            foreignKeyName: "notification_preferences_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: true;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_files: {
        Row: {
          created_at: string;
          file_name: string;
          file_path: string;
          file_size: number | null;
          file_type: string | null;
          id: string;
          payment_id: string;
          thumbnail_path: string | null;
          uploaded_by: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          file_name: string;
          file_path: string;
          file_size?: number | null;
          file_type?: string | null;
          id?: string;
          payment_id: string;
          thumbnail_path?: string | null;
          uploaded_by: string;
        };
        Update: {
          created_at?: string;
          file_name?: string;
          file_path?: string;
          file_size?: number | null;
          file_type?: string | null;
          id?: string;
          payment_id?: string;
          thumbnail_path?: string | null;
          uploaded_by?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_files_payment_id_fkey";
            columns: ["payment_id"];
            isOneToOne: false;
            referencedRelation: "manual_payments";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_files_uploaded_by_fkey";
            columns: ["uploaded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_links: {
        Row: {
          amount: number;
          created_at: string;
          id: string;
          instructions: string;
          payment_link: string | null;
          payment_type: string;
          pix_key: string | null;
          quote_id: string;
          sent_by: string | null;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          id?: string;
          instructions: string;
          payment_link?: string | null;
          payment_type: string;
          pix_key?: string | null;
          quote_id: string;
          sent_by?: string | null;
          status?: string;
          updated_at?: string;
        };
        Update: {
          amount?: number;
          created_at?: string;
          id?: string;
          instructions?: string;
          payment_link?: string | null;
          payment_type?: string;
          pix_key?: string | null;
          quote_id?: string;
          sent_by?: string | null;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_links_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "payment_links_sent_by_fkey";
            columns: ["sent_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      payment_verification_audit_logs: {
        Row: {
          action_type: string;
          admin_user_id: string;
          created_at: string;
          id: string;
          new_status: string;
          notes: string | null;
          order_id: string;
          order_type: string;
          previous_status: string;
        };
        ComputedFields: never;
        Insert: {
          action_type: string;
          admin_user_id: string;
          created_at?: string;
          id?: string;
          new_status: string;
          notes?: string | null;
          order_id: string;
          order_type: string;
          previous_status: string;
        };
        Update: {
          action_type?: string;
          admin_user_id?: string;
          created_at?: string;
          id?: string;
          new_status?: string;
          notes?: string | null;
          order_id?: string;
          order_type?: string;
          previous_status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "payment_verification_audit_logs_admin_user_id_fkey";
            columns: ["admin_user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          birth_date: string | null;
          cpf: string | null;
          created_at: string;
          delivery_address: Json | null;
          email: string;
          full_name: string | null;
          id: string;
          marketing_emails: boolean;
          notification_preferences: NonNullable<Json>;
          phone: string | null;
          preferred_contact_channel: string | null;
          production_updates: boolean;
          quote_updates: boolean;
          updated_at: string;
          whatsapp: string | null;
        };
        ComputedFields: never;
        Insert: {
          birth_date?: string | null;
          cpf?: string | null;
          created_at?: string;
          delivery_address?: Json | null;
          email: string;
          full_name?: string | null;
          id: string;
          marketing_emails?: boolean;
          notification_preferences?: NonNullable<Json>;
          phone?: string | null;
          preferred_contact_channel?: string | null;
          production_updates?: boolean;
          quote_updates?: boolean;
          updated_at?: string;
          whatsapp?: string | null;
        };
        Update: {
          birth_date?: string | null;
          cpf?: string | null;
          created_at?: string;
          delivery_address?: Json | null;
          email?: string;
          full_name?: string | null;
          id?: string;
          marketing_emails?: boolean;
          notification_preferences?: NonNullable<Json>;
          phone?: string | null;
          preferred_contact_channel?: string | null;
          production_updates?: boolean;
          quote_updates?: boolean;
          updated_at?: string;
          whatsapp?: string | null;
        };
        Relationships: [];
      };
      public_catalog_categories: {
        Row: {
          cover_storage_key: string | null;
          model_count: number;
          name: string;
          position: number;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          cover_storage_key?: string | null;
          model_count?: number;
          name: string;
          position: number;
          slug: string;
        };
        Update: {
          cover_storage_key?: string | null;
          model_count?: number;
          name?: string;
          position?: number;
          slug?: string;
        };
        Relationships: [];
      };
      public_catalog_folders: {
        Row: {
          category_slug: string;
          cover_storage_key: string | null;
          depth: number;
          franchise_slug: string;
          model_count: number;
          name: string;
          parent_path: string | null;
          path: string;
        };
        ComputedFields: never;
        Insert: {
          category_slug: string;
          cover_storage_key?: string | null;
          depth: number;
          franchise_slug: string;
          model_count?: number;
          name: string;
          parent_path?: string | null;
          path: string;
        };
        Update: {
          category_slug?: string;
          cover_storage_key?: string | null;
          depth?: number;
          franchise_slug?: string;
          model_count?: number;
          name?: string;
          parent_path?: string | null;
          path?: string;
        };
        Relationships: [
          {
            foreignKeyName: "public_catalog_folders_category_slug_franchise_slug_fkey";
            columns: ["category_slug", "franchise_slug"];
            isOneToOne: false;
            referencedRelation: "public_catalog_franchises";
            referencedColumns: ["category_slug", "slug"];
          },
        ];
      };
      public_catalog_franchises: {
        Row: {
          category_slug: string;
          cover_storage_key: string | null;
          model_count: number;
          name: string;
          search_normalized: string;
          slug: string;
        };
        ComputedFields: never;
        Insert: {
          category_slug: string;
          cover_storage_key?: string | null;
          model_count?: number;
          name: string;
          search_normalized?: string;
          slug: string;
        };
        Update: {
          category_slug?: string;
          cover_storage_key?: string | null;
          model_count?: number;
          name?: string;
          search_normalized?: string;
          slug?: string;
        };
        Relationships: [
          {
            foreignKeyName: "public_catalog_franchises_category_slug_fkey";
            columns: ["category_slug"];
            isOneToOne: false;
            referencedRelation: "public_catalog_categories";
            referencedColumns: ["slug"];
          },
        ];
      };
      public_catalog_images: {
        Row: {
          bytes: number;
          height: number;
          id: string;
          mime: string;
          model_id: string;
          position: number;
          quality_score: number;
          role: string;
          source_sha256: string;
          variant_keys: NonNullable<Json>;
          width: number;
        };
        ComputedFields: never;
        Insert: {
          bytes: number;
          height: number;
          id: string;
          mime: string;
          model_id: string;
          position: number;
          quality_score: number;
          role: string;
          source_sha256: string;
          variant_keys?: NonNullable<Json>;
          width: number;
        };
        Update: {
          bytes?: number;
          height?: number;
          id?: string;
          mime?: string;
          model_id?: string;
          position?: number;
          quality_score?: number;
          role?: string;
          source_sha256?: string;
          variant_keys?: NonNullable<Json>;
          width?: number;
        };
        Relationships: [
          {
            foreignKeyName: "public_catalog_images_model_id_fkey";
            columns: ["model_id"];
            isOneToOne: false;
            referencedRelation: "public_catalog_models";
            referencedColumns: ["id"];
          },
        ];
      };
      public_catalog_models: {
        Row: {
          category_name: string;
          category_slug: string;
          character_key: string;
          character_name: string;
          code: string;
          collection: string | null;
          cover_storage_key: string | null;
          description: string | null;
          folder_path: string | null;
          franchise_name: string;
          franchise_slug: string;
          gallery_version: number;
          height_cm: number | null;
          id: string;
          image_count: number;
          material: string | null;
          name: string;
          piece_type: string;
          recent_rank: number | null;
          search_normalized: string;
          search_text: string;
          slug: string;
          tags: NonNullable<Json>;
          telegram_preview: Json | null;
          variant_name: string;
          public_catalog_model_json: Json | null;
        };
        ComputedFields: "public_catalog_model_json";
        Insert: {
          category_name: string;
          category_slug: string;
          character_key?: string;
          character_name?: string;
          code: string;
          collection?: string | null;
          cover_storage_key?: string | null;
          description?: string | null;
          folder_path?: string | null;
          franchise_name: string;
          franchise_slug: string;
          gallery_version?: number;
          height_cm?: number | null;
          id: string;
          image_count?: number;
          material?: string | null;
          name: string;
          piece_type?: string;
          recent_rank?: number | null;
          search_normalized?: string;
          search_text?: string;
          slug: string;
          tags?: NonNullable<Json>;
          telegram_preview?: Json | null;
          variant_name?: string;
        };
        Update: {
          category_name?: string;
          category_slug?: string;
          character_key?: string;
          character_name?: string;
          code?: string;
          collection?: string | null;
          cover_storage_key?: string | null;
          description?: string | null;
          folder_path?: string | null;
          franchise_name?: string;
          franchise_slug?: string;
          gallery_version?: number;
          height_cm?: number | null;
          id?: string;
          image_count?: number;
          material?: string | null;
          name?: string;
          piece_type?: string;
          recent_rank?: number | null;
          search_normalized?: string;
          search_text?: string;
          slug?: string;
          tags?: NonNullable<Json>;
          telegram_preview?: Json | null;
          variant_name?: string;
        };
        Relationships: [];
      };
      quote_events: {
        Row: {
          actor_user_id: string | null;
          amount: number | null;
          created_at: string;
          event_type: string;
          from_status: string | null;
          id: number;
          quote_id: string;
          response_text: string | null;
          to_status: string;
        };
        ComputedFields: never;
        Insert: {
          actor_user_id?: string | null;
          amount?: number | null;
          created_at?: string;
          event_type: string;
          from_status?: string | null;
          id?: never;
          quote_id: string;
          response_text?: string | null;
          to_status: string;
        };
        Update: {
          actor_user_id?: string | null;
          amount?: number | null;
          created_at?: string;
          event_type?: string;
          from_status?: string | null;
          id?: never;
          quote_id?: string;
          response_text?: string | null;
          to_status?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quote_events_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
        ];
      };
      quote_payments: {
        Row: {
          amount: number;
          created_at: string;
          id: string;
          paid_at: string | null;
          payment_method: string;
          payment_type: string;
          payment_voucher_path: string | null;
          quote_id: string;
          recorded_by: string | null;
          status: string;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          amount: number;
          created_at?: string;
          id?: string;
          paid_at?: string | null;
          payment_method?: string;
          payment_type: string;
          payment_voucher_path?: string | null;
          quote_id: string;
          recorded_by?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          amount?: number;
          created_at?: string;
          id?: string;
          paid_at?: string | null;
          payment_method?: string;
          payment_type?: string;
          payment_voucher_path?: string | null;
          quote_id?: string;
          recorded_by?: string | null;
          status?: string;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "quote_payments_quote_id_fkey";
            columns: ["quote_id"];
            isOneToOne: false;
            referencedRelation: "quotes";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_payments_recorded_by_fkey";
            columns: ["recorded_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quote_payments_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      quotes: {
        Row: {
          admin_response: string | null;
          catalog_requested_at: string;
          checkout_request_id: string | null;
          commercial_offer_id: string | null;
          commercial_offer_snapshot: Json | null;
          commercial_shipping_amount_brl: number | null;
          created_at: string;
          customer_whatsapp: string | null;
          deadline: string | null;
          deposit_amount: number | null;
          desired_scale: string;
          discount_amount: number;
          discount_percent: number;
          final_payment_notified_at: string | null;
          finishing: string;
          id: string;
          is_preorder: boolean;
          list_amount: number | null;
          notes: string | null;
          payment_instructions: string | null;
          payment_link: string | null;
          payment_link_sent_at: string | null;
          payment_status: string | null;
          payment_voucher_path: string | null;
          payment_voucher_rejection_reason: string | null;
          payment_voucher_reviewed_at: string | null;
          payment_voucher_reviewed_by: string | null;
          payment_voucher_type: string | null;
          pix_key: string | null;
          postal_code: string | null;
          ready_for_final_payment: boolean;
          remaining_amount: number | null;
          requested_catalog_models: NonNullable<Json>;
          status: string;
          total_amount: number | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          admin_response?: string | null;
          catalog_requested_at?: string;
          checkout_request_id?: string | null;
          commercial_offer_id?: string | null;
          commercial_offer_snapshot?: Json | null;
          commercial_shipping_amount_brl?: number | null;
          created_at?: string;
          customer_whatsapp?: string | null;
          deadline?: string | null;
          deposit_amount?: number | null;
          desired_scale?: string;
          discount_amount?: number;
          discount_percent?: number;
          final_payment_notified_at?: string | null;
          finishing?: string;
          id?: string;
          is_preorder?: boolean;
          list_amount?: number | null;
          notes?: string | null;
          payment_instructions?: string | null;
          payment_link?: string | null;
          payment_link_sent_at?: string | null;
          payment_status?: string | null;
          payment_voucher_path?: string | null;
          payment_voucher_rejection_reason?: string | null;
          payment_voucher_reviewed_at?: string | null;
          payment_voucher_reviewed_by?: string | null;
          payment_voucher_type?: string | null;
          pix_key?: string | null;
          postal_code?: string | null;
          ready_for_final_payment?: boolean;
          remaining_amount?: number | null;
          requested_catalog_models: NonNullable<Json>;
          status?: string;
          total_amount?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          admin_response?: string | null;
          catalog_requested_at?: string;
          checkout_request_id?: string | null;
          commercial_offer_id?: string | null;
          commercial_offer_snapshot?: Json | null;
          commercial_shipping_amount_brl?: number | null;
          created_at?: string;
          customer_whatsapp?: string | null;
          deadline?: string | null;
          deposit_amount?: number | null;
          desired_scale?: string;
          discount_amount?: number;
          discount_percent?: number;
          final_payment_notified_at?: string | null;
          finishing?: string;
          id?: string;
          is_preorder?: boolean;
          list_amount?: number | null;
          notes?: string | null;
          payment_instructions?: string | null;
          payment_link?: string | null;
          payment_link_sent_at?: string | null;
          payment_status?: string | null;
          payment_voucher_path?: string | null;
          payment_voucher_rejection_reason?: string | null;
          payment_voucher_reviewed_at?: string | null;
          payment_voucher_reviewed_by?: string | null;
          payment_voucher_type?: string | null;
          pix_key?: string | null;
          postal_code?: string | null;
          ready_for_final_payment?: boolean;
          remaining_amount?: number | null;
          requested_catalog_models?: NonNullable<Json>;
          status?: string;
          total_amount?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quotes_commercial_offer_id_fkey";
            columns: ["commercial_offer_id"];
            isOneToOne: false;
            referencedRelation: "tonart_commercial_offers";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotes_payment_voucher_reviewed_by_fkey";
            columns: ["payment_voucher_reviewed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      rate_limits: {
        Row: {
          created_at: string;
          endpoint: string;
          id: string;
          key: string;
          request_count: number;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          endpoint: string;
          id?: string;
          key: string;
          request_count?: number;
          window_start?: string;
        };
        Update: {
          created_at?: string;
          endpoint?: string;
          id?: string;
          key?: string;
          request_count?: number;
          window_start?: string;
        };
        Relationships: [];
      };
      security_events: {
        Row: {
          created_at: string;
          details: NonNullable<Json>;
          endpoint: string | null;
          event_type: string;
          id: string;
          ip_address: string | null;
          severity: string;
          source: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          details?: NonNullable<Json>;
          endpoint?: string | null;
          event_type: string;
          id?: string;
          ip_address?: string | null;
          severity?: string;
          source: string;
          user_id?: string | null;
        };
        Update: {
          created_at?: string;
          details?: NonNullable<Json>;
          endpoint?: string | null;
          event_type?: string;
          id?: string;
          ip_address?: string | null;
          severity?: string;
          source?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      subscription_deliveries: {
        Row: {
          actual_delivery_date: string | null;
          auto_maintained: boolean;
          bonus_piece_id: string | null;
          catalog_model_slug: string | null;
          character_id: string | null;
          collection_character_id: string | null;
          collection_id: string | null;
          created_at: string;
          cycle_id: string;
          delivered_date: string | null;
          delivery_date: string | null;
          delivery_number: number | null;
          delivery_order: number | null;
          expected_delivery_date: string | null;
          id: string;
          production_started_at: string | null;
          reveal_date: string | null;
          shipping_date: string | null;
          status: Database["public"]["Enums"]["purchase_status"];
          subscription_id: string;
          tracking_code: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          actual_delivery_date?: string | null;
          auto_maintained?: boolean;
          bonus_piece_id?: string | null;
          catalog_model_slug?: string | null;
          character_id?: string | null;
          collection_character_id?: string | null;
          collection_id?: string | null;
          created_at?: string;
          cycle_id: string;
          delivered_date?: string | null;
          delivery_date?: string | null;
          delivery_number?: number | null;
          delivery_order?: number | null;
          expected_delivery_date?: string | null;
          id?: string;
          production_started_at?: string | null;
          reveal_date?: string | null;
          shipping_date?: string | null;
          status?: Database["public"]["Enums"]["purchase_status"];
          subscription_id: string;
          tracking_code?: string | null;
          updated_at?: string;
        };
        Update: {
          actual_delivery_date?: string | null;
          auto_maintained?: boolean;
          bonus_piece_id?: string | null;
          catalog_model_slug?: string | null;
          character_id?: string | null;
          collection_character_id?: string | null;
          collection_id?: string | null;
          created_at?: string;
          cycle_id?: string;
          delivered_date?: string | null;
          delivery_date?: string | null;
          delivery_number?: number | null;
          delivery_order?: number | null;
          expected_delivery_date?: string | null;
          id?: string;
          production_started_at?: string | null;
          reveal_date?: string | null;
          shipping_date?: string | null;
          status?: Database["public"]["Enums"]["purchase_status"];
          subscription_id?: string;
          tracking_code?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscription_deliveries_bonus_piece_id_fkey";
            columns: ["bonus_piece_id"];
            isOneToOne: false;
            referencedRelation: "bonus_pieces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_deliveries_collection_id_fkey";
            columns: ["collection_id"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_deliveries_cycle_id_fkey";
            columns: ["cycle_id"];
            isOneToOne: false;
            referencedRelation: "cycles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscription_deliveries_subscription_id_fkey";
            columns: ["subscription_id"];
            isOneToOne: false;
            referencedRelation: "subscriptions";
            referencedColumns: ["id"];
          },
        ];
      };
      subscription_plans: {
        Row: {
          billing_interval: string | null;
          characters_per_cycle: number;
          coin_bonus_cap: number;
          coin_bonus_per_shipment: number;
          coins_included: number | null;
          collections_count: number;
          created_at: string;
          deliveries_per_cycle: number | null;
          deliveries_total: number | null;
          description: string | null;
          display_order: number | null;
          id: string;
          is_active: boolean;
          model_selection_limit: number | null;
          name: string;
          plan_type: string | null;
          price: number;
          price_full: number | null;
          price_pix: number | null;
          pricing_tier_id: string | null;
          slug: string | null;
          total_credits: number | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          billing_interval?: string | null;
          characters_per_cycle?: number;
          coin_bonus_cap?: number;
          coin_bonus_per_shipment?: number;
          coins_included?: number | null;
          collections_count?: number;
          created_at?: string;
          deliveries_per_cycle?: number | null;
          deliveries_total?: number | null;
          description?: string | null;
          display_order?: number | null;
          id?: string;
          is_active?: boolean;
          model_selection_limit?: number | null;
          name: string;
          plan_type?: string | null;
          price?: number;
          price_full?: number | null;
          price_pix?: number | null;
          pricing_tier_id?: string | null;
          slug?: string | null;
          total_credits?: number | null;
          updated_at?: string;
        };
        Update: {
          billing_interval?: string | null;
          characters_per_cycle?: number;
          coin_bonus_cap?: number;
          coin_bonus_per_shipment?: number;
          coins_included?: number | null;
          collections_count?: number;
          created_at?: string;
          deliveries_per_cycle?: number | null;
          deliveries_total?: number | null;
          description?: string | null;
          display_order?: number | null;
          id?: string;
          is_active?: boolean;
          model_selection_limit?: number | null;
          name?: string;
          plan_type?: string | null;
          price?: number;
          price_full?: number | null;
          price_pix?: number | null;
          pricing_tier_id?: string | null;
          slug?: string | null;
          total_credits?: number | null;
          updated_at?: string;
        };
        Relationships: [];
      };
      subscriptions: {
        Row: {
          cancelled_at: string | null;
          checkout_request_id: string | null;
          coins_per_month: number;
          collection_id: string | null;
          collection_model_slugs_snapshot: string[];
          completed_at: string | null;
          created_at: string;
          deliveries_completed: number | null;
          deliveries_total: number | null;
          end_date: string | null;
          id: string;
          next_billing_date: string | null;
          next_delivery_at: string | null;
          notes: string | null;
          pause_count: number;
          payment_id: string | null;
          payment_method: string | null;
          payment_rejection_reason: string | null;
          payment_status: Database["public"]["Enums"]["payment_status"];
          payment_voucher_path: string | null;
          payment_voucher_url: string | null;
          plan_id: string;
          plan_snapshot: Json | null;
          plan_type: string | null;
          selected_model_slugs: string[];
          start_date: string;
          started_at: string | null;
          status: Database["public"]["Enums"]["subscription_status"];
          total_coins_received: number;
          total_paid: number | null;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          cancelled_at?: string | null;
          checkout_request_id?: string | null;
          coins_per_month?: number;
          collection_id?: string | null;
          collection_model_slugs_snapshot?: string[];
          completed_at?: string | null;
          created_at?: string;
          deliveries_completed?: number | null;
          deliveries_total?: number | null;
          end_date?: string | null;
          id?: string;
          next_billing_date?: string | null;
          next_delivery_at?: string | null;
          notes?: string | null;
          pause_count?: number;
          payment_id?: string | null;
          payment_method?: string | null;
          payment_rejection_reason?: string | null;
          payment_status?: Database["public"]["Enums"]["payment_status"];
          payment_voucher_path?: string | null;
          payment_voucher_url?: string | null;
          plan_id: string;
          plan_snapshot?: Json | null;
          plan_type?: string | null;
          selected_model_slugs?: string[];
          start_date?: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["subscription_status"];
          total_coins_received?: number;
          total_paid?: number | null;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          cancelled_at?: string | null;
          checkout_request_id?: string | null;
          coins_per_month?: number;
          collection_id?: string | null;
          collection_model_slugs_snapshot?: string[];
          completed_at?: string | null;
          created_at?: string;
          deliveries_completed?: number | null;
          deliveries_total?: number | null;
          end_date?: string | null;
          id?: string;
          next_billing_date?: string | null;
          next_delivery_at?: string | null;
          notes?: string | null;
          pause_count?: number;
          payment_id?: string | null;
          payment_method?: string | null;
          payment_rejection_reason?: string | null;
          payment_status?: Database["public"]["Enums"]["payment_status"];
          payment_voucher_path?: string | null;
          payment_voucher_url?: string | null;
          plan_id?: string;
          plan_snapshot?: Json | null;
          plan_type?: string | null;
          selected_model_slugs?: string[];
          start_date?: string;
          started_at?: string | null;
          status?: Database["public"]["Enums"]["subscription_status"];
          total_coins_received?: number;
          total_paid?: number | null;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "subscriptions_collection_id_fkey";
            columns: ["collection_id"];
            isOneToOne: false;
            referencedRelation: "collections";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscriptions_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "subscription_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "subscriptions_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      system_settings: {
        Row: {
          created_at: string;
          description: string | null;
          key: string;
          updated_at: string;
          value: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          key: string;
          updated_at?: string;
          value: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          key?: string;
          updated_at?: string;
          value?: string;
        };
        Relationships: [];
      };
      tonart_collector_assets: {
        Row: {
          conversion_status: string;
          created_at: string;
          id: string;
          original_mime: string;
          original_name: string | null;
          original_size: number;
          preview_path: string | null;
          sha256: string;
          storage_path: string;
          storage_status: string;
          updated_at: string;
          webp_path: string | null;
          webp_sha256: string | null;
        };
        ComputedFields: never;
        Insert: {
          conversion_status?: string;
          created_at?: string;
          id?: string;
          original_mime: string;
          original_name?: string | null;
          original_size: number;
          preview_path?: string | null;
          sha256: string;
          storage_path: string;
          storage_status?: string;
          updated_at?: string;
          webp_path?: string | null;
          webp_sha256?: string | null;
        };
        Update: {
          conversion_status?: string;
          created_at?: string;
          id?: string;
          original_mime?: string;
          original_name?: string | null;
          original_size?: number;
          preview_path?: string | null;
          sha256?: string;
          storage_path?: string;
          storage_status?: string;
          updated_at?: string;
          webp_path?: string | null;
          webp_sha256?: string | null;
        };
        Relationships: [];
      };
      tonart_collector_audit_events: {
        Row: {
          action: string;
          actor_user_id: string | null;
          after_state: Json | null;
          before_state: Json | null;
          created_at: string;
          details: NonNullable<Json>;
          entity_id: string;
          entity_type: string;
          id: number;
        };
        ComputedFields: never;
        Insert: {
          action: string;
          actor_user_id?: string | null;
          after_state?: Json | null;
          before_state?: Json | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id: string;
          entity_type: string;
          id?: never;
        };
        Update: {
          action?: string;
          actor_user_id?: string | null;
          after_state?: Json | null;
          before_state?: Json | null;
          created_at?: string;
          details?: NonNullable<Json>;
          entity_id?: string;
          entity_type?: string;
          id?: never;
        };
        Relationships: [];
      };
      tonart_collector_machine_credentials: {
        Row: {
          created_at: string;
          expires_at: string;
          id: string;
          label: string;
          last_used_at: string | null;
          revoked_at: string | null;
          scopes: string[];
          token_hash: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          expires_at: string;
          id?: string;
          label: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          scopes?: string[];
          token_hash: string;
        };
        Update: {
          created_at?: string;
          expires_at?: string;
          id?: string;
          label?: string;
          last_used_at?: string | null;
          revoked_at?: string | null;
          scopes?: string[];
          token_hash?: string;
        };
        Relationships: [];
      };
      tonart_collector_occurrences: {
        Row: {
          asset_id: string | null;
          character_name: string | null;
          classification_status: string;
          conversion_version: string | null;
          created_at: string;
          curated_folder: string | null;
          download_status: string;
          duplicate_of: string | null;
          duplicate_state: string;
          file_name: string;
          franchise: string | null;
          id: string;
          local_id: string;
          mime_type: string;
          post_id: string;
          search_vector: unknown;
          source_id: string;
          source_mime_type: string | null;
          source_sha256: string | null;
          source_size: number | null;
          studio: string | null;
          telegram_media_id: string | null;
          telegram_message_id: number;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          asset_id?: string | null;
          character_name?: string | null;
          classification_status?: string;
          conversion_version?: string | null;
          created_at?: string;
          curated_folder?: string | null;
          download_status?: string;
          duplicate_of?: string | null;
          duplicate_state?: string;
          file_name: string;
          franchise?: string | null;
          id?: string;
          local_id: string;
          mime_type: string;
          post_id: string;
          search_vector?: unknown;
          source_id: string;
          source_mime_type?: string | null;
          source_sha256?: string | null;
          source_size?: number | null;
          studio?: string | null;
          telegram_media_id?: string | null;
          telegram_message_id: number;
          updated_at?: string;
        };
        Update: {
          asset_id?: string | null;
          character_name?: string | null;
          classification_status?: string;
          conversion_version?: string | null;
          created_at?: string;
          curated_folder?: string | null;
          download_status?: string;
          duplicate_of?: string | null;
          duplicate_state?: string;
          file_name?: string;
          franchise?: string | null;
          id?: string;
          local_id?: string;
          mime_type?: string;
          post_id?: string;
          search_vector?: unknown;
          source_id?: string;
          source_mime_type?: string | null;
          source_sha256?: string | null;
          source_size?: number | null;
          studio?: string | null;
          telegram_media_id?: string | null;
          telegram_message_id?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tonart_collector_occurrences_asset_id_fkey";
            columns: ["asset_id"];
            isOneToOne: false;
            referencedRelation: "tonart_collector_assets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tonart_collector_occurrences_duplicate_of_fkey";
            columns: ["duplicate_of"];
            isOneToOne: false;
            referencedRelation: "tonart_collector_occurrences";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tonart_collector_occurrences_post_id_fkey";
            columns: ["post_id"];
            isOneToOne: false;
            referencedRelation: "tonart_collector_posts";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tonart_collector_occurrences_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "tonart_collector_sources";
            referencedColumns: ["id"];
          },
        ];
      };
      tonart_collector_posts: {
        Row: {
          created_at: string;
          first_message_id: number;
          folder_path: string;
          id: string;
          local_id: string;
          post_key: string;
          source_id: string;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          first_message_id: number;
          folder_path: string;
          id?: string;
          local_id: string;
          post_key: string;
          source_id: string;
          title: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          first_message_id?: number;
          folder_path?: string;
          id?: string;
          local_id?: string;
          post_key?: string;
          source_id?: string;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tonart_collector_posts_source_id_fkey";
            columns: ["source_id"];
            isOneToOne: false;
            referencedRelation: "tonart_collector_sources";
            referencedColumns: ["id"];
          },
        ];
      };
      tonart_collector_sources: {
        Row: {
          active: boolean;
          chat_title: string;
          created_at: string;
          folder_name: string;
          id: string;
          link: string;
          local_id: string;
          peer_id: string;
          peer_ref: string;
          source_type: string;
          topic_id: string;
          topic_title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          active?: boolean;
          chat_title: string;
          created_at?: string;
          folder_name: string;
          id?: string;
          link: string;
          local_id: string;
          peer_id: string;
          peer_ref: string;
          source_type: string;
          topic_id?: string;
          topic_title?: string;
          updated_at?: string;
        };
        Update: {
          active?: boolean;
          chat_title?: string;
          created_at?: string;
          folder_name?: string;
          id?: string;
          link?: string;
          local_id?: string;
          peer_id?: string;
          peer_ref?: string;
          source_type?: string;
          topic_id?: string;
          topic_title?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tonart_commercial_offers: {
        Row: {
          catalog_model_slug: string;
          coins_eligible: boolean;
          contents_description: string;
          created_at: string;
          delivery_terms: string;
          finishing: string;
          id: string;
          is_active: boolean;
          item_price_brl: number;
          scale: string;
          shipping_amount_brl: number | null;
          shipping_mode: string;
          subscriber_discount_basis_points: number;
          subscriber_discount_eligible: boolean;
          updated_at: string;
          updated_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          catalog_model_slug: string;
          coins_eligible?: boolean;
          contents_description: string;
          created_at?: string;
          delivery_terms: string;
          finishing: string;
          id?: string;
          is_active?: boolean;
          item_price_brl: number;
          scale: string;
          shipping_amount_brl?: number | null;
          shipping_mode?: string;
          subscriber_discount_basis_points?: number;
          subscriber_discount_eligible?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Update: {
          catalog_model_slug?: string;
          coins_eligible?: boolean;
          contents_description?: string;
          created_at?: string;
          delivery_terms?: string;
          finishing?: string;
          id?: string;
          is_active?: boolean;
          item_price_brl?: number;
          scale?: string;
          shipping_amount_brl?: number | null;
          shipping_mode?: string;
          subscriber_discount_basis_points?: number;
          subscriber_discount_eligible?: boolean;
          updated_at?: string;
          updated_by?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "tonart_commercial_offers_updated_by_fkey";
            columns: ["updated_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      tonart_editorial_collections: {
        Row: {
          created_at: string;
          description: string | null;
          id: string;
          name: string;
          slug: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name: string;
          slug: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          description?: string | null;
          id?: string;
          name?: string;
          slug?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      tonecos_coin_entries: {
        Row: {
          created_at: string;
          created_by: string | null;
          delta: number;
          entry_type: string;
          expires_at: string | null;
          id: string;
          imported_legacy_coin_transaction_id: string | null;
          imported_legacy_wallet_id: string | null;
          reason: string;
          reference_key: string;
          reverses_entry_id: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          delta: number;
          entry_type: string;
          expires_at?: string | null;
          id?: string;
          imported_legacy_coin_transaction_id?: string | null;
          imported_legacy_wallet_id?: string | null;
          reason: string;
          reference_key: string;
          reverses_entry_id?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          delta?: number;
          entry_type?: string;
          expires_at?: string | null;
          id?: string;
          imported_legacy_coin_transaction_id?: string | null;
          imported_legacy_wallet_id?: string | null;
          reason?: string;
          reference_key?: string;
          reverses_entry_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "tonecos_coin_entries_reverses_entry_id_fkey";
            columns: ["reverses_entry_id"];
            isOneToOne: false;
            referencedRelation: "tonecos_coin_entries";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "tonecos_coin_entries_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      user_notifications: {
        Row: {
          action_label: string | null;
          action_url: string | null;
          created_at: string;
          icon: string | null;
          id: string;
          is_read: boolean;
          message: string | null;
          metadata: NonNullable<Json>;
          priority: string;
          read_at: string | null;
          related_id: string | null;
          related_type: string | null;
          title: string;
          type: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          action_label?: string | null;
          action_url?: string | null;
          created_at?: string;
          icon?: string | null;
          id?: string;
          is_read?: boolean;
          message?: string | null;
          metadata?: NonNullable<Json>;
          priority?: string;
          read_at?: string | null;
          related_id?: string | null;
          related_type?: string | null;
          title: string;
          type?: string | null;
          user_id: string;
        };
        Update: {
          action_label?: string | null;
          action_url?: string | null;
          created_at?: string;
          icon?: string | null;
          id?: string;
          is_read?: boolean;
          message?: string | null;
          metadata?: NonNullable<Json>;
          priority?: string;
          read_at?: string | null;
          related_id?: string | null;
          related_type?: string | null;
          title?: string;
          type?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_notifications_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      admin_add_catalog_curation_tag_alias: {
        Args: { p_alias_slug: string; p_tag_id: string };
        Returns: Json;
      };
      admin_add_coins_to_user: {
        Args: {
          p_amount: number;
          p_description?: string;
          p_reference_id?: string;
          p_reference_type?: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      admin_answer_tonart_extra_order: {
        Args: {
          p_message: string;
          p_quote_id: string;
          p_shipping_amount: number;
        };
        Returns: string;
      };
      admin_cancel_tonart_extra_order: {
        Args: { p_quote_id: string; p_reason: string };
        Returns: Json;
      };
      admin_create_catalog_curation_tag: {
        Args: { p_dimension: string; p_label: string; p_slug: string };
        Returns: Json;
      };
      admin_credit_tonecos_coins: {
        Args: {
          p_amount: number;
          p_reason: string;
          p_reference_key: string;
          p_user_id: string;
        };
        Returns: Json;
      };
      admin_delete_notification: {
        Args: { p_notification_id: string };
        Returns: string;
      };
      admin_delete_payment_file_record: {
        Args: {
          p_file_id: string;
          p_file_path: string;
          p_thumbnail_path?: string;
        };
        Returns: Json;
      };
      admin_ensure_internal_collection: {
        Args: { p_description?: string; p_name: string; p_slug: string };
        Returns: Json;
      };
      admin_get_collection_curation_page: {
        Args: {
          p_collection_id: string;
          p_limit?: number;
          p_offset?: number;
          p_state?: string;
          p_tag_id?: string;
        };
        Returns: Json;
      };
      admin_get_collection_curation_summary: {
        Args: { p_collection_id: string };
        Returns: Json;
      };
      admin_get_or_create_delivery_cycle: {
        Args: {
          p_capacity?: number;
          p_cycle_number: number;
          p_month: number;
          p_year: number;
        };
        Returns: Json;
      };
      admin_get_or_create_notification_settings: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      admin_insert_user_notification: {
        Args: {
          p_message: string;
          p_priority?: string;
          p_related_id?: string;
          p_related_type?: string;
          p_title: string;
          p_type: string;
          p_user_id: string;
        };
        Returns: string;
      };
      admin_is_valid_subscription_delivery_transition: {
        Args: {
          p_allow_reverse?: boolean;
          p_allow_same_status?: boolean;
          p_current_status: string;
          p_new_status: string;
        };
        Returns: boolean;
      };
      admin_list_catalog_curation_tags: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      admin_list_internal_collections: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      admin_process_subscription_payment: {
        Args: {
          p_amount: number;
          p_external_reference?: string;
          p_payment_method: string;
          p_subscription_id: string;
        };
        Returns: Json;
      };
      admin_register_catalog_character_identity: {
        Args: {
          p_character_name: string;
          p_evidence_note: string;
          p_evidence_origin: string;
          p_franchise: string;
        };
        Returns: Json;
      };
      admin_register_preorder_manual_payment: {
        Args: { p_amount: number; p_payment_type: string; p_quote_id: string };
        Returns: string;
      };
      admin_reject_preorder_payment_voucher: {
        Args: { p_quote_id: string; p_rejection_reason: string };
        Returns: string;
      };
      admin_release_preorder_final_payment: {
        Args: { p_quote_id: string };
        Returns: string;
      };
      admin_remove_catalog_curation_tag_alias: {
        Args: { p_alias_slug: string; p_tag_id: string };
        Returns: Json;
      };
      admin_reverse_tonecos_coin_entry: {
        Args: { p_entry_id: string; p_reason: string };
        Returns: Json;
      };
      admin_save_subscription_plan_configuration: {
        Args: { p_data: Json; p_plan_id: string };
        Returns: string;
      };
      admin_save_tonart_commercial_offer: {
        Args: { p_data: Json; p_offer_id: string };
        Returns: string;
      };
      admin_schedule_subscription_deliveries: {
        Args: {
          p_entry_cycle_id: string;
          p_plan_type: string;
          p_subscription_id: string;
        };
        Returns: Json;
      };
      admin_send_payment_link: {
        Args: {
          p_amount: number;
          p_instructions?: string;
          p_payment_link?: string;
          p_payment_type: string;
          p_pix_key?: string;
          p_quote_id: string;
        };
        Returns: string;
      };
      admin_set_tonecos_admin_access: {
        Args: { p_is_admin: boolean; p_target_user_id: string };
        Returns: Json;
      };
      admin_update_notification_settings: {
        Args: { p_updates: Json };
        Returns: Json;
      };
      admin_update_payment_setting: {
        Args: { p_key: string; p_value: string };
        Returns: string;
      };
      admin_update_production_setting: {
        Args: { p_key: string; p_value: string };
        Returns: string;
      };
      admin_update_quote_status: {
        Args: { p_quote_id: string; p_status: string };
        Returns: string;
      };
      admin_update_subscription_delivery_status: {
        Args: {
          p_action_type?: string;
          p_admin_user_id?: string;
          p_allow_same_status?: boolean;
          p_delivery_id: string;
          p_notes?: string;
          p_status: string;
          p_tracking_code?: string;
        };
        Returns: Json;
      };
      admin_upsert_catalog_curation_tags: {
        Args: { p_items: Json };
        Returns: Json;
      };
      admin_upsert_collection_curation_models: {
        Args: { p_collection_id: string; p_items: Json };
        Returns: Json;
      };
      admin_upsert_system_settings: {
        Args: { p_updates: Json };
        Returns: Json;
      };
      admin_validate_catalog_curation_text: {
        Args: {
          p_label: string;
          p_max_length: number;
          p_required?: boolean;
          p_value: string;
        };
        Returns: string;
      };
      admin_validate_catalog_model_reference: {
        Args: { p_model_id: string; p_model_slug: string };
        Returns: {
          model_id: string;
          model_slug: string;
        }[];
      };
      admin_validate_setting_key: { Args: { p_key: string }; Returns: string };
      admin_validate_setting_value: {
        Args: { p_max_length?: number; p_value: string };
        Returns: string;
      };
      admin_verify_catalog_model_identity: {
        Args: {
          p_character_name: string;
          p_evidence_note?: string;
          p_evidence_origin: string;
          p_franchise: string;
          p_model_id: string;
          p_model_slug: string;
        };
        Returns: Json;
      };
      admin_verify_subscription_payment_voucher: {
        Args: {
          p_admin_user_id?: string;
          p_approved: boolean;
          p_notes?: string;
          p_rejection_reason?: string;
          p_subscription_id: string;
        };
        Returns: Json;
      };
      answer_catalog_quote_request:
        | {
            Args: { p_amount: number; p_message?: string; p_quote_id: string };
            Returns: string;
          }
        | {
            Args: {
              p_amount: number;
              p_discount_percent: number;
              p_message: string;
              p_quote_id: string;
            };
            Returns: string;
          };
      apply_tonecos_coins_to_quote: {
        Args: { p_amount: number; p_quote_id: string };
        Returns: Json;
      };
      remove_tonecos_coins_from_quote: {
        Args: { p_quote_id: string };
        Returns: number;
      };
      cancel_tonart_extra_order_for_current_user: {
        Args: { p_quote_id: string };
        Returns: Json;
      };
      change_subscription_delivery_model_for_current_user: {
        Args: {
          p_delivery_id: string;
          p_ip_address?: string;
          p_new_model_slug: string;
          p_user_agent?: string;
        };
        Returns: Json;
      };
      check_rate_limit: {
        Args: {
          p_endpoint: string;
          p_key: string;
          p_max_requests: number;
          p_window_seconds?: number;
        };
        Returns: boolean;
      };
      coin_debit_user_balance: {
        Args: {
          p_amount: number;
          p_description: string;
          p_metadata?: Json;
          p_reference_id: string;
          p_reference_type: string;
          p_user_id: string;
        };
        Returns: {
          new_balance: number;
          transaction_id: string;
        }[];
      };
      create_admin_notification: {
        Args: {
          p_action_url?: string;
          p_icon?: string;
          p_message?: string;
          p_metadata?: Json;
          p_priority?: string;
          p_recipient_user_id?: string;
          p_related_id?: string;
          p_related_type?: string;
          p_title?: string;
          p_type?: string;
        };
        Returns: string;
      };
      create_email_delivery_log: {
        Args: {
          p_email_type: string;
          p_metadata?: Json;
          p_provider: string;
          p_recipient_email: string;
          p_status: string;
          p_subject: string;
          p_user_id: string;
        };
        Returns: string;
      };
      create_subscription_checkout_for_current_user:
        | {
            Args: {
              p_collection_id: string;
              p_payment_method: string;
              p_payment_voucher_url?: string;
              p_plan_id: string;
            };
            Returns: Json;
          }
        | {
            Args: {
              p_collection_id: string;
              p_payment_method: string;
              p_payment_voucher_url: string;
              p_plan_id: string;
              p_selected_model_slugs: string[];
            };
            Returns: Json;
          }
        | {
            Args: {
              p_checkout_request_id: string;
              p_collection_id: string;
              p_payment_method: string;
              p_payment_voucher_url: string;
              p_plan_id: string;
              p_selected_model_slugs: string[];
            };
            Returns: Json;
          };
      create_user_notification: {
        Args: {
          p_action_url?: string;
          p_message: string;
          p_metadata?: Json;
          p_priority?: string;
          p_related_id?: string;
          p_related_type?: string;
          p_title: string;
          p_type: string;
          p_user_id: string;
        };
        Returns: string;
      };
      delete_user_notification: {
        Args: { p_notification_id: string };
        Returns: undefined;
      };
      delivery_cycle_validate_text: {
        Args: {
          p_label: string;
          p_max_length?: number;
          p_required?: boolean;
          p_value: string;
        };
        Returns: string;
      };
      email_log_validate_text: {
        Args: {
          p_field: string;
          p_max_length: number;
          p_required?: boolean;
          p_value: string;
        };
        Returns: string;
      };
      email_log_validate_timestamp: {
        Args: { p_field: string; p_value: string };
        Returns: string;
      };
      find_tonecos_coin_recipient: { Args: { p_email: string }; Returns: Json };
      generate_payment_reference: {
        Args: Record<PropertyKey, never>;
        Returns: string;
      };
      get_my_tonecos_coin_balance: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      initialize_current_user_coin_balance: {
        Args: { p_description?: string; p_initial_amount?: number };
        Returns: Json;
      };
      is_safe_in_app_path: { Args: { p_path: string }; Returns: boolean };
      is_tonecos_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      mark_all_notifications_read: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      mark_all_user_notifications_read: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      mark_notification_read: {
        Args: { p_notification_id: string };
        Returns: undefined;
      };
      mark_user_notification_read: {
        Args: { p_notification_id: string };
        Returns: undefined;
      };
      public_catalog_browse: {
        Args: {
          p_category?: string;
          p_franchise?: string;
          p_limit?: number;
          p_offset?: number;
          p_query?: string;
          p_sort?: string;
          p_type?: string;
        };
        Returns: Json;
      };
      public_catalog_categories: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      public_catalog_character_models: {
        Args: {
          p_cursor?: string;
          p_franchise?: string;
          p_limit?: number;
          p_name: string;
          p_type?: string;
        };
        Returns: Json;
      };
      public_catalog_decode_cursor: {
        Args: { p_cursor: string };
        Returns: Json;
      };
      public_catalog_decode_offset: {
        Args: { p_cursor: string };
        Returns: number;
      };
      public_catalog_encode_cursor: {
        Args: { p_id: string; p_name: string };
        Returns: string;
      };
      public_catalog_folders: {
        Args: { p_category: string; p_franchise: string; p_parent?: string };
        Returns: Json;
      };
      public_catalog_franchises: {
        Args: { p_category?: string; p_limit?: number; p_query?: string };
        Returns: Json;
      };
      public_catalog_gallery: {
        Args: {
          p_cursor?: string;
          p_limit?: number;
          p_slug: string;
          p_version?: number;
        };
        Returns: Json;
      };
      public_catalog_model: { Args: { p_slug: string }; Returns: Json };
      public_catalog_model_json: {
        Args: {
          m: Omit<
            Database["public"]["Tables"]["public_catalog_models"]["Row"],
            Database["public"]["Tables"]["public_catalog_models"]["ComputedFields"]
          >;
        };
        Returns: Json;
      };
      public_catalog_normalize: { Args: { value: string }; Returns: string };
      public_catalog_page: {
        Args: {
          p_attribute_id?: string;
          p_category?: string;
          p_character_id?: string;
          p_cursor?: string;
          p_folder?: string;
          p_franchise?: string;
          p_global?: boolean;
          p_limit?: number;
          p_query?: string;
        };
        Returns: Json;
      };
      public_catalog_published_count: {
        Args: Record<PropertyKey, never>;
        Returns: number;
      };
      public_catalog_rebuild: {
        Args: Record<PropertyKey, never>;
        Returns: undefined;
      };
      public_catalog_recent: { Args: { p_limit?: number }; Returns: Json };
      public_catalog_sitemap_slugs: {
        Args: Record<PropertyKey, never>;
        Returns: {
          slug: string;
        }[];
      };
      purchase_character_with_coins: {
        Args: { p_character_id: string; p_user_id: string };
        Returns: {
          message: string;
          new_balance: number;
          success: boolean;
          transaction_id: string;
        }[];
      };
      purchase_collection_with_coins: {
        Args: { p_collection_id: string; p_user_id: string };
        Returns: {
          message: string;
          new_balance: number;
          success: boolean;
          transaction_id: string;
        }[];
      };
      record_email_notification_event: {
        Args: {
          p_conversation_id: string;
          p_error_message?: string;
          p_message_id: string;
          p_recipient_user_id: string;
          p_retry_count?: number;
          p_sent_at?: string;
          p_status: string;
        };
        Returns: string;
      };
      record_payment_file_upload: {
        Args: {
          p_file_name: string;
          p_file_path: string;
          p_file_size: number;
          p_file_type: string;
          p_payment_id: string;
          p_thumbnail_path?: string;
        };
        Returns: Json;
      };
      record_security_event: {
        Args: {
          p_details?: Json;
          p_endpoint?: string;
          p_event_type: string;
          p_ip_address?: string;
          p_severity: string;
          p_source: string;
          p_user_id?: string;
        };
        Returns: string;
      };
      refund_coin_purchase_for_current_user: {
        Args: { p_item_id: string; p_item_type: string; p_reason: string };
        Returns: Json;
      };
      reserve_capacity: {
        Args: { p_cycle_id: string; p_quantity: number };
        Returns: undefined;
      };
      resubmit_subscription_payment_voucher_for_current_user: {
        Args: { p_payment_voucher_path: string; p_subscription_id: string };
        Returns: Json;
      };
      should_send_notification: {
        Args: { notification_type: string; user_id: string };
        Returns: boolean;
      };
      submit_catalog_preorder_request: {
        Args: {
          p_finishing?: string;
          p_models: Json;
          p_notes?: string;
          p_postal_code?: string;
          p_scale?: string;
          p_whatsapp?: string;
        };
        Returns: string;
      };
      submit_catalog_preorder_voucher_for_current_user: {
        Args: {
          p_payment_type: string;
          p_payment_voucher_path: string;
          p_quote_id: string;
        };
        Returns: Json;
      };
      submit_catalog_quote_request: {
        Args: {
          p_finishing?: string;
          p_models: Json;
          p_notes?: string;
          p_postal_code?: string;
          p_scale?: string;
          p_whatsapp?: string;
        };
        Returns: string;
      };
      submit_tonart_extra_order_for_current_user: {
        Args: {
          p_checkout_request_id: string;
          p_coins_amount: number;
          p_offer_id: string;
          p_postal_code: string;
          p_whatsapp: string;
        };
        Returns: Json;
      };
      tonart_admin_commercial_offers_directory: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      tonart_admin_customer_coins_balance: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      tonart_admin_profile_detail: {
        Args: { p_user_id: string };
        Returns: Json;
      };
      tonart_admin_profiles_directory: {
        Args: { p_limit?: number; p_offset?: number; p_search?: string };
        Returns: Json;
      };
      tonart_admin_quotes_directory: {
        Args: {
          p_limit?: number;
          p_offset?: number;
          p_quote_id?: string;
          p_status?: string;
        };
        Returns: Json;
      };
      tonart_admin_workspace_overview: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      tonart_collector_agent_dashboard: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      tonart_collector_curate_occurrence: {
        Args: {
          p_character_name?: string;
          p_classification_status?: string;
          p_curated_folder?: string;
          p_duplicate_of?: string;
          p_duplicate_state?: string;
          p_file_name?: string;
          p_franchise?: string;
          p_id: string;
          p_note?: string;
          p_studio?: string;
        };
        Returns: Json;
      };
      tonart_collector_dashboard: {
        Args: Record<PropertyKey, never>;
        Returns: Json;
      };
      tonart_collector_gallery_page: {
        Args: {
          p_classification_status?: string;
          p_cursor_created_at?: string;
          p_cursor_id?: string;
          p_franchise?: string;
          p_limit?: number;
          p_search?: string;
          p_studio?: string;
        };
        Returns: {
          asset_id: string;
          character_name: string;
          classification_status: string;
          created_at: string;
          curated_folder: string;
          duplicate_of: string;
          duplicate_state: string;
          file_name: string;
          file_size: number;
          franchise: string;
          id: string;
          local_id: string;
          message_id: number;
          mime_type: string;
          post_title: string;
          preview_path: string;
          sha256: string;
          source_title: string;
          storage_path: string;
          studio: string;
        }[];
      };
      tonart_collector_gallery_taxonomy: {
        Args: { p_classification_status?: string; p_search?: string };
        Returns: Json;
      };
      tonart_collector_machine_gallery_taxonomy: {
        Args: { p_classification_status?: string; p_search?: string };
        Returns: Json;
      };
      tonart_collector_restore_page: {
        Args: {
          p_cursor_created_at?: string;
          p_cursor_id?: string;
          p_limit?: number;
        };
        Returns: {
          asset_cloud_id: string;
          asset_sha256: string;
          canonical_local_id: string;
          character_name: string;
          chat_title: string;
          classification_status: string;
          conversion_version: string;
          curated_folder: string;
          download_status: string;
          duplicate_of: string;
          duplicate_state: string;
          file_name: string;
          first_message_id: number;
          franchise: string;
          mime_type: string;
          occurrence_created_at: string;
          occurrence_id: string;
          occurrence_local_id: string;
          original_mime: string;
          original_name: string;
          original_size: number;
          peer_id: string;
          peer_ref: string;
          post_cloud_id: string;
          post_created_at: string;
          post_folder_path: string;
          post_key: string;
          post_local_id: string;
          post_title: string;
          source_active: boolean;
          source_cloud_id: string;
          source_created_at: string;
          source_folder_name: string;
          source_link: string;
          source_local_id: string;
          source_mime_type: string;
          source_sha256: string;
          source_size: number;
          source_type: string;
          storage_path: string;
          storage_status: string;
          studio: string;
          telegram_message_id: number;
          topic_id: string;
          topic_title: string;
          webp_path: string;
          webp_sha256: string;
        }[];
      };
      tonart_public_commercial_offers_for_model: {
        Args: { p_catalog_model_slug: string };
        Returns: {
          catalog_model_slug: string;
          coins_eligible: boolean;
          contents_description: string;
          delivery_terms: string;
          finishing: string;
          id: string;
          is_active: boolean;
          item_price_brl: number;
          scale: string;
          shipping_amount_brl: number;
          shipping_mode: string;
          subscriber_discount_basis_points: number;
          subscriber_discount_eligible: boolean;
          updated_at: string;
        }[];
      };
      update_customer_notification_preferences: {
        Args: { p_preferences: Json };
        Returns: Json;
      };
      update_email_delivery_log: {
        Args: { p_log_id: string; p_updates: Json };
        Returns: string;
      };
      upsert_email_notification_preferences: {
        Args: { p_preferences?: Json; p_user_id: string };
        Returns: {
          created_at: string;
          id: string;
          payment_emails: boolean;
          reminder_emails: boolean;
          revelation_emails: boolean;
          shipping_emails: boolean;
          updated_at: string;
          user_id: string;
          welcome_emails: boolean;
        };
        SetofOptions: {
          from: "*";
          to: "notification_preferences";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      validate_customer_notification_preferences: {
        Args: { p_preferences: Json };
        Returns: Json;
      };
      validate_email_notification_preferences: {
        Args: { p_preferences: Json };
        Returns: Json;
      };
      validate_payment_file_path: {
        Args: {
          p_field: string;
          p_path: string;
          p_payment_id: string;
          p_required?: boolean;
        };
        Returns: string;
      };
    };
    Enums: {
      collection_status: "draft" | "active" | "inactive" | "archived";
      cycle_status:
        | "sales"
        | "production"
        | "shipping"
        | "completed"
        | "cancelled"
        | "active"
        | "open";
      payment_status:
        | "pending"
        | "paid"
        | "failed"
        | "refunded"
        | "under_review"
        | "requires_info"
        | "approved"
        | "rejected"
        | "deposit_paid"
        | "fully_paid";
      purchase_status:
        | "pending"
        | "confirmed"
        | "in_production"
        | "shipped"
        | "delivered"
        | "cancelled"
        | "deposit_paid"
        | "awaiting_balance"
        | "balance_paid"
        | "awaiting_deposit"
        | "completed"
        | "scheduled"
        | "pending_choice"
        | "revealed"
        | "pending_production"
        | "processing"
        | "in_transit";
      subscription_status:
        | "active"
        | "cancelled"
        | "suspended"
        | "expired"
        | "pending_payment";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<
  keyof Database,
  "public"
>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      collection_status: ["draft", "active", "inactive", "archived"],
      cycle_status: [
        "sales",
        "production",
        "shipping",
        "completed",
        "cancelled",
        "active",
        "open",
      ],
      payment_status: [
        "pending",
        "paid",
        "failed",
        "refunded",
        "under_review",
        "requires_info",
        "approved",
        "rejected",
        "deposit_paid",
        "fully_paid",
      ],
      purchase_status: [
        "pending",
        "confirmed",
        "in_production",
        "shipped",
        "delivered",
        "cancelled",
        "deposit_paid",
        "awaiting_balance",
        "balance_paid",
        "awaiting_deposit",
        "completed",
        "scheduled",
        "pending_choice",
        "revealed",
        "pending_production",
        "processing",
        "in_transit",
      ],
      subscription_status: [
        "active",
        "cancelled",
        "suspended",
        "expired",
        "pending_payment",
      ],
    },
  },
} as const;
