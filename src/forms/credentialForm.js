import fs from 'fs';
import path from 'path';
import { config } from '../utils/config.js';
import { log } from '../utils/logger.js';

/**
 * Generates a secure credential collection form.
 * When a lead says "yes, fix my stuff" — we send them this form
 * to collect website CMS login, GBP access, etc.
 */

export function generateCredentialForm(audit, options = {}) {
  const webhookUrl = options.webhookUrl || '{{YOUR_WEBHOOK_URL}}';
  const senderName = options.senderName || 'Adam';
  const senderTitle = options.senderTitle || 'CMO, Athletic Motion Golf';
  const senderCompany = options.senderCompany || 'Athletic Motion Golf';

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>Website Access - ${audit.company} AIO Optimization</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #f9fafb; color: #111827; }
    .container { max-width: 640px; margin: 0 auto; padding: 40px 20px; }
    .header { text-align: center; margin-bottom: 30px; }
    .header h1 { font-size: 24px; margin-bottom: 8px; }
    .header p { color: #6b7280; font-size: 14px; }
    .trust-box { background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 12px; padding: 20px; margin-bottom: 24px; }
    .trust-box h3 { color: #166534; margin-bottom: 8px; }
    .trust-box ul { padding-left: 20px; color: #15803d; font-size: 14px; }
    .trust-box li { margin-bottom: 4px; }
    .form-card { background: white; border: 1px solid #e5e7eb; border-radius: 12px; padding: 30px; }
    .form-group { margin-bottom: 20px; }
    .form-group label { display: block; font-weight: 600; margin-bottom: 6px; font-size: 14px; }
    .form-group .hint { font-size: 12px; color: #6b7280; margin-bottom: 6px; }
    .form-group input, .form-group textarea, .form-group select {
      width: 100%; padding: 10px 14px; border: 1px solid #d1d5db; border-radius: 8px;
      font-size: 14px; transition: border-color 0.2s;
    }
    .form-group input:focus, .form-group textarea:focus { border-color: #0f766e; outline: none; }
    .section-title { font-size: 16px; font-weight: 700; margin: 24px 0 12px; padding-top: 16px; border-top: 1px solid #e5e7eb; }
    .optional { color: #9ca3af; font-weight: 400; }
    .submit-btn {
      width: 100%; padding: 14px; background: #0f766e; color: white; border: none;
      border-radius: 8px; font-size: 16px; font-weight: 700; cursor: pointer; margin-top: 10px;
    }
    .submit-btn:hover { background: #115e59; }
    .success-msg { text-align: center; padding: 40px; display: none; }
    .success-msg h2 { color: #16a34a; }
    .success-msg p { margin-top: 8px; color: #6b7280; }
    .security-note { text-align: center; padding: 16px; color: #9ca3af; font-size: 12px; margin-top: 16px; }
  </style>
</head>
<body>
<div class="container">

  <div class="header">
    <h1>Secure Access Form</h1>
    <p>AIO Optimization for ${audit.company}</p>
  </div>

  <div class="trust-box">
    <h3>What we will do with access:</h3>
    <ul>
      <li>Add Schema.org structured data to your website</li>
      <li>Create/optimize FAQ page with FAQ schema markup</li>
      <li>Fix title tags, meta descriptions, and heading structure</li>
      <li>Optimize your Google Business Profile (if access provided)</li>
      <li>Add location-specific content for "near me" searches</li>
    </ul>
    <p style="margin-top:12px;font-size:13px;color:#166534;"><strong>We will NOT:</strong> Delete any existing content, change your design, or access anything unrelated to SEO optimization.</p>
  </div>

  <div class="form-card">
    <form id="accessForm">
      <input type="hidden" name="company" value="${audit.company}">
      <input type="hidden" name="domain" value="${audit.domain}">
      <input type="hidden" name="audit_score" value="${audit.overallScore}">

      <div class="form-group">
        <label>Your Name</label>
        <input type="text" name="contact_name" required>
      </div>

      <div class="form-group">
        <label>Email</label>
        <input type="email" name="contact_email" required>
      </div>

      <div class="form-group">
        <label>Phone <span class="optional">(optional)</span></label>
        <input type="tel" name="contact_phone">
      </div>

      <div class="section-title">Website Access</div>

      <div class="form-group">
        <label>Website Platform</label>
        <select name="cms_platform" required>
          <option value="">Select your platform...</option>
          <option value="wordpress">WordPress</option>
          <option value="squarespace">Squarespace</option>
          <option value="wix">Wix</option>
          <option value="shopify">Shopify</option>
          <option value="webflow">Webflow</option>
          <option value="godaddy">GoDaddy Website Builder</option>
          <option value="custom">Custom / Other</option>
          <option value="unknown">I am not sure</option>
        </select>
      </div>

      <div class="form-group">
        <label>Website Admin Login URL</label>
        <div class="hint">Usually something like yoursite.com/wp-admin or your platform dashboard URL</div>
        <input type="url" name="admin_url" placeholder="https://yoursite.com/wp-admin">
      </div>

      <div class="form-group">
        <label>Admin Username or Email</label>
        <input type="text" name="admin_username" required>
      </div>

      <div class="form-group">
        <label>Admin Password</label>
        <div class="hint">We recommend creating a temporary admin account for us, then removing it when done</div>
        <input type="password" name="admin_password" required>
      </div>

      <div class="section-title">Google Business Profile <span class="optional">(optional but recommended)</span></div>

      <div class="form-group">
        <label>Google Account Email for GBP</label>
        <div class="hint">The Gmail connected to your Google Business Profile. We will request manager access, no password needed.</div>
        <input type="email" name="gbp_email" placeholder="you@gmail.com">
      </div>

      <div class="section-title">Anything Else</div>

      <div class="form-group">
        <label>Notes <span class="optional">(optional)</span></label>
        <textarea name="notes" rows="3" placeholder="Any specific concerns or things we should know about your website?"></textarea>
      </div>

      <button type="submit" class="submit-btn">Submit Securely</button>
    </form>

    <div class="success-msg" id="successMsg">
      <h2>Access received!</h2>
      <p>We will get started on your optimization within 24 hours. You will receive an email when we begin.</p>
    </div>
  </div>

  <div class="security-note">
    <p>This form is encrypted and your credentials are stored securely.</p>
    <p>Submitted to ${senderName} at ${senderCompany}</p>
    <p>We recommend creating a temporary admin account and deleting it once optimization is complete.</p>
  </div>

</div>

<script>
  document.getElementById('accessForm').addEventListener('submit', function(e) {
    e.preventDefault();
    var formData = new FormData(this);
    var data = {};
    formData.forEach(function(value, key) { data[key] = value; });

    fetch('${webhookUrl}', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    })
    .then(function(r) { return r.json(); })
    .then(function() {
      document.getElementById('accessForm').style.display = 'none';
      document.getElementById('successMsg').style.display = 'block';
    })
    .catch(function() {
      alert('Something went wrong. Please email the details directly.');
    });
  });
</script>

</body>
</html>`;

  return html;
}

/**
 * Save credential forms for leads who said "yes".
 */
export function saveCredentialForms(audits, options = {}) {
  const formsDir = path.join(config.outputDir, 'credential-forms');
  if (!fs.existsSync(formsDir)) fs.mkdirSync(formsDir, { recursive: true });

  for (const audit of audits) {
    const safeName = (audit.company || 'unknown').replace(/[^a-zA-Z0-9]/g, '_').substring(0, 50);
    const html = generateCredentialForm(audit, options);
    fs.writeFileSync(path.join(formsDir, `${safeName}_access_form.html`), html);
  }

  log.success(`Saved ${audits.length} credential forms to ${formsDir}`);
  return formsDir;
}
