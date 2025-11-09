import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useWebSocket } from "@/hooks/useWebSocket";
import { useGeofencing } from "@/hooks/useGeofencing";
import { LocationTracker } from "@/components/LocationTracker";
import { ShieldCheckIcon, CarIcon, UserIcon, CheckIcon, ArrowLeftIcon, Clock, MapPin, Navigation } from "lucide-react";
import type { AuthorizedPickupPerson, Child } from "@shared/schema";

type ChildWithStatus = Child & { status: string; checkInEvent: any };

const verificationSchema = z.object({
  parentEmail: z.string().email("Please enter a valid parent email address"),
  verificationCode: z.string().min(4, "Verification code must be at least 4 characters"),
});

type VerificationForm = z.infer<typeof verificationSchema>;

export default function AuthorizedPickupPage() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const [verifiedPerson, setVerifiedPerson] = useState<AuthorizedPickupPerson | null>(null);
  const [parentId, setParentId] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [showLocationTracking, setShowLocationTracking] = useState(false);
  
  // Only connect WebSocket after we have a sessionId to prevent authentication failures on page load
  const { lastMessage, isConnected, isAuthenticated } = useWebSocket(sessionId ? { sessionId } : {});
  
  // Initialize geofencing
  const {
    currentLocation,
    isTracking,
    geofenceEvents,
    geofences,
    startTracking,
    stopTracking,
    isInsideGeofence
  } = useGeofencing(sessionId || undefined);

  const form = useForm<VerificationForm>({
    resolver: zodResolver(verificationSchema),
    defaultValues: {
      parentEmail: "",
      verificationCode: "",
    },
  });

  // Get children for the verified parent
  const childrenQueryKey = useMemo(
    () => ["/api/children/parent", parentId, "with-status"] as const,
    [parentId]
  );

  const childrenQuery = useQuery<Array<ChildWithStatus>>({
    queryKey: childrenQueryKey,
    enabled: !!parentId && !!verifiedPerson,
    select: (data) =>
      (data ?? []).map((child) => ({
        ...child,
        status: child.status ?? "not_checked_in",
        checkInEvent: child.checkInEvent ?? null,
      })),
  });

  const { refetch: refetchChildren } = childrenQuery;

  const releasePollingRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearReleasePolling = useCallback(() => {
    if (releasePollingRef.current) {
      clearInterval(releasePollingRef.current);
      releasePollingRef.current = null;
    }
  }, []);

  const refreshChildrenStatus = useCallback(() => {
    if (!parentId) {
      return;
    }

    queryClient.invalidateQueries({ queryKey: childrenQueryKey, exact: true });
    queryClient.refetchQueries({ queryKey: childrenQueryKey, type: "active", exact: true });
    void refetchChildren();
  }, [childrenQueryKey, parentId, queryClient, refetchChildren]);

  const verifyMutation = useMutation({
    mutationFn: async (data: VerificationForm) => {
      console.log("Attempting verification with:", { email: data.parentEmail, codeLength: data.verificationCode.length });
      try {
        const result = await apiRequest("/api/authorized-pickup/verify", {
          method: "POST",
          body: JSON.stringify(data),
        });
        console.log("Verification successful:", result);
        return result;
      } catch (error) {
        console.error("Verification failed:", error);
        throw error;
      }
    },
    onSuccess: (person: AuthorizedPickupPerson & { sessionId?: string; parent?: { id: string; name: string } }, variables) => {
      console.log("Setting verified person:", person);
      setVerifiedPerson(person);
      const resolvedParentId = person.parent?.id || person.parentId;
      setParentId(resolvedParentId);
      setSessionId(person.sessionId || null); // Store session ID
      toast({
        title: "Verification Successful!",
        description: `Welcome, ${person.name}. You can now check in children for ${person.parent?.name || 'the family'}.`,
      });

      if (resolvedParentId) {
        const nextQueryKey = ["/api/children/parent", resolvedParentId, "with-status"] as const;
        queryClient.invalidateQueries({ queryKey: nextQueryKey, exact: true });
        void queryClient.prefetchQuery({ queryKey: nextQueryKey });
      }
    },
    onError: (error) => {
      console.error("Verification mutation error:", error);
      let errorMessage = "Verification failed. Please check your credentials.";
      
      if (error instanceof Error) {
        if (error.message.includes("Parent not found")) {
          errorMessage = "Parent email not found. Please check the email address.";
        } else if (error.message.includes("Invalid verification code")) {
          errorMessage = "Invalid verification code. Please check the code.";
        } else {
          errorMessage = error.message;
        }
      }
      
      toast({
        title: "Verification Failed",
        description: errorMessage,
        variant: "destructive",
      });
    },
  });

  const checkInMutation = useMutation({
    mutationFn: async (childId: string) => {
      if (!sessionId) {
        throw new Error("No valid session found. Please verify again.");
      }
      return await apiRequest("/api/checkins", {
        method: "POST",
        body: JSON.stringify({
          childId,
          parentId: parentId,
          sessionId: sessionId, // Include session ID for verification
        }),
      });
    },
    onSuccess: (_, childId) => {
      const child = childrenQuery.data?.find((c) => c.id === childId);
      queryClient.invalidateQueries({ queryKey: childrenQueryKey });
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

  // Listen for WebSocket messages
  useEffect(() => {
    if (lastMessage && parentId && verifiedPerson) {
      if (lastMessage.type === "child_release_notification") {
        const { data } = lastMessage;
        const childName = data.childName ?? data.child?.name ?? "Your child";

        toast({
          title: "Child Released!",
          description: `${childName} has been released and is ready for pickup.`,
          duration: 10000,
        });

        queryClient.setQueryData<ChildWithStatus[] | undefined>(childrenQueryKey, (existing) => {
          if (!existing) return existing;

          return existing.map((child) => {
            if (child.id !== data.childId) return child;

            const dismissedAt = data.dismissedAt ?? child.checkInEvent?.dismissedAt ?? new Date().toISOString();
            return {
              ...child,
              status: "released",
              checkInEvent: child.checkInEvent
                ? {
                    ...child.checkInEvent,
                    status: "dismissed",
                    dismissedAt,
                    waitTimeMinutes: data.waitTimeMinutes ?? child.checkInEvent.waitTimeMinutes ?? null,
                  }
                : child.checkInEvent,
            };
          });
        });

        clearReleasePolling();
        refreshChildrenStatus();
      } else if (lastMessage.type === "check_in_confirmed") {
        const { data } = lastMessage;

        toast({
          title: "Check-in confirmed",
          description: data.message ?? `${data.childName} has been checked in successfully.`,
        });

        queryClient.setQueryData<ChildWithStatus[] | undefined>(childrenQueryKey, (existing) => {
          if (!existing) return existing;

          return existing.map((child) => {
            if (child.id !== data.childId) return child;

            const checkedInAt = child.checkInEvent?.checkedInAt ?? new Date().toISOString();
            return {
              ...child,
              status: "waiting_for_release",
              checkInEvent: child.checkInEvent
                ? {
                    ...child.checkInEvent,
                    status: "checked_in",
                    checkedInAt,
                  }
                : {
                    id: data.checkInEventId ?? `temporary-check-in-${child.id}`,
                    childId: child.id,
                    parentId: parentId!,
                    status: "checked_in",
                    checkedInAt,
                    dismissedAt: null,
                  },
            };
          });
        });

        refreshChildrenStatus();
      }
    }
  }, [
    lastMessage,
    parentId,
    verifiedPerson,
    toast,
    queryClient,
    childrenQueryKey,
    refreshChildrenStatus,
    clearReleasePolling,
  ]);

  useEffect(() => {
    if (!parentId) {
      clearReleasePolling();
      return;
    }

    const children = childrenQuery.data ?? [];
    const hasWaitingChild = children.some((child) => child.status === "waiting_for_release");

    if (hasWaitingChild) {
      if (!releasePollingRef.current) {
        releasePollingRef.current = setInterval(() => {
          refreshChildrenStatus();
        }, 5000);
      }
    } else {
      clearReleasePolling();
    }
  }, [childrenQuery.data, parentId, refreshChildrenStatus, clearReleasePolling]);

  useEffect(() => {
    return () => {
      clearReleasePolling();
    };
  }, [clearReleasePolling]);

  const onSubmit = (data: VerificationForm) => {
    verifyMutation.mutate(data);
  };

  const handleBackToHome = () => {
    setLocation("/");
  };

  const handleReset = () => {
    setVerifiedPerson(null);
    setParentId(null);
    form.reset();
  };

  // If not verified yet, show verification form
  if (!verifiedPerson) {
    return (
      <div className="min-h-screen bg-gradient-bg">
        {/* Modern verification header with gradient */}
        <div className="bg-gradient-to-r from-blue-600 via-blue-700 to-blue-800 border-b shadow-lg">
          <div className="container mx-auto px-6 py-6">
            <div className="flex items-center space-x-4">
              <Button
                variant="ghost"
                onClick={handleBackToHome}
                data-testid="button-back-home"
                className="text-white hover:bg-white/20 backdrop-blur-sm mr-4"
              >
                <ArrowLeftIcon className="w-4 h-4 mr-2" />
                Back
              </Button>
              <div className="p-2 bg-white/10 backdrop-blur-sm rounded-lg">
                <ShieldCheckIcon className="h-8 w-8 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-white">Authorized Pickup</h1>
                <p className="text-white/80 text-lg">Secure verification portal</p>
              </div>
            </div>
          </div>
        </div>

        <div className="container mx-auto px-6 py-12">
          <div className="max-w-lg mx-auto">
            <Card className="card-elevated border-0 shadow-xl">
              <CardHeader className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900 rounded-t-lg pb-6">
                <CardTitle className="text-xl flex items-center gap-3">
                  <div className="p-2 bg-gradient-primary rounded-lg">
                    <ShieldCheckIcon className="w-5 h-5 text-white" />
                  </div>
                  Verification Required
                </CardTitle>
                <CardDescription className="text-base mt-2">
                  Enter the parent's email address and verification code provided to you
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                    <FormField
                      control={form.control}
                      name="parentEmail"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-base font-medium">Parent Email Address</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              type="email"
                              placeholder="parent@example.com"
                              data-testid="input-parent-email"
                              className="h-11 text-base"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="verificationCode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-base font-medium">Verification Code</FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              placeholder="Enter 4-digit code"
                              data-testid="input-verification-code"
                              className="h-11 text-base font-mono tracking-wider"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <Button
                      type="submit"
                      className="w-full h-11 text-base font-medium bg-gradient-primary hover:opacity-90 transition-all duration-200"
                      disabled={verifyMutation.isPending}
                      data-testid="button-verify"
                    >
                      {verifyMutation.isPending ? (
                        <>
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                          Verifying...
                        </>
                      ) : (
                        <>
                          <ShieldCheckIcon className="w-4 h-4 mr-2" />
                          Verify & Continue
                        </>
                      )}
                    </Button>
                  </form>
                </Form>

                <div className="pt-4 border-t border-border/30 mt-6">
                  <p className="text-center text-sm text-muted-foreground mb-3">
                    Not registered yet?
                  </p>

                  <Button
                    variant="outline"
                    className="w-full justify-center gap-2 h-11 border-green-500/50 hover:bg-green-600 hover:text-white transition-colors"
                    onClick={() => setLocation("/authorized-pickup-register")}
                  >
                    <ShieldCheckIcon className="h-4 w-4" />
                    Register as Authorized Pickup
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    );
  }

  // If verified, show children list for check-in
  return (
    <div className="min-h-screen bg-gradient-bg">
      {/* Modern welcome header with gradient */}
      <div className="bg-gradient-to-r from-green-600 via-green-700 to-green-800 border-b shadow-lg">
        <div className="container mx-auto px-6 py-6">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-4">
              <div className="p-2 bg-white/10 backdrop-blur-sm rounded-lg">
                <CheckIcon className="h-8 w-8 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-white">Welcome, {verifiedPerson.name}</h1>
                <p className="text-white/80 text-lg">
                  {verifiedPerson.relationship} • Authorized Pickup Portal
                </p>
              </div>
            </div>
            <Button
              variant="outline"
              onClick={handleReset}
              data-testid="button-reset"
              className="bg-white/10 border-white/30 text-white hover:bg-white/20 backdrop-blur-sm"
            >
              Switch Person
            </Button>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8">
        <Card className="card-elevated border-0 shadow-xl">
          <CardHeader className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900 rounded-t-lg">
            <CardTitle className="text-xl flex items-center gap-3">
              <div className="p-2 bg-gradient-primary rounded-lg">
                <UserIcon className="w-5 h-5 text-white" />
              </div>
              Children Available for Pickup
            </CardTitle>
            <CardDescription className="text-base mt-2">
              Click "I'm Here" to notify the teacher when you arrive for pickup
            </CardDescription>
          </CardHeader>
          <CardContent className="p-6">
            {/* Location Tracking Component */}
            {verifiedPerson && sessionId && (
              <LocationTracker sessionId={sessionId} />
            )}

            {childrenQuery.isLoading ? (
              <div className="text-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading children...</div>
              </div>
            ) : childrenQuery.error ? (
              <div className="text-center py-12">
                <div className="text-xl font-medium text-red-600 mb-2">Error loading children</div>
                <div className="text-gray-500 dark:text-gray-500">{String(childrenQuery.error)}</div>
              </div>
            ) : (childrenQuery.data?.length ?? 0) === 0 ? (
              <div className="text-center py-12">
                <div className="p-4 bg-gray-100 dark:bg-gray-800 rounded-full w-24 h-24 mx-auto mb-6 flex items-center justify-center">
                  <UserIcon className="w-12 h-12 text-gray-400" />
                </div>
                <div className="text-xl font-medium text-gray-600 dark:text-gray-400 mb-2">No children available</div>
                <div className="text-gray-500 dark:text-gray-500">There are currently no children available for pickup</div>
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
                            className="w-full h-12 text-base font-medium bg-gradient-to-r from-green-600 to-green-700 hover:from-green-700 hover:to-green-800 text-white transition-all duration-200"
                          >
                            {checkInMutation.isPending ? (
                              <>
                                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white mr-2"></div>
                                Checking In...
                              </>
                            ) : (
                              <>
                                <CarIcon className="w-4 h-4 mr-2" />
                                I'm Here!
                              </>
                            )}
                          </Button>
                        );
                      case "waiting_for_release":
                        return (
                          <div className="text-center space-y-2">
                            <div className="bg-gradient-to-r from-orange-100 to-orange-200 dark:from-orange-900/50 dark:to-orange-800/50 text-orange-800 dark:text-orange-200 px-4 py-3 rounded-lg font-medium border border-orange-200 dark:border-orange-700">
                              <Clock className="w-4 h-4 inline mr-2" />
                              Waiting for Release
                            </div>
                            <p className="text-sm text-muted-foreground">
                              Teacher will release {child.name} when ready
                            </p>
                          </div>
                        );
                      case "released":
                        return (
                          <div className="text-center space-y-2">
                            <div className="bg-gradient-to-r from-blue-100 to-blue-200 dark:from-blue-900/50 dark:to-blue-800/50 text-blue-800 dark:text-blue-200 px-4 py-3 rounded-lg font-medium border border-blue-200 dark:border-blue-700">
                              <CheckIcon className="w-4 h-4 inline mr-2" />
                              Ready for Pickup!
                            </div>
                            <p className="text-sm text-muted-foreground">
                              Please proceed to the pickup area
                            </p>
                          </div>
                        );
                      default:
                        return null;
                    }
                  };

                  return (
                    <div
                      key={child.id}
                      className="bg-white dark:bg-gray-800 p-6 rounded-xl border shadow-md hover:shadow-lg transition-all duration-200"
                      data-testid={`child-card-${child.id}`}
                    >
                      <div className="flex items-center mb-4">
                        <div className="p-2 bg-gradient-primary rounded-lg mr-3">
                          <UserIcon className="w-5 h-5 text-white" />
                        </div>
                        <div className="flex-1">
                          <div className="font-semibold text-lg text-gray-900 dark:text-gray-100" data-testid={`text-child-name-${child.id}`}>
                            {child.name}
                          </div>
                          <div className="flex items-center text-sm text-muted-foreground mt-1">
                            <CarIcon className="w-4 h-4 mr-2" />
                            Car #{child.carNumber}
                          </div>
                        </div>
                      </div>
                      
                      {child.checkInEvent && (
                        <div className="bg-gray-50 dark:bg-gray-900 rounded-lg p-3 mb-4 text-sm">
                          {child.status === "waiting_for_release" && (
                            <div className="text-muted-foreground">
                              <strong>Checked in:</strong> {new Date(child.checkInEvent.checkedInAt).toLocaleTimeString()}
                            </div>
                          )}
                          {child.status === "released" && child.checkInEvent.dismissedAt && (
                            <div className="text-muted-foreground">
                              <strong>Released:</strong> {new Date(child.checkInEvent.dismissedAt).toLocaleTimeString()}
                            </div>
                          )}
                        </div>
                      )}
                      
                      {renderActionButton()}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}