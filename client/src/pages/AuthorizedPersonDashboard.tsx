import { useEffect } from "react";
import { useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertCircle, LogOut, User, Calendar, Clock, Key } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

interface AuthorizedPickup {
  id: string;
  verificationCode: string;
  relationship: string;
  expiresAt: string | null;
  usedAt: string | null;
  isActive: boolean;
  child: {
    id: string;
    name: string;
    carNumber: string | null;
    grade: string | null;
  };
  parent: {
    id: string;
    name: string;
    email: string;
  };
}

export default function AuthorizedPersonDashboard() {
  const [, setLocation] = useLocation();
  const sessionId = localStorage.getItem("authorizedPersonSessionId");
  const personName = localStorage.getItem("authorizedPersonName");
  const personEmail = localStorage.getItem("authorizedPersonEmail");

  useEffect(() => {
    if (!sessionId) {
      setLocation("/authorized-person/login");
    }
  }, [sessionId, setLocation]);

  const { data: pickups, isLoading, error, refetch } = useQuery<AuthorizedPickup[]>({
    queryKey: ["authorized-person-children"],
    queryFn: async () => {
      const response = await fetch("/api/authorized-person/my-children", {
        headers: {
          "x-session-id": sessionId || "",
        },
      });

      if (!response.ok) {
        if (response.status === 401) {
          localStorage.removeItem("authorizedPersonSessionId");
          localStorage.removeItem("authorizedPersonName");
          localStorage.removeItem("authorizedPersonEmail");
          setLocation("/authorized-person/login");
          throw new Error("Session expired. Please login again.");
        }
        throw new Error("Failed to fetch authorized children");
      }

      return response.json();
    },
    enabled: !!sessionId,
    refetchInterval: 30000, // Refresh every 30 seconds
  });

  const logoutMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/authorized-person/logout", {
        method: "POST",
        headers: {
          "x-session-id": sessionId || "",
        },
      });

      if (!response.ok) {
        throw new Error("Logout failed");
      }

      return response.json();
    },
    onSuccess: () => {
      localStorage.removeItem("authorizedPersonSessionId");
      localStorage.removeItem("authorizedPersonName");
      localStorage.removeItem("authorizedPersonEmail");
      setLocation("/authorized-person/login");
    },
  });

  const getCodeStatus = (pickup: AuthorizedPickup) => {
    if (pickup.usedAt) {
      return { label: "Used", color: "bg-gray-500", canUse: false };
    }

    if (!pickup.isActive) {
      return { label: "Inactive", color: "bg-gray-500", canUse: false };
    }

    if (pickup.expiresAt) {
      const expiresDate = new Date(pickup.expiresAt);
      const now = new Date();

      if (expiresDate < now) {
        return { label: "Expired", color: "bg-red-500", canUse: false };
      }

      const daysLeft = Math.ceil((expiresDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

      if (daysLeft <= 1) {
        return { label: `Expires in ${daysLeft}d`, color: "bg-orange-500", canUse: true };
      }

      return { label: `Valid for ${daysLeft} days`, color: "bg-green-500", canUse: true };
    }

    return { label: "Valid", color: "bg-green-500", canUse: true };
  };

  if (!sessionId) {
    return null;
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-emerald-50 dark:from-gray-900 dark:to-gray-800 p-4">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Header */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-4">
            <div className="flex items-center gap-4">
              <div className="w-12 h-12 bg-gradient-to-br from-green-500 to-emerald-500 rounded-full flex items-center justify-center">
                <User className="w-6 h-6 text-white" />
              </div>
              <div>
                <CardTitle className="text-2xl">Authorized Person Dashboard</CardTitle>
                <CardDescription>
                  Welcome back, <strong>{personName}</strong>
                </CardDescription>
              </div>
            </div>
            <Button
              onClick={() => logoutMutation.mutate()}
              variant="outline"
              size="sm"
              disabled={logoutMutation.isPending}
            >
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </CardHeader>
        </Card>

        {/* Loading State */}
        {isLoading && (
          <Card>
            <CardContent className="py-8 text-center">
              <div className="text-muted-foreground">Loading your authorized children...</div>
            </CardContent>
          </Card>
        )}

        {/* Error State */}
        {error && (
          <Alert variant="destructive">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              {error.message}
            </AlertDescription>
          </Alert>
        )}

        {/* Empty State */}
        {!isLoading && !error && (!pickups || pickups.length === 0) && (
          <Card>
            <CardContent className="py-12 text-center space-y-4">
              <div className="mx-auto w-16 h-16 bg-green-100 dark:bg-green-900/20 rounded-full flex items-center justify-center">
                <User className="w-8 h-8 text-green-600 dark:text-green-400" />
              </div>
              <div>
                <h3 className="text-lg font-semibold mb-2">No Children Authorized Yet</h3>
                <p className="text-muted-foreground max-w-md mx-auto">
                  You haven't been authorized to pick up any children yet.
                  Please ask a parent to add you as an authorized person.
                </p>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Children List */}
        {pickups && pickups.length > 0 && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Children You Can Pick Up</h2>
              <Button
                onClick={() => refetch()}
                variant="outline"
                size="sm"
              >
                Refresh
              </Button>
            </div>

            {pickups.map((pickup) => {
              const status = getCodeStatus(pickup);

              return (
                <Card key={pickup.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div className="flex-1">
                        <CardTitle className="text-xl">{pickup.child.name}</CardTitle>
                        <CardDescription className="mt-1">
                          {pickup.child.grade && <span>Grade {pickup.child.grade} • </span>}
                          {pickup.child.carNumber && <span>Car #{pickup.child.carNumber} • </span>}
                          <span className="text-muted-foreground">{pickup.relationship}</span>
                        </CardDescription>
                      </div>
                      <Badge className={`${status.color} text-white`}>
                        {status.label}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Parent Info */}
                    <div className="flex items-center gap-2 text-sm text-muted-foreground">
                      <User className="w-4 h-4" />
                      <span>
                        Authorized by <strong>{pickup.parent.name}</strong> ({pickup.parent.email})
                      </span>
                    </div>

                    {/* Verification Code */}
                    {status.canUse && (
                      <div className="bg-gradient-to-br from-green-50 to-emerald-50 dark:from-green-900/20 dark:to-emerald-900/20 border-2 border-green-200 dark:border-green-800 rounded-lg p-6">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            <div className="w-10 h-10 bg-green-500 rounded-lg flex items-center justify-center">
                              <Key className="w-5 h-5 text-white" />
                            </div>
                            <div>
                              <p className="text-xs text-muted-foreground mb-1">
                                Your Verification Code
                              </p>
                              <p className="text-3xl font-bold text-green-600 dark:text-green-400 tracking-wider">
                                {pickup.verificationCode}
                              </p>
                            </div>
                          </div>
                          <Button
                            onClick={() => {
                              navigator.clipboard.writeText(pickup.verificationCode);
                            }}
                            variant="outline"
                            size="sm"
                          >
                            Copy
                          </Button>
                        </div>
                        <div className="mt-4 pt-4 border-t border-green-200 dark:border-green-800">
                          <p className="text-sm text-muted-foreground">
                            <strong>At pickup:</strong> Tell the teacher this code to verify your identity
                            and pick up {pickup.child.name}.
                          </p>
                        </div>
                      </div>
                    )}

                    {/* Code Already Used */}
                    {pickup.usedAt && (
                      <Alert>
                        <AlertDescription>
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4" />
                            <span>
                              This code was used on{" "}
                              {new Date(pickup.usedAt).toLocaleDateString()}{" "}
                              at {new Date(pickup.usedAt).toLocaleTimeString()}
                            </span>
                          </div>
                        </AlertDescription>
                      </Alert>
                    )}

                    {/* Expiration Info */}
                    {pickup.expiresAt && !pickup.usedAt && (
                      <div className="flex items-center gap-2 text-sm text-muted-foreground">
                        <Calendar className="w-4 h-4" />
                        <span>
                          {new Date(pickup.expiresAt) > new Date()
                            ? `Valid until ${new Date(pickup.expiresAt).toLocaleDateString()}`
                            : `Expired on ${new Date(pickup.expiresAt).toLocaleDateString()}`}
                        </span>
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
