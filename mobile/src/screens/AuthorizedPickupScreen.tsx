import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { checkInChild, checkInChildren, fetchChildrenWithStatus, verifyAuthorizedPickup } from "../api";
import { ChildStatusCard } from "../components/ChildStatusCard";
import type { AuthorizedPickupSession, ChildStatus } from "../types";

const STORAGE_KEY = "authorizedSession";

type AuthorizedPickupScreenProps = {
  session: AuthorizedPickupSession | null;
  onSessionChange: (session: AuthorizedPickupSession | null) => void;
};

type VerificationForm = {
  parentEmail: string;
  verificationCode: string;
};

export function AuthorizedPickupScreen({ session, onSessionChange }: AuthorizedPickupScreenProps) {
  const [formState, setFormState] = useState<VerificationForm>({
    parentEmail: "",
    verificationCode: ""
  });
  const [children, setChildren] = useState<ChildStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingChild, setPendingChild] = useState<string | null>(null);
  const [bulkLoading, setBulkLoading] = useState(false);
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    if (!hasHydrated) {
      (async () => {
        try {
          const stored = await AsyncStorage.getItem(STORAGE_KEY);
          if (stored) {
            const parsed: AuthorizedPickupSession = JSON.parse(stored);
            onSessionChange(parsed);
          }
        } catch (error) {
          console.warn("Failed to restore authorized pickup session", error);
        } finally {
          setHasHydrated(true);
        }
      })();
    }
  }, [hasHydrated, onSessionChange]);

  useEffect(() => {
    if (session) {
      void loadChildren();
    } else {
      setChildren([]);
    }
  }, [session?.sessionId]);

  const canSubmit = useMemo(() => {
    return formState.parentEmail.length > 3 && formState.parentEmail.includes("@") && formState.verificationCode.trim().length >= 4;
  }, [formState.parentEmail, formState.verificationCode]);

  const loadChildren = useCallback(async () => {
    if (!session) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await fetchChildrenWithStatus(session.parentId);
      setChildren(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to load students";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [session]);

  const refreshChildren = useCallback(async () => {
    if (!session) {
      return;
    }

    setRefreshing(true);
    try {
      const data = await fetchChildrenWithStatus(session.parentId);
      setChildren(data);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to refresh students";
      setError(message);
    } finally {
      setRefreshing(false);
    }
  }, [session]);

  const handleVerify = useCallback(async () => {
    setError(null);
    setLoading(true);
    try {
      const verified = await verifyAuthorizedPickup(formState.parentEmail.trim().toLowerCase(), formState.verificationCode.trim());
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(verified));
      onSessionChange(verified);
      setChildren(await fetchChildrenWithStatus(verified.parentId));
      Alert.alert("Verified", `You're signed in for ${verified.parentName}.`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Verification failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [formState.parentEmail, formState.verificationCode, onSessionChange]);

  const handleSignOut = useCallback(async () => {
    await AsyncStorage.removeItem(STORAGE_KEY);
    onSessionChange(null);
    setChildren([]);
    setError(null);
    setFormState({ parentEmail: "", verificationCode: "" });
  }, [onSessionChange]);

  const waitingChildren = useMemo(() => children.filter((child) => child.status === "not_checked_in"), [children]);

  const handleCheckIn = useCallback(
    async (child: ChildStatus) => {
      if (!session) {
        return;
      }

      setPendingChild(child.id);
      try {
        await checkInChild(child.id, { parentId: session.parentId, sessionId: session.sessionId });
        const updated = await fetchChildrenWithStatus(session.parentId);
        setChildren(updated);
      } catch (err) {
        const message = err instanceof Error ? err.message : "Unable to check in child";
        Alert.alert("Check-in failed", message);
      } finally {
        setPendingChild(null);
      }
    },
    [session]
  );

  const handleBulkCheckIn = useCallback(async () => {
    if (!session || waitingChildren.length === 0) {
      return;
    }

    setBulkLoading(true);
    try {
      await checkInChildren(waitingChildren.map((child) => child.id), {
        parentId: session.parentId,
        sessionId: session.sessionId
      });
      const updated = await fetchChildrenWithStatus(session.parentId);
      setChildren(updated);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to check in all students";
      Alert.alert("Bulk check-in failed", message);
    } finally {
      setBulkLoading(false);
    }
  }, [session, waitingChildren]);

  if (!session) {
    return (
      <View style={styles.formContainer}>
        <Text style={styles.title}>Authorized Pickup</Text>
        <Text style={styles.subtitle}>Verify with the parent email and the pickup code provided by the school.</Text>

        <TextInput
          style={styles.input}
          placeholder="Parent email"
          placeholderTextColor="#94a3b8"
          autoCapitalize="none"
          keyboardType="email-address"
          value={formState.parentEmail}
          onChangeText={(parentEmail) => setFormState((state) => ({ ...state, parentEmail }))}
        />

        <TextInput
          style={styles.input}
          placeholder="Pickup code"
          placeholderTextColor="#94a3b8"
          autoCapitalize="characters"
          value={formState.verificationCode}
          onChangeText={(verificationCode) => setFormState((state) => ({ ...state, verificationCode }))}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.primaryButton, !canSubmit ? styles.buttonDisabled : null]}
          disabled={!canSubmit || loading}
          onPress={handleVerify}
        >
          <Text style={styles.buttonLabel}>{loading ? "Verifying…" : "Verify"}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.dashboardContainer}>
      <View style={styles.dashboardHeader}>
        <View>
          <Text style={styles.dashboardTitle}>Hi {session.name.split(" ")[0]}!</Text>
          <Text style={styles.dashboardSubtitle}>You're cleared to check in for {session.parentName}.</Text>
        </View>
        <TouchableOpacity style={styles.secondaryButton} onPress={handleSignOut}>
          <Text style={styles.secondaryButtonLabel}>Sign out</Text>
        </TouchableOpacity>
      </View>

      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading && children.length === 0 ? (
        <View style={styles.loadingState}>
          <ActivityIndicator color="#38bdf8" />
          <Text style={styles.loadingText}>Loading students…</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refreshChildren} tintColor="#38bdf8" />}
        >
          {children.length === 0 ? (
            <Text style={styles.emptyState}>No students available for this family yet.</Text>
          ) : (
            children.map((child) => (
              <ChildStatusCard
                key={child.id}
                child={child}
                onCheckIn={child.status === "not_checked_in" ? handleCheckIn : undefined}
                busy={pendingChild === child.id}
                actionLabel="I'm here"
              />
            ))
          )}
        </ScrollView>
      )}

      <View style={styles.footerButtons}>
        <TouchableOpacity style={styles.refreshButton} onPress={loadChildren} disabled={loading}>
          <Text style={styles.refreshButtonLabel}>{loading ? "Refreshing…" : "Refresh"}</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.bulkButton, waitingChildren.length === 0 ? styles.buttonDisabled : null]}
          disabled={waitingChildren.length === 0 || bulkLoading}
          onPress={handleBulkCheckIn}
        >
          <Text style={styles.bulkButtonLabel}>
            {bulkLoading ? "Checking in…" : `Check in ${waitingChildren.length || "all"}`}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  formContainer: {
    flex: 1,
    backgroundColor: "#020617",
    padding: 24,
    justifyContent: "center",
  },
  title: {
    fontSize: 32,
    fontWeight: "800",
    color: "#e2e8f0",
    marginBottom: 8,
  },
  subtitle: {
    color: "#94a3b8",
    fontSize: 16,
    marginBottom: 24,
  },
  input: {
    backgroundColor: "#0f172a",
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    color: "#e2e8f0",
    borderWidth: 1,
    borderColor: "rgba(148, 163, 184, 0.35)",
  },
  error: {
    color: "#f87171",
    marginBottom: 16,
    fontSize: 14,
  },
  primaryButton: {
    backgroundColor: "#38bdf8",
    paddingVertical: 16,
    borderRadius: 14,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonLabel: {
    color: "#0f172a",
    textAlign: "center",
    fontWeight: "700",
    fontSize: 16,
  },
  dashboardContainer: {
    flex: 1,
    backgroundColor: "#020617",
    paddingHorizontal: 20,
    paddingTop: 60,
  },
  dashboardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  dashboardTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: "#e2e8f0",
  },
  dashboardSubtitle: {
    color: "#94a3b8",
    marginTop: 4,
  },
  secondaryButton: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.4)",
  },
  secondaryButtonLabel: {
    color: "#e2e8f0",
    fontWeight: "600",
  },
  scrollContent: {
    paddingBottom: 160,
  },
  emptyState: {
    color: "#94a3b8",
    textAlign: "center",
    marginTop: 40,
    fontSize: 16,
  },
  loadingState: {
    marginTop: 120,
    alignItems: "center",
  },
  loadingText: {
    color: "#94a3b8",
    marginTop: 12,
  },
  footerButtons: {
    position: "absolute",
    left: 20,
    right: 20,
    bottom: 40,
    flexDirection: "row",
    gap: 12,
  },
  refreshButton: {
    flex: 1,
    backgroundColor: "#1e293b",
    paddingVertical: 16,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.4)",
  },
  refreshButtonLabel: {
    textAlign: "center",
    color: "#e2e8f0",
    fontWeight: "700",
    fontSize: 16,
  },
  bulkButton: {
    flex: 1,
    backgroundColor: "#38bdf8",
    paddingVertical: 16,
    borderRadius: 16,
  },
  bulkButtonLabel: {
    textAlign: "center",
    color: "#0f172a",
    fontWeight: "700",
    fontSize: 16,
  },
});
