import { useEffect, useRef } from 'react';
import { MapPin, Navigation, Circle } from 'lucide-react';
import type { Location } from '@/lib/geofencing';

interface SimpleMapProps {
  center?: { lat: number; lng: number };
  userLocation?: Location;
  geofences?: Array<{
    id: string;
    name: string;
    centerLat: number;
    centerLng: number;
    radius: number;
    isActive: boolean;
  }>;
  className?: string;
}

export function SimpleMap({ 
  center = { lat: 40.7128, lng: -74.0060 }, 
  userLocation,
  geofences = [],
  className = "w-full h-96 rounded-lg bg-gray-50 border"
}: SimpleMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);

  // Calculate distance between two points for display purposes
  const calculateDistance = (lat1: number, lng1: number, lat2: number, lng2: number): number => {
    const R = 6371000; // Earth's radius in meters
    const dLat = (lat2 - lat1) * (Math.PI / 180);
    const dLng = (lng2 - lng1) * (Math.PI / 180);
    
    const a = 
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
    
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
  };

  const isInsideGeofence = (location: Location, geofence: any): boolean => {
    const distance = calculateDistance(
      location.latitude,
      location.longitude,
      geofence.centerLat,
      geofence.centerLng
    );
    return distance <= geofence.radius;
  };

  const activeGeofences = geofences.filter(g => g.isActive);
  const userIsInSchoolZone = userLocation && activeGeofences.some(g => isInsideGeofence(userLocation, g));

  return (
    <div className={className} ref={mapRef} data-testid="simple-map">
      <div className="relative w-full h-full flex flex-col items-center justify-center p-6 space-y-6">
        
        {/* School Location Indicator */}
        <div className="text-center space-y-2">
          <div className="flex items-center justify-center">
            <div className="relative">
              <MapPin className="w-12 h-12 text-blue-600" />
              <Circle className="absolute -inset-2 w-16 h-16 text-blue-200 animate-pulse" />
            </div>
          </div>
          <h3 className="font-semibold text-gray-800">School Pickup Zone</h3>
          <p className="text-sm text-gray-600">
            {activeGeofences.length > 0 
              ? `${activeGeofences[0].name} (${activeGeofences[0].radius}m radius)`
              : 'No active pickup zones configured'
            }
          </p>
        </div>

        {/* Geofence Status */}
        {activeGeofences.length > 0 && (
          <div className="bg-white rounded-lg p-4 border shadow-sm w-full max-w-md">
            <div className="flex items-center space-x-3">
              <div className={`w-3 h-3 rounded-full ${userIsInSchoolZone ? 'bg-green-500 animate-pulse' : 'bg-gray-300'}`} />
              <div>
                <p className="font-medium text-gray-800">
                  {userIsInSchoolZone ? 'Inside School Zone' : 'Outside School Zone'}
                </p>
                <p className="text-sm text-gray-600">
                  {userIsInSchoolZone 
                    ? 'Teachers will be notified of your arrival'
                    : 'Move closer to the school to check in'
                  }
                </p>
              </div>
            </div>
          </div>
        )}

        {/* User Location Info */}
        {userLocation && (
          <div className="bg-white rounded-lg p-4 border shadow-sm w-full max-w-md">
            <div className="flex items-center space-x-3">
              <Navigation className="w-5 h-5 text-green-600" />
              <div>
                <p className="font-medium text-gray-800">Your Location</p>
                <p className="text-xs text-gray-500 font-mono">
                  {userLocation.latitude.toFixed(6)}, {userLocation.longitude.toFixed(6)}
                </p>
                {userLocation.accuracy && (
                  <p className="text-xs text-gray-500">
                    Accuracy: ±{Math.round(userLocation.accuracy)}m
                  </p>
                )}
                {activeGeofences.length > 0 && (
                  <p className="text-xs text-gray-500">
                    Distance to school: {Math.round(calculateDistance(
                      userLocation.latitude,
                      userLocation.longitude,
                      activeGeofences[0].centerLat,
                      activeGeofences[0].centerLng
                    ))}m
                  </p>
                )}
              </div>
            </div>
          </div>
        )}

        {/* No Location Message */}
        {!userLocation && (
          <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4 w-full max-w-md">
            <div className="flex items-center space-x-3">
              <Navigation className="w-5 h-5 text-yellow-600" />
              <div>
                <p className="font-medium text-yellow-800">Location Not Available</p>
                <p className="text-sm text-yellow-700">
                  Enable location tracking to see your position relative to the school
                </p>
              </div>
            </div>
          </div>
        )}

        {/* Interactive Map Placeholder */}
        <div className="text-center space-y-2">
          <p className="text-sm text-gray-500">
            Interactive map with Google Maps API
          </p>
          <p className="text-xs text-gray-400">
            Shows school location, pickup zones, and your real-time position
          </p>
        </div>

        {/* Geofence Details */}
        {activeGeofences.length > 0 && (
          <div className="w-full max-w-md space-y-2">
            <h4 className="font-medium text-gray-700 text-sm">Active Pickup Zones:</h4>
            {activeGeofences.map((geofence) => (
              <div key={geofence.id} className="bg-blue-50 border border-blue-200 rounded p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-blue-800">{geofence.name}</span>
                  <span className="text-xs text-blue-600">{geofence.radius}m radius</span>
                </div>
                {userLocation && (
                  <div className="mt-1">
                    <span className={`text-xs px-2 py-1 rounded ${
                      isInsideGeofence(userLocation, geofence)
                        ? 'bg-green-100 text-green-800'
                        : 'bg-gray-100 text-gray-600'
                    }`}>
                      {isInsideGeofence(userLocation, geofence) ? 'Inside' : 'Outside'}
                    </span>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}