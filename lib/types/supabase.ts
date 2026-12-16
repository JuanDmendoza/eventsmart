
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "abuse_strikes": {
                  Row: {
                    "created_at": string,"id": number,"kind": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: never,"kind": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: never,"kind"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "abuse_strikes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profile_stats"
      referencedColumns: ["profile_id"]
    },{
      foreignKeyName: "abuse_strikes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"access_logs": {
                  Row: {
                    "event_id": string,"gate_id": string | null,"id": number,"input": string,"method": string,"result": Database["public"]['Enums']["scan_result"],"scanned_at": string,"staff_id": string | null,"ticket_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"gate_id"?: string | null,"id"?: never,"input": string,"method": string,"result": Database["public"]['Enums']["scan_result"],"scanned_at"?: string,"staff_id"?: string | null,"ticket_id"?: string | null
                  }
                  Update: {
                    "event_id"?: string,"gate_id"?: string | null,"id"?: never,"input"?: string,"method"?: string,"result"?: Database["public"]['Enums']["scan_result"],"scanned_at"?: string,"staff_id"?: string | null,"ticket_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "access_logs_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "event_stats"
      referencedColumns: ["event_id"]
    },{
      foreignKeyName: "access_logs_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_logs_gate_id_fkey"
      columns: ["gate_id"]
isOneToOne: false
      referencedRelation: "gates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_logs_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "profile_stats"
      referencedColumns: ["profile_id"]
    },{
      foreignKeyName: "access_logs_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "access_logs_ticket_id_fkey"
      columns: ["ticket_id"]
isOneToOne: false
      referencedRelation: "tickets"
      referencedColumns: ["id"]
    }
                  ]
                },"contact_messages": {
                  Row: {
                    "created_at": string,"email": string,"handled": boolean,"id": number,"ip_hash": string | null,"message": string,"name": string,"ticket_code": string | null,"topic": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"email": string,"handled"?: boolean,"id"?: never,"ip_hash"?: string | null,"message": string,"name": string,"ticket_code"?: string | null,"topic": string,"user_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"email"?: string,"handled"?: boolean,"id"?: never,"ip_hash"?: string | null,"message"?: string,"name"?: string,"ticket_code"?: string | null,"topic"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "contact_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profile_stats"
      referencedColumns: ["profile_id"]
    },{
      foreignKeyName: "contact_messages_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"event_passes": {
                  Row: {
                    "capacity": number | null,"event_id": string,"pass": string,"position": number,"price": number,"zone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity"?: number | null,"event_id": string,"pass": string,"position"?: number,"price": number,"zone": string
                  }
                  Update: {
                    "capacity"?: number | null,"event_id"?: string,"pass"?: string,"position"?: number,"price"?: number,"zone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "event_passes_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "event_stats"
      referencedColumns: ["event_id"]
    },{
      foreignKeyName: "event_passes_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"events": {
                  Row: {
                    "capacity": number,"category": string | null,"city": string | null,"created_at": string,"description": string | null,"end_time": string | null,"ends_on": string,"genre": string | null,"id": string,"image_url": string | null,"max_per_user": number,"name": string,"slug": string,"start_time": string | null,"starts_on": string,"status": Database["public"]['Enums']["event_status"],"user_cancellable": boolean,"validation_paused": boolean,"venue": string
                  }
                  ComputedFields: never
                  Insert: {
                    "capacity": number,"category"?: string | null,"city"?: string | null,"created_at"?: string,"description"?: string | null,"end_time"?: string | null,"ends_on": string,"genre"?: string | null,"id"?: string,"image_url"?: string | null,"max_per_user"?: number,"name": string,"slug": string,"start_time"?: string | null,"starts_on": string,"status"?: Database["public"]['Enums']["event_status"],"user_cancellable"?: boolean,"validation_paused"?: boolean,"venue": string
                  }
                  Update: {
                    "capacity"?: number,"category"?: string | null,"city"?: string | null,"created_at"?: string,"description"?: string | null,"end_time"?: string | null,"ends_on"?: string,"genre"?: string | null,"id"?: string,"image_url"?: string | null,"max_per_user"?: number,"name"?: string,"slug"?: string,"start_time"?: string | null,"starts_on"?: string,"status"?: Database["public"]['Enums']["event_status"],"user_cancellable"?: boolean,"validation_paused"?: boolean,"venue"?: string
                  }
                  Relationships: [
                    
                  ]
                },"gates": {
                  Row: {
                    "event_id": string,"id": string,"name": string,"terminal": string | null,"zone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "event_id": string,"id"?: string,"name": string,"terminal"?: string | null,"zone": string
                  }
                  Update: {
                    "event_id"?: string,"id"?: string,"name"?: string,"terminal"?: string | null,"zone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "gates_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "event_stats"
      referencedColumns: ["event_id"]
    },{
      foreignKeyName: "gates_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"incidents": {
                  Row: {
                    "created_at": string,"event_id": string,"gate_id": string | null,"id": number,"notes": string,"photos": (string)[],"resolved": boolean,"staff_id": string,"type": string,"urgency": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"gate_id"?: string | null,"id"?: never,"notes"?: string,"photos"?: (string)[],"resolved"?: boolean,"staff_id": string,"type": string,"urgency": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"gate_id"?: string | null,"id"?: never,"notes"?: string,"photos"?: (string)[],"resolved"?: boolean,"staff_id"?: string,"type"?: string,"urgency"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "incidents_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "event_stats"
      referencedColumns: ["event_id"]
    },{
      foreignKeyName: "incidents_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "incidents_gate_id_fkey"
      columns: ["gate_id"]
isOneToOne: false
      referencedRelation: "gates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "incidents_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "profile_stats"
      referencedColumns: ["profile_id"]
    },{
      foreignKeyName: "incidents_staff_id_fkey"
      columns: ["staff_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "active": boolean,"created_at": string,"deactivated_at": string | null,"dni": string | null,"email": string | null,"full_name": string,"id": string,"locale": string,"role": Database["public"]['Enums']["user_role"]
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"deactivated_at"?: string | null,"dni"?: string | null,"email"?: string | null,"full_name": string,"id": string,"locale"?: string,"role"?: Database["public"]['Enums']["user_role"]
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"deactivated_at"?: string | null,"dni"?: string | null,"email"?: string | null,"full_name"?: string,"id"?: string,"locale"?: string,"role"?: Database["public"]['Enums']["user_role"]
                  }
                  Relationships: [
                    
                  ]
                },"tickets": {
                  Row: {
                    "adult": boolean,"code": string,"event_id": string,"gate_id": string | null,"holder_doc": string,"holder_name": string,"id": string,"issued_at": string,"owner_id": string | null,"pass": string,"price": number | null,"qr_hash": string,"reminder_sent_at": string | null,"status": Database["public"]['Enums']["ticket_status"],"zone": string
                  }
                  ComputedFields: never
                  Insert: {
                    "adult"?: boolean,"code": string,"event_id": string,"gate_id"?: string | null,"holder_doc": string,"holder_name": string,"id"?: string,"issued_at"?: string,"owner_id"?: string | null,"pass"?: string,"price"?: number | null,"qr_hash": string,"reminder_sent_at"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"],"zone": string
                  }
                  Update: {
                    "adult"?: boolean,"code"?: string,"event_id"?: string,"gate_id"?: string | null,"holder_doc"?: string,"holder_name"?: string,"id"?: string,"issued_at"?: string,"owner_id"?: string | null,"pass"?: string,"price"?: number | null,"qr_hash"?: string,"reminder_sent_at"?: string | null,"status"?: Database["public"]['Enums']["ticket_status"],"zone"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tickets_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "event_stats"
      referencedColumns: ["event_id"]
    },{
      foreignKeyName: "tickets_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_gate_id_fkey"
      columns: ["gate_id"]
isOneToOne: false
      referencedRelation: "gates"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tickets_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profile_stats"
      referencedColumns: ["profile_id"]
    },{
      foreignKeyName: "tickets_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"waitlist": {
                  Row: {
                    "created_at": string,"event_id": string,"notified_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"event_id": string,"notified_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"event_id"?: string,"notified_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "waitlist_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "event_stats"
      referencedColumns: ["event_id"]
    },{
      foreignKeyName: "waitlist_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "waitlist_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profile_stats"
      referencedColumns: ["profile_id"]
    },{
      foreignKeyName: "waitlist_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "event_pass_stats": {
                  Row: {
                    "event_id": string,"pass": string,"reserved": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "tickets_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "event_stats"
      referencedColumns: ["event_id"]
    },{
      foreignKeyName: "tickets_event_id_fkey"
      columns: ["event_id"]
isOneToOne: false
      referencedRelation: "events"
      referencedColumns: ["id"]
    }
                  ]
                },"event_stats": {
                  Row: {
                    "capacity": number,"checked_in": number | null,"event_id": string,"reserved": number | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"profile_stats": {
                  Row: {
                    "profile_id": string,"scans": number | null,"tickets": number | null
                  }
                  ComputedFields: never
                  Insert: {
                           "profile_id"?: string | null,"scans"?: never,"tickets"?: never
                         }
                        Update: {
                           "profile_id"?: string | null,"scans"?: never,"tickets"?: never
                         }
                        Relationships: [
                    
                  ]
                }
          }
          Functions: {
            "add_strike":
{ Args: { "p_kind": string }; Returns: undefined
                           },
"app_role":
{ Args: Record<PropertyKey, never>; Returns: Database["public"]['Enums']["user_role"]
                           },
"cancel_my_ticket":
{ Args: { "p_code": string }; Returns: undefined
                           },
"event_accepts_entries":
{ Args: { "p_event_id": string }; Returns: boolean
                           },
"finalize_past_events":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"new_ticket_code":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"reserve_tickets":
{ Args: { "p_event_id": string,"p_holders": Json,"p_pass": string }; Returns: (string)[]
                           },
"strikes_exhausted":
{ Args: { "p_kinds": (string)[] }; Returns: boolean
                           },
"transfer_my_ticket":
{ Args: { "p_code": string,"p_doc": string,"p_email": string,"p_name": string }; Returns: string
                           }
          }
          Enums: {
            "event_status": "live"|"selling"|"upcoming"|"done","pass_type": "General"|"VIP Lounge"|"VIP Gold"|"Fast-Track / Palco","scan_result": "valid"|"used"|"invalid","ticket_status": "Confirmado"|"Ingresado"|"Cancelado","user_role": "admin"|"staff"|"user"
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
            "event_status": ["live", "selling", "upcoming", "done"],"pass_type": ["General", "VIP Lounge", "VIP Gold", "Fast-Track / Palco"],"scan_result": ["valid", "used", "invalid"],"ticket_status": ["Confirmado", "Ingresado", "Cancelado"],"user_role": ["admin", "staff", "user"]
          }
        }
} as const
