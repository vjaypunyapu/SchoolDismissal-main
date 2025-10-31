import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Shield, Download, Trash2, Edit, FileText, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Link } from "wouter";
import type { DataSubjectRequest } from "@shared/schema";

export default function DataRights() {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [requestType, setRequestType] = useState<string>("access");
  const [requestDetails, setRequestDetails] = useState("");
  const { toast } = useToast();

  // Get parent from localStorage (same key used throughout the app)
  const currentParent = JSON.parse(localStorage.getItem("currentParent") || "{}");
  const parentId = currentParent.id;
  
  // Redirect if not logged in
  if (!parentId) {
    window.location.href = "/";
    return null;
  }

  const { data: requests, isLoading } = useQuery<DataSubjectRequest[]>({
    queryKey: ["/api/data-subject-requests", parentId],
    enabled: !!parentId,
  });

  const submitRequestMutation = useMutation({
    mutationFn: async (data: { requestType: string; requestDetails: string }) => {
      return await apiRequest("/api/data-subject-requests", {
        method: "POST",
        body: JSON.stringify({
          requesterId: parentId,
          requestType: data.requestType,
          requestDetails: data.requestDetails,
        }),
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/data-subject-requests", parentId] });
      toast({ title: "Request submitted successfully" });
      setDialogOpen(false);
      setRequestDetails("");
    },
    onError: (error: Error) => {
      toast({ title: "Error submitting request", description: error.message, variant: "destructive" });
    },
  });

  const exportDataMutation = useMutation({
    mutationFn: async () => {
      const response = await fetch(`/api/data-export/${parentId}`, {
        method: "GET",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
      });
      if (!response.ok) throw new Error("Export failed");
      return response.json();
    },
    onSuccess: (data) => {
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `my-data-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast({ title: "Data exported successfully" });
    },
    onError: (error: Error) => {
      toast({ title: "Export failed", description: error.message, variant: "destructive" });
    },
  });

  const handleSubmitRequest = () => {
    if (!requestDetails.trim()) {
      toast({ title: "Please provide details for your request", variant: "destructive" });
      return;
    }
    submitRequestMutation.mutate({ requestType, requestDetails });
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "completed": return "text-green-600";
      case "in_progress": return "text-blue-600";
      case "rejected": return "text-red-600";
      default: return "text-yellow-600";
    }
  };

  const getStatusLabel = (status: string) => {
    switch (status) {
      case "completed": return "Completed";
      case "in_progress": return "In Progress";
      case "rejected": return "Rejected";
      default: return "Pending";
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-cyan-50 dark:from-gray-900 dark:to-gray-800 p-8">
      <div className="max-w-6xl mx-auto">
        <Link href={`/parent/${parentId}`}>
          <Button variant="ghost" className="mb-4" data-testid="button-back-dashboard">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Dashboard
          </Button>
        </Link>
        
        <div className="flex items-center gap-3 mb-8">
          <Shield className="h-10 w-10 text-blue-600" />
          <div>
            <h1 className="text-3xl font-bold text-gray-900 dark:text-white">Your Data Rights</h1>
            <p className="text-gray-600 dark:text-gray-400">Manage your privacy and data protection rights (GDPR/FERPA/COPPA)</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
          <Card data-testid="card-quick-actions">
            <CardHeader>
              <CardTitle>Quick Actions</CardTitle>
              <CardDescription>Exercise your data protection rights</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Button
                onClick={() => exportDataMutation.mutate()}
                disabled={exportDataMutation.isPending}
                className="w-full"
                data-testid="button-export-data"
              >
                <Download className="h-4 w-4 mr-2" />
                {exportDataMutation.isPending ? "Exporting..." : "Export My Data (GDPR)"}
              </Button>
              <Button
                onClick={() => { setRequestType("access"); setDialogOpen(true); }}
                variant="outline"
                className="w-full"
                data-testid="button-request-access"
              >
                <FileText className="h-4 w-4 mr-2" />
                Request Data Access
              </Button>
              <Button
                onClick={() => { setRequestType("rectification"); setDialogOpen(true); }}
                variant="outline"
                className="w-full"
                data-testid="button-request-correction"
              >
                <Edit className="h-4 w-4 mr-2" />
                Request Data Correction
              </Button>
              <Button
                onClick={() => { setRequestType("erasure"); setDialogOpen(true); }}
                variant="outline"
                className="w-full"
                data-testid="button-request-deletion"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Request Data Deletion
              </Button>
            </CardContent>
          </Card>

          <Card data-testid="card-your-rights">
            <CardHeader>
              <CardTitle>Your Rights Explained</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div>
                <h4 className="font-semibold">Right to Access (GDPR Art. 15)</h4>
                <p className="text-gray-600 dark:text-gray-400">Request a copy of all your personal data we hold</p>
              </div>
              <div>
                <h4 className="font-semibold">Right to Rectification (GDPR Art. 16)</h4>
                <p className="text-gray-600 dark:text-gray-400">Correct inaccurate or incomplete information</p>
              </div>
              <div>
                <h4 className="font-semibold">Right to Erasure (GDPR Art. 17)</h4>
                <p className="text-gray-600 dark:text-gray-400">Request deletion of your data (subject to legal requirements)</p>
              </div>
              <div>
                <h4 className="font-semibold">Right to Portability (GDPR Art. 20)</h4>
                <p className="text-gray-600 dark:text-gray-400">Receive your data in a machine-readable format</p>
              </div>
              <div>
                <h4 className="font-semibold">FERPA Rights</h4>
                <p className="text-gray-600 dark:text-gray-400">Access and request amendments to student education records</p>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card data-testid="card-request-history">
          <CardHeader>
            <CardTitle>Request History</CardTitle>
            <CardDescription>Track your data subject requests</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-gray-600 dark:text-gray-400">Loading requests...</p>
            ) : requests && requests.length > 0 ? (
              <div className="space-y-4">
                {requests.map((request) => (
                  <div key={request.id} className="border rounded-lg p-4" data-testid={`request-${request.id}`}>
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <h4 className="font-semibold capitalize">{request.requestType.replace('_', ' ')}</h4>
                        <p className="text-sm text-gray-600 dark:text-gray-400">{request.requestDetails}</p>
                      </div>
                      <span className={`text-sm font-medium ${getStatusColor(request.status)}`} data-testid={`status-${request.id}`}>
                        {getStatusLabel(request.status)}
                      </span>
                    </div>
                    <div className="text-xs text-gray-500">
                      Requested: {new Date(request.requestedAt).toLocaleDateString()}
                      {request.completedAt && ` • Completed: ${new Date(request.completedAt).toLocaleDateString()}`}
                    </div>
                    {request.responseDetails && (
                      <div className="mt-2 text-sm bg-gray-50 dark:bg-gray-700 p-2 rounded">
                        <strong>Response:</strong> {request.responseDetails}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-gray-600 dark:text-gray-400">No requests yet. Use the quick actions above to exercise your rights.</p>
            )}
          </CardContent>
        </Card>

        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
          <DialogContent data-testid="dialog-request">
            <DialogHeader>
              <DialogTitle>Submit Data Subject Request</DialogTitle>
              <DialogDescription>
                Please provide details about your request. We will process it within 30 days as required by GDPR.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label>Request Type</Label>
                <RadioGroup value={requestType} onValueChange={setRequestType} data-testid="radio-request-type">
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="access" id="access" data-testid="radio-access" />
                    <Label htmlFor="access">Data Access</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="rectification" id="rectification" data-testid="radio-rectification" />
                    <Label htmlFor="rectification">Data Correction</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="erasure" id="erasure" data-testid="radio-erasure" />
                    <Label htmlFor="erasure">Data Deletion</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="portability" id="portability" data-testid="radio-portability" />
                    <Label htmlFor="portability">Data Portability</Label>
                  </div>
                  <div className="flex items-center space-x-2">
                    <RadioGroupItem value="restriction" id="restriction" data-testid="radio-restriction" />
                    <Label htmlFor="restriction">Restrict Processing</Label>
                  </div>
                </RadioGroup>
              </div>
              <div>
                <Label htmlFor="details">Request Details</Label>
                <Textarea
                  id="details"
                  value={requestDetails}
                  onChange={(e) => setRequestDetails(e.target.value)}
                  placeholder="Please describe your request in detail..."
                  rows={4}
                  data-testid="textarea-request-details"
                />
              </div>
              <Button
                onClick={handleSubmitRequest}
                disabled={submitRequestMutation.isPending}
                className="w-full"
                data-testid="button-submit-request"
              >
                {submitRequestMutation.isPending ? "Submitting..." : "Submit Request"}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </div>
  );
}
