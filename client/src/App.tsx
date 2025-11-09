import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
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
import PrivacyPolicy from "@/pages/privacy-policy";
import DataRights from "@/pages/data-rights";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={ParentLogin} />
      <Route path="/home" component={Home} />
      <Route path="/parent/:parentId" component={ParentDashboard} />
      <Route path="/teacher-login" component={TeacherLogin} />
      <Route path="/teacher/:teacherId" component={TeacherDashboard} />
      <Route path="/authorized-pickup" component={AuthorizedPickupPage} />
      <Route path="/admin-login" component={AdminLogin} />
      <Route path="/admin-dashboard" component={AdminDashboard} />
      <Route path="/admin/:adminId" component={AdminDashboard} />

      {/* Account activation and password reset routes */}
      <Route path="/activate/:userType/:token" component={ActivateAccount} />
      <Route path="/request-password-reset" component={RequestPasswordReset} />
      <Route path="/reset-password/:userType/:token" component={ResetPassword} />

      {/* Registration routes */}
      <Route path="/parent-register" component={ParentRegister} />
      <Route path="/authorized-pickup-register" component={AuthorizedPickupRegister} />

      {/* School-specific routes */}
      <Route path="/school/:slug" component={ParentLogin} />
      <Route path="/school/:slug/teacher-login" component={TeacherLogin} />
      <Route path="/school/:slug/admin-login" component={AdminLogin} />
      <Route path="/school/:slug/parent/:parentId" component={ParentDashboard} />
      <Route path="/school/:slug/teacher/:teacherId" component={TeacherDashboard} />
      <Route path="/school/:slug/admin/:adminId" component={AdminDashboard} />

      <Route path="/privacy-policy" component={PrivacyPolicy} />
      <Route path="/data-rights" component={DataRights} />
      {/* Fallback to 404 */}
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
