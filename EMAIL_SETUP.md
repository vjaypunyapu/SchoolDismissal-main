# Email Notifications Setup Guide

This application uses [Resend](https://resend.com) for sending email notifications.

## Features

### Welcome Emails
- **Admin Welcome Email**: Sent when a new admin account is created
- **Teacher Welcome Email**: Sent when a new teacher account is created

### Parent Notifications
- **Check-In Notification**: Sent when a child is checked in for dismissal
- **Pickup Ready Notification**: Sent when a child is ready for pickup

## Setup Instructions

### 1. Sign up for Resend

1. Go to [resend.com](https://resend.com)
2. Create a free account (100 emails/day, 3,000 emails/month on free tier)
3. Verify your email address

### 2. Get your API Key

1. Log in to your Resend dashboard
2. Navigate to **API Keys** section
3. Click **Create API Key**
4. Copy the API key (it starts with `re_`)

### 3. Configure Your Domain (Optional for Production)

For production use, you should verify your own domain:

1. In Resend dashboard, go to **Domains**
2. Click **Add Domain**
3. Enter your domain name
4. Add the DNS records provided by Resend to your domain's DNS settings
5. Wait for verification (usually takes a few minutes)

For development, you can use Resend's sandbox domain (onboarding@resend.dev).

### 4. Update Environment Variables

Add these variables to your `.env` file:

```bash
# Email Configuration (Resend)
RESEND_API_KEY=re_your_actual_api_key_here
EMAIL_FROM=School Dismissal <noreply@yourdomain.com>
APP_URL=http://localhost:5001
```

**Important:**
- Replace `re_your_actual_api_key_here` with your actual Resend API key
- Replace `noreply@yourdomain.com` with your verified domain email
- For development, you can use `onboarding@resend.dev` as the sender
- Update `APP_URL` to your production URL when deploying

### 5. Test Email Sending

After configuring, restart your server and test by:

1. Creating a new admin or teacher account
2. Check the server logs for email sending confirmation
3. Check the recipient's inbox for the welcome email

## Email Templates

The application includes pre-designed HTML email templates for:

- **Admin Welcome**: Purple gradient header, login button, account details
- **Teacher Welcome**: Green gradient header, login button, school information
- **Check-In Notification**: Blue gradient header, queue position, confirmation
- **Pickup Ready**: Green gradient header, pickup alert, location reminder

## Troubleshooting

### Emails not sending?

1. **Check API Key**: Make sure `RESEND_API_KEY` is correctly set in `.env`
2. **Check Logs**: Look for `[email]` logs in your server console
3. **Verify Domain**: If using custom domain, ensure DNS records are verified
4. **Check Sender Email**: For development, use `onboarding@resend.dev`
5. **Rate Limits**: Free tier has 100 emails/day limit

### Common Errors

- **"Resend API key not configured"**: Add `RESEND_API_KEY` to `.env`
- **"Sender email not verified"**: Use verified domain or Resend's onboarding email
- **"Failed to send email"**: Check API key validity and rate limits

## Email Sending Flow

### Admin/Teacher Creation
1. User submits create admin/teacher form
2. Account is created in database
3. Welcome email is sent asynchronously (doesn't block response)
4. Success/failure is logged in server console

### Parent Notifications
1. Child check-in event is created
2. Check-in notification email is sent to parent
3. When child is marked as ready for pickup
4. Pickup ready notification is sent to parent

## Future Enhancements

Potential improvements for the email system:

- [ ] Email preferences (parents can opt-in/opt-out)
- [ ] SMS notifications integration
- [ ] Email templates customization per school
- [ ] Bulk email notifications for announcements
- [ ] Email delivery status tracking
- [ ] Localized emails (multi-language support)

## Support

For issues with Resend:
- Documentation: https://resend.com/docs
- Support: support@resend.com

For application-specific email issues, check the server logs for detailed error messages.
