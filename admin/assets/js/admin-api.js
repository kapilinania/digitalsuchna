/**
 * Digital Suchna - Admin API Client
 * All protected actions pass the server-issued session token in the POST body.
 * No credentials or secret keys are stored in frontend code.
 */
(function (window) {
  'use strict';

  var TOKEN_KEY = 'ds_admin_token';
  var USER_KEY = 'ds_admin_user';

  function getApiUrl() {
    return (window.DS_CONFIG && String(window.DS_CONFIG.API_URL || '').trim()) || '';
  }

  function isConfigured() {
    return Boolean(getApiUrl());
  }

  function getToken() {
    try { return sessionStorage.getItem(TOKEN_KEY) || ''; } catch (e) { return ''; }
  }

  function getUser() {
    try {
      var raw = sessionStorage.getItem(USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function setSession(token, user) {
    try {
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (e) {}
  }

  function clearSession() {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
    } catch (e) {}
  }

  function call(action, data, opts) {
    opts = opts || {};
    var url = getApiUrl();
    if (!url) {
      return Promise.reject(new Error('Google Apps Script Web App URL is not configured in assets/js/config.js.'));
    }

    var payload = {
      action: action,
      token: opts.skipAuth ? '' : getToken(),
      data: data || {}
    };

    // text/plain prevents CORS OPTIONS preflight (Apps Script Web Apps require simple requests)
    return fetch(url, {
      method: 'POST',
      redirect: 'follow',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    })
      .then(function (res) {
        if (!res.ok) throw new Error('Network error (HTTP ' + res.status + ')');
        return res.json();
      })
      .then(function (json) {
        if (!json || json.ok === false) {
          var err = new Error((json && json.error) || 'API request failed');
          err.code = json && json.code;
          if (err.code === 'UNAUTHORIZED' && !opts.skipAuthRedirect) {
            clearSession();
            window.location.href = 'index.html?expired=1';
          }
          throw err;
        }
        return json.data;
      });
  }

  window.DSAdminApi = {
    isConfigured: isConfigured,
    getToken: getToken,
    getUser: getUser,
    setSession: setSession,
    clearSession: clearSession,
    call: call
  };
})(window);
