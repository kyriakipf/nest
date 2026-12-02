// The Nest Supabase project. The publishable key is meant to be public:
// your data is protected by the database rules (only your household can read it).
window.NEST_CONFIG = {
  url: 'https://jdxqdarajxstjkqgaujr.supabase.co',
  key: 'sb_publishable_VFF3_JobAgG9riubFpDFvw_ihdLpP9f'
};
// names the individual apps expect
window.APP_CONFIG = { url: window.NEST_CONFIG.url, key: window.NEST_CONFIG.key };
window.CAT_CONFIG = { supabaseUrl: window.NEST_CONFIG.url, supabaseKey: window.NEST_CONFIG.key, names: {} };
