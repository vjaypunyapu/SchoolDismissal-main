# Push Notifications & Automatic Check-in Implementation Guide

## Overview
This guide contains all the code needed to complete the push notifications and automatic check-in features.

---

## 1. Add Push Subscription API Routes

Add these routes to `server/routes.ts` (around line 2700, after other API routes):

```typescript
// ============================================================================
// PUSH NOTIFICATION ROUTES
// ============================================================================

// Subscribe to push notifications
app.post("/api/push/subscribe", async (req, res) => {
  try {
    const sessionId = req.cookies.sessionId;
    if (!sessionId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const session = await storage.getSession(sessionId);
    if (!session || session.expiresAt < new Date()) {
      return res.status(401).json({ error: "Session expired" });
    }

    const parent = await storage.getParentByEmail(session.email);
    if (!parent) {
      return res.status(404).json({ error: "Parent not found" });
    }

    const { subscription, userAgent } = req.body;

    // Check if subscription already exists
    const existing = await storage.getPushSubscriptionsByParent(parent.id);
    const alreadyExists = existing.some(sub => sub.endpoint === subscription.endpoint);

    if (alreadyExists) {
      return res.json({ success: true, message: "Already subscribed" });
    }

    await storage.createPushSubscription({
      parentId: parent.id,
      endpoint: subscription.endpoint,
      p256dhKey: subscription.keys.p256dh,
      authKey: subscription.keys.auth,
      userAgent: userAgent || req.headers['user-agent']
    });

    console.log(`[Push] Parent ${parent.email} subscribed to push notifications`);

    res.json({ success: true });
  } catch (error) {
    console.error("[Push] Error subscribing:", error);
    res.status(500).json({ error: "Failed to subscribe to push notifications" });
  }
});

// Unsubscribe from push notifications
app.post("/api/push/unsubscribe", async (req, res) => {
  try {
    const { endpoint } = req.body;

    await storage.deletePushSubscriptionByEndpoint(endpoint);

    console.log(`[Push] Unsubscribed endpoint: ${endpoint}`);

    res.json({ success: true });
  } catch (error) {
    console.error("[Push] Error unsubscribing:", error);
    res.status(500).json({ error: "Failed to unsubscribe from push notifications" });
  }
});

// Get VAPID public key (for frontend)
app.get("/api/push/vapid-public-key", async (req, res) => {
  res.json({
    publicKey: process.env.VAPID_PUBLIC_KEY || 'BFFQyL-mwo39H819vBTFeLFq21y3SjJMb8SrQyKA3twyn9XZbSqw-vBh2WDS4z_sX63yd3O3ugjiuI6R-mJhJXE'
  });
});
```

---

## 2. Modify Geofence Entry for Automatic Check-in

Find the geofence event handler in `server/routes.ts` (search for "POST /api/location/geofence-event") and update it:

```typescript
app.post("/api/location/geofence-event", async (req, res) => {
  try {
    const sessionId = req.cookies.sessionId;
    if (!sessionId) {
      return res.status(401).json({ error: "Not authenticated" });
    }

    const session = await storage.getSession(sessionId);
    if (!session || session.expiresAt < new Date()) {
      return res.status(401).json({ error: "Session expired" });
    }

    const parent = await storage.getParentByEmail(session.email);
    if (!parent) {
      return res.status(404).json({ error: "Parent not found" });
    }

    const eventData = req.body;

    // Log the geofence event
    await storage.createGeofenceEvent({
      sessionId: eventData.sessionId,
      geofenceId: eventData.geofenceId,
      eventType: eventData.eventType,
      latitude: eventData.latitude,
      longitude: eventData.longitude,
    });

    console.log(`[Geofence] ${eventData.eventType} event for session ${eventData.sessionId}`);

    // ========== AUTOMATIC CHECK-IN ON ENTRY ==========
    if (eventData.eventType === 'enter') {
      // Get parent's children
      const children = await storage.getChildrenByParent(parent.id);

      if (children && children.length > 0) {
        // Check in all children automatically
        const checkInPromises = children.map(async (child) => {
          // Check if already checked in today
          const existingCheckIns = await storage.getActiveCheckIns();
          const alreadyCheckedIn = existingCheckIns.some(
            checkIn => checkIn.childId === child.id && checkIn.status === 'checked_in'
          );

          if (!alreadyCheckedIn) {
            // Create check-in
            await storage.createCheckInEvent({
              childId: child.id,
              parentId: parent.id,
              checkedInBy: 'parent',
              checkedInByName: parent.name
            });

            console.log(`[Auto Check-in] Checked in ${child.name} for parent ${parent.email}`);

            // Send confirmation notification
            const { sendCheckInConfirmation } = await import('./push-notifications');
            await sendCheckInConfirmation(parent.id, child.name);
          }
        });

        await Promise.all(checkInPromises);

        // Send geofence entry notification
        const { sendGeofenceEntryNotification } = await import('./push-notifications');
        await sendGeofenceEntryNotification(parent.id);
      }
    }

    res.json({ success: true });
  } catch (error) {
    console.error("Error recording geofence event:", error);
    res.status(500).json({ error: "Failed to record geofence event" });
  }
});
```

---

## 3. Add Dismissal Notification to Teacher Dismiss Route

Find the teacher dismiss route in `server/routes.ts` (search for "PUT /api/dismiss") and update it:

```typescript
app.put("/api/dismiss/:id", async (req, res) => {
  try {
    const sessionId = await requireTeacherAuth(req, res);
    if (!sessionId) return;

    const checkInId = req.params.id;
    const checkIn = await storage.getCheckInEvent(checkInId);

    if (!checkIn) {
      return res.status(404).json({ error: "Check-in event not found" });
    }

    // Calculate wait time
    const checkedInTime = new Date(checkIn.checkedInAt);
    const now = new Date();
    const waitTimeMinutes = Math.floor((now.getTime() - checkedInTime.getTime()) / 60000);

    // Update check-in with dismissal info
    await storage.updateCheckInEvent(checkInId, {
      dismissedAt: now,
      status: "dismissed",
      waitTimeMinutes: waitTimeMinutes.toString(),
      dayOfWeek: now.toLocaleDateString('en-US', { weekday: 'long' }),
      hourOfDay: now.getHours().toString()
    });

    console.log(`[Dismiss] Child dismissed: ${checkInId}, wait time: ${waitTimeMinutes} mins`);

    // ========== SEND PUSH NOTIFICATION ==========
    const child = await storage.getChild(checkIn.childId);
    if (child) {
      const { sendDismissalNotification } = await import('./push-notifications');
      await sendDismissalNotification(checkIn.parentId, child.name);
      console.log(`[Push] Sent dismissal notification for ${child.name}`);
    }

    res.json({ success: true, waitTimeMinutes });
  } catch (error) {
    console.error("Error dismissing child:", error);
    res.status(500).json({ error: "Failed to dismiss child" });
  }
});
```

---

## 4. Add Push Notification UI Component

Create a new component `client/src/components/PushNotificationPrompt.tsx`:

```typescript
import { useState, useEffect } from 'react';
import { Bell, BellOff, X } from 'lucide-react';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { Button } from './ui/button';
import { Card } from './ui/card';

export function PushNotificationPrompt() {
  const [showPrompt, setShowPrompt] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const { isSupported, isSubscribed, permission, subscribe, isLoading } = usePushNotifications();

  useEffect(() => {
    // Show prompt if:
    // 1. Push is supported
    // 2. Not already subscribed
    // 3. Permission not denied
    // 4. User hasn't dismissed the prompt
    if (isSupported && !isSubscribed && permission !== 'denied' && !dismissed) {
      // Show after 3 seconds to not be too intrusive
      const timer = setTimeout(() => {
        setShowPrompt(true);
      }, 3000);

      return () => clearTimeout(timer);
    }
  }, [isSupported, isSubscribed, permission, dismissed]);

  const handleSubscribe = async () => {
    const success = await subscribe();
    if (success) {
      setShowPrompt(false);
    }
  };

  const handleDismiss = () => {
    setShowPrompt(false);
    setDismissed(true);
  };

  if (!showPrompt) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 max-w-sm">
      <Card className="p-4 shadow-lg border-2 border-blue-500 bg-white">
        <div className="flex items-start gap-3">
          <div className="p-2 bg-blue-100 rounded-full">
            <Bell className="h-5 w-5 text-blue-600" />
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-gray-900 mb-1">
              Enable Notifications
            </h3>
            <p className="text-sm text-gray-600 mb-3">
              Get notified when your child is ready for pickup
            </p>
            <div className="flex gap-2">
              <Button
                onClick={handleSubscribe}
                disabled={isLoading}
                size="sm"
                className="flex-1"
              >
                {isLoading ? 'Enabling...' : 'Enable'}
              </Button>
              <Button
                onClick={handleDismiss}
                variant="outline"
                size="sm"
              >
                Later
              </Button>
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className="text-gray-400 hover:text-gray-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </Card>
    </div>
  );
}
```

---

## 5. Add Push Notification Settings to Parent Dashboard

Add this to your parent dashboard (e.g., in settings section):

```typescript
import { usePushNotifications } from '../hooks/usePushNotifications';
import { Bell, BellOff } from 'lucide-react';
import { Button } from './ui/button';

function NotificationSettings() {
  const { isSupported, isSubscribed, permission, subscribe, unsubscribe, isLoading } = usePushNotifications();

  if (!isSupported) {
    return (
      <div className="p-4 bg-gray-50 rounded-lg">
        <p className="text-sm text-gray-600">
          Push notifications are not supported in this browser.
        </p>
      </div>
    );
  }

  return (
    <div className="p-4 bg-white rounded-lg border">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          {isSubscribed ? (
            <Bell className="h-5 w-5 text-green-600" />
          ) : (
            <BellOff className="h-5 w-5 text-gray-400" />
          )}
          <h3 className="font-semibold">Push Notifications</h3>
        </div>
        <Button
          onClick={isSubscribed ? unsubscribe : subscribe}
          disabled={isLoading || permission === 'denied'}
          variant={isSubscribed ? "outline" : "default"}
          size="sm"
        >
          {isLoading ? 'Loading...' : isSubscribed ? 'Disable' : 'Enable'}
        </Button>
      </div>
      <p className="text-sm text-gray-600">
        {isSubscribed
          ? 'You will receive notifications when your child is ready for pickup'
          : permission === 'denied'
          ? 'Notifications are blocked. Please enable them in your browser settings.'
          : 'Enable to get notified about dismissals and updates'}
      </p>
    </div>
  );
}
```

---

## 6. Update Cloud Run Deployment Script

Update your deployment command to include VAPID secrets:

```bash
gcloud run deploy school-dismissal \
  --image us-central1-docker.pkg.dev/school-dismissal-1762519982/school-dismissal-repo/school-dismissal:latest \
  --region us-central1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production" \
  --add-cloudsql-instances school-dismissal-1762519982:us-central1:school-dismissal-db \
  --set-secrets "DATABASE_URL=DATABASE_URL:latest,SESSION_SECRET=SESSION_SECRET:latest,RESEND_API_KEY=RESEND_API_KEY:latest,EMAIL_FROM=EMAIL_FROM:latest,ADMIN_EMAILS=ADMIN_EMAILS:latest,APP_URL=APP_URL:latest,VAPID_PUBLIC_KEY=VAPID_PUBLIC_KEY:latest,VAPID_PRIVATE_KEY=VAPID_PRIVATE_KEY:latest" \
  --min-instances 1 \
  --max-instances 3
```

---

## 7. Add Import Statement to routes.ts

At the top of `server/routes.ts`, add:

```typescript
import { sendCheckInConfirmation, sendDismissalNotification, sendGeofenceEntryNotification } from './push-notifications';
```

---

## 8. Add Notification Icons

Create basic notification icons or use your existing logo:
- `client/public/icon-192.png` (192x192)
- `client/public/badge-72.png` (72x72 monochrome)

---

## Testing Locally

1. Start the dev server: `npm run dev`
2. Open in a supported browser (Chrome, Firefox, Edge)
3. Accept notification permissions when prompted
4. Test geofence entry (simulate or use actual location)
5. Test teacher dismissal flow

---

## Deployment Checklist

- [ ] Apply database migration (0002_add_push_subscriptions.sql) to production
- [ ] Build and push Docker image with VAPID secrets
- [ ] Deploy to Cloud Run with VAPID secrets
- [ ] Test push notifications in production
- [ ] Monitor logs for any errors

---

## Troubleshooting

### Notifications not appearing
- Check browser console for errors
- Verify VAPID keys are correct
- Ensure service worker is registered
- Check notification permissions

### Subscription fails
- Verify `/api/push/subscribe` endpoint is working
- Check database has push_subscriptions table
- Verify parent session is valid

### Production issues
- Check Cloud Run logs: `gcloud run services logs read school-dismissal --region=us-central1 --limit=100`
- Verify secrets are set: `gcloud secrets list`
- Test VAPID keys are accessible in environment

---

## Next Steps / Enhancements

1. Add notification preferences (which events to notify)
2. Implement quiet hours
3. Add notification history
4. Support multiple devices per parent
5. Add SMS fallback for critical notifications
6. Implement notification batching to avoid spam
