import { memo } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import type { ChildStatus } from "../types";

type ChildStatusCardProps = {
  child: ChildStatus;
  onCheckIn?: (child: ChildStatus) => void;
  actionLabel?: string;
  disabled?: boolean;
  busy?: boolean;
};

const statusDescriptions: Record<ChildStatus["status"], string> = {
  not_checked_in: "Not checked in yet",
  waiting_for_release: "Waiting for teacher release",
  released: "Released for pickup"
};

const statusColors: Record<ChildStatus["status"], string> = {
  not_checked_in: "#f97316",
  waiting_for_release: "#2563eb",
  released: "#16a34a"
};

function formatTime(dateIso?: string | null) {
  if (!dateIso) {
    return null;
  }

  const date = new Date(dateIso);
  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return date.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

function ChildStatusCardComponent({ child, onCheckIn, actionLabel, disabled, busy }: ChildStatusCardProps) {
  const checkedInAt = child.checkInEvent?.checkedInAt ? formatTime(child.checkInEvent.checkedInAt) : null;
  const dismissedAt = child.checkInEvent?.dismissedAt ? formatTime(child.checkInEvent.dismissedAt) : null;

  return (
    <View style={styles.card}>
      <View style={styles.header}>
        <Text style={styles.name}>{child.name}</Text>
        {child.carNumber ? <Text style={styles.carTag}>Car #{child.carNumber}</Text> : null}
      </View>

      <View style={styles.statusRow}>
        <View style={[styles.statusDot, { backgroundColor: statusColors[child.status] }]} />
        <Text style={styles.statusText}>{statusDescriptions[child.status]}</Text>
      </View>

      {checkedInAt ? (
        <Text style={styles.metaText}>Checked in at {checkedInAt}</Text>
      ) : null}
      {dismissedAt ? <Text style={styles.metaText}>Released at {dismissedAt}</Text> : null}

      {onCheckIn ? (
        <TouchableOpacity
          style={[styles.actionButton, disabled ? styles.actionButtonDisabled : null]}
          onPress={() => onCheckIn(child)}
          disabled={disabled || busy}
        >
          <Text style={styles.actionButtonLabel}>{busy ? "Processing…" : actionLabel ?? "I'm here"}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#0f172a",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "rgba(148, 163, 184, 0.3)",
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  name: {
    fontSize: 20,
    fontWeight: "700",
    color: "#f8fafc",
  },
  carTag: {
    fontSize: 14,
    color: "#38bdf8",
    fontWeight: "600",
  },
  statusRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 8,
  },
  statusDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: 8,
  },
  statusText: {
    fontSize: 16,
    color: "#cbd5f5",
  },
  metaText: {
    fontSize: 14,
    color: "#94a3b8",
    marginTop: 2,
  },
  actionButton: {
    marginTop: 16,
    backgroundColor: "#38bdf8",
    paddingVertical: 12,
    borderRadius: 12,
  },
  actionButtonDisabled: {
    opacity: 0.6,
  },
  actionButtonLabel: {
    color: "#0f172a",
    textAlign: "center",
    fontWeight: "700",
    fontSize: 16,
  },
});

export const ChildStatusCard = memo(ChildStatusCardComponent);
