import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type {
  AgentConfig,
  AgentLog,
  AppNotification,
  CalendarEvent,
  Contact,
  Conversation,
  ConversationMember,
  ConversationRef,
  EventCategory,
  ExtractionMode,
  ExtractionSuggestion,
  Message,
  MessageType,
  NotificationType,
  PhoneDirectoryEntry,
  PublicProfile,
  Reminder,
  TaskComment,
  TaskItem,
  TaskPriority,
  TaskStatus,
  ThemeMode,
  UserPrivate,
} from '../types/chatmate';
import {
  clampStr,
  directConversationId,
  formatPhoneDisplay,
  generateId,
  normalizePhoneKey,
} from '../utils/helpers';

// ---------- User Profile & Phone Directory ----------

export async function getUserPrivate(uid: string): Promise<UserPrivate | null> {
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    return snap.exists() ? (snap.data() as UserPrivate) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, path);
  }
}

export async function saveUserOnboarding(params: {
  uid: string;
  email: string;
  displayName: string;
  phoneNumber: string;
  username: string;
  about: string;
  photoUrl: string;
  timezone: string;
  extractionMode: ExtractionMode;
  theme: ThemeMode;
  existingCreatedAt?: unknown;
  previousPhoneKey?: string;
}): Promise<UserPrivate> {
  const phoneKey = normalizePhoneKey(params.phoneNumber);
  const formattedPhone = formatPhoneDisplay(params.phoneNumber);
  const batch = writeBatch(db);
  const userRef = doc(db, 'users', params.uid);
  const publicRef = doc(db, 'publicProfiles', params.uid);

  const now = serverTimestamp();
  const baseUser: Record<string, unknown> = {
    uid: params.uid,
    email: clampStr(params.email, 200),
    displayName: clampStr(params.displayName.trim(), 80),
    phoneNumber: clampStr(formattedPhone, 24),
    phoneKey,
    username: clampStr(params.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, ''), 40),
    photoUrl: clampStr(params.photoUrl, 1000),
    about: clampStr(params.about.trim() || 'Available on ChatMate AI', 200),
    timezone: clampStr(params.timezone || 'Asia/Kolkata', 64),
    extractionMode: params.extractionMode,
    privacyShowLastSeen: true,
    privacyReadReceipts: true,
    theme: params.theme,
    onboardingComplete: true,
    updatedAt: now,
  };

  if (params.existingCreatedAt) {
    batch.update(userRef, baseUser);
  } else {
    batch.set(userRef, { ...baseUser, demoSeeded: false, createdAt: now });
  }

  batch.set(
    publicRef,
    {
      uid: params.uid,
      displayName: clampStr(params.displayName.trim(), 80),
      username: clampStr(params.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, ''), 40),
      photoUrl: clampStr(params.photoUrl, 1000),
      about: clampStr(params.about.trim() || 'Available on ChatMate AI', 200),
      online: true,
      lastSeen: now,
      updatedAt: now,
    },
    { merge: false }
  );

  if (phoneKey.length >= 7 && phoneKey.length <= 15) {
    if (params.previousPhoneKey && params.previousPhoneKey !== phoneKey && params.previousPhoneKey.length >= 7) {
      batch.delete(doc(db, 'phoneDirectory', params.previousPhoneKey));
    }
    const dirRef = doc(db, 'phoneDirectory', phoneKey);
    batch.set(dirRef, {
      uid: params.uid,
      phoneKey,
      displayName: clampStr(params.displayName.trim(), 80),
      username: clampStr(params.username.trim().toLowerCase().replace(/[^a-z0-9._-]/g, ''), 40),
      photoUrl: clampStr(params.photoUrl, 1000),
      about: clampStr(params.about.trim() || 'Available on ChatMate AI', 200),
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${params.uid}`);
  }

  return {
    uid: params.uid,
    email: params.email,
    displayName: params.displayName.trim(),
    phoneNumber: formattedPhone,
    phoneKey,
    username: params.username.trim(),
    photoUrl: params.photoUrl,
    about: params.about.trim() || 'Available on ChatMate AI',
    timezone: params.timezone || 'Asia/Kolkata',
    extractionMode: params.extractionMode,
    privacyShowLastSeen: true,
    privacyReadReceipts: true,
    theme: params.theme,
    onboardingComplete: true,
  };
}

export async function updateUserPreferences(
  uid: string,
  patch: Partial<Pick<UserPrivate, 'theme' | 'extractionMode' | 'timezone' | 'privacyShowLastSeen' | 'privacyReadReceipts' | 'demoSeeded'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', uid), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function updatePresence(uid: string, profile: PublicProfile, online: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'publicProfiles', uid), {
      displayName: clampStr(profile.displayName, 80),
      username: clampStr(profile.username, 40),
      photoUrl: clampStr(profile.photoUrl, 1000),
      about: clampStr(profile.about, 200),
      online,
      lastSeen: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch {
    // Ignore transient presence updates on unload
  }
}

// ---------- Phone Lookup & Contacts ----------

export async function lookupUserByPhone(rawPhone: string): Promise<PhoneDirectoryEntry | null> {
  const key = normalizePhoneKey(rawPhone);
  if (key.length < 7 || key.length > 15) return null;
  try {
    const snap = await getDoc(doc(db, 'phoneDirectory', key));
    return snap.exists() ? (snap.data() as PhoneDirectoryEntry) : null;
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `phoneDirectory/${key}`);
  }
}

export async function addContact(ownerUid: string, entry: {
  contactUid: string;
  displayName: string;
  username?: string;
  phoneNumber: string;
  photoUrl?: string;
  about?: string;
  isDemo?: boolean;
}): Promise<void> {
  const contactRef = doc(db, 'users', ownerUid, 'contacts', entry.contactUid);
  const now = serverTimestamp();
  try {
    await setDoc(contactRef, {
      contactUid: entry.contactUid,
      displayName: clampStr(entry.displayName, 80),
      username: clampStr(entry.username, 40),
      phoneNumber: clampStr(entry.phoneNumber, 24),
      phoneKey: normalizePhoneKey(entry.phoneNumber),
      photoUrl: clampStr(entry.photoUrl, 1000),
      about: clampStr(entry.about, 200),
      blocked: false,
      isDemo: Boolean(entry.isDemo),
      createdAt: now,
      updatedAt: now,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${ownerUid}/contacts/${entry.contactUid}`);
  }
}

export async function toggleBlockContact(ownerUid: string, contactUid: string, blocked: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', ownerUid, 'contacts', contactUid), {
      blocked,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${ownerUid}/contacts/${contactUid}`);
  }
}

export async function removeContact(ownerUid: string, contactUid: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'users', ownerUid, 'contacts', contactUid));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${ownerUid}/contacts/${contactUid}`);
  }
}

export function subscribeContacts(ownerUid: string, cb: (contacts: Contact[]) => void): Unsubscribe {
  const q = query(collection(db, 'users', ownerUid, 'contacts'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      cb(snap.docs.map((d) => d.data() as Contact));
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `users/${ownerUid}/contacts`)
  );
}

// ---------- Conversations & Groups ----------

export function subscribeConversationRefs(ownerUid: string, cb: (refs: ConversationRef[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'users', ownerUid, 'conversationRefs'),
    where('userId', '==', ownerUid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as ConversationRef);
      items.sort((a, b) => (b.updatedAt?.toDate?.()?.getTime?.() || 0) - (a.updatedAt?.toDate?.()?.getTime?.() || 0));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `users/${ownerUid}/conversationRefs`)
  );
}

export function subscribeConversation(convId: string, cb: (conv: Conversation | null) => void): Unsubscribe {
  return onSnapshot(
    doc(db, 'conversations', convId),
    (snap) => cb(snap.exists() ? (snap.data() as Conversation) : null),
    (err) => handleFirestoreError(err, OperationType.GET, `conversations/${convId}`)
  );
}

export function subscribeMembers(convId: string, cb: (members: ConversationMember[]) => void): Unsubscribe {
  const q = query(collection(db, 'conversations', convId, 'members'), limit(100));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as ConversationMember)),
    (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${convId}/members`)
  );
}

export async function startDirectConversation(
  me: UserPrivate,
  peer: { uid: string; displayName: string; phoneNumber: string; photoUrl?: string; isDemo?: boolean }
): Promise<string> {
  const convId = directConversationId(me.uid, peer.uid);
  const existingRef = await getDoc(doc(db, 'users', me.uid, 'conversationRefs', convId));
  if (existingRef.exists()) {
    return convId;
  }

  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'conversations', convId), {
    id: convId,
    type: 'direct',
    title: clampStr(peer.displayName, 100),
    description: `Private conversation between ${me.displayName} and ${peer.displayName}`.slice(0, 500),
    photoUrl: clampStr(peer.photoUrl, 1000),
    createdBy: me.uid,
    lastMessageText: 'Conversation started',
    lastMessageAt: now,
    lastMessageSenderName: me.displayName,
    extractionMode: me.extractionMode || 'hybrid',
    memberCount: 2,
    isDemo: Boolean(peer.isDemo),
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', convId, 'members', me.uid), {
    uid: me.uid,
    role: 'owner',
    displayName: clampStr(me.displayName, 80),
    phoneNumber: clampStr(me.phoneNumber, 24),
    photoUrl: clampStr(me.photoUrl, 1000),
    typing: false,
    isDemoMember: false,
    joinedAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', convId, 'members', peer.uid), {
    uid: peer.uid,
    role: 'member',
    displayName: clampStr(peer.displayName, 80),
    phoneNumber: clampStr(peer.phoneNumber, 24),
    photoUrl: clampStr(peer.photoUrl, 1000),
    typing: false,
    isDemoMember: Boolean(peer.isDemo),
    joinedAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'users', me.uid, 'conversationRefs', convId), {
    conversationId: convId,
    userId: me.uid,
    type: 'direct',
    title: clampStr(peer.displayName, 100),
    photoUrl: clampStr(peer.photoUrl, 1000),
    lastMessageText: 'Conversation started',
    lastMessageAt: now,
    lastMessageSenderName: me.displayName,
    unreadCount: 0,
    pinned: false,
    archived: false,
    isDemo: Boolean(peer.isDemo),
    updatedAt: now,
  });

  if (!peer.isDemo) {
    batch.set(doc(db, 'users', peer.uid, 'conversationRefs', convId), {
      conversationId: convId,
      userId: peer.uid,
      type: 'direct',
      title: clampStr(me.displayName, 100),
      photoUrl: clampStr(me.photoUrl, 1000),
      lastMessageText: 'Conversation started',
      lastMessageAt: now,
      lastMessageSenderName: me.displayName,
      unreadCount: 1,
      pinned: false,
      archived: false,
      isDemo: false,
      updatedAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
  }
  return convId;
}

export async function createGroupConversation(params: {
  me: UserPrivate;
  title: string;
  description: string;
  members: Contact[];
}): Promise<string> {
  const convId = generateId('grp');
  const batch = writeBatch(db);
  const now = serverTimestamp();

  batch.set(doc(db, 'conversations', convId), {
    id: convId,
    type: 'group',
    title: clampStr(params.title.trim(), 100),
    description: clampStr(params.description.trim(), 500),
    photoUrl: '',
    createdBy: params.me.uid,
    lastMessageText: `${params.me.displayName} created this group`,
    lastMessageAt: now,
    lastMessageSenderName: params.me.displayName,
    extractionMode: params.me.extractionMode || 'hybrid',
    memberCount: params.members.length + 1,
    isDemo: false,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', convId, 'members', params.me.uid), {
    uid: params.me.uid,
    role: 'owner',
    displayName: clampStr(params.me.displayName, 80),
    phoneNumber: clampStr(params.me.phoneNumber, 24),
    photoUrl: clampStr(params.me.photoUrl, 1000),
    typing: false,
    isDemoMember: false,
    joinedAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'users', params.me.uid, 'conversationRefs', convId), {
    conversationId: convId,
    userId: params.me.uid,
    type: 'group',
    title: clampStr(params.title.trim(), 100),
    photoUrl: '',
    lastMessageText: `${params.me.displayName} created this group`,
    lastMessageAt: now,
    lastMessageSenderName: params.me.displayName,
    unreadCount: 0,
    pinned: false,
    archived: false,
    isDemo: false,
    updatedAt: now,
  });

  for (const m of params.members) {
    batch.set(doc(db, 'conversations', convId, 'members', m.contactUid), {
      uid: m.contactUid,
      role: 'member',
      displayName: clampStr(m.displayName, 80),
      phoneNumber: clampStr(m.phoneNumber, 24),
      photoUrl: clampStr(m.photoUrl, 1000),
      typing: false,
      isDemoMember: Boolean(m.isDemo),
      joinedAt: now,
      updatedAt: now,
    });
    if (!m.isDemo) {
      batch.set(doc(db, 'users', m.contactUid, 'conversationRefs', convId), {
        conversationId: convId,
        userId: m.contactUid,
        type: 'group',
        title: clampStr(params.title.trim(), 100),
        photoUrl: '',
        lastMessageText: `${params.me.displayName} added you to this group`,
        lastMessageAt: now,
        lastMessageSenderName: params.me.displayName,
        unreadCount: 1,
        pinned: false,
        archived: false,
        isDemo: false,
        updatedAt: now,
      });
    }
  }

  const sysMsgId = generateId('msg');
  batch.set(doc(db, 'conversations', convId, 'messages', sysMsgId), {
    id: sysMsgId,
    conversationId: convId,
    senderId: params.me.uid,
    senderName: clampStr(params.me.displayName, 80),
    type: 'system',
    text: `${params.me.displayName} created group "${params.title.trim()}"`,
    edited: false,
    deleted: false,
    pinned: false,
    status: 'read',
    isAiGenerated: false,
    createdAt: now,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}`);
  }
  return convId;
}

export async function updateConversationRefState(
  ownerUid: string,
  convId: string,
  patch: Partial<Pick<ConversationRef, 'pinned' | 'archived' | 'unreadCount'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', ownerUid, 'conversationRefs', convId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${ownerUid}/conversationRefs/${convId}`);
  }
}

export async function updateGroupSettings(
  convId: string,
  patch: Partial<Pick<Conversation, 'title' | 'description' | 'extractionMode' | 'pinnedMessageId'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}`);
  }
}

export async function updateMemberRole(convId: string, memberUid: string, role: 'admin' | 'member'): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'members', memberUid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/members/${memberUid}`);
  }
}

export async function setTypingStatus(convId: string, uid: string, typing: boolean): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'members', uid), {
      typing,
      updatedAt: serverTimestamp(),
    });
  } catch {
    // non-fatal
  }
}

export async function addMemberToGroup(convId: string, convTitle: string, contact: Contact, currentCount: number): Promise<void> {
  const batch = writeBatch(db);
  const now = serverTimestamp();
  batch.set(doc(db, 'conversations', convId, 'members', contact.contactUid), {
    uid: contact.contactUid,
    role: 'member',
    displayName: clampStr(contact.displayName, 80),
    phoneNumber: clampStr(contact.phoneNumber, 24),
    photoUrl: clampStr(contact.photoUrl, 1000),
    typing: false,
    isDemoMember: Boolean(contact.isDemo),
    joinedAt: now,
    updatedAt: now,
  });
  batch.update(doc(db, 'conversations', convId), {
    memberCount: currentCount + 1,
    updatedAt: now,
  });
  if (!contact.isDemo) {
    batch.set(doc(db, 'users', contact.contactUid, 'conversationRefs', convId), {
      conversationId: convId,
      userId: contact.contactUid,
      type: 'group',
      title: clampStr(convTitle, 100),
      photoUrl: '',
      lastMessageText: 'You were added to this group',
      lastMessageAt: now,
      lastMessageSenderName: 'System',
      unreadCount: 1,
      pinned: false,
      archived: false,
      isDemo: false,
      updatedAt: now,
    });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}/members/${contact.contactUid}`);
  }
}

export async function removeMemberFromGroup(convId: string, memberUid: string, currentCount: number): Promise<void> {
  const batch = writeBatch(db);
  batch.delete(doc(db, 'conversations', convId, 'members', memberUid));
  batch.update(doc(db, 'conversations', convId), {
    memberCount: Math.max(1, currentCount - 1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `conversations/${convId}/members/${memberUid}`);
  }
}

// ---------- Messages ----------

export function subscribeMessages(convId: string, cb: (messages: Message[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'conversations', convId, 'messages'),
    orderBy('createdAt', 'asc'),
    limit(150)
  );
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as Message)),
    (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${convId}/messages`)
  );
}

export async function sendMessage(params: {
  convId: string;
  senderId: string;
  senderName: string;
  senderPhotoUrl?: string;
  type?: MessageType;
  text: string;
  attachmentName?: string;
  attachmentUrl?: string;
  attachmentSize?: number;
  locationLabel?: string;
  replyTo?: Message | null;
  forwardedFrom?: string;
  isAiGenerated?: boolean;
  aiAgentName?: string;
  memberUids?: string[];
  demoMemberUids?: string[];
}): Promise<string> {
  const messageId = generateId('msg');
  const now = serverTimestamp();
  const batch = writeBatch(db);
  const preview = clampStr(
    params.type === 'location'
      ? `Location: ${params.locationLabel || params.text}`
      : params.attachmentName
      ? `${params.attachmentName}`
      : params.text,
    260
  );

  const msgData: Record<string, unknown> = {
    id: messageId,
    conversationId: params.convId,
    senderId: params.senderId,
    senderName: clampStr(params.senderName, 80),
    senderPhotoUrl: clampStr(params.senderPhotoUrl, 1000),
    type: params.type || 'text',
    text: clampStr(params.text, 4000),
    edited: false,
    deleted: false,
    pinned: false,
    status: 'delivered',
    isAiGenerated: Boolean(params.isAiGenerated),
    clientMessageId: messageId,
    createdAt: now,
    updatedAt: now,
  };
  if (params.attachmentName) msgData.attachmentName = clampStr(params.attachmentName, 200);
  if (params.attachmentUrl) msgData.attachmentUrl = clampStr(params.attachmentUrl, 1000);
  if (typeof params.attachmentSize === 'number') msgData.attachmentSize = params.attachmentSize;
  if (params.locationLabel) msgData.locationLabel = clampStr(params.locationLabel, 200);
  if (params.replyTo) {
    msgData.replyToId = params.replyTo.id;
    msgData.replyToText = clampStr(params.replyTo.text, 300);
    msgData.replyToSender = clampStr(params.replyTo.senderName, 80);
  }
  if (params.forwardedFrom) msgData.forwardedFrom = clampStr(params.forwardedFrom, 100);
  if (params.aiAgentName) msgData.aiAgentName = clampStr(params.aiAgentName, 80);

  batch.set(doc(db, 'conversations', params.convId, 'messages', messageId), msgData);
  batch.update(doc(db, 'conversations', params.convId), {
    lastMessageText: preview,
    lastMessageAt: now,
    lastMessageSenderName: clampStr(params.senderName, 80),
    updatedAt: now,
  });

  // Update own conversationRef
  batch.update(doc(db, 'users', params.senderId, 'conversationRefs', params.convId), {
    lastMessageText: preview,
    lastMessageAt: now,
    lastMessageSenderName: clampStr(params.senderName, 80),
    unreadCount: 0,
    updatedAt: now,
  });

  // Update real peer conversationRefs & notify
  const demoSet = new Set(params.demoMemberUids || []);
  for (const uid of params.memberUids || []) {
    if (uid === params.senderId || demoSet.has(uid)) continue;
    batch.update(doc(db, 'users', uid, 'conversationRefs', params.convId), {
      lastMessageText: preview,
      lastMessageAt: now,
      lastMessageSenderName: clampStr(params.senderName, 80),
      unreadCount: increment(1),
      updatedAt: now,
    });
    const nid = generateId('ntf');
    batch.set(doc(db, 'users', uid, 'notifications', nid), {
      ownerId: uid,
      senderId: params.senderId,
      type: params.isAiGenerated ? 'ai_agent_reply' : 'new_message',
      title: clampStr(params.senderName, 140),
      body: clampStr(preview, 400),
      conversationId: params.convId,
      messageId,
      read: false,
      createdAt: now,
    });
  }

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${params.convId}/messages/${messageId}`);
  }
  return messageId;
}

export async function editMessageText(convId: string, messageId: string, newText: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', messageId), {
      text: clampStr(newText, 4000),
      edited: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${messageId}`);
  }
}

export async function softDeleteMessage(convId: string, messageId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', messageId), {
      text: 'This message was deleted',
      deleted: true,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${messageId}`);
  }
}

export async function togglePinMessage(convId: string, messageId: string, pinned: boolean): Promise<void> {
  const batch = writeBatch(db);
  batch.update(doc(db, 'conversations', convId, 'messages', messageId), {
    pinned,
    updatedAt: serverTimestamp(),
  });
  batch.update(doc(db, 'conversations', convId), {
    pinnedMessageId: pinned ? messageId : '',
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${messageId}`);
  }
}

export async function toggleMessageReaction(convId: string, msg: Message, emoji: string): Promise<void> {
  const current = Array.isArray(msg.reactions) ? [...msg.reactions] : [];
  const idx = current.indexOf(emoji);
  if (idx >= 0) {
    current.splice(idx, 1);
  } else if (current.length < 12) {
    current.push(emoji);
  }
  try {
    await updateDoc(doc(db, 'conversations', convId, 'messages', msg.id), {
      reactions: current,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/messages/${msg.id}`);
  }
}

// ---------- AI Agents & Logs ----------

export function subscribeAgents(convId: string, cb: (agents: AgentConfig[]) => void): Unsubscribe {
  const q = query(collection(db, 'conversations', convId, 'agents'), limit(20));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as AgentConfig)),
    (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${convId}/agents`)
  );
}

export async function saveAgentConfig(
  convId: string,
  ownerId: string,
  agent: Omit<AgentConfig, 'id' | 'conversationId' | 'ownerId' | 'createdAt' | 'updatedAt'> & { id?: string }
): Promise<string> {
  const id = agent.id || `agent_${ownerId.slice(0, 12)}`;
  const ref = doc(db, 'conversations', convId, 'agents', id);
  const existing = await getDoc(ref);
  const now = serverTimestamp();

  const status = agent.manualTakeover
    ? 'takeover'
    : !agent.enabled
    ? 'paused'
    : agent.expiresAt && new Date(agent.expiresAt).getTime() < Date.now()
    ? 'expired'
    : 'active';

  const payload = {
    id,
    conversationId: convId,
    ownerId,
    name: clampStr(agent.name.trim() || 'Personal Assistant', 80),
    enabled: agent.enabled,
    startTime: clampStr(agent.startTime, 40),
    endTime: clampStr(agent.endTime, 40),
    expiresAt: clampStr(agent.expiresAt, 40),
    context: clampStr(agent.context, 2000),
    knownFacts: clampStr(agent.knownFacts, 2000),
    faqs: clampStr(agent.faqs, 2000),
    allowedTopics: clampStr(agent.allowedTopics, 600),
    restrictedTopics: clampStr(agent.restrictedTopics, 600),
    responseLanguage: clampStr(agent.responseLanguage || 'English', 40),
    responseTone: agent.responseTone,
    unknownFallback: clampStr(agent.unknownFallback || 'I am currently unavailable and will follow up soon.', 400),
    confidenceThreshold: Math.max(0, Math.min(1, Number(agent.confidenceThreshold))),
    maxReplies: Math.max(1, Math.min(100, Math.round(Number(agent.maxReplies)))),
    replyCount: Math.max(0, Math.round(Number(agent.replyCount || 0))),
    manualTakeover: Boolean(agent.manualTakeover),
    discloseAi: Boolean(agent.discloseAi),
    status,
    updatedAt: now,
  };

  try {
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: now });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}/agents/${id}`);
  }
  return id;
}

export async function addAgentLog(
  convId: string,
  ownerId: string,
  agentId: string,
  log: Omit<AgentLog, 'id' | 'agentId' | 'conversationId' | 'ownerId' | 'createdAt'>
): Promise<void> {
  const id = generateId('alog');
  try {
    await setDoc(doc(db, 'conversations', convId, 'agentLogs', id), {
      id,
      agentId,
      conversationId: convId,
      ownerId,
      incomingText: clampStr(log.incomingText, 1000),
      replyText: clampStr(log.replyText, 1500),
      outcome: log.outcome,
      confidence: Math.max(0, Math.min(1, log.confidence)),
      reason: clampStr(log.reason, 400),
      needsHumanAttention: Boolean(log.needsHumanAttention),
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}/agentLogs/${id}`);
  }
}

export function subscribeAgentLogs(convId: string, ownerId: string, cb: (logs: AgentLog[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'conversations', convId, 'agentLogs'),
    where('ownerId', '==', ownerId),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => d.data() as AgentLog);
      items.sort((a, b) => (b.createdAt?.toDate?.()?.getTime?.() || 0) - (a.createdAt?.toDate?.()?.getTime?.() || 0));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${convId}/agentLogs`)
  );
}

// ---------- Tasks & Comments ----------

export function subscribeTasks(convId: string, cb: (tasks: TaskItem[]) => void): Unsubscribe {
  const q = query(collection(db, 'conversations', convId, 'tasks'), orderBy('createdAt', 'desc'), limit(100));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as TaskItem)),
    (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${convId}/tasks`)
  );
}

export async function createTask(
  convId: string,
  task: {
    title: string;
    description?: string;
    createdBy: string;
    createdByName: string;
    assignedToUid?: string;
    assignedToName?: string;
    deadlineIso?: string;
    deadlinePhrase?: string;
    priority: TaskPriority;
    status?: TaskStatus;
    confirmationStatus?: 'confirmed' | 'suggested';
    sourceMessageId?: string;
    sourceMessageText?: string;
    extractionConfidence?: number;
    reminderOffsets?: string[];
    aiExtracted?: boolean;
  }
): Promise<string> {
  const id = generateId('tsk');
  const now = serverTimestamp();
  const payload: Record<string, unknown> = {
    id,
    conversationId: convId,
    title: clampStr(task.title.trim(), 160),
    description: clampStr(task.description, 1000),
    createdBy: task.createdBy,
    createdByName: clampStr(task.createdByName, 80),
    assignedToUid: clampStr(task.assignedToUid, 128),
    assignedToName: clampStr(task.assignedToName, 80),
    deadlineIso: clampStr(task.deadlineIso, 64),
    deadlinePhrase: clampStr(task.deadlinePhrase, 120),
    priority: task.priority,
    status: task.status || (task.assignedToName ? 'assigned' : 'pending'),
    confirmationStatus: task.confirmationStatus || 'confirmed',
    sourceMessageId: clampStr(task.sourceMessageId, 128),
    sourceMessageText: clampStr(task.sourceMessageText, 400),
    reminderOffsets: (task.reminderOffsets || ['24h before', '1h before']).slice(0, 6),
    commentCount: 0,
    aiExtracted: Boolean(task.aiExtracted),
    createdAt: now,
    updatedAt: now,
  };
  if (typeof task.extractionConfidence === 'number') {
    payload.extractionConfidence = Math.max(0, Math.min(1, task.extractionConfidence));
  }

  try {
    await setDoc(doc(db, 'conversations', convId, 'tasks', id), payload);
    if (task.deadlineIso) {
      await createReminder(convId, task.createdBy, {
        targetType: 'task',
        targetId: id,
        targetTitle: task.title,
        offsetLabel: '24h before',
        scheduledForIso: task.deadlineIso,
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}/tasks/${id}`);
  }
  return id;
}

export async function updateTaskStatus(
  convId: string,
  taskId: string,
  status: TaskStatus,
  actor: { uid: string; displayName: string },
  completionNotes?: string
): Promise<void> {
  const patch: Record<string, unknown> = {
    status,
    updatedAt: serverTimestamp(),
  };
  if (status === 'completed') {
    patch.completedByUid = actor.uid;
    patch.completedByName = clampStr(actor.displayName, 80);
    patch.completedAt = new Date().toISOString();
    if (completionNotes !== undefined) patch.completionNotes = clampStr(completionNotes, 500);
  }
  try {
    await updateDoc(doc(db, 'conversations', convId, 'tasks', taskId), patch);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/tasks/${taskId}`);
  }
}

export async function updateTaskDetails(
  convId: string,
  taskId: string,
  patch: Partial<Pick<TaskItem, 'title' | 'description' | 'assignedToUid' | 'assignedToName' | 'deadlineIso' | 'deadlinePhrase' | 'priority' | 'status' | 'confirmationStatus'>>
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'tasks', taskId), {
      ...patch,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/tasks/${taskId}`);
  }
}

export async function deleteTask(convId: string, taskId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'conversations', convId, 'tasks', taskId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `conversations/${convId}/tasks/${taskId}`);
  }
}

export async function addTaskComment(
  convId: string,
  taskId: string,
  author: { uid: string; displayName: string },
  text: string
): Promise<void> {
  const id = generateId('cmt');
  const batch = writeBatch(db);
  batch.set(doc(db, 'conversations', convId, 'tasks', taskId, 'comments', id), {
    id,
    taskId,
    authorId: author.uid,
    authorName: clampStr(author.displayName, 80),
    text: clampStr(text.trim(), 1000),
    createdAt: serverTimestamp(),
  });
  batch.update(doc(db, 'conversations', convId, 'tasks', taskId), {
    commentCount: increment(1),
    updatedAt: serverTimestamp(),
  });
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `conversations/${convId}/tasks/${taskId}/comments/${id}`);
  }
}

export function subscribeTaskComments(convId: string, taskId: string, cb: (comments: TaskComment[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'conversations', convId, 'tasks', taskId, 'comments'),
    orderBy('createdAt', 'asc'),
    limit(50)
  );
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as TaskComment)),
    (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${convId}/tasks/${taskId}/comments`)
  );
}

// ---------- Events & Reminders ----------

export function subscribeEvents(convId: string, cb: (events: CalendarEvent[]) => void): Unsubscribe {
  const q = query(collection(db, 'conversations', convId, 'events'), orderBy('eventDateIso', 'asc'), limit(100));
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as CalendarEvent)),
    (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${convId}/events`)
  );
}

export async function createEvent(
  convId: string,
  event: {
    title: string;
    description?: string;
    eventDateIso: string;
    startTime?: string;
    endTime?: string;
    timezone: string;
    location?: string;
    category: EventCategory;
    organizerName?: string;
    participantSummary?: string;
    sourceMessageId?: string;
    sourceMessageText?: string;
    datePhrase?: string;
    reminderOffsets?: string[];
    confirmationStatus?: 'confirmed' | 'suggested';
    createdBy: string;
    aiExtracted?: boolean;
  }
): Promise<string> {
  const id = generateId('evt');
  const now = serverTimestamp();
  try {
    await setDoc(doc(db, 'conversations', convId, 'events', id), {
      id,
      conversationId: convId,
      title: clampStr(event.title.trim(), 160),
      description: clampStr(event.description, 1000),
      eventDateIso: clampStr(event.eventDateIso, 64),
      startTime: clampStr(event.startTime, 32),
      endTime: clampStr(event.endTime, 32),
      timezone: clampStr(event.timezone || 'Asia/Kolkata', 64),
      location: clampStr(event.location, 200),
      category: event.category,
      organizerName: clampStr(event.organizerName, 80),
      participantSummary: clampStr(event.participantSummary, 300),
      sourceMessageId: clampStr(event.sourceMessageId, 128),
      sourceMessageText: clampStr(event.sourceMessageText, 400),
      datePhrase: clampStr(event.datePhrase, 120),
      reminderOffsets: (event.reminderOffsets || ['1 day before', '30 min before']).slice(0, 6),
      confirmationStatus: event.confirmationStatus || 'confirmed',
      createdBy: event.createdBy,
      aiExtracted: Boolean(event.aiExtracted),
      createdAt: now,
      updatedAt: now,
    });
    await createReminder(convId, event.createdBy, {
      targetType: 'event',
      targetId: id,
      targetTitle: event.title,
      offsetLabel: '30 min before',
      scheduledForIso: event.eventDateIso,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}/events/${id}`);
  }
  return id;
}

export async function updateEventStatus(
  convId: string,
  eventId: string,
  confirmationStatus: 'confirmed' | 'suggested' | 'cancelled'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'events', eventId), {
      confirmationStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/events/${eventId}`);
  }
}

export async function deleteEvent(convId: string, eventId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'conversations', convId, 'events', eventId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `conversations/${convId}/events/${eventId}`);
  }
}

export async function createReminder(
  convId: string,
  ownerId: string,
  r: { targetType: 'task' | 'event'; targetId: string; targetTitle: string; offsetLabel: string; scheduledForIso: string }
): Promise<void> {
  const id = generateId('rem');
  try {
    await setDoc(doc(db, 'conversations', convId, 'reminders', id), {
      id,
      conversationId: convId,
      ownerId,
      targetType: r.targetType,
      targetId: r.targetId,
      targetTitle: clampStr(r.targetTitle, 160),
      offsetLabel: clampStr(r.offsetLabel, 40),
      scheduledForIso: clampStr(r.scheduledForIso, 64),
      status: 'scheduled',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}/reminders/${id}`);
  }
}

// ---------- Extractions ----------

export function subscribeExtractions(convId: string, cb: (items: ExtractionSuggestion[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'conversations', convId, 'extractions'),
    orderBy('createdAt', 'desc'),
    limit(40)
  );
  return onSnapshot(
    q,
    (snap) => cb(snap.docs.map((d) => d.data() as ExtractionSuggestion)),
    (err) => handleFirestoreError(err, OperationType.LIST, `conversations/${convId}/extractions`)
  );
}

export async function createExtraction(
  convId: string,
  data: Omit<ExtractionSuggestion, 'id' | 'conversationId' | 'createdAt' | 'updatedAt'>
): Promise<string> {
  const id = generateId('ext');
  const now = serverTimestamp();
  const payload: Record<string, unknown> = {
    id,
    conversationId: convId,
    kind: data.kind,
    title: clampStr(data.title, 160),
    confidence: Math.max(0, Math.min(1, data.confidence)),
    status: data.status,
    createdBy: data.createdBy,
    createdAt: now,
    updatedAt: now,
  };
  if (data.sourceMessageId) payload.sourceMessageId = clampStr(data.sourceMessageId, 128);
  if (data.sourceMessageText) payload.sourceMessageText = clampStr(data.sourceMessageText, 500);
  if (data.description) payload.description = clampStr(data.description, 600);
  if (data.responsibleName) payload.responsibleName = clampStr(data.responsibleName, 80);
  if (data.datePhrase) payload.datePhrase = clampStr(data.datePhrase, 120);
  if (data.resolvedIso) payload.resolvedIso = clampStr(data.resolvedIso, 64);
  if (data.startTime) payload.startTime = clampStr(data.startTime, 32);
  if (data.location) payload.location = clampStr(data.location, 200);
  if (data.priority) payload.priority = data.priority;
  if (data.category) payload.category = clampStr(data.category, 40);
  if (data.matchedTaskId) payload.matchedTaskId = clampStr(data.matchedTaskId, 128);
  if (data.reason) payload.reason = clampStr(data.reason, 400);

  try {
    await setDoc(doc(db, 'conversations', convId, 'extractions', id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `conversations/${convId}/extractions/${id}`);
  }
  return id;
}

export async function updateExtractionStatus(
  convId: string,
  extractionId: string,
  status: 'accepted' | 'rejected' | 'ignored'
): Promise<void> {
  try {
    await updateDoc(doc(db, 'conversations', convId, 'extractions', extractionId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `conversations/${convId}/extractions/${extractionId}`);
  }
}

// ---------- Notifications ----------

export function subscribeNotifications(ownerUid: string, cb: (list: AppNotification[]) => void): Unsubscribe {
  const q = query(
    collection(db, 'users', ownerUid, 'notifications'),
    where('ownerId', '==', ownerUid),
    limit(60)
  );
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<AppNotification, 'id'>) }));
      items.sort((a, b) => (b.createdAt?.toDate?.()?.getTime?.() || 0) - (a.createdAt?.toDate?.()?.getTime?.() || 0));
      cb(items);
    },
    (err) => handleFirestoreError(err, OperationType.LIST, `users/${ownerUid}/notifications`)
  );
}

export async function createSelfNotification(
  ownerUid: string,
  params: {
    type: NotificationType;
    title: string;
    body: string;
    conversationId?: string;
    messageId?: string;
    taskId?: string;
    eventId?: string;
  }
): Promise<void> {
  const id = generateId('ntf');
  try {
    await setDoc(doc(db, 'users', ownerUid, 'notifications', id), {
      ownerId: ownerUid,
      senderId: ownerUid,
      type: params.type,
      title: clampStr(params.title, 140),
      body: clampStr(params.body, 400),
      conversationId: clampStr(params.conversationId, 128),
      messageId: clampStr(params.messageId, 128),
      taskId: clampStr(params.taskId, 128),
      eventId: clampStr(params.eventId, 128),
      read: false,
      createdAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `users/${ownerUid}/notifications/${id}`);
  }
}

export async function markNotificationRead(ownerUid: string, notifId: string): Promise<void> {
  try {
    await updateDoc(doc(db, 'users', ownerUid, 'notifications', notifId), {
      read: true,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${ownerUid}/notifications/${notifId}`);
  }
}

export async function markAllNotificationsRead(ownerUid: string, unreadIds: string[]): Promise<void> {
  if (unreadIds.length === 0) return;
  const batch = writeBatch(db);
  for (const id of unreadIds.slice(0, 50)) {
    batch.update(doc(db, 'users', ownerUid, 'notifications', id), { read: true });
  }
  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${ownerUid}/notifications`);
  }
}

export async function fetchAllUserWorkspaceData(ownerUid: string, convIds: string[]): Promise<{
  tasks: TaskItem[];
  events: CalendarEvent[];
  agents: AgentConfig[];
  agentLogs: AgentLog[];
  reminders: Reminder[];
  recentMessages: Message[];
}> {
  const tasks: TaskItem[] = [];
  const events: CalendarEvent[] = [];
  const agents: AgentConfig[] = [];
  const agentLogs: AgentLog[] = [];
  const reminders: Reminder[] = [];
  const recentMessages: Message[] = [];

  await Promise.all(
    convIds.slice(0, 12).map(async (convId) => {
      try {
        const [tSnap, eSnap, aSnap, lSnap, rSnap, mSnap] = await Promise.all([
          getDocs(query(collection(db, 'conversations', convId, 'tasks'), limit(40))),
          getDocs(query(collection(db, 'conversations', convId, 'events'), limit(30))),
          getDocs(query(collection(db, 'conversations', convId, 'agents'), limit(10))),
          getDocs(query(collection(db, 'conversations', convId, 'agentLogs'), where('ownerId', '==', ownerUid), limit(20))),
          getDocs(query(collection(db, 'conversations', convId, 'reminders'), where('ownerId', '==', ownerUid), limit(20))),
          getDocs(query(collection(db, 'conversations', convId, 'messages'), orderBy('createdAt', 'desc'), limit(15))),
        ]);
        tSnap.forEach((d) => tasks.push(d.data() as TaskItem));
        eSnap.forEach((d) => events.push(d.data() as CalendarEvent));
        aSnap.forEach((d) => agents.push(d.data() as AgentConfig));
        lSnap.forEach((d) => agentLogs.push(d.data() as AgentLog));
        rSnap.forEach((d) => reminders.push(d.data() as Reminder));
        mSnap.forEach((d) => recentMessages.push(d.data() as Message));
      } catch {
        // Skip inaccessible or deleted conversation
      }
    })
  );

  return { tasks, events, agents, agentLogs, reminders, recentMessages };
}
