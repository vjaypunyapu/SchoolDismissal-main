import { useState, useEffect } from "react";
import { useLocation, useRoute } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useWebSocket } from "@/hooks/useWebSocket";
import { requestNotificationPermission, showCheckInNotification, showAnnouncementNotification } from "@/lib/notifications";
import { CarIcon, UserIcon, LogOutIcon, CheckIcon, GraduationCap, Users, Clock, QrCode, ScanLine } from "lucide-react";
import type { Teacher, CheckInEvent, Child } from "@shared/schema";
import { AnnouncementsList } from "@/components/AnnouncementsList";

type CheckInWithChild = CheckInEvent & { child: Child };

export default function TeacherDashboard() {
  const [, params] = useRoute("/teacher/:teacherId");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [notificationsEnabled, setNotificationsEnabled] = useState<boolean>(false);


  const [currentTeacher, setCurrentTeacher] = useState<Teacher | null>(() => {
    if (typeof window === "undefined") {
      return null;
    }
    const stored = localStorage.getItem("currentTeacher");
    return stored ? (JSON.parse(stored) as Teacher) : null;
  });
  const {
    lastMessage,
    isConnected,
    reconnect,
    connectionAttempts,
    maxReconnectAttempts,
    isReconnecting,
    isAuthenticated,
  } = useWebSocket({ role: "teacher", teacherId: currentTeacher?.id });
  const [liveOnlineParents, setLiveOnlineParents] = useState<number | null>(null);
  const [qrCodeInput, setQrCodeInput] = useState<string>("");

  useEffect(() => {
    if (!currentTeacher) {
      const teacherData = localStorage.getItem("currentTeacher");
      if (teacherData) {
        setCurrentTeacher(JSON.parse(teacherData));
        return;
      }
      setLocation("/teacher-login");
    }
  }, [currentTeacher, setLocation]);


  // Listen for WebSocket messages for real-time updates
  useEffect(() => {
    if (lastMessage) {
      if (lastMessage.type === "child_checked_in" || lastMessage.type === "new_checkin") {
        // Refresh the check-ins list when a new check-in arrives
        queryClient.invalidateQueries({ queryKey: ["/api/checkins/active"] });
        const childName = lastMessage.data.childName || (lastMessage.data.child ? lastMessage.data.child.name : "Student");
        const carNumber = lastMessage.data.child ? lastMessage.data.child.carNumber : "";
        
        toast({
          title: "🚗 New Check-In Alert",
          description: carNumber ? `${childName} has arrived in car ${carNumber}` : `${childName} has checked in`,
          duration: 8000,
        });
        // Show browser notification if enabled
        if (notificationsEnabled && childName) {
          showCheckInNotification(childName, lastMessage.data.queuePosition);
        }
      } else if (lastMessage.type === "child_dismissed") {
        // Refresh the check-ins list when a child is dismissed
        queryClient.invalidateQueries({ queryKey: ["/api/checkins/active"] });
      } else if (lastMessage.type === "child_registered") {
        // Refresh stats when a new child is registered
        queryClient.invalidateQueries({ queryKey: ["/api/children/stats"] });
        toast({
          title: "New Registration",
          description: `${lastMessage.data.name} registered for kiss & ride`,
        });

      } else if (lastMessage.type === "parents_online_updated") {
        const { count } = lastMessage.data ?? {};
        if (typeof count === "number") {
          setLiveOnlineParents(count);
          queryClient.setQueryData<{ totalChildren: number; totalParents: number; onlineParents: number }>(
            ["/api/children/stats"],
            (previous) =>
              previous
                ? {
                    ...previous,
                    onlineParents: count,
                  }
                : previous
          );
        }

      }
    }
  }, [lastMessage, queryClient, toast, notificationsEnabled]);

  const activeCheckInsQuery = useQuery<CheckInWithChild[]>({
    queryKey: ["/api/checkins/active"],
    refetchInterval: 5000, // Refresh every 5 seconds as backup
  });

  const statsQuery = useQuery<{ totalChildren: number; totalParents: number; onlineParents: number }>({
    queryKey: ["/api/children/stats"],
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  useEffect(() => {
    if (typeof statsQuery.data?.onlineParents === "number") {
      setLiveOnlineParents(statsQuery.data.onlineParents);
    }
  }, [statsQuery.data?.onlineParents]);

  const releaseMutation = useMutation({
    mutationFn: async (checkInId: string) => {
      return await apiRequest(`/api/checkins/${checkInId}/dismiss`, {
        method: "PATCH",
      });
    },
    onSuccess: (_, checkInId) => {
      queryClient.invalidateQueries({ queryKey: ["/api/checkins/active"] });
      const checkIn = activeCheckInsQuery.data?.find(c => c.id === checkInId);
      if (checkIn) {
        toast({
          title: "Student Released",
          description: `${checkIn.child.name} has been marked as released.`,
        });
      }
    },
    onError: (error) => {
      toast({
        title: "Release failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  const qrCheckInMutation = useMutation({
    mutationFn: async (qrCode: string) => {
      return await apiRequest("/api/checkin/qr", {
        method: "POST",
        body: JSON.stringify({ qrCode }),
      });
    },
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ["/api/checkins/active"] });
      setQrCodeInput("");
      toast({
        title: "QR Check-In Successful!",
        description: `${data.child.name} has been checked in via QR code.`,
      });
    },
    onError: (error) => {
      toast({
        title: "QR Check-In Failed",
        description: error instanceof Error ? error.message : "Invalid QR code",
        variant: "destructive",
      });
    },
  });

  const handleQRCheckIn = (e: React.FormEvent) => {
    e.preventDefault();
    if (qrCodeInput.trim()) {
      qrCheckInMutation.mutate(qrCodeInput.trim());
    }
  };

  const handleLogout = () => {
    localStorage.removeItem("currentTeacher");
    setCurrentTeacher(null);
    setLocation("/teacher-login");
  };

  if (!currentTeacher) {
    return <div>Loading...</div>;
  }

  return (
    <div className="min-h-screen bg-gradient-bg">
      {/* Modern Gradient Header */}
      <div className="bg-gradient-secondary border-b shadow-lg">
        <div className="max-w-6xl mx-auto p-6">
          <div className="flex justify-between items-center">
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-white/20 backdrop-blur-sm rounded-lg">
                  <GraduationCap className="h-6 w-6 text-white" />
                </div>
                <div>
                  <h1 className="text-3xl font-bold text-white">Teacher Dashboard</h1>
                  <p className="text-white/80">Welcome back, {currentTeacher.name}</p>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="flex items-center gap-2 bg-white/20 backdrop-blur-sm rounded-full px-4 py-2">
                <div className={`w-3 h-3 rounded-full animate-pulse ${isConnected ? 'bg-green-400' : 'bg-red-400'}`}></div>
                <span className="text-sm text-white/90">
                  {isConnected
                    ? isAuthenticated
                      ? 'Live Updates'
                      : 'Connecting...'
                    : isReconnecting
                      ? `Reconnecting... (${connectionAttempts}/${maxReconnectAttempts})`
                      : 'Disconnected'}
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
                variant="outline"
                onClick={handleLogout}
                className="bg-white/10 border-white/30 text-white hover:bg-white/20 backdrop-blur-sm"
                data-testid="button-logout"
              >
                <LogOutIcon className="w-4 h-4 mr-2" />
                Logout
              </Button>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto p-6">

        {/* Quick Stats Cards */}
        <div className="mb-8">
          <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-4 flex items-center gap-2">
            <div className="p-1.5 bg-gradient-primary rounded-lg">
              <Users className="h-4 w-4 text-white" />
            </div>
            Quick Stats
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <Card className="card-elevated transition-all duration-300 hover:scale-[1.02]">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Registered</p>
                    <p className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-1" data-testid="text-total-children">
                      {statsQuery.data?.totalChildren ?? "-"}
                    </p>
                  </div>
                  <div className="p-3 bg-gradient-primary rounded-xl">
                    <UserIcon className="w-6 h-6 text-white" />
                  </div>
                </div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-3 flex items-center gap-1">
                  <div className="w-2 h-2 bg-emerald-500 rounded-full"></div>
                  Children registered for kiss & ride
                </p>
              </CardContent>
            </Card>
            
            <Card className="card-elevated transition-all duration-300 hover:scale-[1.02]">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Parents Online</p>
                    <p className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-1" data-testid="text-total-parents">
                      {liveOnlineParents ?? statsQuery.data?.onlineParents ?? "-"}
                    </p>
                  </div>
                  <div className="p-3 bg-gradient-primary rounded-xl">
                    <CarIcon className="w-6 h-6 text-white" />
                  </div>
                </div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-3 flex items-center gap-1">
                  <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                  Connected parents waiting in the car line
                </p>
              </CardContent>
            </Card>
            
            <Card className="card-elevated transition-all duration-300 hover:scale-[1.02]">
              <CardContent className="p-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Currently Waiting</p>
                    <p className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-1" data-testid="text-checked-in-count">
                      {activeCheckInsQuery.data?.length ?? "-"}
                    </p>
                  </div>
                  <div className="p-3 bg-gradient-secondary rounded-xl">
                    <Clock className="w-6 h-6 text-white" />
                  </div>
                </div>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-3 flex items-center gap-1">
                  <div className="w-2 h-2 bg-orange-500 rounded-full"></div>
                  Students checked in for pickup
                </p>
              </CardContent>
            </Card>
          </div>
        </div>

        {/* QR Code Scanner */}
        <div className="mb-8">
          <Card className="card-elevated border-2 border-accent/20">
            <CardHeader className="bg-gradient-to-r from-accent/10 to-accent/5 rounded-t-lg">
              <CardTitle className="flex items-center text-xl">
                <div className="p-2 bg-accent rounded-lg mr-3">
                  <ScanLine className="w-5 h-5 text-white" />
                </div>
                QR Code Check-In
              </CardTitle>
              <CardDescription className="text-base">
                Scan or enter a child's QR code for quick check-in
              </CardDescription>
            </CardHeader>
            <CardContent className="pt-6">
              <form onSubmit={handleQRCheckIn} className="flex gap-3">
                <div className="flex-1 relative">
                  <QrCode className="absolute left-3 top-1/2 transform -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                  <Input
                    type="text"
                    placeholder="Enter QR code data (e.g., SCHOOL_CHECKIN:...)"
                    value={qrCodeInput}
                    onChange={(e) => setQrCodeInput(e.target.value)}
                    className="pl-10 h-12 text-base"
                    data-testid="input-qr-code"
                    disabled={qrCheckInMutation.isPending}
                  />
                </div>
                <Button 
                  type="submit"
                  disabled={qrCheckInMutation.isPending || !qrCodeInput.trim()}
                  className="h-12 px-8 bg-accent hover:bg-accent/90 text-white font-semibold"
                  data-testid="button-qr-checkin"
                >
                  {qrCheckInMutation.isPending ? (
                    <>
                      <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                      Checking In...
                    </>
                  ) : (
                    <>
                      <CheckIcon className="h-5 w-5 mr-2" />
                      Check In
                    </>
                  )}
                </Button>
              </form>
              <p className="text-sm text-muted-foreground mt-3 flex items-center gap-2">
                <div className="w-2 h-2 bg-accent rounded-full animate-pulse"></div>
                Parents can display their child's QR code from their dashboard for quick check-in
              </p>
            </CardContent>
          </Card>
        </div>

        {/* Announcements */}
        <div className="mb-8">
          <AnnouncementsList />
        </div>

        <Card className="card-elevated">
          <CardHeader className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900 rounded-t-lg">
            <CardTitle className="flex items-center text-xl">
              <div className="p-2 bg-gradient-primary rounded-lg mr-3">
                <UserIcon className="w-5 h-5 text-white" />
              </div>
              Students Checked In
              {activeCheckInsQuery.data && (
                <Badge className="ml-2 bg-gradient-primary text-white border-none">
                  {activeCheckInsQuery.data.length}
                </Badge>
              )}
            </CardTitle>
            <CardDescription className="text-base">
              Students waiting for dismissal. Click "Release" when parents arrive.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {activeCheckInsQuery.isLoading ? (
              <div className="text-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading check-ins...</div>
              </div>
            ) : (activeCheckInsQuery.data?.length ?? 0) === 0 ? (
              <div className="text-center py-12">
                <div className="p-4 bg-gray-100 dark:bg-gray-800 rounded-full w-24 h-24 mx-auto mb-6 flex items-center justify-center">
                  <UserIcon className="w-12 h-12 text-gray-400" />
                </div>
                <div className="text-xl font-medium text-gray-600 dark:text-gray-400 mb-2">No students checked in</div>
                <div className="text-gray-500 dark:text-gray-500">Students will appear here when parents check in</div>
              </div>
            ) : (
              (() => {
                // Group check-ins by parent
                const groupedByParent = activeCheckInsQuery.data?.reduce((acc, checkIn) => {
                  const parentId = checkIn.parentId;
                  if (!acc[parentId]) {
                    acc[parentId] = [];
                  }
                  acc[parentId].push(checkIn);
                  return acc;
                }, {} as Record<string, CheckInWithChild[]>) || {};

                const parentGroups = Object.entries(groupedByParent);

                return (
                  <div className="space-y-6">
                    {parentGroups.map(([parentId, checkIns]) => {
                      const firstCheckIn = checkIns[0];
                      const carNumber = firstCheckIn?.child.carNumber;
                      
                      return (
                        <div 
                          key={parentId}
                          className="card-elevated bg-gradient-to-r from-white to-gray-50 dark:from-gray-800 dark:to-gray-900 border-2 border-primary/10 rounded-xl p-6"
                          data-testid={`parent-group-${parentId}`}
                        >
                          {/* Parent/Car Header */}
                          <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center space-x-3">
                              <div className="p-2 bg-gradient-primary rounded-lg">
                                <CarIcon className="w-5 h-5 text-white" />
                              </div>
                              <div>
                                <h3 className="font-bold text-xl text-gray-900 dark:text-gray-100" data-testid={`text-parent-name-${parentId}`}>
                                  Parent ID: {parentId.slice(0, 8)}...
                                </h3>
                                <div className="text-gray-600 dark:text-gray-400 font-medium" data-testid={`text-parent-car-${parentId}`}>
                                  Car: {carNumber}
                                </div>
                              </div>
                            </div>
                            <Badge className="bg-gradient-secondary text-white border-none px-4 py-2 text-sm font-medium">
                              {checkIns.length} {checkIns.length === 1 ? 'child' : 'children'}
                            </Badge>
                          </div>
                          
                          {/* Children Cards */}
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                            {checkIns.map((checkIn) => (
                              <Card
                                key={checkIn.id}
                                className="card-elevated border-2 border-primary/10 hover:border-primary/30 transition-all duration-300 hover:scale-[1.02] bg-white dark:bg-gray-800"
                                data-testid={`checkin-card-${checkIn.id}`}
                              >
                                <CardContent className="p-4">
                                  <div className="flex items-start justify-between mb-3">
                                    <div className="flex-1">
                                      <h4 
                                        className="font-bold text-lg text-gray-900 dark:text-gray-100"
                                        data-testid={`text-student-name-${checkIn.id}`}
                                      >
                                        {checkIn.child.name}
                                      </h4>
                                    </div>
                                    <Badge className="status-pending border-none">
                                      Waiting
                                    </Badge>
                                  </div>
                                  
                                  <div className="space-y-2 mb-4">
                                    <div className="text-sm text-gray-600 dark:text-gray-400 font-medium">
                                      Checked in: {new Date(checkIn.checkedInAt).toLocaleTimeString()}
                                    </div>
                                    {(checkIn as any).queuePosition && (
                                      <div className="text-sm font-bold text-primary">
                                        Queue Position: #{(checkIn as any).queuePosition}
                                      </div>
                                    )}
                                  </div>
                                  
                                  <Button
                                    onClick={() => releaseMutation.mutate(checkIn.id)}
                                    disabled={releaseMutation.isPending}
                                    className="w-full btn-gradient font-medium py-2.5 transition-all duration-200 hover:scale-[1.02]"
                                    data-testid={`button-release-${checkIn.id}`}
                                  >
                                    <CheckIcon className="w-4 h-4 mr-2" />
                                    {releaseMutation.isPending ? "Releasing..." : "Release Student"}
                                  </Button>
                                </CardContent>
                              </Card>
                            ))}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}