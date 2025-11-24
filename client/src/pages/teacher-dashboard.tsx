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
          duration: 3000,
        });
        // Show browser notification if enabled
        if (notificationsEnabled && childName) {
          showCheckInNotification(childName, lastMessage.data.queuePosition);
        }
      } else if (lastMessage.type === "child_dismissed") {
        // Refresh the check-ins list when a child is dismissed
        queryClient.invalidateQueries({ queryKey: ["/api/checkins/active"] });
        queryClient.invalidateQueries({ queryKey: ["/api/checkins/dismissed-today"] });
      } else if (lastMessage.type === "child_registered") {
        // Refresh stats when a new child is registered
        queryClient.invalidateQueries({ queryKey: ["/api/children/stats"] });
        toast({
          title: "New Registration",
          description: `${lastMessage.data.name} registered for kiss & ride`,
          duration: 3000,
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

  // Query check-ins dismissed today
  const dismissedTodayQuery = useQuery<CheckInEvent[]>({
    queryKey: ["/api/checkins/dismissed-today"],
    refetchInterval: 5000, // Refresh every 5 seconds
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
      queryClient.invalidateQueries({ queryKey: ["/api/checkins/dismissed-today"] });
      // Don't show toast for releases - just update the UI silently
    },
    onError: (error) => {
      toast({
        title: "Release failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
        duration: 3000,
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
        duration: 3000,
      });
    },
    onError: (error) => {
      toast({
        title: "QR Check-In Failed",
        description: error instanceof Error ? error.message : "Invalid QR code",
        variant: "destructive",
        duration: 3000,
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
      {/* Full-width Header with gradient background and rounded bottom edges */}
      <div className="bg-gradient-to-br from-pink-500 via-purple-500 to-blue-500 text-white shadow-lg pb-8 pt-8 px-4 rounded-b-[2rem]">
        <div className="max-w-6xl mx-auto">
          <div className="flex justify-between items-start mb-6">
            <div className="flex-1">
              <p className="text-sm font-medium opacity-90 mb-2">
                {isConnected
                  ? (isAuthenticated ? '🟢 Live' : '🟡 Connecting...')
                  : (isReconnecting ? `🟡 Reconnecting... (${connectionAttempts}/${maxReconnectAttempts})` : '🔴 Offline')}
              </p>
              <h1 className="text-3xl font-bold mb-1">
                Hi, {currentTeacher.name.split(' ')[0]} 👋
              </h1>
              <p className="text-sm opacity-90">
                Manage school dismissals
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
      <div className="max-w-6xl mx-auto p-6">

        {/* Status Summary Badges */}
        <div className="flex gap-3 md:gap-6 -mt-12 mb-8">
          {/* Checked-in Badge */}
          <div className="flex-1 bg-white rounded-xl shadow-lg p-3 md:p-6 border-t-4 border-blue-500 hover:shadow-xl transition-shadow">
            <div className="flex items-center justify-between mb-1 md:mb-2">
              <div className="text-xs md:text-sm font-semibold text-gray-500 uppercase tracking-wide">Checked-in</div>
              <div className="w-6 h-6 md:w-10 md:h-10 bg-blue-100 rounded-full flex items-center justify-center">
                <UserIcon className="w-3 h-3 md:w-5 md:h-5 text-blue-600" />
              </div>
            </div>
            <div className="text-2xl md:text-5xl font-bold text-gray-800">
              {(() => {
                const today = new Date();
                today.setHours(0, 0, 0, 0);
                return activeCheckInsQuery.data?.filter(c => {
                  if (c.dismissedAt) return false;
                  const checkInDate = new Date(c.checkedInAt);
                  checkInDate.setHours(0, 0, 0, 0);
                  return checkInDate.getTime() === today.getTime();
                }).length ?? 0;
              })()}
            </div>
            <p className="text-xs md:text-sm text-gray-500 mt-1 md:mt-2 hidden md:block">Students waiting for pickup</p>
          </div>

          {/* Released Badge */}
          <div className="flex-1 bg-white rounded-xl shadow-lg p-3 md:p-6 border-t-4 border-emerald-500 hover:shadow-xl transition-shadow">
            <div className="flex items-center justify-between mb-1 md:mb-2">
              <div className="text-xs md:text-sm font-semibold text-gray-500 uppercase tracking-wide">Released</div>
              <div className="w-6 h-6 md:w-10 md:h-10 bg-emerald-100 rounded-full flex items-center justify-center">
                <CheckIcon className="w-3 h-3 md:w-5 md:h-5 text-emerald-600" />
              </div>
            </div>
            <div className="text-2xl md:text-5xl font-bold text-gray-800">
              {dismissedTodayQuery.data?.length ?? 0}
            </div>
            <p className="text-xs md:text-sm text-gray-500 mt-1 md:mt-2 hidden md:block">Students dismissed today</p>
          </div>

          {/* Total Registered Badge */}
          <div className="flex-1 bg-white rounded-xl shadow-lg p-3 md:p-6 border-t-4 border-orange-500 hover:shadow-xl transition-shadow">
            <div className="flex items-center justify-between mb-1 md:mb-2">
              <div className="text-xs md:text-sm font-semibold text-gray-500 uppercase tracking-wide">Total</div>
              <div className="w-6 h-6 md:w-10 md:h-10 bg-orange-100 rounded-full flex items-center justify-center">
                <GraduationCap className="w-3 h-3 md:w-5 md:h-5 text-orange-600" />
              </div>
            </div>
            <div className="text-2xl md:text-5xl font-bold text-gray-800">
              {statsQuery.data?.totalChildren ?? 0}
            </div>
            <p className="text-xs md:text-sm text-gray-500 mt-1 md:mt-2 hidden md:block">Total students enrolled</p>
          </div>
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