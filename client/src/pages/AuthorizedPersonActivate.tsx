import { useEffect, useState } from "react";
import { useRoute, useLocation } from "wouter";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CheckCircle2, XCircle, Loader2 } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";

export default function AuthorizedPersonActivate() {
  const [, params] = useRoute("/activate/authorized-person/:token");
  const [, setLocation] = useLocation();
  const [activated, setActivated] = useState(false);
  const token = params?.token;

  const activateMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch("/api/authorized-person/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Activation failed");
      }

      return response.json();
    },
    onSuccess: () => {
      setActivated(true);
    },
  });

  useEffect(() => {
    if (token) {
      activateMutation.mutate();
    }
  }, [token]);

  return (
    <div className="min-h-screen bg-gradient-to-br from-green-50 to-emerald-50 dark:from-gray-900 dark:to-gray-800 flex items-center justify-center p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="text-center">
          {activateMutation.isPending && (
            <>
              <div className="mx-auto w-16 h-16 bg-blue-100 dark:bg-blue-900/20 rounded-full flex items-center justify-center mb-4">
                <Loader2 className="w-8 h-8 text-blue-600 dark:text-blue-400 animate-spin" />
              </div>
              <CardTitle className="text-2xl">Activating Your Account...</CardTitle>
              <CardDescription>
                Please wait while we activate your authorized person account
              </CardDescription>
            </>
          )}

          {activated && (
            <>
              <div className="mx-auto w-16 h-16 bg-green-100 dark:bg-green-900/20 rounded-full flex items-center justify-center mb-4">
                <CheckCircle2 className="w-8 h-8 text-green-600 dark:text-green-400" />
              </div>
              <CardTitle className="text-2xl">Account Activated!</CardTitle>
              <CardDescription>
                Your account has been successfully activated
              </CardDescription>
            </>
          )}

          {activateMutation.error && (
            <>
              <div className="mx-auto w-16 h-16 bg-red-100 dark:bg-red-900/20 rounded-full flex items-center justify-center mb-4">
                <XCircle className="w-8 h-8 text-red-600 dark:text-red-400" />
              </div>
              <CardTitle className="text-2xl">Activation Failed</CardTitle>
              <CardDescription>
                There was a problem activating your account
              </CardDescription>
            </>
          )}
        </CardHeader>

        <CardContent className="space-y-4">
          {activateMutation.error && (
            <Alert variant="destructive">
              <AlertDescription>
                {activateMutation.error.message}
              </AlertDescription>
            </Alert>
          )}

          {activated && (
            <Alert>
              <AlertDescription>
                You can now log in with your email and password to view your authorized children
                and verification codes.
              </AlertDescription>
            </Alert>
          )}

          {(activated || activateMutation.error) && (
            <Button
              onClick={() => setLocation("/authorized-person/login")}
              className="w-full bg-gradient-to-r from-green-500 to-emerald-500 hover:from-green-600 hover:to-emerald-600"
            >
              Go to Login
            </Button>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
