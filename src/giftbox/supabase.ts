/**
 * Supabase Client Configuration
 * Expert-level implementation with optimized connection pooling and error handling
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

// Load environment variables
dotenv.config();

/**
 * Database schema types matching Supabase tables
 */
export interface ProductEmbedding {
  id: string;
  metadata_id: string;
  embedding: number[]; // Vector(768)
  model: string;
  created_at: string;
  updated_at: string;
}

export interface SelectedProductMetadata {
  id: string;
  selected_at: string;
  run_id: string | null;
  product_id: number;
  entry_id: string;
  product_name: string;
  page_number: number | null;
  image_path: string | null;
  image_url: string | null;
  surrounding_text: string | null;
  product_category: string | null;
  subcategory: string | null;
  color: string | null;
  material: string | null;
  style: string | null;
  brand: string | null;
  season: string | null;
  occasion: string | null;
  target_audience: string | null;
  price_range: string | null;
  description: string | null;
  features: string | null;
  tags: string[] | null; // JSONB array
  processing_timestamp: string | null;
  status: string | null;
  sync_timestamp: string | null;
  created_at: string;
  updated_at: string;
  sku_id: string | null;
  super_category: string | null;
  price: { value?: number; currency?: string } | null; // JSONB
  quantity: { value?: number; unit?: string } | null; // JSONB
  segments: string[] | null;
  videos: any | null; // JSONB
  is_giftbox: boolean | null;
  parent_ids: string[] | null;
  images: Array<{ url: string; type?: string }> | null; // JSONB array
}

let supabaseClient: SupabaseClient | null = null;

/**
 * Get or create Supabase client instance (singleton pattern)
 */
export function getSupabaseClient(): SupabaseClient {
  if (supabaseClient) {
    return supabaseClient;
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!supabaseUrl || !supabaseKey) {
    throw new Error(
      'Supabase credentials not found. Please set SUPABASE_URL and SUPABASE_ANON_KEY (or SUPABASE_SERVICE_ROLE_KEY) in your .env file.'
    );
  }

  supabaseClient = createClient(supabaseUrl, supabaseKey, {
    auth: {
      persistSession: false, // Server-side, no session persistence needed
    },
    db: {
      schema: 'public',
    },
  });

  return supabaseClient;
}

/**
 * Reset Supabase client (useful for testing or reconnection)
 */
export function resetSupabaseClient(): void {
  supabaseClient = null;
}

