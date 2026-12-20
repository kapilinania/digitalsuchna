/**
 * Digital Suchna - Secure Admin Authentication & Session Management
 * ---------------------------------------------------------------------------
 * Uses salted iterated SHA-256 hashing, constant-time comparison,
 * brute-force throttling via CacheService, and server-side revocable tokens
 * stored as SHA-256 hashes in the private Sessions worksheet (never exposed
 * via public APIs).
 */

var DS_SESSION_TTL_SECONDS = 6 * 60 * 60; // 6 hours
var DS_HASH_ROUNDS = 500;
var DS_MAX_LOGIN_ATTEMPTS = 6;
var DS_LOCKOUT_SECONDS = 15 * 60; // 15 minutes

function sha256Hex_(input) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(input),
    Utilities.Charset.UTF_8
  );
  var hex = '';
  for (var i = 0; i < bytes.length; i++) {
    var b = (bytes[i] + 256) % 256;
    hex += (b < 16 ? '0' : '') + b.toString(16);
  }
  return hex;
}

function hashPassword_(password, salt) {
  var current = salt + ':' + password;
  for (var i = 0; i < DS_HASH_ROUNDS; i++) {
    current = sha256Hex_(current + ':' + salt);
  }
  return current;
}

function constantTimeEquals_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  if (sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function checkLoginThrottle_(identifier) {
  var cache = CacheService.getScriptCache();
  var key = 'ds_login_fail_' + sha256Hex_(identifier.toLowerCase()).slice(0, 24);
  var raw = cache.get(key);
  var count = raw ? parseInt(raw, 10) : 0;
  if (count >= DS_MAX_LOGIN_ATTEMPTS) {
    throw new Error('Too many failed login attempts. Please wait 15 minutes and try again.');
  }
  return { cache: cache, key: key, count: count };
}

function recordLoginFailure_(throttle) {
  throttle.cache.put(throttle.key, String(throttle.count + 1), DS_LOCKOUT_SECONDS);
}

function clearLoginFailure_(throttle) {
  throttle.cache.remove(throttle.key);
}

function createSession_(admin) {
  var token = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  var tokenHash = sha256Hex_(token);
  var now = new Date();
  var expiresAt = new Date(now.getTime() + DS_SESSION_TTL_SECONDS * 1000).toISOString();

  var sessionObj = {
    tokenHash: tokenHash,
    adminId: admin.id,
    username: admin.username,
    email: admin.email,
    role: admin.role || 'admin',
    displayName: admin.displayName || admin.username,
    expiresAt: expiresAt,
    createdAt: now.toISOString()
  };

  // Fast lookup cache + persistent private sheet fallback
  try {
    CacheService.getScriptCache().put('ds_sess_' + tokenHash, JSON.stringify(sessionObj), DS_SESSION_TTL_SECONDS);
  } catch (e) {}
  upsertRow_('Sessions', 'tokenHash', sessionObj);

  return {
    token: token,
    expiresAt: expiresAt,
    user: {
      id: admin.id,
      username: admin.username,
      email: admin.email,
      role: admin.role || 'admin',
      displayName: admin.displayName || admin.username
    }
  };
}

function verifySession_(token) {
  var clean = String(token || '').trim();
  if (!clean || clean.length < 32) return null;
  var tokenHash = sha256Hex_(clean);

  // Check cache first
  var cache = CacheService.getScriptCache();
  try {
    var cached = cache.get('ds_sess_' + tokenHash);
    if (cached) {
      var parsed = JSON.parse(cached);
      if (new Date(parsed.expiresAt).getTime() > Date.now()) {
        return parsed;
      }
      cache.remove('ds_sess_' + tokenHash);
      return null;
    }
  } catch (e) {}

  // Fallback to private Sessions sheet
  var rows = readAllRows_('Sessions');
  for (var i = 0; i < rows.length; i++) {
    if (constantTimeEquals_(rows[i].tokenHash, tokenHash)) {
      if (new Date(rows[i].expiresAt).getTime() > Date.now()) {
        var sess = stripInternal_(rows[i]);
        try {
          cache.put('ds_sess_' + tokenHash, JSON.stringify(sess), 1800);
        } catch (e) {}
        return sess;
      }
      deleteRowById_('Sessions', 'tokenHash', tokenHash);
      return null;
    }
  }
  return null;
}

function requireAdmin_(token) {
  var session = verifySession_(token);
  if (!session) {
    var err = new Error('Unauthorized: Please sign in again.');
    err.code = 'UNAUTHORIZED';
    throw err;
  }
  return session;
}

function revokeSession_(token) {
  var clean = String(token || '').trim();
  if (!clean) return;
  var tokenHash = sha256Hex_(clean);
  try {
    CacheService.getScriptCache().remove('ds_sess_' + tokenHash);
  } catch (e) {}
  deleteRowById_('Sessions', 'tokenHash', tokenHash);
}

function cleanupExpiredSessions_() {
  var rows = readAllRows_('Sessions');
  var sheet = getOrCreateSheet_('Sessions');
  var nowMs = Date.now();
  // Delete from bottom to top to preserve row indices
  for (var i = rows.length - 1; i >= 0; i--) {
    var exp = new Date(rows[i].expiresAt).getTime() || 0;
    if (exp <= nowMs) {
      sheet.deleteRow(rows[i]._rowIndex);
    }
  }
}

function loginAdmin_(identifier, password) {
  var idStr = String(identifier || '').trim().toLowerCase();
  var pwStr = String(password || '');
  if (!idStr || !pwStr) {
    throw new Error('Username/email and password are required.');
  }

  var throttle = checkLoginThrottle_(idStr);
  var admins = readAllRows_('Admins');
  var matched = null;
  for (var i = 0; i < admins.length; i++) {
    var a = admins[i];
    if (
      String(a.username || '').toLowerCase() === idStr ||
      String(a.email || '').toLowerCase() === idStr
    ) {
      matched = a;
      break;
    }
  }

  if (!matched || String(matched.status || '').toLowerCase() === 'disabled') {
    recordLoginFailure_(throttle);
    throw new Error('Invalid credentials.');
  }

  var computed = hashPassword_(pwStr, String(matched.salt || ''));
  if (!constantTimeEquals_(computed, String(matched.passwordHash || ''))) {
    recordLoginFailure_(throttle);
    throw new Error('Invalid credentials.');
  }

  clearLoginFailure_(throttle);
  upsertRow_('Admins', 'id', {
    id: matched.id,
    lastLogin: new Date().toISOString()
  });

  var session = createSession_(matched);
  logActivity_(matched.username, 'LOGIN', 'Admin', matched.id, 'Successful admin login');
  return session;
}

function changeAdminPassword_(session, currentPassword, newPassword) {
  if (!newPassword || String(newPassword).length < 8) {
    throw new Error('New password must be at least 8 characters long.');
  }
  var admins = readAllRows_('Admins');
  var matched = null;
  for (var i = 0; i < admins.length; i++) {
    if (String(admins[i].id) === String(session.adminId)) {
      matched = admins[i];
      break;
    }
  }
  if (!matched) throw new Error('Account not found.');

  var currentHash = hashPassword_(String(currentPassword || ''), String(matched.salt || ''));
  if (!constantTimeEquals_(currentHash, String(matched.passwordHash || ''))) {
    throw new Error('Current password is incorrect.');
  }

  var newSalt = Utilities.getUuid().replace(/-/g, '');
  var newHash = hashPassword_(String(newPassword), newSalt);
  upsertRow_('Admins', 'id', {
    id: matched.id,
    salt: newSalt,
    passwordHash: newHash
  });
  logActivity_(session.username, 'CHANGE_PASSWORD', 'Admin', matched.id, 'Password updated');
  return { updated: true };
}
