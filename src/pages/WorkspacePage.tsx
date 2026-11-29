import { useEffect, useState } from 'react';
import { AccountChip } from '../components/AccountChip';
import { Avatar } from '../components/Avatar';
import { ChatWorkspace } from '../components/ChatWorkspace';
import { EntrySetupPage } from '../components/EntrySetupPage';
import { ActionLogPanel } from '../components/ActionLogPanel';
import {
  BuildingIcon,
  ChatThreadIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  FileIcon,
  MessageIcon,
  MoonIcon,
  NewChatIcon,
  PlugIcon,
  SidebarIcon,
  SlidersIcon,
  SunIcon,
  TerminalIcon,
  TrashIcon,
  UsersIcon,
} from '../components/Icons';
import { FilesPanel } from '../components/SinglePage/FilesPanel';
import { scrollToAnchor, takePanelIntent } from '../state/panelIntent';
import { McpPanel } from '../components/SinglePage/McpPanel';
import { RulesPanel } from '../components/SinglePage/RulesPanel';
import { TeamPanel } from '../components/SinglePage/TeamPanel';
import { Toast } from '../components/Toast';
import { useAi } from '../services/ai/AiProvider';
import { useAppStore } from '../state/AppStore';

type SidePanelTab = 'files' | 'rules' | 'mcp' | 'team' | 'actions';
type ActiveView = 'ask' | SidePanelTab;

const SIDE_TABS: { id: SidePanelTab; label: string; icon: typeof FileIcon }[] = [
  { id: 'actions', label: 'Actions', icon: PlugIcon },
  { id: 'files', label: 'Files', icon: FileIcon },
  { id: 'rules', label: 'Rules', icon: SlidersIcon },
  { id: 'mcp', label: 'MCP', icon: TerminalIcon },
  { id: 'team', label: 'Team', icon: UsersIcon },
];

export function WorkspacePage() {
  const ai = useAi();
  useEffect(() => {
    void ai.warmup();
  }, [ai]);
  const {
    workspaceReady,
    switchUseCase,
    darkMode,
    setDarkMode,
    assistant,
    documents,
    team,
    deviceStatus,
    isOffline,
    chatThreads,
    activeThreadId,
    createNewThread,
    selectThread,
    deleteThread,
  } = useAppStore();

  const [activeView, setActiveView] = useState<ActiveView>('ask');
  const [sideTab, setSideTab] = useState<SidePanelTab>('files');
  const [inspectorOpen, setInspectorOpen] = useState(true);
  const [navCollapsed, setNavCollapsed] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [threadsExpanded, setThreadsExpanded] = useState(true);
  const [queuedMentionDocId, setQueuedMentionDocId] = useState<string | null>(null);

  useEffect(() => {
    if (!mobileNavOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileNavOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [mobileNavOpen]);

  // The setup page footer can ask for a panel; open it as soon as the workspace exists.
  useEffect(() => {
    if (!workspaceReady) return;
    const intent = takePanelIntent();
    if (!intent) return;
    setSideTab(intent.panel);
    setActiveView(intent.panel);
    setInspectorOpen(true);
    if (intent.anchor) scrollToAnchor(intent.anchor);
  }, [workspaceReady]);

  // Entry page: clean chat-only UI to set up the business and custom assistant
  if (!workspaceReady) {
    return <EntrySetupPage />;
  }

  const ownerName = team[0]?.name ?? 'Workspace Owner';

  const selectChat = () => {
    setActiveView('ask');
    setMobileNavOpen(false);
  };

  const handleOpenThread = (threadId: string) => {
    selectThread(threadId);
    setActiveView('ask');
    setMobileNavOpen(false);
  };

  const selectPanel = (tab: SidePanelTab, anchor?: string) => {
    setSideTab(tab);
    setActiveView(tab);
    setInspectorOpen(true);
    setMobileNavOpen(false);
    if (anchor) scrollToAnchor(anchor);
  };

  const handleNewChat = () => {
    createNewThread();
    setThreadsExpanded(true);
    setActiveView('ask');
    setMobileNavOpen(false);
  };

  const handleMentionFile = (docId: string) => {
    setQueuedMentionDocId(docId);
    setActiveView('ask');
    setMobileNavOpen(false);
  };

  const renderPanelContent = (tab: SidePanelTab) => {
    switch (tab) {
      case 'actions':
        return <ActionLogPanel />;
      case 'files':
        return (
          <FilesPanel
            onOpenMcp={() => selectPanel('mcp')}
            onMentionFile={handleMentionFile}
          />
        );
      case 'rules':
        return <RulesPanel />;
      case 'mcp':
        return <McpPanel />;
      case 'team':
        return <TeamPanel />;
    }
  };

  const renderSideNavItems = (collapsed: boolean) => (
    <>
      <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto pr-0.5">
        {/* Astryx Brand Lockup + Collapse Toggle */}
        <div
          className={`flex items-center shrink-0 ${
            collapsed ? 'justify-center px-1' : 'justify-between px-2'
          } pt-1 gap-2`}
        >
          {!collapsed && (
            <div className="flex items-center min-w-0">
              <div className="min-w-0">
                <p
                  className="font-sans text-sm font-bold tracking-tight text-ink leading-tight truncate"
                  translate="no"
                >
                  Plugdin
                </p>
                <p className="text-xs text-smoke truncate leading-tight">
                  {assistant.companyName}
                </p>
              </div>
            </div>
          )}

          {/* Desktop/Tablet Collapse Button */}
          <button
            type="button"
            onClick={() => setNavCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand side navigation' : 'Collapse side navigation'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="hidden sm:inline-flex btn-press items-center justify-center h-8 w-8 rounded-lg text-muted hover:text-ink hover:bg-graphite/70 bg-transparent border-0 cursor-pointer shrink-0"
          >
            <SidebarIcon size={17} filled={!collapsed} />
          </button>

          {/* Mobile Drawer Close Button */}
          <button
            type="button"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigation menu"
            className="sm:hidden btn-press inline-flex items-center justify-center h-9 w-9 rounded-lg text-muted hover:text-ink hover:bg-graphite/70 bg-transparent border-0 cursor-pointer shrink-0"
          >
            <CloseIcon size={17} />
          </button>
        </div>

        {/* Astryx New Chat Action */}
        <div className="px-1 shrink-0">
          <button
            type="button"
            onClick={handleNewChat}
            title={collapsed ? `New chat with ${assistant.name}` : undefined}
            aria-label={collapsed ? `New chat with ${assistant.name}` : undefined}
            className={`astryx-nav-item w-full min-h-[38px] bg-surface border border-hairline hover:border-edge text-sm font-medium text-ink flex items-center cursor-pointer shadow-[0_1px_2px_rgba(0,0,0,0.03)] ${
              collapsed ? 'justify-center px-0' : 'gap-2.5 px-3'
            }`}
          >
            <NewChatIcon size={16} />
            {!collapsed && <span className="truncate">New chat</span>}
          </button>
        </div>

        {/* Astryx Nested Chat Tree under Custom Agent Name ("Ask {assistant.name}") */}
        <div className="space-y-1 px-1">
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={selectChat}
              title={collapsed ? `Ask ${assistant.name}` : undefined}
              aria-label={collapsed ? `Ask ${assistant.name}` : undefined}
              aria-current={activeView === 'ask' ? 'page' : undefined}
              className={`astryx-nav-item flex-1 min-w-0 min-h-[36px] flex items-center text-sm cursor-pointer ${
                collapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5 text-left'
              } ${
                activeView === 'ask'
                  ? 'astryx-nav-item-active font-medium'
                  : 'bg-transparent text-muted hover:bg-graphite/60 hover:text-ink font-normal'
              }`}
            >
              <MessageIcon size={17} filled={activeView === 'ask'} className="shrink-0" />
              {!collapsed && (
                <span className="truncate">
                  Ask <span translate="no">{assistant.name}</span>
                </span>
              )}
            </button>

            {!collapsed && (
              <button
                type="button"
                onClick={() => setThreadsExpanded((v) => !v)}
                aria-label={
                  threadsExpanded
                    ? `Collapse chats with ${assistant.name}`
                    : `Expand chats with ${assistant.name}`
                }
                aria-expanded={threadsExpanded}
                className="btn-press inline-flex items-center justify-center h-8 w-7 rounded-lg text-smoke hover:text-ink hover:bg-graphite/60 bg-transparent border-0 cursor-pointer shrink-0"
              >
                {threadsExpanded ? (
                  <ChevronDownIcon size={12} />
                ) : (
                  <ChevronRightIcon size={12} />
                )}
              </button>
            )}
          </div>

          {/* Nested Chat History Items directly under Ask {assistant.name} */}
          {!collapsed && threadsExpanded && (
            <div
              role="list"
              aria-label={`Chats with ${assistant.name}`}
              className="ml-[17px] pl-2.5 border-l border-hairline space-y-0.5 py-0.5"
            >
              {chatThreads.map((thread) => {
                const isCurrentThread = activeView === 'ask' && thread.id === activeThreadId;
                return (
                  <div
                    key={thread.id}
                    role="listitem"
                    className="group relative flex items-center gap-1"
                  >
                    <button
                      type="button"
                      onClick={() => handleOpenThread(thread.id)}
                      aria-current={isCurrentThread ? 'true' : undefined}
                      className={`astryx-nav-item flex-1 min-w-0 min-h-[32px] px-2 flex items-center gap-2 text-left text-[13px] cursor-pointer ${
                        isCurrentThread
                          ? 'bg-graphite text-ink font-medium'
                          : 'bg-transparent text-muted hover:bg-graphite/55 hover:text-ink font-normal'
                      }`}
                    >
                      <ChatThreadIcon
                        size={14}
                        filled={isCurrentThread}
                        className="shrink-0 opacity-80"
                      />
                      <span className="truncate flex-1">{thread.title}</span>
                    </button>

                    {chatThreads.length > 1 && (
                      <button
                        type="button"
                        onClick={() => deleteThread(thread.id)}
                        aria-label={`Delete chat ${thread.title}`}
                        title="Delete chat"
                        className="opacity-0 group-hover:opacity-100 focus-visible:opacity-100 inline-flex items-center justify-center h-7 w-7 rounded-lg text-smoke hover:text-danger hover:bg-ember-hush bg-transparent border-0 cursor-pointer shrink-0 transition-opacity"
                      >
                        <TrashIcon size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Astryx Workspace Navigation Section */}
        <div data-tour="nav" className="space-y-0.5 px-1 pt-1">
          {!collapsed && (
            <p className="px-2.5 pb-1 text-xs font-medium text-smoke">Workspace</p>
          )}
          {SIDE_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeView === tab.id;
            const count =
              tab.id === 'files'
                ? documents.length
                : tab.id === 'team'
                  ? team.length
                  : null;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectPanel(tab.id)}
                title={collapsed ? tab.label : undefined}
                aria-label={collapsed ? tab.label : undefined}
                aria-current={active ? 'page' : undefined}
                className={`astryx-nav-item w-full min-h-[36px] flex items-center text-sm cursor-pointer ${
                  collapsed ? 'justify-center px-0' : 'gap-2.5 px-2.5 text-left'
                } ${
                  active
                    ? 'astryx-nav-item-active font-medium'
                    : 'bg-transparent text-muted hover:bg-graphite/60 hover:text-ink font-normal'
                }`}
              >
                <Icon size={17} filled={active} className="shrink-0" />
                {!collapsed && (
                  <>
                    <span className="truncate flex-1">{tab.label}</span>
                    {count !== null && (
                      <span className="text-xs font-mono text-smoke tabular-nums shrink-0">
                        {count}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Astryx SideNav Footer: Switch/New Business + Profile Avatar + Theme Toggle */}
      <div className="shrink-0 px-1 pt-2.5 border-t border-hairline space-y-2">
        {!collapsed && (
          <div className="px-0.5">
            <AccountChip />
          </div>
        )}
        {collapsed && (
          <div className="flex justify-center">
            <AccountChip compact />
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            setMobileNavOpen(false);
            switchUseCase();
          }}
          title={collapsed ? 'Switch use case' : undefined}
          aria-label="Switch use case"
          className={`astryx-nav-item w-full min-h-[34px] text-xs font-medium text-muted hover:text-ink hover:bg-graphite/60 bg-transparent flex items-center cursor-pointer ${
            collapsed ? 'justify-center px-0' : 'gap-2 px-2.5'
          }`}
        >
          <BuildingIcon size={15} className="shrink-0" />
          {!collapsed && <span className="truncate">Switch use case</span>}
        </button>

        <div
          className={`flex items-center ${
            collapsed ? 'flex-col gap-2' : 'justify-between gap-2 px-1.5 py-1'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Avatar
              name={ownerName}
              size="sm"
              status={isOffline ? 'offline' : 'online'}
            />
            {!collapsed && (
              <div className="min-w-0">
                <p className="text-xs font-semibold text-ink truncate leading-tight">
                  {ownerName}
                </p>
                <p className="text-[11px] font-mono text-smoke truncate leading-tight tabular-nums">
                  {ai.engineLabel} · {deviceStatus.detail}
                  {isOffline ? ' · Offline' : ''}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            title={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="btn-press inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted hover:text-ink hover:bg-graphite/70 bg-transparent border-0 cursor-pointer shrink-0"
          >
            {darkMode ? <SunIcon size={16} filled /> : <MoonIcon size={16} filled />}
          </button>
        </div>
      </div>
    </>
  );

  return (
    <div className="app-shell relative bg-ground text-ink flex flex-col sm:flex-row sm:p-2.5 sm:gap-2.5">
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      {/* Compact Mobile Header (< 640px) with Left SideNav Drawer Trigger */}
      <header className="sm:hidden sticky top-0 z-30 h-12 shrink-0 bg-surface border-b border-hairline px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <button
            type="button"
            onClick={() => setMobileNavOpen(true)}
            aria-label="Open side navigation"
            aria-expanded={mobileNavOpen}
            className="btn-press inline-flex items-center justify-center h-9 w-9 rounded-lg text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer shrink-0"
          >
            <SidebarIcon size={19} filled={mobileNavOpen} />
          </button>
          <span
            className="font-sans text-sm font-bold tracking-tight text-ink whitespace-nowrap shrink-0"
            translate="no"
          >
            Plugdin
          </span>
          <span aria-hidden="true" className="text-edge">
            /
          </span>
          <span className="text-xs text-muted truncate">
            {activeView === 'ask'
              ? `Ask ${assistant.name}`
              : SIDE_TABS.find((t) => t.id === activeView)?.label}
          </span>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <AccountChip />
          <button
            type="button"
            onClick={() => setDarkMode((d) => !d)}
            aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
            className="btn-press inline-flex items-center justify-center h-9 w-9 rounded-lg text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer shrink-0"
          >
            {darkMode ? <SunIcon size={17} filled /> : <MoonIcon size={17} filled />}
          </button>
        </div>
      </header>

      {/* Mobile Slide-Over Left SideNav Drawer (< 640px) */}
      {mobileNavOpen && (
        <div
          className="sm:hidden fixed inset-0 z-50 flex bg-void-black/40 backdrop-blur-[2px]"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <nav
            aria-label="Workspace navigation"
            className="w-[268px] max-w-[84vw] h-full bg-ground border-r border-hairline p-3 flex flex-col justify-between gap-3 safe-sheet-bottom"
          >
            {renderSideNavItems(false)}
          </nav>
        </div>
      )}

      {/* Persistent Collapsible Astryx SideNav (>= 640px) */}
      <nav
        aria-label="Workspace navigation"
        className={`hidden sm:flex flex-col shrink-0 py-1.5 px-1 justify-between gap-3 select-none ${
          navCollapsed ? 'w-[60px]' : 'w-[244px]'
        }`}
      >
        {renderSideNavItems(navCollapsed)}
      </nav>

      {/* Main Content Area: Elevated Astryx Surface Canvas + Side-by-Side Panel on Wide Desktop */}
      <main
        id="main-content"
        tabIndex={-1}
        className="flex-1 flex flex-col xl:flex-row min-h-0 xl:gap-2.5 min-w-0"
      >
        {/* Center Astryx AI Chat Canvas */}
        <section
          aria-label="Assistant chat"
          className={`${
            activeView === 'ask' ? 'flex' : 'hidden'
          } relative xl:flex flex-1 flex-col min-w-0 min-h-0 bg-surface sm:rounded-2xl sm:border sm:border-hairline overflow-hidden`}
        >
          <ChatWorkspace
            inspectorOpen={inspectorOpen}
            onToggleInspector={() => setInspectorOpen((v) => !v)}
            queuedMentionDocId={queuedMentionDocId}
            onConsumeQueuedMention={() => setQueuedMentionDocId(null)}
            onOpenPanel={selectPanel}
          />
        </section>

        {/* Right Side-by-Side Workspace Panel */}
        <aside
          aria-label="Files, routing rules, MCP, and team"
          className={`${activeView !== 'ask' ? 'flex' : 'hidden'} ${
            inspectorOpen ? 'xl:flex' : 'xl:hidden'
          } relative flex-col flex-1 xl:flex-none min-w-0 min-h-0 xl:w-[392px] xl:shrink-0 bg-surface sm:rounded-2xl sm:border sm:border-hairline overflow-hidden`}
        >
          {/* Panel Header Tabs */}
          <div className="flex items-center justify-between gap-2 px-3 h-12 shrink-0 border-b border-hairline">
            <div role="tablist" aria-label="Workspace panels" className="flex items-center gap-0.5 overflow-x-auto">
              {SIDE_TABS.map((tab) => {
                const Icon = tab.icon;
                const active = sideTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => selectPanel(tab.id)}
                    className={`btn-press inline-flex items-center gap-1.5 min-h-[32px] px-2.5 rounded-lg text-xs cursor-pointer border-0 whitespace-nowrap shrink-0 ${
                      active
                        ? 'bg-graphite text-ink font-semibold'
                        : 'bg-transparent text-muted hover:text-ink hover:bg-subtle font-medium'
                    }`}
                  >
                    <Icon size={14} filled={active} />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => {
                setInspectorOpen(false);
                setActiveView('ask');
              }}
              aria-label="Close panel"
              className="btn-press inline-flex items-center justify-center h-8 w-8 rounded-lg text-muted hover:text-ink hover:bg-subtle bg-transparent border-0 cursor-pointer shrink-0"
            >
              <CloseIcon size={15} />
            </button>
          </div>

          <div className="chat-scroll relative px-4 sm:px-5 py-4">
            {renderPanelContent(sideTab)}
          </div>
        </aside>
      </main>

      <Toast />
    </div>
  );
}
