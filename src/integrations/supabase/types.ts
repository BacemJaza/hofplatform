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
      contact_messages: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          notes: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name: string
          id?: string
          notes: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          notes?: string
        }
        Relationships: []
      }
      clients_feedback: {
        Row: {
          created_at: string
          email: string
          full_name: string
          id: string
          notes: string
        }
        Insert: {
          created_at?: string
          email: string
          full_name: string
          id?: string
          notes: string
        }
        Update: {
          created_at?: string
          email?: string
          full_name?: string
          id?: string
          notes?: string
        }
        Relationships: []
      }
      products: {
        Row: {
          created_at: string
          discount_percent: number
          height_cm: number
          id: string
          image_url: string
          image_urls: string[]
          is_active: boolean
          quantity: number
          status: "active" | "inactive" | "coming_soon"
          scheduled_activation_at: string | null
          label: string
          name: string
          price_eur: number
          slug: string
          story: string
          support_enabled: boolean
          support_name: string | null
          support_price_eur: number | null
          tags: string[]
          updated_at: string
          width_cm: number
        }
        Insert: {
          created_at?: string
          discount_percent?: number
          height_cm?: number
          id?: string
          image_url: string
          image_urls?: string[]
          is_active?: boolean
          quantity?: number
          status?: "active" | "inactive" | "coming_soon"
          scheduled_activation_at?: string | null
          label: string
          name: string
          price_eur: number
          slug: string
          story: string
          support_enabled?: boolean
          support_name?: string | null
          support_price_eur?: number | null
          tags?: string[]
          updated_at?: string
          width_cm?: number
        }
        Update: {
          created_at?: string
          discount_percent?: number
          height_cm?: number
          id?: string
          image_url?: string
          image_urls?: string[]
          is_active?: boolean
          quantity?: number
          status?: "active" | "inactive" | "coming_soon"
          scheduled_activation_at?: string | null
          label?: string
          name?: string
          price_eur?: number
          slug?: string
          story?: string
          support_enabled?: boolean
          support_name?: string | null
          support_price_eur?: number | null
          tags?: string[]
          updated_at?: string
          width_cm?: number
        }
        Relationships: []
      }
      site_settings: {
        Row: {
          delivery_fee_tnd: number
          id: number
          maintenance_mode: boolean
          updated_at: string
        }
        Insert: {
          delivery_fee_tnd?: number
          id?: number
          maintenance_mode?: boolean
          updated_at?: string
        }
        Update: {
          delivery_fee_tnd?: number
          id?: number
          maintenance_mode?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          address: string
          city: string
          created_at: string
          currency: string
          customer_name: string
          delivery_fee: number
          email: string
          id: string
          items: Json
          notes: string | null
          order_ref: string
          phone: string
          promo_code: string | null
          discount_percent: number | null
          discount_amount: number
          status: string
          total: number
        }
        Insert: {
          address: string
          city: string
          created_at?: string
          currency?: string
          customer_name: string
          delivery_fee?: number
          email: string
          id?: string
          items: Json
          notes?: string | null
          order_ref: string
          phone: string
          promo_code?: string | null
          discount_percent?: number | null
          discount_amount?: number
          status?: string
          total: number
        }
        Update: {
          address?: string
          city?: string
          created_at?: string
          currency?: string
          customer_name?: string
          delivery_fee?: number
          email?: string
          id?: string
          items?: Json
          notes?: string | null
          order_ref?: string
          phone?: string
          promo_code?: string | null
          discount_percent?: number | null
          discount_amount?: number
          status?: string
          total?: number
        }
        Relationships: []
      }
      pre_orders: {
        Row: {
          address: string
          city: string
          created_at: string
          currency: string
          customer_name: string
          delivery_fee: number
          email: string
          id: string
          items: Json
          notes: string | null
          phone: string
          pre_order_ref: string
          status: string
          total: number
        }
        Insert: {
          address: string
          city: string
          created_at?: string
          currency?: string
          customer_name: string
          delivery_fee?: number
          email: string
          id?: string
          items?: Json
          notes?: string | null
          phone: string
          pre_order_ref: string
          status?: string
          total: number
        }
        Update: {
          address?: string
          city?: string
          created_at?: string
          currency?: string
          customer_name?: string
          delivery_fee?: number
          email?: string
          id?: string
          items?: Json
          notes?: string | null
          phone?: string
          pre_order_ref?: string
          status?: string
          total?: number
        }
        Relationships: []
      }
      discount_products: {
        Row: {
          created_at: string
          discount_id: string
          product_id: string
        }
        Insert: {
          created_at?: string
          discount_id: string
          product_id: string
        }
        Update: {
          created_at?: string
          discount_id?: string
          product_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "discount_products_discount_id_fkey"
            columns: ["discount_id"]
            isOneToOne: false
            referencedRelation: "discounts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "discount_products_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      discounts: {
        Row: {
          id: string
          code: string
          discount_type: "percentage" | "fixed"
          discount_value: number
          discount_percent: number
          usage_count: number
          starts_at: string | null
          expires_at: string | null
          usage_limit: number | null
          max_uses_per_customer: number | null
          collaborator_id: string | null
          is_active: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          code: string
          discount_type?: "percentage" | "fixed"
          discount_value: number
          discount_percent: number
          usage_count?: number
          starts_at?: string | null
          expires_at?: string | null
          usage_limit?: number | null
          max_uses_per_customer?: number | null
          collaborator_id?: string | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          code?: string
          discount_type?: "percentage" | "fixed"
          discount_value?: number
          discount_percent?: number
          usage_count?: number
          starts_at?: string | null
          expires_at?: string | null
          usage_limit?: number | null
          max_uses_per_customer?: number | null
          collaborator_id?: string | null
          is_active?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      increment_discount_usage: {
        Args: { discount_id: string }
        Returns: undefined
      }
      create_order_with_discount: {
        Args: {
          p_order: Json
          p_discount_id: string
          p_subtotal: number
          p_delivery_fee: number
        }
        Returns: Json
      }
      set_discount_products: {
        Args: { p_discount_id: string; p_product_ids: string[] }
        Returns: undefined
      }
      consume_public_submission_attempt: {
        Args: { p_client_hash: string; p_scope: string }
        Returns: { allowed: boolean; retry_after_seconds: number }[]
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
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
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
