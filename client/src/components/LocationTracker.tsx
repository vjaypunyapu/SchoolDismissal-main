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
    <div className="mb-8" data-testid="location-tracker">
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg font-semibold text-gray-800 dark:text-gray-200 flex items-center gap-2">
          <MapPin className="w-5 h-5 text-blue-600" />
          Location Tracking
        </h3>
        <div className="flex items-center space-x-2">
          {isTracking ? (
            <Button
              onClick={stopTracking}
              variant="destructive"
              size="sm"
              data-testid="button-stop-tracking"
            >
              Stop Tracking
            </Button>
          ) : (
            <Button
              onClick={startTracking}
              className="bg-blue-600 hover:bg-blue-700"
              size="sm"
              data-testid="button-start-tracking"
            >
              <Navigation className="w-4 h-4 mr-2" />
              Enable Location
            </Button>
          )}
        </div>
      </div>
      
      {/* Map Display */}
      <GoogleMap 
        center={currentLocation ? { lat: currentLocation.latitude, lng: currentLocation.longitude } : { lat: 40.7128, lng: -74.0060 }}
        userLocation={currentLocation || undefined}
        geofences={geofences}
        className="w-full h-64 rounded-lg border mb-4"
      />
      
      {/* Location Status Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
        <div className="bg-white dark:bg-gray-800 rounded-lg p-3 border">
          <div className="flex items-center space-x-2">
            <div className={`w-2 h-2 rounded-full ${
              isTracking ? 'bg-green-500 animate-pulse' : 'bg-gray-400'
            }`} />
            <span className="text-sm font-medium">
              {isTracking ? 'Tracking Active' : 'Tracking Stopped'}
            </span>
          </div>
        </div>
        
        <div className="bg-white dark:bg-gray-800 rounded-lg p-3 border">
          <div className="text-sm">
            <span className="font-medium">In School Zone: </span>
            <span className={geofences.some(g => isInsideGeofence(g.id)) ? 'text-green-600' : 'text-gray-500'}>
              {geofences.some(g => isInsideGeofence(g.id)) ? 'Yes' : 'No'}
            </span>
          </div>
        </div>
        
        <div className="bg-white dark:bg-gray-800 rounded-lg p-3 border">
          <div className="text-sm">
            <span className="font-medium">Events: </span>
            <span className="text-gray-600">{geofenceEvents.length}</span>
          </div>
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