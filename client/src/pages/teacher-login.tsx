import { useState } from "react";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { GraduationCap, Mail, KeyRound, BookOpen, Users, Apple, Eye, EyeOff } from "lucide-react";

const loginSchema = z.object({
  email: z.string().email("Please enter a valid email address"),
  password: z.string().min(1, "Password is required"),
});

type LoginForm = z.infer<typeof loginSchema>;

export default function TeacherLogin() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const [showPassword, setShowPassword] = useState(false);

  const form = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const loginMutation = useMutation({
    mutationFn: async (data: LoginForm) => {
      return await apiRequest("/api/teachers/login", {
        method: "POST",
        body: JSON.stringify(data),
      });
    },
    onSuccess: (teacher) => {
      // Store teacher info and session in localStorage
      localStorage.setItem("currentTeacher", JSON.stringify(teacher));
      localStorage.setItem("teacherSessionId", teacher.sessionId);
      toast({
        title: "Login successful",
        description: `Welcome, ${teacher.name}!`,
      });
      setLocation(`/teacher/${teacher.id}`);
    },
    onError: (error) => {
      toast({
        title: "Login failed",
        description: error instanceof Error ? error.message : "An error occurred",
        variant: "destructive",
      });
    },
  });

  const onSubmit = (data: LoginForm) => {
    loginMutation.mutate(data);
  };

  return (
    <div className="min-h-screen bg-gradient-bg">
      {/* Hero Section with Teacher Theme */}
      <div className="min-h-screen flex items-center justify-center p-4" style={{ background: 'linear-gradient(135deg, hsl(25 95% 53%) 0%, hsl(142 71% 45%) 50%, hsl(208 100% 47%) 100%)' }}>
        {/* Background Pattern Overlay */}
        <div className="absolute inset-0 bg-black/10"></div>
        
        <div className="relative z-10 w-full max-w-6xl mx-auto grid lg:grid-cols-2 gap-8 items-center">
          {/* Left Side - Welcome Content */}
          <div className="text-white space-y-6 fade-in lg:pr-8">
            <div className="inline-flex items-center gap-3 bg-white/20 backdrop-blur-sm rounded-full px-6 py-3">
              <GraduationCap className="h-6 w-6" />
              <span className="font-medium">Teacher Dashboard</span>
            </div>
            
            <h1 className="text-4xl lg:text-6xl font-bold leading-tight">
              Manage Student
              <br />
              <span className="text-amber-300">Dismissals</span>
            </h1>
            
            <p className="text-xl lg:text-2xl text-white/90 max-w-lg">
              Streamline your classroom dismissal process and communicate seamlessly with parents.
            </p>
            
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-4">
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 text-center">
                <BookOpen className="h-8 w-8 mx-auto mb-2 text-amber-300" />
                <p className="font-medium">Easy Management</p>
              </div>
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 text-center">
                <Users className="h-8 w-8 mx-auto mb-2 text-amber-300" />
                <p className="font-medium">Parent Communication</p>
              </div>
              <div className="bg-white/10 backdrop-blur-sm rounded-xl p-4 text-center">
                <Apple className="h-8 w-8 mx-auto mb-2 text-amber-300" />
                <p className="font-medium">Student Safety</p>
              </div>
            </div>
          </div>
          
          {/* Right Side - Login Form */}
          <div className="slide-up">
            <Card className="card-elevated border-0 shadow-2xl">
              <CardHeader className="text-center pb-6">
                <div className="mx-auto w-16 h-16 bg-gradient-secondary rounded-full flex items-center justify-center mb-4">
                  <GraduationCap className="h-8 w-8 text-white" />
                </div>
                <CardTitle className="text-3xl font-bold bg-gradient-secondary bg-clip-text text-transparent">
                  Teacher Portal
                </CardTitle>
                <CardDescription className="text-lg">
                  Access your dismissal management dashboard
                </CardDescription>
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
                            School Email Address
                          </FormLabel>
                          <FormControl>
                            <Input
                              {...field}
                              type="email"
                              placeholder="teacher@school.edu"
                              className="h-12 text-base border-2 border-border/50 focus:border-primary"
                              data-testid="input-email"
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
                                data-testid="input-password"
                              />
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="absolute right-0 top-0 h-full px-3 hover:bg-transparent"
                                onClick={() => setShowPassword(!showPassword)}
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
                        onClick={() => setLocation("/request-password-reset")}
                      >
                        Forgot password?
                      </Button>
                    </div>

                    <Button
                      type="submit"
                      className="w-full h-12 text-base font-semibold bg-gradient-secondary hover:scale-105 transition-transform"
                      disabled={loginMutation.isPending}
                      data-testid="button-login"
                    >
                      {loginMutation.isPending ? (
                        <>
                          <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white mr-2"></div>
                          Logging in...
                        </>
                      ) : (
                        "Access Teacher Dashboard"
                      )}
                    </Button>
                  </form>
                </Form>
                
                <div className="pt-4 border-t border-border/30">
                  <p className="text-center text-sm text-muted-foreground mb-4">
                    Not a teacher?
                  </p>
                  
                  <Button
                    variant="ghost"
                    className="w-full justify-center gap-2 h-11 hover:bg-primary/10 hover:text-primary transition-colors"
                    onClick={() => setLocation("/")}
                    data-testid="link-parent"
                  >
                    <Users className="h-4 w-4" />
                    Go to Parent Portal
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