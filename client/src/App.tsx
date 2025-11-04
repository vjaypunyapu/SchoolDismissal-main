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
