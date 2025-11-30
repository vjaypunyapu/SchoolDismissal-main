// WebSocket Hook v1.0.2 - Cache-busted 2025-11-25
import { useEffect, useRef, useState, useCallback } from "react";
import { apiRequest } from '@/lib/queryClient';

const WS_VERSION = "1.0.2-20251125"; // Force bundle hash change

interface WebSocketMessage {
  type: string;
  data: any;
}

type WebSocketRole = "parent" | "authorized_pickup" | "teacher" | "admin";

interface UseWebSocketOptions {
  sessionId?: string;
  role?: WebSocketRole;
  teacherId?: string;
}

export function useWebSocket(options: UseWebSocketOptions = {}) {
  const [isConnected, setIsConnected] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [lastMessage, setLastMessage] = useState<WebSocketMessage | null>(null);
  const [connectionAttempts, setConnectionAttempts] = useState(0);
  const connectionAttemptsRef = useRef(0);
  const [isReconnecting, setIsReconnecting] = useState(false);
  const ws = useRef<WebSocket | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastPongRef = useRef<number>(Date.now());
  const maxReconnectAttempts = 10;
  const pingInterval = 30000; // 30 seconds
  const pongTimeout = 60000; // 60 seconds to wait for pong
  const { sessionId, role, teacherId } = options;

  const cleanupConnection = useCallback(() => {
    // Clear any pending reconnect timeout
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    
    // Clear heartbeat interval
    if (pingIntervalRef.current) {
      clearInterval(pingIntervalRef.current);
      pingIntervalRef.current = null;
    }
    
    // Close existing WebSocket connection
    if (ws.current && ws.current.readyState !== WebSocket.CLOSED) {
      ws.current.close(1000, 'Cleanup before new connection');
    }
    ws.current = null;
    setIsReconnecting(false);
  }, []);

  const connect = useCallback(() => {
    // Cleanup any existing connection first
    cleanupConnection();
    
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    
    try {
      setIsReconnecting(true);
      ws.current = new WebSocket(wsUrl);
      lastPongRef.current = Date.now();

      ws.current.onopen = async () => {
        setIsConnected(true);
        setIsReconnecting(false);
        setIsAuthenticated(false);
        connectionAttemptsRef.current = 0;
        setConnectionAttempts(0);
        console.log(`WebSocket connected (v${WS_VERSION})`);
        
        // Get the latest sessionId from the closure - it should be available now
        const currentSessionId = sessionId;
        console.log(`🔍 Current sessionId for authentication: ${currentSessionId}`);
        
        // Authenticate if sessionId is provided
        if (currentSessionId) {
          try {
            console.log(`🔐 Attempting WebSocket authentication with sessionId: ${currentSessionId}`);
            
            // apiRequest returns parsed JSON directly, not a Response object
            const data = await apiRequest('/api/ws-token', {
              method: 'POST',
              body: JSON.stringify({ sessionId: currentSessionId })
            });
            
            if (data && data.token) {
              ws.current?.send(JSON.stringify({ 
                type: 'subscribe', 
                token: data.token 
              }));
              console.log(`✅ WebSocket authentication request sent with token`);
            } else {
              console.error(`❌ No token received from ws-token endpoint`, data);
            }
          } catch (error) {
            console.error(`❌ Error authenticating WebSocket:`, error);
            
            // If authentication fails due to invalid session, clear localStorage and redirect
            if (error instanceof Error && error.message.includes('401')) {
              console.log(`🔄 Invalid session detected, clearing localStorage and redirecting to home`);
              localStorage.removeItem('currentParent');
              localStorage.removeItem('parentSessionId');
              localStorage.removeItem('currentTeacher'); 
              localStorage.removeItem('teacherSessionId');
              window.location.href = '/';
            }
          }
        } else if (role === "teacher") {
          const payload: Record<string, unknown> = { type: "register_teacher" };
          if (teacherId) {
            payload.teacherId = teacherId;
          }
          ws.current?.send(JSON.stringify(payload));
          console.log(`🎓 Sent teacher registration over WebSocket (teacherId=${teacherId ?? "unknown"})`);
        } else {
          console.log('⚠️ No sessionId provided - WebSocket will remain unauthenticated');
        }
        
        // Start heartbeat with pong timeout monitoring
        pingIntervalRef.current = setInterval(() => {
          if (ws.current?.readyState === WebSocket.OPEN) {
            const now = Date.now();
            // Check if we missed a pong (force reconnect)
            if (now - lastPongRef.current > pongTimeout) {
              console.warn("No pong received, forcing reconnect");
              ws.current.close(4001, 'Heartbeat timeout');
              return;
            }
            ws.current.send(JSON.stringify({ type: 'ping' }));
          }
        }, pingInterval);
      };

      ws.current.onmessage = (event) => {
        try {
          const message: WebSocketMessage = JSON.parse(event.data);
          if (message.type === 'pong') {
            lastPongRef.current = Date.now();
          } else if (message.type === 'auth_success' || message.type === 'teacher_registered') {
            console.log('WebSocket authenticated successfully');
            setIsAuthenticated(true);
          } else {
            setLastMessage(message);
          }
        } catch (error) {
          console.error("Failed to parse WebSocket message:", error);
        }
      };

      ws.current.onclose = (event) => {
        setIsConnected(false);
        setIsAuthenticated(false);
        setIsReconnecting(false);
        ws.current = null;
        console.log("WebSocket disconnected", event.code, event.reason);
        
        // Handle authentication errors
        if (event.code === 4001) {
          console.error('WebSocket authentication timeout');
        } else if (event.code === 4002) {
          console.error('WebSocket authentication failed');
        } else if (event.code === 4003) {
          console.error('WebSocket session invalid or expired');
        }
        
        // Clear heartbeat
        if (pingIntervalRef.current) {
          clearInterval(pingIntervalRef.current);
          pingIntervalRef.current = null;
        }
        
        // Attempt reconnection if not intentionally closed
        // Allow retry for auth failures if we have a sessionId
        if (
          event.code !== 1000 &&
          (event.code < 4000 ||
            (sessionId && (event.code === 4001 || event.code === 4002 || event.code === 4003)) ||
            role === "teacher")
        ) {
          const currentAttempts = connectionAttemptsRef.current;
          const delay = Math.min(1000 * Math.pow(2, currentAttempts) + Math.random() * 1000, 30000);
          console.log(`Attempting to reconnect in ${Math.round(delay)}ms (attempt ${currentAttempts + 1})`);
          
          reconnectTimeoutRef.current = setTimeout(() => {
            connectionAttemptsRef.current = currentAttempts + 1;
            setConnectionAttempts(currentAttempts + 1);
            connect();
          }, delay);
        }
      };

      ws.current.onerror = (error) => {
        console.error("WebSocket error:", error);
        setIsConnected(false);
      };
    } catch (error) {
      console.error("Failed to create WebSocket connection:", error);
      setIsConnected(false);
      setIsReconnecting(false);
    }
  }, [cleanupConnection, role, sessionId, teacherId]);

  useEffect(() => {
    connect();

    // Listen for online/offline events to trigger reconnection
    const handleOnline = () => {
      if (!ws.current || ws.current.readyState !== WebSocket.OPEN) {
        console.log('Browser came online, attempting to reconnect');
        connectionAttemptsRef.current = 0;
        setConnectionAttempts(0);
        connect();
      }
    };

    window.addEventListener('online', handleOnline);

    return () => {
      window.removeEventListener('online', handleOnline);
      cleanupConnection();
    };
  }, [cleanupConnection, connect]);

  const sendMessage = useCallback((message: any) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(JSON.stringify(message));
    }
  }, []);

  const reconnect = useCallback(() => {
    if (!isReconnecting) {
      console.log('Manual reconnect requested');
      connectionAttemptsRef.current = 0;
      setConnectionAttempts(0);
      connect();
    }
  }, [connect, isReconnecting]);

  return {
    isConnected,
    isAuthenticated,
    lastMessage,
    sendMessage,
    reconnect,
    connectionAttempts,
    maxReconnectAttempts,
    isReconnecting,
  };
}