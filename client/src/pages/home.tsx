import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useLocation } from "wouter";
import { UserIcon, GraduationCapIcon } from "lucide-react";

export default function Home() {
  const [, setLocation] = useLocation();

  return (
    <div className="min-h-screen bg-background flex items-center justify-center p-4">
      <div className="max-w-4xl mx-auto text-center">
        <div className="mb-8">
          <h1 className="text-4xl font-bold mb-4">School Dismissal System</h1>
          <p className="text-lg text-muted-foreground">
            A simple and efficient way to manage student pickup and dismissal
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 max-w-2xl mx-auto">
          <Card className="cursor-pointer hover:shadow-lg transition-shadow">
            <CardHeader className="text-center">
              <UserIcon className="w-12 h-12 mx-auto mb-4 text-primary" />
              <CardTitle>Parent Portal</CardTitle>
              <CardDescription>
                Register your children and check in when you arrive for pickup
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button 
                className="w-full" 
                onClick={() => setLocation("/")}
                data-testid="button-parent-login"
              >
                Parent Login
              </Button>
            </CardContent>
          </Card>

          <Card className="cursor-pointer hover:shadow-lg transition-shadow">
            <CardHeader className="text-center">
              <GraduationCapIcon className="w-12 h-12 mx-auto mb-4 text-primary" />
              <CardTitle>Teacher Dashboard</CardTitle>
              <CardDescription>
                Monitor checked-in students and manage dismissal process
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button 
                className="w-full" 
                onClick={() => setLocation("/teacher-login")}
                data-testid="button-teacher-login"
              >
                Teacher Login
              </Button>
            </CardContent>
          </Card>
        </div>

        <div className="mt-12 text-sm text-muted-foreground">
          <p>Real-time updates • Secure login • Easy to use</p>
        </div>
      </div>
    </div>
  );
}