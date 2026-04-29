/**
 * ENchant — Gamification Module
 * XP, streaks, badges, levels
 */

export const XP_REWARDS = {
  lesson_complete: 50,
  conversation_turn: 5,
  pronunciation_good: 20,
  pronunciation_perfect: 40,
  phrase_practiced: 10,
  daily_streak: 30,
  first_conversation: 100,
  streak_7: 200,
  streak_30: 500
};

export const LEVELS = [
  { name: 'Beginner', telugu: 'ప్రారంభకుడు', minXP: 0, maxXP: 200, color: '#888' },
  { name: 'Learner', telugu: 'నేర్చుకుంటున్నారు', minXP: 200, maxXP: 500, color: '#4CAF50' },
  { name: 'Speaker', telugu: 'మాట్లాడగలరు', minXP: 500, maxXP: 1000, color: '#2196F3' },
  { name: 'Confident', telugu: 'నమ్మకంగా', minXP: 1000, maxXP: 2000, color: '#9C27B0' },
  { name: 'Office Ready', telugu: 'కార్యాలయానికి సిద్ధం', minXP: 2000, maxXP: 4000, color: '#FF9800' },
  { name: 'Fluent', telugu: 'అనర్గళంగా', minXP: 4000, maxXP: 99999, color: '#FFD700' }
];

export const BADGES = [
  { id: 'first_chat', icon: '💬', name: 'First Chat', telugu: 'మొదటి సంభాషణ', xp: 100, desc: 'Had your first conversation with Priya' },
  { id: 'streak_3', icon: '🔥', name: '3-Day Streak', telugu: '3 రోజులు వరుసగా', xp: 30, desc: 'Practiced 3 days in a row' },
  { id: 'streak_7', icon: '⚡', name: 'Week Warrior', telugu: 'వారం పూర్తి', xp: 200, desc: 'Practiced 7 days in a row' },
  { id: 'streak_30', icon: '🏆', name: 'Month Master', telugu: 'నెల పూర్తి', xp: 500, desc: 'Practiced 30 days in a row' },
  { id: 'pronunciation_10', icon: '🎤', name: 'Clear Speaker', telugu: 'స్పష్టంగా మాట్లాడే', xp: 50, desc: 'Got a pronunciation score above 80 ten times' },
  { id: 'phrases_20', icon: '📚', name: 'Phrase Master', telugu: 'పదబంధాల నిపుణుడు', xp: 80, desc: 'Practiced 20 phrases from the phrasebook' },
  { id: 'lessons_5', icon: '🎓', name: 'Scholar', telugu: 'విద్యార్థి', xp: 100, desc: 'Completed 5 lessons' },
  { id: 'office_ready', icon: '💼', name: 'Office Ready', telugu: 'కార్యాలయానికి సిద్ధం', xp: 300, desc: 'Completed all Office & Work lessons' },
  { id: 'interview_ace', icon: '🤝', name: 'Interview Ace', telugu: 'ఇంటర్వ్యూ నిపుణుడు', xp: 300, desc: 'Completed all Interview lessons' },
  { id: 'conversations_10', icon: '🌟', name: 'Conversation Star', telugu: 'సంభాషణ నక్షత్రం', xp: 150, desc: 'Completed 10 AI conversations' }
];

export function getLevel(xp) {
  for (let i = LEVELS.length - 1; i >= 0; i--) {
    if (xp >= LEVELS[i].minXP) return { ...LEVELS[i], index: i };
  }
  return { ...LEVELS[0], index: 0 };
}

export function getLevelProgress(xp) {
  const level = getLevel(xp);
  const range = level.maxXP - level.minXP;
  const progress = xp - level.minXP;
  return Math.min(100, Math.round((progress / range) * 100));
}

export function checkNewBadges(progress) {
  const earned = progress.badges || [];
  const newBadges = [];

  const checks = [
    { id: 'first_chat', condition: progress.totalConversations >= 1 },
    { id: 'streak_3', condition: progress.streak >= 3 },
    { id: 'streak_7', condition: progress.streak >= 7 },
    { id: 'streak_30', condition: progress.streak >= 30 },
    { id: 'pronunciation_10', condition: (progress.goodPronunciations || 0) >= 10 },
    { id: 'phrases_20', condition: (progress.phrasesLearned || []).length >= 20 },
    { id: 'lessons_5', condition: (progress.lessonsCompleted || []).length >= 5 },
    { id: 'conversations_10', condition: progress.totalConversations >= 10 },
  ];

  for (const check of checks) {
    if (check.condition && !earned.includes(check.id)) {
      newBadges.push(BADGES.find(b => b.id === check.id));
      earned.push(check.id);
    }
  }

  return { newBadges, updatedBadges: earned };
}

export function updateStreak(progress) {
  const today = new Date().toDateString();
  const lastStudied = progress.lastStudied;

  if (lastStudied === today) {
    return progress; // Already studied today
  }

  const yesterday = new Date(Date.now() - 86400000).toDateString();
  const newStreak = lastStudied === yesterday ? (progress.streak || 0) + 1 : 1;

  return {
    ...progress,
    streak: newStreak,
    lastStudied: today
  };
}

export function addXP(progress, action) {
  const xpGain = XP_REWARDS[action] || 0;
  return { ...progress, xp: (progress.xp || 0) + xpGain };
}

export function getEncouragementMessage(streak, xp) {
  const level = getLevel(xp);
  if (streak >= 7) return { english: `Amazing! ${streak} days in a row! 🔥`, telugu: `అద్భుతం! ${streak} రోజులు! 🔥` };
  if (streak >= 3) return { english: `${streak} days strong! Keep going! ⚡`, telugu: `${streak} రోజులు బాగుంది! కొనసాగించండి! ⚡` };
  return { english: `Welcome back! Let's practice! 💪`, telugu: `స్వాగతం! నేర్చుకుందాం! 💪` };
}
