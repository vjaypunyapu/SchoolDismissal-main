import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import { Plus, Building2, School, Users } from "lucide-react";

type County = {
  id: string;
  name: string;
  state: string;
  contactEmail: string | null;
  contactPhone: string | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
};

type School = {
  id: string;
  name: string;
  slug: string;
  countyId: string | null;
};

export default function CountyManagement() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [isAddCountyOpen, setIsAddCountyOpen] = useState(false);
  const [isAssignSchoolOpen, setIsAssignSchoolOpen] = useState(false);

  // Fetch counties
  const { data: counties, isLoading: countiesLoading } = useQuery<County[]>({
    queryKey: ["counties"],
    queryFn: async () => {
      const response = await fetch("/api/counties", {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch counties");
      return response.json();
    },
  });

  // Fetch schools
  const { data: schools, isLoading: schoolsLoading } = useQuery<School[]>({
    queryKey: ["schools"],
    queryFn: async () => {
      const response = await fetch("/api/schools", {
        credentials: "include",
      });
      if (!response.ok) throw new Error("Failed to fetch schools");
      return response.json();
    },
  });

  // Add county mutation
  const addCountyMutation = useMutation({
    mutationFn: async (newCounty: { name: string; state: string; contactEmail: string; contactPhone: string }) => {
      const response = await fetch("/api/counties", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(newCounty),
      });
      if (!response.ok) throw new Error("Failed to add county");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["counties"] });
      setIsAddCountyOpen(false);
      toast({
        title: "Success",
        description: "County added successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add county",
        variant: "destructive",
      });
    },
  });

  // Assign school to county mutation
  const assignSchoolMutation = useMutation({
    mutationFn: async ({ schoolId, countyId }: { schoolId: string; countyId: string }) => {
      const response = await fetch(`/api/schools/${schoolId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ countyId }),
      });
      if (!response.ok) throw new Error("Failed to assign school");
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["schools"] });
      setIsAssignSchoolOpen(false);
      toast({
        title: "Success",
        description: "School assigned to county successfully",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to assign school",
        variant: "destructive",
      });
    },
  });

  const handleAddCounty = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    addCountyMutation.mutate({
      name: formData.get("name") as string,
      state: formData.get("state") as string,
      contactEmail: formData.get("contactEmail") as string,
      contactPhone: formData.get("contactPhone") as string,
    });
  };

  const handleAssignSchool = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const formData = new FormData(e.currentTarget);
    assignSchoolMutation.mutate({
      schoolId: formData.get("schoolId") as string,
      countyId: formData.get("countyId") as string,
    });
  };

  const getCountySchoolCount = (countyId: string) => {
    return schools?.filter(s => s.countyId === countyId).length || 0;
  };

  const unassignedSchools = schools?.filter(s => !s.countyId) || [];

  if (countiesLoading || schoolsLoading) {
    return <div className="flex items-center justify-center p-8">Loading...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold">County Management</h2>
          <p className="text-muted-foreground">Manage counties and assign schools</p>
        </div>
        <div className="flex gap-2">
          <Dialog open={isAssignSchoolOpen} onOpenChange={setIsAssignSchoolOpen}>
            <DialogTrigger asChild>
              <Button variant="outline">
                <School className="mr-2 h-4 w-4" />
                Assign School
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Assign School to County</DialogTitle>
                <DialogDescription>
                  Select a school and assign it to a county
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAssignSchool} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="schoolId">School</Label>
                  <Select name="schoolId" required>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a school" />
                    </SelectTrigger>
                    <SelectContent>
                      {unassignedSchools.map((school) => (
                        <SelectItem key={school.id} value={school.id}>
                          {school.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  {unassignedSchools.length === 0 && (
                    <p className="text-sm text-muted-foreground">All schools are assigned to counties</p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="countyId">County</Label>
                  <Select name="countyId" required>
                    <SelectTrigger>
                      <SelectValue placeholder="Select a county" />
                    </SelectTrigger>
                    <SelectContent>
                      {counties?.map((county) => (
                        <SelectItem key={county.id} value={county.id}>
                          {county.name}, {county.state}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button type="submit" className="w-full" disabled={assignSchoolMutation.isPending || unassignedSchools.length === 0}>
                  {assignSchoolMutation.isPending ? "Assigning..." : "Assign School"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={isAddCountyOpen} onOpenChange={setIsAddCountyOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Add County
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Add New County</DialogTitle>
                <DialogDescription>
                  Create a new county in the system
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddCounty} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">County Name</Label>
                  <Input
                    id="name"
                    name="name"
                    placeholder="e.g., Fairfax County"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="state">State</Label>
                  <Input
                    id="state"
                    name="state"
                    placeholder="e.g., VA"
                    maxLength={2}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contactEmail">Contact Email</Label>
                  <Input
                    id="contactEmail"
                    name="contactEmail"
                    type="email"
                    placeholder="admin@county.gov"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contactPhone">Contact Phone</Label>
                  <Input
                    id="contactPhone"
                    name="contactPhone"
                    type="tel"
                    placeholder="(555) 123-4567"
                  />
                </div>
                <Button type="submit" className="w-full" disabled={addCountyMutation.isPending}>
                  {addCountyMutation.isPending ? "Adding..." : "Add County"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {counties?.map((county) => (
          <Card key={county.id}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Building2 className="h-5 w-5" />
                {county.name}
              </CardTitle>
              <CardDescription>{county.state}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-center gap-2 text-sm">
                <School className="h-4 w-4 text-muted-foreground" />
                <span>{getCountySchoolCount(county.id)} schools</span>
              </div>
              {county.contactEmail && (
                <div className="text-sm text-muted-foreground">
                  {county.contactEmail}
                </div>
              )}
              {county.contactPhone && (
                <div className="text-sm text-muted-foreground">
                  {county.contactPhone}
                </div>
              )}
              <div className="pt-2">
                <Dialog>
                  <DialogTrigger asChild>
                    <Button variant="outline" size="sm" className="w-full">
                      <Users className="mr-2 h-4 w-4" />
                      View Schools
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>{county.name} Schools</DialogTitle>
                      <DialogDescription>
                        Schools assigned to this county
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-2">
                      {schools?.filter(s => s.countyId === county.id).map((school) => (
                        <div key={school.id} className="p-3 border rounded-lg">
                          <div className="font-medium">{school.name}</div>
                          <div className="text-sm text-muted-foreground">{school.slug}</div>
                        </div>
                      ))}
                      {getCountySchoolCount(county.id) === 0 && (
                        <p className="text-sm text-muted-foreground text-center py-4">
                          No schools assigned to this county yet
                        </p>
                      )}
                    </div>
                  </DialogContent>
                </Dialog>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {counties?.length === 0 && (
        <Card>
          <CardContent className="flex flex-col items-center justify-center p-8">
            <Building2 className="h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold mb-2">No counties yet</h3>
            <p className="text-muted-foreground text-center mb-4">
              Get started by adding your first county
            </p>
            <Button onClick={() => setIsAddCountyOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              Add County
            </Button>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
