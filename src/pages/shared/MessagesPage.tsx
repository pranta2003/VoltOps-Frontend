import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Layout } from "../../components/Layout";
import { useAuth } from "../../context/AuthContext";
import {
  messageService,
  MessageContact,
  MessageConversation,
  DirectMessage,
  formatMessageRoleLabel,
  filterAllowedMessageContacts,
} from "../../services/messageService";
import { Role } from "../../types";
import {
  SendIcon,
  SearchIcon,
  XIcon,
  RefreshCwIcon,
  MessageSquareIcon,
  AlertTriangleIcon,
  ChevronRightIcon,
} from "../../components/Icons";

function getInitials(name?: string): string {
  if (!name) return "VO";
  return name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();
}

function getRolePillClasses(role: Role | string): string {
  switch (String(role).toUpperCase()) {
    case "DISPATCHER":
      return "bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-300 dark:border-emerald-500/30";
    case "ADMIN":
      return "bg-purple-50 text-purple-800 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30";
    case "TECHNICIAN":
      return "bg-cyan-50 text-cyan-800 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30";
    case "CUSTOMER":
    default:
      return "bg-slate-100 text-slate-700 border-slate-300 dark:bg-zinc-800 dark:text-zinc-300 dark:border-white/10";
  }
}

function formatMessageTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function MessagesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const paramWith = searchParams.get("with");
  const paramRef = searchParams.get("ref");

  const [contacts, setContacts] = useState<MessageContact[]>([]);
  const [conversations, setConversations] = useState<MessageConversation[]>([]);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(paramWith);
  const [activeRef, setActiveRef] = useState<string>(paramRef || "");
  const [messages, setMessages] = useState<DirectMessage[]>([]);

  const [showContactsPicker, setShowContactsPicker] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [draftText, setDraftText] = useState("");

  const [isLoadingInbox, setIsLoadingInbox] = useState(true);
  const [isLoadingThread, setIsLoadingThread] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  // Keep selectedUserId and activeRef synced if query params change (e.g. clicking a notification)
  useEffect(() => {
    if (paramWith) {
      setSelectedUserId(paramWith);
      setShowContactsPicker(false);
    }
    if (paramRef) {
      setActiveRef(paramRef);
    }
  }, [paramWith, paramRef]);

  const loadInbox = useCallback(
    async (silent = false) => {
      if (!silent) setIsLoadingInbox(true);
      try {
        const [rawContacts, rawConversations] = await Promise.all([
          messageService.getContacts(user?.role, user?.id),
          messageService.getConversations(),
        ]);
        const allowedContacts = filterAllowedMessageContacts(user?.role, rawContacts, user?.id);
        setContacts(allowedContacts);
        setConversations(rawConversations);
        setError(null);

        // If navigated with ?ref=... but no explicit ?with=..., default to first Dispatcher contact
        if (!paramWith && !selectedUserId && paramRef && allowedContacts.length > 0) {
          const defaultDispatcher =
            allowedContacts.find((c) => c.role === "DISPATCHER") || allowedContacts[0];
          if (defaultDispatcher) {
            setSelectedUserId(defaultDispatcher.id);
          }
        }
      } catch (err: any) {
        if (!silent) setError(err?.message || "Failed to load messages.");
      } finally {
        if (!silent) setIsLoadingInbox(false);
      }
    },
    [user?.role, user?.id, paramWith, paramRef, selectedUserId]
  );

  const loadThread = useCallback(
    async (peerId: string, silent = false) => {
      if (!peerId) return;
      if (!silent) setIsLoadingThread(true);
      try {
        const thread = await messageService.getThread(peerId);
        setMessages(thread);
        setError(null);

        // Mark thread read if any incoming unread messages exist
        const hasUnread = thread.some((m) => m.senderId === peerId && !m.read);
        const convUnread = conversations.find((c) => c.userId === peerId)?.unreadCount ?? 0;
        if (hasUnread || convUnread > 0) {
          await messageService.markThreadRead(peerId);
          setConversations((prev) =>
            prev.map((c) => (c.userId === peerId ? { ...c, unreadCount: 0 } : c))
          );
        }
      } catch (err: any) {
        if (!silent) setError(err?.message || "Failed to load conversation.");
      } finally {
        if (!silent) setIsLoadingThread(false);
      }
    },
    [conversations]
  );

  useEffect(() => {
    loadInbox();
  }, [loadInbox]);

  useEffect(() => {
    if (selectedUserId) {
      loadThread(selectedUserId);
    } else {
      setMessages([]);
    }
  }, [selectedUserId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll thread on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length, selectedUserId]);

  // 8s polling fallback while tab is visible + immediate refresh on visibilitychange
  useEffect(() => {
    const refreshActive = () => {
      if (typeof document !== "undefined" && document.visibilityState !== "visible") return;
      loadInbox(true);
      if (selectedUserId) {
        loadThread(selectedUserId, true);
      }
    };

    const timer = setInterval(refreshActive, 8000);
    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        refreshActive();
      }
    };
    document.addEventListener("visibilitychange", onVisibility);

    // Optional Socket.io listener if a socket client is attached globally
    const globalSocket = (window as any).__voltopsSocket;
    const onSocketMessage = () => refreshActive();
    if (globalSocket && typeof globalSocket.on === "function") {
      globalSocket.on("message:new", onSocketMessage);
      globalSocket.on("message:received", onSocketMessage);
    }

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      if (globalSocket && typeof globalSocket.off === "function") {
        globalSocket.off("message:new", onSocketMessage);
        globalSocket.off("message:received", onSocketMessage);
      }
    };
  }, [loadInbox, loadThread, selectedUserId]);

  const selectedContact: MessageContact | null = useMemo(() => {
    if (!selectedUserId) return null;
    const fromConv = conversations.find((c) => c.userId === selectedUserId)?.user;
    if (fromConv) return fromConv;
    const fromContact = contacts.find((c) => c.id === selectedUserId);
    if (fromContact) return fromContact;
    return {
      id: selectedUserId,
      name: "Direct Conversation",
      role: user?.role === "CUSTOMER" || user?.role === "TECHNICIAN" ? "DISPATCHER" : "CUSTOMER",
    };
  }, [selectedUserId, conversations, contacts, user?.role]);

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = conversations.filter((c) =>
      filterAllowedMessageContacts(user?.role, [c.user], user?.id).length > 0
    );
    if (!q) return list;
    return list.filter(
      (c) =>
        c.user.name.toLowerCase().includes(q) ||
        formatMessageRoleLabel(c.user.role).toLowerCase().includes(q) ||
        (c.lastMessage?.body || "").toLowerCase().includes(q)
    );
  }, [conversations, searchQuery, user?.role, user?.id]);

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        formatMessageRoleLabel(c.role).toLowerCase().includes(q) ||
        (c.company || "").toLowerCase().includes(q) ||
        (c.hub || "").toLowerCase().includes(q)
    );
  }, [contacts, searchQuery]);

  const handleSelectPeer = (peerId: string) => {
    setSelectedUserId(peerId);
    setShowContactsPicker(false);
    const next = new URLSearchParams(searchParams);
    next.set("with", peerId);
    if (!activeRef) next.delete("ref");
    setSearchParams(next, { replace: true });
    setTimeout(() => inputRef.current?.focus(), 60);
  };

  const handleSend = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = draftText.trim();
    if (!text || !selectedUserId || isSending) return;

    setIsSending(true);
    setError(null);
    try {
      const sent = await messageService.sendMessage({
        recipientId: selectedUserId,
        body: text,
        referenceCode: activeRef.trim() || undefined,
      });
      setMessages((prev) => [...prev, sent]);
      setDraftText("");
      if (activeRef) {
        setActiveRef("");
        const next = new URLSearchParams(searchParams);
        next.delete("ref");
        setSearchParams(next, { replace: true });
      }
      await loadInbox(true);
    } catch (err: any) {
      setError(err?.message || "Failed to send message.");
    } finally {
      setIsSending(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <Layout
      title="Messages"
      action={
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowContactsPicker((v) => !v)}
            className="px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:text-zinc-950 dark:hover:bg-[#34d399] transition-all shadow-xs"
          >
            {showContactsPicker ? "View Conversations" : "+ New Message"}
          </button>
          <button
            type="button"
            onClick={() => {
              loadInbox();
              if (selectedUserId) loadThread(selectedUserId);
            }}
            aria-label="Refresh messages"
            title="Refresh messages"
            className="p-2 rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-700 dark:text-zinc-300 hover:text-slate-950 dark:hover:text-white transition-all shadow-xs"
          >
            <RefreshCwIcon size={14} className={isLoadingInbox ? "animate-spin text-[#10b981]" : ""} />
          </button>
        </div>
      }
    >
      <div className="space-y-3 pb-6">
        {error && (
          <div className="p-3 rounded-xl border border-rose-300 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/20 text-xs text-rose-800 dark:text-rose-300 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <AlertTriangleIcon size={14} className="shrink-0" />
              <span>{error}</span>
            </div>
            <button type="button" onClick={() => setError(null)} className="p-0.5">
              <XIcon size={13} />
            </button>
          </div>
        )}

        {/* Split Inbox Shell */}
        <div className="rounded-xl border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 shadow-md dark:shadow-none overflow-hidden flex flex-col md:flex-row h-[calc(100vh-11rem)] min-h-[500px]">
          {/* ── Left Column: Conversations & Allowed Contacts Picker ─────── */}
          <aside
            className={`w-full md:w-80 lg:w-[340px] shrink-0 border-b md:border-b-0 md:border-r border-slate-200 dark:border-white/10 flex flex-col bg-slate-50/70 dark:bg-zinc-950/50 ${
              selectedUserId ? "hidden md:flex" : "flex flex-1 md:flex-initial"
            }`}
          >
            {/* Search & Mode Toggle */}
            <div className="p-3 border-b border-slate-200 dark:border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-zinc-100">
                  {showContactsPicker ? "Select Recipient" : "Conversations"}
                </span>
                <button
                  type="button"
                  onClick={() => setShowContactsPicker((v) => !v)}
                  className="text-[11px] font-bold text-emerald-700 dark:text-[#10b981] hover:underline"
                >
                  {showContactsPicker ? "Back to Inbox" : "New Message"}
                </button>
              </div>

              <div className="relative">
                <SearchIcon size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={showContactsPicker ? "Search allowed contacts..." : "Search conversations..."}
                  className="w-full pl-8 pr-7 py-2 rounded-lg text-xs border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-950 dark:text-zinc-50 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200"
                  >
                    <XIcon size={12} />
                  </button>
                )}
              </div>
            </div>

            {/* List Area */}
            <div className="flex-1 overflow-y-auto divide-y divide-slate-200/80 dark:divide-white/5">
              {isLoadingInbox ? (
                <div className="p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                  Loading inbox...
                </div>
              ) : showContactsPicker ? (
                filteredContacts.length === 0 ? (
                  <div className="p-8 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No allowed contacts available.
                  </div>
                ) : (
                  filteredContacts.map((contact) => (
                    <button
                      key={contact.id}
                      type="button"
                      onClick={() => handleSelectPeer(contact.id)}
                      className="w-full text-left p-3 flex items-center justify-between gap-2.5 hover:bg-emerald-50/70 dark:hover:bg-zinc-800/60 transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                          {getInitials(contact.name)}
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-bold text-slate-950 dark:text-zinc-50 truncate">
                              {contact.name}
                            </span>
                            <span
                              className={`px-1.5 py-0.2 rounded-full text-[10px] font-semibold border ${getRolePillClasses(
                                contact.role
                              )}`}
                            >
                              {formatMessageRoleLabel(contact.role)}
                            </span>
                          </div>
                          {(contact.hub || contact.company) && (
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 truncate mt-0.5">
                              {contact.hub || contact.company}
                            </div>
                          )}
                        </div>
                      </div>
                      <ChevronRightIcon size={14} className="text-slate-400 shrink-0" />
                    </button>
                  ))
                )
              ) : filteredConversations.length === 0 ? (
                <div className="p-6 text-center space-y-3">
                  <MessageSquareIcon size={22} className="mx-auto text-slate-400 dark:text-zinc-500" />
                  <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                    No conversations yet
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowContactsPicker(true)}
                    className="px-3.5 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-[#10b981] dark:text-zinc-950 transition-all"
                  >
                    New Message
                  </button>
                </div>
              ) : (
                filteredConversations.map((conv) => {
                  const isActive = selectedUserId === conv.userId;
                  return (
                    <button
                      key={conv.userId}
                      type="button"
                      onClick={() => handleSelectPeer(conv.userId)}
                      className={`w-full text-left p-3 flex items-start gap-2.5 transition-colors ${
                        isActive
                          ? "bg-emerald-50 dark:bg-emerald-500/10 border-l-4 border-l-emerald-500"
                          : "hover:bg-slate-100/80 dark:hover:bg-zinc-800/50"
                      }`}
                    >
                      <div className="w-9 h-9 rounded-lg bg-slate-200 text-slate-800 dark:bg-zinc-800 dark:text-zinc-200 font-bold text-xs flex items-center justify-center shrink-0">
                        {getInitials(conv.user.name)}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="text-xs font-bold text-slate-950 dark:text-zinc-50 truncate">
                            {conv.user.name}
                          </span>
                          {conv.lastMessage?.createdAt && (
                            <span className="text-[10px] text-slate-500 dark:text-zinc-400 shrink-0 tabular-nums">
                              {formatMessageTime(conv.lastMessage.createdAt)}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center justify-between gap-2 mt-1">
                          <span
                            className={`px-1.5 py-0.2 rounded-full text-[9px] font-semibold border shrink-0 ${getRolePillClasses(
                              conv.user.role
                            )}`}
                          >
                            {formatMessageRoleLabel(conv.user.role)}
                          </span>
                          {conv.unreadCount > 0 && (
                            <span className="px-1.5 py-0.2 rounded-full text-[10px] font-bold bg-[#10b981] text-[#06090e] tabular-nums">
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>
                        {conv.lastMessage?.body && (
                          <p className="text-[11px] text-slate-600 dark:text-zinc-400 truncate mt-1">
                            {conv.lastMessage.body}
                          </p>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>

          {/* ── Right Column: Active Chat Thread ─────────────────────────── */}
          <section
            className={`flex-1 flex flex-col min-w-0 bg-white dark:bg-zinc-900 ${
              selectedUserId ? "flex" : "hidden md:flex"
            }`}
          >
            {!selectedContact ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center space-y-3">
                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-[#10b981] flex items-center justify-center">
                  <MessageSquareIcon size={22} />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-bold text-slate-950 dark:text-zinc-50">
                    Direct Operational Messaging
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-xs">
                    Select a conversation on the left or click New Message to message an authorized contact.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowContactsPicker(true)}
                  className="px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 dark:bg-[#10b981] dark:text-zinc-950 transition-all"
                >
                  New Message
                </button>
              </div>
            ) : (
              <>
                {/* Thread Header */}
                <div className="px-4 py-3 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-3 bg-slate-50/50 dark:bg-zinc-950/40">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      type="button"
                      onClick={() => setSelectedUserId(null)}
                      className="md:hidden px-2 py-1 rounded-lg border border-slate-300 dark:border-white/10 text-xs font-semibold text-slate-700 dark:text-zinc-300"
                    >
                      Back
                    </button>
                    <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300 font-bold text-xs flex items-center justify-center shrink-0">
                      {getInitials(selectedContact.name)}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-xs sm:text-sm font-bold text-slate-950 dark:text-zinc-50 truncate">
                          {selectedContact.name}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${getRolePillClasses(
                            selectedContact.role
                          )}`}
                        >
                          {formatMessageRoleLabel(selectedContact.role)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {activeRef && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-mono font-bold bg-cyan-50 text-cyan-800 border border-cyan-300 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30 shrink-0">
                      <span>{activeRef}</span>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveRef("");
                          const next = new URLSearchParams(searchParams);
                          next.delete("ref");
                          setSearchParams(next, { replace: true });
                        }}
                        aria-label="Clear reference tag"
                        className="hover:opacity-75"
                      >
                        <XIcon size={11} />
                      </button>
                    </span>
                  )}
                </div>

                {/* Messages Scroll Area */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                  {isLoadingThread ? (
                    <div className="py-10 text-center text-xs text-slate-500 dark:text-zinc-400">
                      Loading messages...
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="py-12 text-center text-xs text-slate-500 dark:text-zinc-400">
                      No messages yet. Send a message below to start the conversation.
                    </div>
                  ) : (
                    messages.map((msg) => {
                      const isMine = msg.senderId === user?.id;
                      return (
                        <div
                          key={msg.id}
                          className={`flex flex-col ${isMine ? "items-end" : "items-start"}`}
                        >
                          <div
                            className={`max-w-[82%] sm:max-w-[70%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed shadow-xs ${
                              isMine
                                ? "bg-emerald-600 text-white rounded-br-sm"
                                : "bg-slate-100 text-slate-900 border border-slate-200 dark:bg-zinc-800 dark:text-zinc-100 dark:border-white/10 rounded-bl-sm"
                            }`}
                          >
                            {msg.referenceCode && (
                              <div
                                className={`inline-block mb-1 px-1.5 py-0.5 rounded font-mono text-[10px] font-bold ${
                                  isMine
                                    ? "bg-white/20 text-white"
                                    : "bg-cyan-50 text-cyan-800 dark:bg-cyan-500/20 dark:text-cyan-300"
                                }`}
                              >
                                {msg.referenceCode}
                              </div>
                            )}
                            <p className="whitespace-pre-wrap break-words">{msg.body}</p>
                          </div>
                          <span className="text-[10px] text-slate-500 dark:text-zinc-400 mt-1 px-1 tabular-nums">
                            {formatMessageTime(msg.createdAt)}
                          </span>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {/* Composer */}
                <form
                  onSubmit={handleSend}
                  className="p-3 border-t border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-zinc-950/50 space-y-2"
                >
                  {activeRef && (
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-zinc-400">
                      <span>Attaching reference:</span>
                      <span className="font-mono font-bold px-1.5 py-0.5 rounded bg-cyan-50 text-cyan-800 border border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30">
                        {activeRef}
                      </span>
                    </div>
                  )}
                  <div className="flex items-end gap-2">
                    <textarea
                      ref={inputRef}
                      rows={1}
                      value={draftText}
                      onChange={(e) => setDraftText(e.target.value)}
                      onKeyDown={handleKeyDown}
                      placeholder={`Message ${selectedContact.name}...`}
                      className="flex-1 resize-none px-3.5 py-2.5 rounded-xl text-xs border border-slate-300 dark:border-white/10 bg-white dark:bg-zinc-900 text-slate-950 dark:text-zinc-50 placeholder:text-slate-400 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="submit"
                      disabled={!draftText.trim() || isSending}
                      aria-label="Send message"
                      className="px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white dark:bg-[#10b981] dark:text-zinc-950 dark:hover:bg-[#34d399] disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-xs flex items-center gap-1.5 shrink-0"
                    >
                      <SendIcon size={13} />
                      <span>{isSending ? "Sending..." : "Send"}</span>
                    </button>
                  </div>
                </form>
              </>
            )}
          </section>
        </div>
      </div>
    </Layout>
  );
}
export default MessagesPage;
