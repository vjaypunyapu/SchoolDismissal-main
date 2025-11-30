import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useSubdomainContext } from "@/hooks/useSubdomainContext";
import Home from "@/pages/home";
import ParentLogin from "@/pages/parent-login";
import ParentDashboard from "@/pages/parent-dashboard";
import TeacherLogin from "@/pages/teacher-login";
import TeacherDashboard from "@/pages/teacher-dashboard";
import AuthorizedPickupPage from "@/pages/authorized-pickup";
import AdminLogin from "@/pages/admin-login";
import AdminDashboard from "@/pages/admin-dashboard";
import ActivateAccount from "@/pages/activate-account";
import RequestPasswordReset from "@/pages/request-password-reset";
import ResetPassword from "@/pages/reset-password";
import ParentRegister from "@/pages/parent-register";
import AuthorizedPickupRegister from "@/pages/authorized-pickup-register";
import AuthorizedPersonRegister from "@/pages/AuthorizedPersonRegister";
import AuthorizedPersonLogin from "@/pages/AuthorizedPersonLogin";
import AuthorizedPersonDashboard from "@/pages/AuthorizedPersonDashboard";
import AuthorizedPersonActivate from "@/pages/AuthorizedPersonActivate";
import PrivacyPolicy from "@/pages/privacy-policy";
import DataRights from "@/pages/data-rights";
import NotFound from "@/pages/not-found";

/**
 * Router component with subdomain-aware routing
 *
 * Architecture:
 * - dismissify.com (main) → Landing page
 * - app.dismissify.com (admin) → County admin portal
 * - school-slug.dismissify.com (school) → School-specific parent/teacher access
 */
function Router() {
  const { context } = useSubdomainContext();

  // Main domain: dismissify.com
  if (context === "main") {
    return (
      <Switch>
        <Route path="/" component={Home} />
        <Route path="/privacy-policy" component={PrivacyPolicy} />
        <Route path="/data-rights" component={DataRights} />
        <Route component={NotFound} />
      </Switch>
    );
  }

  // Admin portal: app.dismissify.com or admin.dismissify.com
  if (context === "admin") {
    return (
      <Switch>
        <Route path="/" component={AdminLogin} />
        <Route path="/admin-dashboard" component={AdminDashboard} />
        <Route path="/admin/:adminId" component={AdminDashboard} />

        {/* Account activation and password reset for admins */}
        <Route path="/activate/:userType/:token" component={ActivateAccount} />
        <Route path="/request-password-reset" component={RequestPasswordReset} />
        <Route path="/reset-password/:userType/:token" component={ResetPassword} />

        <Route path="/privacy-policy" component={PrivacyPolicy} />
        <Route path="/data-rights" component={DataRights} />
        <Route component={NotFound} />
      </Switch>
    );
  }

  // School subdomain: school-slug.dismissify.com
  // This is for parents, teachers, and school admins
  return (
    <Switch>
      {/* Parent routes */}
      <Route path="/" component={ParentLogin} />
      <Route path="/parent/:parentId" component={ParentDashboard} />
      <Route path="/parent-register" component={ParentRegister} />

      {/* Teacher routes */}
      <Route path="/teacher-login" component={TeacherLogin} />
      <Route path="/teacher/:teacherId" component={TeacherDashboard} />

      {/* Authorized pickup routes (legacy) */}
      <Route path="/authorized-pickup" component={AuthorizedPickupPage} />
      <Route path="/authorized-pickup-register" component={AuthorizedPickupRegister} />

      {/* Authorized person routes (new system) */}
      <Route path="/authorized-person/register" component={AuthorizedPersonRegister} />
      <Route path="/authorized-person/login" component={AuthorizedPersonLogin} />
      <Route path="/authorized-person/dashboard" component={AuthorizedPersonDashboard} />

      {/* School admin routes */}
      <Route path="/admin-login" component={AdminLogin} />
      <Route path="/admin/:adminId" component={AdminDashboard} />

      {/* Account activation and password reset */}
      <Route path="/activate/:userType/:token" component={ActivateAccount} />
      <Route path="/activate/authorized-person/:token" component={AuthorizedPersonActivate} />
      <Route path="/request-password-reset" component={RequestPasswordReset} />
      <Route path="/reset-password/:userType/:token" component={ResetPassword} />

      <Route path="/privacy-policy" component={PrivacyPolicy} />
      <Route path="/data-rights" component={DataRights} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <Toaster />
        <Router />
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
