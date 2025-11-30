import { Button } from "@/components/ui/button";
import { GoogleMap } from "@/components/GoogleMap";
import { MapPin, Navigation } from "lucide-react";
import type { Location, GeofenceConfig } from "@/lib/geofencing";
import type { GeofenceEventData } from "@/hooks/useGeofencing";

interface LocationTrackerProps {
  sessionId: string | null;
  currentLocation: Location | null;
  isTracking: boolean;
  geofenceEvents: GeofenceEventData[];
  geofences: GeofenceConfig[];
  startTracking: () => Promise<boolean>;
  stopTracking: () => void;
  isInsideGeofence: (geofenceId: string) => boolean;
  onLocationUpdate?: (location: any) => void;
}

export function LocationTracker({
  sessionId,
  currentLocation,
  isTracking,
  geofenceEvents,
  geofences,
  startTracking,
  stopTracking,
  isInsideGeofence,
}: LocationTrackerProps) {
  if (!sessionId) {
    return null;
  }

  return (
    <div data-testid="location-tracker">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3 flex-1">
          <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
            isTracking ? 'bg-green-100 dark:bg-green-900/20' : 'bg-gray-100 dark:bg-gray-800'
          }`}>
            <MapPin className={`w-5 h-5 ${
              isTracking ? 'text-green-600 dark:text-green-400' : 'text-gray-600 dark:text-gray-400'
            }`} />
          </div>
          <div className="flex-1">
            <div className="flex items-center gap-2">
              <h3 className="font-semibold text-gray-900 dark:text-white">
                Location Tracking
              </h3>
              <span className="text-xs bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400 px-2 py-0.5 rounded-full">
                Optional
              </span>
            </div>
            <div className="flex items-center gap-2 mt-1">
              <div className={`w-2 h-2 rounded-full ${
                isTracking ? 'bg-green-500 animate-pulse' : 'bg-gray-400'
              }`} />
              <span className="text-sm text-gray-600 dark:text-gray-400">
                {isTracking ? 'Active' : 'Tap Enable to auto-notify teachers when you arrive'}
              </span>
              {isTracking && geofences.some(g => isInsideGeofence(g.id)) && (
                <>
                  <span className="text-gray-400">•</span>
                  <span className="text-sm text-green-600 dark:text-green-400">
                    In School Zone
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          {isTracking ? (
            <Button
              onClick={stopTracking}
              variant="outline"
              size="sm"
              className="text-red-600 border-red-300 hover:bg-red-50"
              data-testid="button-stop-tracking"
            >
              Stop
            </Button>
          ) : (
            <Button
              onClick={startTracking}
              className="bg-gradient-to-r from-blue-500 to-cyan-500 hover:from-blue-600 hover:to-cyan-600 text-white"
              size="sm"
              data-testid="button-start-tracking"
            >
              <Navigation className="w-4 h-4 mr-2" />
              Enable
            </Button>
          )}
        </div>
      </div>
      
      {/* Recent Geofence Events */}
      {geofenceEvents.length > 0 && (
        <div className="bg-white dark:bg-gray-800 rounded-lg p-4 border mb-4">
          <h4 className="font-medium text-gray-800 dark:text-gray-200 mb-3">Recent Events</h4>
          <div className="space-y-2 max-h-32 overflow-y-auto">
            {geofenceEvents.slice(0, 5).map((event, index) => (
              <div key={index} className="flex items-center justify-between py-1 px-2 rounded bg-gray-50 dark:bg-gray-700">
                <div className="flex items-center space-x-2">
                  <div className={`w-2 h-2 rounded-full ${
                    event.type === 'enter' ? 'bg-green-500' : 'bg-red-500'
                  }`} />
                  <span className="text-sm">
                    {event.type === 'enter' ? 'Entered' : 'Exited'} {event.geofenceName || event.geofenceId}
                  </span>
                </div>
                <span className="text-xs text-gray-500">
                  {new Date(event.timestamp).toLocaleTimeString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}