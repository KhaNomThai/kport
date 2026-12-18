export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2";
  };
  public: {
    Tables: {
      fx_rates: {
        Row: {
          fetched_at: string;
          pair: string;
          rate: number;
        };
        ComputedFields: never;
        Insert: {
          fetched_at?: string;
          pair: string;
          rate: number;
        };
        Update: {
          fetched_at?: string;
          pair?: string;
          rate?: number;
        };
        Relationships: [];
      };
      manual_prices: {
        Row: {
          prev_close: number | null;
          price: number;
          symbol: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          prev_close?: number | null;
          price: number;
          symbol: string;
          updated_at?: string;
          user_id?: string;
        };
        Update: {
          prev_close?: number | null;
          price?: number;
          symbol?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          created_at: string;
          user_id: string;
          username: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          user_id: string;
          username: string;
        };
        Update: {
          created_at?: string;
          user_id?: string;
          username?: string;
        };
        Relationships: [];
      };
      portfolios: {
        Row: {
          base_currency: string;
          created_at: string;
          id: string;
          ledger_version: number;
          name: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          base_currency?: string;
          created_at?: string;
          id?: string;
          ledger_version?: number;
          name: string;
          user_id?: string;
        };
        Update: {
          base_currency?: string;
          created_at?: string;
          id?: string;
          ledger_version?: number;
          name?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      quotes: {
        Row: {
          fetched_at: string;
          prev_close: number | null;
          price: number;
          symbol: string;
        };
        ComputedFields: never;
        Insert: {
          fetched_at?: string;
          prev_close?: number | null;
          price: number;
          symbol: string;
        };
        Update: {
          fetched_at?: string;
          prev_close?: number | null;
          price?: number;
          symbol?: string;
        };
        Relationships: [];
      };
      rate_limits: {
        Row: {
          hits: number;
          key: string;
          window_start: string;
        };
        ComputedFields: never;
        Insert: {
          hits?: number;
          key: string;
          window_start?: string;
        };
        Update: {
          hits?: number;
          key?: string;
          window_start?: string;
        };
        Relationships: [];
      };
      securities: {
        Row: {
          asset_type: string;
          exchange: string;
          name: string;
          sector: string;
          symbol: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          asset_type?: string;
          exchange?: string;
          name?: string;
          sector?: string;
          symbol: string;
          user_id?: string;
        };
        Update: {
          asset_type?: string;
          exchange?: string;
          name?: string;
          sector?: string;
          symbol?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      transactions: {
        Row: {
          created_at: string;
          fee_usd: number;
          id: string;
          import_hash: string | null;
          note: string | null;
          portfolio_id: string;
          price_usd: number;
          quantity: number;
          seq: number;
          symbol: string;
          trade_date: string;
          type: string;
          updated_at: string;
          usd_thb: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          fee_usd?: number;
          id?: string;
          import_hash?: string | null;
          note?: string | null;
          portfolio_id: string;
          price_usd: number;
          quantity: number;
          seq?: number;
          symbol: string;
          trade_date: string;
          type: string;
          updated_at?: string;
          usd_thb: number;
          user_id?: string;
        };
        Update: {
          created_at?: string;
          fee_usd?: number;
          id?: string;
          import_hash?: string | null;
          note?: string | null;
          portfolio_id?: string;
          price_usd?: number;
          quantity?: number;
          seq?: number;
          symbol?: string;
          trade_date?: string;
          type?: string;
          updated_at?: string;
          usd_thb?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "transactions_portfolio_id_user_id_fkey";
            columns: ["portfolio_id", "user_id"];
            isOneToOne: false;
            referencedRelation: "portfolios";
            referencedColumns: ["id", "user_id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      hit_rate_limit: {
        Args: { p_key: string; p_max: number; p_window_seconds: number };
        Returns: boolean;
      };
      write_ledger: {
        Args: {
          p_delete_ids?: string[];
          p_portfolio_id: string;
          p_rows?: Json;
          p_version: number;
        };
        Returns: number;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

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
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    Enums: {},
  },
} as const;
