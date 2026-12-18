import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TouchableOpacity, View,
    type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { useTranslation } from 'react-i18next';
import { useAuth, useRealtime } from '@library/providers';
import {
    useChatService, type ChatConversationView, type ChatMessage, type ChatPerson, type ChatPoll, type ReportReason,
} from '@library/services/chatService';
import { useClubAnnouncements } from '../../hooks/useClubAnnouncements';
import { usePolls } from '../../hooks/usePolls';

import { AppHeaderNav, type HeaderNavAction } from '../../components/AppHeaderNav';
import { AppFooterNav } from '../../components/AppFooterNav';
import { Ask } from '../../components/Ask';
import { BottomButton } from '../../components/BottomButton';
import { Choice } from '../../components/Choice';
import { KlubBar } from '../../components/KlubBar';
import { Page } from '../../components/Page';
import { PageAnswer } from '../../components/PageAnswer';
import { Row } from '../../components/Row';
import { ScreenHeader } from '../../components/ScreenHeader';
import { Segment } from '../../components/Segment';
import { SwipeBackWrapper, goUpSwipeBackLevel, useSwipeBackLive } from '../../components/SwipeBackWrapper';
import { useSizes } from '../../hooks/useSizes';
import type { ScreenNavigationProps, TabName } from '../../navigation/types';
import { useThemedStyles } from '../../providers/ThemeProvider';
import { useChatPhotos } from '../../services/chatPhotos';
import { useAppModeStore } from '../../stores/useAppModeStore';
import { useChatStore } from '../../stores/useChatStore';
import { activeClubOf, rolesOf, useClubsStore } from '../../stores/useClubsStore';
import { useClubAnnouncementsStore } from '../../stores/useClubAnnouncementsStore';
import { usePollsStore } from '../../stores/usePollsStore';
import { PollRows } from '../../components/PollRows';
import { isOpenForMe } from '@library/services/glasService';
import { AnnouncementRows } from '../../components/AnnouncementRows';
import { useRealtimeStore } from '../../stores/useRealtimeStore';
import {
    clubChoices, clubRowTitle, conversationRow, listState, messageText, reactionsLine, typingEndsIn, typingNow, unreadChats,
} from '../../utils/chatView';
import {
    ACTION_ROW, REPORT_CHOICES, askOf, levelsOf, messageActions, reactionAfter, reactionChoices, stepBack, stepOf, threadBack,
    type AskKind, type MessageAction, type MessageStep,
} from '../../utils/messageActions';
import { pickPhotos, type PickedFile } from '../../utils/pickAttachment';
import { mayAnnounce as mayAnnounceIn, segmentAction } from '../../utils/messagesSegments';
import { directRefusal, playerConversations } from '../../utils/newChatView';
import { ChatAvatar } from './ChatAvatar';
import { ChatInfoPanel } from './ChatInfoPanel';
import { Composer } from './Composer';
import { MessageBubble } from './MessageBubble';
import { NewChatPanel, type DirectOutcome } from './NewChatPanel';
import { PhotoViewer, type ViewerState } from './PhotoViewer';
import { PollForm, type PollInput } from './PollForm';
import { dayLabel, listTime, whenLabel } from './format';
import { MAX_PHOTOS, conversationTitle, myReaction, startsNewDay, toDate } from './messagesModel';
import { makeStyles } from './styles';

/** GET …/messages' page size. */
const PAGE = 50;
/** Within this of the bottom, a thread follows new messages down. */
const STICK_PX = 80;
/** Socket events come in bursts: one re-read for the burst. */
const RELOAD_DEBOUNCE_MS = 250;
/** "… piše" is sent at most this often. */
const TYPING_EVERY_MS = 3000;

/** Two by two: Reakcija's eight as half-width Choices. */
const pairs = <T,>(list: T[]): T[][] => list.reduce<T[][]>((out, x, i) => (i % 2 === 0 ? [...out, [x]] : [...out.slice(0, -1), [...out[out.length - 1], x]]), []);

/** Where the message's page is (task 54): which message, which level, the report's reason once chosen. */
interface MessagePageState { id: number; step: MessageStep; reason: ReportReason | null }

/**
 * "PORUKE" (PLAN §2.3, §4.9; task 18; task 54 for one hand, docs/LAYOUT-ONE-HAND.md §2 "Poruke") -- weAndMe's MessagesScreen
 * on the club, in BOTH MODES: "Moje" shows every club's conversations (Klub: Svi klubovi a row → Koji klub? with several
 * clubs); "Klub" the active club's. Levels, each a SwipeBackWrapper over the one below: the list (or Koji klub?) -> a thread
 * (or "Nova poruka") -> the thread's info, a new poll, ＋ Dodaj's page, the draft's question or THE MESSAGE'S PAGE (a tap on a
 * bubble, or the long press) -> Reakcija, Zašto prijavljujete poruku? -> its question, or a delete's / Zatvori anketu's
 * question. VoiceOver's Z on any of them, the swipe, Android's back and Esc go up one level (the tab layer has no Z of its own).
 *
 * WHAT IS ON THE LIST IS WHAT THE API SAYS I AM IN (rule 9): the group's conversation, the parents' and staff's, the ones
 * people made, private chats. The roster moves people in and out by itself (a child moved, a guardian link made or ended):
 * the socket's 'conversations:changed' re-reads the list and closes a thread I am no longer in.
 *
 * A thread: text, a reply, reactions, pictures (rule 6: in a conversation with minors only when the club switched them on --
 * asked before picking, and who has no consent is named), polls, ✓✓ in a private chat, "… piše" (it goes after 4 s), delete
 * for me / for everyone (rule 8: in a conversation with minors kept 90 days for the safeguarding contact), REPORT (rule 7: the
 * reason, then the question on the page). The socket room of the open thread is joined while it is open ('conversation:join').
 * A private chat with a 16-17-year-old is refused by the API (rule 1, 117806): the screen offers "Poruka igraču i
 * roditeljima" -- the coach, the player and the guardians. Which rows a message offers: utils/messageActions.ts (today's
 * rules); what a row and a line say: utils/chatView.ts.
 */
export default function MessagesScreen({
    activeTab, onTabPress, onOpenAlerts, onOpenHelp, onOpenClubs, onOpenAnnouncement, onOpenAnnouncementForm, onOpenPoll, onOpenPollForm,
}: ScreenNavigationProps) {
    const styles = useThemedStyles(makeStyles);
    const sizes = useSizes();
    const { t } = useTranslation('app');
    const { user } = useAuth();
    const live = useSwipeBackLive();
    const realtime = useRealtime();
    const connected = useRealtimeStore((s) => s.isConnected);
    const mode = useAppModeStore((s) => s.mode);
    const activeClubID = useClubsStore((s) => s.activeClubID);
    const myClubs = useClubsStore((s) => s.clubs);
    // Task 19: the clubs' announcements beside the chats (PLAN §2.3 "Poruke: the chats and the announcements").
    const annRows = useClubAnnouncementsStore((s) => s.rows);
    const annLoading = useClubAnnouncementsStore((s) => s.loading);
    const annFailed = useClubAnnouncementsStore((s) => s.failed);
    const segment = useClubAnnouncementsStore((s) => s.segment);
    const setSegment = useClubAnnouncementsStore((s) => s.setSegment);
    const pollRows = usePollsStore((s) => s.rows);
    const pollLoading = usePollsStore((s) => s.loading);
    const pollFailed = usePollsStore((s) => s.failed);
    const { loadAnnouncements } = useClubAnnouncements();
    const { loadPolls } = usePolls();
    // a string from the store (a fresh array from a selector would re-render forever)
    const activeRolesRaw = useClubsStore((s) => activeClubOf(s)?.Roles ?? '');
    // ＋ Nova obavijest / anketa: "Klub" mode and an active-club role PR SE C TM (utils/messagesSegments.ts, the rule unchanged)
    const mayAnnounce = mayAnnounceIn(mode, rolesOf({ Roles: activeRolesRaw }));
    const chat = useChatService();
    const { sendPhotos } = useChatPhotos();
    const {
        conversations, clubFilter, messages, openConversationID, reads, typing, revision, threadRevision, pendingOpen,
        setConversations, setClubFilter, setMessages, mergeMessages, setReads, removeMessage, openLater,
    } = useChatStore();

    const [loading, setLoading] = useState(conversations.length === 0);
    /** The list's last read failed (a "Pokušajte ponovno" row, §7.1 found 4). */
    const [listFailed, setListFailed] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<string | null>(null);
    /** "Poruka je prijavljena" on the thread after a report (it replaced the alert's OK: no tap). */
    const [reported, setReported] = useState(false);
    const [panel, setPanel] = useState(false);
    const [clubPick, setClubPick] = useState(false);
    const [sub, setSub] = useState<'info' | 'poll' | 'attach' | 'message' | 'leave' | null>(null);
    const [msgPage, setMsgPage] = useState<MessagePageState | null>(null);
    const [pageBusy, setPageBusy] = useState(false);
    const [pageError, setPageError] = useState<string | null>(null);
    const [view, setView] = useState<ChatConversationView | null>(null);
    const [replyTo, setReplyTo] = useState<ChatMessage | null>(null);
    const [viewer, setViewer] = useState<ViewerState | null>(null);
    const [hasEarlier, setHasEarlier] = useState(false);
    const [loadingEarlier, setLoadingEarlier] = useState(false);
    // The composer's draft lives here (task 54), so leaving the thread with it asks first.
    const [draft, setDraft] = useState('');
    const [staged, setStaged] = useState<PickedFile[]>([]);
    const [missing, setMissing] = useState<string[]>([]);
    const [picking, setPicking] = useState(false);
    const [sending, setSending] = useState(false);
    const [typingTick, setTypingTick] = useState(0);
    const scrollRef = useRef<ScrollView | null>(null);
    /** The chat's poll form puts its Back here: the thread's Back on that level is the form's (a step, or its question). */
    const pollBackRef = useRef<(() => void) | null>(null);
    const stickRef = useRef(true);
    const lastMarkedRef = useRef(0);
    const lastTypingRef = useRef(0);
    const listSeqRef = useRef(0);
    const openSeqRef = useRef(0);

    const myID = Number(user?.id ?? 0);
    /** "Klub" mode: the active club's conversations only; "Moje" mode: the filter (0 = all). */
    const shownClub = mode === 'klub' ? (activeClubID ?? 0) : clubFilter;
    const open = conversations.find((c) => c.ConversationID === openConversationID) ?? null;
    const header = view?.conversation ?? null;
    /** The conversation's `my.WriteCode` once the view came; null before (utils/messageActions.ts reads it as today's code did). */
    const writeCode = view ? Number(view.my.WriteCode ?? 0) : null;
    const nameFor = useCallback((userID: number): string => {
        if (userID === myID) return t('chat.you');
        return view?.members.find((m) => m.UserID === userID)?.Name ?? t('chat.someone');
    }, [view, myID, t]);

    /** The clubs on the list (for the filter and "Nova poruka"): my conversations' clubs and my role clubs. */
    const clubs = useMemo(() => {
        const by = new Map<number, string>();
        for (const c of conversations) by.set(c.ClubID, c.ClubName);
        for (const c of myClubs) if (!by.has(c.ClubID)) by.set(c.ClubID, c.ShortName);
        return [...by.entries()].map(([ClubID, ShortName]) => ({ ClubID, ShortName })).sort((a, b) => a.ShortName.localeCompare(b.ShortName, 'hr'));
    }, [conversations, myClubs]);
    const listed = conversations.filter((c) => !shownClub || c.ClubID === shownClub);
    const annListed = annRows.filter((a) => !shownClub || a.ClubID === shownClub);
    // Task 24: the polls asked of me and by me, beside them (PLAN §2.2 "polls"), by the same club filter.
    const pollListed = pollRows.filter((p) => !shownClub || p.ClubID === shownClub);
    const pollOpen = pollListed.filter((p) => isOpenForMe(p)).length;
    const annUnread = annListed.filter((a) => a.IsRecipient === 1 && !a.SeenAt && !a.WithdrawnAt).length;
    const chatUnread = unreadChats(listed);
    const showClub = mode === 'moje' && clubs.length > 1 && !shownClub;

    const flash = (text: string) => { setNotice(text); setTimeout(() => setNotice((n) => (n === text ? null : n)), 2500); };

    // ---- loading -----------------------------------------------------------------------------------------------------

    const clearComposer = () => { setDraft(''); setStaged([]); setMissing([]); setPicking(false); };

    const closeThread = useCallback(() => {
        const id = useChatStore.getState().openConversationID;
        if (id) realtime.emit('conversation:leave', { ConversationID: id });
        setSub(null); setMsgPage(null); setReplyTo(null); setHasEarlier(false); setView(null); setReported(false);
        setDraft(''); setStaged([]); setMissing([]); setPicking(false);
        setMessages(0, []);
    }, [realtime, setMessages]);

    const loadConversations = useCallback(async () => {
        const seq = ++listSeqRef.current;
        const res = await chat.conversations(0);
        if (seq !== listSeqRef.current) return;
        setLoading(false);
        if (!res.success || !res.data) { setListFailed(res.error ?? t('chat.loadFailed')); return; }
        setListFailed(null);
        setConversations(res.data.conversations);
        // Removed from it (the roster moved, a guardian link ended), or hidden on another phone.
        const openID = useChatStore.getState().openConversationID;
        if (openID && seq > openSeqRef.current && !res.data.conversations.some((c) => c.ConversationID === openID)) {
            closeThread();
            setError(t('chat.gone'));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [closeThread]);

    const loadView = useCallback(async (conversationID: number) => {
        const res = await chat.conversation(conversationID);
        if (useChatStore.getState().openConversationID !== conversationID) return;
        if (res.success && res.data) setView(res.data);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const loadThread = useCallback(async (conversationID: number, first = false) => {
        const res = await chat.messages(conversationID, 0, PAGE);
        if (useChatStore.getState().openConversationID !== conversationID) return;
        if (res.success && res.data) {
            const rows = res.data.messages;
            lastMarkedRef.current = Math.max(lastMarkedRef.current, ...rows.map((m) => m.MessageID));
            mergeMessages(conversationID, rows);
            setReads(res.data.reads ?? []);
            if (first) setHasEarlier(rows.length >= PAGE);
        } else if (first) {
            setError(res.error ?? t('chat.loadFailed'));
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mergeMessages, setReads]);

    const openThread = useCallback((conversationID: number) => {
        setError(null); setReplyTo(null); setSub(null); setMsgPage(null); setPanel(false); setClubPick(false); setView(null); setReported(false);
        // Another conversation: what was being written belonged to the one before.
        if (useChatStore.getState().openConversationID !== conversationID) { setDraft(''); setStaged([]); setMissing([]); setPicking(false); }
        openSeqRef.current = listSeqRef.current;
        stickRef.current = true;
        lastMarkedRef.current = 0;
        setMessages(conversationID, []);
        realtime.emit('conversation:join', { ConversationID: conversationID });
        void loadView(conversationID);
        void loadThread(conversationID, true).then(() => loadConversations());
    }, [loadConversations, loadThread, loadView, realtime, setMessages]);

    useEffect(() => { void loadConversations(); }, [loadConversations]);

    const retryList = () => { setListFailed(null); setLoading(true); void loadConversations(); };

    // An alert, a push or a member's page asked for a conversation.
    useEffect(() => {
        if (!pendingOpen) return;
        openLater(null);
        openThread(pendingOpen);
    }, [pendingOpen, openLater, openThread]);

    // The socket came back: the open thread joins its room again and reads what it missed.
    useEffect(() => {
        if (!connected || !openConversationID) return;
        realtime.emit('conversation:join', { ConversationID: openConversationID });
        void loadThread(openConversationID);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [connected]);

    useEffect(() => {
        if (revision === 0) return;
        const id = setTimeout(() => {
            void loadConversations();
            const openID = useChatStore.getState().openConversationID;
            if (openID) void loadView(openID);
        }, RELOAD_DEBOUNCE_MS);
        return () => clearTimeout(id);
    }, [revision, loadConversations, loadView]);

    useEffect(() => {
        if (threadRevision === 0 || !openConversationID) return;
        const id = setTimeout(() => { void loadThread(openConversationID); }, RELOAD_DEBOUNCE_MS);
        return () => clearTimeout(id);
    }, [threadRevision, openConversationID, loadThread]);

    // A message the socket appended while the thread is open: "seen up to here".
    useEffect(() => {
        if (!live || !openConversationID || messages.length === 0) return;
        const newest = messages[messages.length - 1];
        if (newest.MessageID <= lastMarkedRef.current) return;
        lastMarkedRef.current = newest.MessageID;
        if (newest.FromUserID === myID) return;
        void chat.read(openConversationID, newest.MessageID);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [messages, openConversationID, live, myID]);

    // "… piše" goes after 4 s (§7.1 found 4: nothing drew the thread again, so it stayed). ONE timer at a time, a one-shot,
    // for when the next typer's 4 s run out, and only while this screen is on top (`live`): a covered Poruke runs none
    // (utils/__tests__/coveredScreens.test.ts names it). The store keeps user -> until; utils/chatView.ts says who is left.
    useEffect(() => {
        if (!live || !openConversationID) return;
        const wait = typingEndsIn(typing, Date.now());
        if (wait === null) return;
        const id = setTimeout(() => setTypingTick((n) => n + 1), wait + 50);
        return () => clearTimeout(id);
    }, [live, openConversationID, typing, typingTick]);

    const loadEarlier = async () => {
        if (!open || messages.length === 0 || loadingEarlier) return;
        setLoadingEarlier(true);
        stickRef.current = false;
        const res = await chat.messages(open.ConversationID, messages[0].MessageID, PAGE);
        setLoadingEarlier(false);
        if (res.success && res.data) {
            mergeMessages(open.ConversationID, res.data.messages, true);
            setHasEarlier(res.data.messages.length >= PAGE);
        } else setError(res.error ?? t('chat.loadFailed'));
    };

    const refreshAfterChange = async (conversationID: number) => {
        await loadThread(conversationID);
        void loadConversations();
    };

    // ---- sending -----------------------------------------------------------------------------------------------------

    const send = async (body: string, photos: PickedFile[]): Promise<boolean> => {
        if (!open) return false;
        setError(null);
        const replyID = replyTo?.MessageID ?? 0;
        const res = photos.length > 0 ? await sendPhotos(open.ConversationID, photos, body, replyID) : await chat.send(open.ConversationID, body, replyID);
        if (!res.success) { setError(res.error ?? t('chat.saveFailed')); return false; }
        setReplyTo(null);
        stickRef.current = true;
        await refreshAfterChange(open.ConversationID);
        return true;
    };

    /** ↑ Pošalji: the text, or the pictures with the text as their caption; the composer empties once it went. */
    const sendNow = async () => {
        const body = draft.trim();
        if (sending || (!body && staged.length === 0)) return;
        setSending(true);
        const ok = await send(body, staged);
        setSending(false);
        if (ok) clearComposer();
    };

    /** RULE 6, before picking: allowed? and which children have no "internal photos" consent. */
    const photoCheck = async (): Promise<{ missing: string[] } | null> => {
        if (!open) return null;
        const res = await chat.photoCheck(open.ConversationID);
        if (!res.success || !res.data) { setError(res.error ?? t('chat.loadFailed')); return null; }
        if (Number(res.data.photos.Allowed) !== 1) {
            setError(t(`errorcode.${String(res.data.photos.Code || 117810)}`));
            return null;
        }
        return { missing: res.data.missing.map((m) => `${m.Name} ${m.Surname.charAt(0)}.`) };
    };

    /** Kamera / Galerija: rule 6's check FIRST, then the picker; the pictures wait above the field. */
    const pick = async (source: 'camera' | 'library') => {
        const room = MAX_PHOTOS - staged.length;
        if (room < 1) { setError(t('chat.photosMax', { n: MAX_PHOTOS })); return; }
        const check = await photoCheck();
        if (!check) return;
        setMissing(check.missing);
        setPicking(true);
        const res = await pickPhotos(source, room);
        setPicking(false);
        if (!res.ok) {
            if (res.reason === 'denied') setError(t('chat.photoDenied'));
            else if (res.reason === 'failed') setError(t('chat.photoFailed'));
            return;
        }
        setStaged((s) => [...s, ...res.files].slice(0, MAX_PHOTOS));
    };

    /** The chat's poll form's Pošalji: null = sent (the form closes), else the API's sentence above the button. */
    const sendPoll = async (poll: PollInput): Promise<string | null> => {
        if (!open) return t('chat.saveFailed');
        const res = await chat.pollCreate(open.ConversationID, poll);
        if (!res.success) return res.error ?? t('chat.saveFailed');
        stickRef.current = true;
        setError(null);
        await refreshAfterChange(open.ConversationID);
        return null;
    };

    const typingHint = () => {
        if (!open || Date.now() - lastTypingRef.current < TYPING_EVERY_MS) return;
        lastTypingRef.current = Date.now();
        realtime.emit('conversation:typing', { ConversationID: open.ConversationID });
    };

    // ---- a vote, and the message's page ------------------------------------------------------------------------------

    const vote = async (poll: ChatPoll, optionIDs: number[]) => {
        if (!open) return;
        const res = await chat.vote(poll.PollID, optionIDs);
        if (!res.success) setError(res.error ?? t('chat.saveFailed'));
        await loadThread(open.ConversationID);
    };
    const react = async (m: ChatMessage, emoji: string) => {
        const res = await chat.react(m.MessageID, emoji);
        if (!res.success) { setError(res.error ?? t('chat.saveFailed')); return; }
        await loadThread(m.ConversationID);
    };

    const pageMessage = msgPage ? messages.find((m) => m.MessageID === msgPage.id) ?? null : null;
    // The message went from the thread (deleted on another device, the thread re-read): its page closes.
    useEffect(() => { if (sub === 'message' && msgPage && !pageMessage) { setMsgPage(null); setSub(null); } }, [sub, msgPage, pageMessage]);
    /** A tap on a bubble (or the long press): its page, over the thread. */
    const openMessage = (m: ChatMessage) => {
        // A level over the thread: nothing is typed into the covered composer (as a push lets go of the keyboard).
        Keyboard.dismiss();
        setPageError(null); setPageBusy(false); setReported(false);
        setMsgPage({ id: m.MessageID, step: 'actions', reason: null });
        setSub('message');
    };
    const closeMessage = () => { setMsgPage(null); setPageError(null); setPageBusy(false); setSub(null); };
    const toStep = (step: MessageStep | null) => {
        setPageError(null);
        if (!step) { closeMessage(); return; }
        setMsgPage((p) => (p ? { ...p, step } : p));
    };
    /** Each row: Odgovori and Kopiraj act at once and the thread comes back; the rest open their page or question. */
    const runAction = (m: ChatMessage, a: MessageAction) => {
        const next = stepOf(a);
        if (next) { toStep(next); return; }
        closeMessage();
        if (a === 'reply') setReplyTo(m);
        if (a === 'copy') { void Clipboard.setStringAsync(String(m.Body ?? '')); flash(t('chat.copied')); }
    };
    /** An answer that writes: the button turns busy, a refusal stays on the question, a success goes back to the thread. */
    const runAsk = async (call: () => Promise<{ success: boolean; error?: string | null }>, after?: () => void) => {
        if (pageBusy) return;
        setPageBusy(true); setPageError(null);
        const res = await call();
        setPageBusy(false);
        if (!res.success) { setPageError(res.error ?? t('chat.saveFailed')); return; }
        closeMessage();
        after?.();
    };
    const answer = (m: ChatMessage, kind: AskKind) => {
        if (kind === 'closePoll' && m.Poll) {
            const poll = m.Poll;
            void runAsk(() => chat.pollClose(poll.PollID), () => { void loadThread(m.ConversationID); });
        } else if (kind === 'deleteMe' || kind === 'deleteAll') {
            const everyone = kind === 'deleteAll';
            void runAsk(() => chat.remove(m.MessageID, everyone), () => {
                if (!everyone) removeMessage(m.MessageID);
                if (replyTo?.MessageID === m.MessageID) setReplyTo(null);
                void refreshAfterChange(m.ConversationID);
            });
        } else if (kind === 'reportAsk' && msgPage?.reason) {
            const reason = msgPage.reason;
            // Rule 7. What the alert's OK closed is now a line on the thread ("Poruka je prijavljena …", until tapped).
            void runAsk(() => chat.reportMessage(m.MessageID, reason), () => setReported(true));
        }
    };

    // ---- new conversations, info -------------------------------------------------------------------------------------

    const showAndOpen = async (conversationID: number) => {
        setPanel(false);
        await loadConversations();
        openThread(conversationID);
    };
    /** "Poruka igraču i roditeljima" (rule 2): the coach, the player and the player's guardians. null = it opened. */
    const forMember = async (memberID: number): Promise<string | null> => {
        const res = await chat.forMember(memberID);
        if (!res.success || !res.data) return res.error ?? t('chat.saveFailed');
        await showAndOpen(res.data.ConversationID);
        return null;
    };
    /** A minor's conversation with their parents and this staff member, if one is on my list (the API made it: "the API offers it"). */
    const playerConversationWith = async (clubID: number, userID: number): Promise<number | null> => {
        for (const c of playerConversations(useChatStore.getState().conversations, clubID)) {
            const res = await chat.conversation(c.ConversationID);
            if (res.success && res.data?.members.some((m) => m.UserID === userID)) return c.ConversationID;
        }
        return null;
    };
    /** A tap in Nova poruka: the private chat (rule 4), or what the API's refusal leads to (utils/newChatView.ts directRefusal). */
    const openDirect = async (clubID: number, person: ChatPerson, meMinor: boolean): Promise<DirectOutcome> => {
        setError(null);
        const res = await chat.direct(clubID, person.UserID);
        if (res.success && res.data) { await showAndOpen(res.data.ConversationID); return { kind: 'opened' }; }
        const text = res.error ?? t('chat.saveFailed');
        switch (directRefusal(res.errorCode, person, meMinor)) {
            // RULE 1: never a private chat with a minor -- the API refused; the three-way is offered on the page instead
            case 'threeWay': return { kind: 'threeWay', memberID: Number(person.MemberID), name: person.Name };
            // A minor who tapped staff: the conversation with their parents where there is one, else the API's sentence
            case 'minorToStaff': {
                const id = await playerConversationWith(clubID, person.UserID);
                return id ? { kind: 'ownConversation', conversationID: id, name: person.Name } : { kind: 'refused', text };
            }
            default: return { kind: 'line', text };
        }
    };
    const createCustom = async (clubID: number, title: string, userIDs: number[]): Promise<string | null> => {
        const res = await chat.custom(clubID, title, userIDs);
        if (!res.success || !res.data) return res.error ?? t('chat.saveFailed');
        await showAndOpen(res.data.ConversationID);
        return null;
    };
    /** O razgovoru's writes: null = done (the view and the list read again), else the API's sentence on its page. */
    const infoChange = async (res: { success: boolean; error?: string | null }): Promise<string | null> => {
        if (!res.success) return res.error ?? t('chat.saveFailed');
        setError(null);
        await loadConversations();
        if (open) { void loadView(open.ConversationID); void loadThread(open.ConversationID); }
        return null;
    };
    const openInfo = () => {
        Keyboard.dismiss();
        setError(null); setSub('info');
    };
    /** Izađi iz razgovora / Obriši razgovor kod mene, after the question on O razgovoru's page: the thread closes. */
    const leaveOrHide = async (call: (id: number) => Promise<{ success: boolean; error?: string | null }>): Promise<string | null> => {
        if (!open) return null;
        const res = await call(open.ConversationID);
        if (!res.success) return res.error ?? t('chat.saveFailed');
        closeThread();
        await loadConversations();
        return null;
    };

    // ---- levels ------------------------------------------------------------------------------------------------------

    /**
     * Back from the level over the list: a thread asks "Odbaciti poruku?" when something written or picked would be lost
     * (§7.1 found 2: Natrag lost it unasked), else closes; Nova poruka and Koji klub? close.
     */
    const backToList = () => {
        if (openConversationID) {
            if (threadBack(draft, staged.length) === 'ask') { Keyboard.dismiss(); setSub('leave'); return; }
            closeThread();
            return;
        }
        setPanel(false); setClubPick(false);
    };
    /** Back from a level over the thread: the message's page one step at a time, the rest straight to the thread. */
    const subBack = () => {
        if (sub === 'message' && msgPage) { toStep(stepBack(msgPage.step)); return; }
        // The poll form: a step back, or "Odbaciti anketu?" with something typed (task 55)
        if (sub === 'poll' && pollBackRef.current) { pollBackRef.current(); return; }
        setSub(null);
    };

    const headerActions: HeaderNavAction[] = [
        { key: 'new', label: t('chat.newMessage'), icon: '✏️' },
        { key: 'help', label: t('menu.headerHelp'), icon: '❓' },
        { key: 'alerts', label: t('home.headerAlerts'), icon: '🔔' },
    ];
    const state = listState(loading, !!listFailed, listed.length);
    // Task 55: the segments' own states (§7.1 found 4: a failure looked like "Još nema obavijesti." / "Nema anketa.")
    const annState = listState(annLoading, annFailed !== null, annListed.length);
    const pollState = listState(pollLoading, pollFailed !== null, pollListed.length);
    /** The segment's bottom button: a writer's ＋ Nova obavijest / ＋ Nova anketa (they were 42 pt buttons in the list). */
    const action = segmentAction(segment, mayAnnounce);
    const segmentBottom = action === 'announcement'
        ? <BottomButton label={`＋ ${t('ann.new')}`} onPress={onOpenAnnouncementForm} testID="messages-announcement-new" />
        : action === 'poll'
            ? <BottomButton label={`＋ ${t('polls.new')}`} onPress={onOpenPollForm} testID="messages-poll-new" />
            : undefined;

    const listLevel = (
        <View style={styles.container} testID={`tab-${activeTab}`}>
            <AppHeaderNav title={t('nav.tabMessages')} actions={headerActions} onActionPress={(key) => {
                if (key === 'alerts') onOpenAlerts?.();
                if (key === 'help') onOpenHelp?.();
                // Task 54: ✏️ always opens Nova poruka (it opened a writer's form on Obavijesti / Ankete and switched anybody
                // else to Razgovori); the writers' ＋ Nova obavijest / anketa are on their segments.
                if (key === 'new') { setError(null); setSegment('chats'); setPanel(true); }
            }} />
            {mode === 'klub' ? <KlubBar onOpenClubs={onOpenClubs} /> : null}
            <Page inTab bottom={segmentBottom}>
                {mode === 'moje' && clubs.length > 1 ? (
                    <Row title={clubRowTitle(clubFilter, clubs, t)} onPress={() => setClubPick(true)} testID="chat-filter" />
                ) : null}
                <Segment
                    options={[
                        ['chats', `${t('ann.segmentChats')}${chatUnread > 0 ? ` (${chatUnread})` : ''}`],
                        ['announcements', `${t('ann.segmentAnnouncements')}${annUnread > 0 ? ` (${annUnread})` : ''}`],
                        ['polls', `${t('polls.segment')}${pollOpen > 0 ? ` (${pollOpen})` : ''}`],
                    ]}
                    value={segment}
                    onChange={setSegment}
                    label={t('nav.tabMessages')}
                    // each part as wide as its words: "Announcements (1)" was broken inside the word in English
                    fit="words"
                    testID="messages-segment"
                />
                {segment === 'polls' ? (
                    <View style={{ gap: sizes.gap }} testID="messages-polls">
                        {/* §4: on every screen that shows a poll, word for word; the segment's line (it was a box) */}
                        <Text style={styles.segmentNotice} testID="messages-polls-notice">{t('polls.notice')}</Text>
                        {pollState.failed ? <Row title={t('polls.listFailed')} line={t('schedule.retry')} wrap onPress={() => { void loadPolls(); }} testID="messages-polls-failed" /> : null}
                        {pollState.spinner ? <ActivityIndicator style={styles.loading} /> : null}
                        {pollState.empty ? <Text style={styles.empty}>{t('polls.none')}</Text> : null}
                        <PollRows rows={pollListed} showClub={showClub} onOpen={onOpenPoll} />
                    </View>
                ) : segment === 'announcements' ? (
                    <View style={{ gap: sizes.gap }} testID="messages-announcements">
                        {annState.failed ? <Row title={t('ann.listFailed')} line={t('schedule.retry')} wrap onPress={() => { void loadAnnouncements(); }} testID="messages-announcements-failed" /> : null}
                        {annState.spinner ? <ActivityIndicator style={styles.loading} /> : null}
                        {annState.empty ? <Text style={styles.empty}>{t('ann.none')}</Text> : null}
                        <AnnouncementRows rows={annListed} showClub={showClub} onOpen={onOpenAnnouncement} />
                    </View>
                ) : (
                    <View style={{ gap: sizes.gap }} testID="messages-chats">
                        {/* "Više niste u tom razgovoru." after a thread closed under me; a tap clears it, as before */}
                        {!openConversationID && error ? <Text style={styles.error}>{error}</Text> : null}
                        {state.failed ? <Row title={listFailed ?? t('chat.loadFailed')} line={t('schedule.retry')} wrap onPress={retryList} testID="chat-list-error" /> : null}
                        {state.spinner ? <ActivityIndicator style={styles.loading} /> : null}
                        {state.empty ? <Text style={styles.empty}>{t('chat.empty')}</Text> : null}
                        {listed.map((c) => {
                            const row = conversationRow(c, myID, showClub, t);
                            return (
                                <Row
                                    key={c.ConversationID}
                                    testID={`chat-conv-${c.ConversationID}`}
                                    title={row.title}
                                    line={row.line}
                                    strong={row.strong}
                                    value={listTime(toDate(c.LastMessageAt))}
                                    badge={row.badge}
                                    picture={<ChatAvatar kind={c.Kind} name={c.DisplayName} size={Math.round(sizes.heights.row * 0.72)} />}
                                    onPress={() => openThread(c.ConversationID)}
                                />
                            );
                        })}
                    </View>
                )}
            </Page>
            <AppFooterNav activeKey={activeTab} onTabPress={(key) => onTabPress(key as TabName)} />
        </View>
    );

    /** Koji klub? ("Moje" with several clubs): Svi klubovi and each club as Choices; a tap picks and goes back. */
    const clubPickLevel = (
        <View style={styles.container}>
            <Page header={<ScreenHeader title={t('chat.whichClub')} back={{ label: t('chat.back'), onPress: () => setClubPick(false) }} />}>
                {clubChoices(clubs, t).map((c) => (
                    <Choice key={c.ClubID} label={c.label} chosen={clubFilter === c.ClubID}
                        onPress={() => { setClubFilter(c.ClubID); setClubPick(false); }} testID={`chat-filter-${c.ClubID}`} />
                ))}
            </Page>
        </View>
    );

    const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
        const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
        stickRef.current = contentSize.height - (contentOffset.y + layoutMeasurement.height) < STICK_PX;
    };
    const followDown = () => { if (stickRef.current) scrollRef.current?.scrollToEnd({ animated: false }); };
    const typers = typingNow(typing, Date.now()).map(nameFor);

    const threadView = open ? (
        <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
            <ScreenHeader
                title={conversationTitle(open, t)}
                back={{ label: t('chat.back'), onPress: backToList }}
                // §2: ⓘ O razgovoru, a 44 pt round button (the label e2eTask18ui finds; `chat-info` since task 54). Pressed before the
                // view came, its level shows as soon as the view does (as before).
                actions={[{ kind: 'icon', id: 'info', icon: 'ⓘ', accessibilityLabel: t('chat.info'), onPress: openInfo, testID: 'chat-info' }]}
            />
            <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" onScroll={onScroll}
                scrollEventThrottle={100} onContentSizeChange={followDown} onLayout={followDown} testID="chat-thread">
                {hasEarlier ? (
                    <View style={{ marginBottom: sizes.gap }}>
                        <Row title={t('chat.loadEarlier')} value={loadingEarlier ? t('chat.loadingEarlier') : null} chevron={false}
                            disabled={loadingEarlier} onPress={() => { void loadEarlier(); }} testID="chat-load-earlier" />
                    </View>
                ) : null}
                {messages.length === 0 ? <Text style={styles.empty}>{t('chat.emptyThread')}</Text> : null}
                {messages.map((m, i) => {
                    const prev = messages[i - 1];
                    const newDay = startsNewDay(prev, m);
                    const sent = toDate(m.SentAt);
                    const showSender = open.Kind !== 'direct' && (newDay || !prev || prev.FromUserID !== m.FromUserID || prev.Kind === 'system');
                    return (
                        <React.Fragment key={m.MessageID}>
                            {newDay && sent ? <View style={styles.dayLine}><Text style={styles.dayLineText} accessibilityRole="header">{dayLabel(sent, t)}</Text></View> : null}
                            <MessageBubble
                                m={m} myID={myID} chatKind={open.Kind} reads={reads} showSender={showSender} nameFor={nameFor} writeCode={writeCode}
                                onOpen={openMessage}
                                onOpenPhotos={(msg, index) => setViewer({ photoIDs: (msg.Photos ?? []).map((p) => p.PhotoID), index, caption: String(msg.Body ?? '') })}
                                onVote={(poll, ids) => { void vote(poll, ids); }}
                            />
                        </React.Fragment>
                    );
                })}
            </ScrollView>
            {typers.length > 0 ? <Text style={styles.typing} accessibilityLiveRegion="polite" testID="chat-typing">{t('chat.typing', { names: typers.join(', ') })}</Text> : null}
            {notice ? <Text style={[styles.hint, { textAlign: 'center', marginBottom: 6 }]} accessibilityLiveRegion="polite">{notice}</Text> : null}
            {reported ? (
                <Pressable onPress={() => setReported(false)} accessibilityRole="button" style={styles.reportedLine} testID="chat-reported">
                    <Text style={styles.reportedTitle}>✓ {t('chat.reportedTitle')}</Text>
                    <Text style={styles.reportedBody}>{t('chat.reportedBody')}</Text>
                </Pressable>
            ) : null}
            {error ? (
                // Task 66 (R4): a tap hides it, so it is a target of the round button's height at least (it was the 13 pt line's).
                <TouchableOpacity onPress={() => setError(null)} accessibilityRole="button" style={{ minHeight: sizes.heights.roundButton, justifyContent: 'center' }}>
                    <Text style={[styles.error, { paddingHorizontal: 16, marginBottom: 6 }]} testID="chat-error">{error}</Text>
                </TouchableOpacity>
            ) : null}
            {view && writeCode !== 0 ? (
                <View style={styles.notice} testID="chat-readonly"><Text style={styles.noticeText}>{t(`errorcode.${String(writeCode)}`)}</Text></View>
            ) : (
                <Composer
                    draft={draft} onDraft={(v) => { setDraft(v); typingHint(); }}
                    staged={staged} onUnstage={(i) => setStaged((s) => s.filter((_, j) => j !== i))}
                    missing={missing} picking={picking} busy={sending}
                    replyTo={replyTo} onClearReply={() => setReplyTo(null)}
                    onSend={() => { void sendNow(); }}
                    onOpenAttach={() => { Keyboard.dismiss(); setError(null); setSub('attach'); }}
                />
            )}
        </KeyboardAvoidingView>
    ) : null;

    /** ＋ Dodaj (§2: the attach sheet became a page of three rows). */
    const attachLevel = (
        <View style={styles.container}>
            <Page header={<ScreenHeader title={t('chat.attach')} back={{ label: t('chat.back'), onPress: () => setSub(null) }} />}>
                <Row icon="📷" title={t('chat.attachCamera')} onPress={() => { setSub(null); void pick('camera'); }} testID="sheet-camera" />
                <Row icon="🖼️" title={t('chat.attachGallery')} onPress={() => { setSub(null); void pick('library'); }} testID="sheet-gallery" />
                <Row icon="📊" title={t('chat.attachPoll')} onPress={() => { setError(null); setSub('poll'); }} testID="sheet-poll" />
            </Page>
        </View>
    );

    /** A question asked on the page (R12) with today's words; the answer writes, a refusal stays on it. */
    const askLevel = (kind: AskKind, onNo: () => void, onYes: () => void, testID: string, yesID: string) => {
        const words = askOf(kind, Number(header?.HasMinors ?? 0) === 1);
        return (
            <Ask
                header={{ title: kind === 'discard' && open ? conversationTitle(open, t) : t('chat.messageTitle'), back: { label: t('chat.back'), onPress: onNo } }}
                question={t(words.question)}
                body={t(words.body)}
                error={kind === 'discard' ? null : pageError}
                actions={[
                    { label: t('chat.cancel'), look: 'secondary', onPress: onNo, testID: `${testID}-no` },
                    { label: t(words.action), look: kind === 'reportAsk' ? 'primary' : 'danger', onPress: onYes, busy: pageBusy, testID: yesID },
                ]}
                testID={testID}
            />
        );
    };

    /** The message's page and the levels over it (Reakcija, the report's reason and question, the questions). */
    const messageLevel = (m: ChatMessage, step: MessageStep): React.ReactNode => {
        const back = { label: t('chat.back'), onPress: () => toStep(stepBack(step)) };
        switch (step) {
            case 'actions': {
                const sent = toDate(m.SentAt);
                const reactions = reactionsLine(m, myID, t);
                const mine = myReaction(m, myID);
                return (
                    <View style={styles.container} testID="chat-message-page">
                        <Page header={<ScreenHeader title={t('chat.messageTitle')} back={back} />}>
                            <PageAnswer value={m.FromUserID === myID ? t('chat.you') : (m.FromName || t('chat.someone'))} line={sent ? whenLabel(sent, t) : null} />
                            <View style={styles.messageCard}>
                                <Text style={styles.messageText} selectable testID="chat-message-text">{messageText(m, t)}</Text>
                                {reactions ? <Text style={styles.messageMeta} accessibilityLabel={reactions.said}>{reactions.text}</Text> : null}
                            </View>
                            {messageActions(m, myID, writeCode).map((a) => {
                                const row = ACTION_ROW[a];
                                return (
                                    <Row key={a} icon={row.icon} title={t(row.labelKey)} danger={row.danger}
                                        // Odgovori and Kopiraj act at once (no ›); the danger rows have none either (Row's own)
                                        chevron={row.danger ? undefined : stepOf(a) !== null}
                                        value={a === 'react' ? (mine || t('chat.reactNone')) : null}
                                        onPress={() => runAction(m, a)} testID={row.testID} />
                                );
                            })}
                        </Page>
                    </View>
                );
            }
            case 'react':
                return (
                    <View style={styles.container}>
                        <Page header={<ScreenHeader title={t('chat.react')} back={back} />}>
                            {pairs(reactionChoices(m, myID)).map((pair) => (
                                <View key={pair[0].emoji} style={[styles.choicePair, { gap: sizes.gap }]}>
                                    {pair.map((r) => (
                                        <Choice key={r.emoji} half label={r.emoji} line={r.chosen ? t('chat.reactionYours') : null} chosen={r.chosen}
                                            onPress={() => { const emoji = reactionAfter(m, myID, r.emoji); closeMessage(); void react(m, emoji); }}
                                            testID={`chat-react-${r.emoji}`} />
                                    ))}
                                </View>
                            ))}
                        </Page>
                    </View>
                );
            case 'reportWhy':
                return (
                    <View style={styles.container}>
                        <Page header={<ScreenHeader title={t('chat.report')} back={back} />}>
                            <Text style={styles.question} accessibilityRole="header">{t('chat.reportTitle')}</Text>
                            {REPORT_CHOICES.map((r) => (
                                <Choice key={r} label={t(`chat.reportReason.${r}`)} chosen={msgPage?.reason === r}
                                    onPress={() => { setPageError(null); setMsgPage((p) => (p ? { ...p, step: 'reportAsk', reason: r } : p)); }}
                                    testID={`sheet-${r}`} />
                            ))}
                        </Page>
                    </View>
                );
            case 'reportAsk':
                return askLevel('reportAsk', back.onPress, () => answer(m, 'reportAsk'), 'chat-report-ask', 'chat-report-send');
            case 'closePoll':
                return askLevel('closePoll', back.onPress, () => answer(m, 'closePoll'), 'chat-close-poll-ask', 'chat-close-poll-yes');
            case 'deleteMe':
                return askLevel('deleteMe', back.onPress, () => answer(m, 'deleteMe'), 'chat-delete-me-ask', 'chat-delete-me-yes');
            case 'deleteAll':
                return askLevel('deleteAll', back.onPress, () => answer(m, 'deleteAll'), 'chat-delete-all-ask', 'chat-delete-all-yes');
        }
    };
    /** Nested so Back, the swipe, Android's back, Esc and VoiceOver's Z go back one level at a time. */
    const messagePage = (m: ChatMessage, step: MessageStep): React.ReactNode => {
        const levels = levelsOf(step);
        const nest = (i: number): React.ReactNode => (
            <SwipeBackWrapper parent={messageLevel(m, levels[i])} onBack={() => toStep(levels[i])}>
                {i + 1 < levels.length ? nest(i + 1) : null}
            </SwipeBackWrapper>
        );
        return nest(0);
    };

    const subLevel = !open ? null
        : sub === 'info' && view ? (
            <ChatInfoPanel
                error={error} view={view} onClose={() => setSub(null)}
                onRename={async (title) => infoChange(await chat.rename(open.ConversationID, title))}
                onSetMembers={async (add, remove) => infoChange(await chat.members(open.ConversationID, add, remove))}
                onMute={async (muted) => { const failed = await infoChange(await chat.mute(open.ConversationID, muted)); if (failed) setError(failed); }}
                onLeave={() => leaveOrHide(chat.leave)} onHide={() => leaveOrHide(chat.hide)}
            />
        )
        : sub === 'poll' ? <PollForm onCancel={() => setSub(null)} onSend={sendPoll} backRef={pollBackRef} />
        : sub === 'attach' ? attachLevel
        : sub === 'message' && msgPage && pageMessage ? messagePage(pageMessage, msgPage.step)
        : sub === 'leave' ? askLevel('discard', () => setSub(null), closeThread, 'chat-discard-ask', 'chat-discard-yes')
        : null;

    const overList = open && threadView ? (
        <SwipeBackWrapper parent={threadView} onBack={subBack}>{subLevel}</SwipeBackWrapper>
    ) : panel ? (
        <NewChatPanel
            clubs={clubs} initialClubID={shownClub || (activeClubID ?? 0)} onCancel={() => setPanel(false)}
            onDirect={openDirect} onForMember={forMember} onOpenConversation={(id) => { void showAndOpen(id); }} onCustom={createCustom}
        />
    ) : clubPick ? clubPickLevel : null;

    return (
        <>
            {/* A tab root's inner levels carry VoiceOver's Z themselves (the tab layer has none): one level up, as Back. */}
            <SwipeBackWrapper parent={listLevel} onBack={backToList}>
                {overList ? <View style={styles.container} onAccessibilityEscape={() => { goUpSwipeBackLevel(); }}>{overList}</View> : null}
            </SwipeBackWrapper>
            <PhotoViewer state={viewer} onClose={() => setViewer(null)} />
        </>
    );
}
