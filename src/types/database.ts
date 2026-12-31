// Generated from the live schema by `npm run db:types` (supabase gen types). Do not edit by hand: change a
// migration, apply it, and regenerate. Row aliases the code uses live in rows.ts. The script marks the stored
// generated public_id columns as non-null, which gen types can't know.


export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "accounts": {
                  Row: {
                    "created_at": string,"disabled": boolean,"email": string,"email_confirmed_at": string | null,"id": string,"meta": NonNullable<Json>,"password_hash": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"disabled"?: boolean,"email": string,"email_confirmed_at"?: string | null,"id"?: string,"meta"?: NonNullable<Json>,"password_hash": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"disabled"?: boolean,"email"?: string,"email_confirmed_at"?: string | null,"id"?: string,"meta"?: NonNullable<Json>,"password_hash"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ad_daily": {
                  Row: {
                    "ad_id": string,"clicks": number,"day": string,"views": number
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_id": string,"clicks"?: number,"day": string,"views"?: number
                  }
                  Update: {
                    "ad_id"?: string,"clicks"?: number,"day"?: string,"views"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "ad_daily_ad_id_fkey"
      columns: ["ad_id"]
isOneToOne: false
      referencedRelation: "ads"
      referencedColumns: ["id"]
    }
                  ]
                },"ads": {
                  Row: {
                    "active": boolean,"alt": string,"created_at": string,"ends_on": string | null,"id": string,"image_key": string,"lang": string,"link": string,"name": string,"place": string,"starts_on": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"alt"?: string,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"image_key": string,"lang"?: string,"link": string,"name": string,"place": string,"starts_on"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"alt"?: string,"created_at"?: string,"ends_on"?: string | null,"id"?: string,"image_key"?: string,"lang"?: string,"link"?: string,"name"?: string,"place"?: string,"starts_on"?: string | null,"updated_at"?: string
                  }
                  Relationships: []
                },"ai_chunks": {
                  Row: {
                    "embedding": unknown,"hash": string,"id": number,"kind": string,"part": number,"ref": string,"span_from": number,"span_to": number,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "embedding": unknown,"hash": string,"id"?: number,"kind": string,"part"?: number,"ref": string,"span_from"?: number,"span_to"?: number,"title"?: string,"updated_at"?: string
                  }
                  Update: {
                    "embedding"?: unknown,"hash"?: string,"id"?: number,"kind"?: string,"part"?: number,"ref"?: string,"span_from"?: number,"span_to"?: number,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ai_usage": {
                  Row: {
                    "at": string,"error": string | null,"id": string,"input_tokens": number,"member_id": string | null,"model": string | null,"ms": number,"ok": boolean,"output_tokens": number,"purpose": string,"question_id": string | null,"total_tokens": number,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"error"?: string | null,"id"?: string,"input_tokens"?: number,"member_id"?: string | null,"model"?: string | null,"ms"?: number,"ok": boolean,"output_tokens"?: number,"purpose": string,"question_id"?: string | null,"total_tokens"?: number,"user_id"?: string | null
                  }
                  Update: {
                    "at"?: string,"error"?: string | null,"id"?: string,"input_tokens"?: number,"member_id"?: string | null,"model"?: string | null,"ms"?: number,"ok"?: boolean,"output_tokens"?: number,"purpose"?: string,"question_id"?: string | null,"total_tokens"?: number,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ai_usage_member_id_fkey"
      columns: ["member_id"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ai_usage_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"announcement_deliveries": {
                  Row: {
                    "announcement_id": string,"channel": Database["public"]['Enums']["announcement_channel"],"delivered_at": string,"opened_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement_id": string,"channel": Database["public"]['Enums']["announcement_channel"],"delivered_at"?: string,"opened_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "announcement_id"?: string,"channel"?: Database["public"]['Enums']["announcement_channel"],"delivered_at"?: string,"opened_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcement_deliveries_announcement_id_fkey"
      columns: ["announcement_id"]
isOneToOne: false
      referencedRelation: "announcements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcement_deliveries_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"announcements": {
                  Row: {
                    "at": string,"banner_ended": boolean,"banner_until": string | null,"body": string,"body_bn": string,"channels": (Database["public"]['Enums']["announcement_channel"])[],"created_at": string,"created_by": string | null,"delivery": Json | null,"id": string,"link": string | null,"number": number,"plan_ids": (string)[],"public_id": string,"sending_started_at": string | null,"sent_at": string | null,"status": Database["public"]['Enums']["announcement_status"],"title": string,"title_bn": string,"topic": Database["public"]['Enums']["notification_topic"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"banner_ended"?: boolean,"banner_until"?: string | null,"body": string,"body_bn": string,"channels"?: (Database["public"]['Enums']["announcement_channel"])[],"created_at"?: string,"created_by"?: string | null,"delivery"?: Json | null,"id"?: string,"link"?: string | null,"number"?: never,"plan_ids"?: (string)[],"public_id"?: never,"sending_started_at"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["announcement_status"],"title": string,"title_bn": string,"topic": Database["public"]['Enums']["notification_topic"],"updated_at"?: string
                  }
                  Update: {
                    "at"?: string,"banner_ended"?: boolean,"banner_until"?: string | null,"body"?: string,"body_bn"?: string,"channels"?: (Database["public"]['Enums']["announcement_channel"])[],"created_at"?: string,"created_by"?: string | null,"delivery"?: Json | null,"id"?: string,"link"?: string | null,"number"?: never,"plan_ids"?: (string)[],"public_id"?: never,"sending_started_at"?: string | null,"sent_at"?: string | null,"status"?: Database["public"]['Enums']["announcement_status"],"title"?: string,"title_bn"?: string,"topic"?: Database["public"]['Enums']["notification_topic"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    }
                  ]
                },"assistant_questions": {
                  Row: {
                    "answer": Json | null,"conversation_id": string,"created_at": string,"deleted_at": string | null,"flagged": boolean,"id": string,"lang": Database["public"]['Enums']["lang"],"org_id": string | null,"question": string,"saved": boolean,"scope": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "answer"?: Json | null,"conversation_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"flagged"?: boolean,"id"?: string,"lang"?: Database["public"]['Enums']["lang"],"org_id"?: string | null,"question": string,"saved"?: boolean,"scope"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "answer"?: Json | null,"conversation_id"?: string,"created_at"?: string,"deleted_at"?: string | null,"flagged"?: boolean,"id"?: string,"lang"?: Database["public"]['Enums']["lang"],"org_id"?: string | null,"question"?: string,"saved"?: boolean,"scope"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "assistant_questions_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assistant_questions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_logs": {
                  Row: {
                    "action": string,"actor_id": string | null,"at": string,"changes": NonNullable<Json>,"id": string,"ip": unknown,"sensitive": boolean,"target_id": string,"target_label": NonNullable<Json>,"target_type": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"at"?: string,"changes"?: NonNullable<Json>,"id"?: string,"ip"?: unknown,"sensitive"?: boolean,"target_id": string,"target_label"?: NonNullable<Json>,"target_type": string,"user_agent"?: string | null
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"at"?: string,"changes"?: NonNullable<Json>,"id"?: string,"ip"?: unknown,"sensitive"?: boolean,"target_id"?: string,"target_label"?: NonNullable<Json>,"target_type"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_logs_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    }
                  ]
                },"catalogue_reads": {
                  Row: {
                    "id": number,"kind": string,"n": string | null,"read_at": string,"slug": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: never,"kind": string,"n"?: string | null,"read_at"?: string,"slug": string,"user_id"?: string | null
                  }
                  Update: {
                    "id"?: never,"kind"?: string,"n"?: string | null,"read_at"?: string,"slug"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "catalogue_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"catalogue_revisions": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"id": string,"kind": string,"law_slug": string | null,"n": string | null,"target_slug": string,"target_type": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"id"?: string,"kind": string,"law_slug"?: string | null,"n"?: string | null,"target_slug": string,"target_type": string
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"id"?: string,"kind"?: string,"law_slug"?: string | null,"n"?: string | null,"target_slug"?: string,"target_type"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "catalogue_revisions_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    }
                  ]
                },"collection_items": {
                  Row: {
                    "added_at": string,"collection_id": string,"item_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"collection_id": string,"item_key": string
                  }
                  Update: {
                    "added_at"?: string,"collection_id"?: string,"item_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collection_items_collection_id_fkey"
      columns: ["collection_id"]
isOneToOne: false
      referencedRelation: "collections"
      referencedColumns: ["id"]
    }
                  ]
                },"collections": {
                  Row: {
                    "color": string,"created_at": string,"description": string,"icon": string,"id": string,"name": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "color"?: string,"created_at"?: string,"description"?: string,"icon"?: string,"id"?: string,"name": string,"user_id": string
                  }
                  Update: {
                    "color"?: string,"created_at"?: string,"description"?: string,"icon"?: string,"id"?: string,"name"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "collections_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"contact_messages": {
                  Row: {
                    "created_at": string,"email": string,"id": string,"ip": string | null,"lang": Database["public"]['Enums']["lang"],"message": string,"name": string,"number": number,"phone": string,"public_id": string,"read_at": string | null,"replied_at": string | null,"replied_by": string | null,"reply": string | null,"status": Database["public"]['Enums']["contact_status"],"subject": string,"topic": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"id"?: string,"ip"?: string | null,"lang"?: Database["public"]['Enums']["lang"],"message": string,"name": string,"number"?: never,"phone"?: string,"public_id"?: never,"read_at"?: string | null,"replied_at"?: string | null,"replied_by"?: string | null,"reply"?: string | null,"status"?: Database["public"]['Enums']["contact_status"],"subject"?: string,"topic"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"id"?: string,"ip"?: string | null,"lang"?: Database["public"]['Enums']["lang"],"message"?: string,"name"?: string,"number"?: never,"phone"?: string,"public_id"?: never,"read_at"?: string | null,"replied_at"?: string | null,"replied_by"?: string | null,"reply"?: string | null,"status"?: Database["public"]['Enums']["contact_status"],"subject"?: string,"topic"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contact_messages_replied_by_fkey"
      columns: ["replied_by"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "contact_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"email_otps": {
                  Row: {
                    "attempts": number,"code_hash": string,"consumed_at": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"purpose": Database["public"]['Enums']["otp_purpose"]
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"code_hash": string,"consumed_at"?: string | null,"created_at"?: string,"email": string,"expires_at": string,"id"?: string,"purpose": Database["public"]['Enums']["otp_purpose"]
                  }
                  Update: {
                    "attempts"?: number,"code_hash"?: string,"consumed_at"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"purpose"?: Database["public"]['Enums']["otp_purpose"]
                  }
                  Relationships: [
                    
                  ]
                },"faqs": {
                  Row: {
                    "answer": string,"answer_bn": string,"created_at": string,"id": string,"place": string,"question": string,"question_bn": string,"sort_order": number,"status": Database["public"]['Enums']["content_status"],"topic": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer": string,"answer_bn": string,"created_at"?: string,"id"?: string,"place": string,"question": string,"question_bn": string,"sort_order"?: number,"status"?: Database["public"]['Enums']["content_status"],"topic"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "answer"?: string,"answer_bn"?: string,"created_at"?: string,"id"?: string,"place"?: string,"question"?: string,"question_bn"?: string,"sort_order"?: number,"status"?: Database["public"]['Enums']["content_status"],"topic"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"feature_flag_events": {
                  Row: {
                    "actor_id": string | null,"change": NonNullable<Json>,"created_at": string,"flag_id": string,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"change": NonNullable<Json>,"created_at"?: string,"flag_id": string,"id"?: string
                  }
                  Update: {
                    "actor_id"?: string | null,"change"?: NonNullable<Json>,"created_at"?: string,"flag_id"?: string,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "feature_flag_events_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "feature_flag_events_flag_id_fkey"
      columns: ["flag_id"]
isOneToOne: false
      referencedRelation: "feature_flags"
      referencedColumns: ["id"]
    }
                  ]
                },"feature_flags": {
                  Row: {
                    "access": NonNullable<Json>,"allowance": Json | null,"enabled": boolean,"group": string,"id": string,"pages": (string)[],"per": string | null,"reader_today": string,"rollout": number | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "access"?: NonNullable<Json>,"allowance"?: Json | null,"enabled"?: boolean,"group": string,"id": string,"pages"?: (string)[],"per"?: string | null,"reader_today"?: string,"rollout"?: number | null,"updated_at"?: string
                  }
                  Update: {
                    "access"?: NonNullable<Json>,"allowance"?: Json | null,"enabled"?: boolean,"group"?: string,"id"?: string,"pages"?: (string)[],"per"?: string | null,"reader_today"?: string,"rollout"?: number | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"health_runs": {
                  Row: {
                    "at": string,"checks": NonNullable<Json>,"id": string,"overall": string,"source": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"checks": NonNullable<Json>,"id"?: string,"overall": string,"source"?: string
                  }
                  Update: {
                    "at"?: string,"checks"?: NonNullable<Json>,"id"?: string,"overall"?: string,"source"?: string
                  }
                  Relationships: [
                    
                  ]
                },"help_article_reads": {
                  Row: {
                    "article_slug": string,"id": string,"read_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "article_slug": string,"id"?: string,"read_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "article_slug"?: string,"id"?: string,"read_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "help_article_reads_article_slug_fkey"
      columns: ["article_slug"]
isOneToOne: false
      referencedRelation: "help_articles"
      referencedColumns: ["slug"]
    },{
      foreignKeyName: "help_article_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"help_article_votes": {
                  Row: {
                    "article_slug": string,"created_at": string,"helpful": boolean,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "article_slug": string,"created_at"?: string,"helpful": boolean,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "article_slug"?: string,"created_at"?: string,"helpful"?: boolean,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "help_article_votes_article_slug_fkey"
      columns: ["article_slug"]
isOneToOne: false
      referencedRelation: "help_articles"
      referencedColumns: ["slug"]
    },{
      foreignKeyName: "help_article_votes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"guides": {
                  Row: {
                    "author_id": string | null,"body": string,"body_bn": string,"category": string,"checked_on": string | null,"cover_url": string | null,"created_at": string,"id": string,"number": number,"public_id": string,"published_at": string | null,"reviewer_name": string,"reviewer_name_bn": string,"reviewer_title": string,"reviewer_title_bn": string,"slug": string,"sort_order": number,"status": Database["public"]['Enums']["content_status"],"summary": string,"summary_bn": string,"title": string,"title_bn": string,"updated_at": string,"views": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body"?: string,"body_bn"?: string,"category"?: string,"checked_on"?: string | null,"cover_url"?: string | null,"created_at"?: string,"id"?: string,"number"?: never,"public_id"?: never,"published_at"?: string | null,"reviewer_name"?: string,"reviewer_name_bn"?: string,"reviewer_title"?: string,"reviewer_title_bn"?: string,"slug": string,"sort_order"?: number,"status"?: Database["public"]['Enums']["content_status"],"summary"?: string,"summary_bn"?: string,"title": string,"title_bn"?: string,"updated_at"?: string,"views"?: number
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"body_bn"?: string,"category"?: string,"checked_on"?: string | null,"cover_url"?: string | null,"created_at"?: string,"id"?: string,"number"?: never,"public_id"?: never,"published_at"?: string | null,"reviewer_name"?: string,"reviewer_name_bn"?: string,"reviewer_title"?: string,"reviewer_title_bn"?: string,"slug"?: string,"sort_order"?: number,"status"?: Database["public"]['Enums']["content_status"],"summary"?: string,"summary_bn"?: string,"title"?: string,"title_bn"?: string,"updated_at"?: string,"views"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "guides_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    }
                  ]
                },"help_articles": {
                  Row: {
                    "created_at": string,"helpful_no": number,"helpful_yes": number,"icon": string,"reads": number,"slug": string,"sort_order": number,"status": Database["public"]['Enums']["content_status"],"steps": NonNullable<Json>,"summary": string,"summary_bn": string,"title": string,"title_bn": string,"try_href": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"helpful_no"?: number,"helpful_yes"?: number,"icon"?: string,"reads"?: number,"slug": string,"sort_order"?: number,"status"?: Database["public"]['Enums']["content_status"],"steps"?: NonNullable<Json>,"summary"?: string,"summary_bn"?: string,"title": string,"title_bn": string,"try_href"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"helpful_no"?: number,"helpful_yes"?: number,"icon"?: string,"reads"?: number,"slug"?: string,"sort_order"?: number,"status"?: Database["public"]['Enums']["content_status"],"steps"?: NonNullable<Json>,"summary"?: string,"summary_bn"?: string,"title"?: string,"title_bn"?: string,"try_href"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"intl_cases": {
                  Row: {
                    "body": string,"body_bn": string,"case_ref": string,"checked_at": string | null,"court": string,"created_at": string,"has_text": boolean | null,"http_status": number | null,"id": string,"kind": string,"link_status": string,"name": string,"name_bn": string,"notes": string,"notes_bn": string,"number": number,"public_id": string,"published": boolean,"sort": number,"source_url": string,"updated_at": string,"url": string,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"body_bn"?: string,"case_ref"?: string,"checked_at"?: string | null,"court": string,"created_at"?: string,"has_text"?: never,"http_status"?: number | null,"id"?: string,"kind": string,"link_status"?: string,"name": string,"name_bn"?: string,"notes"?: string,"notes_bn"?: string,"number"?: never,"public_id"?: never,"published"?: boolean,"sort"?: number,"source_url"?: string,"updated_at"?: string,"url"?: string,"year"?: number | null
                  }
                  Update: {
                    "body"?: string,"body_bn"?: string,"case_ref"?: string,"checked_at"?: string | null,"court"?: string,"created_at"?: string,"has_text"?: never,"http_status"?: number | null,"id"?: string,"kind"?: string,"link_status"?: string,"name"?: string,"name_bn"?: string,"notes"?: string,"notes_bn"?: string,"number"?: never,"public_id"?: never,"published"?: boolean,"sort"?: number,"source_url"?: string,"updated_at"?: string,"url"?: string,"year"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"intl_instruments": {
                  Row: {
                    "body": string,"body_bn": string,"category": string,"checked_at": string | null,"created_at": string,"has_text": boolean | null,"http_status": number | null,"id": string,"link_status": string,"name": string,"name_bn": string,"notes": string,"notes_bn": string,"number": number,"public_id": string,"published": boolean,"publisher": string,"sort": number,"source_url": string,"updated_at": string,"url": string,"year": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"body_bn"?: string,"category": string,"checked_at"?: string | null,"created_at"?: string,"has_text"?: never,"http_status"?: number | null,"id"?: string,"link_status"?: string,"name": string,"name_bn"?: string,"notes"?: string,"notes_bn"?: string,"number"?: never,"public_id"?: never,"published"?: boolean,"publisher"?: string,"sort"?: number,"source_url"?: string,"updated_at"?: string,"url"?: string,"year"?: number | null
                  }
                  Update: {
                    "body"?: string,"body_bn"?: string,"category"?: string,"checked_at"?: string | null,"created_at"?: string,"has_text"?: never,"http_status"?: number | null,"id"?: string,"link_status"?: string,"name"?: string,"name_bn"?: string,"notes"?: string,"notes_bn"?: string,"number"?: never,"public_id"?: never,"published"?: boolean,"publisher"?: string,"sort"?: number,"source_url"?: string,"updated_at"?: string,"url"?: string,"year"?: number | null
                  }
                  Relationships: [
                    
                  ]
                },"judgment_laws": {
                  Row: {
                    "id": string,"judgment_slug": string,"kind": string,"law_slug": string,"n": string,"rule": number | null,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"judgment_slug": string,"kind"?: string,"law_slug": string,"n": string,"rule"?: number | null,"sort_order"?: number
                  }
                  Update: {
                    "id"?: string,"judgment_slug"?: string,"kind"?: string,"law_slug"?: string,"n"?: string,"rule"?: number | null,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "judgment_laws_judgment_slug_fkey"
      columns: ["judgment_slug"]
isOneToOne: false
      referencedRelation: "judgments"
      referencedColumns: ["slug"]
    },{
      foreignKeyName: "judgment_laws_law_slug_fkey"
      columns: ["law_slug"]
isOneToOne: false
      referencedRelation: "laws"
      referencedColumns: ["slug"]
    }
                  ]
                },"judgments": {
                  Row: {
                    "advocates": NonNullable<Json>,"author": string | null,"case_no": string,"citation": string,"citations_referred": (string)[],"court": string,"created_at": string,"date_known": boolean,"decided_on": string | null,"excerpt": string | null,"hearing": string | null,"judges": (string)[],"keywords": (string)[],"language": Database["public"]['Enums']["lang"],"laws_manual": NonNullable<Json>,"origin": string | null,"paragraph_count": number,"paragraphs": NonNullable<Json>,"paragraphs_tr": Json | null,"parties": Json | null,"petition": boolean,"published": boolean,"related_manual": NonNullable<Json>,"related_slugs": (string)[],"review_notes": (string)[],"search": unknown,"slug": string,"source": Json | null,"title": string,"title_tr": string | null,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "advocates"?: NonNullable<Json>,"author"?: string | null,"case_no"?: string,"citation": string,"citations_referred"?: (string)[],"court": string,"created_at"?: string,"date_known"?: boolean,"decided_on"?: string | null,"excerpt"?: string | null,"hearing"?: string | null,"judges"?: (string)[],"keywords"?: (string)[],"language"?: Database["public"]['Enums']["lang"],"laws_manual"?: NonNullable<Json>,"origin"?: string | null,"paragraph_count"?: number,"paragraphs"?: NonNullable<Json>,"paragraphs_tr"?: Json | null,"parties"?: Json | null,"petition"?: boolean,"published"?: boolean,"related_manual"?: NonNullable<Json>,"related_slugs"?: (string)[],"review_notes"?: (string)[],"search"?: never,"slug": string,"source"?: Json | null,"title": string,"title_tr"?: string | null,"type"?: string,"updated_at"?: string
                  }
                  Update: {
                    "advocates"?: NonNullable<Json>,"author"?: string | null,"case_no"?: string,"citation"?: string,"citations_referred"?: (string)[],"court"?: string,"created_at"?: string,"date_known"?: boolean,"decided_on"?: string | null,"excerpt"?: string | null,"hearing"?: string | null,"judges"?: (string)[],"keywords"?: (string)[],"language"?: Database["public"]['Enums']["lang"],"laws_manual"?: NonNullable<Json>,"origin"?: string | null,"paragraph_count"?: number,"paragraphs"?: NonNullable<Json>,"paragraphs_tr"?: Json | null,"parties"?: Json | null,"petition"?: boolean,"published"?: boolean,"related_manual"?: NonNullable<Json>,"related_slugs"?: (string)[],"review_notes"?: (string)[],"search"?: never,"slug"?: string,"source"?: Json | null,"title"?: string,"title_tr"?: string | null,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"law_orders": {
                  Row: {
                    "id": string,"law_slug": string,"n": string,"roman": string,"sort_order": number,"title": string,"title_tr": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"law_slug": string,"n": string,"roman": string,"sort_order": number,"title": string,"title_tr"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "id"?: string,"law_slug"?: string,"n"?: string,"roman"?: string,"sort_order"?: number,"title"?: string,"title_tr"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "law_orders_law_slug_fkey"
      columns: ["law_slug"]
isOneToOne: false
      referencedRelation: "laws"
      referencedColumns: ["slug"]
    }
                  ]
                },"law_parts": {
                  Row: {
                    "banner": string | null,"id": string,"law_slug": string,"part_id": string,"range": string,"sort_order": number,"sub": string | null,"title": string,"title_tr": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "banner"?: string | null,"id"?: string,"law_slug": string,"part_id": string,"range"?: string,"sort_order": number,"sub"?: string | null,"title": string,"title_tr"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "banner"?: string | null,"id"?: string,"law_slug"?: string,"part_id"?: string,"range"?: string,"sort_order"?: number,"sub"?: string | null,"title"?: string,"title_tr"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "law_parts_law_slug_fkey"
      columns: ["law_slug"]
isOneToOne: false
      referencedRelation: "laws"
      referencedColumns: ["slug"]
    }
                  ]
                },"law_rules": {
                  Row: {
                    "body": NonNullable<Json>,"id": string,"law_slug": string,"n": string,"order_id": string,"search": unknown,"sort_order": number,"title": string,"translation": Json | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: NonNullable<Json>,"id"?: string,"law_slug": string,"n": string,"order_id": string,"search"?: never,"sort_order": number,"title": string,"translation"?: Json | null,"updated_at"?: string
                  }
                  Update: {
                    "body"?: NonNullable<Json>,"id"?: string,"law_slug"?: string,"n"?: string,"order_id"?: string,"search"?: never,"sort_order"?: number,"title"?: string,"translation"?: Json | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "law_rules_law_slug_fkey"
      columns: ["law_slug"]
isOneToOne: false
      referencedRelation: "laws"
      referencedColumns: ["slug"]
    },{
      foreignKeyName: "law_rules_order_id_fkey"
      columns: ["order_id"]
isOneToOne: false
      referencedRelation: "law_orders"
      referencedColumns: ["id"]
    }
                  ]
                },"law_slug_redirects": {
                  Row: {
                    "created_at": string,"new_slug": string,"old_slug": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"new_slug": string,"old_slug": string
                  }
                  Update: {
                    "created_at"?: string,"new_slug"?: string,"old_slug"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "law_slug_redirects_new_slug_fkey"
      columns: ["new_slug"]
isOneToOne: false
      referencedRelation: "laws"
      referencedColumns: ["slug"]
    }
                  ]
                },"law_section_related_cases": {
                  Row: {
                    "case_slug": string | null,"citation": string,"created_at": string,"id": string,"law_slug": string,"n": string,"sort_order": number,"title": string,"url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "case_slug"?: string | null,"citation"?: string,"created_at"?: string,"id"?: string,"law_slug": string,"n": string,"sort_order"?: number,"title": string,"url"?: string | null
                  }
                  Update: {
                    "case_slug"?: string | null,"citation"?: string,"created_at"?: string,"id"?: string,"law_slug"?: string,"n"?: string,"sort_order"?: number,"title"?: string,"url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "law_section_related_cases_case_slug_fkey"
      columns: ["case_slug"]
isOneToOne: false
      referencedRelation: "judgments"
      referencedColumns: ["slug"]
    },{
      foreignKeyName: "law_section_related_cases_law_slug_fkey"
      columns: ["law_slug"]
isOneToOne: false
      referencedRelation: "laws"
      referencedColumns: ["slug"]
    }
                  ]
                },"law_sections": {
                  Row: {
                    "amendments": NonNullable<Json>,"body": NonNullable<Json>,"explanation": string | null,"id": string,"law_slug": string,"n": string,"notes": NonNullable<Json>,"part_id": string | null,"related": (string)[],"search": unknown,"sort_order": number,"title": string,"title_tr": string | null,"translation": Json | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amendments"?: NonNullable<Json>,"body"?: NonNullable<Json>,"explanation"?: string | null,"id"?: string,"law_slug": string,"n": string,"notes"?: NonNullable<Json>,"part_id"?: string | null,"related"?: (string)[],"search"?: never,"sort_order": number,"title": string,"title_tr"?: string | null,"translation"?: Json | null,"updated_at"?: string
                  }
                  Update: {
                    "amendments"?: NonNullable<Json>,"body"?: NonNullable<Json>,"explanation"?: string | null,"id"?: string,"law_slug"?: string,"n"?: string,"notes"?: NonNullable<Json>,"part_id"?: string | null,"related"?: (string)[],"search"?: never,"sort_order"?: number,"title"?: string,"title_tr"?: string | null,"translation"?: Json | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "law_sections_law_slug_fkey"
      columns: ["law_slug"]
isOneToOne: false
      referencedRelation: "laws"
      referencedColumns: ["slug"]
    },{
      foreignKeyName: "law_sections_part_id_fkey"
      columns: ["part_id"]
isOneToOne: false
      referencedRelation: "law_parts"
      referencedColumns: ["id"]
    }
                  ]
                },"laws": {
                  Row: {
                    "act_no": string,"act_no_bn": string | null,"bdlaws_id": number | null,"created_at": string,"curated": boolean,"description": string,"description_bn": string | null,"enacted_on": string,"language": Database["public"]['Enums']["lang"],"long_title": string,"preamble": string,"published": boolean,"search": unknown,"section_count": number,"sections_total": number,"sections_translated": number,"short_name": string | null,"short_name_bn": string | null,"slug": string,"sort_title": string | null,"status": string,"subject": string,"title": string,"title_bn": string | null,"translation_state": string,"type": string,"unit": string,"updated_at": string,"views": number,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "act_no"?: string,"act_no_bn"?: string | null,"bdlaws_id"?: number | null,"created_at"?: string,"curated"?: boolean,"description"?: string,"description_bn"?: string | null,"enacted_on"?: string,"language"?: Database["public"]['Enums']["lang"],"long_title"?: string,"preamble"?: string,"published"?: boolean,"search"?: never,"section_count"?: number,"sections_total"?: number,"sections_translated"?: number,"short_name"?: string | null,"short_name_bn"?: string | null,"slug": string,"sort_title"?: never,"status"?: string,"subject"?: string,"title": string,"title_bn"?: string | null,"translation_state"?: string,"type": string,"unit"?: string,"updated_at"?: string,"views"?: number,"year": number
                  }
                  Update: {
                    "act_no"?: string,"act_no_bn"?: string | null,"bdlaws_id"?: number | null,"created_at"?: string,"curated"?: boolean,"description"?: string,"description_bn"?: string | null,"enacted_on"?: string,"language"?: Database["public"]['Enums']["lang"],"long_title"?: string,"preamble"?: string,"published"?: boolean,"search"?: never,"section_count"?: number,"sections_total"?: number,"sections_translated"?: number,"short_name"?: string | null,"short_name_bn"?: string | null,"slug"?: string,"sort_title"?: never,"status"?: string,"subject"?: string,"title"?: string,"title_bn"?: string | null,"translation_state"?: string,"type"?: string,"unit"?: string,"updated_at"?: string,"views"?: number,"year"?: number
                  }
                  Relationships: [
                    
                  ]
                },"news_posts": {
                  Row: {
                    "author_id": string | null,"body": string,"body_bn": string,"category": string,"cover_url": string | null,"created_at": string,"id": string,"number": number,"pinned": boolean,"public_id": string,"published_at": string | null,"slug": string,"source_name": string | null,"source_url": string | null,"status": Database["public"]['Enums']["content_status"],"summary": string,"summary_bn": string,"title": string,"title_bn": string,"updated_at": string,"views": number
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body"?: string,"body_bn"?: string,"category"?: string,"cover_url"?: string | null,"created_at"?: string,"id"?: string,"number"?: never,"pinned"?: boolean,"public_id"?: never,"published_at"?: string | null,"slug": string,"source_name"?: string | null,"source_url"?: string | null,"status"?: Database["public"]['Enums']["content_status"],"summary"?: string,"summary_bn"?: string,"title": string,"title_bn"?: string,"updated_at"?: string,"views"?: number
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: string,"body_bn"?: string,"category"?: string,"cover_url"?: string | null,"created_at"?: string,"id"?: string,"number"?: never,"pinned"?: boolean,"public_id"?: never,"published_at"?: string | null,"slug"?: string,"source_name"?: string | null,"source_url"?: string | null,"status"?: Database["public"]['Enums']["content_status"],"summary"?: string,"summary_bn"?: string,"title"?: string,"title_bn"?: string,"updated_at"?: string,"views"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "news_posts_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    }
                  ]
                },"org_invoices": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"id": string,"method": string,"org_id": string,"paid_at": string,"period": string,"reference": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"method"?: string,"org_id": string,"paid_at"?: string,"period": string,"reference"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"method"?: string,"org_id"?: string,"paid_at"?: string,"period"?: string,"reference"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "org_invoices_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"organizations": {
                  Row: {
                    "active_until": string,"billing_cycle": string,"contact_user_id": string | null,"created_at": string,"id": string,"ip_ranges": (unknown)[],"monthly_pdfs": number,"monthly_questions": number,"name": string,"name_bn": string,"notes": string,"number": number,"price": number,"public_id": string,"reminded_1d_at": string | null,"reminded_at": string | null,"status": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active_until": string,"billing_cycle"?: string,"contact_user_id"?: string | null,"created_at"?: string,"id"?: string,"ip_ranges"?: (unknown)[],"monthly_pdfs"?: number,"monthly_questions"?: number,"name": string,"name_bn"?: string,"notes"?: string,"number"?: number,"price"?: number,"public_id"?: never,"reminded_1d_at"?: string | null,"reminded_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Update: {
                    "active_until"?: string,"billing_cycle"?: string,"contact_user_id"?: string | null,"created_at"?: string,"id"?: string,"ip_ranges"?: (unknown)[],"monthly_pdfs"?: number,"monthly_questions"?: number,"name"?: string,"name_bn"?: string,"notes"?: string,"number"?: number,"price"?: number,"public_id"?: never,"reminded_1d_at"?: string | null,"reminded_at"?: string | null,"status"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "organizations_contact_user_id_fkey"
      columns: ["contact_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_quotes": {
                  Row: {
                    "amount": number,"bill_to_address": string,"bill_to_name": string,"created_at": string,"created_by": string | null,"credit": number,"credit_plan": string | null,"credit_until": string | null,"cycle": Database["public"]['Enums']["billing_cycle"],"id": string,"months": number,"note": string,"number": number,"payment_id": string | null,"plan_id": string,"public_id": string,"seats": number | null,"status": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"bill_to_address"?: string,"bill_to_name": string,"created_at"?: string,"created_by"?: string | null,"credit"?: number,"credit_plan"?: string | null,"credit_until"?: string | null,"cycle": Database["public"]['Enums']["billing_cycle"],"id"?: string,"months"?: number,"note"?: string,"number"?: never,"payment_id"?: string | null,"plan_id": string,"public_id"?: never,"seats"?: number | null,"status"?: string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"bill_to_address"?: string,"bill_to_name"?: string,"created_at"?: string,"created_by"?: string | null,"credit"?: number,"credit_plan"?: string | null,"credit_until"?: string | null,"cycle"?: Database["public"]['Enums']["billing_cycle"],"id"?: string,"months"?: number,"note"?: string,"number"?: never,"payment_id"?: string | null,"plan_id"?: string,"public_id"?: never,"seats"?: number | null,"status"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_quotes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_quotes_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_quotes_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_quotes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_sms": {
                  Row: {
                    "amount": number | null,"body": string,"from_number": string | null,"id": string,"method": Database["public"]['Enums']["payment_method"] | null,"note": string | null,"payment_id": string | null,"received_at": string,"sender": string,"source": string,"status": Database["public"]['Enums']["sms_status"],"trx_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"body": string,"from_number"?: string | null,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"] | null,"note"?: string | null,"payment_id"?: string | null,"received_at"?: string,"sender"?: string,"source": string,"status"?: Database["public"]['Enums']["sms_status"],"trx_id"?: string | null
                  }
                  Update: {
                    "amount"?: number | null,"body"?: string,"from_number"?: string | null,"id"?: string,"method"?: Database["public"]['Enums']["payment_method"] | null,"note"?: string | null,"payment_id"?: string | null,"received_at"?: string,"sender"?: string,"source"?: string,"status"?: Database["public"]['Enums']["sms_status"],"trx_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_sms_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    }
                  ]
                },"payments": {
                  Row: {
                    "amount": number,"created_at": string,"cycle": Database["public"]['Enums']["billing_cycle"],"id": string,"method": Database["public"]['Enums']["payment_method"],"months": number,"number": number,"plan_id": string,"public_id": string,"quote_id": string | null,"reason": Database["public"]['Enums']["reject_reason"] | null,"refunded_at": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"seats": number | null,"status": Database["public"]['Enums']["payment_status"],"submitted_at": string,"subscription_id": string | null,"trx_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"cycle": Database["public"]['Enums']["billing_cycle"],"id"?: string,"method": Database["public"]['Enums']["payment_method"],"months"?: number,"number"?: never,"plan_id": string,"public_id"?: never,"quote_id"?: string | null,"reason"?: Database["public"]['Enums']["reject_reason"] | null,"refunded_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"seats"?: number | null,"status"?: Database["public"]['Enums']["payment_status"],"submitted_at"?: string,"subscription_id"?: string | null,"trx_id": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"cycle"?: Database["public"]['Enums']["billing_cycle"],"id"?: string,"method"?: Database["public"]['Enums']["payment_method"],"months"?: number,"number"?: never,"plan_id"?: string,"public_id"?: never,"quote_id"?: string | null,"reason"?: Database["public"]['Enums']["reject_reason"] | null,"refunded_at"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"seats"?: number | null,"status"?: Database["public"]['Enums']["payment_status"],"submitted_at"?: string,"subscription_id"?: string | null,"trx_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payments_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_quote_id_fkey"
      columns: ["quote_id"]
isOneToOne: false
      referencedRelation: "payment_quotes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"pdf_downloads": {
                  Row: {
                    "at": string,"id": number,"kind": string,"org_id": string | null,"slug": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"id"?: never,"kind": string,"org_id"?: string | null,"slug": string,"user_id": string
                  }
                  Update: {
                    "at"?: string,"id"?: never,"kind"?: string,"org_id"?: string | null,"slug"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "pdf_downloads_org_id_fkey"
      columns: ["org_id"]
isOneToOne: false
      referencedRelation: "organizations"
      referencedColumns: ["id"]
    }
                  ]
                },"plans": {
                  Row: {
                    "active": boolean,"created_at": string,"daily_pdfs": number,"daily_questions": number | null,"description": string,"description_bn": string,"features": NonNullable<Json>,"icon": string,"id": string,"is_default": boolean,"kind": string,"monthly_case_allowance": number | null,"name": string,"name_bn": string,"popular": boolean,"price_monthly": number,"price_yearly": number | null,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"daily_pdfs"?: number,"daily_questions"?: number | null,"description"?: string,"description_bn"?: string,"features"?: NonNullable<Json>,"icon"?: string,"id": string,"is_default"?: boolean,"kind"?: string,"monthly_case_allowance"?: number | null,"name": string,"name_bn": string,"popular"?: boolean,"price_monthly"?: number,"price_yearly"?: number | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"daily_pdfs"?: number,"daily_questions"?: number | null,"description"?: string,"description_bn"?: string,"features"?: NonNullable<Json>,"icon"?: string,"id"?: string,"is_default"?: boolean,"kind"?: string,"monthly_case_allowance"?: number | null,"name"?: string,"name_bn"?: string,"popular"?: boolean,"price_monthly"?: number,"price_yearly"?: number | null,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"profiles": {
                  Row: {
                    "active": boolean,"created_at": string,"cycle": Database["public"]['Enums']["billing_cycle"] | null,"email": string,"id": string,"joined_at": string,"lang": Database["public"]['Enums']["lang"],"last_active_at": string,"location": string,"name": string,"name_bn": string | null,"notifications": NonNullable<Json>,"organization": string,"phone": string,"photo_url": string | null,"plan_id": string,"preferences": NonNullable<Json>,"profession": string,"public_id": string,"reader_no": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"cycle"?: Database["public"]['Enums']["billing_cycle"] | null,"email": string,"id": string,"joined_at"?: string,"lang"?: Database["public"]['Enums']["lang"],"last_active_at"?: string,"location"?: string,"name": string,"name_bn"?: string | null,"notifications"?: NonNullable<Json>,"organization"?: string,"phone"?: string,"photo_url"?: string | null,"plan_id"?: string,"preferences"?: NonNullable<Json>,"profession"?: string,"public_id"?: never,"reader_no"?: never,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"cycle"?: Database["public"]['Enums']["billing_cycle"] | null,"email"?: string,"id"?: string,"joined_at"?: string,"lang"?: Database["public"]['Enums']["lang"],"last_active_at"?: string,"location"?: string,"name"?: string,"name_bn"?: string | null,"notifications"?: NonNullable<Json>,"organization"?: string,"phone"?: string,"photo_url"?: string | null,"plan_id"?: string,"preferences"?: NonNullable<Json>,"profession"?: string,"public_id"?: never,"reader_no"?: never,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    }
                  ]
                },"provision_links": {
                  Row: {
                    "created_at": string,"from_kind": string,"from_law": string,"from_n": string,"from_order": string | null,"id": number,"source": string,"to_kind": string,"to_law": string,"to_n": string,"to_order": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"from_kind": string,"from_law": string,"from_n": string,"from_order"?: string | null,"id"?: never,"source"?: string,"to_kind": string,"to_law": string,"to_n": string,"to_order"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"from_kind"?: string,"from_law"?: string,"from_n"?: string,"from_order"?: string | null,"id"?: never,"source"?: string,"to_kind"?: string,"to_law"?: string,"to_n"?: string,"to_order"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "provision_links_from_law_fkey"
      columns: ["from_law"]
isOneToOne: false
      referencedRelation: "laws"
      referencedColumns: ["slug"]
    },{
      foreignKeyName: "provision_links_to_law_fkey"
      columns: ["to_law"]
isOneToOne: false
      referencedRelation: "laws"
      referencedColumns: ["slug"]
    }
                  ]
                },"reader_notifications": {
                  Row: {
                    "body": string,"body_bn": string,"created_at": string,"id": string,"kind": string,"link": string | null,"read_at": string | null,"title": string,"title_bn": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"body_bn"?: string,"created_at"?: string,"id"?: string,"kind": string,"link"?: string | null,"read_at"?: string | null,"title": string,"title_bn": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"body_bn"?: string,"created_at"?: string,"id"?: string,"kind"?: string,"link"?: string | null,"read_at"?: string | null,"title"?: string,"title_bn"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reader_notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reading_access": {
                  Row: {
                    "at": string,"device": string | null,"id": number,"ip": string | null,"item": string,"kind": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"device"?: string | null,"id"?: never,"ip"?: string | null,"item": string,"kind": string,"user_id"?: string | null
                  }
                  Update: {
                    "at"?: string,"device"?: string | null,"id"?: never,"ip"?: string | null,"item"?: string,"kind"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "reading_access_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"research_history": {
                  Row: {
                    "context": string | null,"context_bn": string | null,"created_at": string,"href": string,"id": string,"kind": string,"scope": string | null,"title": string,"title_bn": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "context"?: string | null,"context_bn"?: string | null,"created_at"?: string,"href": string,"id"?: string,"kind": string,"scope"?: string | null,"title": string,"title_bn": string,"user_id": string
                  }
                  Update: {
                    "context"?: string | null,"context_bn"?: string | null,"created_at"?: string,"href"?: string,"id"?: string,"kind"?: string,"scope"?: string | null,"title"?: string,"title_bn"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "research_history_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"saved_items": {
                  Row: {
                    "created_at": string,"href": string,"id": string,"kind": string,"subtitle": string,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"href": string,"id"?: string,"kind": string,"subtitle"?: string,"title": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"href"?: string,"id"?: string,"kind"?: string,"subtitle"?: string,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "saved_items_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"schema_migrations": {
                  Row: {
                    "applied_at": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_at"?: string,"name": string
                  }
                  Update: {
                    "applied_at"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sessions": {
                  Row: {
                    "account_id": string,"created_at": string,"expires_at": string,"id": string,"last_used_at": string,"refresh_hash": string
                  }
                  ComputedFields: never
                  Insert: {
                    "account_id": string,"created_at"?: string,"expires_at": string,"id"?: string,"last_used_at"?: string,"refresh_hash": string
                  }
                  Update: {
                    "account_id"?: string,"created_at"?: string,"expires_at"?: string,"id"?: string,"last_used_at"?: string,"refresh_hash"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sessions_account_id_fkey"
      columns: ["account_id"]
isOneToOne: false
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    }
                  ]
                },"site_pages": {
                  Row: {
                    "fixed": boolean,"path": string,"sections": NonNullable<Json>,"slug": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "fixed"?: boolean,"path": string,"sections"?: NonNullable<Json>,"slug": string,"updated_at"?: string
                  }
                  Update: {
                    "fixed"?: boolean,"path"?: string,"sections"?: NonNullable<Json>,"slug"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"site_settings": {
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
                    {
      foreignKeyName: "site_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    }
                  ]
                },"student_verifications": {
                  Row: {
                    "created_at": string | null,"doc_type": string,"full_name": string,"id": string,"id_card_path": string | null,"note": string,"payment_id": string | null,"reason": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"session": string,"source": string,"status": string,"uni_email": string,"uni_email_verified_at": string | null,"university": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string | null,"doc_type"?: string,"full_name"?: string,"id"?: string,"id_card_path"?: string | null,"note"?: string,"payment_id"?: string | null,"reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"session": string,"source"?: string,"status"?: string,"uni_email"?: string,"uni_email_verified_at"?: string | null,"university": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string | null,"doc_type"?: string,"full_name"?: string,"id"?: string,"id_card_path"?: string | null,"note"?: string,"payment_id"?: string | null,"reason"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"session"?: string,"source"?: string,"status"?: string,"uni_email"?: string,"uni_email_verified_at"?: string | null,"university"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "student_verifications_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "payments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "student_verifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"subscriptions": {
                  Row: {
                    "amount": number,"auto_renew": boolean,"canceled_at": string | null,"created_at": string,"cycle": Database["public"]['Enums']["billing_cycle"],"id": string,"number": number,"plan_id": string,"public_id": string,"reminded_1d_at": string | null,"reminded_at": string | null,"renews_at": string | null,"seats": number | null,"started_at": string,"status": Database["public"]['Enums']["subscription_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"auto_renew"?: boolean,"canceled_at"?: string | null,"created_at"?: string,"cycle": Database["public"]['Enums']["billing_cycle"],"id"?: string,"number"?: never,"plan_id": string,"public_id"?: never,"reminded_1d_at"?: string | null,"reminded_at"?: string | null,"renews_at"?: string | null,"seats"?: number | null,"started_at"?: string,"status"?: Database["public"]['Enums']["subscription_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"auto_renew"?: boolean,"canceled_at"?: string | null,"created_at"?: string,"cycle"?: Database["public"]['Enums']["billing_cycle"],"id"?: string,"number"?: never,"plan_id"?: string,"public_id"?: never,"reminded_1d_at"?: string | null,"reminded_at"?: string | null,"renews_at"?: string | null,"seats"?: number | null,"started_at"?: string,"status"?: Database["public"]['Enums']["subscription_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "subscriptions_plan_id_fkey"
      columns: ["plan_id"]
isOneToOne: false
      referencedRelation: "plans"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"team_group_members": {
                  Row: {
                    "group_id": string,"id": string,"invited_at": string,"invited_email": string,"joined_at": string | null,"status": string,"token": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "group_id": string,"id"?: string,"invited_at"?: string,"invited_email": string,"joined_at"?: string | null,"status"?: string,"token": string,"user_id"?: string | null
                  }
                  Update: {
                    "group_id"?: string,"id"?: string,"invited_at"?: string,"invited_email"?: string,"joined_at"?: string | null,"status"?: string,"token"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_group_members_group_id_fkey"
      columns: ["group_id"]
isOneToOne: false
      referencedRelation: "team_groups"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_group_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"team_groups": {
                  Row: {
                    "created_at": string,"id": string,"owner_id": string,"seats": number,"subscription_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"owner_id": string,"seats": number,"subscription_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"owner_id"?: string,"seats"?: number,"subscription_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_groups_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_groups_subscription_id_fkey"
      columns: ["subscription_id"]
isOneToOne: false
      referencedRelation: "subscriptions"
      referencedColumns: ["id"]
    }
                  ]
                },"team_members": {
                  Row: {
                    "accepted_at": string | null,"active": boolean,"created_at": string,"email": string,"id": string,"invited_at": string | null,"invited_by": string | null,"member_no": number,"must_change_password": boolean,"name": string,"name_bn": string | null,"permissions": (string)[],"phone": string,"photo_url": string | null,"public_id": string,"role": string,"signature": string,"signature_bn": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"active"?: boolean,"created_at"?: string,"email": string,"id": string,"invited_at"?: string | null,"invited_by"?: string | null,"member_no"?: never,"must_change_password"?: boolean,"name": string,"name_bn"?: string | null,"permissions"?: (string)[],"phone"?: string,"photo_url"?: string | null,"public_id"?: never,"role"?: string,"signature"?: string,"signature_bn"?: string,"updated_at"?: string
                  }
                  Update: {
                    "accepted_at"?: string | null,"active"?: boolean,"created_at"?: string,"email"?: string,"id"?: string,"invited_at"?: string | null,"invited_by"?: string | null,"member_no"?: never,"must_change_password"?: boolean,"name"?: string,"name_bn"?: string | null,"permissions"?: (string)[],"phone"?: string,"photo_url"?: string | null,"public_id"?: never,"role"?: string,"signature"?: string,"signature_bn"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_id_fkey"
      columns: ["id"]
isOneToOne: true
      referencedRelation: "accounts"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_members_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_members_role_fkey"
      columns: ["role"]
isOneToOne: false
      referencedRelation: "team_roles"
      referencedColumns: ["key"]
    }
                  ]
                },"team_roles": {
                  Row: {
                    "builtin": boolean,"created_at": string,"key": string,"name": string,"name_bn": string,"permissions": (string)[],"sort": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "builtin"?: boolean,"created_at"?: string,"key": string,"name": string,"name_bn"?: string,"permissions"?: (string)[],"sort"?: number,"updated_at"?: string
                  }
                  Update: {
                    "builtin"?: boolean,"created_at"?: string,"key"?: string,"name"?: string,"name_bn"?: string,"permissions"?: (string)[],"sort"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"ticket_events": {
                  Row: {
                    "actor_id": string | null,"actor_kind": Database["public"]['Enums']["actor_kind"],"created_at": string,"from_value": string | null,"id": string,"kind": Database["public"]['Enums']["ticket_event_kind"],"ticket_id": string,"to_value": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"actor_kind": Database["public"]['Enums']["actor_kind"],"created_at"?: string,"from_value"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["ticket_event_kind"],"ticket_id": string,"to_value"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"actor_kind"?: Database["public"]['Enums']["actor_kind"],"created_at"?: string,"from_value"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["ticket_event_kind"],"ticket_id"?: string,"to_value"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_events_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"ticket_files": {
                  Row: {
                    "created_at": string,"id": string,"message_id": string,"mime": string,"name": string,"size": number,"storage_path": string,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"message_id": string,"mime": string,"name": string,"size": number,"storage_path": string,"ticket_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"message_id"?: string,"mime"?: string,"name"?: string,"size"?: number,"storage_path"?: string,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_files_message_id_fkey"
      columns: ["message_id"]
isOneToOne: false
      referencedRelation: "ticket_messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_files_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"ticket_messages": {
                  Row: {
                    "author_id": string | null,"author_kind": Database["public"]['Enums']["actor_kind"],"body": string,"created_at": string,"deleted_at": string | null,"edited_at": string | null,"id": string,"kind": Database["public"]['Enums']["message_kind"],"reply_to": string | null,"ticket_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"author_kind": Database["public"]['Enums']["actor_kind"],"body": string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["message_kind"],"reply_to"?: string | null,"ticket_id": string
                  }
                  Update: {
                    "author_id"?: string | null,"author_kind"?: Database["public"]['Enums']["actor_kind"],"body"?: string,"created_at"?: string,"deleted_at"?: string | null,"edited_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["message_kind"],"reply_to"?: string | null,"ticket_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ticket_messages_reply_to_fkey"
      columns: ["reply_to"]
isOneToOne: false
      referencedRelation: "ticket_messages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ticket_messages_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"tickets": {
                  Row: {
                    "assignee_id": string | null,"category": Database["public"]['Enums']["ticket_category"],"created_at": string,"id": string,"lang": Database["public"]['Enums']["lang"],"last_message_at": string,"number": number,"priority": Database["public"]['Enums']["ticket_priority"],"public_id": string,"reader_seen_at": string | null,"resolved_at": string | null,"status": Database["public"]['Enums']["ticket_status"],"subject": string,"team_seen_at": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assignee_id"?: string | null,"category"?: Database["public"]['Enums']["ticket_category"],"created_at"?: string,"id"?: string,"lang"?: Database["public"]['Enums']["lang"],"last_message_at"?: string,"number"?: never,"priority"?: Database["public"]['Enums']["ticket_priority"],"public_id"?: never,"reader_seen_at"?: string | null,"resolved_at"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"],"subject": string,"team_seen_at"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "assignee_id"?: string | null,"category"?: Database["public"]['Enums']["ticket_category"],"created_at"?: string,"id"?: string,"lang"?: Database["public"]['Enums']["lang"],"last_message_at"?: string,"number"?: never,"priority"?: Database["public"]['Enums']["ticket_priority"],"public_id"?: never,"reader_seen_at"?: string | null,"resolved_at"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"],"subject"?: string,"team_seen_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tickets_assignee_id_fkey"
      columns: ["assignee_id"]
isOneToOne: false
      referencedRelation: "team_members"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"wallet_accounts": {
                  Row: {
                    "enabled": boolean,"method": Database["public"]['Enums']["payment_method"],"name": string,"number": string,"type": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "enabled"?: boolean,"method": Database["public"]['Enums']["payment_method"],"name"?: string,"number": string,"type"?: string,"updated_at"?: string
                  }
                  Update: {
                    "enabled"?: boolean,"method"?: Database["public"]['Enums']["payment_method"],"name"?: string,"number"?: string,"type"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            "announcement_delivery_stats": {
                  Row: {
                    "announcement_id": string,"channel": Database["public"]['Enums']["announcement_channel"],"opened": number | null,"reached": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "announcement_deliveries_announcement_id_fkey"
      columns: ["announcement_id"]
isOneToOne: false
      referencedRelation: "announcements"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "announcement_recipients":
{ Args: { "channel": string,"plan_ids": (string)[],"topic": string }; Returns: {
              "email": string,"id": string,"lang": Database["public"]['Enums']["lang"],"name": string,"plan_id": string
            }[]
                           },
"audit_actor_counts":
{ Args: { "since": string }; Returns: {
              "actor_id": string,"count": number
            }[]
                           },
"ad_count":
{ Args: { "p_ad": string,"p_clicks": number,"p_views": number }; Returns: undefined
                           },
"guide_read":
{ Args: { "p_slug": string }; Returns: undefined
                           },
"section_hub_numbers":
{ Args: never; Returns: {
              "n": string
            }[]
                           },
"blocks_text":
{ Args: { "blocks": Json }; Returns: string
                           },
"catalogue_admin_stats":
{ Args: Record<PropertyKey, never>; Returns: {
              "bangla": number,"cases": number,"cases_draft": number,"drafts": number,"laws": number,"sections": number,"translated": number
            }[]
                           },
"dashboard_series":
{ Args: { "months_back"?: number }; Returns: {
              "active_users": number,"month": string,"new_subscriptions": number,"refunds": number,"revenue": number,"revenue_by_plan": Json,"total_users": number
            }[]
                           },
"database_stats":
{ Args: Record<PropertyKey, never>; Returns: {
              "connections": number,"max_connections": number,"size_bytes": number
            }[]
                           },
"dhaka_month":
{ Args: { "ts": string }; Returns: string
                           },
"embedding_progress":
{ Args: Record<PropertyKey, never>; Returns: {
              "chunks": number,"done": number,"phase": string,"total": number
            }[]
                           },
"intl_body_slice":
{ Args: { "from_at": number,"item": string,"kind": string,"to_at": number }; Returns: string
                           },
"is_owner":
{ Args: { "owner": string }; Returns: boolean
                           },
"join_words":
{ Args: { "words": (string)[] }; Returns: string
                           },
"latin_digits":
{ Args: { "value": string }; Returns: string
                           },
"match_chunks":
{ Args: { "kinds"?: (string)[],"max_rows"?: number,"query": string }; Returns: {
              "id": number,"kind": string,"part": number,"ref": string,"similarity": number,"span_from": number,"span_to": number,"title": string
            }[]
                           },
"notification_on":
{ Args: { "channel": string,"settings": Json,"topic": string }; Returns: boolean
                           },
"org_for_ip":
{ Args: { "ip": unknown }; Returns: string
                           },
"payments_month_figures":
{ Args: { "month"?: string }; Returns: {
              "amount": number,"count": number,"method": Database["public"]['Enums']["payment_method"],"plan_id": string,"status": Database["public"]['Enums']["payment_status"]
            }[]
                           },
"plan_subscriber_counts":
{ Args: Record<PropertyKey, never>; Returns: {
              "plan_id": string,"subscribers": number,"yearly_subscribers": number
            }[]
                           },
"refresh_law_translation":
{ Args: { "target": string }; Returns: undefined
                           },
"browse_judgments":
{ Args: { "contains"?: string[],"contains_in"?: string,"courts"?: string[],"drafts"?: boolean,"keyword"?: string,"law_slugs"?: string[],"max_rows"?: number,"phrase"?: string,"skip_rows"?: number,"sort"?: string,"tsq"?: string,"types"?: string[],"year_from"?: number,"year_to"?: number }; Returns: Json
          },
"search_judgments":
{ Args: { "max_rows"?: number,"tsq": unknown }; Returns: {
              "rank": number,"slug": string
            }[]
                           },
"search_laws":
{ Args: { "max_rows"?: number,"tsq": unknown }; Returns: {
              "rank": number,"slug": string
            }[]
                           },
"search_provisions":
{ Args: { "max_rows"?: number,"tsq": unknown }; Returns: {
              "kind": string,"law_slug": string,"n": string,"order_n": string,"rank": number,"roman": string,"snippet": string,"snippet_tr": string,"sort_order": number,"title": string,"title_tr": string
            }[]
                           },
"strings_text":
{ Args: { "strings": Json }; Returns: string
                           },
"subscription_figures":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": number,"prev_active": number,"prev_renewals": number,"renewals": number
            }[]
                           },
"tickets_open_last_month":
{ Args: Record<PropertyKey, never>; Returns: {
              "attention": number,"open": number
            }[]
                           },
"user_figures":
{ Args: Record<PropertyKey, never>; Returns: {
              "active": number,"joined_last_month": number,"joined_this_month": number,"prev_active": number,"prev_total": number,"total": number
            }[]
                           }
          }
          Enums: {
            "actor_kind": "reader"|"team"|"system","announcement_channel": "in_app"|"email"|"banner","announcement_status": "draft"|"scheduled"|"sent","billing_cycle": "monthly"|"yearly","contact_status": "new"|"read"|"replied"|"archived","content_status": "draft"|"published","lang": "en"|"bn","message_kind": "reader"|"reply"|"note","notification_topic": "legal"|"cases"|"saved"|"ai"|"billing"|"product","otp_purpose": "signup"|"reset"|"student","payment_method": "bkash"|"nagad","payment_status": "verified"|"awaiting"|"rejected"|"refunded","reject_reason": "not_found"|"amount"|"duplicate","sms_status": "matched"|"unmatched"|"ignored"|"duplicate","subscription_status": "active"|"past_due"|"canceled"|"expired","team_role": "admin"|"editor"|"support","ticket_category": "account"|"billing"|"content"|"ai"|"technical"|"other","ticket_event_kind": "created"|"assigned"|"unassigned"|"status"|"priority"|"category"|"reply"|"note","ticket_priority": "low"|"medium"|"high"|"urgent","ticket_status": "open"|"progress"|"waiting"|"resolved"|"closed"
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
            "actor_kind": ["reader", "team", "system"],"announcement_channel": ["in_app", "email", "banner"],"announcement_status": ["draft", "scheduled", "sent"],"billing_cycle": ["monthly", "yearly"],"contact_status": ["new", "read", "replied", "archived"],"content_status": ["draft", "published"],"lang": ["en", "bn"],"message_kind": ["reader", "reply", "note"],"notification_topic": ["legal", "cases", "saved", "ai", "billing", "product"],"otp_purpose": ["signup", "reset", "student"],"payment_method": ["bkash", "nagad"],"payment_status": ["verified", "awaiting", "rejected", "refunded"],"reject_reason": ["not_found", "amount", "duplicate"],"sms_status": ["matched", "unmatched", "ignored", "duplicate"],"subscription_status": ["active", "past_due", "canceled", "expired"],"team_role": ["admin", "editor", "support"],"ticket_category": ["account", "billing", "content", "ai", "technical", "other"],"ticket_event_kind": ["created", "assigned", "unassigned", "status", "priority", "category", "reply", "note"],"ticket_priority": ["low", "medium", "high", "urgent"],"ticket_status": ["open", "progress", "waiting", "resolved", "closed"]
          }
        }
} as const
