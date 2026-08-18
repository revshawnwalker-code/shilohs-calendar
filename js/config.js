// ============================================================================
// Shiloh Connect configuration
//
// Fill in SUPABASE_URL and SUPABASE_ANON_KEY after creating your free
// Supabase project and running sql/schema.sql — see SUPABASE_SETUP.md in the
// repo root for the full step-by-step walkthrough.
//
// The anon key is meant to be public: it's a restricted, publishable key
// designed to ship in client-side code, and every table it can reach is
// locked down by Row Level Security policies (see sql/schema.sql). It is
// NOT the same as your Supabase service_role key, which must never appear
// in this file or anywhere in this repository.
// ============================================================================
window.SHILOH_CONNECT_CONFIG = {
  SUPABASE_URL: '',
  SUPABASE_ANON_KEY: '',

  CHURCH_NAME: 'Shiloh Baptist Church of Scranton',
  PASTOR_NAME: 'Pastor Shawn Walker',
  WEBSITE_URL: 'https://revshawnwalker-code.github.io/shilohs-calendar/',
  SIGNUP_URL: 'https://revshawnwalker-code.github.io/shilohs-calendar/connect/',
};
