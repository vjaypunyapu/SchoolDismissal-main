import webpush from 'web-push';
import { storage } from './storage';

// VAPID keys will be loaded from environment/secrets
// Trim to remove any trailing newlines from secrets
const VAPID_PUBLIC_KEY = (process.env.VAPID_PUBLIC_KEY || '').trim();
const VAPID_PRIVATE_KEY = (process.env.VAPID_PRIVATE_KEY || '').trim();
const VAPID_SUBJECT = (process.env.APP_URL || 'mailto:admin@schooldismissal.com').trim();

// Configure web-push
if (VAPID_PUBLIC_KEY && VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    VAPID_SUBJECT,
    VAPID_PUBLIC_KEY,
    VAPID_PRIVATE_KEY
  );
  console.log('[Push Notifications] Configured with VAPID keys');
} else {
  console.warn('[Push Notifications] VAPID keys not configured');
}

export interface PushNotificationPayload {
  title: string;
  body: string;
  icon?: string;
  badge?: string;
  data?: any;
  tag?: string;
  requireInteraction?: boolean;
  actions?: Array<{ action: string; title: string; icon?: string }>;
}

export async function sendPushNotification(
  parentId: string,
  payload: PushNotificationPayload
): Promise<{ success: number; failed: number }> {
  try {
    // Get all active push subscriptions for this parent
    const subscriptions = await storage.getPushSubscriptionsByParent(parentId);

    if (!subscriptions || subscriptions.length === 0) {
      console.log(`[Push] No subscriptions found for parent ${parentId}`);
      return { success: 0, failed: 0 };
    }

    console.log(`[Push] Sending to ${subscriptions.length} subscription(s) for parent ${parentId}`);

    const results = await Promise.allSettled(
      subscriptions.map(async (sub) => {
        try {
          const pushSubscription = {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dhKey,
              auth: sub.authKey
            }
          };

          await webpush.sendNotification(
            pushSubscription,
            JSON.stringify(payload),
            {
              TTL: 3600, // 1 hour
              urgency: 'high'
            }
          );

          // Update last used timestamp
          await storage.updatePushSubscriptionLastUsed(sub.id);

          console.log(`[Push] ✓ Sent to subscription ${sub.id}`);
          return { success: true };
        } catch (error: any) {
          console.error(`[Push] ✗ Failed to send to subscription ${sub.id}:`, error.message);

          // If subscription is invalid (410 Gone), deactivate it
          if (error.statusCode === 410 || error.statusCode === 404) {
            console.log(`[Push] Deactivating invalid subscription ${sub.id}`);
            await storage.deactivatePushSubscription(sub.id);
          }

          throw error;
        }
      })
    );

    const success = results.filter(r => r.status === 'fulfilled').length;
    const failed = results.filter(r => r.status === 'rejected').length;

    console.log(`[Push] Results: ${success} success, ${failed} failed`);

    return { success, failed };
  } catch (error) {
    console.error('[Push] Error sending notifications:', error);
    return { success: 0, failed: 0 };
  }
}

export async function sendCheckInConfirmation(parentId: string, childName: string): Promise<void> {
  await sendPushNotification(parentId, {
    title: 'Check-in Confirmed',
    body: `${childName} has been checked in for dismissal`,
    icon: '/icon-192.png',
    tag: 'checkin',
    data: {
      type: 'checkin',
      childName
    }
  });
}

export async function sendDismissalNotification(parentId: string, childName: string): Promise<void> {
  await sendPushNotification(parentId, {
    title: 'Child Ready for Pickup',
    body: `${childName} has been dismissed and is ready for pickup`,
    icon: '/icon-192.png',
    tag: 'dismissal',
    requireInteraction: true,
    data: {
      type: 'dismissal',
      childName
    },
    actions: [
      { action: 'view', title: 'View Details' }
    ]
  });
}

export async function sendGeofenceEntryNotification(parentId: string): Promise<void> {
  await sendPushNotification(parentId, {
    title: 'Welcome to School',
    body: 'You have entered the school pickup zone. Checking you in automatically...',
    icon: '/icon-192.png',
    tag: 'geofence-entry',
    data: {
      type: 'geofence-entry'
    }
  });
}
