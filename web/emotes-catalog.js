/* Streamies Studio: emote catalog and unlock rules.
   Loaded by the overlay (index.html) and the control panel (panel.html).
   Every emote ships inside the app; it is locked until the level (XP from typing and clicking)
   or an achievement unlocks it. Locked emotes can still be previewed in the studio. */
(function (root) {
  // id, name, group, level that unlocks it, optional achievement that unlocks it early
  const EMOTES = [
    // Emotions
    { id: 'happy', name: 'Happy', g: 'Emotions', lvl: 1 },
    { id: 'sad', name: 'Sad', g: 'Emotions', lvl: 1 },
    { id: 'surprised', name: 'Surprised', g: 'Emotions', lvl: 1 },
    { id: 'love', name: 'In love', g: 'Emotions', lvl: 2 },
    { id: 'angry', name: 'Angry', g: 'Emotions', lvl: 2 },
    { id: 'sleepy', name: 'Sleepy', g: 'Emotions', lvl: 4 },
    { id: 'confused', name: 'Confused', g: 'Emotions', lvl: 7 },
    { id: 'smug', name: 'Smug', g: 'Emotions', lvl: 7 },
    { id: 'annoyed', name: 'Annoyed', g: 'Emotions', lvl: 8 },
    { id: 'shy', name: 'Shy', g: 'Emotions', lvl: 13 },
    { id: 'scared', name: 'Scared', g: 'Emotions', lvl: 14 },
    { id: 'crying', name: 'Crying', g: 'Emotions', lvl: 14 },
    // Stream emotes
    { id: 'wave', name: 'Hi!', g: 'Stream emotes', lvl: 1 },
    { id: 'gg', name: 'GG', g: 'Stream emotes', lvl: 3, ach: 'keys1k' },
    { id: 'clap', name: 'Clap', g: 'Stream emotes', lvl: 3 },
    { id: 'pog', name: 'POG', g: 'Stream emotes', lvl: 6 },
    { id: 'lul', name: 'LUL', g: 'Stream emotes', lvl: 6 },
    { id: 'ez', name: 'EZ', g: 'Stream emotes', lvl: 9 },
    { id: 'salute', name: 'o7 Salute', g: 'Stream emotes', lvl: 9 },
    { id: 'hype', name: 'HYPE', g: 'Stream emotes', lvl: 10 },
    { id: 'popcorn', name: 'Popcorn', g: 'Stream emotes', lvl: 11 },
    { id: 'heart', name: '<3 Heart', g: 'Stream emotes', lvl: 11 },
    { id: 'facepalm', name: 'Facepalm', g: 'Stream emotes', lvl: 12 },
    { id: 'sus', name: 'Sus', g: 'Stream emotes', lvl: 12 },
    { id: 'nervous', name: 'Nervous', g: 'Stream emotes', lvl: 13 },
    { id: 'rip', name: 'F / RIP', g: 'Stream emotes', lvl: 19 },
    { id: 'rage', name: 'RAGE', g: 'Stream emotes', lvl: 20, ach: 'burst15' },
    // Reactions
    { id: 'blep', name: 'Blep', g: 'Reactions', lvl: 1 },
    { id: 'yawn', name: 'Yawn + stretch', g: 'Reactions', lvl: 4 },
    { id: 'vibe', name: 'Vibing', g: 'Reactions', lvl: 15, ach: 'night' },
    { id: 'dizzy', name: 'Dizzy', g: 'Reactions', lvl: 16 },
    { id: 'ko', name: 'K.O.', g: 'Reactions', lvl: 16, ach: 'pickup10' },
    { id: 'starstruck', name: 'Starstruck', g: 'Reactions', lvl: 17, ach: 'hover25' },
    { id: 'mindblown', name: 'Mind blown', g: 'Reactions', lvl: 17, ach: 'wpm100' },
    { id: 'thinking', name: 'Thinking, then idea', g: 'Reactions', lvl: 18 },
    { id: 'shocked', name: 'Shocked', g: 'Reactions', lvl: 18 },
    { id: 'determined', name: 'Determined', g: 'Reactions', lvl: 19 },
  ];
  // Interactions: features rather than one-shot emotes
  const FEATURES = [
    { id: 'pickup', name: 'Pick her up by the ear', g: 'Interactions', lvl: 1 },
    { id: 'hover', name: 'Head hover reactions', g: 'Interactions', lvl: 5 },
    { id: 'grab_angry', name: 'Pick-up mood: Angry', g: 'Interactions', lvl: 3 },
    { id: 'grab_wheee', name: 'Pick-up mood: Wheee', g: 'Interactions', lvl: 6 },
    { id: 'grab_limp', name: 'Pick-up mood: Limp', g: 'Interactions', lvl: 8 },
    { id: 'grab_crying', name: 'Pick-up mood: Crying', g: 'Interactions', lvl: 12 },
    { id: 'react_rude', name: 'Landing reaction: "rude..."', g: 'Interactions', lvl: 4 },
    { id: 'react_again', name: 'Landing reaction: "AGAIN!"', g: 'Interactions', lvl: 7 },
    { id: 'react_ok', name: 'Landing reaction: "I\'m OK!"', g: 'Interactions', lvl: 9 },
  ];
  const ACHIEVEMENTS = [
    { id: 'keys1k', name: 'Warm paws', desc: 'Type 1,000 keys', goal: 1000, stat: 'keys' },
    { id: 'pickup10', name: 'Frequent flyer', desc: 'Pick her up 10 times', goal: 10, stat: 'pickups' },
    { id: 'hover25', name: 'Head pats', desc: 'Rest the cursor on her head 25 times', goal: 25, stat: 'hovers' },
    { id: 'wpm100', name: 'Speed demon', desc: 'Type at 100 words per minute', goal: 100, stat: 'bestWpm' },
    { id: 'burst15', name: 'Rage typer', desc: 'Press 15 keys within one second', goal: 15, stat: 'bestBurst' },
    { id: 'night', name: 'Night owl', desc: 'Type between midnight and 4 am', goal: 1, stat: 'night' },
  ];
  const STATS_KEY = 'ss_emote_stats';
  const readStats = () => { try { return JSON.parse(localStorage.getItem(STATS_KEY) || '{}') || {}; } catch (e) { return {}; } };
  const writeStats = s => { try { localStorage.setItem(STATS_KEY, JSON.stringify(s)); } catch (e) {} };
  const bump = (k, by = 1) => { const s = readStats(); s[k] = (+s[k] || 0) + by; writeStats(s); return s[k]; };
  const best = (k, v) => { const s = readStats(); if (v > (+s[k] || 0)) { s[k] = v; writeStats(s); return true; } return false; };
  const achDone = (a, st) => (+st[a.stat] || 0) >= a.goal;
  const all = () => EMOTES.concat(FEATURES);
  const byId = id => all().find(e => e.id === id);
  function unlocked(id, level, stats) {
    const e = byId(id); if (!e) return false;
    if ((level || 1) >= e.lvl) return true;
    if (e.ach) { const a = ACHIEVEMENTS.find(x => x.id === e.ach); if (a && achDone(a, stats || readStats())) return true; }
    return false;
  }
  const unlockedList = (level, stats) => all().filter(e => unlocked(e.id, level, stats)).map(e => e.id);
  const levelOf = xp => Math.floor(Math.sqrt(Math.max(0, +xp || 0) / 50)) + 1;
  const api = { EMOTES, FEATURES, ACHIEVEMENTS, STATS_KEY, readStats, writeStats, bump, best, achDone, byId, unlocked, unlockedList, levelOf };
  root.EmoteCatalog = api;
})(typeof window !== 'undefined' ? window : globalThis);
