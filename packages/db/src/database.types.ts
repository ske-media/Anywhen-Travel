// Généré par packages/db/scripts/gen-types.ts (format `supabase gen types`). Ne pas modifier à la main.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      airports: {
        Row: {
          city: string;
          city_code: string | null;
          country: string;
          iata: string;
          is_active: boolean;
          lat: number;
          lon: number;
          name: string;
          region: string | null;
          size: number;
          timezone: string;
        };
        Insert: {
          city: string;
          city_code?: string | null;
          country: string;
          iata: string;
          is_active?: boolean;
          lat: number;
          lon: number;
          name: string;
          region?: string | null;
          size?: number;
          timezone: string;
        };
        Update: {
          city?: string;
          city_code?: string | null;
          country?: string;
          iata?: string;
          is_active?: boolean;
          lat?: number;
          lon?: number;
          name?: string;
          region?: string | null;
          size?: number;
          timezone?: string;
        };
        Relationships: [];
      };
      alert_events: {
        Row: {
          alert_id: string | null;
          channel: string | null;
          id: number;
          itinerary: NonNullable<Json>;
          sent_at: string | null;
          total_cents: number;
        };
        Insert: {
          alert_id?: string | null;
          channel?: string | null;
          id?: number;
          itinerary: NonNullable<Json>;
          sent_at?: string | null;
          total_cents: number;
        };
        Update: {
          alert_id?: string | null;
          channel?: string | null;
          id?: number;
          itinerary?: NonNullable<Json>;
          sent_at?: string | null;
          total_cents?: number;
        };
        Relationships: [
          {
            foreignKeyName: "alert_events_alert_id_fkey";
            columns: ["alert_id"];
            isOneToOne: false;
            referencedRelation: "alerts";
            referencedColumns: ["id"];
          },
        ];
      };
      alerts: {
        Row: {
          channels: string[];
          constraints: NonNullable<Json>;
          created_at: string;
          frequency: string;
          id: string;
          is_active: boolean;
          last_best_cents: number | null;
          last_sent_at: string | null;
          name: string;
          raw_query: string | null;
          threshold: NonNullable<Json>;
          user_id: string;
        };
        Insert: {
          channels?: string[];
          constraints: NonNullable<Json>;
          created_at?: string;
          frequency?: string;
          id?: string;
          is_active?: boolean;
          last_best_cents?: number | null;
          last_sent_at?: string | null;
          name: string;
          raw_query?: string | null;
          threshold: NonNullable<Json>;
          user_id: string;
        };
        Update: {
          channels?: string[];
          constraints?: NonNullable<Json>;
          created_at?: string;
          frequency?: string;
          id?: string;
          is_active?: boolean;
          last_best_cents?: number | null;
          last_sent_at?: string | null;
          name?: string;
          raw_query?: string | null;
          threshold?: NonNullable<Json>;
          user_id?: string;
        };
        Relationships: [];
      };
      baggage_fees: {
        Row: {
          cabin_fee_cents: number;
          carrier: string;
          checked_fee_cents: number;
          source_url: string | null;
          verified_at: string | null;
        };
        Insert: {
          cabin_fee_cents?: number;
          carrier: string;
          checked_fee_cents: number;
          source_url?: string | null;
          verified_at?: string | null;
        };
        Update: {
          cabin_fee_cents?: number;
          carrier?: string;
          checked_fee_cents?: number;
          source_url?: string | null;
          verified_at?: string | null;
        };
        Relationships: [];
      };
      cabin_products: {
        Row: {
          aircraft: string;
          cabin: string;
          carrier: string;
          comfort_score: number | null;
          direct_aisle: boolean | null;
          door: boolean | null;
          lie_flat: boolean | null;
          seat_pitch_in: number | null;
          wifi: boolean | null;
        };
        Insert: {
          aircraft: string;
          cabin: string;
          carrier: string;
          comfort_score?: number | null;
          direct_aisle?: boolean | null;
          door?: boolean | null;
          lie_flat?: boolean | null;
          seat_pitch_in?: number | null;
          wifi?: boolean | null;
        };
        Update: {
          aircraft?: string;
          cabin?: string;
          carrier?: string;
          comfort_score?: number | null;
          direct_aisle?: boolean | null;
          door?: boolean | null;
          lie_flat?: boolean | null;
          seat_pitch_in?: number | null;
          wifi?: boolean | null;
        };
        Relationships: [];
      };
      cluster_airports: {
        Row: {
          cluster_id: string;
          iata: string;
        };
        Insert: {
          cluster_id: string;
          iata: string;
        };
        Update: {
          cluster_id?: string;
          iata?: string;
        };
        Relationships: [
          {
            foreignKeyName: "cluster_airports_cluster_id_fkey";
            columns: ["cluster_id"];
            isOneToOne: false;
            referencedRelation: "clusters";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "cluster_airports_iata_fkey";
            columns: ["iata"];
            isOneToOne: false;
            referencedRelation: "airports";
            referencedColumns: ["iata"];
          },
        ];
      };
      clusters: {
        Row: {
          home_iata: string;
          id: string;
          name: string;
        };
        Insert: {
          home_iata: string;
          id: string;
          name: string;
        };
        Update: {
          home_iata?: string;
          id?: string;
          name?: string;
        };
        Relationships: [
          {
            foreignKeyName: "clusters_home_iata_fkey";
            columns: ["home_iata"];
            isOneToOne: false;
            referencedRelation: "airports";
            referencedColumns: ["iata"];
          },
        ];
      };
      connected_accounts: {
        Row: {
          access_token_enc: string;
          expires_at: string | null;
          provider: string;
          refresh_token_enc: string | null;
          user_id: string;
        };
        Insert: {
          access_token_enc: string;
          expires_at?: string | null;
          provider: string;
          refresh_token_enc?: string | null;
          user_id: string;
        };
        Update: {
          access_token_enc?: string;
          expires_at?: string | null;
          provider?: string;
          refresh_token_enc?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      destinations_meta: {
        Row: {
          best_months: number[] | null;
          city_code: string;
          country: string;
          daily_cost_cents: number | null;
          hero_image_url: string | null;
          tags: string[];
          updated_at: string;
        };
        Insert: {
          best_months?: number[] | null;
          city_code: string;
          country: string;
          daily_cost_cents?: number | null;
          hero_image_url?: string | null;
          tags?: string[];
          updated_at?: string;
        };
        Update: {
          best_months?: number[] | null;
          city_code?: string;
          country?: string;
          daily_cost_cents?: number | null;
          hero_image_url?: string | null;
          tags?: string[];
          updated_at?: string;
        };
        Relationships: [];
      };
      explore_matrix: {
        Row: {
          best_itinerary: NonNullable<Json>;
          best_total_cents: number;
          cabin: Database["public"]["Enums"]["cabin"];
          cluster_id: string;
          computed_at: string;
          deal_score: number | null;
          dest_city: string;
          month: string;
          stay_bucket: number;
        };
        Insert: {
          best_itinerary: NonNullable<Json>;
          best_total_cents: number;
          cabin: Database["public"]["Enums"]["cabin"];
          cluster_id: string;
          computed_at?: string;
          deal_score?: number | null;
          dest_city: string;
          month: string;
          stay_bucket: number;
        };
        Update: {
          best_itinerary?: NonNullable<Json>;
          best_total_cents?: number;
          cabin?: Database["public"]["Enums"]["cabin"];
          cluster_id?: string;
          computed_at?: string;
          deal_score?: number | null;
          dest_city?: string;
          month?: string;
          stay_bucket?: number;
        };
        Relationships: [
          {
            foreignKeyName: "explore_matrix_cluster_id_fkey";
            columns: ["cluster_id"];
            isOneToOne: false;
            referencedRelation: "clusters";
            referencedColumns: ["id"];
          },
        ];
      };
      fare_history: {
        Row: {
          cabin: Database["public"]["Enums"]["cabin"];
          lead_bucket: number;
          min_cents: number | null;
          month: number;
          n: number;
          p05: number | null;
          p10: number | null;
          p25: number | null;
          p50: number | null;
          p75: number | null;
          route_key: string;
          route_level: number;
          trip_type: string;
          updated_at: string;
        };
        Insert: {
          cabin: Database["public"]["Enums"]["cabin"];
          lead_bucket: number;
          min_cents?: number | null;
          month: number;
          n: number;
          p05?: number | null;
          p10?: number | null;
          p25?: number | null;
          p50?: number | null;
          p75?: number | null;
          route_key: string;
          route_level: number;
          trip_type: string;
          updated_at?: string;
        };
        Update: {
          cabin?: Database["public"]["Enums"]["cabin"];
          lead_bucket?: number;
          min_cents?: number | null;
          month?: number;
          n?: number;
          p05?: number | null;
          p10?: number | null;
          p25?: number | null;
          p50?: number | null;
          p75?: number | null;
          route_key?: string;
          route_level?: number;
          trip_type?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      fare_quotes: {
        Row: {
          arrive_day_offset: number | null;
          arrive_time: string | null;
          baggage_included: boolean | null;
          cabin: Database["public"]["Enums"]["cabin"];
          carriers: string[];
          depart_date: string;
          depart_time: string | null;
          destination: string;
          duration_min: number | null;
          expires_at: string;
          id: number;
          market: string | null;
          observed_at: string;
          orig_currency: string;
          orig_price: number;
          origin: string;
          price_cents: number;
          return_date: string | null;
          segments: Json | null;
          source: Database["public"]["Enums"]["fare_source"];
          source_ref: string | null;
          stops: number;
          verified: boolean;
        };
        Insert: {
          arrive_day_offset?: number | null;
          arrive_time?: string | null;
          baggage_included?: boolean | null;
          cabin?: Database["public"]["Enums"]["cabin"];
          carriers?: string[];
          depart_date: string;
          depart_time?: string | null;
          destination: string;
          duration_min?: number | null;
          expires_at: string;
          id?: number;
          market?: string | null;
          observed_at?: string;
          orig_currency: string;
          orig_price: number;
          origin: string;
          price_cents: number;
          return_date?: string | null;
          segments?: Json | null;
          source: Database["public"]["Enums"]["fare_source"];
          source_ref?: string | null;
          stops?: number;
          verified?: boolean;
        };
        Update: {
          arrive_day_offset?: number | null;
          arrive_time?: string | null;
          baggage_included?: boolean | null;
          cabin?: Database["public"]["Enums"]["cabin"];
          carriers?: string[];
          depart_date?: string;
          depart_time?: string | null;
          destination?: string;
          duration_min?: number | null;
          expires_at?: string;
          id?: number;
          market?: string | null;
          observed_at?: string;
          orig_currency?: string;
          orig_price?: number;
          origin?: string;
          price_cents?: number;
          return_date?: string | null;
          segments?: Json | null;
          source?: Database["public"]["Enums"]["fare_source"];
          source_ref?: string | null;
          stops?: number;
          verified?: boolean;
        };
        Relationships: [];
      };
      fifth_freedom_routes: {
        Row: {
          aircraft: string | null;
          business_product: string | null;
          carrier: string;
          destination: string;
          id: number;
          origin: string;
          source_url: string;
          verified_at: string;
        };
        Insert: {
          aircraft?: string | null;
          business_product?: string | null;
          carrier: string;
          destination: string;
          id?: number;
          origin: string;
          source_url: string;
          verified_at: string;
        };
        Update: {
          aircraft?: string | null;
          business_product?: string | null;
          carrier?: string;
          destination?: string;
          id?: number;
          origin?: string;
          source_url?: string;
          verified_at?: string;
        };
        Relationships: [];
      };
      fx_rates: {
        Row: {
          currency: string;
          date: string;
          rate_to_chf: number;
        };
        Insert: {
          currency: string;
          date: string;
          rate_to_chf: number;
        };
        Update: {
          currency?: string;
          date?: string;
          rate_to_chf?: number;
        };
        Relationships: [];
      };
      ground_links: {
        Row: {
          currency: string;
          duration_min: number;
          from_code: string;
          id: number;
          mode: string;
          price_cents: number | null;
          source: string;
          to_code: string;
          updated_at: string;
        };
        Insert: {
          currency?: string;
          duration_min: number;
          from_code: string;
          id?: number;
          mode: string;
          price_cents?: number | null;
          source: string;
          to_code: string;
          updated_at?: string;
        };
        Update: {
          currency?: string;
          duration_min?: number;
          from_code?: string;
          id?: number;
          mode?: string;
          price_cents?: number | null;
          source?: string;
          to_code?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      outbound_clicks: {
        Row: {
          clicked_at: string;
          id: number;
          partner: string;
          search_id: string | null;
          total_cents: number | null;
          url: string;
          user_id: string | null;
        };
        Insert: {
          clicked_at?: string;
          id?: number;
          partner: string;
          search_id?: string | null;
          total_cents?: number | null;
          url: string;
          user_id?: string | null;
        };
        Update: {
          clicked_at?: string;
          id?: number;
          partner?: string;
          search_id?: string | null;
          total_cents?: number | null;
          url?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          bags: NonNullable<Json>;
          created_at: string;
          currency: string;
          display_name: string | null;
          extra_origins: string[];
          ground_modes: string[];
          home_cluster: string | null;
          locale: string;
          loyalty: NonNullable<Json>;
          max_ground_min: number;
          nationalities: string[];
          plan: string;
          prefs: NonNullable<Json>;
          stripe_customer_id: string | null;
          user_id: string;
        };
        Insert: {
          bags?: NonNullable<Json>;
          created_at?: string;
          currency?: string;
          display_name?: string | null;
          extra_origins?: string[];
          ground_modes?: string[];
          home_cluster?: string | null;
          locale?: string;
          loyalty?: NonNullable<Json>;
          max_ground_min?: number;
          nationalities?: string[];
          plan?: string;
          prefs?: NonNullable<Json>;
          stripe_customer_id?: string | null;
          user_id: string;
        };
        Update: {
          bags?: NonNullable<Json>;
          created_at?: string;
          currency?: string;
          display_name?: string | null;
          extra_origins?: string[];
          ground_modes?: string[];
          home_cluster?: string | null;
          locale?: string;
          loyalty?: NonNullable<Json>;
          max_ground_min?: number;
          nationalities?: string[];
          plan?: string;
          prefs?: NonNullable<Json>;
          stripe_customer_id?: string | null;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_home_cluster_fkey";
            columns: ["home_cluster"];
            isOneToOne: false;
            referencedRelation: "clusters";
            referencedColumns: ["id"];
          },
        ];
      };
      provider_usage: {
        Row: {
          calls: number;
          cost_micro_chf: number;
          day: string;
          provider: string;
        };
        Insert: {
          calls?: number;
          cost_micro_chf?: number;
          day: string;
          provider: string;
        };
        Update: {
          calls?: number;
          cost_micro_chf?: number;
          day?: string;
          provider?: string;
        };
        Relationships: [];
      };
      saved_trips: {
        Row: {
          created_at: string;
          id: string;
          itinerary: NonNullable<Json>;
          note: string | null;
          user_id: string;
        };
        Insert: {
          created_at?: string;
          id?: string;
          itinerary: NonNullable<Json>;
          note?: string | null;
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          itinerary?: NonNullable<Json>;
          note?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      search_results: {
        Row: {
          deal_score: number | null;
          itinerary: NonNullable<Json>;
          rank: number;
          search_id: string;
          status: string;
          total_cents: number;
          updated_at: string;
        };
        Insert: {
          deal_score?: number | null;
          itinerary: NonNullable<Json>;
          rank: number;
          search_id: string;
          status?: string;
          total_cents: number;
          updated_at?: string;
        };
        Update: {
          deal_score?: number | null;
          itinerary?: NonNullable<Json>;
          rank?: number;
          search_id?: string;
          status?: string;
          total_cents?: number;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "search_results_search_id_fkey";
            columns: ["search_id"];
            isOneToOne: false;
            referencedRelation: "searches";
            referencedColumns: ["id"];
          },
        ];
      };
      searches: {
        Row: {
          constraints: NonNullable<Json>;
          created_at: string;
          id: string;
          live_calls_used: number;
          mode: string;
          raw_query: string | null;
          status: string;
          user_id: string | null;
        };
        Insert: {
          constraints: NonNullable<Json>;
          created_at?: string;
          id?: string;
          live_calls_used?: number;
          mode: string;
          raw_query?: string | null;
          status?: string;
          user_id?: string | null;
        };
        Update: {
          constraints?: NonNullable<Json>;
          created_at?: string;
          id?: string;
          live_calls_used?: number;
          mode?: string;
          raw_query?: string | null;
          status?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      smart_hubs: {
        Row: {
          cabin: string;
          cluster_id: string;
          computed_at: string;
          dest_region: string;
          discount: number;
          hub_iata: string;
        };
        Insert: {
          cabin: string;
          cluster_id: string;
          computed_at?: string;
          dest_region: string;
          discount: number;
          hub_iata: string;
        };
        Update: {
          cabin?: string;
          cluster_id?: string;
          computed_at?: string;
          dest_region?: string;
          discount?: number;
          hub_iata?: string;
        };
        Relationships: [
          {
            foreignKeyName: "smart_hubs_cluster_id_fkey";
            columns: ["cluster_id"];
            isOneToOne: false;
            referencedRelation: "clusters";
            referencedColumns: ["id"];
          },
        ];
      };
      stopover_rules: {
        Row: {
          cabins: string[];
          carrier: string;
          conditions: string | null;
          extra_cost_cents: number;
          hub_iata: string;
          id: number;
          max_nights: number;
          source_url: string;
          verified_at: string;
        };
        Insert: {
          cabins?: string[];
          carrier: string;
          conditions?: string | null;
          extra_cost_cents?: number;
          hub_iata: string;
          id?: number;
          max_nights: number;
          source_url: string;
          verified_at: string;
        };
        Update: {
          cabins?: string[];
          carrier?: string;
          conditions?: string | null;
          extra_cost_cents?: number;
          hub_iata?: string;
          id?: number;
          max_nights?: number;
          source_url?: string;
          verified_at?: string;
        };
        Relationships: [];
      };
      visa_rules: {
        Row: {
          country: string;
          entry: string;
          max_days: number | null;
          nationality: string;
          source_url: string | null;
          transit_airside: string;
          verified_at: string | null;
        };
        Insert: {
          country: string;
          entry: string;
          max_days?: number | null;
          nationality: string;
          source_url?: string | null;
          transit_airside: string;
          verified_at?: string | null;
        };
        Update: {
          country?: string;
          entry?: string;
          max_days?: number | null;
          nationality?: string;
          source_url?: string | null;
          transit_airside?: string;
          verified_at?: string | null;
        };
        Relationships: [];
      };
    };
    Views: { [_ in never]: never };
    Functions: { [_ in never]: never };
    Enums: {
      cabin: "economy" | "premium" | "business" | "first";
      fare_source: "travelpayouts" | "serpapi" | "seats_aero" | "duffel" | "manual";
    };
    CompositeTypes: { [_ in never]: never };
  };
};

type PublicSchema = Database["public"];

export type Tables<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Row"];
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"];
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T];

export const Constants = {
  public: {
    Enums: {
      cabin: ["economy","premium","business","first"],
      fare_source: ["travelpayouts","serpapi","seats_aero","duffel","manual"],
    },
  },
} as const;
