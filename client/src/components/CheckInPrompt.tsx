import { useState } from 'react';
import { MapPin, X, Check } from 'lucide-react';
import { Button } from './ui/button';
import { Card } from './ui/card';

interface CheckInPromptProps {
  geofenceName?: string;
  onCheckIn: () => void;
  onDismiss: () => void;
}

export function CheckInPrompt({ geofenceName, onCheckIn, onDismiss }: CheckInPromptProps) {
  const [isCheckingIn, setIsCheckingIn] = useState(false);

  const handleCheckIn = async () => {
    setIsCheckingIn(true);
    await onCheckIn();
    setIsCheckingIn(false);
  };

  return (
    <div className="fixed inset-x-0 bottom-20 z-50 flex justify-center px-4 pointer-events-none">
      <Card className="w-full max-w-md shadow-2xl border-2 border-blue-500 bg-white pointer-events-auto animate-slide-up">
        <div className="p-6">
          <div className="flex items-start gap-4">
            <div className="p-3 bg-blue-100 rounded-full flex-shrink-0">
              <MapPin className="h-6 w-6 text-blue-600" />
            </div>
            <div className="flex-1 min-w-0">
              <h3 className="font-bold text-lg text-gray-900 mb-1">
                You're at {geofenceName || 'school'}!
              </h3>
              <p className="text-sm text-gray-600 mb-4">
                Ready to check in for pickup? Teachers will be notified immediately.
              </p>
              <div className="flex gap-2">
                <Button
                  onClick={handleCheckIn}
                  disabled={isCheckingIn}
                  className="flex-1 bg-blue-600 hover:bg-blue-700"
                  size="lg"
                >
                  {isCheckingIn ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Checking In...
                    </>
                  ) : (
                    <>
                      <Check className="h-4 w-4 mr-2" />
                      Check In Now
                    </>
                  )}
                </Button>
                <Button
                  onClick={onDismiss}
                  variant="outline"
                  size="lg"
                  disabled={isCheckingIn}
                >
                  <X className="h-4 w-4 mr-2" />
                  Not Yet
                </Button>
              </div>
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
