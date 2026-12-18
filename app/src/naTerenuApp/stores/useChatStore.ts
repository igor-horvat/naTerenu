import { create } from 'zustand';
import type { ChatConversation, ChatMessage, ChatReadMark } from '@library/services/chatService';

/**
 * "Poruke" (task 18; weAndMe's useMessagesStore on the club): the conversations I am in, the open thread and the two
 * counters the socket bumps -- `revision` (the LIST re-reads: unread counts, a conversation added or gone, a roster change)
 * and `threadRevision` (the OPEN thread re-reads its newest page: a deletion, a vote, a reaction, a read mark). A new text
 * message from the socket is appended straight away.
 *
 * NOT PERSISTED, on purpose: a chat with children's names in it is not left on a phone's disk or in a browser's storage
 * (the API is the copy; a sign-out clears this store anyway -- utils/clearAllAppData.ts).
 */
interface ChatState {
    conversations: ChatConversation[];
    /** "Moje" mode's filter per club (0 = every club); "Klub" mode always shows the active club's. */
    clubFilter: number;
    messages: ChatMessage[];
    openConversationID: number | null;
    reads: ChatReadMark[];
    /** Somebody typing in the open thread: user -> until (ms). */
    typing: Record<number, number>;
    revision: number;
    threadRevision: number;
    /** A conversation to open as soon as "Poruke" shows (an alert, a push, "Poruka igraču i roditeljima" from a member's page). */
    pendingOpen: number | null;
    setConversations: (rows: ChatConversation[]) => void;
    setClubFilter: (clubID: number) => void;
    setMessages: (conversationID: number, rows: ChatMessage[]) => void;
    /** A page folded into what is shown: the same ids replaced, older ones kept. */
    mergeMessages: (conversationID: number, rows: ChatMessage[], olderPage?: boolean) => void;
    setReads: (rows: ChatReadMark[]) => void;
    updateRead: (conversationID: number, userID: number, lastRead: number) => void;
    removeMessage: (messageID: number) => void;
    appendMessage: (m: ChatMessage) => void;
    setTyping: (conversationID: number, userID: number) => void;
    bumpRevision: () => void;
    bumpThread: () => void;
    openLater: (conversationID: number | null) => void;
    clearChat: () => void;
}

const byID = (a: ChatMessage, b: ChatMessage) => a.MessageID - b.MessageID;

export const useChatStore = create<ChatState>()((set) => ({
    conversations: [],
    clubFilter: 0,
    messages: [],
    openConversationID: null,
    reads: [],
    typing: {},
    revision: 0,
    threadRevision: 0,
    pendingOpen: null,
    setConversations: (rows) => set({ conversations: rows }),
    setClubFilter: (clubFilter) => set({ clubFilter }),
    setMessages: (conversationID, rows) => set({
        openConversationID: conversationID || null, messages: [...rows].sort(byID), reads: [], typing: {},
    }),
    mergeMessages: (conversationID, rows, olderPage = false) => set((s) => {
        if (s.openConversationID !== conversationID) return {};
        const fresh = new Map(rows.map((m) => [m.MessageID, m]));
        const ids = rows.map((m) => m.MessageID);
        const oldest = ids.length > 0 ? Math.min(...ids) : Infinity;
        const newest = ids.length > 0 ? Math.max(...ids) : -Infinity;
        const kept = s.messages.filter((m) => !fresh.has(m.MessageID) && (olderPage || m.MessageID < oldest || m.MessageID > newest));
        return { messages: [...kept, ...rows].sort(byID) };
    }),
    setReads: (reads) => set({ reads }),
    updateRead: (conversationID, userID, lastRead) => set((s) => {
        if (s.openConversationID !== conversationID) return {};
        const others = s.reads.filter((r) => r.UserID !== userID);
        return { reads: [...others, { UserID: userID, LastReadMessageID: lastRead }] };
    }),
    removeMessage: (messageID) => set((s) => ({ messages: s.messages.filter((m) => m.MessageID !== messageID) })),
    appendMessage: (m) => set((s) => {
        if (s.openConversationID !== m.ConversationID || s.messages.some((x) => x.MessageID === m.MessageID)) return {};
        return { messages: [...s.messages, m].sort(byID) };
    }),
    setTyping: (conversationID, userID) => set((s) => {
        if (s.openConversationID !== conversationID) return {};
        return { typing: { ...s.typing, [userID]: Date.now() + 4000 } };
    }),
    bumpRevision: () => set((s) => ({ revision: s.revision + 1 })),
    bumpThread: () => set((s) => ({ threadRevision: s.threadRevision + 1 })),
    openLater: (pendingOpen) => set({ pendingOpen }),
    clearChat: () => set({ conversations: [], clubFilter: 0, messages: [], openConversationID: null, reads: [], typing: {}, pendingOpen: null }),
}));
