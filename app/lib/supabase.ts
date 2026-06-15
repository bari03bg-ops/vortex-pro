import { createClient } from '@supabase/supabase-js';

export type Database = {
  public: {
    Tables: {
      turbines: {
        Row: {
          id: string;
          name: string;
          status: 'active' | 'maintenance' | 'inactive';
          location: string;
          created_at: string;
        };
        Insert: {
          name: string;
          status?: 'active' | 'maintenance' | 'inactive';
          location: string;
        };
      };
      types_revision: {
        Row: {
          id: string;
          code: string;
          description: string;
          duration_days: number;
          created_at: string;
        };
        Insert: {
          code: string;
          description: string;
          duration_days: number;
        };
      };
      revisions: {
        Row: {
          id: string;
          turbine_id: string;
          type_revision_id: string;
          start_date: string;
          stop_date: string;
          status: 'planned' | 'in_progress' | 'completed';
          logistics_status: 'on_track' | 'delayed' | 'critical';
          created_at: string;
        };
        Insert: {
          turbine_id: string;
          type_revision_id: string;
          start_date: string;
          stop_date: string;
          status?: 'planned' | 'in_progress' | 'completed';
          logistics_status?: 'on_track' | 'delayed' | 'critical';
        };
      };
      pdr_besoins: {
        Row: {
          id: string;
          revision_id: string;
          pdr_id: string;
          quantity_required: number;
          created_at: string;
        };
        Insert: {
          revision_id: string;
          pdr_id: string;
          quantity_required: number;
        };
      };
      stock_pdr: {
        Row: {
          id: string;
          code: string;
          designation: string;
          quantity_available: number;
          restock_date: string | null;
          created_at: string;
        };
        Insert: {
          code: string;
          designation: string;
          quantity_available: number;
          restock_date?: string | null;
        };
      };
    };
  };
};

const supabaseUrl =
  process.env.NEXT_PUBLIC_SUPABASE_URL ||
  'https://zgrblqsecvtjihcmgnwp.supabase.co';
const supabaseAnonKey =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'sb_publishable_LhQenakpdTjSAcrsgs1jbw_jos-Jtso';

export const supabase = createClient<Database>(supabaseUrl, supabaseAnonKey);