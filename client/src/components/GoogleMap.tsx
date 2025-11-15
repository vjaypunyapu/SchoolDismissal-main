import { useEffect, useRef, useState } from 'react';
import { Loader } from "@googlemaps/js-api-loader";
import type { GeofenceConfig, Location } from '@/lib/geofencing';

interface GoogleMapProps {
  center?: { lat: number; lng: number };
  zoom?: number;
  geofences?: GeofenceConfig[];
  userLocation?: Location;
  onMapReady?: (map: any) => void;
  className?: string;
}

declare global {
  interface Window {
    google?: any;
  }
}

export function GoogleMap({ 
  center = { lat: 40.7128, lng: -74.0060 }, 
  zoom = 15,
  geofences = [],
  userLocation,
  onMapReady,
  className = "w-full h-96 rounded-lg"
}: GoogleMapProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const geofenceCircles = useRef<any[]>([]);
  const userMarker = useRef<any>(null);
  const accuracyCircle = useRef<any>(null);

  useEffect(() => {
    const initializeMap = async () => {
      try {
        const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
        
        if (!apiKey) {
          throw new Error('Google Maps API key not found. Please add VITE_GOOGLE_MAPS_API_KEY to your environment.');
        }

        const loader = new Loader({
          apiKey,
          version: "weekly",
          libraries: ["geometry", "places"]
        });

        await loader.load();

        if (!mapRef.current) return;

        const mapInstance = new window.google.maps.Map(mapRef.current, {
          center,
          zoom,
          mapTypeId: window.google.maps.MapTypeId.ROADMAP,
          // Mobile-friendly controls
          gestureHandling: 'greedy', // Allows one-finger scrolling on mobile
          zoomControl: true,
          mapTypeControl: false, // Hide on mobile to save space
          streetViewControl: false, // Hide on mobile
          fullscreenControl: true,
          styles: [
            {
              featureType: "poi.school",
              elementType: "geometry.fill",
              stylers: [{ color: "#ffeaa7" }]
            },
            {
              featureType: "poi.school",
              elementType: "labels.text.fill",
              stylers: [{ color: "#636e72" }]
            }
          ]
        });

        setMap(mapInstance);
        onMapReady?.(mapInstance);
        setIsLoading(false);
        
        // Add info window for interactions
        const infoWindow = new window.google.maps.InfoWindow();
        
        // Handle map clicks for debugging
        mapInstance.addListener('click', (event: any) => {
          if (event.latLng) {
            console.log('Map clicked at:', event.latLng.toJSON());
          }
        });

      } catch (err) {
        console.error('Error initializing Google Maps:', err);
        setError(err instanceof Error ? err.message : 'Failed to load Google Maps');
        setIsLoading(false);
      }
    };

    initializeMap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [center.lat, center.lng, zoom]); // Removed onMapReady from dependencies to prevent re-initialization

  // Update geofences when they change
  useEffect(() => {
    if (!map) return;

    // Clear existing geofence circles
    geofenceCircles.current.forEach(circle => {
      circle.setMap(null);
    });
    geofenceCircles.current = [];

    // Add new geofence circles
    geofences.forEach((geofence) => {
      if (!geofence.isActive) return;

      const circle = new window.google.maps.Circle({
        strokeColor: geofence.name.includes('School') ? '#3b82f6' : '#ef4444',
        strokeOpacity: 0.8,
        strokeWeight: 2,
        fillColor: geofence.name.includes('School') ? '#3b82f6' : '#ef4444',
        fillOpacity: 0.15,
        map,
        center: { lat: geofence.centerLat, lng: geofence.centerLng },
        radius: geofence.radius,
        clickable: true
      });

      // Add click listener to show geofence info
      circle.addListener('click', (event: any) => {
        if (event.latLng) {
          const infoWindow = new window.google.maps.InfoWindow({
            content: `
              <div class="p-2">
                <h3 class="font-semibold text-gray-900">${geofence.name}</h3>
                <p class="text-sm text-gray-600">Radius: ${geofence.radius}m</p>
                <p class="text-sm text-gray-600">Type: ${geofence.type.replace('_', ' ')}</p>
              </div>
            `,
            position: event.latLng
          });
          infoWindow.open(map);
        }
      });

      geofenceCircles.current.push(circle);

      // Add a marker at the geofence center
      const centerMarker = new window.google.maps.Marker({
        position: { lat: geofence.centerLat, lng: geofence.centerLng },
        map,
        title: geofence.name,
        icon: {
          url: 'https://maps.google.com/mapfiles/ms/icons/blue-dot.png',
          scaledSize: new window.google.maps.Size(32, 32)
        }
      });
    });
  }, [map, geofences]);

  // Update user location marker
  useEffect(() => {
    if (!map || !userLocation) return;

    const newPosition = { lat: userLocation.latitude, lng: userLocation.longitude };

    // Update existing marker or create new one
    if (userMarker.current) {
      // Just update the position - no flicker!
      userMarker.current.setPosition(newPosition);
    } else {
      // Create marker only once
      userMarker.current = new window.google.maps.Marker({
        position: newPosition,
        map,
        title: "Your Location",
        icon: {
          url: 'https://maps.google.com/mapfiles/ms/icons/red-dot.png',
          scaledSize: new window.google.maps.Size(32, 32)
        }
      });
    }

    // Update or create accuracy circle
    if (userLocation.accuracy && userLocation.accuracy > 0) {
      if (accuracyCircle.current) {
        // Update existing circle
        accuracyCircle.current.setCenter(newPosition);
        accuracyCircle.current.setRadius(userLocation.accuracy);
      } else {
        // Create circle only once
        accuracyCircle.current = new window.google.maps.Circle({
          strokeColor: '#4ade80',
          strokeOpacity: 0.8,
          strokeWeight: 1,
          fillColor: '#4ade80',
          fillOpacity: 0.1,
          map,
          center: newPosition,
          radius: userLocation.accuracy
        });
      }
    } else if (accuracyCircle.current) {
      // Remove accuracy circle if no accuracy data
      accuracyCircle.current.setMap(null);
      accuracyCircle.current = null;
    }

    // Only pan to new location if it's significantly different (> 50 meters)
    // This prevents unnecessary map movement
    const currentCenter = map.getCenter();
    if (currentCenter) {
      const distance = window.google.maps.geometry.spherical.computeDistanceBetween(
        new window.google.maps.LatLng(currentCenter.lat(), currentCenter.lng()),
        new window.google.maps.LatLng(newPosition.lat, newPosition.lng)
      );

      // Only recenter if user moved more than 50 meters
      if (distance > 50) {
        map.panTo(newPosition);
      }
    }
  }, [map, userLocation]);

  if (error) {
    return (
      <div className={`${className} bg-red-50 border border-red-200 rounded-lg flex items-center justify-center`}>
        <div className="text-center p-6">
          <div className="text-red-600 mb-2">
            <svg className="w-12 h-12 mx-auto" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.732-.833-2.5 0L4.268 18.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <h3 className="text-lg font-medium text-red-900 mb-2">Map Error</h3>
          <p className="text-red-700 text-sm">{error}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="relative">
      <div 
        ref={mapRef} 
        className={className}
        data-testid="google-map"
      />
      {isLoading && (
        <div className={`${className} absolute inset-0 bg-gray-50 flex items-center justify-center rounded-lg`}>
          <div className="text-center">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
            <div className="text-gray-600">Loading map...</div>
          </div>
        </div>
      )}
    </div>
  );
}