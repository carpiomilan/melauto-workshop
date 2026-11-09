export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      bookings: {
        Row: {
          cancelled_at: string | null
          created_at: string
          customer_id: string | null
          ends_at: string
          id: string
          imported_id: string | null
          invoice_id: string | null
          location_id: string
          notes: string | null
          staff_id: string | null
          starts_at: string
          title: string | null
          updated_at: string
          vehicle_id: string | null
        }
        Insert: {
          cancelled_at?: string | null
          created_at?: string
          customer_id?: string | null
          ends_at: string
          id?: string
          imported_id?: string | null
          invoice_id?: string | null
          location_id?: string
          notes?: string | null
          staff_id?: string | null
          starts_at: string
          title?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Update: {
          cancelled_at?: string | null
          created_at?: string
          customer_id?: string | null
          ends_at?: string
          id?: string
          imported_id?: string | null
          invoice_id?: string | null
          location_id?: string
          notes?: string | null
          staff_id?: string | null
          starts_at?: string
          title?: string | null
          updated_at?: string
          vehicle_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bookings_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      customer_contacts: {
        Row: {
          created_at: string
          customer_id: string
          email: string | null
          first_name: string | null
          id: string
          last_name: string | null
          phone: string | null
          position: string | null
          sort_order: number
        }
        Insert: {
          created_at?: string
          customer_id: string
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          phone?: string | null
          position?: string | null
          sort_order?: number
        }
        Update: {
          created_at?: string
          customer_id?: string
          email?: string | null
          first_name?: string | null
          id?: string
          last_name?: string | null
          phone?: string | null
          position?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "customer_contacts_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      customers: {
        Row: {
          abn: string | null
          address1: string | null
          address2: string | null
          archived: boolean
          cash_or_account: string
          company_name: string | null
          created_at: string
          customer_type: string
          discount_percent: number | null
          email: string | null
          first_name: string | null
          id: string
          imported_id: string | null
          last_name: string | null
          location_id: string
          mobile: string | null
          mobile_digits: string | null
          notes: string | null
          payment_terms: string | null
          phone: string | null
          phone_digits: string | null
          postal_address1: string | null
          postal_address2: string | null
          postal_postcode: string | null
          postal_state: string | null
          postal_suburb: string | null
          postcode: string | null
          preferred_contact: string
          price_level: number
          search_name: string | null
          source: string | null
          state: string | null
          suburb: string | null
          tax_free: boolean
          updated_at: string
          xero_contact_id: string | null
          xero_sync_status: string | null
        }
        Insert: {
          abn?: string | null
          address1?: string | null
          address2?: string | null
          archived?: boolean
          cash_or_account?: string
          company_name?: string | null
          created_at?: string
          customer_type?: string
          discount_percent?: number | null
          email?: string | null
          first_name?: string | null
          id?: string
          imported_id?: string | null
          last_name?: string | null
          location_id?: string
          mobile?: string | null
          mobile_digits?: string | null
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
          phone_digits?: string | null
          postal_address1?: string | null
          postal_address2?: string | null
          postal_postcode?: string | null
          postal_state?: string | null
          postal_suburb?: string | null
          postcode?: string | null
          preferred_contact?: string
          price_level?: number
          search_name?: string | null
          source?: string | null
          state?: string | null
          suburb?: string | null
          tax_free?: boolean
          updated_at?: string
          xero_contact_id?: string | null
          xero_sync_status?: string | null
        }
        Update: {
          abn?: string | null
          address1?: string | null
          address2?: string | null
          archived?: boolean
          cash_or_account?: string
          company_name?: string | null
          created_at?: string
          customer_type?: string
          discount_percent?: number | null
          email?: string | null
          first_name?: string | null
          id?: string
          imported_id?: string | null
          last_name?: string | null
          location_id?: string
          mobile?: string | null
          mobile_digits?: string | null
          notes?: string | null
          payment_terms?: string | null
          phone?: string | null
          phone_digits?: string | null
          postal_address1?: string | null
          postal_address2?: string | null
          postal_postcode?: string | null
          postal_state?: string | null
          postal_suburb?: string | null
          postcode?: string | null
          preferred_contact?: string
          price_level?: number
          search_name?: string | null
          source?: string | null
          state?: string | null
          suburb?: string | null
          tax_free?: boolean
          updated_at?: string
          xero_contact_id?: string | null
          xero_sync_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "customers_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      invoice_lines: {
        Row: {
          comment: string | null
          created_at: string
          description: string | null
          description2: string | null
          id: string
          imported_id: string | null
          invoice_id: string
          item_code: string | null
          job_card_comment: string | null
          line_amount: number
          line_cost: number | null
          line_gst: number | null
          line_no: number
          line_subtotal: number | null
          line_type: string | null
          product_id: string | null
          quantity: number
          unit_cost: number | null
          unit_gst: number | null
          unit_price: number
          updated_at: string
        }
        Insert: {
          comment?: string | null
          created_at?: string
          description?: string | null
          description2?: string | null
          id?: string
          imported_id?: string | null
          invoice_id: string
          item_code?: string | null
          job_card_comment?: string | null
          line_amount?: number
          line_cost?: number | null
          line_gst?: number | null
          line_no: number
          line_subtotal?: number | null
          line_type?: string | null
          product_id?: string | null
          quantity?: number
          unit_cost?: number | null
          unit_gst?: number | null
          unit_price?: number
          updated_at?: string
        }
        Update: {
          comment?: string | null
          created_at?: string
          description?: string | null
          description2?: string | null
          id?: string
          imported_id?: string | null
          invoice_id?: string
          item_code?: string | null
          job_card_comment?: string | null
          line_amount?: number
          line_cost?: number | null
          line_gst?: number | null
          line_no?: number
          line_subtotal?: number | null
          line_type?: string | null
          product_id?: string | null
          quantity?: number
          unit_cost?: number | null
          unit_gst?: number | null
          unit_price?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoice_lines_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoice_lines_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          assigned_staff_id: string | null
          balance_due: number
          created_at: string
          credit_applied: number
          credit_note_for_id: string | null
          customer_id: string | null
          customer_order_number: string | null
          description: string | null
          discount_total: number
          doc_type: string
          finalised_at: string | null
          follow_up_comment: string | null
          follow_up_date: string | null
          gst: number
          id: string
          imported_id: string | null
          invoice_number: string | null
          is_internal: boolean
          job_card_notes: string | null
          job_card_number: string | null
          job_status: string
          location_id: string
          needs_xero_sync: boolean
          notes: string | null
          odometer: number | null
          post_date: string | null
          price_includes_tax: boolean
          rounding: number
          subtotal: number
          total: number
          updated_at: string
          vehicle_id: string | null
          void_reason: string | null
          voided: boolean
          voided_at: string | null
          voided_by: string | null
          xero_error: string | null
          xero_invoice_id: string | null
          xero_sync_status: string | null
        }
        Insert: {
          assigned_staff_id?: string | null
          balance_due?: number
          created_at?: string
          credit_applied?: number
          credit_note_for_id?: string | null
          customer_id?: string | null
          customer_order_number?: string | null
          description?: string | null
          discount_total?: number
          doc_type?: string
          finalised_at?: string | null
          follow_up_comment?: string | null
          follow_up_date?: string | null
          gst?: number
          id?: string
          imported_id?: string | null
          invoice_number?: string | null
          is_internal?: boolean
          job_card_notes?: string | null
          job_card_number?: string | null
          job_status?: string
          location_id?: string
          needs_xero_sync?: boolean
          notes?: string | null
          odometer?: number | null
          post_date?: string | null
          price_includes_tax?: boolean
          rounding?: number
          subtotal?: number
          total?: number
          updated_at?: string
          vehicle_id?: string | null
          void_reason?: string | null
          voided?: boolean
          voided_at?: string | null
          voided_by?: string | null
          xero_error?: string | null
          xero_invoice_id?: string | null
          xero_sync_status?: string | null
        }
        Update: {
          assigned_staff_id?: string | null
          balance_due?: number
          created_at?: string
          credit_applied?: number
          credit_note_for_id?: string | null
          customer_id?: string | null
          customer_order_number?: string | null
          description?: string | null
          discount_total?: number
          doc_type?: string
          finalised_at?: string | null
          follow_up_comment?: string | null
          follow_up_date?: string | null
          gst?: number
          id?: string
          imported_id?: string | null
          invoice_number?: string | null
          is_internal?: boolean
          job_card_notes?: string | null
          job_card_number?: string | null
          job_status?: string
          location_id?: string
          needs_xero_sync?: boolean
          notes?: string | null
          odometer?: number | null
          post_date?: string | null
          price_includes_tax?: boolean
          rounding?: number
          subtotal?: number
          total?: number
          updated_at?: string
          vehicle_id?: string | null
          void_reason?: string | null
          voided?: boolean
          voided_at?: string | null
          voided_by?: string | null
          xero_error?: string | null
          xero_invoice_id?: string | null
          xero_sync_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "invoices_assigned_staff_id_fkey"
            columns: ["assigned_staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_credit_note_for_id_fkey"
            columns: ["credit_note_for_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_voided_by_fkey"
            columns: ["voided_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      locations: {
        Row: {
          abn: string | null
          address: string | null
          business_name: string
          code: string
          created_at: string
          email: string | null
          id: string
          name: string
          number_prefix: string
          number_start: number
          payment_note: string | null
          phone: string | null
          sort_order: number
          website: string | null
        }
        Insert: {
          abn?: string | null
          address?: string | null
          business_name?: string
          code: string
          created_at?: string
          email?: string | null
          id?: string
          name: string
          number_prefix?: string
          number_start?: number
          payment_note?: string | null
          phone?: string | null
          sort_order?: number
          website?: string | null
        }
        Update: {
          abn?: string | null
          address?: string | null
          business_name?: string
          code?: string
          created_at?: string
          email?: string | null
          id?: string
          name?: string
          number_prefix?: string
          number_start?: number
          payment_note?: string | null
          phone?: string | null
          sort_order?: number
          website?: string | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          imported_id: string | null
          invoice_id: string
          method: string
          paid_on: string
          reference: string | null
          xero_error: string | null
          xero_payment_id: string | null
          xero_sync_status: string | null
        }
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          imported_id?: string | null
          invoice_id: string
          method: string
          paid_on?: string
          reference?: string | null
          xero_error?: string | null
          xero_payment_id?: string | null
          xero_sync_status?: string | null
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          imported_id?: string | null
          invoice_id?: string
          method?: string
          paid_on?: string
          reference?: string | null
          xero_error?: string | null
          xero_payment_id?: string | null
          xero_sync_status?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "payments_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          active: boolean
          brand: string | null
          comment: string | null
          cost: number | null
          created_at: string
          default_labour_qty: number | null
          description: string | null
          description2: string | null
          gst_free: boolean
          id: string
          imported_id: string | null
          item_code: string
          job_card_comment: string | null
          location: string | null
          location_id: string
          price2: number | null
          price3: number | null
          price4: number | null
          product_type: string
          qty_on_hand: number | null
          retail_price: number | null
          updated_at: string
        }
        Insert: {
          active?: boolean
          brand?: string | null
          comment?: string | null
          cost?: number | null
          created_at?: string
          default_labour_qty?: number | null
          description?: string | null
          description2?: string | null
          gst_free?: boolean
          id?: string
          imported_id?: string | null
          item_code: string
          job_card_comment?: string | null
          location?: string | null
          location_id?: string
          price2?: number | null
          price3?: number | null
          price4?: number | null
          product_type: string
          qty_on_hand?: number | null
          retail_price?: number | null
          updated_at?: string
        }
        Update: {
          active?: boolean
          brand?: string | null
          comment?: string | null
          cost?: number | null
          created_at?: string
          default_labour_qty?: number | null
          description?: string | null
          description2?: string | null
          gst_free?: boolean
          id?: string
          imported_id?: string | null
          item_code?: string
          job_card_comment?: string | null
          location?: string | null
          location_id?: string
          price2?: number | null
          price3?: number | null
          price4?: number | null
          product_type?: string
          qty_on_hand?: number | null
          retail_price?: number | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "products_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      staff: {
        Row: {
          active: boolean
          created_at: string
          full_name: string
          id: string
          role: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          full_name: string
          id: string
          role: string
        }
        Update: {
          active?: boolean
          created_at?: string
          full_name?: string
          id?: string
          role?: string
        }
        Relationships: []
      }
      staff_locations: {
        Row: {
          location_id: string
          staff_id: string
        }
        Insert: {
          location_id: string
          staff_id: string
        }
        Update: {
          location_id?: string
          staff_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "staff_locations_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "staff_locations_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicle_rego_history: {
        Row: {
          id: string
          rego: string
          rego_state: string | null
          replaced_at: string
          replaced_by: string | null
          vehicle_id: string
        }
        Insert: {
          id?: string
          rego: string
          rego_state?: string | null
          replaced_at?: string
          replaced_by?: string | null
          vehicle_id: string
        }
        Update: {
          id?: string
          rego?: string
          rego_state?: string | null
          replaced_at?: string
          replaced_by?: string | null
          vehicle_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "vehicle_rego_history_vehicle_id_fkey"
            columns: ["vehicle_id"]
            isOneToOne: false
            referencedRelation: "vehicles"
            referencedColumns: ["id"]
          },
        ]
      }
      vehicles: {
        Row: {
          body_type: string | null
          build_date: string | null
          colour: string | null
          created_at: string
          customer_id: string | null
          cylinders: number | null
          drive_type: string | null
          engine_code: string | null
          engine_number: string | null
          fleet_code: string | null
          fuel_type: string | null
          id: string
          imported_id: string | null
          key_code: string | null
          last_in_date: string | null
          last_service: string | null
          litres: number | null
          location_id: string
          make: string | null
          model: string | null
          model_code: string | null
          next_service: string | null
          next_service_km: number | null
          notes: string | null
          odometer: number | null
          radio_pin: string | null
          rego: string | null
          rego_renewal_date: string | null
          rego_state: string | null
          series: string | null
          service_interval: number | null
          service_reminder_sent_at: string | null
          transmission: string | null
          tyre_size: string | null
          updated_at: string
          vin: string | null
          year: number | null
        }
        Insert: {
          body_type?: string | null
          build_date?: string | null
          colour?: string | null
          created_at?: string
          customer_id?: string | null
          cylinders?: number | null
          drive_type?: string | null
          engine_code?: string | null
          engine_number?: string | null
          fleet_code?: string | null
          fuel_type?: string | null
          id?: string
          imported_id?: string | null
          key_code?: string | null
          last_in_date?: string | null
          last_service?: string | null
          litres?: number | null
          location_id?: string
          make?: string | null
          model?: string | null
          model_code?: string | null
          next_service?: string | null
          next_service_km?: number | null
          notes?: string | null
          odometer?: number | null
          radio_pin?: string | null
          rego?: string | null
          rego_renewal_date?: string | null
          rego_state?: string | null
          series?: string | null
          service_interval?: number | null
          service_reminder_sent_at?: string | null
          transmission?: string | null
          tyre_size?: string | null
          updated_at?: string
          vin?: string | null
          year?: number | null
        }
        Update: {
          body_type?: string | null
          build_date?: string | null
          colour?: string | null
          created_at?: string
          customer_id?: string | null
          cylinders?: number | null
          drive_type?: string | null
          engine_code?: string | null
          engine_number?: string | null
          fleet_code?: string | null
          fuel_type?: string | null
          id?: string
          imported_id?: string | null
          key_code?: string | null
          last_in_date?: string | null
          last_service?: string | null
          litres?: number | null
          location_id?: string
          make?: string | null
          model?: string | null
          model_code?: string | null
          next_service?: string | null
          next_service_km?: number | null
          notes?: string | null
          odometer?: number | null
          radio_pin?: string | null
          rego?: string | null
          rego_renewal_date?: string | null
          rego_state?: string | null
          series?: string | null
          service_interval?: number | null
          service_reminder_sent_at?: string | null
          transmission?: string | null
          tyre_size?: string | null
          updated_at?: string
          vin?: string | null
          year?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "vehicles_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "vehicles_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
      xero_settings: {
        Row: {
          key: string
          location_id: string
          note: string | null
          value: string
        }
        Insert: {
          key: string
          location_id?: string
          note?: string | null
          value: string
        }
        Update: {
          key?: string
          location_id?: string
          note?: string | null
          value?: string
        }
        Relationships: [
          {
            foreignKeyName: "xero_settings_location_id_fkey"
            columns: ["location_id"]
            isOneToOne: false
            referencedRelation: "locations"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      delete_test_document: { Args: { doc: string }; Returns: undefined }
      grant_current_branch: { Args: { new_staff: string }; Returns: undefined }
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const

