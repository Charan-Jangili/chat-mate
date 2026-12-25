import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';
import type { UserPrivate } from '../types/chatmate';

const AVATAR_PRIYA = '/src/assets/images/avatar_priya_1798190545735.jpg';
const AVATAR_COORD = '/src/assets/images/avatar_coordinator_1798190546962.jpg';

export async function seedSampleWorkspace(me: UserPrivate): Promise<{ primaryConvId: string }> {
  const prefix = me.uid.slice(0, 10).replace(/[^a-zA-Z0-9]/g, '');
  const dmCoordId = `demo_dm_coord_${prefix}`;
  const grpCapstoneId = `demo_grp_cap_${prefix}`;
  const now = serverTimestamp();

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const inThreeDays = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const reviewDate = new Date(Date.now() + 6 * 24 * 60 * 60 * 1000).toISOString();
  const interviewExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  const batch = writeBatch(db);

  // Sample contacts (scoped inside current user's contacts)
  batch.set(doc(db, 'users', me.uid, 'contacts', `demo_priya_${prefix}`), {
    contactUid: `demo_priya_${prefix}`,
    displayName: 'Priya Nair (Sample)',
    username: 'priya.nair',
    phoneNumber: '+91 98450 11223',
    phoneKey: '919845011223',
    photoUrl: AVATAR_PRIYA,
    about: 'ML & Backend Lead · Final Year CSE',
    blocked: false,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'users', me.uid, 'contacts', `demo_coord_${prefix}`), {
    contactUid: `demo_coord_${prefix}`,
    displayName: 'Dr. Kavita Rao (Coordinator)',
    username: 'kavita.coord',
    phoneNumber: '+91 98450 33445',
    phoneKey: '919845033445',
    photoUrl: AVATAR_COORD,
    about: 'Placement & Capstone Coordinator',
    blocked: false,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  });

  // 1. Direct conversation: Placement Coordinator (with configured AI Auto-Reply Agent)
  batch.set(doc(db, 'conversations', dmCoordId), {
    id: dmCoordId,
    type: 'direct',
    title: 'Dr. Kavita Rao (Coordinator)',
    description: 'Sample placement & project review thread with an active AI Auto-Reply Agent.',
    photoUrl: AVATAR_COORD,
    createdBy: me.uid,
    lastMessageText: 'Sample: Have you completed the project submission?',
    lastMessageAt: now,
    lastMessageSenderName: 'Dr. Kavita Rao',
    extractionMode: 'hybrid',
    memberCount: 2,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', dmCoordId, 'members', me.uid), {
    uid: me.uid,
    role: 'owner',
    displayName: me.displayName,
    phoneNumber: me.phoneNumber,
    photoUrl: me.photoUrl || '',
    typing: false,
    isDemoMember: false,
    joinedAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', dmCoordId, 'members', `demo_coord_${prefix}`), {
    uid: `demo_coord_${prefix}`,
    role: 'member',
    displayName: 'Dr. Kavita Rao (Coordinator)',
    phoneNumber: '+91 98450 33445',
    photoUrl: AVATAR_COORD,
    typing: false,
    isDemoMember: true,
    joinedAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'users', me.uid, 'conversationRefs', dmCoordId), {
    conversationId: dmCoordId,
    userId: me.uid,
    type: 'direct',
    title: 'Dr. Kavita Rao (Coordinator)',
    photoUrl: AVATAR_COORD,
    lastMessageText: 'Have you completed the project submission?',
    lastMessageAt: now,
    lastMessageSenderName: 'Dr. Kavita Rao',
    unreadCount: 1,
    pinned: true,
    archived: false,
    isDemo: true,
    updatedAt: now,
  });

  // Messages in DM (stored with owner's senderId per security invariant, marked as sample system/text)
  batch.set(doc(db, 'conversations', dmCoordId, 'messages', 'demo_m1'), {
    id: 'demo_m1',
    conversationId: dmCoordId,
    senderId: me.uid,
    senderName: me.displayName,
    type: 'system',
    text: 'Sample thread loaded. Try the AI Agent tab on the right to simulate an incoming message like "Have you completed the project submission?"',
    edited: false,
    deleted: false,
    pinned: false,
    status: 'read',
    isAiGenerated: false,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', dmCoordId, 'messages', 'demo_m2'), {
    id: 'demo_m2',
    conversationId: dmCoordId,
    senderId: me.uid,
    senderName: 'Dr. Kavita Rao (Sample)',
    senderPhotoUrl: AVATAR_COORD,
    type: 'text',
    text: 'Have you completed the project submission? Also, our project review is next week at 10 AM in the seminar hall.',
    edited: false,
    deleted: false,
    pinned: false,
    status: 'read',
    isAiGenerated: false,
    createdAt: now,
    updatedAt: now,
  });

  // Pre-configured Personal AI Auto-Reply Agent
  batch.set(doc(db, 'conversations', dmCoordId, 'agents', `agent_${prefix}`), {
    id: `agent_${prefix}`,
    conversationId: dmCoordId,
    ownerId: me.uid,
    name: 'Interview Mode Assistant',
    enabled: true,
    startTime: '10:00',
    endTime: '13:00',
    expiresAt: interviewExpiry,
    context: 'I am attending a technical interview from 10 AM to 1 PM today and cannot answer messages immediately.',
    knownFacts: '- Project submission is completed.\n- I can attend a meeting tomorrow after 2 PM.\n- Final PPT slides are uploaded to the shared drive.\n- Do not make additional commitments or confirm new deadlines.',
    faqs: 'Q: Are you available for a quick call?\nA: I am in an interview until 1 PM, but I can join a meeting tomorrow.',
    allowedTopics: 'project submission, meeting availability, presentation status',
    restrictedTopics: 'salary expectations, passwords, personal finances, other job offers',
    responseLanguage: 'English',
    responseTone: 'professional',
    unknownFallback: 'I am currently unavailable and will reply personally after my interview.',
    confidenceThreshold: 0.65,
    maxReplies: 10,
    replyCount: 1,
    manualTakeover: false,
    discloseAi: true,
    status: 'active',
    createdAt: now,
    updatedAt: now,
  });

  // 2. Group conversation: Capstone CSE Team
  batch.set(doc(db, 'conversations', grpCapstoneId), {
    id: grpCapstoneId,
    type: 'group',
    title: 'Capstone CSE Team (Sample)',
    description: 'Final-year project group with shared tasks, event calendar, and AI extraction.',
    photoUrl: '',
    createdBy: me.uid,
    lastMessageText: 'Please finish the project documentation by Friday.',
    lastMessageAt: now,
    lastMessageSenderName: 'Priya Nair',
    extractionMode: 'hybrid',
    memberCount: 3,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', grpCapstoneId, 'members', me.uid), {
    uid: me.uid,
    role: 'owner',
    displayName: me.displayName,
    phoneNumber: me.phoneNumber,
    photoUrl: me.photoUrl || '',
    typing: false,
    isDemoMember: false,
    joinedAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', grpCapstoneId, 'members', `demo_priya_${prefix}`), {
    uid: `demo_priya_${prefix}`,
    role: 'admin',
    displayName: 'Priya Nair (Sample)',
    phoneNumber: '+91 98450 11223',
    photoUrl: AVATAR_PRIYA,
    typing: false,
    isDemoMember: true,
    joinedAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', grpCapstoneId, 'members', `demo_coord_${prefix}`), {
    uid: `demo_coord_${prefix}`,
    role: 'member',
    displayName: 'Dr. Kavita Rao (Coordinator)',
    phoneNumber: '+91 98450 33445',
    photoUrl: AVATAR_COORD,
    typing: false,
    isDemoMember: true,
    joinedAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'users', me.uid, 'conversationRefs', grpCapstoneId), {
    conversationId: grpCapstoneId,
    userId: me.uid,
    type: 'group',
    title: 'Capstone CSE Team (Sample)',
    photoUrl: '',
    lastMessageText: 'Complete the project documentation by Friday.',
    lastMessageAt: now,
    lastMessageSenderName: 'Priya Nair',
    unreadCount: 0,
    pinned: true,
    archived: false,
    isDemo: true,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', grpCapstoneId, 'messages', 'demo_gm1'), {
    id: 'demo_gm1',
    conversationId: grpCapstoneId,
    senderId: me.uid,
    senderName: 'Priya Nair (Sample)',
    senderPhotoUrl: AVATAR_PRIYA,
    type: 'text',
    text: `${me.displayName.split(' ')[0]}, please complete the project documentation by Friday. I will upload the final PPT by Monday evening.`,
    edited: false,
    deleted: false,
    pinned: true,
    status: 'read',
    isAiGenerated: false,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', grpCapstoneId, 'messages', 'demo_gm2'), {
    id: 'demo_gm2',
    conversationId: grpCapstoneId,
    senderId: me.uid,
    senderName: me.displayName,
    type: 'text',
    text: 'I completed the database module and deployed the schema rules.',
    edited: false,
    deleted: false,
    pinned: false,
    status: 'read',
    isAiGenerated: false,
    createdAt: now,
    updatedAt: now,
  });

  // Sample Tasks (pending, in_progress, completed, overdue)
  batch.set(doc(db, 'conversations', grpCapstoneId, 'tasks', 'demo_t1'), {
    id: 'demo_t1',
    conversationId: grpCapstoneId,
    title: 'Complete project documentation',
    description: 'Finalize architecture diagrams, API summary, and testing results.',
    createdBy: me.uid,
    createdByName: me.displayName,
    assignedToUid: me.uid,
    assignedToName: me.displayName,
    deadlineIso: inThreeDays,
    deadlinePhrase: 'This Friday',
    priority: 'high',
    status: 'in_progress',
    confirmationStatus: 'confirmed',
    sourceMessageId: 'demo_gm1',
    sourceMessageText: 'please complete the project documentation by Friday.',
    extractionConfidence: 0.94,
    reminderOffsets: ['24h before', '1h before'],
    commentCount: 0,
    aiExtracted: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', grpCapstoneId, 'tasks', 'demo_t2'), {
    id: 'demo_t2',
    conversationId: grpCapstoneId,
    title: 'Upload final PPT deck',
    description: 'Include live demo flow and evaluation benchmarks.',
    createdBy: me.uid,
    createdByName: me.displayName,
    assignedToUid: `demo_priya_${prefix}`,
    assignedToName: 'Priya Nair (Sample)',
    deadlineIso: tomorrow,
    deadlinePhrase: 'Monday evening',
    priority: 'medium',
    status: 'assigned',
    confirmationStatus: 'confirmed',
    sourceMessageId: 'demo_gm1',
    sourceMessageText: 'I will upload the final PPT by Monday evening.',
    extractionConfidence: 0.91,
    reminderOffsets: ['24h before'],
    commentCount: 0,
    aiExtracted: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', grpCapstoneId, 'tasks', 'demo_t3'), {
    id: 'demo_t3',
    conversationId: grpCapstoneId,
    title: 'Build database module and rules',
    description: 'Normalized Firestore schema with hardened security rules.',
    createdBy: me.uid,
    createdByName: me.displayName,
    assignedToUid: me.uid,
    assignedToName: me.displayName,
    deadlineIso: yesterday,
    deadlinePhrase: 'Completed yesterday',
    priority: 'high',
    status: 'completed',
    confirmationStatus: 'confirmed',
    completedByUid: me.uid,
    completedByName: me.displayName,
    completedAt: new Date().toISOString(),
    completionNotes: 'Schema and rules validated.',
    commentCount: 0,
    aiExtracted: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', grpCapstoneId, 'tasks', 'demo_t4'), {
    id: 'demo_t4',
    conversationId: grpCapstoneId,
    title: 'Submit registration forms',
    description: 'All group members must confirm seminar registration.',
    createdBy: me.uid,
    createdByName: me.displayName,
    assignedToUid: '',
    assignedToName: 'Everyone',
    deadlineIso: yesterday,
    deadlinePhrase: 'Yesterday 5 PM',
    priority: 'urgent',
    status: 'overdue',
    confirmationStatus: 'confirmed',
    commentCount: 0,
    aiExtracted: false,
    createdAt: now,
    updatedAt: now,
  });

  // Sample Upcoming Events
  batch.set(doc(db, 'conversations', grpCapstoneId, 'events', 'demo_e1'), {
    id: 'demo_e1',
    conversationId: grpCapstoneId,
    title: 'Capstone Project Review',
    description: 'Final demonstration with faculty evaluation panel.',
    eventDateIso: reviewDate,
    startTime: '10:00 AM',
    endTime: '12:00 PM',
    timezone: me.timezone || 'Asia/Kolkata',
    location: 'Seminar Hall B',
    category: 'review',
    organizerName: 'Dr. Kavita Rao',
    participantSummary: 'Capstone CSE Team',
    sourceMessageId: 'demo_m2',
    sourceMessageText: 'Our project review is next week at 10 AM in the seminar hall.',
    datePhrase: 'Next week at 10 AM',
    reminderOffsets: ['1 day before', '30 min before'],
    confirmationStatus: 'confirmed',
    createdBy: me.uid,
    aiExtracted: true,
    createdAt: now,
    updatedAt: now,
  });

  batch.set(doc(db, 'conversations', dmCoordId, 'events', 'demo_e2'), {
    id: 'demo_e2',
    conversationId: dmCoordId,
    title: 'Coordinator Sync Meeting',
    description: 'Follow-up after technical interview window.',
    eventDateIso: tomorrow,
    startTime: '2:30 PM',
    endTime: '3:00 PM',
    timezone: me.timezone || 'Asia/Kolkata',
    location: 'Placement Office',
    category: 'meeting',
    organizerName: 'Dr. Kavita Rao',
    participantSummary: `${me.displayName}, Dr. Kavita Rao`,
    datePhrase: 'Tomorrow afternoon',
    reminderOffsets: ['1 hour before'],
    confirmationStatus: 'suggested',
    createdBy: me.uid,
    aiExtracted: true,
    createdAt: now,
    updatedAt: now,
  });

  // Pending notification
  batch.set(doc(db, 'users', me.uid, 'notifications', `demo_ntf_${prefix}`), {
    ownerId: me.uid,
    senderId: me.uid,
    type: 'task_overdue',
    title: 'Overdue Task · Submit registration forms',
    body: 'Capstone CSE Team (Sample) task passed its deadline.',
    conversationId: grpCapstoneId,
    taskId: 'demo_t4',
    read: false,
    createdAt: now,
  });

  batch.update(doc(db, 'users', me.uid), {
    demoSeeded: true,
    updatedAt: now,
  });

  try {
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'demo_seed');
  }

  return { primaryConvId: grpCapstoneId };
}
