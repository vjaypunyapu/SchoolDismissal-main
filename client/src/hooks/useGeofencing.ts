import { useState, useEffect, useCallback } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { apiRequest, queryClient } from '@/lib/queryClient';
import { locationService, type Location, type GeofenceConfig } from '@/lib/geofencing';
import { toast } from '@/hooks/use-toast';
import { useWebSocket } from '@/hooks/useWebSocket';

export interface GeofenceEventData {
  type: 'enter' | 'exit';
  geofenceId: string;
  geofenceName?: string;
  timestamp: string;
}

export function useGeofencing(sessionId?: string) {
  const [currentLocation, setCurrentLocation] = useState<Location | null>(null);
  const [isTracking, setIsTracking] = useState(false);
  const [geofenceEvents, setGeofenceEvents] = useState<GeofenceEventData[]>([]);
  const [showCheckInPrompt, setShowCheckInPrompt] = useState(false);
  const [checkInGeofence, setCheckInGeofence] = useState<GeofenceConfig | null>(null);
  
  // Fetch active geofences
  const geofencesQuery = useQuery({
    queryKey: ['/api/geofences'],
    enabled: !!sessionId,
  });

  // Setup WebSocket for real-time geofence events with authentication
  const { isConnected, isAuthenticated, lastMessage } = useWebSocket({ sessionId });
  
  useEffect(() => {
    if (lastMessage && lastMessage.type === 'geofence_event') {
      const event = lastMessage.data;
      const geofence = (geofencesQuery.data as GeofenceConfig[])?.find((g: GeofenceConfig) => g.id === event.geofenceId);
      
      setGeofenceEvents(prev => [{
        type: event.eventType,
        geofenceId: event.geofenceId,
        geofenceName: geofence?.name,
        timestamp: event.timestamp
      }, ...prev.slice(0, 9)]); // Keep last 10 events
    }
  }, [lastMessage, geofencesQuery.data]);

  // Location tracking mutation
  const trackLocationMutation = useMutation({
    mutationFn: async (location: Location) => {
      if (!sessionId) throw new Error('No session ID provided');
      
      return await apiRequest('/api/location/track', {
        method: 'POST',
        body: JSON.stringify({
          sessionId,
          latitude: location.latitude,
          longitude: location.longitude,
          accuracy: location.accuracy
        })
      });
    },
    onError: (error) => {
      console.error('Location tracking failed:', error);
    }
  });

  // Handle location updates
  const handleLocationUpdate = useCallback(async (location: Location) => {
    setCurrentLocation(location);
    
    // Send location to server if we have a session
    if (sessionId && !trackLocationMutation.isPending) {
      try {
        await trackLocationMutation.mutateAsync(location);
      } catch (error) {
        // Error is already logged in the mutation
      }
    }
  }, [sessionId, trackLocationMutation]);

  // Handle geofence events from the location service
  const handleGeofenceEvent = useCallback((event: { type: 'enter' | 'exit'; geofenceId?: string }) => {
    const geofences = geofencesQuery.data as GeofenceConfig[] || [];
    const geofence = geofences.find((g: GeofenceConfig) => g.id === event.geofenceId);

    if (geofence) {
      setGeofenceEvents(prev => [{
        type: event.type,
        geofenceId: geofence.id,
        geofenceName: geofence.name,
        timestamp: new Date().toISOString()
      }, ...prev.slice(0, 9)]);

      // Show check-in prompt when entering geofence (instead of auto check-in)
      if (event.type === 'enter') {
        setCheckInGeofence(geofence);
        setShowCheckInPrompt(true);
      } else if (event.type === 'exit') {
        setShowCheckInPrompt(false);
        setCheckInGeofence(null);
      }
    }
  }, [geofencesQuery.data]);

  // Start location tracking
  const startTracking = useCallback(async () => {
    if (!sessionId || !geofencesQuery.data) {
      toast({
        title: "Cannot Start Tracking",
        description: "Session not available or geofences not loaded.",
        variant: "destructive",
      });
      return false;
    }

    const success = await locationService.startTracking({
      onLocationUpdate: handleLocationUpdate,
      onGeofenceEvent: handleGeofenceEvent,
      geofences: geofencesQuery.data as GeofenceConfig[] || []
    });

    setIsTracking(success);
    
    if (success) {
      toast({
        title: "Location Tracking Started",
        description: "We'll notify teachers when you arrive at school.",
      });
    }

    return success;
  }, [sessionId, geofencesQuery.data, handleLocationUpdate, handleGeofenceEvent]);

  // Stop location tracking
  const stopTracking = useCallback(() => {
    locationService.stopTracking();
    setIsTracking(false);
    setCurrentLocation(null);
    
    toast({
      title: "Location Tracking Stopped",
      description: "You're no longer sharing your location.",
    });
  }, []);

  // Get current location once
  const getCurrentLocation = useCallback(async (): Promise<Location | null> => {
    try {
      const location = await locationService.getCurrentLocation();
      setCurrentLocation(location);
      return location;
    } catch (error) {
      console.error('Failed to get current location:', error);
      toast({
        title: "Location Error",
        description: "Unable to get your current location. Please check permissions.",
        variant: "destructive",
      });
      return null;
    }
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (isTracking) {
        locationService.stopTracking();
      }
    };
  }, [isTracking]);

  // Handler to dismiss check-in prompt
  const dismissCheckInPrompt = useCallback(() => {
    setShowCheckInPrompt(false);
  }, []);

  return {
    // State
    currentLocation,
    isTracking,
    geofenceEvents,
    geofences: (geofencesQuery.data as GeofenceConfig[]) || [],
    showCheckInPrompt,
    checkInGeofence,

    // Loading states
    isLoadingGeofences: geofencesQuery.isLoading,
    isTrackingLocation: trackLocationMutation.isPending,

    // Connection status
    isWebSocketConnected: isConnected,

    // Actions
    startTracking,
    stopTracking,
    getCurrentLocation,
    dismissCheckInPrompt,

    // Helpers
    isInsideGeofence: (geofenceId: string) => {
      if (!currentLocation || !geofencesQuery.data) return false;
      
      const geofences = geofencesQuery.data as GeofenceConfig[];
      const geofence = geofences.find((g: GeofenceConfig) => g.id === geofenceId);
      if (!geofence) return false;
      
      const R = 6371000; // Earth's radius in meters
      const dLat = (geofence.centerLat - currentLocation.latitude) * (Math.PI / 180);
      const dLng = (geofence.centerLng - currentLocation.longitude) * (Math.PI / 180);
      
      const a = 
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(currentLocation.latitude * (Math.PI / 180)) * Math.cos(geofence.centerLat * (Math.PI / 180)) *
        Math.sin(dLng / 2) * Math.sin(dLng / 2);
      
      const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      const distance = R * c;
      
      return distance <= geofence.radius;
    }
  };
}