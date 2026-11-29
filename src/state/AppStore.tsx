import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from 'react';
import { DEFAULT_PIXEL_AVATAR_SEED, generateRandomAvatarSeed } from '../components/Avatar';
import { setLiveAssistant, setLiveOffline, setLivePolicy } from '../mock/assistantStore';
import { INITIAL_CONNECTIONS } from '../mock/connections';
import { INITIAL_API_KEYS, INITIAL_CUSTOM_TOOLS } from '../mock/developer';
import { setLiveDocuments } from '../mock/documentsStore';
import {
  DEFAULT_POLICY,
  INITIAL_ASSISTANT,
} from '../mock/team';
import { useAi } from '../services/ai/AiProvider';
import { wasmOfflineEngine } from '../services/ai/WasmOfflineEngine';
import { knowledgeBase } from '../services/knowledge/knowledgeBase';
import type { DeviceStatus, Origin, Policy } from '../services/ai/types';
import { isScenarioId } from '../scenarios';
import type {
  ActivityEntry,
  ApiKeyItem,
  AssistantProfile,
  BusinessSetupPayload,
  ChatMessageItem,
  ChatThread,
  ConnectionItem,
  CustomToolItem,
  KnowledgeDocument,
  ScenarioId,
  TeamMember,
} from '../types';
import { workspaceStorageKey } from '../services/session/persistence';
import { prepareWorkspace } from './setupWorkspace';

export interface ToastNotice {
  id: string;
  message: string;
  undoLabel?: string;
  onUndo?: () => void;
}

interface PersistedWorkspace {
  workspaceReady: boolean;
  darkMode: boolean;
  assistant: AssistantProfile;
  policy: Policy;
  chatThreads: ChatThread[];
  activeThreadId: string;
  scenario: ScenarioId | null;
  usingSampleData: boolean;
}

function makeFreshThread(title = 'New chat'): ChatThread {
  const now = new Date().toISOString();
  return {
    id: `chat-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    title,
    createdAt: now,
    updatedAt: now,
    messages: [],
    activeOrigin: 'on_device',
  };
}

function loadPersisted(): Partial<PersistedWorkspace> | null {
  try {
    const raw = window.localStorage.getItem(workspaceStorageKey());
    if (!raw) return null;
    return JSON.parse(raw) as Partial<PersistedWorkspace>;
  } catch {
    return null;
  }
}

interface AppStoreValue {
  workspaceReady: boolean;
  scenario: ScenarioId | null;
  setScenario: (next: ScenarioId | null) => void;
  usingSampleData: boolean;
  completeBusinessSetup: (payload: BusinessSetupPayload) => void;
  reopenSetup: () => void;
  switchUseCase: () => void;
  darkMode: boolean;
  setDarkMode: React.Dispatch<React.SetStateAction<boolean>>;
  assistant: AssistantProfile;
  setAssistant: (next: AssistantProfile) => void;
  randomizeAssistantAvatar: () => void;
  policy: Policy;
  setPolicy: (next: Policy) => void;
  documents: KnowledgeDocument[];
  setDocuments: React.Dispatch<React.SetStateAction<KnowledgeDocument[]>>;
  connections: ConnectionItem[];
  setConnections: React.Dispatch<React.SetStateAction<ConnectionItem[]>>;
  apiKeys: ApiKeyItem[];
  setApiKeys: React.Dispatch<React.SetStateAction<ApiKeyItem[]>>;
  customTools: CustomToolItem[];
  setCustomTools: React.Dispatch<React.SetStateAction<CustomToolItem[]>>;
  team: TeamMember[];
  setTeam: React.Dispatch<React.SetStateAction<TeamMember[]>>;
  activityLog: ActivityEntry[];
  addActivity: (entry: Omit<ActivityEntry, 'id'>) => void;
  chatThreads: ChatThread[];
  activeThreadId: string;
  activeThread: ChatThread;
  createNewThread: () => ChatThread;
  selectThread: (threadId: string) => void;
  deleteThread: (threadId: string) => void;
  updateThreadMessages: (
    threadId: string,
    updater: (prev: ChatMessageItem[]) => ChatMessageItem[],
    nextTitle?: string
  ) => void;
  setThreadOrigin: (threadId: string, origin: Origin) => void;
  clearThread: (threadId: string) => void;
  deviceStatus: { status: DeviceStatus; progress?: number; detail: string };
  refreshDeviceStatus: () => Promise<void>;
  isOffline: boolean;
  setSimulatedOffline: (offline: boolean) => void;
  toast: ToastNotice | null;
  showToast: (notice: Omit<ToastNotice, 'id'>, durationMs?: number) => void;
  dismissToast: () => void;
}

const AppStoreContext = createContext<AppStoreValue | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const ai = useAi();
  const initialSaved = typeof window !== 'undefined' ? loadPersisted() : null;

  const [workspaceReady, setWorkspaceReady] = useState<boolean>(
    initialSaved?.workspaceReady ?? false
  );
  const [scenario, setScenarioState] = useState<ScenarioId | null>(() => {
    if (isScenarioId(initialSaved?.scenario)) return initialSaved.scenario;
    if (initialSaved?.assistant?.scenario && isScenarioId(initialSaved.assistant.scenario)) {
      return initialSaved.assistant.scenario;
    }
    return null;
  });
  const [usingSampleData, setUsingSampleData] = useState<boolean>(
    initialSaved?.usingSampleData ?? false
  );
  const [darkMode, setDarkMode] = useState<boolean>(initialSaved?.darkMode ?? false);
  const [assistant, setAssistant] = useState<AssistantProfile>(
    initialSaved?.assistant ?? {
      ...INITIAL_ASSISTANT,
      avatarSeed: INITIAL_ASSISTANT.avatarSeed ?? DEFAULT_PIXEL_AVATAR_SEED,
    }
  );
  const [policy, setPolicy] = useState<Policy>(initialSaved?.policy ?? DEFAULT_POLICY);
  const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
  const [connections, setConnections] = useState<ConnectionItem[]>(() => (initialSaved?.usingSampleData ? INITIAL_CONNECTIONS : []));
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>(() => (initialSaved?.usingSampleData ? INITIAL_API_KEYS : []));
  const [customTools, setCustomTools] = useState<CustomToolItem[]>(() => (initialSaved?.usingSampleData ? INITIAL_CUSTOM_TOOLS : []));
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [activityLog, setActivityLog] = useState<ActivityEntry[]>([]);

  const [chatThreads, setChatThreads] = useState<ChatThread[]>(() => {
    if (initialSaved?.chatThreads && initialSaved.chatThreads.length > 0) {
      return initialSaved.chatThreads;
    }
    return [makeFreshThread('New chat')];
  });
  const [activeThreadId, setActiveThreadId] = useState<string>(() => {
    if (
      initialSaved?.activeThreadId &&
      initialSaved.chatThreads?.some((t) => t.id === initialSaved.activeThreadId)
    ) {
      return initialSaved.activeThreadId;
    }
    return '';
  });

  const [deviceStatus, setDeviceStatus] = useState<{
    status: DeviceStatus;
    progress?: number;
    detail: string;
  }>({ status: 'ready', detail: 'Browser ready' });
  const [browserOffline, setBrowserOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );
  const [simulatedOffline, setSimulatedOffline] = useState<boolean>(false);
  const [toast, setToast] = useState<ToastNotice | null>(null);

  const resolvedActiveThread =
    chatThreads.find((t) => t.id === activeThreadId) ?? chatThreads[0];
  const resolvedActiveThreadId = resolvedActiveThread?.id ?? '';

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    delete document.documentElement.dataset.theme;
  }, [darkMode]);

  useEffect(() => {
    setLivePolicy(policy);
  }, [policy]);

  // Bring back documents the user added in earlier sessions (text is stored in IndexedDB on this device).
  useEffect(() => {
    let cancelled = false;
    void knowledgeBase.load().then((stored) => {
      if (cancelled || stored.length === 0) return;
      setDocuments((prev) => {
        const have = new Set(prev.map((d) => d.id));
        const fresh = stored.filter((d) => !have.has(d.id));
        return fresh.length ? [...fresh, ...prev] : prev;
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    setLiveDocuments(documents);
    setLiveAssistant(assistant);
    wasmOfflineEngine.syncLocalAdapter(assistant, documents);
  }, [assistant, documents]);

  useEffect(() => {
    try {
      const payload: PersistedWorkspace = {
        workspaceReady,
        darkMode,
        assistant,
        policy,
        chatThreads: chatThreads.map((thread) => ({
          ...thread,
          messages: thread.messages.filter((m) => !m.streaming),
        })),
        activeThreadId: resolvedActiveThreadId,
        scenario,
        usingSampleData,
      };
      window.localStorage.setItem(workspaceStorageKey(), JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors
    }
  }, [workspaceReady, darkMode, assistant, policy, chatThreads, resolvedActiveThreadId, scenario, usingSampleData]);

  const refreshDeviceStatus = useCallback(async () => {
    const next = await ai.getDeviceStatus();
    setDeviceStatus(next);
  }, [ai]);

  useEffect(() => {
    void refreshDeviceStatus();
    const onHashOrPop = () => {
      void refreshDeviceStatus();
    };
    window.addEventListener('hashchange', onHashOrPop);
    window.addEventListener('popstate', onHashOrPop);
    return () => {
      window.removeEventListener('hashchange', onHashOrPop);
      window.removeEventListener('popstate', onHashOrPop);
    };
  }, [refreshDeviceStatus]);

  useEffect(() => {
    const handleOnline = () => setBrowserOffline(false);
    const handleOffline = () => setBrowserOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const addActivity = useCallback((entry: Omit<ActivityEntry, 'id'>) => {
    setActivityLog((prev) => [{ ...entry, id: `act-${Date.now()}` }, ...prev]);
  }, []);

  const dismissToast = useCallback(() => {
    setToast(null);
  }, []);

  const showToast = useCallback((notice: Omit<ToastNotice, 'id'>, durationMs = 4500) => {
    const id = `toast-${Date.now()}`;
    setToast({ ...notice, id });
    window.setTimeout(() => {
      setToast((current) => (current?.id === id ? null : current));
    }, durationMs);
  }, []);

  const createNewThread = useCallback(() => {
    const fresh = makeFreshThread('New chat');
    setChatThreads((prev) => [fresh, ...prev]);
    setActiveThreadId(fresh.id);
    return fresh;
  }, []);

  const selectThread = useCallback((threadId: string) => {
    setActiveThreadId(threadId);
  }, []);

  const deleteThread = useCallback(
    (threadId: string) => {
      setChatThreads((prev) => {
        const remaining = prev.filter((t) => t.id !== threadId);
        if (remaining.length === 0) {
          const fallback = makeFreshThread('New chat');
          setActiveThreadId(fallback.id);
          return [fallback];
        }
        if (resolvedActiveThreadId === threadId) {
          setActiveThreadId(remaining[0].id);
        }
        return remaining;
      });
    },
    [resolvedActiveThreadId]
  );

  const updateThreadMessages = useCallback(
    (
      threadId: string,
      updater: (prev: ChatMessageItem[]) => ChatMessageItem[],
      nextTitle?: string
    ) => {
      setChatThreads((prev) =>
        prev.map((t) => {
          if (t.id !== threadId) return t;
          const nextMessages = updater(t.messages);
          return {
            ...t,
            title: nextTitle ?? t.title,
            messages: nextMessages,
            updatedAt: new Date().toISOString(),
          };
        })
      );
    },
    []
  );

  const setThreadOrigin = useCallback((threadId: string, origin: Origin) => {
    setChatThreads((prev) =>
      prev.map((t) => (t.id === threadId ? { ...t, activeOrigin: origin } : t))
    );
  }, []);

  const clearThread = useCallback((threadId: string) => {
    setChatThreads((prev) =>
      prev.map((t) =>
        t.id === threadId
          ? {
              ...t,
              title: 'New chat',
              messages: [],
              activeOrigin: 'on_device',
              updatedAt: new Date().toISOString(),
            }
          : t
      )
    );
  }, []);

  const completeBusinessSetup = useCallback(
    (payload: BusinessSetupPayload) => {
      const prepared = prepareWorkspace(payload);
      setAssistant(prepared.assistant);
      setPolicy(prepared.policy);
      setDocuments(prepared.documents);
      setTeam(prepared.team);
      setActivityLog(prepared.activityLog);
      setScenarioState(prepared.scenario);
      setUsingSampleData(prepared.usingSampleData);
      setConnections(prepared.usingSampleData ? INITIAL_CONNECTIONS : []);
      setApiKeys(prepared.usingSampleData ? INITIAL_API_KEYS : []);
      setCustomTools(prepared.usingSampleData ? INITIAL_CUSTOM_TOOLS : []);

      const fresh = makeFreshThread('New chat');
      setChatThreads([fresh]);
      setActiveThreadId(fresh.id);
      setWorkspaceReady(true);
      showToast({ message: prepared.toastMessage });
    },
    [showToast]
  );

  const setScenario = useCallback((next: ScenarioId | null) => {
    setScenarioState(next);
  }, []);

  const reopenSetup = useCallback(() => {
    setWorkspaceReady(false);
  }, []);

  const switchUseCase = useCallback(() => {
    setWorkspaceReady(false);
    setScenarioState(null);
  }, []);

  const randomizeAssistantAvatar = useCallback(() => {
    setAssistant((prev) => ({
      ...prev,
      avatarSeed: generateRandomAvatarSeed(prev.name || 'plugdin'),
    }));
  }, []);

  const isOffline = browserOffline || simulatedOffline;

  useEffect(() => {
    setLiveOffline(isOffline);
  }, [isOffline]);

  return (
    <AppStoreContext.Provider
      value={{
        workspaceReady,
        scenario,
        setScenario,
        usingSampleData,
        completeBusinessSetup,
        reopenSetup,
        switchUseCase,
        darkMode,
        setDarkMode,
        assistant,
        setAssistant,
        randomizeAssistantAvatar,
        policy,
        setPolicy,
        documents,
        setDocuments,
        connections,
        setConnections,
        apiKeys,
        setApiKeys,
        customTools,
        setCustomTools,
        team,
        setTeam,
        activityLog,
        addActivity,
        chatThreads,
        activeThreadId: resolvedActiveThreadId,
        activeThread: resolvedActiveThread,
        createNewThread,
        selectThread,
        deleteThread,
        updateThreadMessages,
        setThreadOrigin,
        clearThread,
        deviceStatus,
        refreshDeviceStatus,
        isOffline,
        setSimulatedOffline,
        toast,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </AppStoreContext.Provider>
  );
}

export function useAppStore(): AppStoreValue {
  const ctx = useContext(AppStoreContext);
  if (!ctx) {
    throw new Error('useAppStore() must be used inside an <AppStoreProvider>.');
  }
  return ctx;
}
