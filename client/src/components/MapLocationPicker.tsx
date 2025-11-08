import { useEffect, useRef, useState } from 'react';
import { Loader } from "@googlemaps/js-api-loader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Search } from "lucide-react";

interface MapLocationPickerProps {
  onLocationSelect: (location: { lat: number; lng: number; radius: number }) => void;
  initialLocation?: { lat: number; lng: number; radius?: number };
  className?: string;
}

declare global {
  interface Window {
    google?: any;
  }
}

export function MapLocationPicker({
  onLocationSelect,
  initialLocation,
  className = "w-full h-96 rounded-lg"
}: MapLocationPickerProps) {
  const mapRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedLocation, setSelectedLocation] = useState<{ lat: number; lng: number } | null>(
    initialLocation ? { lat: initialLocation.lat, lng: initialLocation.lng } : null
  );
  const [radius, setRadius] = useState<number>(initialLocation?.radius || 50);
  const [searchAddress, setSearchAddress] = useState<string>('');
  const markerRef = useRef<any>(null);
  const circleRef = useRef<any>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const autocompleteRef = useRef<any>(null);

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

        // Default to a reasonable center (can be customized based on school location)
        const defaultCenter = initialLocation
          ? { lat: initialLocation.lat, lng: initialLocation.lng }
          : { lat: 39.0458, lng: -77.4875 }; // Reston, VA area as default

        const mapInstance = new window.google.maps.Map(mapRef.current, {
          center: defaultCenter,
          zoom: 17,
          mapTypeId: window.google.maps.MapTypeId.ROADMAP,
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
        setIsLoading(false);

        // Set up Google Places Autocomplete using the new API
        if (searchInputRef.current) {
          // Use the Autocomplete widget bound to the input field
          const autocomplete = new window.google.maps.places.Autocomplete(searchInputRef.current, {
            fields: ['geometry', 'formatted_address', 'name', 'place_id'],
            types: ['address', 'establishment']
          });

          // Bind the autocomplete to the map bounds
          autocomplete.bindTo('bounds', mapInstance);

          autocomplete.addListener('place_changed', () => {
            const place = autocomplete.getPlace();

            if (!place.geometry || !place.geometry.location) {
              console.log("No details available for input: '" + place.name + "'");
              return;
            }

            const location = {
              lat: place.geometry.location.lat(),
              lng: place.geometry.location.lng()
            };

            setSelectedLocation(location);
            setSearchAddress(place.formatted_address || place.name || '');
            updateMarkerAndCircle(mapInstance, location, radius);
          });

          autocompleteRef.current = autocomplete;
        }

        // Add click listener to select location
        mapInstance.addListener('click', (event: any) => {
          if (event.latLng) {
            const location = {
              lat: event.latLng.lat(),
              lng: event.latLng.lng()
            };
            setSelectedLocation(location);
            updateMarkerAndCircle(mapInstance, location, radius);
          }
        });

        // If initial location is provided, show it on the map
        if (initialLocation) {
          updateMarkerAndCircle(mapInstance, { lat: initialLocation.lat, lng: initialLocation.lng }, radius);
        }

      } catch (err) {
        console.error('Error initializing Google Maps:', err);
        setError(err instanceof Error ? err.message : 'Failed to load Google Maps');
        setIsLoading(false);
      }
    };

    initializeMap();
  }, []);

  const updateMarkerAndCircle = (mapInstance: any, location: { lat: number; lng: number }, radiusValue: number) => {
    // Remove existing marker and circle
    if (markerRef.current) {
      markerRef.current.setMap(null);
    }
    if (circleRef.current) {
      circleRef.current.setMap(null);
    }

    // Add new marker
    markerRef.current = new window.google.maps.Marker({
      position: location,
      map: mapInstance,
      title: "Pickup Zone Location",
      icon: {
        url: 'https://maps.google.com/mapfiles/ms/icons/blue-dot.png',
        scaledSize: new window.google.maps.Size(40, 40)
      },
      animation: window.google.maps.Animation.DROP,
      draggable: true
    });

    // Add drag listener to update location
    markerRef.current.addListener('dragend', (event: any) => {
      const newLocation = {
        lat: event.latLng.lat(),
        lng: event.latLng.lng()
      };
      setSelectedLocation(newLocation);
      updateMarkerAndCircle(mapInstance, newLocation, radiusValue);
    });

    // Add circle to represent the geofence
    circleRef.current = new window.google.maps.Circle({
      strokeColor: '#3b82f6',
      strokeOpacity: 0.8,
      strokeWeight: 2,
      fillColor: '#3b82f6',
      fillOpacity: 0.2,
      map: mapInstance,
      center: location,
      radius: radiusValue,
      editable: false
    });

    // Center map on the selected location
    mapInstance.panTo(location);
  };

  const handleRadiusChange = (newRadius: number) => {
    setRadius(newRadius);
    if (map && selectedLocation) {
      updateMarkerAndCircle(map, selectedLocation, newRadius);
    }
  };

  const handleConfirm = () => {
    if (selectedLocation) {
      onLocationSelect({
        lat: selectedLocation.lat,
        lng: selectedLocation.lng,
        radius
      });
    }
  };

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
    <div className="space-y-4">
      {/* Address Search Input */}
      <div className="relative">
        <Label htmlFor="address-search" className="text-sm font-medium mb-2 block">
          Search for an Address
        </Label>
        <div className="relative">
          <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground z-10 pointer-events-none" />
          <Input
            id="address-search"
            ref={searchInputRef}
            type="text"
            placeholder="Enter address, school name, or landmark..."
            value={searchAddress}
            onChange={(e) => setSearchAddress(e.target.value)}
            className="pl-10"
            autoComplete="off"
          />
        </div>
        <p className="text-xs text-muted-foreground mt-1">
          Start typing to search, or click directly on the map below
        </p>
      </div>

      <div className="relative">
        <div
          ref={mapRef}
          className={className}
          data-testid="map-location-picker"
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

      <div className="space-y-3 bg-blue-50 dark:bg-blue-950 p-4 rounded-lg border border-blue-200 dark:border-blue-800">
        <p className="text-sm text-blue-800 dark:text-blue-200 font-medium">
          Click on the map to select the pickup zone location. You can drag the marker to adjust.
        </p>

        <div className="space-y-2">
          <Label htmlFor="radius" className="text-sm font-medium">
            Geofence Radius (meters)
          </Label>
          <div className="flex items-center gap-3">
            <Input
              id="radius"
              type="number"
              value={radius}
              onChange={(e) => handleRadiusChange(Number(e.target.value))}
              min="10"
              max="500"
              step="5"
              className="w-32"
            />
            <span className="text-sm text-muted-foreground">
              Current: {radius}m ({Math.round(radius * 3.28084)}ft)
            </span>
          </div>
        </div>

        {selectedLocation && (
          <div className="text-sm space-y-1">
            <p className="font-medium text-blue-900 dark:text-blue-100">Selected Location:</p>
            <p className="text-blue-700 dark:text-blue-300 font-mono text-xs">
              Lat: {selectedLocation.lat.toFixed(6)}, Lng: {selectedLocation.lng.toFixed(6)}
            </p>
          </div>
        )}

        <Button
          onClick={handleConfirm}
          disabled={!selectedLocation}
          className="w-full"
          variant={selectedLocation ? "default" : "secondary"}
        >
          {selectedLocation ? "Confirm Location" : "Select a location on the map"}
        </Button>
      </div>
    </div>
  );
}
