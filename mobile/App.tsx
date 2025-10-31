import { useState } from "react";
import { SafeAreaView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { ParentScreen } from "./src/screens/ParentScreen";
import { AuthorizedPickupScreen } from "./src/screens/AuthorizedPickupScreen";
import type { AuthorizedPickupSession, ParentSession } from "./src/types";

type ActiveView = "home" | "parent" | "authorized";

type RoleCard = {
  key: Extract<ActiveView, "parent" | "authorized">;
  title: string;
  description: string;
};

const roles: RoleCard[] = [
  {
    key: "parent",
    title: "Parent",
    description: "Track your child's status and see when they're released."
  },
  {
    key: "authorized",
    title: "Authorized Pickup",
    description: "Check in when you arrive and let teachers know you're waiting."
  }
];

export default function App() {
  const [activeView, setActiveView] = useState<ActiveView>("home");
  const [parentSession, setParentSession] = useState<ParentSession | null>(null);
  const [authorizedSession, setAuthorizedSession] = useState<AuthorizedPickupSession | null>(null);

  const handleBackToHome = () => {
    setActiveView("home");
  };

  let content: JSX.Element;

  if (activeView === "parent") {
    content = (
      <View style={styles.screenWrapper}>
        <TouchableOpacity style={styles.backButton} onPress={handleBackToHome}>
          <Text style={styles.backButtonLabel}>Back</Text>
        </TouchableOpacity>
        <ParentScreen session={parentSession} onSessionChange={setParentSession} />
      </View>
    );
  } else if (activeView === "authorized") {
    content = (
      <View style={styles.screenWrapper}>
        <TouchableOpacity style={styles.backButton} onPress={handleBackToHome}>
          <Text style={styles.backButtonLabel}>Back</Text>
        </TouchableOpacity>
        <AuthorizedPickupScreen session={authorizedSession} onSessionChange={setAuthorizedSession} />
      </View>
    );
  } else {
    content = (
      <View style={styles.homeContainer}>
        <Text style={styles.heroTitle}>School Dismissal</Text>
        <Text style={styles.heroSubtitle}>
          Real-time dismissal updates for families and staff.
        </Text>

        <View style={styles.cardsContainer}>
          {roles.map((role) => (
            <TouchableOpacity key={role.key} style={styles.roleCard} onPress={() => setActiveView(role.key)}>
              <Text style={styles.roleTitle}>{role.title}</Text>
              <Text style={styles.roleDescription}>{role.description}</Text>
              <Text style={styles.roleAction}>Open {role.title} experience →</Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <StatusBar style="light" />
      {content}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#020617",
  },
  screenWrapper: {
    flex: 1,
  },
  backButton: {
    position: "absolute",
    top: 16,
    left: 16,
    zIndex: 10,
    backgroundColor: "rgba(15, 23, 42, 0.8)",
    borderRadius: 999,
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.4)",
  },
  backButtonLabel: {
    color: "#e2e8f0",
    fontWeight: "600",
  },
  homeContainer: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 80,
  },
  heroTitle: {
    fontSize: 40,
    fontWeight: "800",
    color: "#e2e8f0",
    marginBottom: 12,
  },
  heroSubtitle: {
    color: "#94a3b8",
    fontSize: 18,
    marginBottom: 32,
  },
  cardsContainer: {
    gap: 20,
  },
  roleCard: {
    backgroundColor: "#0f172a",
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: "rgba(148, 163, 184, 0.35)",
  },
  roleTitle: {
    color: "#e2e8f0",
    fontSize: 24,
    fontWeight: "700",
    marginBottom: 8,
  },
  roleDescription: {
    color: "#94a3b8",
    fontSize: 16,
    marginBottom: 12,
  },
  roleAction: {
    color: "#38bdf8",
    fontWeight: "600",
  },
});
