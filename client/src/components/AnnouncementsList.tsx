import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Megaphone, AlertCircle, Info } from "lucide-react";
import { format } from "date-fns";
import type { Announcement } from "@shared/schema";

export function AnnouncementsList() {
  const { data: announcements, isLoading } = useQuery<Announcement[]>({
    queryKey: ["/api/announcements/active"],
  });

  const getPriorityIcon = (priority: string) => {
    switch (priority) {
      case "urgent":
      case "high":
        return <AlertCircle className="h-5 w-5" />;
      default:
        return <Info className="h-5 w-5" />;
    }
  };

  const getPriorityVariant = (priority: string) => {
    switch (priority) {
      case "urgent":
        return "destructive";
      case "high":
        return "default";
      default:
        return "default";
    }
  };

  if (isLoading) {
    return (
      <Card className="card-elevated">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Megaphone className="h-5 w-5" />
            Announcements
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="text-center py-4">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!announcements || announcements.length === 0) {
    return (
      <Card className="card-elevated">
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Megaphone className="h-5 w-5" />
            Announcements
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-muted-foreground text-center py-4" data-testid="text-no-announcements">
            No announcements at this time
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="card-elevated">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Megaphone className="h-5 w-5" />
          Announcements
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {announcements.map((announcement) => (
          <Alert
            key={announcement.id}
            variant={getPriorityVariant(announcement.priority)}
            className="relative"
            data-testid={`announcement-${announcement.id}`}
          >
            <div className="flex items-start gap-3">
              {getPriorityIcon(announcement.priority)}
              <div className="flex-1 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <AlertTitle className="font-semibold mb-1">
                    {announcement.title}
                  </AlertTitle>
                  <Badge 
                    variant={announcement.priority === "urgent" ? "destructive" : "secondary"}
                    className="shrink-0"
                  >
                    {announcement.priority}
                  </Badge>
                </div>
                <AlertDescription className="text-sm">
                  {announcement.message}
                </AlertDescription>
                <div className="text-xs text-muted-foreground mt-2 flex items-center gap-2">
                  <span>{format(new Date(announcement.createdAt), "MMM dd, h:mm a")}</span>
                  {announcement.expiresAt && (
                    <span className="text-xs">
                      • Expires: {format(new Date(announcement.expiresAt), "MMM dd, h:mm a")}
                    </span>
                  )}
                </div>
              </div>
            </div>
          </Alert>
        ))}
      </CardContent>
    </Card>
  );
}
