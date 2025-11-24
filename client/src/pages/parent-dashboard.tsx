import { useState, useEffect, useRef } from "react";
import { useLocation, useRoute } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useGeofencing } from "@/hooks/useGeofencing";
import { LocationTracker } from "@/components/LocationTracker";
import { 
  requestNotificationPermission, 
  showCheckInNotification, 
  showReleaseNotification,
  showAnnouncementNotification 
} from "@/lib/notifications";
import { CarIcon, UserIcon, LogOutIcon, ShieldCheckIcon, TrashIcon, CheckCircle, Clock, AlertCircle, Users, Plus, Home, Bell, BellOff, Edit2, Image, QrCode } from "lucide-react";
import type { Parent, Child, AuthorizedPickupPerson } from "@shared/schema";
import { AnnouncementsList } from "@/components/AnnouncementsList";
import { PushNotificationPrompt } from "@/components/PushNotificationPrompt";
import { CheckInPrompt } from "@/components/CheckInPrompt";

const childSchema = z.object({
  name: z.string().min(1, "Child name is required"),
  carNumber: z.string().min(1, "Car number is required"),
  schoolId: z.string().min(1, "School is required"),
});

const childUpdateSchema = z.object({
  photoUrl: z.string().optional(),
  specialInstructions: z.string().optional(),
});

const authorizedPickupSchema = z.object({
  name: z.string().min(1, "Name is required"),
  relationship: z.string().min(1, "Relationship is required"),
  verificationCode: z.string().min(4, "Verification code must be at least 4 characters"),
});

type ChildForm = z.infer<typeof childSchema>;
type ChildUpdateForm = z.infer<typeof childUpdateSchema>;
type AuthorizedPickupForm = z.infer<typeof authorizedPickupSchema>;

export default function ParentDashboard() {
  const [, params] = useRoute("/parent/:parentId");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [currentParent, setCurrentParent] = useState<Parent | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);

  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(false);
  const [editingChild, setEditingChild] = useState<Child | null>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);
  const [qrCodeDialogOpen, setQrCodeDialogOpen] = useState(false);
  const [selectedChildForQR, setSelectedChildForQR] = useState<Child | null>(null);
  const [qrCodeData, setQrCodeData] = useState<{ qrCode: string; qrData: string } | null>(null);

  const lastKnownStatusRef = useRef(new Map<string, { status: string; dismissedAt?: string | null }>());
  const hasHydratedStatusesRef = useRef(false);
  
  // Connect to WebSocket with sessionId for real-time updates
  const { lastMessage, isConnected, reconnect, connectionAttempts, maxReconnectAttempts, isReconnecting } = useWebSocket(sessionId ? { sessionId } : {});
  
  // Request notification permission on component mount
  useEffect(() => {
    requestNotificationPermission().then((permission) => {
      setNotificationsEnabled(permission === "granted");
    });
  }, []);

  // Initialize geofencing for parent
  const {
    currentLocation,
    isTracking,
    geofenceEvents,
    geofences,
    startTracking,
    stopTracking,
    isInsideGeofence,
    showCheckInPrompt,
    checkInGeofence,
    dismissCheckInPrompt
  } = useGeofencing(sessionId || undefined);

  useEffect(() => {
    // Get parent info and session from localStorage
    const parentData = localStorage.getItem("currentParent");
    const parentSessionId = localStorage.getItem("parentSessionId");
    
    console.log(`🔍 Parent dashboard loading: parentData=${!!parentData}, parentSessionId=${parentSessionId}`);
    
    if (parentData && parentSessionId) {
      const parent = JSON.parse(parentData);
      setCurrentParent(parent);
      setSessionId(parentSessionId);
      console.log(`✅ Parent session loaded: parentId=${parent.id}, sessionId=${parentSessionId}`);
    } else {
      console.log(`❌ Missing session data: parentData=${!!parentData}, parentSessionId=${!!parentSessionId}`);
      setLocation("/");
    }
  }, [setLocation]);

  // Listen for WebSocket messages
  useEffect(() => {
    console.log(`🔄 Parent dashboard message effect triggered: hasMessage=${!!lastMessage}, hasParent=${!!currentParent}, parentId=${currentParent?.id}`);
    
    if (lastMessage && currentParent) {
      console.log(`📨 Parent dashboard received message: type=${lastMessage.type}, parentId=${currentParent.id}`, lastMessage);
      console.log(`📋 Full message data:`, JSON.stringify(lastMessage, null, 2));

      if (
        lastMessage.type === "child_release_notification" &&
        currentParent.id &&
        (!lastMessage.data?.parentId || lastMessage.data.parentId === currentParent.id)
      ) {
        const { data } = lastMessage;
        console.log(`🎉 Processing child release notification for: ${data.childName}`);

        toast({
          title: "🎉 Child Released!",
          description: `${data.childName} has been released and is ready for pickup at the designated area.`,
          duration: 12000,
        });

        
        // Show browser notification if enabled
        if (notificationsEnabled) {
          showReleaseNotification(data.childName);
        }
        

        // Refresh children status
        const parentId = currentParent.id;
        console.log(`🔄 Invalidating queries for parent: ${parentId}`);
        queryClient.invalidateQueries({ queryKey: ["/api/children/parent", parentId, "with-status"] });
        queryClient.refetchQueries({ queryKey: ["/api/children/parent", parentId, "with-status"], type: "active" });

        console.log(`✅ Child release notification processed successfully!`);
      } else if (
        (lastMessage.type === "child_checked_in" || lastMessage.type === "check_in_confirmed") &&
        lastMessage.data?.parentId === currentParent.id
      ) {
        console.log(`📝 Processing check-in notification`);
        const { data } = lastMessage;
        
        // Show browser notification if enabled
        if (notificationsEnabled && data.childName) {
          showCheckInNotification(data.childName, data.queuePosition);
        }
        
        // Refresh children status when check-in is processed

        queryClient.invalidateQueries({ queryKey: ["/api/children/parent", params?.parentId, "with-status"] });
      } else if (lastMessage.type === "new_announcement") {
        console.log(`📢 Processing announcement notification`);
        const { data } = lastMessage;
        
        // Show browser notification if enabled
        if (notificationsEnabled) {
          showAnnouncementNotification(data.title, data.message, data.priority);
        }
        
        toast({
          title: `📢 ${data.title}`,
          description: data.message,
          duration: data.priority === "urgent" ? 15000 : 8000,
        });
        
        // Refresh announcements list
        queryClient.invalidateQueries({ queryKey: ["/api/announcements/active"] });

        const parentId = currentParent.id;
        queryClient.invalidateQueries({ queryKey: ["/api/children/parent", parentId, "with-status"] });
        queryClient.refetchQueries({ queryKey: ["/api/children/parent", parentId, "with-status"], type: "active" });

      } else {
        console.log(`🔍 Message not processed: type=${lastMessage.type}, matches parent=${lastMessage.type === "child_release_notification"}, has parentId=${!!currentParent.id}`);
      }
    } else {
      if (!lastMessage && currentParent) {
        console.log(`📭 No messages received yet for parent: ${currentParent.id}, WebSocket connected: ${isConnected}`);
      } else if (lastMessage && !currentParent) {
        console.log(`⚠️ Message received but no current parent set`);
      }
    }
  }, [lastMessage, currentParent, toast, queryClient, params?.parentId, isConnected, notificationsEnabled]);

  const childrenQuery = useQuery<Array<Child & { status: string; checkInEvent: any; queuePosition: number | null }>>({
    queryKey: ["/api/children/parent", params?.parentId, "with-status"],
    enabled: !!params?.parentId,
    refetchInterval: (query) => {
      // Poll every 5 seconds if any child is waiting for release
      const hasWaiting = query.state.data?.some(child => child.status === "waiting_for_release");
      return hasWaiting ? 5000 : false;
    },
  });

  // Fetch schools for selection
  const schoolsQuery = useQuery<Array<{ id: string; name: string }>>({
    queryKey: ["/api/schools/public"],
  });

  useEffect(() => {
    if (!childrenQuery.data) {
      return;
    }

    const statusMap = lastKnownStatusRef.current;
    const seenIds = new Set<string>();

    childrenQuery.data.forEach((child) => {
      const dismissedAt = child.checkInEvent?.dismissedAt ?? null;
      const previous = statusMap.get(child.id);
      const releaseUpdated =
        child.status === "released" &&
        dismissedAt &&
        (!previous || previous.status !== "released" || previous.dismissedAt !== dismissedAt);

      if (hasHydratedStatusesRef.current && releaseUpdated) {
        toast({
          title: "🎉 Child Released!",
          description: `${child.name} has been released and is ready for pickup at the designated area.`,
          duration: 12000,
        });
      }

      statusMap.set(child.id, {
        status: child.status,
        dismissedAt,
      });
      seenIds.add(child.id);
    });

    statusMap.forEach((_, childId) => {
      if (!seenIds.has(childId)) {
        statusMap.delete(childId);
      }
    });

    hasHydratedStatusesRef.current = true;
  }, [childrenQuery.data, toast]);

  const authorizedPickupQuery = useQuery<AuthorizedPickupPerson[]>({
    queryKey: [`/api/authorized-pickup/${params?.parentId}`],
    enabled: !!params?.parentId,
  });

  const form = useForm<ChildForm>({
    resolver: zodResolver(childSchema),
    defaultValues: {
      name: "",
      carNumber: "",
      schoolId: "",
    },
  });

  const authorizedPickupForm = useForm<AuthorizedPickupForm>({
    resolver: zodResolver(authorizedPickupSchema),
    defaultValues: {
      name: "",
      relationship: "",
      verificationCode: "",
    },
  });

  const editChildForm = useForm<ChildUpdateForm>({
    resolver: zodResolver(childUpdateSchema),
    defaultValues: {
      photoUrl: "",
      specialInstructions: "",
    },
  });

  const addChildMutation = useMutation({
    mutationFn: async (data: ChildForm) => {
      return await apiRequest("/api/children", {
        method: "POST",
        body: JSON.stringify({
          ...data,
          parentId: params?.parentId,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/children/parent", params?.parentId, "with-status"] });
      form.reset();
      toast({
        title: "Child registered",
        description: "Child has been successfully registered.",
      });
    },
    onError: (error) => {
      toast({
        title: "Registration failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  const updateChildMutation = useMutation({
    mutationFn: async ({ childId, data }: { childId: string; data: ChildUpdateForm }) => {
      return await apiRequest(`/api/children/${childId}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/children/parent", params?.parentId, "with-status"] });
      setEditDialogOpen(false);
      setEditingChild(null);
      editChildForm.reset();
      toast({
        title: "Child updated",
        description: "Child information has been successfully updated.",
      });
    },
    onError: (error) => {
      toast({
        title: "Update failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  const checkInMutation = useMutation({
    mutationFn: async (childId: string) => {
      const sessionId = localStorage.getItem("parentSessionId");
      if (!sessionId) {
        throw new Error("No valid session found. Please log in again.");
      }
      return await apiRequest("/api/checkins", {
        method: "POST",
        body: JSON.stringify({
          childId,
          parentId: params?.parentId,
          sessionId,
        }),
      });
    },
    onSuccess: (_, childId) => {
      const child = childrenQuery.data?.find((c) => c.id === childId);
      queryClient.invalidateQueries({ queryKey: ["/api/children/parent", params?.parentId, "with-status"] });
      toast({
        title: "Checked In!",
        description: `${child?.name} has been checked in. The teacher will be notified.`,
      });
    },
    onError: (error) => {
      toast({
        title: "Check-in failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  const bulkCheckInMutation = useMutation({
    mutationFn: async (childIds: string[]) => {
      const sessionId = localStorage.getItem("parentSessionId");
      if (!sessionId) {
        throw new Error("No valid session found. Please log in again.");
      }
      return await apiRequest("/api/checkins/bulk", {
        method: "POST",
        body: JSON.stringify({
          childIds,
          parentId: params?.parentId,
          sessionId,
        }),
      });
    },
    onSuccess: (response) => {
      queryClient.invalidateQueries({ queryKey: ["/api/children/parent", params?.parentId, "with-status"] });
      toast({
        title: "Bulk Check-in Successful!",
        description: response.message,
      });
      dismissCheckInPrompt();
    },
    onError: (error) => {
      toast({
        title: "Bulk check-in failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  // Handler for check-in button in prompt
  const handleCheckIn = async () => {
    if (!childrenQuery.data) return;

    const uncheckedChildren = childrenQuery.data.filter(child => child.status === "not_checked_in");
    if (uncheckedChildren.length > 0) {
      const childIds = uncheckedChildren.map(c => c.id);
      bulkCheckInMutation.mutate(childIds);
    }
  };

  const addAuthorizedPickupMutation = useMutation({
    mutationFn: async (data: AuthorizedPickupForm) => {
      return await apiRequest("/api/authorized-pickup", {
        method: "POST",
        body: JSON.stringify({
          ...data,
          parentId: params?.parentId,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/authorized-pickup/${params?.parentId}`] });
      authorizedPickupForm.reset();
      toast({
        title: "Authorized person added",
        description: "Authorized pickup person has been successfully added.",
      });
    },
    onError: (error) => {
      toast({
        title: "Add failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  const deleteAuthorizedPickupMutation = useMutation({
    mutationFn: async (personId: string) => {
      return await apiRequest(`/api/authorized-pickup/${personId}`, {
        method: "DELETE",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: [`/api/authorized-pickup/${params?.parentId}`] });
      toast({
        title: "Authorized person removed",
        description: "Authorized pickup person has been removed.",
      });
    },
    onError: (error) => {
      toast({
        title: "Remove failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  const generateQRCodeMutation = useMutation({
    mutationFn: async (childId: string) => {
      return await apiRequest(`/api/children/${childId}/qr-code`, {
        method: "POST",
      });
    },
    onSuccess: (data) => {
      setQrCodeData(data);
      toast({
        title: "QR Code Generated",
        description: "Your QR code is ready to use for check-in.",
      });
    },
    onError: (error) => {
      toast({
        title: "QR Code generation failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  const handleShowQRCode = async (child: Child) => {
    setSelectedChildForQR(child);
    setQrCodeData(null); // Clear previous QR code data to prevent showing stale data
    setQrCodeDialogOpen(true);
    // Generate QR code
    generateQRCodeMutation.mutate(child.id);
  };

  const handleQRDialogClose = (open: boolean) => {
    if (!open) {
      setSelectedChildForQR(null);
      setQrCodeData(null);
    }
    setQrCodeDialogOpen(open);
  };

  const handleLogout = () => {
    localStorage.removeItem("currentParent");
    setLocation("/");
  };

  const onSubmit = (data: ChildForm) => {
    addChildMutation.mutate(data);
  };

  const onAuthorizedPickupSubmit = (data: AuthorizedPickupForm) => {
    addAuthorizedPickupMutation.mutate(data);
  };

  const handleEditChild = (child: Child) => {
    setEditingChild(child);
    editChildForm.reset({
      photoUrl: child.photoUrl || "",
      specialInstructions: child.specialInstructions || "",
    });
    setEditDialogOpen(true);
  };

  const onEditChildSubmit = (data: ChildUpdateForm) => {
    if (editingChild) {
      updateChildMutation.mutate({ childId: editingChild.id, data });
    }
  };

  const handleEditDialogClose = (open: boolean) => {
    if (!open) {
      setEditingChild(null);
      editChildForm.reset();
    }
    setEditDialogOpen(open);
  };

  if (!currentParent) {
    return <div>Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gradient-bg">
      {/* Full-width Header with gradient background and rounded bottom edges */}
      <div className="bg-gradient-to-br from-pink-500 via-purple-500 to-blue-500 text-white shadow-lg pb-8 pt-8 px-4 rounded-b-[2rem]">
        <div className="max-w-2xl mx-auto">
          <div className="flex justify-between items-start mb-6">
            <div className="flex-1">
              <p className="text-sm font-medium opacity-90 mb-2">
                {isConnected ? '🟢 Live' : isReconnecting ? '🟡 Reconnecting...' : '🔴 Offline'}
              </p>
              <h1 className="text-3xl font-bold mb-1">
                Hi, {currentParent.name.split(' ')[0]} 👋
              </h1>
              <p className="text-sm opacity-90">
                Manage your children's pickup
              </p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleLogout}
              data-testid="button-logout"
              className="bg-white/20 hover:bg-white/30 text-white border-0 rounded-full w-10 h-10"
            >
              <LogOutIcon className="w-5 h-5" />
            </Button>
          </div>
        </div>
      </div>

      {/* Main content area */}
      <div className="max-w-2xl mx-auto p-4 space-y-4">

        {/* PRIMARY CHECK-IN ACTION - Always show all children */}
        {(() => {
          const allChildren = childrenQuery.data ?? [];
          const availableForCheckIn = allChildren.filter(child => child.status === "not_checked_in");

          if (allChildren.length === 0) {
            return null;
          }

          return (
            <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 shadow-md">
              {/* "My Children" heading */}
              <h2 className="text-xl font-bold text-gray-900 dark:text-white mb-4">My Children</h2>

              {/* Bulk Check-in Button - only show if there are kids to check in */}
              {availableForCheckIn.length > 1 && (
                <Button
                  size="lg"
                  onClick={() => bulkCheckInMutation.mutate(availableForCheckIn.map(child => child.id))}
                  disabled={bulkCheckInMutation.isPending}
                  data-testid="button-check-in-all-top"
                  className="w-full bg-gradient-to-r from-blue-500 to-green-400 hover:from-blue-600 hover:to-green-500 text-white font-bold text-lg py-5 shadow-md hover:shadow-lg transition-all rounded-2xl mb-4"
                >
                  {bulkCheckInMutation.isPending ? (
                    <>
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                      <span>Notifying...</span>
                    </>
                  ) : (
                    <>
                      <CheckCircle className="h-6 w-6 mr-2" />
                      <span>I'M HERE FOR {availableForCheckIn.length} KIDS</span>
                    </>
                  )}
                </Button>
              )}

              {/* Individual Child Cards - Horizontal layout like screenshot */}
              {availableForCheckIn.length > 1 && (
                <div className="mb-3 text-center">
                  <p className="text-sm text-gray-600 dark:text-gray-400">Or tap a child:</p>
                </div>
              )}

              <div className="space-y-3">
                {allChildren.map((child, index) => {
                  const canCheckIn = child.status === "not_checked_in";
                  const isWaiting = child.status === "waiting_for_release";
                  const isReleased = child.status === "released";

                  return (
                    <div
                      key={child.id}
                      className="bg-white dark:bg-gray-800 rounded-2xl p-4 shadow-sm border border-gray-200 dark:border-gray-700"
                    >
                      {/* Top Section: Profile Picture and Info */}
                      <div className="flex items-center gap-4 mb-3">
                        {/* Profile Picture */}
                        <div className="flex-shrink-0">
                          {child.photoUrl ? (
                            <img
                              src={child.photoUrl}
                              alt={child.name}
                              className="w-16 h-16 rounded-full object-cover"
                            />
                          ) : (
                            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-blue-400 to-purple-500 flex items-center justify-center text-white font-bold text-2xl">
                              {child.name.charAt(0).toUpperCase()}
                            </div>
                          )}
                        </div>

                        {/* Child Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="text-xs text-gray-500 dark:text-gray-400">Child {index + 1}</span>
                          </div>
                          <h3 className="font-bold text-lg text-gray-900 dark:text-white truncate mb-2">
                            {child.name}
                          </h3>
                          <div className="space-y-1">
                            <div className="flex items-center gap-1 text-sm text-gray-600 dark:text-gray-400">
                              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7v8a2 2 0 002 2h6M8 7V5a2 2 0 012-2h4.586a1 1 0 01.707.293l4.414 4.414a1 1 0 01.293.707V15a2 2 0 01-2 2h-2M8 7H6a2 2 0 00-2 2v10a2 2 0 002 2h8a2 2 0 002-2v-2" />
                              </svg>
                              <span>Car No. {child.carNumber || 'N/A'}</span>
                            </div>
                            {(isWaiting || isReleased) && child.checkInEvent?.checkedInAt && (
                              <div className="flex items-center gap-1 text-sm text-gray-600 dark:text-gray-400">
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                                </svg>
                                <span>Check-in: {new Date(child.checkInEvent.checkedInAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Bottom Section: Action Button */}
                      <div>
                        {canCheckIn ? (
                          <Button
                            onClick={() => checkInMutation.mutate(child.id)}
                            disabled={checkInMutation.isPending}
                            className="bg-gradient-to-r from-cyan-500 to-blue-500 hover:from-cyan-600 hover:to-blue-600 text-white font-semibold px-6 py-3 rounded-full shadow-md w-full"
                          >
                            I'm Here
                          </Button>
                        ) : isWaiting ? (
                          <div className="bg-gradient-to-r from-orange-400 to-orange-500 text-white font-semibold px-6 py-3 rounded-full shadow-md text-center">
                            Waiting for Release
                          </div>
                        ) : (
                          <div className="bg-gradient-to-r from-green-500 to-green-600 text-white font-semibold px-6 py-3 rounded-full shadow-md text-center">
                            Ready for Pickup!
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}

        {/* Location Tracking & Geofencing */}
        {sessionId && (
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 shadow-md">
            <LocationTracker
              sessionId={sessionId}
              currentLocation={currentLocation}
              isTracking={isTracking}
              geofenceEvents={geofenceEvents}
              geofences={geofences}
              startTracking={startTracking}
              stopTracking={stopTracking}
              isInsideGeofence={isInsideGeofence}
            />
          </div>
        )}

        {/* Announcements */}
        <AnnouncementsList />

        {/* Main Content Cards */}
        <div className="space-y-4">
          {/* Register Child Section */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 shadow-md">
            <div className="mb-4">
              <h3 className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white">
                <Plus className="w-5 h-5 text-teal-500" />
                Register Child
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                Add a new child and their car number for pickup
              </p>
            </div>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-3">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm font-medium text-gray-700 dark:text-gray-300">Child's Name</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="Enter child's name"
                          data-testid="input-child-name"
                          className="bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="carNumber"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm font-medium text-gray-700 dark:text-gray-300">Car Number</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder="Car #123"
                          data-testid="input-car-number"
                          className="bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600"
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="schoolId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel className="text-sm font-medium text-gray-700 dark:text-gray-300">School</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger className="bg-gray-50 dark:bg-gray-700 border-gray-200 dark:border-gray-600" data-testid="select-school">
                            <SelectValue placeholder="Select a school" />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {schoolsQuery.data?.map((school) => (
                            <SelectItem key={school.id} value={school.id}>
                              {school.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <Button
                  type="submit"
                  className="w-full bg-teal-500 hover:bg-teal-600 text-white font-semibold py-3 rounded-xl"
                  disabled={addChildMutation.isPending}
                  data-testid="button-register-child"
                >
                  {addChildMutation.isPending ? (
                    <>
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                      Registering...
                    </>
                  ) : (
                    <>
                      <Plus className="h-4 w-4 mr-2" />
                      Register Child
                    </>
                  )}
                </Button>
              </form>
            </Form>
          </div>

          {/* Authorized Pickup Section */}
          <div className="bg-white dark:bg-gray-800 rounded-2xl p-5 shadow-md">
            <div className="mb-4">
              <h3 className="flex items-center gap-2 text-lg font-bold text-gray-900 dark:text-white">
                <ShieldCheckIcon className="w-5 h-5 text-orange-500" />
                Authorized Pickup
              </h3>
              <p className="text-sm text-gray-600 dark:text-gray-400 mt-1">
                Manage who is authorized to pick up your children
              </p>
            </div>
            <div>
              {/* Add Authorized Person Form */}
              <Form {...authorizedPickupForm}>
                <form onSubmit={authorizedPickupForm.handleSubmit(onAuthorizedPickupSubmit)} className="space-y-4 mb-6">
                  <FormField
                    control={authorizedPickupForm.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Name</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder="Enter person's name"
                            data-testid="input-authorized-name"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={authorizedPickupForm.control}
                    name="relationship"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Relationship</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder="e.g., Grandparent, Babysitter"
                            data-testid="input-relationship"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={authorizedPickupForm.control}
                    name="verificationCode"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Verification Code</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder="4+ characters code"
                            data-testid="input-verification-code"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <Button
                    type="submit"
                    className="w-full bg-orange-500 hover:bg-orange-600 text-white font-semibold py-3 rounded-xl"
                    disabled={addAuthorizedPickupMutation.isPending}
                    data-testid="button-add-authorized"
                  >
                    {addAuthorizedPickupMutation.isPending ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                        Adding...
                      </>
                    ) : (
                      <>
                        <Plus className="h-4 w-4 mr-2" />
                        Add Authorized Person
                      </>
                    )}
                  </Button>
                </form>
              </Form>

              {/* List of Authorized Persons */}
              <div className="border-t pt-4">
                <h4 className="font-medium mb-3">Authorized People</h4>
                {authorizedPickupQuery.isLoading ? (
                  <div className="text-center py-4">Loading...</div>
                ) : (authorizedPickupQuery.data?.length ?? 0) === 0 ? (
                  <div className="text-center py-4 text-muted-foreground">
                    No authorized pickup persons yet
                  </div>
                ) : (
                  <div className="space-y-3">
                    {authorizedPickupQuery.data?.map((person) => (
                      <div
                        key={person.id}
                        className="flex items-center justify-between p-3 border rounded-lg"
                        data-testid={`authorized-card-${person.id}`}
                      >
                        <div>
                          <div className="font-medium" data-testid={`text-authorized-name-${person.id}`}>
                            {person.name}
                          </div>
                          <div className="text-sm text-muted-foreground" data-testid={`text-relationship-${person.id}`}>
                            {person.relationship}
                          </div>
                          <div className="text-xs text-muted-foreground mt-1">
                            Code: <span className="font-mono bg-gray-100 dark:bg-gray-800 px-1 rounded">{person.verificationCode}</span>
                          </div>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => deleteAuthorizedPickupMutation.mutate(person.id)}
                          disabled={deleteAuthorizedPickupMutation.isPending}
                          data-testid={`button-remove-authorized-${person.id}`}
                        >
                          <TrashIcon className="w-4 h-4" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Edit Child Dialog */}
        <Dialog open={editDialogOpen} onOpenChange={handleEditDialogClose}>
          <DialogContent className="max-w-2xl">
            <DialogHeader>
              <DialogTitle>Edit Child Information</DialogTitle>
            </DialogHeader>
            {editingChild && (
              <div className="mb-4">
                <p className="text-sm text-muted-foreground">
                  Editing information for <span className="font-semibold">{editingChild.name}</span>
                </p>
              </div>
            )}
            <Form {...editChildForm}>
              <form onSubmit={editChildForm.handleSubmit(onEditChildSubmit)} className="space-y-4">
                <FormField
                  control={editChildForm.control}
                  name="photoUrl"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Photo URL (Optional)</FormLabel>
                      <FormControl>
                        <div className="space-y-2">
                          <Input 
                            placeholder="https://example.com/photo.jpg" 
                            {...field}
                            value={field.value || ""}
                            data-testid="input-child-photo-url" 
                          />
                          {field.value && (
                            <div className="flex items-center gap-2 text-sm text-muted-foreground">
                              <Image className="h-4 w-4" />
                              <span>Photo URL provided</span>
                            </div>
                          )}
                        </div>
                      </FormControl>
                      <p className="text-xs text-muted-foreground">
                        Provide a URL to your child's photo for verification purposes
                      </p>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={editChildForm.control}
                  name="specialInstructions"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Special Instructions (Optional)</FormLabel>
                      <FormControl>
                        <Textarea 
                          placeholder="e.g., Custody arrangements, medical information, allergies, etc." 
                          rows={4} 
                          {...field}
                          value={field.value || ""}
                          data-testid="input-child-special-instructions" 
                        />
                      </FormControl>
                      <p className="text-xs text-muted-foreground">
                        Add any special instructions for pickup (custody, medical, etc.)
                      </p>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <DialogFooter>
                  <Button 
                    type="submit" 
                    disabled={updateChildMutation.isPending}
                    data-testid="button-submit-edit-child"
                  >
                    {updateChildMutation.isPending ? (
                      <>
                        <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                        Updating...
                      </>
                    ) : (
                      "Save Changes"
                    )}
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </DialogContent>
        </Dialog>

        {/* QR Code Dialog */}
        <Dialog open={qrCodeDialogOpen} onOpenChange={handleQRDialogClose}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>QR Code for Check-In</DialogTitle>
            </DialogHeader>
            {selectedChildForQR && (
              <div className="space-y-4">
                <div className="text-center">
                  <p className="text-lg font-semibold mb-2">{selectedChildForQR.name}</p>
                  <p className="text-sm text-muted-foreground">
                    Show this QR code to the teacher for quick check-in
                  </p>
                </div>
                {generateQRCodeMutation.isPending ? (
                  <div className="flex items-center justify-center py-12">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
                  </div>
                ) : qrCodeData ? (
                  <div className="space-y-4">
                    <div className="flex justify-center bg-white p-4 rounded-lg">
                      <img 
                        src={qrCodeData.qrCode} 
                        alt="QR Code" 
                        className="w-64 h-64"
                        data-testid="img-qr-code"
                      />
                    </div>
                    <div className="bg-muted p-3 rounded-lg">
                      <p className="text-xs text-muted-foreground text-center">
                        This QR code is unique to {selectedChildForQR.name} and can be used for contactless check-in
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    <AlertCircle className="h-8 w-8 mx-auto mb-2" />
                    <p>Failed to generate QR code</p>
                  </div>
                )}
              </div>
            )}
            <DialogFooter>
              <Button 
                onClick={() => handleQRDialogClose(false)}
                data-testid="button-close-qr"
              >
                Close
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Footer with Privacy Links */}
        <div className="mt-8 pt-6 border-t border-gray-200 dark:border-gray-700">
          <div className="flex justify-center gap-6 text-sm text-gray-600 dark:text-gray-400">
            <a 
              href="/privacy-policy" 
              target="_blank" 
              rel="noopener noreferrer"
              className="hover:text-blue-600 dark:hover:text-blue-400"
              data-testid="link-privacy-policy"
            >
              Privacy Policy
            </a>
            <span>•</span>
            <a 
              href="/data-rights" 
              target="_blank" 
              rel="noopener noreferrer"
              className="hover:text-blue-600 dark:hover:text-blue-400"
              data-testid="link-data-rights"
            >
              Your Data Rights
            </a>
          </div>
          <p className="text-xs text-center mt-2 text-gray-500 dark:text-gray-500">
            FERPA, COPPA & GDPR Compliant
          </p>
        </div>
      </div>

      {/* Check-In Prompt - Shows when parent enters school geofence */}
      {showCheckInPrompt && checkInGeofence && (
        <CheckInPrompt
          geofenceName={checkInGeofence.name}
          onCheckIn={handleCheckIn}
          onDismiss={dismissCheckInPrompt}
        />
      )}

      {/* Push Notification Prompt */}
      <PushNotificationPrompt />
    </div>
  );
}