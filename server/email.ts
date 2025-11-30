import { Resend } from 'resend';
import { config } from './config';

// Initialize Resend client
const resend = config.resendApiKey ? new Resend(config.resendApiKey) : null;

export interface EmailOptions {
  to: string;
  subject: string;
  html: string;
}

/**
 * Send an email using Resend
 */
export async function sendEmail(options: EmailOptions): Promise<boolean> {
  if (!resend) {
    console.warn('[email] Resend API key not configured. Email not sent:', options.subject);
    return false;
  }

  const fromAddress = config.emailFrom || 'School Dismissal <noreply@yourdomain.com>';

  console.log('[email] Sending email:', {
    from: fromAddress,
    to: options.to,
    subject: options.subject
  });

  try {
    const { data, error } = await resend.emails.send({
      from: fromAddress,
      to: options.to,
      subject: options.subject,
      html: options.html,
    });

    if (error) {
      console.error('[email] Failed to send email:', {
        to: options.to,
        subject: options.subject,
        error: error
      });
      return false;
    }

    console.log('[email] ✓ Email sent successfully:', {
      to: options.to,
      subject: options.subject,
      emailId: data?.id
    });
    return true;
  } catch (error) {
    console.error('[email] Exception while sending email:', {
      to: options.to,
      subject: options.subject,
      error: error
    });
    return false;
  }
}

/**
 * Send welcome email to new admin
 */
export async function sendAdminWelcomeEmail(adminEmail: string, adminName: string, schoolName?: string) {
  const loginUrl = `${config.appUrl || 'http://localhost:5001'}/admin-login`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }
        .button { display: inline-block; background: #667eea; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Welcome to School Dismissal System!</h1>
        </div>
        <div class="content">
          <h2>Hello ${adminName},</h2>
          <p>Your admin account has been created${schoolName ? ` for <strong>${schoolName}</strong>` : ''}.</p>
          <p>You can now log in to access the admin dashboard and manage your school's dismissal system.</p>
          <p style="text-align: center;">
            <a href="${loginUrl}" class="button">Login to Admin Dashboard</a>
          </p>
          <p><strong>Your login email:</strong> ${adminEmail}</p>
          <p>If you have any questions or need assistance, please contact your system administrator.</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} School Dismissal System. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: adminEmail,
    subject: `Welcome to School Dismissal System${schoolName ? ` - ${schoolName}` : ''}`,
    html,
  });
}

/**
 * Send welcome email to new teacher
 */
export async function sendTeacherWelcomeEmail(teacherEmail: string, teacherName: string, schoolName?: string) {
  const loginUrl = `${config.appUrl || 'http://localhost:5001'}/teacher-login`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }
        .button { display: inline-block; background: #10b981; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; margin: 20px 0; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>Welcome to School Dismissal System!</h1>
        </div>
        <div class="content">
          <h2>Hello ${teacherName},</h2>
          <p>Your teacher account has been created${schoolName ? ` for <strong>${schoolName}</strong>` : ''}.</p>
          <p>You can now log in to access the teacher dashboard and manage student dismissals.</p>
          <p style="text-align: center;">
            <a href="${loginUrl}" class="button">Login to Teacher Dashboard</a>
          </p>
          <p><strong>Your login email:</strong> ${teacherEmail}</p>
          <p>If you have any questions or need assistance, please contact your school administrator.</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} School Dismissal System. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: teacherEmail,
    subject: `Welcome to School Dismissal System${schoolName ? ` - ${schoolName}` : ''}`,
    html,
  });
}

/**
 * Send child check-in notification to parent
 */
export async function sendCheckInNotification(parentEmail: string, childName: string, queuePosition?: number) {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #3b82f6 0%, #2563eb 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }
        .highlight { background: #eff6ff; padding: 15px; border-left: 4px solid #3b82f6; margin: 20px 0; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>✓ Check-In Confirmed</h1>
        </div>
        <div class="content">
          <p><strong>${childName}</strong> has been successfully checked in.</p>
          ${queuePosition ? `
          <div class="highlight">
            <p style="margin: 0;"><strong>Queue Position:</strong> #${queuePosition}</p>
          </div>
          ` : ''}
          <p>We'll notify you when ${childName} is ready for pickup.</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} School Dismissal System. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: parentEmail,
    subject: `${childName} Checked In`,
    html,
  });
}

/**
 * Send pickup ready notification to parent
 */
export async function sendPickupReadyNotification(parentEmail: string, childName: string) {
  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }
        .alert { background: #d1fae5; padding: 20px; border-left: 4px solid #10b981; margin: 20px 0; text-align: center; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🎉 Ready for Pickup!</h1>
        </div>
        <div class="content">
          <div class="alert">
            <h2 style="margin: 0 0 10px 0; color: #059669;">${childName} is ready for pickup!</h2>
            <p style="margin: 0;">Please proceed to the designated pickup area.</p>
          </div>
          <p>Thank you for using our dismissal system!</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} School Dismissal System. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: parentEmail,
    subject: `${childName} Ready for Pickup!`,
    html,
  });
}

/**
 * Send activation email with verification link
 */
export async function sendActivationEmail(
  email: string,
  name: string,
  activationToken: string,
  userType: 'admin' | 'teacher' | 'parent' | 'authorized_person'
) {
  const activationUrl = `${config.appUrl}/activate/${userType}/${activationToken}`;

  const userTypeLabel =
    userType === 'admin' ? 'Administrator' :
    userType === 'teacher' ? 'Teacher' :
    userType === 'authorized_person' ? 'Authorized Person' :
    'Parent';

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #667eea 0%, #764ba2 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }
        .button { display: inline-block; background: #667eea; color: white; padding: 14px 28px; text-decoration: none; border-radius: 4px; margin: 20px 0; font-weight: bold; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
        .alert { background: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🔐 Activate Your Account</h1>
        </div>
        <div class="content">
          <h2>Hello ${name},</h2>
          <p>Welcome to the School Dismissal System! Your ${userTypeLabel.toLowerCase()} account has been created.</p>
          <p>To activate your account and set your password, please click the button below:</p>
          <p style="text-align: center;">
            <a href="${activationUrl}" class="button">Activate Account</a>
          </p>
          <div class="alert">
            <strong>⚠️ Security Notice:</strong> This activation link will expire in 7 days. If you did not request this account, please ignore this email.
          </div>
          <p><strong>Your account email:</strong> ${email}</p>
          <p>If the button above doesn't work, copy and paste this link into your browser:</p>
          <p style="word-break: break-all; color: #667eea;">${activationUrl}</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} School Dismissal System. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: email,
    subject: `Activate Your School Dismissal Account`,
    html,
  });
}

/**
 * Send verification code email to authorized person
 */
export async function sendVerificationCodeEmail(
  email: string,
  authorizedPersonName: string,
  childName: string,
  parentName: string,
  verificationCode: string,
  expiresAt: Date
) {
  const daysUntilExpiry = Math.ceil((expiresAt.getTime() - Date.now()) / (1000 * 60 * 60 * 24));

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #10b981 0%, #059669 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }
        .code-box { background: white; border: 3px solid #10b981; padding: 20px; text-align: center; margin: 20px 0; border-radius: 8px; }
        .code { font-size: 36px; font-weight: bold; color: #10b981; letter-spacing: 4px; }
        .alert { background: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🎉 You're Authorized to Pick Up ${childName}!</h1>
        </div>
        <div class="content">
          <h2>Hello ${authorizedPersonName},</h2>
          <p><strong>${parentName}</strong> has authorized you to pick up <strong>${childName}</strong> from school.</p>
          <div class="code-box">
            <p style="margin: 0 0 10px 0; font-size: 14px; color: #666;">Your Verification Code:</p>
            <div class="code">${verificationCode}</div>
          </div>
          <p>When you arrive for pickup:</p>
          <ol>
            <li>Tell the teacher your verification code: <strong>${verificationCode}</strong></li>
            <li>The teacher will verify the code and release ${childName} to you</li>
          </ol>
          <div class="alert">
            <strong>⚠️ Important:</strong> This code is valid for ${daysUntilExpiry} days and can only be used once.
          </div>
          <p>You can also view this code anytime by logging into your Authorized Person dashboard.</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} School Dismissal System. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: email,
    subject: `You're Authorized to Pick Up ${childName}`,
    html,
  });
}

/**
 * Send password reset email
 */
export async function sendPasswordResetEmail(
  email: string,
  name: string,
  resetToken: string,
  userType: 'admin' | 'teacher' | 'parent'
) {
  const resetUrl = `${config.appUrl}/reset-password/${userType}/${resetToken}`;

  const html = `
    <!DOCTYPE html>
    <html>
    <head>
      <style>
        body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
        .container { max-width: 600px; margin: 0 auto; padding: 20px; }
        .header { background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%); color: white; padding: 30px; text-align: center; border-radius: 8px 8px 0 0; }
        .content { background: #f9f9f9; padding: 30px; border-radius: 0 0 8px 8px; }
        .button { display: inline-block; background: #f5576c; color: white; padding: 14px 28px; text-decoration: none; border-radius: 4px; margin: 20px 0; font-weight: bold; }
        .footer { text-align: center; margin-top: 20px; color: #666; font-size: 12px; }
        .alert { background: #fff3cd; border-left: 4px solid #ffc107; padding: 15px; margin: 20px 0; }
      </style>
    </head>
    <body>
      <div class="container">
        <div class="header">
          <h1>🔑 Reset Your Password</h1>
        </div>
        <div class="content">
          <h2>Hello ${name},</h2>
          <p>We received a request to reset your password for the School Dismissal System.</p>
          <p>Click the button below to reset your password:</p>
          <p style="text-align: center;">
            <a href="${resetUrl}" class="button">Reset Password</a>
          </p>
          <div class="alert">
            <strong>⚠️ Security Notice:</strong> This link will expire in 1 hour. If you did not request a password reset, please ignore this email and your password will remain unchanged.
          </div>
          <p>If the button above doesn't work, copy and paste this link into your browser:</p>
          <p style="word-break: break-all; color: #f5576c;">${resetUrl}</p>
        </div>
        <div class="footer">
          <p>&copy; ${new Date().getFullYear()} School Dismissal System. All rights reserved.</p>
        </div>
      </div>
    </body>
    </html>
  `;

  return sendEmail({
    to: email,
    subject: `Reset Your Password - School Dismissal System`,
    html,
  });
}
