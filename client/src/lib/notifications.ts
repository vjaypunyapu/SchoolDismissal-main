// Browser Push Notifications Utility

export async function requestNotificationPermission(): Promise<NotificationPermission> {
  if (!("Notification" in window)) {
    console.warn("This browser does not support notifications");
    return "denied";
  }

  if (Notification.permission === "granted") {
    return "granted";
  }

  if (Notification.permission !== "denied") {
    return await Notification.requestPermission();
  }

  return Notification.permission;
}

export function showNotification(title: string, options?: NotificationOptions) {
  if (!("Notification" in window)) {
    console.warn("This browser does not support notifications");
    return;
  }

  if (Notification.permission === "granted") {
    new Notification(title, {
      icon: "/favicon.ico",
      badge: "/favicon.ico",
      ...options,
    });
  }
}

export function showCheckInNotification(childName: string, queuePosition?: number) {
  showNotification("Child Checked In", {
    body: queuePosition 
      ? `${childName} has been checked in. Queue position: #${queuePosition}`
      : `${childName} has been checked in successfully.`,
    tag: "check-in",
  });
}

export function showReleaseNotification(childName: string) {
  showNotification("Child Released", {
    body: `${childName} has been released and is ready for pickup!`,
    tag: "release",
  });
}

export function showAnnouncementNotification(title: string, message: string, priority: string) {
  const priorityEmoji = priority === "urgent" ? "🚨" : priority === "high" ? "⚠️" : "📢";
  showNotification(`${priorityEmoji} ${title}`, {
    body: message,
    tag: "announcement",
    requireInteraction: priority === "urgent",
  });
}

export function showQueueUpdateNotification(childName: string, newPosition: number) {
  showNotification("Queue Update", {
    body: `${childName} is now #${newPosition} in the queue`,
    tag: "queue-update",
  });
}

export function showETANotification(childName: string, estimatedMinutes: number) {
  showNotification("ETA Update", {
    body: `${childName} will be ready in approximately ${estimatedMinutes} minutes`,
    tag: "eta",
  });
}
