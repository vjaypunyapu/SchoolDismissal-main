import { useState, useEffect } from 'react';
import { Bell, X } from 'lucide-react';
import { usePushNotifications } from '../hooks/usePushNotifications';
import { Button } from './ui/button';
import { Card } from './ui/card';
import { useToast } from '../hooks/use-toast';

export function PushNotificationPrompt() {
  const [showPrompt, setShowPrompt] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const { toast } = useToast();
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
    } else if (isSubscribed) {
      // Hide prompt immediately if user is subscribed
      setShowPrompt(false);
    }
  }, [isSupported, isSubscribed, permission, dismissed]);

  const handleSubscribe = async () => {
    const success = await subscribe();
    if (success) {
      setShowPrompt(false);
      toast({
        title: "Notifications Enabled!",
        description: "You'll receive notifications when your child is ready for pickup.",
      });
    } else {
      toast({
        title: "Failed to Enable Notifications",
        description: "Please check your browser settings and try again. Make sure you're logged in.",
        variant: "destructive",
      });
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
