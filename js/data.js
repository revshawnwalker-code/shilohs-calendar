// Shiloh Connect data layer.
//
// Every page talks to Supabase only through the functions in this file
// instead of calling the client directly. That keeps the query logic in one
// place and means swapping or extending the backend later (e.g. adding a
// second data source) only touches this file.
(function () {
  function client() {
    if (!window.shilohConnect || !window.shilohConnect.client) {
      throw new Error('Shiloh Connect is not configured yet.');
    }
    return window.shilohConnect.client;
  }

  // Strips characters that would break a PostgREST filter string.
  function sanitizeSearchTerm(term) {
    return String(term || '').replace(/[,()%]/g, ' ').trim();
  }

  function startOfMonthIso() {
    var d = new Date();
    return new Date(d.getFullYear(), d.getMonth(), 1).toISOString();
  }

  var data = {
    // ---------------------------------------------------------------- auth
    async signIn(email, password) {
      var { data, error } = await client().auth.signInWithPassword({ email: email, password: password });
      if (error) throw error;
      return data;
    },

    async signOut() {
      var { error } = await client().auth.signOut();
      if (error) throw error;
    },

    async getSession() {
      var { data, error } = await client().auth.getSession();
      if (error) throw error;
      return data.session;
    },

    onAuthStateChange(callback) {
      return client().auth.onAuthStateChange(callback);
    },

    // ------------------------------------------------------------ contacts
    async listContacts(options) {
      options = options || {};
      var sortBy = options.sortBy || 'date_added';
      var ascending = options.ascending || false;
      var q = client().from('contacts').select('*').order(sortBy, { ascending: ascending });

      var term = sanitizeSearchTerm(options.search);
      if (term) {
        var like = '%' + term + '%';
        q = q.or(
          ['first_name.ilike.' + like, 'last_name.ilike.' + like, 'email.ilike.' + like, 'phone.ilike.' + like].join(',')
        );
      }

      var { data, error } = await q;
      if (error) throw error;
      return data;
    },

    async getContact(id) {
      var { data, error } = await client().from('contacts').select('*').eq('id', id).single();
      if (error) throw error;
      return data;
    },

    async createContact(contact) {
      var { data, error } = await client()
        .from('contacts')
        .insert({
          first_name: contact.firstName,
          last_name: contact.lastName,
          email: contact.email || null,
          phone: contact.phone || null,
          email_opt_in: Boolean(contact.emailOptIn),
          sms_opt_in: Boolean(contact.smsOptIn),
          email_consent_at: contact.emailOptIn ? new Date().toISOString() : null,
          sms_consent_at: contact.smsOptIn ? new Date().toISOString() : null,
          source: contact.source || 'Manually Added',
          status: contact.status || 'Active',
          notes: contact.notes || null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async updateContact(id, patch) {
      var row = {};
      if (patch.firstName !== undefined) row.first_name = patch.firstName;
      if (patch.lastName !== undefined) row.last_name = patch.lastName;
      if (patch.email !== undefined) row.email = patch.email || null;
      if (patch.phone !== undefined) row.phone = patch.phone || null;
      if (patch.emailOptIn !== undefined) row.email_opt_in = Boolean(patch.emailOptIn);
      if (patch.smsOptIn !== undefined) row.sms_opt_in = Boolean(patch.smsOptIn);
      if (patch.status !== undefined) row.status = patch.status;
      if (patch.notes !== undefined) row.notes = patch.notes || null;
      row.updated_at = new Date().toISOString();

      var { data, error } = await client().from('contacts').update(row).eq('id', id).select().single();
      if (error) throw error;
      return data;
    },

    async deleteContact(id) {
      var { error } = await client().from('contacts').delete().eq('id', id);
      if (error) throw error;
    },

    async getStats() {
      var c = client();
      var [{ count: total }, { count: emailSubs }, { count: smsSubs }, { count: newThisMonth }] = await Promise.all([
        c.from('contacts').select('*', { count: 'exact', head: true }),
        c.from('contacts').select('*', { count: 'exact', head: true }).eq('email_opt_in', true),
        c.from('contacts').select('*', { count: 'exact', head: true }).eq('sms_opt_in', true),
        c.from('contacts').select('*', { count: 'exact', head: true }).gte('date_added', startOfMonthIso()),
      ]);
      return { total: total || 0, emailSubs: emailSubs || 0, smsSubs: smsSubs || 0, newThisMonth: newThisMonth || 0 };
    },

    // -------------------------------------------------------------- groups
    async listGroups() {
      var { data, error } = await client().from('groups').select('*').order('name', { ascending: true });
      if (error) throw error;
      return data;
    },

    async createGroup(name, description) {
      var { data, error } = await client()
        .from('groups')
        .insert({ name: name, description: description || null })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async deleteGroup(id) {
      var { error } = await client().from('groups').delete().eq('id', id);
      if (error) throw error;
    },

    async getGroupMemberCounts() {
      var { data, error } = await client().from('contact_groups').select('group_id');
      if (error) throw error;
      var counts = {};
      (data || []).forEach(function (row) {
        counts[row.group_id] = (counts[row.group_id] || 0) + 1;
      });
      return counts;
    },

    async getContactGroupIds(contactId) {
      var { data, error } = await client().from('contact_groups').select('group_id').eq('contact_id', contactId);
      if (error) throw error;
      return (data || []).map(function (row) {
        return row.group_id;
      });
    },

    async setContactGroups(contactId, groupIds) {
      var c = client();
      var { error: delErr } = await c.from('contact_groups').delete().eq('contact_id', contactId);
      if (delErr) throw delErr;
      if (groupIds && groupIds.length) {
        var rows = groupIds.map(function (groupId) {
          return { contact_id: contactId, group_id: groupId };
        });
        var { error: insErr } = await c.from('contact_groups').insert(rows);
        if (insErr) throw insErr;
      }
    },

    async listGroupMembers(groupId) {
      var { data, error } = await client()
        .from('contact_groups')
        .select('contact_id, contacts(*)')
        .eq('group_id', groupId);
      if (error) throw error;
      return (data || []).map(function (row) {
        return row.contacts;
      });
    },

    // ------------------------------------------------------------ messages
    async listMessages() {
      var { data, error } = await client().from('messages').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return data;
    },

    async logMessage(message) {
      var session = await this.getSession();
      var { data, error } = await client()
        .from('messages')
        .insert({
          channel: message.channel,
          audience_type: message.audienceType,
          audience_group_id: message.audienceGroupId || null,
          audience_contact_ids: message.audienceContactIds || null,
          subject: message.subject || null,
          body: message.body,
          status: 'not_sent',
          recipient_count: message.recipientCount || null,
          created_by: session ? session.user.id : null,
        })
        .select()
        .single();
      if (error) throw error;
      return data;
    },

    async countAudience(audienceType, groupId, contactIds) {
      var c = client();
      if (audienceType === 'everyone') {
        var { count } = await c.from('contacts').select('*', { count: 'exact', head: true }).eq('status', 'Active');
        return count || 0;
      }
      if (audienceType === 'email_subscribers') {
        var { count: ec } = await c
          .from('contacts')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'Active')
          .eq('email_opt_in', true);
        return ec || 0;
      }
      if (audienceType === 'sms_subscribers') {
        var { count: sc } = await c
          .from('contacts')
          .select('*', { count: 'exact', head: true })
          .eq('status', 'Active')
          .eq('sms_opt_in', true);
        return sc || 0;
      }
      if (audienceType === 'custom_group' && groupId) {
        var { count: gc } = await c.from('contact_groups').select('*', { count: 'exact', head: true }).eq('group_id', groupId);
        return gc || 0;
      }
      if (audienceType === 'specific' && contactIds) {
        return contactIds.length;
      }
      return 0;
    },

    // ------------------------------------------------------------ settings
    async getSettings() {
      var { data, error } = await client().from('settings').select('*');
      if (error) throw error;
      var out = {};
      (data || []).forEach(function (row) {
        out[row.key] = row.value;
      });
      return out;
    },

    async updateSetting(key, value) {
      var { error } = await client()
        .from('settings')
        .upsert({ key: key, value: value, updated_at: new Date().toISOString() });
      if (error) throw error;
    },

    async getChurchInfo() {
      var settings = await this.getSettings();
      return settings.church_info || {};
    },

    async saveChurchInfo(patch) {
      var current = await this.getChurchInfo();
      var merged = Object.assign({}, current, patch);
      await this.updateSetting('church_info', merged);
      return merged;
    },

    // Swaps any <img class="sc-logo"> (or the given selector) on the page
    // for the church's uploaded logo, if one has been set in Settings.
    // Safe to call on anonymous public pages — settings are public-readable.
    async applyBrandingLogo(selector) {
      try {
        var info = await this.getChurchInfo();
        if (info.logo_url) {
          document.querySelectorAll(selector || 'img.sc-logo').forEach(function (img) {
            img.src = info.logo_url;
          });
        }
        return info;
      } catch (err) {
        console.error(err);
        return {};
      }
    },

    async uploadLogo(file) {
      var c = client();
      var ext = (file.name.split('.').pop() || 'png').toLowerCase();
      var path = 'logo-' + Date.now() + '.' + ext;
      var { error: upErr } = await c.storage.from('branding').upload(path, file, { upsert: true });
      if (upErr) throw upErr;
      var { data } = c.storage.from('branding').getPublicUrl(path);
      return data.publicUrl;
    },

    // ------------------------------------------------- public signup flow
    async submitSignup(entry) {
      var { data, error } = await client().rpc('submit_shiloh_connect_signup', {
        p_first_name: entry.firstName,
        p_last_name: entry.lastName,
        p_email: entry.email || null,
        p_phone: entry.phone || null,
        p_email_opt_in: Boolean(entry.emailOptIn),
        p_sms_opt_in: Boolean(entry.smsOptIn),
      });
      if (error) throw error;
      return data;
    },

    async updatePreferences(prefs) {
      var { error } = await client().rpc('update_shiloh_connect_preferences', {
        p_token: prefs.token || null,
        p_email: prefs.email || null,
        p_phone: prefs.phone || null,
        p_email_opt_in: prefs.emailOptIn === undefined ? null : prefs.emailOptIn,
        p_sms_opt_in: prefs.smsOptIn === undefined ? null : prefs.smsOptIn,
        p_unsubscribe_all: Boolean(prefs.unsubscribeAll),
      });
      if (error) throw error;
    },
  };

  window.shilohConnect = window.shilohConnect || {};
  window.shilohConnect.data = data;

  // CSV export helper — used by the Contacts page.
  window.shilohConnect.contactsToCsv = function (contacts) {
    var headers = [
      'Contact ID',
      'First Name',
      'Last Name',
      'Email',
      'Phone',
      'Email Opt-In',
      'SMS Opt-In',
      'Date Added',
      'Source',
      'Status',
    ];
    function esc(value) {
      var s = value === null || value === undefined ? '' : String(value);
      if (/[",\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
      return s;
    }
    var lines = [headers.join(',')];
    contacts.forEach(function (c) {
      lines.push(
        [
          c.id,
          c.first_name,
          c.last_name,
          c.email,
          c.phone,
          c.email_opt_in ? 'Yes' : 'No',
          c.sms_opt_in ? 'Yes' : 'No',
          c.date_added,
          c.source,
          c.status,
        ]
          .map(esc)
          .join(',')
      );
    });
    return lines.join('\r\n');
  };
})();
