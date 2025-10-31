import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { fetchChildrenWithStatus, loginParent } from "../api";
import { ChildStatusCard } from "../components/ChildStatusCard";
import type { ChildStatus, ParentSession } from "../types";

const STORAGE_KEY = "parentSession";

type ParentScreenProps = {
  session: ParentSession | null;
  onSessionChange: (session: ParentSession | null) => void;
};

type FormState = {
  email: string;
  name: string;
};

export function ParentScreen({ session, onSessionChange }: ParentScreenProps) {
  const [formState, setFormState] = useState<FormState>({
    email: session?.email ?? "",
    name: session?.name ?? ""
  });
  const [children, setChildren] = useState<ChildStatus[]>([]);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [hasHydrated, setHasHydrated] = useState(false);

  useEffect(() => {
    if (!hasHydrated) {
      (async () => {
        try {
          const stored = await AsyncStorage.getItem(STORAGE_KEY);
          if (stored) {
            const parsed: ParentSession = JSON.parse(stored);
            onSessionChange(parsed);
          }
        } catch (error) {
          console.warn("Failed to restore parent session", error);
        } finally {
          setHasHydrated(true);
        }
      })();
    }
  }, [hasHydrated, onSessionChange]);

  useEffect(() => {
    if (session) {
      setFormState({ email: session.email, name: session.name });
      void loadChildren();
    } else {
      setChildren([]);
    }
  }, [session?.id]);

  const canSubmit = useMemo(() => {
    return formState.email.length > 3 && formState.email.includes("@") && formState.name.trim().length > 1;
  }, [formState.email, formState.name]);

  const loadChildren = useCallback(async () => {
    if (!session) {
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const data = await fetchChildrenWithStatus(session.id);
      setChildren(data);
      setStatusMessage(`Last updated ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to load children";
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
      const data = await fetchChildrenWithStatus(session.id);
      setChildren(data);
      setStatusMessage(`Last updated ${new Date().toLocaleTimeString([], { hour: "numeric", minute: "2-digit" })}`);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Unable to refresh children";
      setError(message);
    } finally {
      setRefreshing(false);
    }
  }, [session]);

  const handleLogin = useCallback(async () => {
    setError(null);
    setStatusMessage(null);
    setLoading(true);

    try {
      const parent = await loginParent(formState.email.trim().toLowerCase(), formState.name.trim());
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(parent));
      onSessionChange(parent);
      setChildren(await fetchChildrenWithStatus(parent.id));
    } catch (err) {
      const message = err instanceof Error ? err.message : "Login failed";
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [formState.email, formState.name, onSessionChange]);

  const handleSignOut = useCallback(async () => {
    await AsyncStorage.removeItem(STORAGE_KEY);
    onSessionChange(null);
    setChildren([]);
    setStatusMessage(null);
    setError(null);
  }, [onSessionChange]);

  if (!session) {
    return (
      <View style={styles.formContainer}>
        <Text style={styles.title}>Parent Login</Text>
        <Text style={styles.subtitle}>Use the same email and name you provided to your school.</Text>

        <TextInput
          style={styles.input}
          placeholder="Email address"
          placeholderTextColor="#94a3b8"
          autoCapitalize="none"
          keyboardType="email-address"
          value={formState.email}
          onChangeText={(email) => setFormState((state) => ({ ...state, email }))}
        />

        <TextInput
          style={styles.input}
          placeholder="Full name"
          placeholderTextColor="#94a3b8"
          autoCapitalize="words"
          value={formState.name}
          onChangeText={(name) => setFormState((state) => ({ ...state, name }))}
        />

        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.primaryButton, !canSubmit ? styles.buttonDisabled : null]}
          disabled={!canSubmit || loading}
          onPress={handleLogin}
        >
          <Text style={styles.buttonLabel}>{loading ? "Signing in…" : "Sign in"}</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.dashboardContainer}>
      <View style={styles.dashboardHeader}>
        <View>
          <Text style={styles.dashboardTitle}>Welcome back, {session.name.split(" ")[0]}!</Text>
          <Text style={styles.dashboardSubtitle}>Here's the latest on your students.</Text>
        </View>
        <TouchableOpacity style={styles.secondaryButton} onPress={handleSignOut}>
          <Text style={styles.secondaryButtonLabel}>Sign out</Text>
        </TouchableOpacity>
      </View>

      {statusMessage ? <Text style={styles.statusMessage}>{statusMessage}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      {loading && children.length === 0 ? (
        <View style={styles.loadingState}>
          <ActivityIndicator color="#38bdf8" />
          <Text style={styles.loadingText}>Loading students…</Text>
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          refreshControl={<RefreshControl tintColor="#38bdf8" refreshing={refreshing} onRefresh={refreshChildren} />}
        >
          {children.length === 0 ? (
            <Text style={styles.emptyState}>No students found yet. Ask your school to register your child.</Text>
          ) : (
            children.map((child) => <ChildStatusCard key={child.id} child={child} />)
          )}
        </ScrollView>
      )}

      <TouchableOpacity style={styles.refreshButton} onPress={loadChildren} disabled={loading}>
        <Text style={styles.refreshButtonLabel}>{loading ? "Refreshing…" : "Refresh now"}</Text>
      </TouchableOpacity>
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
    opacity: 0.6,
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
  statusMessage: {
    color: "#94a3b8",
    marginBottom: 12,
  },
  scrollContent: {
    paddingBottom: 120,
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
  refreshButton: {
    position: "absolute",
    bottom: 40,
    left: 20,
    right: 20,
    backgroundColor: "#38bdf8",
    paddingVertical: 16,
    borderRadius: 16,
  },
  refreshButtonLabel: {
    textAlign: "center",
    color: "#0f172a",
    fontWeight: "700",
    fontSize: 16,
  },
});
