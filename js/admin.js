// Shared admin-dashboard scaffolding: the topbar/nav shell and the
// sign-in guard every admin page (except login.html) runs on load.
(function () {
  var NAV_ITEMS = [
    { href: 'index.html', label: 'Dashboard', key: 'dashboard' },
    { href: 'contacts.html', label: 'Contacts', key: 'contacts' },
    { href: 'groups.html', label: 'Groups', key: 'groups' },
    { href: 'communication.html', label: 'Communication Center', key: 'communication' },
    { href: 'qr-code.html', label: 'QR Code', key: 'qr' },
    { href: 'settings.html', label: 'Settings', key: 'settings' },
  ];

  function mountAdminShell(mountEl, activePage) {
    var navHtml = NAV_ITEMS.map(function (item) {
      return '<a href="' + item.href + '"' + (item.key === activePage ? ' class="active"' : '') + '>' + item.label + '</a>';
    }).join('');

    mountEl.innerHTML =
      '<div class="sc-admin-topbar sc-no-print">' +
      '<img src="../images/shiloh-logo.jpg" alt="">' +
      '<span class="sc-brand">Shiloh Connect &middot; Admin</span>' +
      '<span class="sc-spacer"></span>' +
      '<a href="#" id="sc-signout-link" class="sc-signout">Sign Out</a>' +
      '</div>' +
      '<nav class="sc-admin-nav sc-no-print">' + navHtml + '</nav>';

    mountEl.querySelector('#sc-signout-link').addEventListener('click', function (event) {
      event.preventDefault();
      window.shilohConnect.data.signOut().then(function () {
        window.location.href = 'login.html';
      });
    });
  }

  // Every admin page except login.html calls this once on load. It checks
  // Supabase config + session, shows the shell/nav, un-hides the page's
  // #sc-admin-app container, then runs the page's own load logic.
  async function bootstrapAdminPage(activePage, onReady) {
    var setupContainer = document.getElementById('sc-setup-container');
    if (!window.shilohConnect.isConfigured) {
      if (setupContainer) window.shilohConnect.renderSetupNotice(setupContainer);
      return;
    }

    var session;
    try {
      session = await window.shilohConnect.data.getSession();
    } catch (err) {
      console.error(err);
      session = null;
    }

    if (!session) {
      window.location.replace('login.html');
      return;
    }

    var mount = document.getElementById('sc-shell-mount');
    if (mount) {
      mountAdminShell(mount, activePage);
      window.shilohConnect.data.applyBrandingLogo('img.sc-logo, .sc-admin-topbar img').catch(function () {});
    }

    var app = document.getElementById('sc-admin-app');
    if (app) app.hidden = false;

    if (typeof onReady === 'function') {
      try {
        await onReady(session);
      } catch (err) {
        console.error(err);
      }
    }
  }

  window.shilohConnect = window.shilohConnect || {};
  window.shilohConnect.mountAdminShell = mountAdminShell;
  window.shilohConnect.bootstrapAdminPage = bootstrapAdminPage;
})();
