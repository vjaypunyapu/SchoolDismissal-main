import { useEffect, useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { useLocation } from "wouter";
import { LogOut, BarChart3, History, Users, Clock, TrendingUp, Shield, Database, Activity, Megaphone, Plus, Trash2, Edit, Power, MapPin, Radio, Settings, Building, Menu, Building2, Mail } from "lucide-react";
import { format } from "date-fns";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { insertAnnouncementSchema, type Announcement, insertPickupZoneSchema, type PickupZone } from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { z } from "zod";
import { MapLocationPicker } from "@/components/MapLocationPicker";
import CountyManagement from "@/components/CountyManagement";

interface DismissalEvent {
  id: string;
  childId: string;
  parentId: string;
  status: string;
  checkedInAt: string;
  dismissedAt: string | null;
  checkedInBy: string;
  checkedInByName: string | null;
  waitTimeMinutes: string | null;
  dayOfWeek: string;
  hourOfDay: string;
  child?: {
    id: string;
    name: string;
    grade: string;
    parentId: string;
  };
}

interface AnalyticsData {
  totalDismissals: number;
  averageWaitTime: number;
  dailyStats: Array<{ date: string; count: number; avgWaitTime: number }>;
  hourlyDistribution: Array<{ hour: number; count: number }>;
  checkedInByStats: { parent: number; authorized_pickup: number };
}

function AdminDashboard() {
  const [, navigate] = useLocation();
  const [adminName, setAdminName] = useState("");
  const [adminId, setAdminId] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [activeTab, setActiveTab] = useState("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Check admin authentication on component mount
  useEffect(() => {
    const checkAuth = async () => {
      try {
        // Try to fetch analytics to verify admin session
        const response = await fetch('/api/admin/analytics', {
          credentials: 'include' // Include cookies
        });
        
        if (response.ok) {
          setIsAuthenticated(true);
          // Get admin info from localStorage if available
          const storedAdminName = localStorage.getItem('adminName');
          const storedAdminId = localStorage.getItem('adminId');
          setAdminName(storedAdminName || "Admin");
          setAdminId(storedAdminId || "");
        } else {
          // Session invalid, redirect to login
          localStorage.removeItem('adminName');
          localStorage.removeItem('adminId');
          navigate('/admin-login');
        }
      } catch (error) {
        navigate('/admin-login');
      }
    };
    
    checkAuth();
  }, [navigate]);

  const { data: dismissalHistory, isLoading: historyLoading, error: historyError } = useQuery({
    queryKey: ['/api/admin/dismissal-history'],
    queryFn: async () => {
      const response = await fetch('/api/admin/dismissal-history', {
        credentials: 'include' // Include cookies for authentication
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem('adminName');
          localStorage.removeItem('adminId');
          navigate('/admin-login');
          throw new Error('Session expired');
        }
        throw new Error('Failed to fetch dismissal history');
      }
      return response.json() as Promise<DismissalEvent[]>;
    },
    enabled: isAuthenticated
  });

  const { data: analytics, isLoading: analyticsLoading, error: analyticsError } = useQuery({
    queryKey: ['/api/admin/analytics'],
    queryFn: async () => {
      const response = await fetch('/api/admin/analytics', {
        credentials: 'include' // Include cookies for authentication
      });
      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          localStorage.removeItem('adminName');
          localStorage.removeItem('adminId');
          navigate('/admin-login');
          throw new Error('Session expired');
        }
        throw new Error('Failed to fetch analytics');
      }
      return response.json() as Promise<AnalyticsData>;
    },
    enabled: isAuthenticated
  });

  // Query for active check-ins (live monitoring)
  const { data: activeCheckIns, isLoading: activeCheckInsLoading } = useQuery({
    queryKey: ['/api/checkins/active'],
    queryFn: async () => {
      const response = await fetch('/api/checkins/active', {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error('Failed to fetch active check-ins');
      }
      return response.json();
    },
    enabled: isAuthenticated,
    refetchInterval: 5000, // Refresh every 5 seconds for real-time updates
  });

  // Query for children stats (for live monitoring)
  const { data: childrenStats } = useQuery({
    queryKey: ['/api/children/stats'],
    queryFn: async () => {
      const response = await fetch('/api/children/stats', {
        credentials: 'include'
      });
      if (!response.ok) {
        throw new Error('Failed to fetch children stats');
      }
      return response.json();
    },
    enabled: isAuthenticated,
    refetchInterval: 10000, // Refresh every 10 seconds
  });

  const handleLogout = async () => {
    try {
      // Call logout endpoint to invalidate server session and clear cookie
      await fetch('/api/admin/logout', {
        method: 'POST',
        credentials: 'include' // Include cookies
      });
    } catch (error) {
      // Continue with logout even if server call fails
      console.warn('Logout request failed:', error);
    } finally {
      // Clear local storage
      localStorage.removeItem('adminName');
      localStorage.removeItem('adminId');
      // Force full page reload to clear all state
      window.location.href = '/admin-login';
    }
  };

  if (!isAuthenticated) {
    return null; // Will redirect to login
  }

  return (
    <div className="min-h-screen bg-gradient-bg">
      {/* Modern Admin Header */}
      <div className="bg-gradient-to-r from-gray-900 via-gray-800 to-gray-900 border-b shadow-lg">
        <div className="container mx-auto px-6 py-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-4">
              <div className="p-2 bg-white/10 backdrop-blur-sm rounded-lg">
                <Shield className="h-8 w-8 text-white" />
              </div>
              <div>
                <h1 className="text-3xl font-bold text-white" data-testid="text-admin-title">School Administration</h1>
                <p className="text-white/80 text-lg" data-testid="text-admin-name">Welcome, {adminName}</p>
              </div>
            </div>
            <Button 
              variant="outline" 
              onClick={handleLogout}
              className="bg-white/10 border-white/30 text-white hover:bg-white/20 backdrop-blur-sm"
              data-testid="button-admin-logout"
            >
              <LogOut className="h-4 w-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-4 md:px-6 py-8">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-8">
          {/* Mobile: Hamburger Menu Button */}
          <div className="md:hidden">
            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
              <SheetTrigger asChild>
                <Button variant="outline" size="lg" className="w-full flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <Menu className="h-5 w-5" />
                    <span className="font-medium">Menu</span>
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {activeTab === "overview" && "Overview"}
                    {activeTab === "live" && "Live Monitor"}
                    {activeTab === "history" && "Dismissal History"}
                    {activeTab === "announcements" && "Announcements"}
                    {activeTab === "pickup-zones" && "Pickup Zones"}
                    {activeTab === "parents" && "Parents"}
                    {activeTab === "settings" && "Settings"}
                    {activeTab === "counties" && "Counties"}
                  </span>
                </Button>
              </SheetTrigger>
              <SheetContent side="left" className="w-[280px] sm:w-[320px]">
                <nav className="flex flex-col gap-2 mt-8">
                  <Button
                    variant={activeTab === "overview" ? "default" : "ghost"}
                    className="justify-start gap-3 h-12"
                    onClick={() => { setActiveTab("overview"); setMobileMenuOpen(false); }}
                  >
                    <BarChart3 className="h-5 w-5" />
                    <span>Overview</span>
                  </Button>
                  <Button
                    variant={activeTab === "live" ? "default" : "ghost"}
                    className="justify-start gap-3 h-12"
                    onClick={() => { setActiveTab("live"); setMobileMenuOpen(false); }}
                  >
                    <Radio className="h-5 w-5" />
                    <span>Live Monitor</span>
                  </Button>
                  <Button
                    variant={activeTab === "history" ? "default" : "ghost"}
                    className="justify-start gap-3 h-12"
                    onClick={() => { setActiveTab("history"); setMobileMenuOpen(false); }}
                  >
                    <History className="h-5 w-5" />
                    <span>Dismissal History</span>
                  </Button>
                  <Button
                    variant={activeTab === "announcements" ? "default" : "ghost"}
                    className="justify-start gap-3 h-12"
                    onClick={() => { setActiveTab("announcements"); setMobileMenuOpen(false); }}
                  >
                    <Megaphone className="h-5 w-5" />
                    <span>Announcements</span>
                  </Button>
                  <Button
                    variant={activeTab === "pickup-zones" ? "default" : "ghost"}
                    className="justify-start gap-3 h-12"
                    onClick={() => { setActiveTab("pickup-zones"); setMobileMenuOpen(false); }}
                  >
                    <MapPin className="h-5 w-5" />
                    <span>Pickup Zones</span>
                  </Button>
                  <Button
                    variant={activeTab === "parents" ? "default" : "ghost"}
                    className="justify-start gap-3 h-12"
                    onClick={() => { setActiveTab("parents"); setMobileMenuOpen(false); }}
                  >
                    <Users className="h-5 w-5" />
                    <span>Parents</span>
                  </Button>
                  <Button
                    variant={activeTab === "settings" ? "default" : "ghost"}
                    className="justify-start gap-3 h-12"
                    onClick={() => { setActiveTab("settings"); setMobileMenuOpen(false); }}
                  >
                    <Settings className="h-5 w-5" />
                    <span>Settings</span>
                  </Button>
                  <Button
                    variant={activeTab === "counties" ? "default" : "ghost"}
                    className="justify-start gap-3 h-12"
                    onClick={() => { setActiveTab("counties"); setMobileMenuOpen(false); }}
                  >
                    <Building2 className="h-5 w-5" />
                    <span>Counties</span>
                  </Button>
                </nav>
              </SheetContent>
            </Sheet>
          </div>

          {/* Desktop: Traditional Tabs */}
          <div className="hidden md:block bg-white dark:bg-gray-800 rounded-xl p-2 shadow-lg">
            <TabsList className="grid grid-cols-8 gap-2 bg-transparent">
              <TabsTrigger
                value="overview"
                data-testid="tab-overview"
                className="px-6 py-3 font-medium data-[state=active]:bg-gradient-primary data-[state=active]:text-white"
              >
                <BarChart3 className="h-4 w-4 mr-2" />
                Overview
              </TabsTrigger>
              <TabsTrigger
                value="live"
                data-testid="tab-live"
                className="px-6 py-3 font-medium data-[state=active]:bg-gradient-primary data-[state=active]:text-white"
              >
                <Radio className="h-4 w-4 mr-2" />
                Live Monitor
              </TabsTrigger>
              <TabsTrigger
                value="history"
                data-testid="tab-history"
                className="px-6 py-3 font-medium data-[state=active]:bg-gradient-primary data-[state=active]:text-white"
              >
                <History className="h-4 w-4 mr-2" />
                Dismissal History
              </TabsTrigger>
              <TabsTrigger
                value="announcements"
                data-testid="tab-announcements"
                className="px-6 py-3 font-medium data-[state=active]:bg-gradient-primary data-[state=active]:text-white"
              >
                <Megaphone className="h-4 w-4 mr-2" />
                Announcements
              </TabsTrigger>
              <TabsTrigger
                value="pickup-zones"
                data-testid="tab-pickup-zones"
                className="px-6 py-3 font-medium data-[state=active]:bg-gradient-primary data-[state=active]:text-white"
              >
                <MapPin className="h-4 w-4 mr-2" />
                Pickup Zones
              </TabsTrigger>
              <TabsTrigger
                value="parents"
                data-testid="tab-parents"
                className="px-6 py-3 font-medium data-[state=active]:bg-gradient-primary data-[state=active]:text-white"
              >
                <Users className="h-4 w-4 mr-2" />
                Parents
              </TabsTrigger>
              <TabsTrigger
                value="settings"
                data-testid="tab-settings"
                className="px-6 py-3 font-medium data-[state=active]:bg-gradient-primary data-[state=active]:text-white"
              >
                <Settings className="h-4 w-4 mr-2" />
                Settings
              </TabsTrigger>
              <TabsTrigger
                value="counties"
                data-testid="tab-counties"
                className="px-6 py-3 font-medium data-[state=active]:bg-gradient-primary data-[state=active]:text-white"
              >
                <Building2 className="h-4 w-4 mr-2" />
                Counties
              </TabsTrigger>
            </TabsList>
          </div>

          <TabsContent value="overview" className="space-y-6">
            {analyticsLoading ? (
              <div className="text-center py-12" data-testid="loading-analytics">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading analytics...</div>
              </div>
            ) : analyticsError ? (
              <div className="text-center py-8 text-red-500">
                {analyticsError.message || 'Failed to load analytics'}
              </div>
            ) : analytics ? (
              <>
                {/* Key Metrics */}
                <div className="mb-8">
                  <h2 className="text-xl font-semibold text-gray-900 dark:text-gray-100 mb-6 flex items-center gap-2">
                    <div className="p-1.5 bg-gradient-primary rounded-lg">
                      <Database className="h-4 w-4 text-white" />
                    </div>
                    System Analytics
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    <Card className="card-elevated transition-all duration-300 hover:scale-[1.02]">
                      <CardContent className="p-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Total Dismissals</p>
                            <p className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-1" data-testid="text-total-dismissals">
                              {analytics.totalDismissals}
                            </p>
                          </div>
                          <div className="p-3 bg-gradient-primary rounded-xl">
                            <Users className="w-6 h-6 text-white" />
                          </div>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-3 flex items-center gap-1">
                          <div className="w-2 h-2 bg-blue-500 rounded-full"></div>
                          Historical dismissals
                        </p>
                      </CardContent>
                    </Card>

                    <Card className="card-elevated transition-all duration-300 hover:scale-[1.02]">
                      <CardContent className="p-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Avg Wait Time</p>
                            <p className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-1" data-testid="text-avg-wait-time">
                              {analytics.averageWaitTime} min
                            </p>
                          </div>
                          <div className="p-3 bg-gradient-secondary rounded-xl">
                            <Clock className="w-6 h-6 text-white" />
                          </div>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-3 flex items-center gap-1">
                          <div className="w-2 h-2 bg-orange-500 rounded-full"></div>
                          Time to pickup
                        </p>
                      </CardContent>
                    </Card>

                    <Card className="card-elevated transition-all duration-300 hover:scale-[1.02]">
                      <CardContent className="p-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Parent Pickups</p>
                            <p className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-1" data-testid="text-parent-pickups">
                              {analytics.checkedInByStats.parent}
                            </p>
                          </div>
                          <div className="p-3 bg-gradient-primary rounded-xl">
                            <TrendingUp className="w-6 h-6 text-white" />
                          </div>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-3 flex items-center gap-1">
                          <div className="w-2 h-2 bg-green-500 rounded-full"></div>
                          By parent directly
                        </p>
                      </CardContent>
                    </Card>

                    <Card className="card-elevated transition-all duration-300 hover:scale-[1.02]">
                      <CardContent className="p-6">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-gray-600 dark:text-gray-400">Authorized Pickups</p>
                            <p className="text-3xl font-bold text-gray-900 dark:text-gray-100 mt-1" data-testid="text-authorized-pickups">
                              {analytics.checkedInByStats.authorized_pickup}
                            </p>
                          </div>
                          <div className="p-3 bg-gradient-secondary rounded-xl">
                            <Activity className="w-6 h-6 text-white" />
                          </div>
                        </div>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-3 flex items-center gap-1">
                          <div className="w-2 h-2 bg-purple-500 rounded-full"></div>
                          By authorized person
                        </p>
                      </CardContent>
                    </Card>
                  </div>
                </div>

                {/* Daily Stats */}
                <Card className="card-elevated">
                  <CardHeader className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900 rounded-t-lg">
                    <CardTitle className="text-xl flex items-center gap-2">
                      <div className="p-2 bg-gradient-primary rounded-lg">
                        <BarChart3 className="h-5 w-5 text-white" />
                      </div>
                      Daily Statistics (Last 30 Days)
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-4">
                      {analytics.dailyStats.length === 0 ? (
                        <p className="text-muted-foreground text-center py-4">No dismissal data available for the last 30 days</p>
                      ) : (
                        <div className="grid grid-cols-1 gap-2">
                          {analytics.dailyStats.slice(-7).map((day) => (
                            <div key={day.date} className="flex items-center justify-between p-4 border rounded-lg bg-gradient-to-r from-white to-gray-50 dark:from-gray-800 dark:to-gray-900 hover:shadow-md transition-shadow" data-testid={`daily-stat-${day.date}`}>
                              <span className="font-semibold text-gray-900 dark:text-gray-100">{format(new Date(day.date), 'MMM dd, yyyy')}</span>
                              <div className="flex items-center space-x-3">
                                <Badge className="bg-gradient-primary text-white border-none">{day.count} dismissals</Badge>
                                <Badge className="bg-gradient-secondary text-white border-none">{day.avgWaitTime} min avg</Badge>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>

                {/* Hourly Distribution */}
                <Card className="card-elevated">
                  <CardHeader className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900 rounded-t-lg">
                    <CardTitle className="text-xl flex items-center gap-2">
                      <div className="p-2 bg-gradient-secondary rounded-lg">
                        <Clock className="h-5 w-5 text-white" />
                      </div>
                      Peak Dismissal Hours
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {analytics.hourlyDistribution
                        .filter(hour => hour.count > 0)
                        .sort((a, b) => b.count - a.count)
                        .slice(0, 5)
                        .map((hour) => (
                          <div key={hour.hour} className="flex items-center justify-between p-4 border rounded-lg bg-gradient-to-r from-white to-gray-50 dark:from-gray-800 dark:to-gray-900 hover:shadow-md transition-shadow" data-testid={`hourly-stat-${hour.hour}`}>
                            <span className="font-semibold text-gray-900 dark:text-gray-100">{hour.hour}:00 - {hour.hour + 1}:00</span>
                            <Badge className="bg-gradient-primary text-white border-none">{hour.count} dismissals</Badge>
                          </div>
                        ))}
                    </div>
                  </CardContent>
                </Card>
              </>
            ) : (
              <div className="text-center py-12">
                <div className="p-4 bg-gray-100 dark:bg-gray-800 rounded-full w-24 h-24 mx-auto mb-6 flex items-center justify-center">
                  <BarChart3 className="w-12 h-12 text-gray-400" />
                </div>
                <div className="text-xl font-medium text-gray-600 dark:text-gray-400 mb-2">No analytics data available</div>
                <div className="text-gray-500 dark:text-gray-500">Analytics will be available once dismissal data is collected</div>
              </div>
            )}
          </TabsContent>

          {/* Live Monitoring Tab */}
          <TabsContent value="live" className="space-y-6">
            {activeCheckInsLoading ? (
              <div className="text-center py-12">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading live data...</div>
              </div>
            ) : (
              <>
                {/* System Status Cards */}
                <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
                  <Card className="card-hover bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/20 border-blue-200 dark:border-blue-800">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium text-blue-900 dark:text-blue-100">In Queue</CardTitle>
                      <Clock className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-3xl font-bold text-blue-900 dark:text-blue-100">
                        {activeCheckIns?.length || 0}
                      </div>
                      <p className="text-xs text-blue-600 dark:text-blue-400 mt-1">
                        Waiting for pickup
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="card-hover bg-gradient-to-br from-green-50 to-green-100 dark:from-green-900/20 dark:to-green-800/20 border-green-200 dark:border-green-800">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium text-green-900 dark:text-green-100">Online Parents</CardTitle>
                      <Users className="h-4 w-4 text-green-600 dark:text-green-400" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-3xl font-bold text-green-900 dark:text-green-100">
                        {childrenStats?.onlineParents || 0}
                      </div>
                      <p className="text-xs text-green-600 dark:text-green-400 mt-1">
                        Connected now
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="card-hover bg-gradient-to-br from-purple-50 to-purple-100 dark:from-purple-900/20 dark:to-purple-800/20 border-purple-200 dark:border-purple-800">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium text-purple-900 dark:text-purple-100">Total Children</CardTitle>
                      <Users className="h-4 w-4 text-purple-600 dark:text-purple-400" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-3xl font-bold text-purple-900 dark:text-purple-100">
                        {childrenStats?.totalChildren || 0}
                      </div>
                      <p className="text-xs text-purple-600 dark:text-purple-400 mt-1">
                        Registered total
                      </p>
                    </CardContent>
                  </Card>

                  <Card className="card-hover bg-gradient-to-br from-orange-50 to-orange-100 dark:from-orange-900/20 dark:to-orange-800/20 border-orange-200 dark:border-orange-800">
                    <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                      <CardTitle className="text-sm font-medium text-orange-900 dark:text-orange-100">Status</CardTitle>
                      <Activity className="h-4 w-4 text-orange-600 dark:text-orange-400 animate-pulse" />
                    </CardHeader>
                    <CardContent>
                      <div className="text-lg font-bold text-orange-900 dark:text-orange-100">
                        Live
                      </div>
                      <p className="text-xs text-orange-600 dark:text-orange-400 mt-1">
                        Auto-refresh: 5s
                      </p>
                    </CardContent>
                  </Card>
                </div>

                {/* Active Check-ins Table */}
                <Card className="card-elevated">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Radio className="h-5 w-5 text-primary animate-pulse" />
                      Active Check-ins
                    </CardTitle>
                    <CardDescription>
                      Real-time view of children waiting for pickup
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {activeCheckIns && activeCheckIns.length > 0 ? (
                      <div className="rounded-lg border overflow-hidden">
                        <Table>
                          <TableHeader>
                            <TableRow className="bg-muted/50">
                              <TableHead className="font-semibold">Child Name</TableHead>
                              <TableHead className="font-semibold">Grade</TableHead>
                              <TableHead className="font-semibold">Car Number</TableHead>
                              <TableHead className="font-semibold">Checked In</TableHead>
                              <TableHead className="font-semibold">Wait Time</TableHead>
                              <TableHead className="font-semibold">Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {activeCheckIns.map((checkIn: any) => {
                              const waitTime = checkIn.checkedInAt
                                ? Math.floor((new Date().getTime() - new Date(checkIn.checkedInAt).getTime()) / 60000)
                                : 0;

                              return (
                                <TableRow key={checkIn.id} className="hover:bg-muted/50 transition-colors">
                                  <TableCell className="font-medium">{checkIn.child?.name || 'Unknown'}</TableCell>
                                  <TableCell>{checkIn.child?.grade || 'N/A'}</TableCell>
                                  <TableCell className="font-mono font-semibold text-primary">{checkIn.child?.carNumber || 'N/A'}</TableCell>
                                  <TableCell className="text-sm">
                                    {checkIn.checkedInAt ? format(new Date(checkIn.checkedInAt), 'h:mm a') : 'N/A'}
                                  </TableCell>
                                  <TableCell>
                                    <Badge variant={waitTime > 10 ? "destructive" : waitTime > 5 ? "default" : "secondary"}>
                                      {waitTime} min
                                    </Badge>
                                  </TableCell>
                                  <TableCell>
                                    <Badge className="bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400">
                                      <Clock className="h-3 w-3 mr-1" />
                                      Waiting
                                    </Badge>
                                  </TableCell>
                                </TableRow>
                              );
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    ) : (
                      <div className="text-center py-12 text-gray-500 dark:text-gray-400">
                        <Clock className="h-12 w-12 mx-auto mb-4 opacity-50" />
                        <p className="text-lg font-medium">No active check-ins</p>
                        <p className="text-sm mt-2">Children will appear here when they check in</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </>
            )}
          </TabsContent>

          <TabsContent value="history">
            <Card className="card-elevated">
              <CardHeader className="bg-gradient-to-r from-gray-50 to-gray-100 dark:from-gray-800 dark:to-gray-900 rounded-t-lg">
                <CardTitle className="text-xl flex items-center gap-2">
                  <div className="p-2 bg-gradient-primary rounded-lg">
                    <History className="h-5 w-5 text-white" />
                  </div>
                  <span>Recent Dismissal History</span>
                </CardTitle>
              </CardHeader>
              <CardContent>
                {historyLoading ? (
                  <div className="text-center py-12" data-testid="loading-history">
                    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
                    <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading dismissal history...</div>
                  </div>
                ) : historyError ? (
                  <div className="text-center py-8 text-red-500">
                    {historyError.message || 'Failed to load dismissal history'}
                  </div>
                ) : dismissalHistory && dismissalHistory.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Child</TableHead>
                        <TableHead>Grade</TableHead>
                        <TableHead>Checked In</TableHead>
                        <TableHead>Dismissed</TableHead>
                        <TableHead>Wait Time</TableHead>
                        <TableHead>Picked Up By</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {dismissalHistory.slice(0, 50).map((event) => (
                        <TableRow key={event.id} data-testid={`history-row-${event.id}`}>
                          <TableCell className="font-medium">
                            {event.child?.name || 'Unknown'}
                          </TableCell>
                          <TableCell>{event.child?.grade || '-'}</TableCell>
                          <TableCell>
                            {format(new Date(event.checkedInAt), 'MMM dd, h:mm a')}
                          </TableCell>
                          <TableCell>
                            {event.dismissedAt 
                              ? format(new Date(event.dismissedAt), 'MMM dd, h:mm a')
                              : '-'
                            }
                          </TableCell>
                          <TableCell>
                            {event.waitTimeMinutes ? `${event.waitTimeMinutes} min` : '-'}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center space-x-2">
                              <Badge 
                                className={event.checkedInBy === 'parent' ? 'bg-gradient-primary text-white border-none' : 'bg-gradient-secondary text-white border-none'}
                              >
                                {event.checkedInBy === 'parent' ? 'Parent' : 'Authorized'}
                              </Badge>
                              {event.checkedInByName && (
                                <span className="text-sm text-muted-foreground">
                                  {event.checkedInByName}
                                </span>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <div className="text-center py-12">
                    <div className="p-4 bg-gray-100 dark:bg-gray-800 rounded-full w-24 h-24 mx-auto mb-6 flex items-center justify-center">
                      <History className="w-12 h-12 text-gray-400" />
                    </div>
                    <div className="text-xl font-medium text-gray-600 dark:text-gray-400 mb-2">No dismissal history available</div>
                    <div className="text-gray-500 dark:text-gray-500">Dismissal records will appear here once available</div>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="announcements" className="space-y-6">
            <AnnouncementsManagement adminId={adminId} />
          </TabsContent>

          <TabsContent value="pickup-zones" className="space-y-6">
            <PickupZonesManagement />
          </TabsContent>

          {/* System Settings Tab */}
          <TabsContent value="settings" className="space-y-6">
            <SchoolManagement />
            <SchoolSettings adminId={adminId} />
          </TabsContent>

          <TabsContent value="counties" className="space-y-6">
            <CountyManagement />
          </TabsContent>

          <TabsContent value="parents" className="space-y-6">
            <ParentManagement />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}

function ParentManagement() {
  const [transferDialogOpen, setTransferDialogOpen] = useState(false);
  const [selectedParent, setSelectedParent] = useState<any>(null);
  const [selectedSchoolId, setSelectedSchoolId] = useState<string>("");
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [parentToDelete, setParentToDelete] = useState<any>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterSchoolId, setFilterSchoolId] = useState<string>("all");
  const [sortBy, setSortBy] = useState<"name" | "email" | "children">("name");
  const { toast } = useToast();

  const { data: parents, isLoading: parentsLoading } = useQuery({
    queryKey: ["/api/admin/parents"],
    queryFn: async () => {
      const response = await fetch("/api/admin/parents", {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch parents");
      return response.json();
    },
  });

  const { data: schools } = useQuery({
    queryKey: ["/api/schools"],
    queryFn: async () => {
      const response = await fetch("/api/schools", {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch schools");
      return response.json();
    },
  });

  const deleteParentMutation = useMutation({
    mutationFn: async (parentId: string) => {
      const response = await fetch(`/api/parents/${parentId}`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to delete parent");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/parents"] });
      toast({ title: "Parent deregistered successfully" });
      setDeleteConfirmOpen(false);
      setParentToDelete(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error deleting parent",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const transferParentMutation = useMutation({
    mutationFn: async ({ parentId, newSchoolId }: { parentId: string; newSchoolId: string }) => {
      const response = await fetch(`/api/parents/${parentId}/transfer`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newSchoolId }),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to transfer parent");
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/admin/parents"] });
      toast({ title: "Parent transferred successfully" });
      setTransferDialogOpen(false);
      setSelectedParent(null);
      setSelectedSchoolId("");
    },
    onError: (error: Error) => {
      toast({
        title: "Error transferring parent",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const resendActivationMutation = useMutation({
    mutationFn: async (parentId: string) => {
      const response = await fetch(`/api/parents/${parentId}/resend-activation`, {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Failed to resend activation email");
      }
      return response.json();
    },
    onSuccess: () => {
      toast({ title: "Activation email sent successfully" });
    },
    onError: (error: Error) => {
      toast({
        title: "Error sending activation email",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const handleDeleteClick = (parent: any) => {
    setParentToDelete(parent);
    setDeleteConfirmOpen(true);
  };

  const handleTransferClick = (parent: any) => {
    setSelectedParent(parent);
    setTransferDialogOpen(true);
  };

  const handleConfirmDelete = () => {
    if (parentToDelete) {
      deleteParentMutation.mutate(parentToDelete.id);
    }
  };

  const handleConfirmTransfer = () => {
    if (selectedParent && selectedSchoolId) {
      transferParentMutation.mutate({
        parentId: selectedParent.id,
        newSchoolId: selectedSchoolId,
      });
    }
  };

  if (parentsLoading) {
    return (
      <div className="text-center py-12">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
        <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading parents...</div>
      </div>
    );
  }

  // Filter, search, and sort parents
  const filteredAndSortedParents = parents
    ? parents
        .filter((parent: any) => {
          // Search filter
          const searchLower = searchQuery.toLowerCase();
          const matchesSearch =
            parent.name.toLowerCase().includes(searchLower) ||
            parent.email.toLowerCase().includes(searchLower);

          // School filter
          if (filterSchoolId === "all") return matchesSearch;

          const parentSchools = parent.children
            ?.map((child: any) => child.schoolId)
            .filter((id: string, index: number, arr: string[]) => arr.indexOf(id) === index) || [];

          return matchesSearch && parentSchools.includes(filterSchoolId);
        })
        .sort((a: any, b: any) => {
          if (sortBy === "name") {
            return a.name.localeCompare(b.name);
          } else if (sortBy === "email") {
            return a.email.localeCompare(b.email);
          } else {
            return (b.children?.length || 0) - (a.children?.length || 0);
          }
        })
    : [];

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Users className="h-5 w-5" />
          Parent Management
        </CardTitle>
        <CardDescription>
          View, deregister, and transfer parents between schools
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!parents || parents.length === 0 ? (
          <div className="text-center py-8 text-gray-500 dark:text-gray-400">
            No parents registered yet
          </div>
        ) : (
          <>
            {/* Search, Filter, and Sort Controls */}
            <div className="flex flex-col md:flex-row gap-4 mb-4">
              <div className="flex-1">
                <Input
                  placeholder="Search by name or email..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full"
                />
              </div>
              <Select value={filterSchoolId} onValueChange={setFilterSchoolId}>
                <SelectTrigger className="w-full md:w-[200px]">
                  <SelectValue placeholder="Filter by school" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Schools</SelectItem>
                  {schools?.map((school: any) => (
                    <SelectItem key={school.id} value={school.id}>
                      {school.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={sortBy} onValueChange={(value) => setSortBy(value as "name" | "email" | "children")}>
                <SelectTrigger className="w-full md:w-[180px]">
                  <SelectValue placeholder="Sort by" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="name">Sort by Name</SelectItem>
                  <SelectItem value="email">Sort by Email</SelectItem>
                  <SelectItem value="children">Sort by Children</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Results count */}
            <div className="text-sm text-gray-600 dark:text-gray-400 mb-2">
              Showing {filteredAndSortedParents.length} of {parents.length} parent{parents.length !== 1 ? "s" : ""}
            </div>

            <div className="rounded-md border">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Parent Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Children</TableHead>
                    <TableHead>School(s)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredAndSortedParents.map((parent: any) => {
                  const childrenSchools = parent.children
                    ?.map((child: any) => child.schoolId)
                    .filter((id: string, index: number, arr: string[]) => arr.indexOf(id) === index);

                  return (
                    <TableRow key={parent.id}>
                      <TableCell className="font-medium">{parent.name}</TableCell>
                      <TableCell>{parent.email}</TableCell>
                      <TableCell>
                        {parent.children?.length || 0} {parent.children?.length === 1 ? "child" : "children"}
                      </TableCell>
                      <TableCell>
                        {parent.children?.length > 0 ? (
                          <div className="flex flex-col gap-1">
                            {childrenSchools?.map((schoolId: string) => {
                              const school = schools?.find((s: any) => s.id === schoolId);
                              return (
                                <Badge key={schoolId} variant="outline">
                                  {school?.name || schoolId}
                                </Badge>
                              );
                            })}
                          </div>
                        ) : (
                          <span className="text-gray-400">No children</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={parent.isActive ? "default" : "secondary"}>
                          {parent.isActive ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => handleTransferClick(parent)}
                            disabled={!parent.children || parent.children.length === 0}
                          >
                            <Building className="h-4 w-4 mr-1" />
                            Transfer
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => resendActivationMutation.mutate(parent.id)}
                            disabled={parent.isActive || resendActivationMutation.isPending}
                          >
                            <Mail className="h-4 w-4 mr-1" />
                            Resend Email
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => handleDeleteClick(parent)}
                          >
                            <Trash2 className="h-4 w-4 mr-1" />
                            Delete
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          </>
        )}

        {/* Delete Confirmation Dialog */}
        <Dialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Confirm Parent Deletion</DialogTitle>
            </DialogHeader>
            <div className="py-4">
              {parentToDelete?.children?.length > 0 ? (
                <div className="text-red-600 dark:text-red-400">
                  <p className="font-semibold mb-2">Cannot delete parent with children!</p>
                  <p>This parent has {parentToDelete.children.length} {parentToDelete.children.length === 1 ? "child" : "children"}.</p>
                  <p className="mt-2">Please delete or transfer their children first.</p>
                </div>
              ) : (
                <p>
                  Are you sure you want to deregister <strong>{parentToDelete?.name}</strong>?
                  This action cannot be undone.
                </p>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteConfirmOpen(false)}>
                Cancel
              </Button>
              {(!parentToDelete?.children || parentToDelete.children.length === 0) && (
                <Button
                  variant="destructive"
                  onClick={handleConfirmDelete}
                  disabled={deleteParentMutation.isPending}
                >
                  {deleteParentMutation.isPending ? "Deleting..." : "Delete Parent"}
                </Button>
              )}
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Transfer Dialog */}
        <Dialog open={transferDialogOpen} onOpenChange={setTransferDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Transfer Parent to New School</DialogTitle>
            </DialogHeader>
            <div className="py-4">
              <p className="mb-4">
                Transfer <strong>{selectedParent?.name}</strong> and all their children to a new school.
              </p>
              <div className="space-y-2">
                <label className="text-sm font-medium">Select New School</label>
                <Select value={selectedSchoolId} onValueChange={setSelectedSchoolId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select a school" />
                  </SelectTrigger>
                  <SelectContent>
                    {schools?.map((school: any) => (
                      <SelectItem key={school.id} value={school.id}>
                        {school.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {selectedParent?.children?.length > 0 && (
                  <p className="text-sm text-gray-600 dark:text-gray-400 mt-2">
                    This will transfer {selectedParent.children.length} {selectedParent.children.length === 1 ? "child" : "children"} to the new school.
                  </p>
                )}
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setTransferDialogOpen(false)}>
                Cancel
              </Button>
              <Button
                onClick={handleConfirmTransfer}
                disabled={!selectedSchoolId || transferParentMutation.isPending}
              >
                {transferParentMutation.isPending ? "Transferring..." : "Transfer"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  );
}

function AnnouncementsManagement({ adminId }: { adminId: string }) {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<Announcement | null>(null);
  const { toast } = useToast();

  const { data: announcements, isLoading } = useQuery<Announcement[]>({
    queryKey: ["/api/announcements"],
  });

  const formSchema = insertAnnouncementSchema.extend({
    expiresAt: z.string().optional(),
  });

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      message: "",
      priority: "normal",
      createdBy: adminId,
      expiresAt: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: z.infer<typeof formSchema>) => {
      const payload = {
        ...data,
        createdBy: adminId,
        expiresAt: data.expiresAt ? new Date(data.expiresAt).toISOString() : null,
      };
      return await apiRequest("/api/announcements", {
        method: "POST",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/announcements"] });
      toast({ title: "Announcement created successfully" });
      setDialogOpen(false);
      form.reset();
    },
    onError: (error: Error) => {
      toast({ title: "Error creating announcement", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<z.infer<typeof formSchema>> }) => {
      const payload = {
        ...data,
        expiresAt: data.expiresAt ? new Date(data.expiresAt).toISOString() : null,
      };
      return await apiRequest(`/api/announcements/${id}`, {
        method: "PATCH",
        body: JSON.stringify(payload),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/announcements"] });
      toast({ title: "Announcement updated successfully" });
      setDialogOpen(false);
      setEditingAnnouncement(null);
      form.reset();
    },
    onError: (error: Error) => {
      toast({ title: "Error updating announcement", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest(`/api/announcements/${id}`, {
        method: "DELETE",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/announcements"] });
      toast({ title: "Announcement deleted successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Error deleting announcement", description: error.message, variant: "destructive" });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      return await apiRequest(`/api/announcements/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/announcements"] });
      toast({ title: "Announcement status updated" });
    },
  });

  const handleSubmit = (data: z.infer<typeof formSchema>) => {
    if (editingAnnouncement) {
      updateMutation.mutate({ id: editingAnnouncement.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (announcement: Announcement) => {
    setEditingAnnouncement(announcement);
    form.reset({
      title: announcement.title,
      message: announcement.message,
      priority: announcement.priority as "low" | "normal" | "high" | "urgent",
      createdBy: announcement.createdBy,
      expiresAt: announcement.expiresAt ? new Date(announcement.expiresAt).toISOString().slice(0, 16) : "",
    });
    setDialogOpen(true);
  };

  const handleDialogClose = (open: boolean) => {
    if (!open) {
      setEditingAnnouncement(null);
      form.reset();
    }
    setDialogOpen(open);
  };

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "urgent": return "bg-red-500 text-white";
      case "high": return "bg-orange-500 text-white";
      case "normal": return "bg-blue-500 text-white";
      case "low": return "bg-gray-500 text-white";
      default: return "bg-gray-500 text-white";
    }
  };

  return (
    <div className="space-y-6">
      <Card className="card-elevated">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Megaphone className="h-5 w-5" />
                Announcements Management
              </CardTitle>
              <CardDescription>Create and manage school-wide announcements</CardDescription>
            </div>
            <Dialog open={dialogOpen} onOpenChange={handleDialogClose}>
              <DialogTrigger asChild>
                <Button className="bg-gradient-primary" data-testid="button-create-announcement">
                  <Plus className="h-4 w-4 mr-2" />
                  New Announcement
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>
                    {editingAnnouncement ? "Edit Announcement" : "Create New Announcement"}
                  </DialogTitle>
                </DialogHeader>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="title"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Title</FormLabel>
                          <FormControl>
                            <Input placeholder="Announcement title" {...field} data-testid="input-announcement-title" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="message"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Message</FormLabel>
                          <FormControl>
                            <Textarea 
                              placeholder="Announcement message" 
                              rows={4} 
                              {...field} 
                              data-testid="input-announcement-message" 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="priority"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Priority</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger data-testid="select-announcement-priority">
                                <SelectValue placeholder="Select priority" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              <SelectItem value="low">Low</SelectItem>
                              <SelectItem value="normal">Normal</SelectItem>
                              <SelectItem value="high">High</SelectItem>
                              <SelectItem value="urgent">Urgent</SelectItem>
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="expiresAt"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Expires At (Optional)</FormLabel>
                          <FormControl>
                            <Input 
                              type="datetime-local" 
                              {...field} 
                              data-testid="input-announcement-expires" 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <DialogFooter>
                      <Button 
                        type="submit" 
                        disabled={createMutation.isPending || updateMutation.isPending}
                        data-testid="button-submit-announcement"
                      >
                        {editingAnnouncement ? "Update" : "Create"} Announcement
                      </Button>
                    </DialogFooter>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-12" data-testid="loading-announcements">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
              <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading announcements...</div>
            </div>
          ) : !announcements || announcements.length === 0 ? (
            <div className="text-center py-12">
              <div className="p-4 bg-gray-100 dark:bg-gray-800 rounded-full w-24 h-24 mx-auto mb-6 flex items-center justify-center">
                <Megaphone className="w-12 h-12 text-gray-400" />
              </div>
              <div className="text-xl font-medium text-gray-600 dark:text-gray-400 mb-2">No announcements yet</div>
              <div className="text-gray-500 dark:text-gray-500">Create your first announcement to notify parents and teachers</div>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Title</TableHead>
                  <TableHead>Message</TableHead>
                  <TableHead>Priority</TableHead>
                  <TableHead>Created</TableHead>
                  <TableHead>Expires</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {announcements.map((announcement) => (
                  <TableRow key={announcement.id} data-testid={`announcement-row-${announcement.id}`}>
                    <TableCell className="font-medium">{announcement.title}</TableCell>
                    <TableCell className="max-w-xs truncate">{announcement.message}</TableCell>
                    <TableCell>
                      <Badge className={getPriorityColor(announcement.priority)}>
                        {announcement.priority}
                      </Badge>
                    </TableCell>
                    <TableCell>{format(new Date(announcement.createdAt), "MMM dd, h:mm a")}</TableCell>
                    <TableCell>
                      {announcement.expiresAt ? format(new Date(announcement.expiresAt), "MMM dd, h:mm a") : "No expiry"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={announcement.isActive ? "default" : "secondary"}>
                        {announcement.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleActiveMutation.mutate({ 
                            id: announcement.id, 
                            isActive: !announcement.isActive 
                          })}
                          data-testid={`button-toggle-${announcement.id}`}
                        >
                          <Power className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(announcement)}
                          data-testid={`button-edit-${announcement.id}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteMutation.mutate(announcement.id)}
                          data-testid={`button-delete-${announcement.id}`}
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function PickupZonesManagement() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingZone, setEditingZone] = useState<PickupZone | null>(null);
  const { toast } = useToast();

  const { data: zones, isLoading } = useQuery<PickupZone[]>({
    queryKey: ["/api/pickup-zones"],
  });

  const form = useForm<z.infer<typeof insertPickupZoneSchema>>({
    resolver: zodResolver(insertPickupZoneSchema),
    defaultValues: {
      name: "",
      description: "",
      color: "#3b82f6",
      capacity: "",
      centerLat: undefined,
      centerLng: undefined,
      radius: 50,
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: z.infer<typeof insertPickupZoneSchema>) => {
      return await apiRequest("/api/pickup-zones", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pickup-zones"] });
      toast({ title: "Pickup zone created successfully" });
      setDialogOpen(false);
      form.reset();
    },
    onError: (error: Error) => {
      toast({ title: "Error creating pickup zone", description: error.message, variant: "destructive" });
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<z.infer<typeof insertPickupZoneSchema>> }) => {
      return await apiRequest(`/api/pickup-zones/${id}`, {
        method: "PATCH",
        body: JSON.stringify(data),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pickup-zones"] });
      toast({ title: "Pickup zone updated successfully" });
      setDialogOpen(false);
      setEditingZone(null);
      form.reset();
    },
    onError: (error: Error) => {
      toast({ title: "Error updating pickup zone", description: error.message, variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: string) => {
      return await apiRequest(`/api/pickup-zones/${id}`, {
        method: "DELETE",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pickup-zones"] });
      toast({ title: "Pickup zone deleted successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Error deleting pickup zone", description: error.message, variant: "destructive" });
    },
  });

  const toggleActiveMutation = useMutation({
    mutationFn: async ({ id, isActive }: { id: string; isActive: boolean }) => {
      return await apiRequest(`/api/pickup-zones/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ isActive }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/pickup-zones"] });
      toast({ title: "Pickup zone status updated" });
    },
  });

  const handleSubmit = (data: z.infer<typeof insertPickupZoneSchema>) => {
    if (editingZone) {
      updateMutation.mutate({ id: editingZone.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (zone: PickupZone) => {
    setEditingZone(zone);
    form.reset({
      name: zone.name,
      description: zone.description || "",
      color: zone.color,
      capacity: zone.capacity || "",
      centerLat: zone.centerLat || undefined,
      centerLng: zone.centerLng || undefined,
      radius: zone.radius || 50,
    });
    setDialogOpen(true);
  };

  const handleDialogClose = (open: boolean) => {
    if (!open) {
      setEditingZone(null);
      form.reset();
    }
    setDialogOpen(open);
  };

  return (
    <div className="space-y-6">
      <Card className="card-elevated">
        <CardHeader>
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <CardTitle className="flex items-center gap-2">
                <MapPin className="h-5 w-5" />
                Pickup Zones Management
              </CardTitle>
              <CardDescription>Configure and manage pickup zones for organized dismissal</CardDescription>
            </div>
            <Dialog open={dialogOpen} onOpenChange={handleDialogClose}>
              <DialogTrigger asChild>
                <Button className="bg-gradient-primary w-full md:w-auto" data-testid="button-create-zone">
                  <Plus className="h-4 w-4 mr-2" />
                  New Pickup Zone
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>
                    {editingZone ? "Edit Pickup Zone" : "Create New Pickup Zone"}
                  </DialogTitle>
                </DialogHeader>
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
                    <FormField
                      control={form.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Zone Name</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g., Front Door, Gym Entrance" {...field} data-testid="input-zone-name" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="description"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Description (Optional)</FormLabel>
                          <FormControl>
                            <Textarea 
                              placeholder="Additional details about this pickup zone" 
                              rows={3} 
                              {...field}
                              value={field.value || ""}
                              data-testid="input-zone-description" 
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="color"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Color</FormLabel>
                          <div className="flex items-center gap-3">
                            <FormControl>
                              <Input 
                                type="color" 
                                {...field} 
                                className="w-20 h-10"
                                data-testid="input-zone-color" 
                              />
                            </FormControl>
                            <span className="text-sm text-muted-foreground">{field.value}</span>
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="capacity"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Capacity (Optional)</FormLabel>
                          <FormControl>
                            <Input
                              placeholder="e.g., 10 cars"
                              {...field}
                              value={field.value || ""}
                              data-testid="input-zone-capacity"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="space-y-2">
                      <FormLabel>Pickup Zone Location</FormLabel>
                      <MapLocationPicker
                        onLocationSelect={(location) => {
                          form.setValue('centerLat', location.lat);
                          form.setValue('centerLng', location.lng);
                          form.setValue('radius', location.radius);
                        }}
                        initialLocation={
                          form.getValues('centerLat') && form.getValues('centerLng')
                            ? {
                                lat: form.getValues('centerLat')!,
                                lng: form.getValues('centerLng')!,
                                radius: form.getValues('radius') || 50
                              }
                            : undefined
                        }
                        className="w-full h-80 rounded-lg"
                      />
                    </div>

                    <DialogFooter>
                      <Button 
                        type="submit" 
                        disabled={createMutation.isPending || updateMutation.isPending}
                        data-testid="button-submit-zone"
                      >
                        {editingZone ? "Update" : "Create"} Pickup Zone
                      </Button>
                    </DialogFooter>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="text-center py-12" data-testid="loading-zones">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
              <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading pickup zones...</div>
            </div>
          ) : !zones || zones.length === 0 ? (
            <div className="text-center py-12">
              <div className="p-4 bg-gray-100 dark:bg-gray-800 rounded-full w-24 h-24 mx-auto mb-6 flex items-center justify-center">
                <MapPin className="w-12 h-12 text-gray-400" />
              </div>
              <div className="text-xl font-medium text-gray-600 dark:text-gray-400 mb-2">No pickup zones configured</div>
              <div className="text-gray-500 dark:text-gray-500">Create your first pickup zone to organize dismissal</div>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Zone Name</TableHead>
                  <TableHead>Description</TableHead>
                  <TableHead>Color</TableHead>
                  <TableHead>Capacity</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {zones.map((zone) => (
                  <TableRow key={zone.id} data-testid={`zone-row-${zone.id}`}>
                    <TableCell className="font-medium">{zone.name}</TableCell>
                    <TableCell className="max-w-xs truncate">{zone.description || "-"}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <div 
                          className="w-6 h-6 rounded border" 
                          style={{ backgroundColor: zone.color }}
                        ></div>
                        <span className="text-sm text-muted-foreground">{zone.color}</span>
                      </div>
                    </TableCell>
                    <TableCell>{zone.capacity || "-"}</TableCell>
                    <TableCell>
                      <Badge variant={zone.isActive ? "default" : "secondary"}>
                        {zone.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleActiveMutation.mutate({ 
                            id: zone.id, 
                            isActive: !zone.isActive 
                          })}
                          data-testid={`button-toggle-zone-${zone.id}`}
                        >
                          <Power className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleEdit(zone)}
                          data-testid={`button-edit-zone-${zone.id}`}
                        >
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => deleteMutation.mutate(zone.id)}
                          data-testid={`button-delete-zone-${zone.id}`}
                        >
                          <Trash2 className="h-4 w-4 text-red-500" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function SchoolSettings({ adminId }: { adminId: string }) {
  const { toast } = useToast();

  // Fetch current admin info to check if super admin
  const { data: adminInfo } = useQuery({
    queryKey: ['/api/admin/me'],
    queryFn: async () => {
      const response = await fetch('/api/admin/me', { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch admin info');
      return response.json();
    }
  });

  // Directly compute from adminInfo instead of using state
  const isSuperAdmin = adminInfo?.isSuperAdmin || adminInfo?.isCountySuperAdmin || false;

  // Fetch schools list (for county super admin)
  const { data: customizationSchools } = useQuery({
    queryKey: ['/api/schools'],
    queryFn: async () => {
      const response = await fetch('/api/schools', { credentials: 'include' });
      if (!response.ok) {
        throw new Error('Failed to fetch schools');
      }
      return response.json();
    },
    enabled: adminInfo?.isCountySuperAdmin,
  });

  // Fetch school customization
  const { data: customization, isLoading: customizationLoading } = useQuery({
    queryKey: ['/api/school-customization'],
    queryFn: async () => {
      const response = await fetch('/api/school-customization', { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch school customization');
      return response.json();
    }
  });

  const updateCustomizationMutation = useMutation({
    mutationFn: async (data: any) => {
      const response = await fetch('/api/school-customization', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data)
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update customization');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/school-customization'] });
      toast({
        title: "Success",
        description: "School customization updated successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const customizationForm = useForm({
    defaultValues: customization || {},
  });

  useEffect(() => {
    if (customization) {
      customizationForm.reset(customization);
    }
  }, [customization]);

  const handleCustomizationSubmit = (data: any) => {
    updateCustomizationMutation.mutate(data);
  };

  return (
    <div className="space-y-6">
      {/* School Customization Card */}
      <Card className="card-elevated">
        <CardHeader className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-900/20 dark:to-indigo-900/20 rounded-t-lg">
          <CardTitle className="text-xl flex items-center gap-2">
            <div className="p-2 bg-gradient-primary rounded-lg">
              <Settings className="h-5 w-5 text-white" />
            </div>
            <span>School Customization</span>
          </CardTitle>
          <CardDescription>
            Customize your school's branding and settings
            {!isSuperAdmin && <span className="text-amber-600"> (Super Admin Only - View Mode)</span>}
          </CardDescription>
        </CardHeader>
        <CardContent className="pt-6">
          {customizationLoading ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
              <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading settings...</div>
            </div>
          ) : (
            <Form {...customizationForm}>
              <form onSubmit={customizationForm.handleSubmit(handleCustomizationSubmit)} className="space-y-6">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  {adminInfo?.isCountySuperAdmin && (
                    <FormField
                      control={customizationForm.control}
                      name="schoolId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>School</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger disabled={!isSuperAdmin}>
                                <SelectValue placeholder="Select a school" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {customizationSchools?.filter((s: any) => s.isActive).map((school: any) => (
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
                  )}
                  <FormField
                    control={customizationForm.control}
                    name="schoolName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>School Name</FormLabel>
                        <FormControl>
                          <Input {...field} disabled={!isSuperAdmin} placeholder="School Name" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={customizationForm.control}
                    name="schoolLogo"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>School Logo URL</FormLabel>
                        <FormControl>
                          <Input {...field} disabled={!isSuperAdmin} placeholder="https://..." />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={customizationForm.control}
                    name="primaryColor"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Primary Color</FormLabel>
                        <FormControl>
                          <div className="flex gap-2">
                            <Input {...field} type="color" disabled={!isSuperAdmin} className="w-20 h-10" />
                            <Input {...field} disabled={!isSuperAdmin} placeholder="#3b82f6" />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={customizationForm.control}
                    name="secondaryColor"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Secondary Color</FormLabel>
                        <FormControl>
                          <div className="flex gap-2">
                            <Input {...field} type="color" disabled={!isSuperAdmin} className="w-20 h-10" />
                            <Input {...field} disabled={!isSuperAdmin} placeholder="#10b981" />
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={customizationForm.control}
                    name="contactEmail"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Contact Email</FormLabel>
                        <FormControl>
                          <Input {...field} type="email" disabled={!isSuperAdmin} placeholder="contact@school.edu" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={customizationForm.control}
                    name="contactPhone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Contact Phone</FormLabel>
                        <FormControl>
                          <Input {...field} disabled={!isSuperAdmin} placeholder="+1 (555) 123-4567" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={customizationForm.control}
                    name="timezone"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Timezone</FormLabel>
                        <FormControl>
                          <Select disabled={!isSuperAdmin} value={field.value} onValueChange={field.onChange}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="America/New_York">Eastern Time</SelectItem>
                              <SelectItem value="America/Chicago">Central Time</SelectItem>
                              <SelectItem value="America/Denver">Mountain Time</SelectItem>
                              <SelectItem value="America/Los_Angeles">Pacific Time</SelectItem>
                            </SelectContent>
                          </Select>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={customizationForm.control}
                    name="dismissalTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Dismissal Time</FormLabel>
                        <FormControl>
                          <Input
                            {...field}
                            type="time"
                            disabled={!isSuperAdmin}
                            placeholder="15:00"
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={customizationForm.control}
                    name="address"
                    render={({ field }) => (
                      <FormItem className="md:col-span-2">
                        <FormLabel>School Address</FormLabel>
                        <FormControl>
                          <Textarea {...field} disabled={!isSuperAdmin} placeholder="123 School St, City, State 12345" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
                {isSuperAdmin && (
                  <div className="flex justify-end">
                    <Button type="submit" disabled={updateCustomizationMutation.isPending}>
                      {updateCustomizationMutation.isPending ? "Saving..." : "Save Changes"}
                    </Button>
                  </div>
                )}
              </form>
            </Form>
          )}
        </CardContent>
      </Card>

      {/* Admin Management Card - Only visible to super admins */}
      {isSuperAdmin && <AdminManagement />}

      {/* Teacher Management Card - Only visible to super admins */}
      {isSuperAdmin && <TeacherManagement />}
    </div>
  );
}

function AdminManagement() {
  const { toast } = useToast();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);

  // Fetch current admin info
  const { data: adminInfo } = useQuery({
    queryKey: ['/api/admin/me'],
    queryFn: async () => {
      const response = await fetch('/api/admin/me', { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch admin info');
      return response.json();
    }
  });

  // Fetch schools list
  const { data: schools } = useQuery({
    queryKey: ['/api/schools', adminInfo?.schoolId],
    queryFn: async () => {
      const response = await fetch('/api/schools', { credentials: 'include' });
      if (!response.ok) {
        if (response.status === 403) {
          // School admin - just return empty array since we don't show school column
          return [];
        }
        throw new Error('Failed to fetch schools');
      }
      return response.json();
    },
    enabled: !!adminInfo,
  });

  const { data: admins, isLoading } = useQuery({
    queryKey: ['/api/admins'],
    queryFn: async () => {
      const response = await fetch('/api/admins', { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch admins');
      return response.json();
    }
  });

  const createAdminForm = useForm({
    defaultValues: {
      email: '',
      name: '',
      schoolId: '',
      isSuperAdmin: false,
      isCountySuperAdmin: false,
    }
  });

  const createAdminMutation = useMutation({
    mutationFn: async (data: { email: string; name: string; schoolId?: string; isSuperAdmin: boolean; isCountySuperAdmin: boolean }) => {
      const response = await fetch('/api/admins', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create admin');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admins'] });
      queryClient.refetchQueries({ queryKey: ['/api/admins'], type: 'active' });
      toast({
        title: "Success",
        description: "Admin created successfully. Activation email sent.",
      });
      setCreateDialogOpen(false);
      createAdminForm.reset();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const promoteMutation = useMutation({
    mutationFn: async (adminId: string) => {
      const response = await fetch(`/api/admins/${adminId}/promote`, {
        method: 'PATCH',
        credentials: 'include',
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to promote admin');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admins'] });
      toast({
        title: "Success",
        description: "Admin promoted to super admin",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const demoteMutation = useMutation({
    mutationFn: async (adminId: string) => {
      const response = await fetch(`/api/admins/${adminId}/demote`, {
        method: 'PATCH',
        credentials: 'include',
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to demote admin');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/admins'] });
      toast({
        title: "Success",
        description: "Admin demoted to regular admin",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  return (
    <Card className="card-elevated">
      <CardHeader className="bg-gradient-to-r from-purple-50 to-pink-50 dark:from-purple-900/20 dark:to-pink-900/20 rounded-t-lg">
        <div className="flex justify-between items-start">
          <div>
            <CardTitle className="text-xl flex items-center gap-2">
              <div className="p-2 bg-gradient-to-r from-purple-500 to-pink-500 rounded-lg">
                <Shield className="h-5 w-5 text-white" />
              </div>
              <span>Admin Management</span>
            </CardTitle>
            <CardDescription>
              Manage administrator permissions and roles
            </CardDescription>
          </div>
          <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Add Admin
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New Admin</DialogTitle>
              </DialogHeader>
              <Form {...createAdminForm}>
                <form onSubmit={createAdminForm.handleSubmit((data) => createAdminMutation.mutate(data))} className="space-y-4">
                  <FormField
                    control={createAdminForm.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Full Name</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="John Doe" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={createAdminForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input {...field} type="email" placeholder="admin@school.edu" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* School selector - only show if county super admin and not creating county super admin */}
                  {adminInfo?.isCountySuperAdmin && !createAdminForm.watch('isCountySuperAdmin') && (
                    <FormField
                      control={createAdminForm.control}
                      name="schoolId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>School *</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select a school" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {schools?.filter((s: any) => s.isActive).map((school: any) => (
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
                  )}

                  {/* County Super Admin checkbox - only show if current user is county super admin */}
                  {adminInfo?.isCountySuperAdmin && (
                    <FormField
                      control={createAdminForm.control}
                      name="isCountySuperAdmin"
                      render={({ field }) => (
                        <FormItem className="flex items-center gap-2">
                          <FormControl>
                            <input
                              type="checkbox"
                              checked={field.value}
                              onChange={(e) => {
                                field.onChange(e);
                                // If making county super admin, clear school selection
                                if (e.target.checked) {
                                  createAdminForm.setValue('schoolId', '');
                                  createAdminForm.setValue('isSuperAdmin', false);
                                }
                              }}
                              className="h-4 w-4"
                            />
                          </FormControl>
                          <FormLabel className="!mt-0">Make County Super Admin</FormLabel>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}

                  {/* School Super Admin checkbox - only show if not county super admin */}
                  {!createAdminForm.watch('isCountySuperAdmin') && (
                    <FormField
                      control={createAdminForm.control}
                      name="isSuperAdmin"
                      render={({ field }) => (
                        <FormItem className="flex items-center gap-2">
                          <FormControl>
                            <input
                              type="checkbox"
                              checked={field.value}
                              onChange={field.onChange}
                              className="h-4 w-4"
                              disabled={adminInfo?.isSuperAdmin && !adminInfo?.isCountySuperAdmin}
                            />
                          </FormControl>
                          <FormLabel className="!mt-0">Make School Super Admin</FormLabel>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  )}
                  <DialogFooter>
                    <Button type="submit" disabled={createAdminMutation.isPending}>
                      {createAdminMutation.isPending ? "Creating..." : "Create Admin"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent className="pt-6">
        {isLoading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading admins...</div>
          </div>
        ) : !admins || admins.length === 0 ? (
          <div className="text-center py-12">
            <Shield className="h-16 w-16 mx-auto mb-4 text-gray-400" />
            <div className="text-xl font-medium text-gray-600 dark:text-gray-400 mb-2">No administrators found</div>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                {adminInfo?.isCountySuperAdmin && <TableHead>School</TableHead>}
                <TableHead>Role</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {admins.map((admin: any) => (
                <TableRow key={admin.id}>
                  <TableCell className="font-medium">{admin.name}</TableCell>
                  <TableCell>{admin.email}</TableCell>
                  {adminInfo?.isCountySuperAdmin && (
                    <TableCell>
                      {admin.isCountySuperAdmin ? (
                        <Badge variant="outline">County-wide</Badge>
                      ) : admin.schoolId ? (
                        schools?.find((s: any) => s.id === admin.schoolId)?.name || 'Unknown School'
                      ) : (
                        <span className="text-gray-400">N/A</span>
                      )}
                    </TableCell>
                  )}
                  <TableCell>{admin.role}</TableCell>
                  <TableCell>
                    <Badge variant={admin.isSuperAdmin ? "default" : "secondary"}>
                      {admin.isSuperAdmin ? "Super Admin" : "Admin"}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    {admin.isSuperAdmin ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => demoteMutation.mutate(admin.id)}
                        disabled={demoteMutation.isPending}
                      >
                        <Power className="h-4 w-4 mr-1" />
                        Demote
                      </Button>
                    ) : (
                      <Button
                        variant="default"
                        size="sm"
                        onClick={() => promoteMutation.mutate(admin.id)}
                        disabled={promoteMutation.isPending}
                      >
                        <Shield className="h-4 w-4 mr-1" />
                        Promote to Super Admin
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

function TeacherManagement() {
  const { toast } = useToast();
  const [createDialogOpen, setCreateDialogOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<any>(null);
  const [editDialogOpen, setEditDialogOpen] = useState(false);

  // Fetch current admin info
  const { data: adminInfo } = useQuery({
    queryKey: ['/api/admin/me'],
    queryFn: async () => {
      const response = await fetch('/api/admin/me', { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch admin info');
      return response.json();
    }
  });

  // Fetch schools list
  const { data: schools } = useQuery({
    queryKey: ['/api/schools', adminInfo?.schoolId],
    queryFn: async () => {
      const response = await fetch('/api/schools', { credentials: 'include' });
      if (!response.ok) {
        if (response.status === 403) {
          // School admin - just return empty array since we don't show school column
          return [];
        }
        throw new Error('Failed to fetch schools');
      }
      return response.json();
    },
    enabled: !!adminInfo,
  });

  const { data: teachers, isLoading } = useQuery({
    queryKey: ['/api/teachers'],
    queryFn: async () => {
      const response = await fetch('/api/teachers', { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch teachers');
      return response.json();
    }
  });

  const createTeacherForm = useForm({
    defaultValues: {
      email: '',
      name: '',
      schoolId: '',
    }
  });

  const createTeacherMutation = useMutation({
    mutationFn: async (data: { email: string; name: string; schoolId?: string }) => {
      const response = await fetch('/api/teachers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create teacher');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/teachers'] });
      queryClient.refetchQueries({ queryKey: ['/api/teachers'], type: 'active' });
      toast({
        title: "Success",
        description: "Teacher created successfully. Activation email sent.",
      });
      setCreateDialogOpen(false);
      createTeacherForm.reset();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const editTeacherForm = useForm({
    defaultValues: {
      name: '',
      email: '',
    }
  });

  const updateTeacherMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: { name: string; email: string } }) => {
      const response = await fetch(`/api/teachers/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update teacher');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/teachers'] });
      toast({
        title: "Success",
        description: "Teacher updated successfully",
      });
      setEditDialogOpen(false);
      setEditingTeacher(null);
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const deleteTeacherMutation = useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/teachers/${id}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete teacher');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/teachers'] });
      toast({
        title: "Success",
        description: "Teacher deleted successfully",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const handleEditTeacher = (teacher: any) => {
    setEditingTeacher(teacher);
    editTeacherForm.reset({
      name: teacher.name,
      email: teacher.email,
    });
    setEditDialogOpen(true);
  };

  return (
    <Card className="card-elevated">
      <CardHeader className="bg-gradient-to-r from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 rounded-t-lg">
        <div className="flex justify-between items-start">
          <div>
            <CardTitle className="text-xl flex items-center gap-2">
              <div className="p-2 bg-gradient-to-r from-green-500 to-emerald-500 rounded-lg">
                <Users className="h-5 w-5 text-white" />
              </div>
              <span>Teacher Management</span>
            </CardTitle>
            <CardDescription>
              Manage teachers for your school
            </CardDescription>
          </div>
          <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="h-4 w-4 mr-2" />
                Add Teacher
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New Teacher</DialogTitle>
              </DialogHeader>
              <Form {...createTeacherForm}>
                <form onSubmit={createTeacherForm.handleSubmit((data) => createTeacherMutation.mutate(data))} className="space-y-4">
                  <FormField
                    control={createTeacherForm.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Full Name</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Jane Smith" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={createTeacherForm.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input {...field} type="email" placeholder="teacher@school.edu" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  {/* School selector - only show if county super admin */}
                  {adminInfo?.isCountySuperAdmin && (
                    <FormField
                      control={createTeacherForm.control}
                      name="schoolId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>School *</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger>
                                <SelectValue placeholder="Select a school" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {schools?.filter((s: any) => s.isActive).map((school: any) => (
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
                  )}

                  <DialogFooter>
                    <Button type="submit" disabled={createTeacherMutation.isPending}>
                      {createTeacherMutation.isPending ? "Creating..." : "Create Teacher"}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent className="pt-6">
        {isLoading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading teachers...</div>
          </div>
        ) : !teachers || teachers.length === 0 ? (
          <div className="text-center py-12">
            <Users className="h-16 w-16 mx-auto mb-4 text-gray-400" />
            <div className="text-xl font-medium text-gray-600 dark:text-gray-400 mb-2">No teachers found</div>
            <p className="text-gray-500">Add your first teacher to get started</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                {adminInfo?.isCountySuperAdmin && <TableHead>School</TableHead>}
                <TableHead>Role</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {teachers.map((teacher: any) => (
                <TableRow key={teacher.id}>
                  <TableCell className="font-medium">{teacher.name}</TableCell>
                  <TableCell>{teacher.email}</TableCell>
                  {adminInfo?.isCountySuperAdmin && (
                    <TableCell>
                      {teacher.schoolId ? (
                        schools?.find((s: any) => s.id === teacher.schoolId)?.name || 'Unknown School'
                      ) : (
                        <span className="text-gray-400">N/A</span>
                      )}
                    </TableCell>
                  )}
                  <TableCell>
                    <Badge variant="secondary">Teacher</Badge>
                  </TableCell>
                  <TableCell>{teacher.createdAt ? new Date(teacher.createdAt).toLocaleDateString() : 'N/A'}</TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEditTeacher(teacher)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="destructive"
                        size="sm"
                        onClick={() => {
                          if (confirm(`Are you sure you want to delete ${teacher.name}?`)) {
                            deleteTeacherMutation.mutate(teacher.id);
                          }
                        }}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>

      {/* Edit Teacher Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Teacher</DialogTitle>
          </DialogHeader>
          <Form {...editTeacherForm}>
            <form onSubmit={editTeacherForm.handleSubmit((data) => {
              if (editingTeacher) {
                updateTeacherMutation.mutate({ id: editingTeacher.id, data });
              }
            })} className="space-y-4">
              <FormField
                control={editTeacherForm.control}
                name="name"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Full Name</FormLabel>
                    <FormControl>
                      <Input {...field} placeholder="Jane Smith" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={editTeacherForm.control}
                name="email"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input {...field} type="email" placeholder="teacher@school.edu" />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <Button type="submit" disabled={updateTeacherMutation.isPending}>
                  {updateTeacherMutation.isPending ? "Updating..." : "Update Teacher"}
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function SchoolManagement() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<any>(null);
  const { toast } = useToast();
  const [isCountySuperAdmin, setIsCountySuperAdmin] = useState(false);

  // Fetch current admin info to check if county super admin
  const { data: adminInfo } = useQuery({
    queryKey: ['/api/admin/me'],
    queryFn: async () => {
      const response = await fetch('/api/admin/me', { credentials: 'include' });
      if (!response.ok) throw new Error('Failed to fetch admin info');
      return response.json();
    }
  });

  useEffect(() => {
    if (adminInfo?.isCountySuperAdmin) {
      setIsCountySuperAdmin(true);
    }
  }, [adminInfo]);

  // Fetch schools (county super admin only)
  const { data: schools, isLoading } = useQuery({
    queryKey: ['/api/schools'],
    queryFn: async () => {
      const response = await fetch('/api/schools', { credentials: 'include' });
      if (!response.ok) {
        if (response.status === 403) return null; // Not county super admin
        throw new Error('Failed to fetch schools');
      }
      return response.json();
    },
    enabled: isCountySuperAdmin,
  });

  const schoolFormSchema = z.object({
    name: z.string().min(1, "School name is required"),
    address: z.string().optional(),
    city: z.string().optional(),
    state: z.string().optional(),
    zipCode: z.string().optional(),
    phoneNumber: z.string().optional(),
    email: z.union([z.string().email("Invalid email format"), z.literal('')]).optional(),
    dismissalTime: z.string().optional(),
  });

  const form = useForm<z.infer<typeof schoolFormSchema>>({
    resolver: zodResolver(schoolFormSchema),
    defaultValues: {
      name: "",
      address: "",
      city: "",
      state: "",
      zipCode: "",
      phoneNumber: "",
      email: "",
      dismissalTime: "",
    },
  });

  const createMutation = useMutation({
    mutationFn: async (data: z.infer<typeof schoolFormSchema>) => {
      const response = await fetch('/api/schools', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create school');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/schools'] });
      toast({ title: "School created successfully" });
      setDialogOpen(false);
      form.reset();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string, data: z.infer<typeof schoolFormSchema> }) => {
      const response = await fetch(`/api/schools/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(data),
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update school');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/schools'] });
      toast({ title: "School updated successfully" });
      setDialogOpen(false);
      setEditingSchool(null);
      form.reset();
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const deleteMutation = useMutation({
    mutationFn: async (schoolId: string) => {
      const response = await fetch(`/api/schools/${schoolId}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete school');
      }
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/schools'] });
      toast({ title: "School deactivated successfully" });
    },
    onError: (error: Error) => {
      toast({
        title: "Error",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const onSubmit = (data: z.infer<typeof schoolFormSchema>) => {
    if (editingSchool) {
      updateMutation.mutate({ id: editingSchool.id, data });
    } else {
      createMutation.mutate(data);
    }
  };

  const handleEdit = (school: any) => {
    setEditingSchool(school);
    form.reset({
      name: school.name,
      address: school.address || "",
      city: school.city || "",
      state: school.state || "",
      zipCode: school.zipCode || "",
      phoneNumber: school.phoneNumber || "",
      email: school.email || "",
      dismissalTime: school.dismissalTime || "",
    });
    setDialogOpen(true);
  };

  const handleCloseDialog = () => {
    setDialogOpen(false);
    setEditingSchool(null);
    form.reset();
  };

  const handleOpenDialog = () => {
    setEditingSchool(null);
    form.reset();
    setDialogOpen(true);
  };

  // Don't render if not county super admin
  if (!isCountySuperAdmin) {
    return null;
  }

  return (
    <Card className="card-elevated">
      <CardHeader className="bg-gradient-to-r from-emerald-50 to-teal-50 dark:from-emerald-900/20 dark:to-teal-900/20 rounded-t-lg">
        <div className="flex justify-between items-center">
          <div>
            <CardTitle className="text-xl flex items-center gap-2">
              <div className="p-2 bg-gradient-to-r from-emerald-500 to-teal-500 rounded-lg">
                <Building className="h-5 w-5 text-white" />
              </div>
              <span>School Management</span>
            </CardTitle>
            <CardDescription>Manage schools in your county</CardDescription>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button onClick={handleOpenDialog}>
                <Plus className="h-4 w-4 mr-2" />
                Add School
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>{editingSchool ? 'Edit School' : 'Create New School'}</DialogTitle>
              </DialogHeader>
              <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
                  <FormField
                    control={form.control}
                    name="name"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>School Name *</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="Lincoln Elementary School" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="address"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Address</FormLabel>
                        <FormControl>
                          <Input {...field} placeholder="123 Main St" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="city"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>City</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="Springfield" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="state"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>State</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="IL" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <FormField
                      control={form.control}
                      name="zipCode"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Zip Code</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="62701" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="phoneNumber"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Phone Number</FormLabel>
                          <FormControl>
                            <Input {...field} placeholder="(555) 123-4567" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <FormField
                    control={form.control}
                    name="email"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Email</FormLabel>
                        <FormControl>
                          <Input {...field} type="email" placeholder="contact@school.edu" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="dismissalTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Dismissal Time</FormLabel>
                        <FormControl>
                          <Input {...field} type="time" placeholder="15:00" />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <DialogFooter>
                    <Button type="button" variant="outline" onClick={handleCloseDialog}>
                      Cancel
                    </Button>
                    <Button
                      type="submit"
                      disabled={createMutation.isPending || updateMutation.isPending}
                    >
                      {createMutation.isPending || updateMutation.isPending ? "Saving..." : (editingSchool ? "Update School" : "Create School")}
                    </Button>
                  </DialogFooter>
                </form>
              </Form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent className="pt-6">
        {isLoading ? (
          <div className="text-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
            <div className="text-lg font-medium text-gray-600 dark:text-gray-400">Loading schools...</div>
          </div>
        ) : !schools || schools.length === 0 ? (
          <div className="text-center py-12">
            <Building className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">No schools found. Create your first school to get started.</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>City</TableHead>
                <TableHead>State</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {schools.map((school: any) => (
                <TableRow key={school.id}>
                  <TableCell className="font-medium">{school.name}</TableCell>
                  <TableCell>{school.city || 'N/A'}</TableCell>
                  <TableCell>{school.state || 'N/A'}</TableCell>
                  <TableCell>{school.phoneNumber || 'N/A'}</TableCell>
                  <TableCell>{school.email || 'N/A'}</TableCell>
                  <TableCell>
                    <Badge variant={school.isActive ? "default" : "secondary"}>
                      {school.isActive ? 'Active' : 'Inactive'}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleEdit(school)}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      {school.isActive && (
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => {
                            if (confirm(`Are you sure you want to deactivate ${school.name}?`)) {
                              deleteMutation.mutate(school.id);
                            }
                          }}
                        >
                          <Power className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}

export default AdminDashboard;