// Geofencing utility functions and service
import { toast } from "@/hooks/use-toast";

export interface Location {
  latitude: number;
  longitude: number;
  accuracy?: number;
  timestamp?: number;
}

export interface GeofenceConfig {
  id: string;
  name: string;
  type: string;
  centerLat: number;
  centerLng: number;
  radius: number; // in meters
  isActive: boolean;
}

export interface GeofenceStatus {
  isInside: boolean;
  geofenceId?: string;
  distance?: number; // distance to center in meters
}

// Calculate distance between two points using Haversine formula
export function calculateDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000; // Earth's radius in meters
  const dLat = (lat2 - lat1) * (Math.PI / 180);
  const dLng = (lng2 - lng1) * (Math.PI / 180);
  
  const a = 
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1 * (Math.PI / 180)) * Math.cos(lat2 * (Math.PI / 180)) *
    Math.sin(dLng / 2) * Math.sin(dLng / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

// Check if a point is inside a circular geofence
export function isInsideGeofence(
  location: Location,
  geofence: GeofenceConfig
): boolean {
  const distance = calculateDistance(
    location.latitude,
    location.longitude,
    geofence.centerLat,
    geofence.centerLng
  );
  
  return distance <= geofence.radius;
}

// Check location against multiple geofences
export function checkGeofenceStatus(
  location: Location,
  geofences: GeofenceConfig[]
): GeofenceStatus {
  for (const geofence of geofences.filter(g => g.isActive)) {
    const distance = calculateDistance(
      location.latitude,
      location.longitude,
      geofence.centerLat,
      geofence.centerLng
    );
    
    if (distance <= geofence.radius) {
      return {
        isInside: true,
        geofenceId: geofence.id,
        distance
      };
    }
  }
  
  return { isInside: false };
}

// Location tracking service
export class LocationTrackingService {
  private watchId: number | null = null;
  private onLocationUpdate?: (location: Location) => void;
  private onGeofenceEvent?: (event: { type: 'enter' | 'exit'; geofenceId?: string }) => void;
  private lastKnownGeofenceStatus: GeofenceStatus = { isInside: false };

  // Don't request permission automatically - let user decide when to enable
  constructor() {
    console.log("LocationTrackingService initialized (permission will be requested when user enables tracking)");
  }

  private async requestPermission(showToast: boolean = false): Promise<boolean> {
    if (!navigator.geolocation) {
      console.log("Geolocation not supported by browser");
      if (showToast) {
        toast({
          title: "Location Not Supported",
          description: "Your browser doesn't support location services.",
          variant: "destructive",
        });
      }
      return false;
    }

    try {
      // Check if permissions API is available
      if ('permissions' in navigator) {
        const permission = await navigator.permissions.query({ name: 'geolocation' });
        console.log("Geolocation permission status:", permission.state);

        if (permission.state === 'denied') {
          if (showToast) {
            toast({
              title: "Location Permission Denied",
              description: "Please enable location permissions in your browser settings to use location tracking.",
              variant: "destructive",
            });
          }
          return false;
        }
      }

      // Request permission by trying to get current position with more relaxed settings
      await new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
          (position) => {
            console.log("Geolocation permission granted, position:", position.coords);
            resolve(position);
          },
          (error) => {
            console.error("Geolocation permission error:", error);
            reject(error);
          },
          {
            enableHighAccuracy: false,
            timeout: 15000, // Increased timeout
            maximumAge: 300000 // Allow older cached positions
          }
        );
      });

      console.log("Geolocation permission successfully granted");
      return true;
    } catch (error) {
      console.error("Geolocation error during permission request:", error);
      if (showToast) {
        const errorMessage = this.getLocationErrorMessage(error as GeolocationPositionError);
        toast({
          title: "Location Permission Required",
          description: errorMessage,
          variant: "destructive",
        });
      }
      return false;
    }
  }

  private getLocationErrorMessage(error: GeolocationPositionError): string {
    switch (error.code) {
      case error.PERMISSION_DENIED:
        return "Location access denied. Please enable location permissions in your device/browser settings to use this optional feature.";
      case error.POSITION_UNAVAILABLE:
        return "Location information unavailable. Please check your GPS settings.";
      case error.TIMEOUT:
        return "Location request timed out. Please try again.";
      default:
        return "An error occurred while accessing your location.";
    }
  }
  
  startTracking(options: {
    onLocationUpdate?: (location: Location) => void;
    onGeofenceEvent?: (event: { type: 'enter' | 'exit'; geofenceId?: string }) => void;
    geofences?: GeofenceConfig[];
  }): Promise<boolean> {
    return new Promise(async (resolve) => {
      if (!navigator.geolocation) {
        console.log("Geolocation not available");
        toast({
          title: "Location Not Supported",
          description: "Your browser doesn't support location services.",
          variant: "destructive",
        });
        resolve(false);
        return;
      }

      // Check permissions first before starting tracking (with toast notifications)
      try {
        const hasPermission = await this.requestPermission(true);
        if (!hasPermission) {
          console.log("Permission denied for geolocation");
          resolve(false);
          return;
        }
      } catch (error) {
        console.error("Permission request failed:", error);
        resolve(false);
        return;
      }
      
      this.onLocationUpdate = options.onLocationUpdate;
      this.onGeofenceEvent = options.onGeofenceEvent;
      
      console.log("Starting location tracking with watchPosition...");
      
      this.watchId = navigator.geolocation.watchPosition(
        (position) => {
          console.log("Location update received:", position.coords);
          const location: Location = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            timestamp: position.timestamp
          };
          
          // Update location callback
          if (this.onLocationUpdate) {
            this.onLocationUpdate(location);
          }
          
          // Check geofences if provided
          if (options.geofences && this.onGeofenceEvent) {
            const currentStatus = checkGeofenceStatus(location, options.geofences);
            console.log("Geofence status:", currentStatus);
            
            // Detect geofence enter/exit events
            if (currentStatus.isInside !== this.lastKnownGeofenceStatus.isInside) {
              if (currentStatus.isInside && currentStatus.geofenceId) {
                console.log("Entered geofence:", currentStatus.geofenceId);
                this.onGeofenceEvent({
                  type: 'enter',
                  geofenceId: currentStatus.geofenceId
                });
                
                toast({
                  title: "Entered School Zone",
                  description: "You're now in the school pickup area. Teachers will be notified.",
                });
              } else if (this.lastKnownGeofenceStatus.isInside) {
                console.log("Exited geofence:", this.lastKnownGeofenceStatus.geofenceId);
                this.onGeofenceEvent({
                  type: 'exit',
                  geofenceId: this.lastKnownGeofenceStatus.geofenceId
                });
                
                toast({
                  title: "Left School Zone",
                  description: "You've left the school pickup area.",
                });
              }
              
              this.lastKnownGeofenceStatus = currentStatus;
            }
          }
          
          resolve(true);
        },
        (error) => {
          console.error('Geolocation watchPosition error:', error);
          const errorMessage = this.getLocationErrorMessage(error);
          toast({
            title: "Location Tracking Failed",
            description: errorMessage,
            variant: "destructive",
          });
          resolve(false);
        },
        {
          enableHighAccuracy: true,
          timeout: 15000, // Increased timeout
          maximumAge: 60000 // Allow slightly older positions
        }
      );
    });
  }
  
  stopTracking(): void {
    if (this.watchId !== null) {
      navigator.geolocation.clearWatch(this.watchId);
      this.watchId = null;
    }
    
    this.onLocationUpdate = undefined;
    this.onGeofenceEvent = undefined;
    this.lastKnownGeofenceStatus = { isInside: false };
  }
  
  getCurrentLocation(): Promise<Location> {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation not supported'));
        return;
      }
      
      navigator.geolocation.getCurrentPosition(
        (position) => {
          resolve({
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
            accuracy: position.coords.accuracy,
            timestamp: position.timestamp
          });
        },
        (error) => {
          reject(error);
        },
        {
          enableHighAccuracy: true,
          timeout: 10000,
          maximumAge: 30000
        }
      );
    });
  }
}

// Global instance
export const locationService = new LocationTrackingService();