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
      <div className="max-w-7xl mx-auto p-4 space-y-6">
        {/* Header Section */}
        <div className="relative">
          <div className="bg-gradient-primary rounded-2xl p-6 text-white shadow-xl">
            <div className="flex justify-between items-start">
              <div className="space-y-2">
                <div className="inline-flex items-center gap-2 bg-white/20 backdrop-blur-sm rounded-full px-4 py-2">
                  <Home className="h-4 w-4" />
                  <span className="text-sm font-medium">Parent Portal</span>
                </div>
                <h1 className="text-3xl lg:text-4xl font-bold">
                  Welcome, {currentParent.name}
                </h1>
                <p className="text-white/90 text-lg">
                  Manage your children's dismissal and pickup information
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex items-center gap-2 bg-white/20 backdrop-blur-sm rounded-full px-4 py-2">
                  <div className={`w-3 h-3 rounded-full animate-pulse ${isConnected ? 'bg-green-400' : 'bg-red-400'}`}></div>
                  <span className="text-sm text-white/90">
                    {isConnected ? 'Live Updates' : isReconnecting ? `Reconnecting...` : 'Offline'}
                  </span>
                  {!isConnected && !isReconnecting && (
                    <button 
                      onClick={reconnect}
                      className="text-xs text-white/80 hover:text-white underline ml-2"
                      disabled={isReconnecting}
                    >
                      Retry
                    </button>
                  )}
                </div>
                <Button
                  variant="secondary"
                  onClick={handleLogout}
                  data-testid="button-logout"
                  className="bg-white/20 hover:bg-white/30 text-white border-white/20 backdrop-blur-sm"
                >
                  <LogOutIcon className="w-4 h-4 mr-2" />
                  Logout
                </Button>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Stats */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="card-elevated p-4 rounded-xl">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-primary/10 rounded-lg">
                <Users className="h-5 w-5 text-primary" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Registered Children</p>
                <p className="text-2xl font-bold">{childrenQuery.data?.length || 0}</p>
              </div>
            </div>
          </div>
          <div className="card-elevated p-4 rounded-xl">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 dark:bg-green-900/30 rounded-lg">
                <CheckCircle className="h-5 w-5 text-green-600 dark:text-green-400" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Ready for Pickup</p>
                <p className="text-2xl font-bold">
                  {childrenQuery.data?.filter(child => child.status === "released").length || 0}
                </p>
              </div>
            </div>
          </div>
          <div className="card-elevated p-4 rounded-xl">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-orange-100 dark:bg-orange-900/30 rounded-lg">
                <Clock className="h-5 w-5 text-orange-600 dark:text-orange-400" />
              </div>
              <div>
                <p className="text-sm text-muted-foreground">Waiting for Release</p>
                <p className="text-2xl font-bold">
                  {childrenQuery.data?.filter(child => child.status === "waiting_for_release").length || 0}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Location Tracking & Geofencing */}
        {sessionId && (
          <div className="card-elevated p-6 rounded-xl">
            <LocationTracker sessionId={sessionId} />
          </div>
        )}

        {/* Announcements */}
        <AnnouncementsList />

        {/* Main Content Cards */}
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-3 gap-6">
          {/* Register Child Section */}
          <Card className="card-elevated border-0 shadow-lg">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-3 text-xl">
                <div className="p-2 bg-primary/10 rounded-lg">
                  <Plus className="w-5 h-5 text-primary" />
                </div>
                Register Child
              </CardTitle>
              <CardDescription className="text-base">
                Add a new child and their car number for pickup
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Child's Name</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder="Enter child's name"
                            data-testid="input-child-name"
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
                        <FormLabel>Car Number</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            placeholder="Car #123"
                            data-testid="input-car-number"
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
                        <FormLabel>School</FormLabel>
                        <Select onValueChange={field.onChange} defaultValue={field.value}>
                          <FormControl>
                            <SelectTrigger data-testid="select-school">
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
                    className="w-full h-12 text-base font-semibold btn-gradient"
                    disabled={addChildMutation.isPending}
                    data-testid="button-register-child"
                  >
                    {addChildMutation.isPending ? (
                      <>
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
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
            </CardContent>
          </Card>

          {/* My Children Section */}
          <Card className="card-elevated border-0 shadow-lg">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-3 text-xl">
                <div className="p-2 bg-accent/10 rounded-lg">
                  <CarIcon className="w-5 h-5 text-accent" />
                </div>
                My Children
              </CardTitle>
              <CardDescription className="text-base">
                Check in when you arrive for pickup
              </CardDescription>
            </CardHeader>
            <CardContent>
              {childrenQuery.isLoading ? (
                <div className="text-center py-4">Loading children...</div>
              ) : (childrenQuery.data?.length ?? 0) === 0 ? (
                <div className="text-center py-4 text-muted-foreground">
                  No children registered yet
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Bulk Check-in Button */}
                  {(() => {
                    const availableForCheckIn = childrenQuery.data?.filter(child => child.status === "not_checked_in") ?? [];
                    if (availableForCheckIn.length > 1) {
                      return (
                        <div className="mb-4 p-4 bg-gradient-to-r from-primary/10 to-accent/10 border border-primary/20 rounded-xl">
                          <div className="flex items-center justify-between">
                            <div className="space-y-1">
                              <div className="font-semibold text-primary flex items-center gap-2">
                                <Users className="h-4 w-4" />
                                Bulk Check-in Available
                              </div>
                              <div className="text-sm text-muted-foreground">
                                {availableForCheckIn.length} children ready to check in
                              </div>
                            </div>
                            <Button
                              onClick={() => bulkCheckInMutation.mutate(availableForCheckIn.map(child => child.id))}
                              disabled={bulkCheckInMutation.isPending}
                              data-testid="button-check-in-all"
                              className="bg-primary hover:bg-primary/90 text-white font-semibold px-6 shadow-lg"
                            >
                              {bulkCheckInMutation.isPending ? (
                                <>
                                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                                  Checking In...
                                </>
                              ) : (
                                <>
                                  <CheckCircle className="h-4 w-4 mr-2" />
                                  Check in All
                                </>
                              )}
                            </Button>
                          </div>
                        </div>
                      );
                    }
                    return null;
                  })()}
                  {childrenQuery.data?.map((child) => {
                    const renderActionButton = () => {
                      switch (child.status) {
                        case "not_checked_in":
                          return (
                            <Button
                              size="lg"
                              onClick={() => checkInMutation.mutate(child.id)}
                              disabled={checkInMutation.isPending}
                              data-testid={`button-check-in-${child.id}`}
                              className="bg-accent hover:bg-accent/90 text-white font-semibold px-6 py-3 shadow-lg hover:shadow-xl transition-all"
                            >
                              {checkInMutation.isPending ? (
                                <>
                                  <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                                  Checking In...
                                </>
                              ) : (
                                <>
                                  <CheckCircle className="h-4 w-4 mr-2" />
                                  I'm Here
                                </>
                              )}
                            </Button>
                          );
                        case "waiting_for_release":
                          return (
                            <div className="text-center space-y-2">
                              <div className="status-pending px-4 py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2">
                                <Clock className="h-4 w-4" />
                                Waiting for Release
                              </div>
                              {child.queuePosition && (
                                <div className="text-sm font-semibold text-primary">
                                  Queue Position: #{child.queuePosition}
                                </div>
                              )}
                              <div className="text-xs text-muted-foreground">
                                Teacher will release when ready
                              </div>
                            </div>
                          );
                        case "released":
                          return (
                            <div className="text-center space-y-2">
                              <div className="status-picked-up px-4 py-3 rounded-xl font-semibold text-sm flex items-center justify-center gap-2">
                                <CheckCircle className="h-4 w-4" />
                                Ready for Pickup!
                              </div>
                              <div className="text-xs text-muted-foreground">
                                Please proceed to pickup area
                              </div>
                            </div>
                          );
                        default:
                          return null;
                      }
                    };

                    return (
                      <div
                        key={child.id}
                        className="flex items-center justify-between p-4 border border-border/50 rounded-xl bg-card/50 backdrop-blur-sm hover:shadow-md transition-all"
                        data-testid={`child-card-${child.id}`}
                      >
                        <div className="flex items-start gap-3 flex-1">
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              <div className="font-medium" data-testid={`text-child-name-${child.id}`}>
                                {child.name}
                              </div>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleEditChild(child)}
                                className="h-7 w-7 p-0"
                                data-testid={`button-edit-${child.id}`}
                              >
                                <Edit2 className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleShowQRCode(child)}
                                className="h-7 w-7 p-0"
                                data-testid={`button-qr-${child.id}`}
                                title="Show QR Code"
                              >
                                <QrCode className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                            <div className="text-sm text-muted-foreground" data-testid={`text-car-number-${child.id}`}>
                              {child.carNumber}
                            </div>
                            {child.checkInEvent && (
                              <div className="text-xs text-muted-foreground mt-1">
                                {child.status === "waiting_for_release" && 
                                  `Checked in: ${new Date(child.checkInEvent.checkedInAt).toLocaleTimeString()}`
                                }
                                {child.status === "released" && child.checkInEvent.dismissedAt &&
                                  `Released: ${new Date(child.checkInEvent.dismissedAt).toLocaleTimeString()}`
                                }
                              </div>
                            )}
                          </div>
                        </div>
                        {renderActionButton()}
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>

          {/* Authorized Pickup Section */}
          <Card className="card-elevated border-0 shadow-lg">
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-3 text-xl">
                <div className="p-2 bg-secondary/10 rounded-lg">
                  <ShieldCheckIcon className="w-5 h-5 text-secondary" />
                </div>
                Authorized Pickup
              </CardTitle>
              <CardDescription className="text-base">
                Manage who is authorized to pick up your children
              </CardDescription>
            </CardHeader>
            <CardContent>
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
                    className="w-full h-12 text-base font-semibold bg-secondary hover:bg-secondary/90 text-white shadow-lg"
                    disabled={addAuthorizedPickupMutation.isPending}
                    data-testid="button-add-authorized"
                  >
                    {addAuthorizedPickupMutation.isPending ? (
                      <>
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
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
            </CardContent>
          </Card>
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