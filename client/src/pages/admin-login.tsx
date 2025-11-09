import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { Shield, Mail, KeyRound, BarChart3, Lock, Settings, Eye, EyeOff } from "lucide-react";

const adminLoginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required")
});

type AdminLoginForm = z.infer<typeof adminLoginSchema>;

function AdminLogin() {
  const [, navigate] = useLocation();
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<AdminLoginForm>({
    resolver: zodResolver(adminLoginSchema),
    defaultValues: {
      email: "",
      password: ""
    }
  });

  const loginMutation = useMutation({
    mutationFn: async (data: AdminLoginForm) => {
      const response = await fetch("/api/admin/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        credentials: "include", // Include cookies
        body: JSON.stringify(data)
      });
      
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Login failed");
      }
      
      return response.json();
    },
    onSuccess: (admin) => {
      // Store admin info in localStorage (not sessionId - that's in httpOnly cookie)
      localStorage.setItem('adminName', admin.name);
      localStorage.setItem('adminId', admin.id);
      toast({
        title: "Login successful",
        description: `Welcome, ${admin.name}!`
      });
      navigate(`/admin/${admin.id}`);
    },
    onError: (error: any) => {
      let errorMessage = "Invalid credentials";
      if (error.message?.includes("Admin login disabled")) {
        errorMessage =
          "Admin login is not yet configured. Ask your technical team to set the ADMIN_EMAILS environment variable or configure admin access.";
      } else if (error.message?.includes("Access denied")) {
        errorMessage = "Access denied: Your email is not authorized for admin access. Please contact your school administrator.";
      } else if (error.message) {
        errorMessage = error.message;
      }
      
      toast({
        title: "Admin login failed",
        description: errorMessage,
        variant: "destructive"
      });
    }
  });

  const onSubmit = (data: AdminLoginForm) => {
    setIsLoading(true);
    loginMutation.mutate(data, {
      onSettled: () => setIsLoading(false)
    });
  };

  return (
    <div className="min-h-screen bg-gradient-bg">
      {/* Admin Hero Section - Security Theme */}
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: 'linear-gradient(135deg, hsl(222 84% 4.9%) 0%, hsl(217 32% 17%) 50%, hsl(208 100% 47%) 100%)' }}>
        {/* Background Pattern Overlay */}
        <div className="absolute inset-0 bg-black/20"></div>
        
        <div className="relative z-10 w-full max-w-6xl mx-auto grid lg:grid-cols-2 gap-8 items-center">
          {/* Left Side - Admin Welcome Content */}
          <div className="text-white space-y-6 fade-in lg:pr-8">
            <div className="inline-flex items-center gap-3 bg-white/20 backdrop-blur-sm rounded-full px-6 py-3">
              <Shield className="h-6 w-6" />
              <span className="font-medium">Administrator Portal</span>
            </div>
            
            <h1 className="text-4xl lg:text-6xl font-bold leading-tight">
              School Analytics
              <br />
              <span className="text-blue-400">Dashboard</span>
            </h1>
            
            <p className="text-xl lg:text-2xl text-white/90 max-w-lg">
              Access comprehensive dismissal analytics, monitor system performance, and manage school operations.
            </p>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 text-center">
                <BarChart3 className="h-8 w-8 mx-auto mb-2 text-blue-400" />
                <p className="font-medium">Analytics</p>
              </div>
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 text-center">
                <Lock className="h-8 w-8 mx-auto mb-2 text-blue-400" />
                <p className="font-medium">Security</p>
              </div>
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 text-center">
                <Settings className="h-8 w-8 mx-auto mb-2 text-blue-400" />
                <p className="font-medium">Management</p>
              </div>
            </div>
            
            <div className="bg-yellow-500/20 backdrop-blur-sm rounded-lg p-4 border border-yellow-500/30">
              <p className="text-sm text-yellow-200">
                <strong>Security Notice:</strong> Administrator access requires email authorization. Only approved school administrators can access this portal.
              </p>
            </div>
          </div>
          
          {/* Right Side - Login Form */}
          <div className="slide-up">
            <Card className="card-elevated border-0 shadow-2xl">
              <CardHeader className="text-center pb-6">
                <div className="mx-auto w-16 h-16 bg-gradient-to-r from-slate-700 to-slate-900 rounded-full flex items-center justify-center mb-4">
                  <Shield className="h-8 w-8 text-blue-400" />
                </div>
                <CardTitle className="text-3xl font-bold text-slate-800 dark:text-slate-200">
                  Admin Access
                </CardTitle>
                <p className="text-lg text-muted-foreground">
                  Secure administrator authentication
                </p>
              </CardHeader>
              
              <CardContent className="space-y-6">
                <Form {...form}>
                  <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
                    <FormField
                      control={form.control}
                      name="email"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-base font-medium flex items-center gap-2">
                            <Mail className="h-4 w-4" />
                            Administrator Email
                          </FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              type="email"
                              placeholder="admin@school.edu"
                              className="h-12 text-base border-2 border-border/50 focus:border-primary"
                              data-testid="input-admin-email"
                              disabled={isLoading}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <FormField
                      control={form.control}
                      name="password"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-base font-medium flex items-center gap-2">
                            <KeyRound className="h-4 w-4" />
                            Password
                          </FormLabel>
                          <FormControl>
                            <div className="relative">
                              <Input
                                {...field}
                                type={showPassword ? "text" : "password"}
                                placeholder="Enter your password"
                                className="h-12 text-base border-2 border-border/50 focus:border-primary pr-12"
                                data-testid="input-admin-password"
                                disabled={isLoading}
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                                onClick={() => setShowPassword(!showPassword)}
                                disabled={isLoading}
                              >
                                {showPassword ? (
                                  <EyeOff className="h-4 w-4 text-muted-foreground" />
                                ) : (
                                  <Eye className="h-4 w-4 text-muted-foreground" />
                                )}
                              </Button>
                            </div>
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    
                    <div className="flex items-center justify-end">
                      <Button
                        type="button"
                        variant="link"
                        className="text-sm px-0 h-auto"
                        onClick={() => navigate("/request-password-reset")}
                      >
                        Forgot password?
                      </Button>
                    </div>

                    <Button
                      type="submit"
                      className="w-full h-12 text-base font-semibold bg-gradient-to-r from-slate-700 to-slate-900 hover:from-slate-600 hover:to-slate-800 transition-all"
                      disabled={isLoading}
                      data-testid="button-admin-login"
                    >
                      {isLoading ? (
                        <>
                          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                          Authenticating...
                        </>
                      ) : (
                        <>
                          <Shield className="h-4 w-4 mr-2" />
                          Access Admin Dashboard
                        </>
                      )}
                    </Button>
                  </form>
                </Form>
                
                <div className="pt-4 border-t border-border/30">
                  <p className="text-center text-sm text-muted-foreground mb-4">
                    Not an administrator?
                  </p>
                  
                  <Button
                    variant="ghost"
                    className="w-full justify-center gap-2 h-11 hover:bg-primary/10 hover:text-primary transition-colors"
                    onClick={() => navigate("/")}
                    data-testid="link-parent-login"
                  >
                    ← Return to Main Portal
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}

export default AdminLogin;