// Initializes the shared Supabase client used by every Shiloh Connect page.
// Load order matters: vendor/supabase.js, then js/config.js, then this file.
(function () {
  var cfg = window.SHILOH_CONNECT_CONFIG || {};
  var isConfigured = Boolean(cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY);

  window.shilohConnect = window.shilohConnect || {};
  window.shilohConnect.config = cfg;
  window.shilohConnect.isConfigured = isConfigured;
  window.shilohConnect.client = isConfigured
    ? supabase.createClient(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY)
    : null;

  // Renders a friendly "not set up yet" notice in place of a page's normal
  // content. Every page checks isConfigured before touching the client.
  window.shilohConnect.renderSetupNotice = function (container) {
    if (!container) return;
    container.innerHTML =
      '<div class="setup-banner">' +
      '<strong>Setup needed.</strong> Shiloh Connect isn’t connected to a database yet. ' +
      'An administrator needs to create a free Supabase project and fill in the two values in ' +
      '<code>js/config.js</code>. See <code>SUPABASE_SETUP.md</code> in the project for step-by-step instructions.' +
      '</div>';
  };
})();
