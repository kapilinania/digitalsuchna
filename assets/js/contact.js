/**
 * Digital Suchna - Contact Form Handler
 */
(function () {
  'use strict';

  document.addEventListener('DOMContentLoaded', function () {
    window.DSLayout.initLayout().then(function (data) {
      if (data.settings) {
        var phoneEl = document.getElementById('ds-contact-phone');
        var emailEl = document.getElementById('ds-contact-email');
        if (phoneEl && data.settings.contactPhone) {
          phoneEl.textContent = '+91 ' + data.settings.contactPhone;
          phoneEl.href = 'tel:+91' + data.settings.contactPhone;
        }
        if (emailEl && data.settings.contactEmail) {
          emailEl.textContent = data.settings.contactEmail;
          emailEl.href = 'mailto:' + data.settings.contactEmail;
        }
      }
    });

    var form = document.getElementById('ds-contact-form');
    var feedback = document.getElementById('ds-contact-feedback');
    if (!form) return;

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var btn = form.querySelector('button[type="submit"]');
      var payload = {
        name: form.name.value.trim(),
        email: form.email.value.trim(),
        phone: form.phone.value.trim(),
        subject: form.subject.value.trim(),
        message: form.message.value.trim()
      };
      if (!payload.name || !payload.email || !payload.message) {
        feedback.innerHTML = '<div class="alert alert-danger">Please fill in your name, email, and message.</div>';
        return;
      }

      if (!window.DSApi.isConfigured()) {
        feedback.innerHTML = '<div class="alert alert-warning"><strong>Preview Mode:</strong> Connect your Google Apps Script Web App URL in <code>assets/js/config.js</code> to save messages into the <code>ContactMessages</code> Google Sheet. Meanwhile, email <a href="mailto:Jmdemitra2022@gmail.com">Jmdemitra2022@gmail.com</a> directly.</div>';
        return;
      }

      btn.disabled = true;
      btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Sending...';
      window.DSApi.submitContact(payload)
        .then(function () {
          feedback.innerHTML = '<div class="alert alert-success"><i class="fa-solid fa-circle-check"></i> Thank you! Your message has been received. We will respond soon.</div>';
          form.reset();
        })
        .catch(function (err) {
          feedback.innerHTML = '<div class="alert alert-danger"><i class="fa-solid fa-circle-exclamation"></i> ' + window.DSSanitize.escapeHtml(err.message) + '</div>';
        })
        .finally(function () {
          btn.disabled = false;
          btn.innerHTML = '<i class="fa-solid fa-paper-plane"></i> Send Message';
        });
    });
  });
})();
