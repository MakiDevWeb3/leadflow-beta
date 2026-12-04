import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const configured = Boolean(url && key && !url.includes("YOUR_PROJECT") && !key.includes("YOUR_SUPABASE"));
export const supabase = configured ? createClient(url!, key!, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
}) : null;

export type Profile = { id: string; email: string | null; full_name: string | null; role: "admin" | "rep" };
export type Lead = {
  id: string; company: string; contact_name: string; email: string | null; phone: string | null;
  service: string; estimated_value: number; source: string; status: string; notes: string | null;
  assigned_to: string; created_at: string; updated_at: string;
};
export const money = (n: number) => new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n || 0);
export const statusLabel: Record<string,string> = {
  new: "Nouveau", contacted: "Contacté", qualified: "Qualifié", handed_off: "Transmis au dirigeant",
  won: "Gagné", lost: "Perdu"
};
export const statuses = ["new","contacted","qualified","handed_off","won","lost"];
